begin;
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
commit;