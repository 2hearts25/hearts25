-- Confidential child master records (release 2026-12-06, child records management).
-- REQUIREMENT (documented before application): reliable child-to-folder associations need a stable internal child
-- identifier and an explicit, Director-approved link between a child and their enrollment application(s). Names are never
-- stored here (they stay inside the encrypted application payload); identity is the verified application link.
-- Additive only: two new service-role tables, three nullable columns on supplemental_submissions, new RPCs.

create table if not exists website_private.child_records (
  id               uuid primary key default gen_random_uuid(),
  child_id         text not null unique check (child_id ~ '^H2H-C-[0-9A-F]{8}$'),
  status           text not null default 'pending_enrollment' check (status in ('pending_enrollment','active','former')),
  is_test          boolean not null default false,
  approved_by      text not null,                       -- e.g. 'management-2026-12-06', 'director-roster', 'synthetic-test'
  note             text,
  drive_root       text,                                -- Confidential Child Records root used when provisioned
  drive_folder_id  text,
  provision_status text not null default 'pending' check (provision_status in ('pending','provisioned','failed')),
  attempts         integer not null default 0,
  retry_at         timestamptz not null default now(),
  last_error       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
-- One application belongs to at most one child; a child may have several applications (re-enrollment). Siblings never share.
create table if not exists website_private.child_record_applications (
  child_record   uuid not null references website_private.child_records(id),
  application_id uuid not null unique references website_private.enrollment_applications(id),
  linked_by      text not null,
  match_key      text,                                   -- HMAC of normalized legal first name, last name and date of birth
  linked_at      timestamptz not null default now(),
  primary key (child_record, application_id)
);
create index if not exists child_record_applications_match_idx on website_private.child_record_applications (match_key) where match_key is not null;
-- Applications that could not be linked automatically (possible match with more than one record, synthetic misuse, ...).
create table if not exists website_private.child_record_exceptions (
  application_id uuid primary key references website_private.enrollment_applications(id),
  reason         text not null,
  notified_at    timestamptz,
  resolved_at    timestamptz,
  created_at     timestamptz not null default now()
);
alter table website_private.child_records enable row level security;
alter table website_private.child_record_applications enable row level security;
alter table website_private.child_record_exceptions enable row level security;
revoke all on website_private.child_records, website_private.child_record_applications, website_private.child_record_exceptions from public, anon, authenticated;
grant select, insert, update on website_private.child_records, website_private.child_record_applications, website_private.child_record_exceptions to service_role;

insert into website_private.feature_flags (key, enabled, note) values
  ('child_records', false, 'Automatic master child records for newly accepted genuine applications (release 2026-12-06). Turning it on sets the start time for automatic linking.')
on conflict (key) do nothing;

alter table website_private.supplemental_submissions add column if not exists child_record uuid references website_private.child_records(id);
alter table website_private.supplemental_submissions add column if not exists filed_category text;
alter table website_private.supplemental_submissions add column if not exists reconciled_at timestamptz;
alter table website_private.supplemental_submissions add column if not exists reconciled_by text;
alter table website_private.supplemental_submissions drop constraint if exists supplemental_submissions_route_check;
alter table website_private.supplemental_submissions add constraint supplemental_submissions_route_check
  check (route in ('pending','child_folder','child_record','supplemental','supplemental_reconcile','reconciled'));

-- Register (Director/management approved). Idempotent per application. Test records may only link applications whose
-- enrollment folder the caller has verified as synthetic; the database records that claim, the function enforces it.
create or replace function public.child_record_register_p1(p_application_reference text, p_status text, p_test boolean, p_approved_by text, p_note text default null)
returns jsonb language plpgsql set search_path to '' as $f$
declare app uuid; existing uuid; v_id uuid := gen_random_uuid(); v_child text;
begin
  select id into app from website_private.enrollment_applications where reference = p_application_reference;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'application'); end if;
  select child_record into existing from website_private.child_record_applications where application_id = app;
  if found then
    return (select pg_catalog.jsonb_build_object('ok', true, 'duplicate', true, 'child_id', c.child_id, 'id', c.id) from website_private.child_records c where c.id = existing);
  end if;
  if p_status not in ('pending_enrollment','active','former') or coalesce(p_approved_by, '') = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  v_child := 'H2H-C-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.md5(v_id::text), 1, 8));
  insert into website_private.child_records (id, child_id, status, is_test, approved_by, note) values (v_id, v_child, p_status, coalesce(p_test, false), p_approved_by, p_note);
  insert into website_private.child_record_applications (child_record, application_id, linked_by) values (v_id, app, p_approved_by);
  return pg_catalog.jsonb_build_object('ok', true, 'duplicate', false, 'child_id', v_child, 'id', v_id);
end $f$;

-- Automatic link for a newly accepted application (sibling applications are separate applications, so separate records).
-- Reuses the record of a returning child only on an exact normalized legal-name + date-of-birth key within the same
-- test/genuine partition; more than one candidate is referred to the Director. Serialized per key; idempotent per application.
create or replace function public.child_record_link_p1(p_application uuid, p_match_key text, p_test boolean, p_approved_by text)
returns jsonb language plpgsql set search_path to '' as $f$
declare existing uuid; candidates uuid[]; v_id uuid := gen_random_uuid(); v_child text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('child-record:' || p_match_key, 0));
  select child_record into existing from website_private.child_record_applications where application_id = p_application;
  if found then
    update website_private.child_record_applications set match_key = coalesce(match_key, p_match_key) where application_id = p_application;
    return (select pg_catalog.jsonb_build_object('ok', true, 'duplicate', true, 'child_id', c.child_id, 'id', c.id, 'status', c.status) from website_private.child_records c where c.id = existing);
  end if;
  select pg_catalog.array_agg(distinct l.child_record) into candidates
    from website_private.child_record_applications l join website_private.child_records c on c.id = l.child_record
   where l.match_key = p_match_key and c.is_test = coalesce(p_test, false);
  if pg_catalog.cardinality(candidates) > 1 then
    insert into website_private.child_record_exceptions (application_id, reason) values (p_application, 'ambiguous_match') on conflict (application_id) do nothing;
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'ambiguous');
  end if;
  if pg_catalog.cardinality(candidates) = 1 then
    insert into website_private.child_record_applications (child_record, application_id, linked_by, match_key) values (candidates[1], p_application, p_approved_by, p_match_key);
    update website_private.child_records set provision_status = 'pending', attempts = 0, retry_at = now(), updated_at = now() where id = candidates[1];
    return (select pg_catalog.jsonb_build_object('ok', true, 'duplicate', false, 'reused', true, 'child_id', c.child_id, 'id', c.id, 'status', c.status) from website_private.child_records c where c.id = candidates[1]);
  end if;
  v_child := 'H2H-C-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.md5(v_id::text), 1, 8));
  insert into website_private.child_records (id, child_id, status, is_test, approved_by) values (v_id, v_child, 'pending_enrollment', coalesce(p_test, false), p_approved_by);
  insert into website_private.child_record_applications (child_record, application_id, linked_by, match_key) values (v_id, p_application, p_approved_by, p_match_key);
  return pg_catalog.jsonb_build_object('ok', true, 'duplicate', false, 'reused', false, 'child_id', v_child, 'id', v_id, 'status', 'pending_enrollment');
end $f$;

-- Accepted applications since automatic linking was switched on (feature flag child_records) that have neither a record
-- nor an exception: the sweep retries the submit-time link. Earlier applications are never linked automatically.
create or replace function public.child_record_unlinked_p1(p_limit integer) returns jsonb
language sql stable set search_path to '' as $f$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', a.id, 'reference', a.reference) order by a.created_at), '[]'::jsonb)
  from (select id, reference, created_at from website_private.enrollment_applications a
         where a.created_at >= (select f.updated_at from website_private.feature_flags f where f.key = 'child_records' and f.enabled)
           and not exists (select 1 from website_private.child_record_applications l where l.application_id = a.id)
           and not exists (select 1 from website_private.child_record_exceptions x where x.application_id = a.id)
         order by a.created_at limit greatest(1, least(p_limit, 10))) a;
$f$;

-- Authorized staff procedure: Director confirms enrollment or departure. The identifier and folder association never change;
-- the provisioning job moves the folder between Pending Enrollment, Active Children and Former Children.
create or replace function public.child_record_set_status_p1(p_child_id text, p_status text, p_actor text) returns jsonb
language plpgsql set search_path to '' as $f$
declare c website_private.child_records;
begin
  if p_status not in ('pending_enrollment','active','former') or coalesce(p_actor, '') = '' then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  update website_private.child_records set status = p_status, provision_status = 'pending', attempts = 0, retry_at = now(),
    note = pg_catalog.concat_ws(' | ', note, pg_catalog.to_char(now(), 'YYYY-MM-DD HH24:MI') || ' status ' || p_status || ' by ' || p_actor), updated_at = now()
   where child_id = p_child_id returning * into c;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  return pg_catalog.jsonb_build_object('ok', true, 'child_id', c.child_id, 'status', c.status);
end $f$;

create or replace function public.child_record_exception_due_p1() returns jsonb
language sql stable set search_path to '' as $f$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('application_id', x.application_id, 'reference', a.reference, 'reason', x.reason)), '[]'::jsonb)
  from website_private.child_record_exceptions x join website_private.enrollment_applications a on a.id = x.application_id
  where x.notified_at is null and x.resolved_at is null;
$f$;
create or replace function public.child_record_exception_add_p1(p_application uuid, p_reason text) returns void
language sql set search_path to '' as $f$
  insert into website_private.child_record_exceptions (application_id, reason) values (p_application, p_reason) on conflict (application_id) do nothing;
$f$;
create or replace function public.child_record_exception_notified_p1(p_application uuid) returns void
language sql set search_path to '' as $f$
  update website_private.child_record_exceptions set notified_at = now() where application_id = p_application;
$f$;

-- Records whose Drive structure needs (re)provisioning, with their linked application references.
create or replace function public.child_record_due_p1(p_limit integer) returns jsonb
language sql stable set search_path to '' as $f$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', c.id, 'child_id', c.child_id, 'status', c.status, 'is_test', c.is_test,
      'drive_folder_id', c.drive_folder_id, 'attempts', c.attempts,
      'applications', (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', a.id, 'reference', a.reference) order by a.created_at)
         from website_private.child_record_applications l join website_private.enrollment_applications a on a.id = l.application_id where l.child_record = c.id))
    order by c.created_at), '[]'::jsonb)
  from (select * from website_private.child_records where provision_status = 'pending' and retry_at <= now() and attempts < 12
        order by created_at limit greatest(1, least(p_limit, 10))) c;
$f$;

create or replace function public.child_record_update_p1(p_id uuid, p_patch jsonb) returns void
language plpgsql set search_path to '' as $f$
begin
  if exists (select 1 from pg_catalog.jsonb_object_keys(p_patch) k where k not in ('status','drive_root','drive_folder_id','provision_status','attempts','retry_at','last_error')) then
    raise exception 'child_record_update_p1: column not allowed';
  end if;
  update website_private.child_records c set
    status = coalesce(p_patch->>'status', c.status), drive_root = coalesce(p_patch->>'drive_root', c.drive_root),
    drive_folder_id = coalesce(p_patch->>'drive_folder_id', c.drive_folder_id), provision_status = coalesce(p_patch->>'provision_status', c.provision_status),
    attempts = coalesce((p_patch->>'attempts')::integer, c.attempts), retry_at = coalesce((p_patch->>'retry_at')::timestamptz, c.retry_at),
    last_error = case when p_patch ? 'last_error' then p_patch->>'last_error' else c.last_error end, updated_at = now()
  where c.id = p_id;
end $f$;

-- The child record linked to a verified application (or by child identifier).
create or replace function public.child_record_get_p1(p_application uuid default null, p_child_id text default null) returns jsonb
language sql stable set search_path to '' as $f$
  select pg_catalog.jsonb_build_object('id', c.id, 'child_id', c.child_id, 'status', c.status, 'is_test', c.is_test,
           'drive_root', c.drive_root, 'drive_folder_id', c.drive_folder_id, 'provision_status', c.provision_status)
  from website_private.child_records c
  where (p_application is not null and c.id = (select child_record from website_private.child_record_applications where application_id = p_application))
     or (p_child_id is not null and c.child_id = p_child_id)
  limit 1;
$f$;

-- Supplemental processing may now record the master-record filing.
create or replace function public.supplemental_update_p1(p_id uuid, p_patch jsonb) returns void
language plpgsql set search_path to '' as $f$
begin
  if exists (select 1 from pg_catalog.jsonb_object_keys(p_patch) k where k not in ('route','matched_application','pdf_status','pdf_path','pdf_sha256','pdf_bytes',
      'translation_status','drive_status','staff_email_status','staff_email_id','family_email_status','family_email_id','attempts','retry_at','last_error',
      'child_record','filed_category','reconciled_at','reconciled_by')) then
    raise exception 'supplemental_update_p1: column not allowed';
  end if;
  update website_private.supplemental_submissions s set
    route = coalesce(p_patch->>'route', s.route),
    matched_application = case when p_patch ? 'matched_application' then (p_patch->>'matched_application')::uuid else s.matched_application end,
    pdf_status = coalesce(p_patch->>'pdf_status', s.pdf_status), pdf_path = coalesce(p_patch->>'pdf_path', s.pdf_path),
    pdf_sha256 = coalesce(p_patch->>'pdf_sha256', s.pdf_sha256), pdf_bytes = coalesce((p_patch->>'pdf_bytes')::integer, s.pdf_bytes),
    translation_status = coalesce(p_patch->>'translation_status', s.translation_status),
    drive_status = coalesce(p_patch->>'drive_status', s.drive_status),
    staff_email_status = coalesce(p_patch->>'staff_email_status', s.staff_email_status), staff_email_id = coalesce(p_patch->>'staff_email_id', s.staff_email_id),
    family_email_status = coalesce(p_patch->>'family_email_status', s.family_email_status), family_email_id = coalesce(p_patch->>'family_email_id', s.family_email_id),
    attempts = coalesce((p_patch->>'attempts')::integer, s.attempts), retry_at = coalesce((p_patch->>'retry_at')::timestamptz, s.retry_at),
    last_error = case when p_patch ? 'last_error' then p_patch->>'last_error' else s.last_error end,
    child_record = case when p_patch ? 'child_record' then (p_patch->>'child_record')::uuid else s.child_record end,
    filed_category = coalesce(p_patch->>'filed_category', s.filed_category),
    reconciled_at = coalesce((p_patch->>'reconciled_at')::timestamptz, s.reconciled_at), reconciled_by = coalesce(p_patch->>'reconciled_by', s.reconciled_by),
    updated_at = now()
  where s.id = p_id;
end $f$;

revoke all on function public.child_record_register_p1(text, text, boolean, text, text), public.child_record_due_p1(integer),
  public.child_record_update_p1(uuid, jsonb), public.child_record_get_p1(uuid, text), public.child_record_link_p1(uuid, text, boolean, text),
  public.child_record_unlinked_p1(integer), public.child_record_set_status_p1(text, text, text), public.child_record_exception_due_p1(),
  public.child_record_exception_add_p1(uuid, text), public.child_record_exception_notified_p1(uuid) from public, anon, authenticated;
grant execute on function public.child_record_register_p1(text, text, boolean, text, text), public.child_record_due_p1(integer),
  public.child_record_update_p1(uuid, jsonb), public.child_record_get_p1(uuid, text), public.child_record_link_p1(uuid, text, boolean, text),
  public.child_record_unlinked_p1(integer), public.child_record_set_status_p1(text, text, text), public.child_record_exception_due_p1(),
  public.child_record_exception_add_p1(uuid, text), public.child_record_exception_notified_p1(uuid) to service_role;
