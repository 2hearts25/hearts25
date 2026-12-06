-- Parent Portal supplemental submissions (release 2026-12-06). Applied to production 2026-12-06 under the backend authorization; public intake flag OFF.
-- A supplemental form never creates an enrollment application or a new child folder. It reuses the existing upload sessions,
-- encrypted storage, Drive reservation table and Resend delivery. Service-role only, RLS on, no public policies.

create table if not exists website_private.supplemental_submissions (
  id                  uuid primary key default gen_random_uuid(),
  reference           text not null unique check (reference ~ '^H2H-S-[0-9]{8}-[0-9A-F]{8}$'),
  idem_hash           text not null unique,                      -- HMAC of the browser's one-time submission key
  form_id             text not null check (form_id ~ '^[a-z0-9-]{3,60}$'),
  form_version        text not null,
  mode                text not null check (mode in ('online','upload')),
  language            text not null check (language in ('en','es','fr','ar','sw')),
  payload_enc         text not null,                             -- AES-256-GCM sealed JSON (identity, answers, signature)
  payload_sha256      text not null,
  source_fingerprint  text,
  is_test             boolean not null default false,       -- restricted synthetic acceptance submission (test token); segregated filing and recipients
  status              text not null default 'received_pending_review' check (status in ('received_pending_review','reviewed','closed')),
  -- Drive routing decision. 'child_folder' only with a server-verified enrollment reference + date of birth and an existing reserved folder.
  route               text not null default 'pending' check (route in ('pending','child_folder','supplemental','supplemental_reconcile')),
  matched_application uuid references website_private.enrollment_applications(id),
  pdf_status          text not null default 'pending' check (pdf_status in ('pending','generated','failed','not_applicable')),
  pdf_path            text,
  pdf_sha256          text,
  pdf_bytes           integer,
  translation_status  text not null default 'pending' check (translation_status in ('pending','not_required','translated','unavailable')),
  drive_status        text not null default 'pending' check (drive_status in ('pending','archived','failed','disabled')),
  staff_email_status  text not null default 'pending' check (staff_email_status in ('pending','sent','failed')),
  staff_email_id      text,
  family_email_status text not null default 'pending' check (family_email_status in ('pending','sent','failed','skipped')),
  family_email_id     text,
  attempts            integer not null default 0,
  retry_at            timestamptz not null default now(),
  last_error          text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists supplemental_due_idx on website_private.supplemental_submissions (retry_at)
  where pdf_status <> 'generated' or drive_status = 'pending' or staff_email_status <> 'sent' or family_email_status = 'pending';
create index if not exists supplemental_source_idx on website_private.supplemental_submissions (source_fingerprint, created_at desc);
alter table website_private.supplemental_submissions enable row level security;
revoke all on website_private.supplemental_submissions from public, anon, authenticated;
grant select, insert, update on website_private.supplemental_submissions to service_role;

-- Uploaded files are reused from the existing upload sessions; a session belongs to one application OR one supplemental submission.
alter table website_private.enrollment_upload_sessions add column if not exists supplemental_id uuid references website_private.supplemental_submissions(id);
alter table website_private.enrollment_documents add column if not exists supplemental_id uuid references website_private.supplemental_submissions(id);
create index if not exists enrollment_documents_supplemental_idx on website_private.enrollment_documents (supplemental_id) where supplemental_id is not null;

insert into website_private.feature_flags (key, enabled, note) values
  ('supplemental_submissions', false, 'Parent Portal online completion and completed-form upload (release 2026-12-06). Off until management authorizes production.')
on conflict (key) do nothing;

-- Create (idempotent). A retried request with the same key returns the stored reference and never creates a second record,
-- second file association or second email. Files must be stored, structurally checked uploads of THIS session.
create or replace function public.supplemental_create_p1(p_idem text, p_form text, p_version text, p_mode text, p_language text,
  p_payload text, p_sha256 text, p_source text, p_token_hash text, p_docs jsonb, p_test boolean default false) returns jsonb
language plpgsql set search_path to '' as $f$
declare existing website_private.supplemental_submissions; s website_private.enrollment_upload_sessions; v_id uuid := gen_random_uuid();
  v_ref text; recent integer; want jsonb; d website_private.enrollment_documents; n integer := 0;
begin
  select * into existing from website_private.supplemental_submissions where idem_hash = p_idem;
  if found then return pg_catalog.jsonb_build_object('ok', true, 'duplicate', true, 'reference', existing.reference, 'id', existing.id); end if;
  if p_source is not null then
    select count(*) into recent from website_private.supplemental_submissions where source_fingerprint = p_source and created_at > now() - interval '1 hour';
    if recent >= 12 then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'rate'); end if;
  end if;
  if pg_catalog.jsonb_array_length(coalesce(p_docs, '[]'::jsonb)) > 0 then
    select * into s from website_private.enrollment_upload_sessions where token_hash = p_token_hash for update;
    if not found or s.status <> 'open' or s.application_id is not null or s.supplemental_id is not null then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'session');
    end if;
    for want in select * from pg_catalog.jsonb_array_elements(p_docs) loop
      select * into d from website_private.enrollment_documents where id = (want->>'id')::uuid and session_id = s.id
        and category = want->>'category' and status = 'stored' and scan_status in ('structure_checked','released');
      if not found then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'documents'); end if;
      n := n + 1;
    end loop;
  end if;
  v_ref := 'H2H-S-' || pg_catalog.to_char(now() at time zone 'America/New_York', 'YYYYMMDD') || '-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.md5(v_id::text), 1, 8));
  insert into website_private.supplemental_submissions (id, reference, idem_hash, form_id, form_version, mode, language, payload_enc, payload_sha256, source_fingerprint, is_test,
    pdf_status, translation_status)
  values (v_id, v_ref, p_idem, p_form, p_version, p_mode, p_language, p_payload, p_sha256, p_source, coalesce(p_test, false),
    'pending', case when p_language = 'en' or p_mode = 'upload' then 'not_required' else 'pending' end);
  if n > 0 then
    update website_private.enrollment_documents set supplemental_id = v_id
     where session_id = s.id and id in (select (x->>'id')::uuid from pg_catalog.jsonb_array_elements(p_docs) x);
    insert into website_private.enrollment_document_access_log (document_id, action, actor, detail)
      select (x->>'id')::uuid, 'attach', 'system', 'supplemental' from pg_catalog.jsonb_array_elements(p_docs) x;
    update website_private.enrollment_upload_sessions set status = 'attached', supplemental_id = v_id where id = s.id;
    -- files uploaded in this session but not referenced by the submission are retired for the existing cleanup
    update website_private.enrollment_documents set status = 'abandoned' where session_id = s.id and supplemental_id is null and status in ('uploading','stored');
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'duplicate', false, 'reference', v_ref, 'id', v_id);
exception when unique_violation then
  select * into existing from website_private.supplemental_submissions where idem_hash = p_idem;
  if found then return pg_catalog.jsonb_build_object('ok', true, 'duplicate', true, 'reference', existing.reference, 'id', existing.id); end if;
  raise;
end $f$;

create or replace function public.supplemental_existing_p1(p_idem text) returns jsonb
language sql stable set search_path to '' as $f$
  select pg_catalog.jsonb_build_object('reference', reference, 'id', id) from website_private.supplemental_submissions where idem_hash = p_idem;
$f$;

create or replace function public.supplemental_get_p1(p_reference text) returns jsonb
language sql stable set search_path to '' as $f$
  select pg_catalog.to_jsonb(x) || pg_catalog.jsonb_build_object('documents', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', d.id, 'category', d.category, 'mime', d.mime, 'bytes', d.bytes, 'sha256', d.sha256, 'object_path', d.object_path, 'filename_enc', d.filename_enc) order by d.created_at, d.id)
    from website_private.enrollment_documents d where d.supplemental_id = x.id and d.status = 'stored'), '[]'::jsonb))
  from website_private.supplemental_submissions x where x.reference = p_reference;
$f$;

-- Only processing columns can change; the sealed payload, form and identity of a submission are immutable.
create or replace function public.supplemental_update_p1(p_id uuid, p_patch jsonb) returns void
language plpgsql set search_path to '' as $f$
begin
  if exists (select 1 from pg_catalog.jsonb_object_keys(p_patch) k where k not in ('route','matched_application','pdf_status','pdf_path','pdf_sha256','pdf_bytes',
      'translation_status','drive_status','staff_email_status','staff_email_id','family_email_status','family_email_id','attempts','retry_at','last_error')) then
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
    last_error = case when p_patch ? 'last_error' then p_patch->>'last_error' else s.last_error end, updated_at = now()
  where s.id = p_id;
end $f$;

create or replace function public.supplemental_due_p1(p_limit integer) returns jsonb
language sql stable set search_path to '' as $f$
  select coalesce(pg_catalog.jsonb_agg(reference order by created_at), '[]'::jsonb) from (
    select reference, created_at from website_private.supplemental_submissions
     where retry_at <= now() and attempts < 12
       and (pdf_status not in ('generated','not_applicable') or drive_status = 'pending' or staff_email_status <> 'sent' or family_email_status = 'pending')
     order by created_at limit greatest(1, least(p_limit, 20))) q;
$f$;

-- Folder association for an EXISTING child: the reserved child folder of a verified application, or null. Never creates one.
create or replace function public.supplemental_child_folder_p1(p_archive text, p_application_reference text) returns text
language sql stable set search_path to '' as $f$
  select drive_id from website_private.enrollment_drive_items
   where archive = p_archive and item_key = 'folder:application:' || p_application_reference limit 1;
$f$;

revoke all on function public.supplemental_create_p1(text, text, text, text, text, text, text, text, text, jsonb, boolean), public.supplemental_get_p1(text),
  public.supplemental_update_p1(uuid, jsonb), public.supplemental_due_p1(integer), public.supplemental_child_folder_p1(text, text), public.supplemental_existing_p1(text) from public, anon, authenticated;
grant execute on function public.supplemental_create_p1(text, text, text, text, text, text, text, text, text, jsonb, boolean), public.supplemental_get_p1(text),
  public.supplemental_update_p1(uuid, jsonb), public.supplemental_due_p1(integer), public.supplemental_child_folder_p1(text, text), public.supplemental_existing_p1(text) to service_role;
