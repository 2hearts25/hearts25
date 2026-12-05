-- Reuse the existing archive reservations and retry ledger. These APIs and the private view
-- are available only to the service role. Structural validation and finalized attachment
-- govern archival eligibility independently of staff review.
create view website_private.enrollment_drive_eligible_support
with (security_invoker = true) as
select d.id as document_id, a.id as application_id, a.reference, a.created_at, d.object_path,
       d.sha256, d.mime, d.bytes, d.filename_enc
from website_private.enrollment_documents d
join website_private.enrollment_upload_sessions s on s.id = d.session_id
join website_private.enrollment_applications a on a.id = d.application_id
where a.finalize_status = 'done'
  and s.status = 'attached' and s.application_id = a.id
  and d.status = 'stored' and d.stored_at is not null and d.deleted_at is null
  and d.scan_status in ('structure_checked', 'released') and d.review_status <> 'rejected'
  and d.key_version = 1 and d.sha256 ~ '^[0-9a-f]{64}$'
  and d.mime in ('application/pdf', 'image/jpeg', 'image/png') and d.bytes between 1 and 10485760
  and d.object_path = 'sessions/' || s.id::text || '/' || d.id::text
  and nullif(d.filename_enc, '') is not null;

revoke all on website_private.enrollment_drive_eligible_support from public, anon, authenticated;
grant select on website_private.enrollment_drive_eligible_support to service_role;

create function public.enrollment_drive_due_p2(p_archive text, p_since timestamptz, p_limit integer)
returns jsonb language sql stable set search_path to '' as $$
  with supporting as (
    select d.*
    from website_private.enrollment_drive_eligible_support d
    left join website_private.enrollment_drive_items i
      on i.archive = p_archive and i.item_key = 'support:' || d.document_id::text
    left join website_private.enrollment_drive_failures f
      on f.archive = p_archive and f.object_path = 'support:' || d.document_id::text
    where d.created_at >= p_since and i.uploaded_at is null
      and (f.retry_at is null or f.retry_at <= now())
    order by d.created_at, d.reference, d.document_id
    limit 1
  ), budget as (
    select least(greatest(coalesce(p_limit, 2), 2), 20) - count(*)::integer as pdf_slots from supporting
  )
  -- Use at most one supporting file per sweep. A busy schedule retains a PDF slot,
  -- and the unneeded slot automatically returns to PDFs when there is no eligible file.
  select public.enrollment_drive_due_p1(p_archive, p_since, budget.pdf_slots)
    || coalesce((select jsonb_agg(to_jsonb(supporting)) from supporting), '[]'::jsonb)
  from budget
$$;

create function public.enrollment_drive_support_current_p2(p_document uuid, p_application uuid, p_sha text)
returns boolean language sql stable set search_path to '' as $$
  select exists (select 1 from website_private.enrollment_drive_eligible_support
    where document_id = p_document and application_id = p_application and sha256 = p_sha)
$$;

create function public.enrollment_drive_support_finish_p2(
  p_archive text, p_document uuid, p_application uuid, p_sha text, p_success boolean)
returns void language plpgsql set search_path to '' as $$
declare item text := 'support:' || p_document::text;
begin
  if p_success then
    -- Serialize receipt creation with changes to the document's eligibility.
    perform 1 from website_private.enrollment_documents where id = p_document for update;
    p_success := public.enrollment_drive_support_current_p2(p_document, p_application, p_sha);
  end if;
  if p_success then
    update website_private.enrollment_drive_items set uploaded_at = coalesce(uploaded_at, now())
    where archive = p_archive and item_key = item;
    if not found then return; end if;
  elsif exists (select 1 from website_private.enrollment_drive_items
    where archive = p_archive and item_key = item and uploaded_at is not null) then
    return;
  end if;
  -- Reuse the existing retry ledger operations with a namespaced failure key.
  -- p1's PDF receipt lookup does not match supporting reservations.
  perform public.enrollment_drive_finish_p1(p_archive, item, p_success);
end $$;

revoke all on function public.enrollment_drive_due_p2(text, timestamptz, integer),
  public.enrollment_drive_support_current_p2(uuid, uuid, text),
  public.enrollment_drive_support_finish_p2(text, uuid, uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.enrollment_drive_due_p2(text, timestamptz, integer),
  public.enrollment_drive_support_current_p2(uuid, uuid, text),
  public.enrollment_drive_support_finish_p2(text, uuid, uuid, text, boolean) to service_role;
