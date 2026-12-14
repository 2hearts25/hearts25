begin;
create table h2h_billing.copay_source_records(
 id uuid primary key default gen_random_uuid(),
 family uuid not null, application_id uuid not null,
 drive_file_id text not null check(drive_file_id ~ '^[A-Za-z0-9_-]{10,200}$'),
 drive_revision text not null check(length(drive_revision) between 1 and 200),
 evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 weekly_copay_cents bigint not null check(weekly_copay_cents between 0 and 99999999),
 effective_on date not null, reviewed_by uuid not null references h2h_billing.staff(actor),
 reviewed_at timestamptz not null default now(),
 foreign key(application_id,family) references h2h_billing.enrollment_links(application_id,family),
 unique(family,effective_on,drive_file_id,drive_revision,evidence_sha256)
);
alter table h2h_billing.copay_source_records enable row level security;
revoke all on h2h_billing.copay_source_records from public,anon,authenticated,service_role;
create trigger copay_source_immutable before update or delete on h2h_billing.copay_source_records for each row execute function h2h_billing.immutable_entry();
-- Service-only. The Edge server first verifies the JWT against Supabase Auth.
-- A Google-linked identity, OAuth session and explicit billing role are all required.
create function public.h2h_management(op text,actor_id uuid,session_id uuid,arg jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare c release_controls; f families; r copay_source_records; app uuid; ev text; file_id text; rev text; cents bigint; eff date; active_staff boolean;
begin
 select * into strict c from release_controls where singleton;
 if actor_id is null or session_id is null or not exists(select 1 from staff where actor=actor_id) then raise exception 'management access denied';end if;
 if not exists(select 1 from auth.sessions s where s.id=session_id and s.user_id=actor_id and (s.not_after is null or s.not_after>now()))
 or not exists(select 1 from auth.identities i where i.user_id=actor_id and i.provider='google' and i.identity_data->>'email_verified'='true')
 or exists(select 1 from auth.identities i where i.user_id=actor_id and i.provider<>'google')
 or not exists(select 1 from auth.mfa_amr_claims m where m.session_id=h2h_management.session_id and m.authentication_method='oauth')
 then raise exception 'Google management session required';end if;
 if c.environment='live' then
  execute 'select (public.enrollment_staff_ok_p2($1)->>''ok'')::boolean' into active_staff using actor_id;
  if active_staff is distinct from true then raise exception 'management access denied';end if;
 end if;
 if op='check' then return jsonb_build_object('authorized',true,'environment',c.environment);end if;
 if op='overview' then return jsonb_build_object('environment',c.environment,'collections_enabled',c.collections_enabled,'fee_policy_enabled',c.fee_policy_enabled,
 'family_count',(select count(*) from families),'linked_applications',(select count(*) from enrollment_links),
 'active_payers',(select count(*) from payer_grants where revoked_at is null),
 'copay_source_count',(select count(*) from copay_source_records),
 'outstanding_principal_cents',(select coalesce(sum(greatest(remaining,0)),0) from balances),
 'settlement_review_count',(select count(*) from settlement_reviews));end if;
 if op='review_copay_source' then
  if arg->'reviewed' is distinct from 'true'::jsonb then raise exception 'explicit review required';end if;
  app:=(arg->>'application')::uuid; file_id:=arg->>'drive_file_id';rev:=arg->>'drive_revision';ev:=arg->>'evidence_sha256';
  cents:=(arg->>'weekly_copay_cents')::bigint;eff:=(arg->>'effective_on')::date;
  select f0.* into strict f from families f0 join enrollment_links l on l.family=f0.id where l.application_id=app and f0.id=(arg->>'family')::uuid;
  if c.environment='live' then
   execute 'select exists(select 1 from website_private.enrollment_applications where id=$1)' into active_staff using app;
   if not active_staff then raise exception 'enrollment not found';end if;
  end if;
  -- Evidence is staff-attested, not fetched or independently verified by this RPC.
  perform 1 from families where id=f.id for update;
  select * into r from copay_source_records where family=f.id and effective_on=eff and drive_file_id=file_id and drive_revision=rev and evidence_sha256=ev;
  if found then
   if r.weekly_copay_cents is distinct from cents then raise exception 'conflicting source record';end if;
   return jsonb_build_object('id',r.id,'status','already_reviewed','billing_activated',false);
  end if;
  if exists(select 1 from copay_source_records where family=f.id and effective_on=eff) then raise exception 'conflicting effective date requires correction review';end if;
  insert into copay_source_records(family,application_id,drive_file_id,drive_revision,evidence_sha256,weekly_copay_cents,effective_on,reviewed_by)
  values(f.id,app,file_id,rev,ev,cents,eff,actor_id) returning * into r;
  return jsonb_build_object('id',r.id,'status','reviewed','billing_activated',false);
 elsif op='family' then
  select * into strict f from families where id=(arg->>'family')::uuid;
  return jsonb_build_object('family',f.id,'hardship',f.hardship,
   'applications',(select coalesce(jsonb_agg(jsonb_build_object('application',application_id,'verified_at',verified_at)),'[]') from enrollment_links where family=f.id),
   'dues',(select coalesce(jsonb_agg(to_jsonb(b) order by b.due_on),'[]') from balances b where family=f.id),
   'copay_sources',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'application',application_id,'drive_file_id',drive_file_id,'drive_revision',drive_revision,'weekly_copay_cents',weekly_copay_cents,'effective_on',effective_on,'reviewed_at',reviewed_at) order by effective_on),'[]') from copay_source_records where family=f.id));
 end if;
 raise exception 'unsupported management action';
end $$;
revoke all on function public.h2h_management(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_management(text,uuid,uuid,jsonb) to service_role;
commit;