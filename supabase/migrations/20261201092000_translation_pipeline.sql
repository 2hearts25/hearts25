-- Enrollment and follow-up delivery still use the existing application and storage.
alter table website_private.enrollment_translation_jobs add column delivery_receipt jsonb;

create function public.enrollment_translation_original_p1(p_id uuid, p_source text, p_patch jsonb, p_agreements jsonb)
returns boolean language plpgsql set search_path to '' as $$
declare a website_private.enrollment_applications%rowtype;
begin
  select * into a from website_private.enrollment_applications where id = p_id for update;
  if not found or a.language not in ('es','fr','ar','sw') or a.form_version <> '1.3.0-E2' then
    raise exception 'Invalid original enrollment pair';
  end if;
  if a.pdf_status = 'generated' then return false; end if;
  perform public.enrollment_mark_p2(p_id, p_patch);
  insert into website_private.enrollment_translation_jobs(application_id, source_locale, source_revision)
    values (p_id, a.language, p_source);
  insert into website_private.enrollment_document_representations
    (application_id, source_revision, revision, kind, language, source_locale, classification, template_version,
     dictionary_version, agreement_versions, review_status, object_path, sha256, byte_count)
  select p_id, p_source, 1, d.kind, a.language, a.language, 'original', 'dual-pdf-1',
    coalesce(a.contract_version, a.form_version), p_agreements, 'not_required', p_patch->>d.path, p_patch->>d.sha,
    (p_patch->>d.bytes)::integer
  from (values ('ohio','pdf_path','pdf_sha256','pdf_bytes'), ('h2h','h2h_pdf_path','h2h_pdf_sha256','h2h_pdf_bytes')) d(kind,path,sha,bytes);
  return true;
end
$$;

create function public.enrollment_translation_context_p1(p_id uuid, p_lease uuid)
returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object('reference', a.reference, 'revision', to_jsonb(r), 'documents',
    (select coalesce(jsonb_agg(to_jsonb(d) order by d.kind),'[]'::jsonb)
     from website_private.enrollment_document_representations d
     where d.application_id = a.id and d.classification = 'translation' and d.source_revision = j.source_revision))
  from website_private.enrollment_translation_jobs j
  join website_private.enrollment_applications a on a.id = j.application_id
  left join lateral (
    select revision, payload_enc, payload_sha256 from website_private.enrollment_translation_revisions
    where application_id = a.id order by revision desc limit 1
  ) r on true
  where j.application_id = p_id and j.lease_id = p_lease and j.lease_until > now()
$$;

create function public.enrollment_translation_documents_p1(p_id uuid, p_lease uuid, p_documents jsonb)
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
    d.template_version, d.dictionary_version, d.agreement_versions, 'complete', d.object_path, d.sha256, d.byte_count
  from jsonb_to_recordset(p_documents) as d(kind text, template_version text, dictionary_version text,
    agreement_versions jsonb, object_path text, sha256 text, byte_count integer);
  return public.enrollment_translation_finish_p1(p_id, p_lease, 'advance');
end $$;

create function public.enrollment_translation_review_p1(p_id uuid)
returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object('source_revision', j.source_revision, 'revision', to_jsonb(r))
  from website_private.enrollment_translation_jobs j
  left join lateral (
    select revision, payload_enc, payload_sha256 from website_private.enrollment_translation_revisions
    where application_id = j.application_id order by revision desc limit 1
  ) r on true
  where j.application_id = p_id and j.stage = 'translation' and j.status in ('review_required','manual_intervention')
$$;

create function public.enrollment_translation_delivered_p1(p_id uuid, p_lease uuid, p_receipt jsonb)
returns boolean language plpgsql set search_path to '' as $$
begin
  update website_private.enrollment_translation_jobs set delivery_receipt = p_receipt
    where application_id = p_id and lease_id = p_lease and lease_until > now() and stage = 'delivery';
  if not found then return false; end if;
  return public.enrollment_translation_finish_p1(p_id, p_lease, 'advance');
end $$;

do $$ declare sig text; begin
  foreach sig in array array['enrollment_translation_original_p1(uuid,text,jsonb,jsonb)',
    'enrollment_translation_context_p1(uuid,uuid)', 'enrollment_translation_documents_p1(uuid,uuid,jsonb)',
    'enrollment_translation_review_p1(uuid)', 'enrollment_translation_delivered_p1(uuid,uuid,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', sig);
    execute format('grant execute on function public.%s to service_role', sig);
  end loop;
end $$;
