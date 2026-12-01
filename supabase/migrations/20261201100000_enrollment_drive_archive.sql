create table website_private.enrollment_drive_items (
  archive text not null,
  item_key text not null,
  drive_id text not null,
  uploaded_at timestamptz,
  primary key (archive, item_key),
  unique (archive, drive_id)
);
create table website_private.enrollment_drive_failures (
  archive text not null,
  object_path text not null,
  attempts integer not null default 1,
  retry_at timestamptz not null default now() + interval '5 minutes',
  primary key (archive, object_path)
);
alter table website_private.enrollment_drive_items enable row level security;
alter table website_private.enrollment_drive_failures enable row level security;
revoke all on website_private.enrollment_drive_items, website_private.enrollment_drive_failures from public, anon, authenticated;
grant select, insert, update on website_private.enrollment_drive_items to service_role;
grant select, insert, update, delete on website_private.enrollment_drive_failures to service_role;

create function public.enrollment_drive_due_p1(p_archive text, p_since timestamptz, p_limit integer)
returns jsonb language sql set search_path to '' as $$
  with applications as (
    select id, reference, language, created_at, pdf_path, pdf_sha256, h2h_pdf_path, h2h_pdf_sha256
      from website_private.enrollment_applications where created_at >= p_since and pdf_status = 'generated'
  ), documents as (
    select a.id as application_id, a.reference, a.created_at, a.language, o.kind, o.object_path, o.sha256,
      'original'::text as classification, null::text as source_revision,
      exists (select 1 from website_private.enrollment_document_representations r
              where r.object_path = o.object_path and r.classification = 'original') as localized
    from applications a cross join lateral (values
      ('ohio', a.pdf_path, a.pdf_sha256), ('h2h', a.h2h_pdf_path, a.h2h_pdf_sha256)
    ) o(kind, object_path, sha256)
    union all
    select a.id, a.reference, a.created_at, r.language, r.kind, r.object_path, r.sha256,
      r.classification, r.source_revision, true
    from applications a join website_private.enrollment_document_representations r on r.application_id = a.id
    where r.classification = 'translation'
  ), due as (
    select d.* from documents d
    left join website_private.enrollment_drive_items i on i.archive = p_archive and i.item_key = 'pdf:' || d.object_path
    left join website_private.enrollment_drive_failures f on f.archive = p_archive and f.object_path = d.object_path
    where d.object_path is not null and d.sha256 is not null and i.uploaded_at is null
      and (f.retry_at is null or f.retry_at <= now())
    order by d.created_at, d.reference, d.classification, d.kind
    limit least(greatest(p_limit, 1), 20)
  ) select coalesce(jsonb_agg(to_jsonb(due)), '[]'::jsonb) from due
$$;

create function public.enrollment_drive_reserve_p1(p_archive text, p_key text, p_id text default null)
returns text language plpgsql set search_path to '' as $$
declare result text;
begin
  if p_id is not null then
    insert into website_private.enrollment_drive_items(archive, item_key, drive_id)
    values (p_archive, p_key, p_id) on conflict (archive, item_key) do nothing;
  end if;
  select drive_id into result from website_private.enrollment_drive_items where archive = p_archive and item_key = p_key;
  return result;
end $$;

create function public.enrollment_drive_finish_p1(p_archive text, p_path text, p_success boolean)
returns void language plpgsql set search_path to '' as $$
begin
  if p_success then
    update website_private.enrollment_drive_items set uploaded_at = coalesce(uploaded_at, now())
    where archive = p_archive and item_key = 'pdf:' || p_path;
    delete from website_private.enrollment_drive_failures where archive = p_archive and object_path = p_path;
  else
    insert into website_private.enrollment_drive_failures as f(archive, object_path)
    select p_archive, p_path where not exists (
      select 1 from website_private.enrollment_drive_items
      where archive = p_archive and item_key = 'pdf:' || p_path and uploaded_at is not null
    )
    on conflict (archive, object_path) do update
    set attempts = f.attempts + 1, retry_at = now() + make_interval(mins => 5 * least(f.attempts + 1, 12));
  end if;
end $$;

revoke all on function public.enrollment_drive_due_p1(text, timestamptz, integer),
  public.enrollment_drive_reserve_p1(text, text, text), public.enrollment_drive_finish_p1(text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.enrollment_drive_due_p1(text, timestamptz, integer),
  public.enrollment_drive_reserve_p1(text, text, text), public.enrollment_drive_finish_p1(text, text, boolean) to service_role;
