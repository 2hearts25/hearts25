-- Restore the preferred definitions after both historical migrations.
-- Existing evidence rows, function owners and grants are preserved.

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
    update website_private.marketing_contacts set status = 'subscribed', source = 'admin-documented', subscribed_at = pg_catalog.now(), status_changed_at = pg_catalog.now(), consent_version = 'documented', consent_sha256 = null where id = p_id;
    insert into website_private.marketing_consent_events (contact_id, event, source, language, consent_version) select id, 'documented_consent', 'admin:' || coalesce(p_actor, '?'), language, 'documented' from website_private.marketing_contacts where id = p_id;
  elsif p_action = 'request_confirmation' then
    update website_private.marketing_contacts set confirm_requested_at = pg_catalog.now() where id = p_id;
  else return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid_action'); end if;
  perform website_private.audit(p_actor, 'marketing_' || p_action, p_id, pg_catalog.jsonb_build_object('evidence_len', coalesce(pg_catalog.length(p_evidence), 0)));
  return pg_catalog.jsonb_build_object('ok', true);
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
