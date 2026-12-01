-- Additive private storage for prospective enrollment translation processing.
-- Existing application, PDF, and access records remain authoritative and are not backfilled.
create table website_private.enrollment_translation_jobs (
  application_id uuid primary key references website_private.enrollment_applications(id) on delete cascade,
  source_locale text not null check (source_locale in ('es', 'fr', 'ar', 'sw')),
  source_revision text not null check (source_revision ~ '^[0-9a-f]{64}$'),
  stage text not null default 'translation'
    check (stage in ('translation', 'render', 'delivery', 'complete')),
  status text not null default 'pending'
    check (status in ('pending', 'retry', 'review_required', 'manual_intervention', 'complete')),
  attempt integer not null default 0 check (attempt between 0 and 5),
  due_at timestamptz default now(),
  lease_id uuid,
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lease_id is null) = (lease_until is null))
);
create index enrollment_translation_jobs_due
  on website_private.enrollment_translation_jobs(due_at, application_id)
  where status in ('pending', 'retry');

create table website_private.enrollment_translation_revisions (
  application_id uuid not null references website_private.enrollment_translation_jobs(application_id) on delete cascade,
  revision integer not null check (revision > 0),
  payload_enc text not null,
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  actor text not null,
  created_at timestamptz not null default now(),
  primary key (application_id, revision)
);

create table website_private.enrollment_document_representations (
  application_id uuid not null references website_private.enrollment_applications(id) on delete cascade,
  source_revision text not null check (source_revision ~ '^[0-9a-f]{64}$'),
  revision integer not null check (revision > 0),
  kind text not null check (kind in ('ohio', 'h2h')),
  language text not null check (language in ('en', 'es', 'fr', 'ar', 'sw')),
  source_locale text not null check (source_locale in ('en', 'es', 'fr', 'ar', 'sw')),
  classification text not null check (classification in ('original', 'translation')),
  template_version text not null,
  dictionary_version text not null,
  agreement_versions jsonb not null check (jsonb_typeof(agreement_versions) = 'object'),
  review_status text not null check (review_status in ('not_required', 'complete')),
  object_path text not null unique,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  byte_count integer not null check (byte_count > 0),
  created_at timestamptz not null default now(),
  check ((classification = 'original' and language = source_locale and review_status = 'not_required')
      or (classification = 'translation' and language = 'en' and source_locale <> 'en' and review_status = 'complete')),
  primary key (application_id, source_revision, revision, kind, language, classification)
);

alter table website_private.enrollment_translation_jobs enable row level security;
alter table website_private.enrollment_translation_revisions enable row level security;
alter table website_private.enrollment_document_representations enable row level security;
revoke all on website_private.enrollment_translation_jobs, website_private.enrollment_translation_revisions,
  website_private.enrollment_document_representations from public, anon, authenticated;
grant select, insert, update on website_private.enrollment_translation_jobs to service_role;
grant select, insert on website_private.enrollment_translation_revisions,
  website_private.enrollment_document_representations to service_role;

-- A concurrent scheduler may claim other jobs while one is being processed. A crashed
-- worker's lease expires. A future update must still match the lease that claimed it.
create function public.enrollment_translation_claim_p1(p_limit integer default 2)
returns jsonb language sql set search_path to '' as $$
  with due as (
    select j.application_id from website_private.enrollment_translation_jobs j
      join website_private.enrollment_applications a on a.id = j.application_id
    where j.status in ('pending', 'retry') and j.due_at <= now()
      and (j.lease_until is null or j.lease_until <= now())
      and a.pdf_status = 'generated' and a.staff_email_status = 'sent'
    order by j.due_at, j.application_id limit least(greatest(coalesce(p_limit, 2), 1), 10)
    for update of j skip locked
  ), claimed as (
    update website_private.enrollment_translation_jobs j
    set lease_id = pg_catalog.gen_random_uuid(), lease_until = now() + interval '10 minutes', updated_at = now()
    from due where due.application_id = j.application_id returning j.*
  )
  select coalesce(jsonb_agg(to_jsonb(claimed)), '[]'::jsonb) from claimed
$$;
revoke all on function public.enrollment_translation_claim_p1(integer) from public, anon, authenticated;
grant execute on function public.enrollment_translation_claim_p1(integer) to service_role;

create function public.enrollment_translation_finish_p1(
  p_application uuid, p_lease uuid, p_outcome text, p_payload text default null, p_sha256 text default null
) returns boolean language plpgsql set search_path to '' as $$
declare
  job website_private.enrollment_translation_jobs%rowtype;
  delays integer[] := array[5, 15, 60, 240, 720];
  next_status text;
  next_stage text;
  next_due timestamptz;
  next_attempt integer;
begin
  select * into job from website_private.enrollment_translation_jobs
    where application_id = p_application and lease_id = p_lease and lease_until > now() for update;
  if not found then return false; end if;
  if p_outcome is null or p_outcome not in ('advance', 'retry', 'review_required', 'manual_intervention')
    or (p_payload is null) <> (p_sha256 is null) then
    raise exception 'Invalid translation job outcome';
  end if;
  if p_outcome = 'review_required' and job.stage <> 'translation' then
    raise exception 'Review is only valid during translation';
  end if;
  if p_payload is not null then
    insert into website_private.enrollment_translation_revisions(application_id, revision, payload_enc, payload_sha256, actor)
    select p_application, coalesce(max(revision), 0) + 1, p_payload, p_sha256, 'system'
      from website_private.enrollment_translation_revisions where application_id = p_application;
  end if;
  next_stage := job.stage;
  next_attempt := job.attempt;
  next_status := p_outcome;
  if p_outcome = 'advance' then
    next_stage := case job.stage when 'translation' then 'render' when 'render' then 'delivery' else 'complete' end;
    next_status := case when next_stage = 'complete' then 'complete' else 'pending' end;
    next_due := case when next_status = 'pending' then now() end;
    next_attempt := 0;
  elsif p_outcome = 'retry' then
    if job.attempt < 5 then
      next_attempt := job.attempt + 1;
      next_due := now() + pg_catalog.make_interval(mins => delays[next_attempt]);
    else
      next_status := 'manual_intervention';
    end if;
  end if;
  update website_private.enrollment_translation_jobs
    set stage = next_stage, status = next_status, attempt = next_attempt, due_at = next_due,
        lease_id = null, lease_until = null, updated_at = now()
    where application_id = p_application;
  return true;
end
$$;
revoke all on function public.enrollment_translation_finish_p1(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.enrollment_translation_finish_p1(uuid, uuid, text, text, text) to service_role;

-- Intended for the existing authorized backend operator only. The caller verifies
-- field identity, source hashes and review evidence before sealing the new revision.
create function public.enrollment_translation_correct_p1(
  p_application uuid, p_revision integer, p_payload text, p_sha256 text, p_actor text
) returns boolean language plpgsql set search_path to '' as $$
declare prior integer;
begin
  perform 1 from website_private.enrollment_translation_jobs
    where application_id = p_application and stage = 'translation' and lease_id is null
      and status in ('review_required', 'manual_intervention') for update;
  if not found then return false; end if;
  select coalesce(max(revision), 0) into prior from website_private.enrollment_translation_revisions
    where application_id = p_application;
  if prior is distinct from p_revision then return false; end if;
  if p_actor is null or p_actor !~ '^staff:[0-9a-f-]{36}$' then raise exception 'Invalid translation reviewer'; end if;
  insert into website_private.enrollment_translation_revisions(application_id, revision, payload_enc, payload_sha256, actor)
    values(p_application, prior + 1, p_payload, p_sha256, p_actor);
  update website_private.enrollment_translation_jobs
    set status = 'pending', due_at = now(), attempt = 0, updated_at = now() where application_id = p_application;
  return true;
end
$$;
revoke all on function public.enrollment_translation_correct_p1(uuid, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.enrollment_translation_correct_p1(uuid, integer, text, text, text) to service_role;
