
-- Independent emergency and newsletter preferences. Preserve existing global provider opt-outs.
alter table website_private.marketing_contacts add column if not exists emergency_opt_out_at timestamptz, add column if not exists emergency_revision bigint not null default 0;
create or replace function website_private.emergency_relationship(cid uuid) returns boolean language sql stable set search_path to '' as $$
 select exists(select 1 from website_private.contact_relationships r where r.contact_id=cid and ((r.kind='enrollment' and r.status in ('pending','active')) or (r.kind='employment' and r.status='active')))
$$;
create or replace function website_private.eligible(p_category text) returns table(contact_id uuid) language sql stable set search_path to '' as $$
 select c.id from website_private.marketing_contacts c where c.contact_restriction is null and c.deliverability='ok' and case p_category
 when 'newsletter' then c.status='subscribed'
 when 'critical' then website_private.emergency_relationship(c.id) and c.emergency_opt_out_at is null and not website_private.email_withdrawn(c.id)
 when 'operational' then not website_private.email_withdrawn(c.id) and exists(select 1 from website_private.contact_relationships r where r.contact_id=c.id and ((r.kind='enrollment' and r.status in ('pending','active')) or (r.kind='employment' and r.status='active') or (r.kind='service' and r.status='open')))
 when 'internal' then exists(select 1 from website_private.contact_relationships r where r.contact_id=c.id and r.kind='employment' and r.status='active')
 else false end
$$;
create or replace function website_private.contacts_sync_trg() returns trigger language plpgsql set search_path to '' as $$
begin
 if (new.status,new.first_name,new.last_name,new.email,new.deliverability,new.contact_restriction,new.emergency_opt_out_at,new.emergency_revision) is distinct from (old.status,old.first_name,old.last_name,old.email,old.deliverability,old.contact_restriction,old.emergency_opt_out_at,old.emergency_revision) then
  new.resend_sync_state:='pending'; new.updated_at:=pg_catalog.now();
 elsif (new.resend_contact_id,new.resend_sync_state,new.resend_synced_at,new.resend_synced_unsub) is distinct from (old.resend_contact_id,old.resend_sync_state,old.resend_synced_at,old.resend_synced_unsub) then new.updated_at:=old.updated_at;
 else new.updated_at:=pg_catalog.now(); end if;
 return new;
end $$;
create or replace function website_private.emergency_relationship_changed() returns trigger language plpgsql set search_path to '' as $$
begin
 if tg_op='UPDATE' and (old.contact_id,old.kind,old.status) is not distinct from (new.contact_id,new.kind,new.status) then return null; end if;
 if tg_op<>'INSERT' then update website_private.marketing_contacts set emergency_revision=emergency_revision+1 where id=old.contact_id; end if;
 if tg_op='INSERT' or (tg_op='UPDATE' and new.contact_id is distinct from old.contact_id) then update website_private.marketing_contacts set emergency_revision=emergency_revision+1 where id=new.contact_id; end if;
 return null;
end $$;
drop trigger if exists emergency_relationship_sync on website_private.contact_relationships;
create trigger emergency_relationship_sync after insert or update or delete on website_private.contact_relationships for each row execute function website_private.emergency_relationship_changed();
create or replace function website_private.emergency_channel_changed() returns trigger language plpgsql set search_path to '' as $$
begin
 if tg_op='UPDATE' and (old.contact_id,old.channel,old.status) is not distinct from (new.contact_id,new.channel,new.status) then return null; end if;
 if tg_op<>'INSERT' and old.channel='operational_email' then update website_private.marketing_contacts set emergency_revision=emergency_revision+1 where id=old.contact_id; end if;
 if tg_op<>'DELETE' and new.channel='operational_email' then update website_private.marketing_contacts set emergency_revision=emergency_revision+1 where id=new.contact_id; end if;
 return null;
end $$;
drop trigger if exists emergency_channel_sync on website_private.contact_channel_consents;
create trigger emergency_channel_sync after insert or update or delete on website_private.contact_channel_consents for each row execute function website_private.emergency_channel_changed();
create or replace function website_private.capture_apply(p jsonb) returns jsonb language plpgsql set search_path to '' as $$
declare u jsonb; cid uuid; rel jsonb:=p->'relationship'; nl jsonb:=p->'newsletter'; act text:='none'; cs jsonb:=null; em jsonb:=p->'emergency';
begin
 u:=website_private.contact_upsert(p,'capture'); cid:=(u->>'id')::uuid;
 if rel is not null and rel->>'kind' is not null then insert into website_private.contact_relationships(contact_id,kind,ref,status) values(cid,rel->>'kind',rel->>'ref',rel->>'status') on conflict(contact_id,kind,ref) do nothing; end if;
 if nl is not null and nl->>'choice' is not null then act:=website_private.marketing_apply(cid,nl->>'choice',coalesce(nl->>'trust','public'),coalesce(nl->>'source',p->>'source'),coalesce(p->>'language','en'),nl->>'version',nl->>'sha',nl->>'event_key'); end if;
 if p->'consents' is not null then cs:=website_private.consent_apply(cid,pg_catalog.lower(pg_catalog.btrim(p->>'email')),p->'consents'||pg_catalog.jsonb_build_object('language',coalesce(p->>'language','en'),'source',coalesce(p->>'source','enrollment-application'))); end if;
 if em->>'choice'='opt_out' and p->>'source'='enrollment-application' and rel->>'kind'='enrollment' then
  update website_private.marketing_contacts set emergency_opt_out_at=pg_catalog.now() where id=cid and emergency_opt_out_at is null;
  if found then perform website_private.audit('capture:enrollment-application','emergency_email_opt_out',cid,pg_catalog.jsonb_build_object('version',em->>'version','sha',em->>'sha','application_ref',rel->>'ref','language',p->>'language')); end if;
 end if;
 perform website_private.audit('capture:'||coalesce(p->>'source','?'),'contact_capture',cid,pg_catalog.jsonb_build_object('created',u->'created','newsletter',act,'consents',cs));
 return pg_catalog.jsonb_build_object('ok',true,'id',cid,'created',u->'created','newsletter',act,'consents',cs);
end $$;
create or replace function public.emergency_preference_get_p6(p_contact uuid) returns jsonb language sql stable security definer set search_path to '' as $$
 select pg_catalog.jsonb_build_object('ok',true,'opted_out',c.emergency_opt_out_at is not null,'opted_out_at',c.emergency_opt_out_at,'operational_email_withdrawn',website_private.email_withdrawn(c.id),'eligible',exists(select 1 from website_private.eligible('critical') e where e.contact_id=c.id)) from website_private.marketing_contacts c where c.id=p_contact
$$;
create or replace function public.emergency_preference_set_p6(p_contact uuid,p_opt_out boolean,p_evidence text,p_actor text) returns jsonb language plpgsql security definer set search_path to '' as $$
begin
 if p_opt_out is null or pg_catalog.length(pg_catalog.btrim(coalesce(p_evidence,'')))<3 then return pg_catalog.jsonb_build_object('ok',false,'error','evidence_required'); end if;
 update website_private.marketing_contacts set emergency_opt_out_at=case when p_opt_out then coalesce(emergency_opt_out_at,pg_catalog.now()) else null end where id=p_contact;
 if not found then return pg_catalog.jsonb_build_object('ok',false,'error','not_found'); end if;
 perform website_private.audit(p_actor,case when p_opt_out then 'emergency_email_opt_out' else 'emergency_email_reauthorized' end,p_contact,pg_catalog.jsonb_build_object('evidence',pg_catalog.left(p_evidence,500)));
 return public.emergency_preference_get_p6(p_contact);
end $$;
create or replace function public.resend_sync_batch_p4(p_limit integer default 50) returns jsonb language sql stable security definer set search_path to '' as $$
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',s.id,'email',s.email,'first_name',s.first_name,'last_name',s.last_name,'resend_contact_id',s.resend_contact_id,'newsletter',s.nl,'emergency',s.em,'unsubscribed',not s.nl,'fresh_newsletter_consent',s.nl and coalesce(s.resend_synced_unsub,false) and s.subscribed_at>s.resend_synced_at,'as_of',s.updated_at)), '[]'::jsonb)
 from (select c.*, (c.status='subscribed' and c.deliverability='ok' and c.contact_restriction is null) as nl,
  (c.deliverability='ok' and c.contact_restriction is null and c.emergency_opt_out_at is null and website_private.emergency_relationship(c.id) and not website_private.email_withdrawn(c.id)) as em
  from website_private.marketing_contacts c where c.resend_sync_state in ('pending','failed') order by c.updated_at limit greatest(1,least(p_limit,100))) s
$$;
create or replace function public.resend_reconcile_p4(p jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb; c record; applied integer:=0; unknown integer:=0;
begin
 for r in select * from pg_catalog.jsonb_array_elements(p) loop
  select id,status into c from website_private.marketing_contacts where email=website_private.norm_email(r->>'email');
  if not found then unknown:=unknown+1;
  elsif coalesce((r->>'unsubscribed')::boolean,false) and c.status='subscribed' then perform public.contact_delivery_event_p4(null,'provider_unsubscribed',r->>'email','reconcile'); applied:=applied+1;
  end if;
 end loop;
 return pg_catalog.jsonb_build_object('push_unsub','[]'::jsonb,'applied_provider_unsubs',applied,'unknown_in_register',unknown);
end $$;
create or replace function public.critical_prepare_p4(p_template text,p_subject text,p_body text,p_actor text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare t record; sid uuid; n integer; x integer;
begin
 select * into t from website_private.critical_templates where key=p_template; if not found then return pg_catalog.jsonb_build_object('ok',false,'error','unknown_template'); end if;
 insert into website_private.critical_sends(template_key,subject,body,prepared_by) values(t.key,coalesce(nullif(p_subject,''),t.subject),coalesce(nullif(p_body,''),t.body),p_actor) returning id into sid;
 insert into website_private.critical_deliveries(send_id,contact_id) select sid,contact_id from website_private.eligible('critical');
 insert into website_private.critical_deliveries(send_id,contact_id,status,error)
 select sid,c.id,'suppressed',case when c.contact_restriction is not null then 'contact restriction' when c.emergency_opt_out_at is not null then 'emergency email opted out' when website_private.email_withdrawn(c.id) then 'email permission withdrawn' else 'email '||c.deliverability end
 from website_private.marketing_contacts c where website_private.emergency_relationship(c.id) and (c.contact_restriction is not null or c.deliverability<>'ok' or c.emergency_opt_out_at is not null or website_private.email_withdrawn(c.id)) on conflict do nothing;
 select pg_catalog.count(*) filter(where status='queued'),pg_catalog.count(*) filter(where status='suppressed') into n,x from website_private.critical_deliveries where send_id=sid;
 update website_private.critical_sends set recipient_count=n,excluded_count=x where id=sid;
 perform website_private.audit(p_actor,'critical_prepare',null,pg_catalog.jsonb_build_object('send',sid,'template',p_template,'recipients',n,'excluded',x));
 return pg_catalog.jsonb_build_object('ok',true,'send_id',sid,'recipient_count',n,'excluded_count',x,'subject',coalesce(nullif(p_subject,''),t.subject),'body',coalesce(nullif(p_body,''),t.body));
end $$;
create or replace function public.critical_begin_p4(p_send uuid,p_confirm_count integer,p_actor text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s record;
begin
 if not website_private.flag_on('comms_critical_send') then return pg_catalog.jsonb_build_object('ok',false,'error','sending_disabled'); end if;
 select * into s from website_private.critical_sends where id=p_send for update; if not found then return pg_catalog.jsonb_build_object('ok',false,'error','not_found'); end if;
 if s.status<>'prepared' then return pg_catalog.jsonb_build_object('ok',false,'error','not_prepared'); end if;
 if p_confirm_count is distinct from s.recipient_count then return pg_catalog.jsonb_build_object('ok',false,'error','count_mismatch'); end if;
 if exists(select contact_id from website_private.critical_deliveries where send_id=p_send and status='queued' except select contact_id from website_private.eligible('critical')) or exists(select contact_id from website_private.eligible('critical') except select contact_id from website_private.critical_deliveries where send_id=p_send and status='queued') then return pg_catalog.jsonb_build_object('ok',false,'error','recipient_list_changed_prepare_again'); end if;
 update website_private.critical_sends set status='sending',authorized_by=p_actor,authorized_at=pg_catalog.now() where id=p_send;
 perform website_private.audit(p_actor,'critical_authorize',null,pg_catalog.jsonb_build_object('send',p_send,'recipients',s.recipient_count));
 return pg_catalog.jsonb_build_object('ok',true,'subject',s.subject,'body',s.body,'recipients',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('contact_id',c.id,'email',c.email,'first_name',c.first_name) order by c.email),'[]'::jsonb) from website_private.critical_deliveries d join website_private.marketing_contacts c on c.id=d.contact_id where d.send_id=p_send and d.status='queued'));
end $$;
do $g$ declare f record; begin
 for f in select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname in ('emergency_preference_get_p6','emergency_preference_set_p6','resend_sync_batch_p4','resend_reconcile_p4','critical_prepare_p4','critical_begin_p4')) or (n.nspname='website_private' and p.proname in ('emergency_relationship','emergency_relationship_changed','emergency_channel_changed','contacts_sync_trg','capture_apply','eligible')) loop
 execute format('revoke all on function %s from public, anon, authenticated',f.sig);
 execute format('grant execute on function %s to service_role',f.sig);
 end loop;
end $g$;
update website_private.marketing_contacts set emergency_revision=emergency_revision+1;
