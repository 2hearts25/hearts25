-- Reuse the existing archive reservations and retry ledger. These APIs and the private view
-- are available only to the service role. A staff release and a finalized attachment are required.
create view website_private.enrollment_drive_released_support
with (security_invoker = true) as
select d.id as document_id, a.id as application_id, a.reference, a.created_at, d.object_path,
       d.sha256, d.mime, d.bytes, d.filename_enc
from website_private.enrollment_documents d
join website_private.enrollment_upload_sessions s on s.id = d.session_id
join website_private.enrollment_applications a on a.id = d.application_id
where a.finalize_status = 'done'
  and s.status = 'attached' and s.application_id = a.id
  and d.status = 'stored' and d.stored_at is not null and d.deleted_at is null
  and d.scan_status = 'released' and d.review_status = 'accepted'
  and d.reviewed_at is not null and nullif(d.reviewed_by, '') is not null
  and d.key_version = 1 and d.sha256 ~ '^[0-9a-f]{64}$'
  and d.mime in ('application/pdf', 'image/jpeg', 'image/png') and d.bytes between 1 and 10485760
  and d.object_path = 'sessions/' || s.id::text || '/' || d.id::text
  and nullif(d.filename_enc, '') is not null;

revoke all on website_private.enrollment_drive_released_support from public, anon, authenticated;
grant select on website_private.enrollment_drive_released_support to service_role;

create function public.enrollment_drive_due_p2(p_archive text, p_since timestamptz, p_limit integer)
returns jsonb language sql stable set search_path to '' as $$
  with supporting as (
    select d.*
    from website_private.enrollment_drive_released_support d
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
  -- and the unneeded slot automatically returns to PDFs when there is no released file.
  select public.enrollment_drive_due_p1(p_archive, p_since, budget.pdf_slots)
    || coalesce((select jsonb_agg(to_jsonb(supporting)) from supporting), '[]'::jsonb)
  from budget
$$;

create function public.enrollment_drive_support_current_p2(p_document uuid, p_application uuid, p_sha text)
returns boolean language sql stable set search_path to '' as $$
  select exists (select 1 from website_private.enrollment_drive_released_support
    where document_id = p_document and application_id = p_application and sha256 = p_sha)
$$;

-- Generalize the existing database receipt and backoff rules without rekeying historical PDF entries.
create function website_private.enrollment_drive_finish_item(
  p_archive text, p_key text, p_failure_key text, p_success boolean)
returns void language plpgsql set search_path to '' as $$
begin
  if p_success then
    update website_private.enrollment_drive_items set uploaded_at = coalesce(uploaded_at, now())
    where archive = p_archive and item_key = p_key;
    delete from website_private.enrollment_drive_failures where archive = p_archive and object_path = p_failure_key;
  else
    insert into website_private.enrollment_drive_failures as f(archive, object_path)
    select p_archive, p_failure_key where not exists (
      select 1 from website_private.enrollment_drive_items
      where archive = p_archive and item_key = p_key and uploaded_at is not null
    )
    on conflict (archive, object_path) do update
    set attempts = f.attempts + 1, retry_at = now() + make_interval(mins => 5 * least(f.attempts + 1, 12));
  end if;
end $$;

create or replace function public.enrollment_drive_finish_p1(p_archive text, p_path text, p_success boolean)
returns void language sql set search_path to '' as $$
  select website_private.enrollment_drive_finish_item(p_archive, 'pdf:' || p_path, p_path, p_success)
$$;

create function public.enrollment_drive_support_finish_p2(
  p_archive text, p_document uuid, p_application uuid, p_sha text, p_success boolean)
returns void language plpgsql set search_path to '' as $$
declare item text := 'support:' || p_document::text;
begin
  if p_success then
    -- Serialize the receipt with a staff review update to the document row.
    perform 1 from website_private.enrollment_documents where id = p_document for update;
    p_success := public.enrollment_drive_support_current_p2(p_document, p_application, p_sha);
  end if;
  perform website_private.enrollment_drive_finish_item(p_archive, item, item, p_success);
end $$;

revoke all on function public.enrollment_drive_due_p2(text, timestamptz, integer),
  public.enrollment_drive_support_current_p2(uuid, uuid, text),
  website_private.enrollment_drive_finish_item(text, text, text, boolean),
  public.enrollment_drive_support_finish_p2(text, uuid, uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.enrollment_drive_due_p2(text, timestamptz, integer),
  public.enrollment_drive_support_current_p2(uuid, uuid, text),
  website_private.enrollment_drive_finish_item(text, text, text, boolean),
  public.enrollment_drive_support_finish_p2(text, uuid, uuid, text, boolean) to service_role;
