-- Consent wording identifiers for records created from this release on (approved December 1, 2026 wording).
-- Several database functions wrote the earlier identifiers (COMMS-1.0, NL-1.0) or none. This replaces ONLY those functions so that newly
-- recorded administrator, verified-link and unsubscribe records carry the identifiers in enrollment/agreements.mjs (CONSENT_WORDING).
-- No existing row is inserted, updated or deleted here. Function owners, grants and signatures are unchanged (create or replace).
-- Newsletter consent recorded by staff from their own evidence keeps the marker 'documented': no website wording was shown for it.
-- Publish together with the website and Edge Functions of the same release; applying it earlier would label records with unpublished wording.

-- One place for the identifiers used inside the database. enrollment/test/targeted-consent-labels.mjs fails if it drifts from CONSENT_WORDING.
create or replace function website_private.consent_wording(p_kind text) returns text language sql immutable set search_path to '' as $$
  select case p_kind when 'comms' then 'COMMS-1.1' when 'emergency' then 'EM-1.1' when 'newsletter' then 'NL-1.1' end
$$;
revoke all on function website_private.consent_wording(text) from public, anon, authenticated;
grant execute on function website_private.consent_wording(text) to service_role;

create or replace function public.marketing_unsubscribe_p3(p_email text, p_source text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare em text := lower(btrim(coalesce(p_email, ''))); cid uuid; cur text; lang text;
begin
  select id, status, language into cid, cur, lang from website_private.marketing_contacts where email = em for update;
  if cid is null then return jsonb_build_object('ok', true, 'action', 'unknown'); end if;
  if cur = 'subscribed' then
    update website_private.marketing_contacts set status = 'unsubscribed', unsubscribed_at = now(), status_changed_at = now(), updated_at = now() where id = cid;
    insert into website_private.marketing_consent_events (contact_id, event, source, language, consent_version) values (cid, 'unsubscribe', coalesce(p_source, 'unsubscribe'), lang, website_private.consent_wording('newsletter'));
  end if;
  return jsonb_build_object('ok', true, 'action', case when cur = 'subscribed' then 'unsubscribed' else 'kept_' || cur end);
end $$;

create or replace function public.contact_marketing_p4(p_id uuid, p_action text, p_evidence text, p_actor text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare cur text;
begin
  select status into cur from website_private.marketing_contacts where id = p_id for update; if not found then return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_action = 'unsubscribe' then
    update website_private.marketing_contacts set status = 'unsubscribed', unsubscribed_at = pg_catalog.now(), status_changed_at = pg_catalog.now(), confirm_requested_at = null where id = p_id and status in ('subscribed', 'pending_confirmation', 'none', 'declined');
    insert into website_private.marketing_consent_events (contact_id, event, source, language, consent_version) select id, 'admin_unsubscribe', 'admin:' || coalesce(p_actor, '?'), language, website_private.consent_wording('newsletter') from website_private.marketing_contacts where id = p_id;
  elsif p_action = 'documented_consent' then
    if cur in ('unsubscribed', 'declined') then return pg_catalog.jsonb_build_object('ok', false, 'error', 'optout_requires_verified_consent'); end if;
    if coalesce(pg_catalog.length(pg_catalog.btrim(p_evidence)), 0) < 10 then return pg_catalog.jsonb_build_object('ok', false, 'error', 'evidence_required'); end if;
    update website_private.marketing_contacts set status = 'subscribed', source = 'admin-documented', subscribed_at = pg_catalog.now(), status_changed_at = pg_catalog.now(), consent_version = 'documented' where id = p_id;
    insert into website_private.marketing_consent_events (contact_id, event, source, language, consent_version) select id, 'documented_consent', 'admin:' || coalesce(p_actor, '?'), language, 'documented' from website_private.marketing_contacts where id = p_id;
  elsif p_action = 'request_confirmation' then
    update website_private.marketing_contacts set confirm_requested_at = pg_catalog.now() where id = p_id;
  else return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid_action'); end if;
  perform website_private.audit(p_actor, 'marketing_' || p_action, p_id, pg_catalog.jsonb_build_object('evidence_len', coalesce(pg_catalog.length(p_evidence), 0)));
  return pg_catalog.jsonb_build_object('ok', true);
end $$;

create or replace function public.contact_verified_p4(p_id uuid, p_action text, p_lang text, p_event_key text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare act text;
begin
  if not exists (select 1 from website_private.marketing_contacts where id = p_id) then return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  act := website_private.marketing_apply(p_id, case p_action when 'confirm' then 'yes' else 'no' end, 'verified', 'email-link', coalesce(p_lang, 'en'), website_private.consent_wording('newsletter'), null, p_event_key);
  return pg_catalog.jsonb_build_object('ok', true, 'action', act);
end $$;

create or replace function public.contact_delivery_event_p4(p_event_id text, p_type text, p_email text, p_detail text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare em text := website_private.norm_email(p_email); cid uuid; cur text;
begin
  if p_event_id is not null then
    insert into website_private.comms_webhook_events (event_id, type) values (p_event_id, p_type) on conflict do nothing;
    if not found then return pg_catalog.jsonb_build_object('ok', true, 'action', 'duplicate'); end if;
  end if;
  select id, status into cid, cur from website_private.marketing_contacts where email = em for update; if cid is null then return pg_catalog.jsonb_build_object('ok', true, 'action', 'unknown_contact'); end if;
  if p_type = 'bounced' then update website_private.marketing_contacts set deliverability = 'bounced', suppression_reason = pg_catalog.left(p_detail, 200) where id = cid;
  elsif p_type = 'suppressed' then update website_private.marketing_contacts set deliverability = case when deliverability = 'ok' then 'suppressed' else deliverability end, suppression_reason = pg_catalog.left(p_detail, 200) where id = cid;
  elsif p_type in ('complained', 'provider_unsubscribed') then
    if p_type = 'complained' then update website_private.marketing_contacts set deliverability = 'complained', suppression_reason = 'spam complaint' where id = cid; end if;
    if cur = 'subscribed' then
      update website_private.marketing_contacts set status = 'unsubscribed', unsubscribed_at = pg_catalog.now(), status_changed_at = pg_catalog.now() where id = cid;
      insert into website_private.marketing_consent_events (contact_id, event, source, language, consent_version) select id, 'provider_unsubscribe', 'resend:' || p_type, language, website_private.consent_wording('newsletter') from website_private.marketing_contacts where id = cid;
    end if;
  else return pg_catalog.jsonb_build_object('ok', true, 'action', 'ignored'); end if; -- includes provider "subscribed": a stale or external change can never restore a subscription
  return pg_catalog.jsonb_build_object('ok', true, 'action', p_type);
end $$;

create or replace function public.channel_consent_set_p5(p_contact uuid, p_channel text, p_action text, p_destination text, p_type text, p_actor text, p_evidence text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare dest text; n integer := 0; r record; ex record; em text;
begin
  if p_channel not in ('telephone_text', 'operational_email') or p_action not in ('withdraw', 'grant') then return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  select email into em from website_private.marketing_contacts where id = p_contact; if not found then return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_action = 'withdraw' then
    for r in select * from website_private.contact_channel_consents where contact_id = p_contact and channel = p_channel and status <> 'withdrawn'
        and (p_destination is null or destination = case when p_channel = 'telephone_text' then website_private.consent_phone(p_destination) else p_destination end) loop
      update website_private.contact_channel_consents set status = 'withdrawn', withdrawn_at = pg_catalog.now(), status_changed_at = pg_catalog.now() where id = r.id;
      insert into website_private.contact_channel_consent_events (consent_id, contact_id, channel, destination, destination_type, event, source, actor, evidence)
        values (r.id, p_contact, p_channel, r.destination, r.destination_type, 'admin_withdrawn', 'administrator', p_actor, pg_catalog.left(p_evidence, 500)); n := n + 1;
    end loop;
    if n = 0 then -- nothing recorded yet: record the withdrawal itself so a later unverified "yes" cannot reinstate it
      dest := case when p_channel = 'operational_email' then em else website_private.consent_phone(coalesce(p_destination, '')) end;
      if dest is null then return pg_catalog.jsonb_build_object('ok', false, 'error', 'destination_required'); end if;
      insert into website_private.contact_channel_consents (contact_id, channel, destination, destination_type, status, withdrawn_at, consent_version, source)
        values (p_contact, p_channel, dest, case when p_channel = 'operational_email' then 'email' else 'unknown' end, 'withdrawn', pg_catalog.now(), website_private.consent_wording('comms'), 'administrator') on conflict (contact_id, channel, destination) do nothing returning * into ex;
      insert into website_private.contact_channel_consent_events (consent_id, contact_id, channel, destination, destination_type, event, source, actor, evidence, consent_version)
        select id, p_contact, channel, destination, destination_type, 'admin_withdrawn', 'administrator', p_actor, pg_catalog.left(p_evidence, 500), consent_version from website_private.contact_channel_consents where contact_id = p_contact and channel = p_channel and destination = dest;
      n := 1;
    end if;
  else
    if pg_catalog.btrim(coalesce(p_evidence, '')) = '' then return pg_catalog.jsonb_build_object('ok', false, 'error', 'evidence_required'); end if;
    dest := case when p_channel = 'operational_email' then em else website_private.consent_phone(coalesce(p_destination, '')) end;
    if dest is null then return pg_catalog.jsonb_build_object('ok', false, 'error', 'destination_required'); end if;
    insert into website_private.contact_channel_consents (contact_id, channel, destination, destination_type, status, authorized_at, consent_version, source)
      values (p_contact, p_channel, dest, case when p_channel = 'operational_email' then 'email' else coalesce(nullif(p_type, ''), 'unknown') end, 'granted', pg_catalog.now(), website_private.consent_wording('comms'), 'administrator')
      on conflict (contact_id, channel, destination) do update set status = 'granted', authorized_at = pg_catalog.now(), withdrawn_at = null, status_changed_at = pg_catalog.now(),
        consent_version = excluded.consent_version, consent_sha256 = null, language = null, source = excluded.source, application_ref = null;
    insert into website_private.contact_channel_consent_events (consent_id, contact_id, channel, destination, destination_type, event, source, actor, evidence, consent_version)
      select id, p_contact, channel, destination, destination_type, 'admin_granted', 'administrator', p_actor, pg_catalog.left(p_evidence, 500), consent_version from website_private.contact_channel_consents where contact_id = p_contact and channel = p_channel and destination = dest;
    n := 1;
  end if;
  perform website_private.audit(p_actor, 'channel_consent_' || p_action, p_contact, pg_catalog.jsonb_build_object('channel', p_channel, 'changed', n));
  return pg_catalog.jsonb_build_object('ok', true, 'changed', n);
end $$;

create or replace function public.emergency_preference_set_p6(p_contact uuid,p_opt_out boolean,p_evidence text,p_actor text) returns jsonb language plpgsql security definer set search_path to '' as $$
begin
 if p_opt_out is null or pg_catalog.length(pg_catalog.btrim(coalesce(p_evidence,'')))<3 then return pg_catalog.jsonb_build_object('ok',false,'error','evidence_required'); end if;
 update website_private.marketing_contacts set emergency_opt_out_at=case when p_opt_out then coalesce(emergency_opt_out_at,pg_catalog.now()) else null end where id=p_contact;
 if not found then return pg_catalog.jsonb_build_object('ok',false,'error','not_found'); end if;
 perform website_private.audit(p_actor,case when p_opt_out then 'emergency_email_opt_out' else 'emergency_email_reauthorized' end,p_contact,pg_catalog.jsonb_build_object('evidence',pg_catalog.left(p_evidence,500),'version',website_private.consent_wording('emergency')));
 return public.emergency_preference_get_p6(p_contact);
end $$;
