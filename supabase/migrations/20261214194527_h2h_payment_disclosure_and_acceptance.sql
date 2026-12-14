begin;
create table h2h_billing.release_controls(
 singleton boolean primary key default true check(singleton),
 environment text not null check(environment in ('sandbox','live')),
 collections_enabled boolean not null default false,
 fee_policy_enabled boolean not null default false
);
insert into h2h_billing.release_controls(environment) values('live');
create table h2h_billing.payment_quotes(
 id uuid primary key default gen_random_uuid(), family uuid not null, due uuid not null,
 actor uuid not null, method text not null check(method in ('credit','debit','prepaid','ach','unknown')),
 principal_cents bigint not null check(principal_cents>0),
 fee_cents bigint not null check(fee_cents>=0),
 tax_cents bigint not null default 0 check(tax_cents=0),
 total_cents bigint generated always as (principal_cents+fee_cents+tax_cents) stored,
 policy_version text not null, simulation boolean not null,
 created_at timestamptz not null default now(), expires_at timestamptz not null default (now()+interval '15 minutes'),
 accepted_at timestamptz, attempt_id uuid unique references h2h_billing.attempts(id),
 foreign key(due,family) references h2h_billing.dues(id,family),
 check(attempt_id is null or accepted_at is not null)
);
alter table h2h_billing.release_controls enable row level security;
alter table h2h_billing.payment_quotes enable row level security;
revoke all on h2h_billing.release_controls,h2h_billing.payment_quotes from public,anon,authenticated,service_role;
create function public.h2h_payment_disclosure(op text, actor_id uuid, arg jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare f families; d balances; p plans; q payment_quotes; c release_controls; fee bigint:=0; method_in text; reserved jsonb;
begin
 if actor_id is null then raise exception 'authentication required';end if;
 select * into strict c from release_controls where singleton;
 if op='quote' then
  select * into strict f from families where id=(arg->>'family')::uuid and guardian=actor_id;
  select * into strict d from balances where id=(arg->>'due')::uuid and family=f.id and remaining>0;
  select * into strict p from plans where id=d.plan;
  method_in:=arg->>'method';
  if method_in is null or method_in not in ('credit','debit','prepaid','ach','unknown') then raise exception 'invalid method';end if;
  -- Test-only provisional amounts. Live fee computation remains disabled pending a verified policy and funding evidence.
  if c.environment='sandbox' and p.kind='private' and not f.hardship then
   fee:=case method_in when 'credit' then least(250,d.remaining*29/1000) when 'ach' then least(100,d.remaining*8/1000) else 0 end;
  end if;
  if c.environment='live' and c.fee_policy_enabled then raise exception 'live fee policy engine not installed';end if;
  insert into payment_quotes(family,due,actor,method,principal_cents,fee_cents,policy_version,simulation)
  values(f.id,d.id,actor_id,method_in,d.remaining,fee,case when c.environment='sandbox' then 'sandbox-fee-draft-v1' else 'live-fees-disabled-v1' end,c.environment='sandbox') returning * into q;
 elsif op in ('accept','reserve') then
  select * into strict q from payment_quotes where id=(arg->>'quote')::uuid and actor=actor_id for update;
  select * into strict f from families where id=q.family and guardian=actor_id;
  perform 1 from dues where id=q.due for update;
  select * into strict d from balances where id=q.due and family=q.family;
  if q.expires_at<=now() or d.remaining<>q.principal_cents or (q.fee_cents>0 and f.hardship) then raise exception 'quote expired or changed';end if;
  if op='accept' then
   if arg->'agree' is distinct from 'true'::jsonb or arg->>'policy_version' is distinct from q.policy_version
    or (arg->>'principal_cents')::bigint is distinct from q.principal_cents
    or (arg->>'fee_cents')::bigint is distinct from q.fee_cents
    or (arg->>'tax_cents')::bigint is distinct from q.tax_cents
    or (arg->>'total_cents')::bigint is distinct from q.total_cents
    or arg->>'method' is distinct from q.method then raise exception 'exact affirmative consent required';end if;
   if q.accepted_at is null then update payment_quotes set accepted_at=now() where id=q.id returning * into q;end if;
  else
   if c.environment<>'sandbox' or not c.collections_enabled then raise exception 'collections disabled';end if;
   if q.accepted_at is null or q.attempt_id is not null then raise exception 'unused accepted quote required';end if;
   if q.fee_cents<>0 then raise exception 'fee settlement not installed';end if;
   reserved:=public.h2h_sandbox('pay',actor_id,jsonb_build_object('family',q.family,'due',q.due));
   update payment_quotes set attempt_id=(reserved->>'attempt')::uuid where id=q.id;
   return reserved||jsonb_build_object('quote',q.id,'payment_method_type',case when q.method='ach' then 'us_bank_account' else 'card' end);
  end if;
 else raise exception 'unsupported';end if;
 return jsonb_build_object('quote',q.id,'family',q.family,'due',q.due,'method',q.method,'principal_cents',q.principal_cents,'fee_cents',q.fee_cents,'tax_cents',q.tax_cents,'total_cents',q.total_cents,'policy_version',q.policy_version,'simulation',q.simulation,'expires_at',q.expires_at,'accepted_at',q.accepted_at);
end $$;
revoke all on function public.h2h_payment_disclosure(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_payment_disclosure(text,uuid,jsonb) to service_role;
commit;