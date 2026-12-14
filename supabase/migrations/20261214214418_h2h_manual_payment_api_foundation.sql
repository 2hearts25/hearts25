begin;
create table h2h_billing.manual_controls(singleton boolean primary key default true check(singleton),checkout_enabled boolean not null default false);
insert into h2h_billing.manual_controls(checkout_enabled) select environment='sandbox' from h2h_billing.release_controls;
create table h2h_billing.manual_payments(
 id uuid primary key default gen_random_uuid(), token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 payer_name text not null check(length(payer_name) between 2 and 100),
 child_reference text not null check(length(child_reference) between 2 and 100),
 designation text not null check(designation in ('full','partial','advance')),
 payment_category text not null check(payment_category in ('private','pfcc','unsure')),
 method text not null check(method in ('credit','debit','ach')),
 principal_cents bigint not null check(principal_cents between 50 and 99999999),
 fee_cents bigint not null check(fee_cents between 0 and 500),
 tax_cents bigint not null default 0 check(tax_cents=0),
 total_cents bigint generated always as (principal_cents+fee_cents+tax_cents) stored,
 policy_version text not null,simulation boolean not null,
 created_at timestamptz not null default now(),quote_expires_at timestamptz not null default now()+interval '15 minutes',
 accepted_at timestamptz,reserved_at timestamptz,checkout_expires_at timestamptz,
 session_id text unique,checkout_url text,intent_id text unique,charge_id text unique,
 status text not null default 'quoted' check(status in ('quoted','accepted','reserved','checkout_open','processing','paid_unapplied','failed','expired','review')),
 check(total_cents<=99999999),check(reserved_at is null or accepted_at is not null),check(session_id is null or reserved_at is not null));
create index manual_payments_created_idx on h2h_billing.manual_payments(created_at);
create table h2h_billing.manual_events(event_id text primary key,payment_id uuid not null references h2h_billing.manual_payments(id),disposition text not null,created_at timestamptz not null default now());
alter table h2h_billing.manual_controls enable row level security;
alter table h2h_billing.manual_payments enable row level security;
alter table h2h_billing.manual_events enable row level security;
revoke all on h2h_billing.manual_controls,h2h_billing.manual_payments,h2h_billing.manual_events from public,anon,authenticated,service_role;
create function public.h2h_manual_payment(op text,arg jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare c manual_controls;e release_controls;m manual_payments;f bigint:=0;principal bigint;method_in text;category_in text;pv text;state_in text;outcome text;
begin
 select * into strict c from manual_controls where singleton;
 select * into strict e from release_controls where singleton;
 pv:=case when e.environment='sandbox' then 'manual-sandbox-v1' else 'manual-zero-fee-v1' end;
 if op='capabilities' then return jsonb_build_object('api_version','1','environment',e.environment,'checkout_enabled',c.checkout_enabled,'fee_policy',pv,'tax_cents',0,'minimum_cents',50,'maximum_cents',99999999,'family_account_required',false,'automatic_billing',false);end if;
 if op='quote' then
  if not c.checkout_enabled then raise exception 'manual_checkout_disabled';end if;
  principal:=(arg->>'principal_cents')::bigint;method_in:=arg->>'method';category_in:=arg->>'payment_category';
  if principal is null or principal not between 50 and 99999999 or method_in is null or method_in not in ('credit','debit','ach') or category_in is null or category_in not in ('private','pfcc','unsure') or arg->>'designation' is null or arg->>'designation' not in ('full','partial','advance') or arg->>'payer_name' is null or length(trim(arg->>'payer_name')) not between 2 and 100 or arg->>'child_reference' is null or length(trim(arg->>'child_reference')) not between 2 and 100 or (arg->>'payer_name') ~ '[[:cntrl:]]|[0-9]{9,}' or (arg->>'child_reference') ~ '[[:cntrl:]]|[0-9]{9,}' then raise exception 'invalid_fields';end if;
  perform pg_advisory_xact_lock(hashtextextended('h2h_manual_quote_rate',0));
  if (select count(*) from manual_payments where created_at>now()-interval '1 minute')>=60 then raise exception 'rate_limited';end if;
  if e.environment='sandbox' and category_in='private' then f:=case method_in when 'credit' then least(500,floor(principal::numeric*29/1000)) when 'ach' then least(100,floor(principal::numeric*8/1000)) else 0 end;end if;
  if principal+f>99999999 then raise exception 'amount_limit';end if;
  insert into manual_payments(token_hash,payer_name,child_reference,designation,payment_category,method,principal_cents,fee_cents,policy_version,simulation)
  values(arg->>'token_hash',trim(arg->>'payer_name'),trim(arg->>'child_reference'),arg->>'designation',category_in,method_in,principal,f,pv,e.environment='sandbox') returning * into m;
 elsif op in ('accept','reserve','bind','status') then
  select * into strict m from manual_payments where id=(arg->>'reference')::uuid and token_hash=arg->>'token_hash' for update;
  if op<>'status' and not c.checkout_enabled then raise exception 'manual_checkout_disabled';end if;
  if op='accept' then
   if m.quote_expires_at<=now() or m.policy_version<>pv or m.status not in ('quoted','accepted') then raise exception 'quote_expired_or_changed';end if;
   if arg->'agree' is distinct from 'true'::jsonb or arg->>'policy_version' is distinct from m.policy_version or arg->>'method' is distinct from m.method or (arg->>'principal_cents')::bigint is distinct from m.principal_cents or (arg->>'fee_cents')::bigint is distinct from m.fee_cents or (arg->>'tax_cents')::bigint is distinct from m.tax_cents or (arg->>'total_cents')::bigint is distinct from m.total_cents then raise exception 'exact_affirmative_acceptance_required';end if;
   update manual_payments set accepted_at=coalesce(accepted_at,now()),status='accepted' where id=m.id returning * into m;
  elsif op='reserve' then
   if m.policy_version<>pv or m.accepted_at is null or m.status not in ('accepted','reserved','checkout_open') then raise exception 'accepted_quote_required';end if;
   if m.reserved_at is null and m.quote_expires_at<=now() then raise exception 'quote_expired_or_changed';end if;
   if m.checkout_expires_at is not null and (m.checkout_expires_at<=now() or (m.session_id is null and m.checkout_expires_at<=now()+interval '30 minutes')) then raise exception 'reservation_expired';end if;
   if m.fee_cents<>0 then raise exception 'fee_checkout_not_enabled';end if;
   if m.status='accepted' then update manual_payments set reserved_at=now(),checkout_expires_at=date_trunc('second',now()+interval '60 minutes'),status='reserved' where id=m.id returning * into m;end if;
   return jsonb_build_object('reference',m.id,'payer_name',m.payer_name,'child_reference',m.child_reference,'designation',m.designation,'principal_cents',m.principal_cents,'fee_cents',m.fee_cents,'total_cents',m.total_cents,'method',m.method,'session_id',m.session_id,'checkout_url',m.checkout_url,'expires_at',extract(epoch from m.checkout_expires_at)::bigint);
  elsif op='bind' then
   if m.status not in ('reserved','checkout_open') or arg->>'session_id' is null or arg->>'session_id' !~ (case when e.environment='live' then '^cs_live_[A-Za-z0-9]+$' else '^cs_test_[A-Za-z0-9]+$' end) or arg->>'checkout_url' is null or arg->>'checkout_url' !~ '^https://checkout\.stripe\.com/' then raise exception 'invalid_checkout_binding';end if;
   if m.session_id is not null and m.session_id<>arg->>'session_id' then raise exception 'session_conflict';end if;
   update manual_payments set session_id=arg->>'session_id',checkout_url=arg->>'checkout_url',status='checkout_open' where id=m.id returning * into m;
   return jsonb_build_object('reference',m.id,'checkout_url',m.checkout_url,'status',m.status);
  end if;
 elsif op='event' then
  select * into strict m from manual_payments where id=(arg->>'reference')::uuid for update;
  state_in:=arg->>'state';
  if arg->>'event_id' is null or arg->>'event_id' !~ '^evt_[A-Za-z0-9]+$' or state_in is null or state_in not in ('processing','paid_unapplied','failed','expired','review') then raise exception 'invalid_event';end if;
  if exists(select 1 from manual_events where event_id=arg->>'event_id' and payment_id=m.id) then return jsonb_build_object('outcome','duplicate');end if;
  if m.session_id is null or m.session_id is distinct from arg->>'session_id' or m.accepted_at is null or arg->'livemode' is distinct from to_jsonb(e.environment='live') then raise exception 'event_binding_mismatch';end if;
  if m.intent_id is not null and arg->>'intent_id' is distinct from m.intent_id then raise exception 'intent_conflict';end if;
  if m.status in ('paid_unapplied','review') and state_in in ('processing','failed','expired') then outcome:='ignored_prior_terminal';
  elsif state_in='paid_unapplied' then
   if m.status='review' then outcome:='prior_review';
   elsif arg->'verified_success' is distinct from 'true'::jsonb or arg->>'currency' is distinct from 'usd' or (arg->>'gross_cents')::bigint is distinct from m.total_cents or coalesce(arg->>'intent_id','') !~ '^pi_[A-Za-z0-9]+$' or coalesce(arg->>'charge_id','') !~ '^ch_[A-Za-z0-9]+$' then update manual_payments set status='review' where id=m.id;outcome:='review';
   elsif m.status='paid_unapplied' and m.charge_id=arg->>'charge_id' then outcome:='duplicate_payment';
   elsif m.status='paid_unapplied' then update manual_payments set status='review' where id=m.id;outcome:='review';
   else update manual_payments set status='paid_unapplied',intent_id=arg->>'intent_id',charge_id=arg->>'charge_id' where id=m.id;outcome:='paid_unapplied';end if;
  else update manual_payments set status=state_in,intent_id=coalesce(intent_id,arg->>'intent_id') where id=m.id;outcome:=state_in;end if;
  insert into manual_events(event_id,payment_id,disposition) values(arg->>'event_id',m.id,outcome);
  return jsonb_build_object('outcome',outcome);
 else raise exception 'unsupported_operation';end if;
 return jsonb_build_object('reference',m.id,'status',m.status,'designation',m.designation,'method',m.method,'principal_cents',m.principal_cents,'fee_cents',m.fee_cents,'tax_cents',m.tax_cents,'total_cents',m.total_cents,'policy_version',m.policy_version,'simulation',m.simulation,'expires_at',m.quote_expires_at,'accepted_at',m.accepted_at);
end $$;
revoke all on function public.h2h_manual_payment(text,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_manual_payment(text,jsonb) to service_role;
commit;