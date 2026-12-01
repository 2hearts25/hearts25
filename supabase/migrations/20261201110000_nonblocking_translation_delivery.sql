-- Counterparts may contain flagged answers. Their review status describes the immutable delivered snapshot.
alter table website_private.enrollment_document_representations
  drop constraint enrollment_document_representations_review_status_check,
  drop constraint enrollment_document_representations_check,
  add constraint enrollment_document_representations_review_status_check check (
    (classification = 'original' and language = source_locale and review_status = 'not_required')
    or (classification = 'translation' and language = 'en' and source_locale <> 'en'
      and review_status in ('complete', 'verification_required'))
  );

create or replace function public.enrollment_translation_documents_p1(p_id uuid, p_lease uuid, p_documents jsonb)
returns boolean language plpgsql set search_path to '' as $$
declare j website_private.enrollment_translation_jobs%rowtype;
begin
  select * into j from website_private.enrollment_translation_jobs
    where application_id = p_id and lease_id = p_lease and lease_until > now() and stage = 'render' for update;
  if not found then return false; end if;
  if jsonb_array_length(p_documents) <> 2 or not (p_documents @> '[{"kind":"ohio"},{"kind":"h2h"}]') then
    raise exception 'Expected one complete counterpart pair';
  end if;
  insert into website_private.enrollment_document_representations
    (application_id, source_revision, revision, kind, language, source_locale, classification,
     template_version, dictionary_version, agreement_versions, review_status, object_path, sha256, byte_count)
  select p_id, j.source_revision, 1, d.kind, 'en', j.source_locale, 'translation',
    d.template_version, d.dictionary_version, d.agreement_versions, coalesce(d.review_status, 'complete'),
    d.object_path, d.sha256, d.byte_count
  from jsonb_to_recordset(p_documents) as d(kind text, template_version text, dictionary_version text,
    agreement_versions jsonb, review_status text, object_path text, sha256 text, byte_count integer);
  return public.enrollment_translation_finish_p1(p_id, p_lease, 'advance');
end $$;

create or replace function public.enrollment_translation_review_p1(p_id uuid)
returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object('source_revision', j.source_revision, 'revision', to_jsonb(r))
  from website_private.enrollment_translation_jobs j
  left join lateral (
    select revision, payload_enc, payload_sha256 from website_private.enrollment_translation_revisions
    where application_id = j.application_id order by revision desc limit 1
  ) r on true
  where j.application_id = p_id and r.revision is not null
$$;

create or replace function public.enrollment_translation_correct_p1(
  p_application uuid, p_revision integer, p_payload text, p_sha256 text, p_actor text
) returns boolean language plpgsql set search_path to '' as $$
declare prior integer;
begin
  -- Serialize with render and delivery. Corrections append evidence without scheduling a second pair.
  perform 1 from website_private.enrollment_translation_jobs
    where application_id = p_application and stage in ('render', 'delivery', 'complete')
      and (lease_until is null or lease_until <= now()) for update;
  if not found then return false; end if;
  select coalesce(max(revision), 0) into prior from website_private.enrollment_translation_revisions
    where application_id = p_application;
  if prior is distinct from p_revision then return false; end if;
  if p_actor is null or p_actor !~ '^staff:[0-9a-f-]{36}$' then raise exception 'Invalid translation reviewer'; end if;
  insert into website_private.enrollment_translation_revisions(application_id, revision, payload_enc, payload_sha256, actor)
    values(p_application, prior + 1, p_payload, p_sha256, p_actor);
  return true;
end
$$;

-- Resume jobs held solely by the previous approval requirement.
update website_private.enrollment_translation_jobs
  set stage = 'render', status = 'pending', due_at = now(), attempt = 0,
      lease_id = null, lease_until = null, updated_at = now()
  where stage = 'translation' and status in ('review_required', 'manual_intervention');
