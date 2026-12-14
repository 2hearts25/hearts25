begin;
alter table h2h_billing.payment_quotes add column payer_grant_id uuid references h2h_billing.payer_grants(id);
create or replace function public.h2h_billing_bridge(op text, actor_id uuid, arg jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare c release_controls; f families; l enrollment_links; g payer_grants; i payer_invites; s payer_sessions;
 app uuid; requested_family uuid; ref text; evidence text; customer_in text; act text; clean jsonb; out_json jsonb; verified boolean;
begin
 select * into strict c from release_controls where singleton;
 if op in ('provision','invite','revoke_grant','staff_check') then
  if actor_id is null or not exists(select 1 from staff where actor=actor_id) then raise exception 'billing staff required';end if;
  if c.environment='live' then
   execute 'select (public.enrollment_staff_ok_p2($1)->>''ok'')::boolean' into verified using actor_id;
   if verified is distinct from true then raise exception 'active enrollment staff required';end if;
  end if;
 end if;
 if op='staff_check' then return jsonb_build_object('authorized',true);end if;
 if op='provision' then
  app:=(arg->>'application')::uuid; ref:=arg->>'reference'; evidence:=arg->>'evidence_sha256'; customer_in:=arg->>'customer';
  requested_family:=(arg->>'family')::uuid;
  if app is null or ref is null or length(ref) not between 1 and 100 or evidence is null or evidence !~ '^[a-f0-9]{64}$' or customer_in is null or customer_in !~ '^cus_[A-Za-z0-9]+$' or arg->'verified_payer' is distinct from 'true'::jsonb then raise exception 'explicit reviewed payer evidence required';end if;
  if c.environment='live' then
   execute 'select exists(select 1 from website_private.enrollment_applications where id=$1 and reference=$2)' into verified using app,ref;
   if not verified then raise exception 'application mismatch';end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(app::text,0));
  select * into f from families where customer=customer_in for update;
  if found then
   if requested_family is null or requested_family<>f.id then raise exception 'explicit existing family approval required';end if;
  else
   if requested_family is not null then raise exception 'family customer mismatch';end if;
   insert into families(customer,guardian) values(customer_in,gen_random_uuid()) returning * into f;
  end if;
  select * into l from enrollment_links where application_id=app for update;
  if found and l.family<>f.id then raise exception 'application already assigned';end if;
  if not found then insert into enrollment_links(application_id,family,verified_by,evidence_sha256) values(app,f.id,actor_id,evidence);end if;
  select * into g from payer_grants where application_id=app and revoked_at is null for update;
  if found then raise exception 'active payer grant already exists';end if;
  insert into payer_grants(application_id,family,approved_by,evidence_sha256,portal_reference,document_portal_allowed)
  values(app,f.id,actor_id,evidence,ref,coalesce(arg->'allow_document_portal'='true'::jsonb,false)) returning * into g;
  return jsonb_build_object('family',f.id,'grant',g.id,'application',app,'document_portal_allowed',g.document_portal_allowed);
 elsif op in ('invite','revoke_grant') then
  select * into strict g from payer_grants where id=(arg->>'grant')::uuid and revoked_at is null for update;
  if op='revoke_grant' then
   update payer_grants set revoked_at=now() where id=g.id;
   update payer_invites set revoked_at=now() where grant_id=g.id and revoked_at is null and consumed_at is null;
   update payer_sessions set revoked_at=now() where grant_id=g.id and revoked_at is null;
   return jsonb_build_object('revoked',true);
  end if;
  if arg->>'invite_hash' is null or arg->>'invite_hash' !~ '^[a-f0-9]{64}$' then raise exception 'invalid invite';end if;
  update payer_invites set revoked_at=now() where grant_id=g.id and revoked_at is null and consumed_at is null;
  insert into payer_invites(token_hash,grant_id) values(arg->>'invite_hash',g.id);
  return jsonb_build_object('issued',true,'expires_in',86400);
 elsif op in ('redeem','verified_portal') then
  if arg->>'session_hash' is null or arg->>'session_hash' !~ '^[a-f0-9]{64}$' then raise exception 'invalid session';end if;
  if op='redeem' then
   select * into strict i from payer_invites where token_hash=arg->>'invite_hash' and consumed_at is null and revoked_at is null and expires_at>now() for update;
   select * into strict g from payer_grants where id=i.grant_id and revoked_at is null for share;
   update payer_invites set consumed_at=now() where token_hash=i.token_hash;
  else
   -- Only the trusted Edge server calls this after the existing document-link + DOB verification.
   if c.environment<>'live' then raise exception 'document portal unavailable';end if;
   select * into strict g from payer_grants where portal_reference=arg->>'verified_reference' and document_portal_allowed and revoked_at is null for share;
   execute 'select exists(select 1 from website_private.enrollment_applications where id=$1 and reference=$2)' into verified using g.application_id,g.portal_reference;
   if not verified then raise exception 'application mismatch';end if;
  end if;
  insert into payer_sessions(token_hash,grant_id) values(arg->>'session_hash',g.id);
  return jsonb_build_object('family',g.family,'expires_in',900);
 elsif op in ('dispatch','logout') then
  select * into strict s from payer_sessions where token_hash=arg->>'session_hash' and expires_at>now() and revoked_at is null for update;
  select * into strict g from payer_grants where id=s.grant_id and revoked_at is null for share;
  select * into strict f from families where id=g.family;
  if op='logout' then update payer_sessions set revoked_at=now() where token_hash=s.token_hash;return jsonb_build_object('revoked',true);end if;
  act:=arg->>'action';clean:=coalesce(arg->'body','{}'::jsonb);
  if jsonb_typeof(clean)<>'object' or clean ? 'family' or clean ? 'actor_id' or clean ? 'application' then raise exception 'server scoped identity';end if;
  clean:=clean||jsonb_build_object('family',f.id);
  if act in ('quote','accept') then
   if act='accept' and not exists(select 1 from payment_quotes where id=(clean->>'quote')::uuid and family=f.id and actor=f.guardian and payer_grant_id=g.id) then raise exception 'quote not in family';end if;
   out_json:=public.h2h_payment_disclosure(act,f.guardian,clean);
   if act='quote' then update payment_quotes set payer_grant_id=g.id where id=(out_json->>'quote')::uuid;end if;
   return out_json;
  elsif act in ('list','statement') then
   if c.environment='live' then execute 'select public.h2h_live_billing($1,$2,$3)' into out_json using act,f.guardian,clean;
   else execute 'select public.h2h_sandbox($1,$2,$3)' into out_json using act,f.guardian,clean;end if;
   return out_json;
  end if;
  raise exception 'unsupported portal action';
 end if;
 raise exception 'unsupported bridge operation';
end $$;
revoke all on function public.h2h_billing_bridge(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_billing_bridge(text,uuid,jsonb) to service_role;
commit;