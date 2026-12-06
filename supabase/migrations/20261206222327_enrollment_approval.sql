-- Additive, disabled until approved for release. All approval operations are service-role only.
begin;

insert into website_private.feature_flags (key, enabled, note) values
  ('enrollment_approval', false, 'Director email approval for eligible pending Master Child Records')
on conflict (key) do nothing;

alter table website_private.child_records
  add column enrollment_start_date date,
  add column status_revision bigint not null default 0;

create function website_private.approval_status_revision() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.status is distinct from old.status then new.status_revision := old.status_revision + 1; end if;
  return new;
end $$;
create trigger approval_status_revision before update of status on website_private.child_records
for each row execute function website_private.approval_status_revision();

create table website_private.enrollment_approvals (
  id uuid primary key,
  reference uuid not null unique default gen_random_uuid(),
  child_record uuid not null references website_private.child_records(id),
  application_id uuid not null references website_private.enrollment_applications(id),
  recipient text not null,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  purpose text not null default 'approve_enrollment' check (purpose = 'approve_enrollment'),
  revision bigint not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  approved_at timestamptz,
  start_date date,
  previous_status text check (previous_status = 'pending_enrollment'),
  new_status text check (new_status = 'active'),
  authorization_method text check (authorization_method = 'secure_director_email_approval'),
  drive_status text check (drive_status in ('pending','verified','failed')),
  confirmation_snapshot text check (confirmation_snapshot in ('pending','verified','failed')),
  confirmation_started_at timestamptz,
  confirmation_email_id text,
  reissue_email_id text,
  check (expires_at > issued_at)
);
create unique index enrollment_approval_open_child on website_private.enrollment_approvals(child_record)
  where revoked_at is null and approved_at is null;
create unique index enrollment_approval_one_transition on website_private.enrollment_approvals(child_record, revision)
  where approved_at is not null;

create table website_private.enrollment_approval_rate (
  source_hash text primary key,
  window_at timestamptz not null,
  requests integer not null
);
alter table website_private.enrollment_approvals enable row level security;
alter table website_private.enrollment_approval_rate enable row level security;
revoke all on website_private.enrollment_approvals, website_private.enrollment_approval_rate from public, anon, authenticated;
grant select, insert, update, delete on website_private.enrollment_approvals, website_private.enrollment_approval_rate to service_role;

create function website_private.approval_enabled() returns boolean
language sql stable set search_path to '' as $$
  select count(*) = 2 from website_private.feature_flags where enabled and key in ('enrollment_approval','child_records')
$$;
grant execute on function website_private.approval_enabled() to service_role;

create function public.enrollment_approval_rate_p1(p_source text) returns boolean
language plpgsql set search_path to '' as $$
declare n integer;
begin
  if p_source is null or p_source !~ '^[a-f0-9]{64}$' then return false; end if;
  insert into website_private.enrollment_approval_rate as buckets(source_hash, window_at, requests)
  values (p_source, now(), 1)
  on conflict (source_hash) do update
    set window_at = case when buckets.window_at <= now() - interval '15 minutes' then now() else buckets.window_at end,
        requests = case when buckets.window_at <= now() - interval '15 minutes' then 1 else least(buckets.requests + 1, 31) end
  returning requests into n;
  return n <= 30;
end $$;

create function public.enrollment_approval_issue_p1(
  p_id uuid, p_application uuid, p_child text, p_recipient text, p_hash text, p_days integer, p_replace boolean
) returns jsonb
language plpgsql set search_path to '' as $$
declare c website_private.child_records; a website_private.enrollment_approvals;
begin
  if not website_private.approval_enabled() or p_days is null or p_days not between 1 and 90
    or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_recipient is null
    or p_recipient !~ '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$'
    or (p_replace is true and p_child is null) then return null; end if;

  select child.* into c from website_private.child_records child
    join website_private.child_record_applications l on l.child_record=child.id
    join website_private.enrollment_applications app on app.id=l.application_id
    where app.id=p_application and app.pdf_status='generated'
      and (p_replace is true or app.created_at >=
        (select updated_at from website_private.feature_flags where key='enrollment_approval'))
      and (p_child is null or child.child_id=p_child) and not child.is_test
    for update of child;
  if not found then return null; end if;

  select * into a from website_private.enrollment_approvals where id=p_id;
  if found then
    if a.child_record<>c.id or a.application_id<>p_application or a.recipient<>p_recipient or a.token_hash<>p_hash
      or a.revoked_at is not null or a.expires_at<=now() or a.revision<>c.status_revision
      or c.status<>'pending_enrollment' then return null; end if;
    return pg_catalog.jsonb_build_object('expires_at',a.expires_at,'delivered',a.reissue_email_id is not null,
      'retryable',a.issued_at>now()-interval '23 hours');
  end if;
  if c.status<>'pending_enrollment' then return null; end if;
  if p_replace is true then
    update website_private.enrollment_approvals set revoked_at=now()
      where child_record=c.id and approved_at is null and revoked_at is null;
  elsif exists (select 1 from website_private.enrollment_approvals where child_record=c.id and revision=c.status_revision) then
    return null;
  else
    update website_private.enrollment_approvals set revoked_at=now()
      where child_record=c.id and approved_at is null and revoked_at is null;
  end if;
  insert into website_private.enrollment_approvals(id,child_record,application_id,recipient,token_hash,revision,expires_at)
    values (p_id,c.id,p_application,p_recipient,p_hash,c.status_revision,
      ((now() at time zone 'America/New_York') + pg_catalog.make_interval(days => p_days)) at time zone 'America/New_York')
    returning * into a;
  return pg_catalog.jsonb_build_object('expires_at',a.expires_at,'delivered',false,'retryable',true);
end $$;

create function public.enrollment_approval_reissue_receipt_p1(p_id uuid, p_recipient text, p_email_id text)
returns void language sql set search_path to '' as $$
  update website_private.enrollment_approvals set reissue_email_id=coalesce(reissue_email_id,nullif(p_email_id,''))
    where id=p_id and id<>application_id and recipient=p_recipient
$$;

-- Lookup is read-only. The confirmation path takes the same child-first lock as issuance.
create function public.enrollment_approval_authorize_p1(p_hash text, p_recipient text, p_confirm boolean, p_start date)
returns jsonb language plpgsql set search_path to '' as $$
declare a website_private.enrollment_approvals; c website_private.child_records; app_ref text; changed jsonb;
begin
  if not website_private.approval_enabled() then return pg_catalog.jsonb_build_object('state','unavailable'); end if;
  select * into a from website_private.enrollment_approvals where token_hash=p_hash and recipient=p_recipient;
  if not found then return pg_catalog.jsonb_build_object('state','invalid'); end if;
  if p_confirm then
    select * into c from website_private.child_records where id=a.child_record for update;
    select * into a from website_private.enrollment_approvals where token_hash=p_hash for update;
  else
    select * into c from website_private.child_records where id=a.child_record;
  end if;
  if a.approved_at is not null then return pg_catalog.jsonb_build_object('state','used'); end if;
  if a.revoked_at is not null or c.status<>'pending_enrollment' or c.status_revision<>a.revision or c.is_test
    then return pg_catalog.jsonb_build_object('state','revoked'); end if;
  if a.expires_at<=pg_catalog.clock_timestamp() then return pg_catalog.jsonb_build_object('state','expired'); end if;
  select app.reference into app_ref from website_private.enrollment_applications app
    join website_private.child_record_applications l on l.application_id=app.id
    where app.id=a.application_id and l.child_record=c.id and app.pdf_status='generated'
    for share of l;
  if not found then return pg_catalog.jsonb_build_object('state','revoked'); end if;
  if not p_confirm then
    return pg_catalog.jsonb_build_object('state','eligible','child_id',c.child_id,'application_reference',app_ref,'status',c.status);
  end if;
  if p_start is null or p_start not between date '1900-01-01' and date '9999-12-31' then
    return pg_catalog.jsonb_build_object('state','invalid_date');
  end if;

  changed := public.child_record_set_status_p1(c.child_id,'active','secure-director-email:' || a.reference::text);
  if changed->>'ok' is distinct from 'true' then raise exception 'approval status transition failed'; end if;
  update website_private.child_records set enrollment_start_date=p_start, last_error=null where id=c.id;
  update website_private.enrollment_approvals set approved_at=now(), start_date=p_start, previous_status='pending_enrollment',
      new_status='active',authorization_method='secure_director_email_approval',drive_status='pending'
    where id=a.id returning * into a;
  return pg_catalog.jsonb_build_object('state','approved','approval_id',a.id,'approval_reference',a.reference,
    'child_id',c.child_id,'application_reference',app_ref,'status','active','start_date',a.start_date,'approved_at',a.approved_at,'drive_status',a.drive_status);
end $$;

create function public.enrollment_approval_work_p1(p_id uuid, p_limit integer) returns jsonb
language sql stable set search_path to '' as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(q)), '[]'::jsonb) from (
    select a.id, a.reference, a.recipient, a.start_date, a.approved_at, app.reference as application_reference,
      c.child_id, c.drive_root, c.drive_folder_id, c.id as child_record,
      case when c.status_revision <> a.revision + 1 or c.status <> 'active' then 'failed'
           when c.provision_status='provisioned' and c.drive_folder_id is not null then 'verified'
           when c.provision_status='failed' then 'failed' else 'pending' end as sync,
      case when p_id is not null and c.status_revision=a.revision+1 and c.status='active'
          and c.provision_status='pending' and c.retry_at<=now() and c.attempts<12 then
        pg_catalog.jsonb_build_object('id',c.id,'child_id',c.child_id,'status',c.status,'is_test',c.is_test,
          'drive_folder_id',c.drive_folder_id,'attempts',c.attempts,'applications',(
            select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', app2.id,'reference',app2.reference) order by app2.created_at)
            from website_private.child_record_applications l2 join website_private.enrollment_applications app2 on app2.id=l2.application_id
            where l2.child_record=c.id))
      end as job
    from website_private.enrollment_approvals a
    join website_private.child_records c on c.id=a.child_record
    join website_private.enrollment_applications app on app.id=a.application_id
    where a.approved_at is not null and
      (a.id=p_id or (p_id is null and (
        (a.drive_status='pending' and (c.provision_status<>'pending' or c.status_revision<>a.revision+1)) or
        (a.drive_status='failed' and c.provision_status='provisioned' and c.status_revision=a.revision+1 and c.status='active') or
        (a.confirmation_email_id is null and coalesce(a.confirmation_started_at,a.approved_at)>now()-interval '23 hours'))))
    order by (a.confirmation_email_id is null) desc, a.approved_at limit greatest(1,least(p_limit,20))
  ) q
$$;

-- Repair a stale provisioning receipt only while the recorded approval still owns this status.
create function public.enrollment_approval_requeue_p1(p_id uuid, p_folder text) returns void
language sql set search_path to '' as $$
  update website_private.child_records c set provision_status='pending', attempts=0, retry_at=now()
    from website_private.enrollment_approvals a
    where a.id=p_id and a.child_record=c.id and a.approved_at is not null
      and c.status='active' and c.status_revision=a.revision+1 and c.drive_folder_id=p_folder
      and c.provision_status='provisioned' and a.drive_status<>'verified'
$$;

create function public.enrollment_approval_receipt_p1(p_id uuid, p_sync text, p_email_id text) returns jsonb
language plpgsql set search_path to '' as $$
declare a website_private.enrollment_approvals;
begin
  if p_sync not in ('pending','verified','failed') then return null; end if;
  update website_private.enrollment_approvals
    set drive_status=case when drive_status='pending' or (drive_status='failed' and p_sync='verified') then p_sync else drive_status end,
        confirmation_snapshot=coalesce(confirmation_snapshot,p_sync),
        confirmation_started_at=coalesce(confirmation_started_at,now()),
        confirmation_email_id=coalesce(confirmation_email_id,nullif(p_email_id,''))
    where id=p_id and approved_at is not null returning * into a;
  if not found then return null; end if;
  return pg_catalog.jsonb_build_object('snapshot',a.confirmation_snapshot,
    'send',a.confirmation_email_id is null and a.confirmation_started_at>now()-interval '23 hours');
end $$;

create function public.enrollment_approval_cleanup_p1() returns void
language sql set search_path to '' as $$
  delete from website_private.enrollment_approval_rate where window_at < now() - interval '1 day'
$$;

revoke all on function public.enrollment_approval_rate_p1(text),
  public.enrollment_approval_issue_p1(uuid,uuid,text,text,text,integer,boolean),
  public.enrollment_approval_reissue_receipt_p1(uuid,text,text),
  public.enrollment_approval_authorize_p1(text,text,boolean,date),
  public.enrollment_approval_work_p1(uuid,integer),public.enrollment_approval_requeue_p1(uuid,text),public.enrollment_approval_receipt_p1(uuid,text,text),
  public.enrollment_approval_cleanup_p1() from public, anon, authenticated;
grant execute on function public.enrollment_approval_rate_p1(text),
  public.enrollment_approval_issue_p1(uuid,uuid,text,text,text,integer,boolean),
  public.enrollment_approval_reissue_receipt_p1(uuid,text,text),
  public.enrollment_approval_authorize_p1(text,text,boolean,date),
  public.enrollment_approval_work_p1(uuid,integer),public.enrollment_approval_requeue_p1(uuid,text),public.enrollment_approval_receipt_p1(uuid,text,text),
  public.enrollment_approval_cleanup_p1() to service_role;

commit;
