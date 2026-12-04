-- Admit the prospective form to the existing private publication and translation pipeline.
create or replace function public.enrollment_translation_original_p1(p_id uuid, p_source text, p_patch jsonb, p_agreements jsonb)
returns boolean language plpgsql set search_path to '' as $$
declare a website_private.enrollment_applications%rowtype;
begin
  select * into a from website_private.enrollment_applications where id = p_id for update;
  if not found or a.language not in ('es','fr','ar','sw') or a.form_version not in ('1.3.0-E2','1.3.0-E3') then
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
