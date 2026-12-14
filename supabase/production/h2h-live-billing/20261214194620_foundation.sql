-- Production promotion: empty billing foundation only. No collection or test data.
begin;
create schema h2h_billing;
revoke all on schema h2h_billing from public, anon, authenticated;
set local search_path=h2h_billing,pg_catalog;
create table families(
 id uuid primary key default gen_random_uuid(), customer text unique not null check(customer ~ '^cus_[A-Za-z0-9]+$'),
 guardian uuid not null, hardship boolean not null default false
);
create table staff(actor uuid primary key);
create table plans(
 id uuid primary key default gen_random_uuid(), family uuid references families not null,
 kind text not null check(kind in ('pfcc','private')), cents bigint not null check(cents between 0 and 99999999),
 cadence text not null check(cadence in ('weekly','biweekly','monthly')), anchor_date date not null,
 stop_before date, unique(id,family)
);
create table dues(
 id uuid primary key default gen_random_uuid(), plan uuid not null, family uuid not null,
 due_on date not null, cents bigint not null check(cents between 0 and 99999999),
 foreign key(plan,family) references plans(id,family), unique(plan,due_on),unique(id,family)
);
create table attempts(
 id uuid primary key default gen_random_uuid(), family uuid references families not null, due uuid,
 mode text not null check(mode in ('setup','pay','auto')), cents bigint not null,
 state text not null default 'reserved' check(state in ('reserved','open','processing','failed','expired','succeeded','review')),
 session_id text unique, intent text unique, method text, created timestamptz default now(),
 foreign key(due,family) references dues(id,family),
 check((mode='setup' and due is null and cents=0) or (mode<>'setup' and due is not null and cents>0))
);
create unique index one_pending on attempts(due) where state in ('reserved','open','processing','review');
create table mandates(
 id uuid primary key default gen_random_uuid(), plan uuid references plans not null,
 registration uuid references attempts not null, actor uuid not null, terms_version text not null,
 agreed_at timestamptz not null default now(), revoked_at timestamptz, unique(registration,plan)
);
create unique index one_consent on mandates(plan) where revoked_at is null;
alter table attempts add column mandate uuid references mandates;
create table events(id text primary key, kind text not null, external_id text not null,
 received timestamptz default now(), disposition text default 'review');
create table ledger(
 receipt uuid primary key default gen_random_uuid(), due uuid references dues not null,
 source text not null check(source in ('stripe','cash','check','waiver','reversal')),
 reference text not null, cents bigint not null check(cents<>0), actor uuid, posted timestamptz default now(),
 unique(source,reference), check((source='reversal')=(cents<0))
);
create view balances as select d.*,d.cents-coalesce((select sum(l.cents) from ledger l where l.due=d.id),0) remaining from dues d;
create function immutable_entry() returns trigger language plpgsql as $$
begin raise exception 'post a compensating entry'; end $$;
create trigger append_only before update or delete on ledger for each row execute function immutable_entry();
-- Compute each monthly date from the original anchor, including month-end.
create function accrue(until_date date) returns void language sql set search_path=h2h_billing,pg_catalog as $$
 insert into dues(plan,family,due_on,cents)
 select p.id,p.family,x.dt,p.cents from plans p
 cross join lateral generate_series(0,(until_date-p.anchor_date)/7) n
 cross join lateral (select (p.anchor_date+n*case p.cadence when 'monthly' then interval '1 month'
 when 'weekly' then interval '7 days' else interval '14 days' end)::date dt) x
 where x.dt<=until_date and (p.stop_before is null or x.dt<p.stop_before)
 on conflict(plan,due_on) do nothing
$$;
create function public.h2h_live_billing(op text, actor_id uuid, arg jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare f families; a attempts; d balances; m mandates; rid uuid; p plans;
begin
 -- Until reconciliation and live authorization are complete, permit read-only family functions and revocation only.
 if op not in ('list','statement','revoke') then raise exception 'live financial processing disabled';end if;
 if op='event' then
  insert into events(id,kind,external_id) values(arg->>'event',arg->>'kind',arg->>'external') on conflict do nothing;
  if not found then return '"duplicate"'; end if;
  select * into a from attempts where id=(arg->>'attempt')::uuid for update;
  if not found then return '"review"'; end if;
  select * into strict f from families where id=a.family;
  if (arg->>'customer') is distinct from f.customer or (arg->>'cents')::bigint is distinct from a.cents
   or (arg->>'mode') is distinct from a.mode or (a.intent is not null and a.intent is distinct from arg->>'intent')
   or (a.session_id is not null and a.session_id is distinct from arg->>'session')
   or (a.mode<>'auto' and a.session_id is null) then
    raise exception 'binding mismatch';
  end if;
  if a.state<>'succeeded' then
   if arg->>'state'='succeeded' and a.due is not null then
    perform 1 from dues where id=a.due for update;
    select * into strict d from balances where id=a.due;
    if d.remaining<>a.cents then return '"review"'; end if;
    insert into ledger(due,source,reference,cents) values(a.due,'stripe',arg->>'intent',a.cents);
   end if;
   update attempts set state=arg->>'state',intent=arg->>'intent',method=arg->>'method' where id=a.id;
  end if;
  update events set disposition='handled' where id=arg->>'event';
  return '"handled"';
 elsif op='bind' then
  update attempts set session_id=arg->>'session',state='open' where id=(arg->>'attempt')::uuid and state='reserved';
  if not found then raise exception 'invalid reservation'; end if;
  return '"bound"';
 elsif op='auto' then
  select * into strict m from mandates where id=(arg->>'mandate')::uuid and revoked_at is null for update;
  select * into strict p from plans where id=m.plan;
  select * into strict f from families where id=p.family and not hardship;
 else
  select * into strict f from families where id=(arg->>'family')::uuid and
  (guardian=actor_id or (op='record' and exists(select from staff where actor=actor_id)));
 end if;
 if op='statement' then
  if (arg->>'year')::integer between 2020 and 2100 then
   return (select jsonb_build_object('year',(arg->>'year')::integer,'currency','usd','paid_cents',coalesce(sum(l.cents),0),
     'provider','Heart to Heart Enrichment Center','status','draft')
    from ledger l join dues u on l.due=u.id where u.family=f.id and l.source<>'waiver'
    and extract(year from l.posted at time zone 'America/New_York')=(arg->>'year')::integer);
  end if;
  raise exception 'invalid year';
 elsif op='list' then
  return jsonb_build_object('dues',(select coalesce(jsonb_agg(b order by due_on),'[]') from balances b where family=f.id),
   'receipts',(select coalesce(jsonb_agg(jsonb_build_object('receipt',receipt,'due',due,'cents',l.cents,'posted',posted,'source',source)),'[]')
   from ledger l join dues on dues.id=l.due where family=f.id));
 elsif op in ('consent','revoke') then
  select * into strict p from plans where id=(arg->>'plan')::uuid and family=f.id;
  if op='revoke' then
   update mandates set revoked_at=now() where plan=p.id and revoked_at is null;
  else
   select * into strict a from attempts where id=(arg->>'registration')::uuid and family=f.id and mode='setup' and state='succeeded' and method is not null;
   if arg->>'terms' is distinct from 'sandbox-v1' or arg->>'agree' is distinct from 'true' then raise exception 'consent required'; end if;
   insert into mandates(plan,registration,actor,terms_version) values(p.id,a.id,actor_id,'sandbox-v1');
  end if;
  return '"ok"';
 elsif op in ('pay','record','auto') then
  perform 1 from dues where id=(arg->>'due')::uuid and family=f.id for update;
  select * into strict d from balances where id=(arg->>'due')::uuid and family=f.id and remaining>0;
  if op='record' then
   if not exists(select from staff where actor=actor_id) or arg->>'source' not in ('cash','check','waiver')
    or (arg->>'cents')::bigint not between 1 and d.remaining or exists(select from attempts where due=d.id and state in ('reserved','open','processing','review')) then raise exception 'invalid entry'; end if;
   insert into ledger(due,source,reference,cents,actor) values(d.id,arg->>'source',(arg->>'reference')::uuid::text,(arg->>'cents')::bigint,actor_id) returning receipt into rid;
   return to_jsonb(rid);
  elsif op='auto' then
   if d.plan<>p.id or d.due_on<>(now() at time zone 'America/New_York')::date or d.remaining<>p.cents
    or p.stop_before<=d.due_on or exists(select from attempts where due=d.id and mode='auto') then raise exception 'ineligible'; end if;
   select * into strict a from attempts where id=m.registration and family=f.id and state='succeeded' and mode='setup';
  end if;
 elsif op<>'setup' then raise exception 'unsupported'; end if;
 insert into attempts(family,due,mode,cents,mandate,method) values(f.id,d.id,op,coalesce(d.remaining,0),m.id,a.method) returning * into a;
 return jsonb_build_object('attempt',a.id,'customer',f.customer,'cents',a.cents,'method',a.method);
end $$;
revoke all on function public.h2h_live_billing(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_live_billing(text,uuid,jsonb) to service_role;
revoke all on all tables in schema h2h_billing from public,anon,authenticated;

alter table h2h_billing.families enable row level security;
alter table h2h_billing.staff enable row level security;
alter table h2h_billing.plans enable row level security;
alter table h2h_billing.dues enable row level security;
alter table h2h_billing.attempts enable row level security;
alter table h2h_billing.mandates enable row level security;
alter table h2h_billing.events enable row level security;
alter table h2h_billing.ledger enable row level security;
alter view h2h_billing.balances set (security_invoker=true);
revoke all on all functions in schema h2h_billing from public,anon,authenticated;

alter function h2h_billing.immutable_entry() set search_path=pg_catalog,h2h_billing;

create table h2h_billing.enrollment_links(
 application_id uuid primary key, family uuid not null references h2h_billing.families(id),
 verified_by uuid not null references h2h_billing.staff(actor),
 evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 verified_at timestamptz not null default now(), unique(application_id,family)
);
create table h2h_billing.pfcc_weeks(
 id uuid primary key default gen_random_uuid(), family uuid not null,
 application_id uuid not null, terms_id uuid not null, terms_revision integer not null check(terms_revision>0),
 week_start date not null check(extract(isodow from week_start)=1),
 agreed_due_on date not null, state_copay_cents bigint not null check(state_copay_cents between 0 and 99999999),
 care_cost_cap_cents bigint not null check(care_cost_cap_cents between 0 and 99999999),
 eligible boolean not null, principal_cents bigint generated always as
 (case when eligible then least(state_copay_cents,care_cost_cap_cents) else 0 end) stored,
 confirmed_by uuid not null references h2h_billing.staff(actor), evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 foreign key(application_id,family) references h2h_billing.enrollment_links(application_id,family),
 unique(family,week_start), unique(id,family)
);
create table h2h_billing.pfcc_collection_members(
 week_id uuid primary key, family uuid not null, due uuid not null,
 foreign key(week_id,family) references h2h_billing.pfcc_weeks(id,family),
 foreign key(due,family) references h2h_billing.dues(id,family)
);
alter table h2h_billing.enrollment_links enable row level security;
alter table h2h_billing.pfcc_weeks enable row level security;
alter table h2h_billing.pfcc_collection_members enable row level security;
create trigger pfcc_week_immutable before update or delete on h2h_billing.pfcc_weeks for each row execute function h2h_billing.immutable_entry();
create trigger pfcc_member_immutable before update or delete on h2h_billing.pfcc_collection_members for each row execute function h2h_billing.immutable_entry();
create or replace function h2h_billing.accrue(until_date date) returns void language sql set search_path=h2h_billing,pg_catalog as $$
 insert into dues(plan,family,due_on,cents)
 select p.id,p.family,x.dt,p.cents from plans p
 cross join lateral generate_series(0,(until_date-p.anchor_date)/7) n
 cross join lateral (select (p.anchor_date+n*case p.cadence when 'monthly' then interval '1 month'
 when 'weekly' then interval '7 days' else interval '14 days' end)::date dt) x
 where p.kind='private' and x.dt<=until_date and (p.stop_before is null or x.dt<p.stop_before)
 on conflict(plan,due_on) do nothing
$$;
create function h2h_billing.group_pfcc_weeks(plan_id uuid, week_ids uuid[], collect_on date, staff_id uuid)
returns uuid language plpgsql security invoker set search_path=pg_catalog,h2h_billing as $$
declare p plans; n integer; distinct_n integer; matched integer; total bigint; first_week date; last_week date; first_due date; new_due uuid;
begin
 if not exists(select 1 from staff where actor=staff_id) or collect_on is null then raise exception 'staff approval required'; end if;
 select * into strict p from plans where id=plan_id and kind='pfcc' for update;
 if week_ids is null or cardinality(week_ids)=0 then raise exception 'weeks required'; end if;
 n:=cardinality(week_ids);
 select count(distinct x) into distinct_n from unnest(week_ids) x;
 if distinct_n<>n or n>5 then raise exception 'invalid weeks'; end if;
 perform 1 from families where id=p.family for update;
 select count(*),coalesce(sum(principal_cents),0),min(week_start),max(week_start),min(agreed_due_on)
 into matched,total,first_week,last_week,first_due from pfcc_weeks where id=any(week_ids) and family=p.family;
 if matched<>n or total<=0 or total>99999999 then raise exception 'invalid principal or family'; end if;
 if exists(select 1 from pfcc_collection_members where week_id=any(week_ids)) then raise exception 'week already grouped'; end if;
 if first_week<p.anchor_date or (p.stop_before is not null and last_week>=p.stop_before) then raise exception 'outside plan dates'; end if;
 if collect_on>first_due then raise exception 'collection date exceeds earliest agreed weekly due date'; end if;
 if (p.cadence='weekly' and n<>1) or (p.cadence='biweekly' and (n>2 or last_week-first_week>7))
 or (p.cadence='monthly' and date_trunc('month',first_week)<>date_trunc('month',last_week)) then raise exception 'cadence mismatch'; end if;
 insert into dues(plan,family,due_on,cents) values(p.id,p.family,collect_on,total) returning id into new_due;
 insert into pfcc_collection_members(week_id,family,due) select id,family,new_due from pfcc_weeks where id=any(week_ids);
 return new_due;
end $$;
revoke all on all tables in schema h2h_billing from public,anon,authenticated;
revoke all on all functions in schema h2h_billing from public,anon,authenticated;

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
