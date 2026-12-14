-- Sandbox candidate. Never grant clients access to billing tables.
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
create function public.h2h_sandbox(op text, actor_id uuid, arg jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare f families; a attempts; d balances; m mandates; rid uuid; p plans;
begin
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
revoke all on function public.h2h_sandbox(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_sandbox(text,uuid,jsonb) to service_role;
revoke all on all tables in schema h2h_billing from public,anon,authenticated;
commit;
