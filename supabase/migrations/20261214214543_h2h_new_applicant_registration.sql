begin;
create table h2h_billing.registration_controls(singleton boolean primary key default true check(singleton),enabled boolean not null default true,new_applications_after timestamptz not null default now());
insert into h2h_billing.registration_controls default values;
create table h2h_billing.enrollment_payment_registrations(
 id uuid primary key default gen_random_uuid(),application_id uuid not null unique,application_reference text not null unique,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),token_expires_at timestamptz not null default now()+interval '24 hours',
 method text check(method in ('card','ach')),consent_version text,consented_at timestamptz,
 reserved_at timestamptz,checkout_expires_at timestamptz,customer_id text unique,session_id text unique,checkout_url text,setup_intent_id text unique,payment_method_id text unique,
 payment_method_type text,brand text,last4 text check(last4 is null or last4 ~ '^[0-9]{4}$'),
 status text not null default 'offered' check(status in ('offered','reserved','checkout_open','verification_pending','registered','failed','expired','review')),
 registered_at timestamptz,
 check(reserved_at is null or (consented_at is not null and consent_version is not null)),
 check(status<>'registered' or (customer_id is not null and setup_intent_id is not null and payment_method_id is not null and registered_at is not null)));
alter table h2h_billing.registration_controls enable row level security;
alter table h2h_billing.enrollment_payment_registrations enable row level security;
revoke all on h2h_billing.registration_controls,h2h_billing.enrollment_payment_registrations from public,anon,authenticated,service_role;
create function public.h2h_enrollment_registration(op text,arg jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare c registration_controls;e release_controls;r enrollment_payment_registrations;app uuid;ref text;ok boolean;sid text;new_state text;
begin
 select * into strict c from registration_controls where singleton;
 select * into strict e from release_controls where singleton;
 if op='capabilities' then return jsonb_build_object('registration_enabled',c.enabled,'new_applicants_only',true,'amount_due_cents',0,'consent_version','registration-v1','automatic_billing',false);end if;
 if op='issue' then
  if not c.enabled then raise exception 'registration_disabled';end if;
  app:=(arg->>'application_id')::uuid;ref:=arg->>'application_reference';
  if app is null or ref is null or length(ref) not between 1 and 100 or coalesce(arg->>'token_hash','') !~ '^[a-f0-9]{64}$' or arg->'fresh_submission' is distinct from 'true'::jsonb then raise exception 'new_application_required';end if;
  if e.environment='live' then
   execute 'select exists(select 1 from website_private.enrollment_applications where id=$1 and reference=$2 and created_at >= $3 and created_at >= now()-interval ''30 minutes'')' into ok using app,ref,c.new_applications_after;
   if not ok then raise exception 'new_application_required';end if;
  end if;
  insert into enrollment_payment_registrations(application_id,application_reference,token_hash) values(app,ref,arg->>'token_hash') on conflict(application_id) do nothing returning * into r;
  if not found then return jsonb_build_object('issued',false,'reason','already_issued');end if;
  return jsonb_build_object('issued',true,'registration',r.id,'expires_in',86400);
 elsif op in ('reserve','bind_customer','bind_session','status') then
  select * into strict r from enrollment_payment_registrations where id=(arg->>'registration')::uuid and token_hash=arg->>'token_hash' and token_expires_at>now() for update;
  if op<>'status' and not c.enabled then raise exception 'registration_disabled';end if;
  if op='reserve' then
   if arg->'agree' is distinct from 'true'::jsonb or arg->>'consent_version' is distinct from 'registration-v1' or coalesce(arg->>'method','') not in ('card','ach') then raise exception 'registration_consent_required';end if;
   if r.status not in ('offered','reserved','checkout_open') or (r.method is not null and r.method<>arg->>'method') then raise exception 'registration_not_available';end if;
   if r.checkout_expires_at is not null and (r.checkout_expires_at<=now() or (r.session_id is null and r.checkout_expires_at<=now()+interval '30 minutes')) then raise exception 'registration_expired';end if;
   if r.status='offered' then update enrollment_payment_registrations set method=arg->>'method',consent_version='registration-v1',consented_at=now(),reserved_at=now(),checkout_expires_at=date_trunc('second',now()+interval '60 minutes'),status='reserved' where id=r.id returning * into r;end if;
  elsif op='bind_customer' then
   if r.status<>'reserved' or coalesce(arg->>'customer_id','') !~ '^cus_[A-Za-z0-9]+$' or (r.customer_id is not null and r.customer_id<>arg->>'customer_id') then raise exception 'customer_binding';end if;
   update enrollment_payment_registrations set customer_id=arg->>'customer_id' where id=r.id returning * into r;
  elsif op='bind_session' then
   sid:=arg->>'session_id';
   if r.status not in ('reserved','checkout_open') or r.customer_id is null or coalesce(sid,'') !~ (case when e.environment='live' then '^cs_live_[A-Za-z0-9]+$' else '^cs_test_[A-Za-z0-9]+$' end) or coalesce(arg->>'checkout_url','') !~ '^https://checkout\.stripe\.com/' or (r.session_id is not null and r.session_id<>sid) then raise exception 'registration_binding';end if;
   update enrollment_payment_registrations set session_id=sid,checkout_url=arg->>'checkout_url',status='checkout_open' where id=r.id returning * into r;
  end if;
 elsif op='observe' then
  select * into strict r from enrollment_payment_registrations where id=(arg->>'registration')::uuid for update;
  if r.session_id is null or r.session_id is distinct from arg->>'session_id' or r.customer_id is distinct from arg->>'customer_id' or arg->'livemode' is distinct from to_jsonb(e.environment='live') then raise exception 'registration_binding';end if;
  new_state:=arg->>'state';
  if new_state is null or new_state not in ('verification_pending','registered','failed','expired','review') then raise exception 'invalid_state';end if;
  if r.status='registered' then
   if new_state='registered' and (r.setup_intent_id is distinct from arg->>'setup_intent_id' or r.payment_method_id is distinct from arg->>'payment_method_id') then raise exception 'registration_conflict';end if;
  elsif new_state='registered' then
   if r.consented_at is null or arg->'verified_success' is distinct from 'true'::jsonb or coalesce(arg->>'setup_intent_id','') !~ '^seti_[A-Za-z0-9]+$' or coalesce(arg->>'payment_method_id','') !~ '^pm_[A-Za-z0-9]+$' or arg->>'payment_method_type' is distinct from (case r.method when 'card' then 'card' else 'us_bank_account' end) or coalesce(arg->>'last4','') !~ '^[0-9]{4}$' then raise exception 'registration_verification';end if;
   update enrollment_payment_registrations set status='registered',setup_intent_id=arg->>'setup_intent_id',payment_method_id=arg->>'payment_method_id',payment_method_type=arg->>'payment_method_type',brand=left(arg->>'brand',40),last4=arg->>'last4',registered_at=now() where id=r.id returning * into r;
  elsif r.status<>'review' then update enrollment_payment_registrations set status=new_state where id=r.id returning * into r;end if;
 else raise exception 'unsupported_registration_op';end if;
 return jsonb_build_object('registration',r.id,'application_reference',r.application_reference,'status',r.status,'method',r.method,'customer_id',r.customer_id,'session_id',r.session_id,'checkout_url',r.checkout_url,'expires_at',extract(epoch from r.checkout_expires_at)::bigint,'payment_method_type',r.payment_method_type,'brand',r.brand,'last4',r.last4,'registered_at',r.registered_at,'amount_due_cents',0,'automatic_billing',false);
end $$;
revoke all on function public.h2h_enrollment_registration(text,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_enrollment_registration(text,jsonb) to service_role;
commit;