begin;
alter table h2h_billing.manual_payments drop constraint manual_payments_designation_check,
 add constraint manual_payments_designation_check check(designation in ('full','partial','advance','manual')),
 drop constraint manual_payments_method_check,
 add constraint manual_payments_method_check check(method in ('card','credit','debit','prepaid','unknown','ach')),
 drop constraint manual_payments_status_check,
 add constraint manual_payments_status_check check(status in ('preparing','quoted','accepted','reserved','checkout_open','requires_action','processing','paid_unapplied','failed','expired','review')),
 add column flow_version smallint not null default 1 check(flow_version in (1,2)),
 add column payment_method_id text unique,
 add column native_max_cents bigint check(native_max_cents>=0),
 add column native_status text check(native_status in ('available','unavailable')),
 add column acceptance_cost_cents bigint check(acceptance_cost_cents>=0),
 add column fee_evidence_sha256 text check(fee_evidence_sha256 ~ '^[a-f0-9]{64}$'),
 add column confirm_sequence integer not null default 0 check(confirm_sequence between 0 and 3),
 add column refund_gross_cents bigint not null default 0 check(refund_gross_cents>=0),
 add column refund_principal_cents bigint not null default 0 check(refund_principal_cents>=0),
 add column refund_fee_cents bigint not null default 0 check(refund_fee_cents>=0),
 add constraint manual_refund_sum check(refund_gross_cents=refund_principal_cents+refund_fee_cents and refund_gross_cents<=total_cents and refund_principal_cents<=principal_cents and refund_fee_cents<=fee_cents);
alter table h2h_billing.manual_controls add column verified_fees_enabled boolean not null default false;
create table h2h_billing.manual_fee_evidence(
 payment_id uuid primary key references h2h_billing.manual_payments(id),
 eligible_category text not null check(eligible_category in ('private','pfcc')),
 permitted_cost_cents bigint not null check(permitted_cost_cents>=0),
 evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 reviewed_by uuid not null references h2h_billing.staff(actor),
 expires_at timestamptz not null, waived boolean not null default false, created_at timestamptz not null default now());
alter table h2h_billing.manual_fee_evidence enable row level security;
revoke all on h2h_billing.manual_fee_evidence from public,anon,authenticated,service_role;
create function h2h_billing.manual_fee_v2(principal bigint,funding text,native_status text,native_max bigint,permitted_cost bigint,eligible boolean)
returns bigint language sql immutable set search_path=pg_catalog as $$
 select case when eligible is distinct from true or permitted_cost is null or permitted_cost<0 then 0
 when funding='credit' and native_status='available' and native_max is not null and native_max>=0 then least(500,floor(principal::numeric*29/1000)::bigint,permitted_cost,native_max)
 when funding='ach' then least(100,floor(principal::numeric*8/1000)::bigint,permitted_cost) else 0 end
$$;
revoke all on function h2h_billing.manual_fee_v2(bigint,text,text,bigint,bigint,boolean) from public,anon,authenticated,service_role;
create function h2h_billing.manual_refund_target(principal bigint,fee bigint,refund_principal bigint) returns bigint language sql immutable set search_path=pg_catalog as $$
 select case when principal<=0 or refund_principal<0 or refund_principal>principal then null when refund_principal=principal then fee else floor(refund_principal::numeric*fee/principal)::bigint end
$$;
revoke all on function h2h_billing.manual_refund_target(bigint,bigint,bigint) from public,anon,authenticated,service_role;
create function public.h2h_manual_payment_v2(op text,arg jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare c manual_controls;e release_controls;m manual_payments;v manual_fee_evidence;f bigint:=0;principal bigint;funding text;native text;mx bigint;elig boolean:=false;pv constant text:='manual-native-v2';st text;outcome text;gross bigint;rp bigint;rf bigint;expected_fee bigint;
begin
 select * into strict c from manual_controls where singleton;select * into strict e from release_controls where singleton;
 if op='capabilities' then return jsonb_build_object('api_version','2','environment',e.environment,'checkout_enabled',c.checkout_enabled,'verified_fees_enabled',c.verified_fees_enabled,'fee_policy',pv,'tax_cents',0,'minimum_cents',50,'maximum_cents',99999999,'family_account_required',false,'automatic_billing',false,'card_flow','payment_element','ach_flow','hosted_checkout');end if;
 if op='start' then
  if not c.checkout_enabled then raise exception 'manual_checkout_disabled';end if;
  principal:=(arg->>'principal_cents')::bigint;
  if principal is null or principal not between 50 and 99999999 or coalesce(arg->>'method','') not in ('card','ach') or length(trim(coalesce(arg->>'payer_name',''))) not between 2 and 100 or length(trim(coalesce(arg->>'child_reference',''))) not between 2 and 100 or (arg->>'payer_name') ~ '[[:cntrl:]]|[0-9]{9,}' or (arg->>'child_reference') ~ '[[:cntrl:]]|[0-9]{9,}' then raise exception 'invalid_fields';end if;
  perform pg_advisory_xact_lock(hashtextextended('h2h_manual_quote_rate',0));
  if (select count(*) from manual_payments where created_at>now()-interval '1 minute')>=60 then raise exception 'rate_limited';end if;
  insert into manual_payments(token_hash,payer_name,child_reference,designation,payment_category,method,principal_cents,fee_cents,policy_version,simulation,status,flow_version)
  values(arg->>'token_hash',trim(arg->>'payer_name'),trim(arg->>'child_reference'),'manual','unsure',arg->>'method',principal,0,pv,e.environment='sandbox','preparing',2) returning * into m;
 elsif op in ('lookup','claim_method','quote','accept','reserve','bind','status','reconfirm') then
  select * into strict m from manual_payments where id=(arg->>'reference')::uuid and token_hash=arg->>'token_hash' and flow_version=2 for update;
  if op not in ('status','lookup') and not c.checkout_enabled then raise exception 'manual_checkout_disabled';end if;
  select * into v from manual_fee_evidence where payment_id=m.id;
  elig:=found and c.verified_fees_enabled and not v.waived and v.expires_at>now();
  if op='claim_method' then
   if m.method<>'card' or m.status<>'preparing' or m.quote_expires_at<=now() or coalesce(arg->>'payment_method_id','') !~ '^pm_[A-Za-z0-9]+$' or (m.payment_method_id is not null and m.payment_method_id<>arg->>'payment_method_id') then raise exception 'payment_method_binding';end if;
   update manual_payments set payment_method_id=arg->>'payment_method_id' where id=m.id returning * into m;
  elsif op='quote' then
   if m.status<>'preparing' or m.quote_expires_at<=now() then raise exception 'quote_expired_or_changed';end if;
   if m.method='card' then
    funding:=arg->>'funding';native:=arg->>'native_status';mx:=(arg->>'native_max_cents')::bigint;
    if coalesce(funding,'') not in ('credit','debit','prepaid','unknown') or coalesce(native,'') not in ('available','unavailable') or (native='available' and (mx is null or mx<0)) or arg->>'payment_method_id' is distinct from m.payment_method_id or m.payment_method_id is null or coalesce(arg->>'intent_id','') !~ '^pi_[A-Za-z0-9]+$' then raise exception 'payment_method_binding';end if;
   else
    if m.method<>'ach' or arg ? 'intent_id' or arg ? 'payment_method_id' then raise exception 'payment_method_binding';end if;
    funding:='ach';native:=null;mx:=null;
   end if;
   f:=manual_fee_v2(m.principal_cents,funding,native,mx,v.permitted_cost_cents,elig);
   if m.principal_cents+f>99999999 then raise exception 'amount_limit';end if;
   update manual_payments set method=funding,fee_cents=f,native_status=native,native_max_cents=mx,acceptance_cost_cents=case when elig then v.permitted_cost_cents else null end,fee_evidence_sha256=case when elig then v.evidence_sha256 else null end,payment_category=case when elig then v.eligible_category else 'unsure' end,intent_id=arg->>'intent_id',status='quoted',quote_expires_at=now()+interval '15 minutes' where id=m.id returning * into m;
  elsif op='accept' then
   if m.status not in ('quoted','accepted') or m.quote_expires_at<=now() or m.policy_version<>pv then raise exception 'quote_expired_or_changed';end if;
   if arg->'agree' is distinct from 'true'::jsonb or arg->>'policy_version' is distinct from m.policy_version or arg->>'method' is distinct from m.method or (arg->>'principal_cents')::bigint is distinct from m.principal_cents or (arg->>'fee_cents')::bigint is distinct from m.fee_cents or (arg->>'total_cents')::bigint is distinct from m.total_cents then raise exception 'exact_affirmative_acceptance_required';end if;
   update manual_payments set accepted_at=coalesce(accepted_at,now()),status='accepted' where id=m.id returning * into m;
  elsif op in ('reserve','reconfirm') then
   if m.accepted_at is null or m.status not in ('accepted','reserved','checkout_open','requires_action','processing','paid_unapplied') then raise exception 'accepted_quote_required';end if;
   if m.status in ('accepted','reserved','requires_action') then
    expected_fee:=manual_fee_v2(m.principal_cents,m.method,m.native_status,m.native_max_cents,v.permitted_cost_cents,elig);
    if expected_fee<>m.fee_cents or (m.fee_evidence_sha256 is not null and (not elig or v.evidence_sha256 is distinct from m.fee_evidence_sha256 or v.permitted_cost_cents is distinct from m.acceptance_cost_cents)) then raise exception 'quote_expired_or_changed';end if;
   end if;
   if op='reconfirm' then
    if m.method='ach' or m.status not in ('reserved','requires_action') or m.checkout_expires_at<=now() or m.confirm_sequence>=3 or (arg->>'sequence')::int is distinct from m.confirm_sequence then raise exception 'reconfirmation_denied';end if;
    update manual_payments set confirm_sequence=confirm_sequence+1,status='reserved' where id=m.id returning * into m;
   elsif m.status='accepted' then
    if m.quote_expires_at<=now() then raise exception 'quote_expired_or_changed';end if;
    update manual_payments set reserved_at=now(),checkout_expires_at=date_trunc('second',now()+interval '60 minutes'),status='reserved',confirm_sequence=case when method='ach' then 0 else 1 end where id=m.id returning * into m;
   end if;
   if m.status='reserved' and m.checkout_expires_at<=now()+(case when m.method='ach' then interval '30 minutes' else interval '0 minutes' end) then raise exception 'reservation_expired';end if;
  elsif op='bind' then
   if m.method<>'ach' or m.status not in ('reserved','checkout_open') or coalesce(arg->>'session_id','') !~ (case when e.environment='live' then '^cs_live_[A-Za-z0-9]+$' else '^cs_test_[A-Za-z0-9]+$' end) or coalesce(arg->>'checkout_url','') !~ '^https://checkout\.stripe\.com/' or (m.session_id is not null and m.session_id<>arg->>'session_id') then raise exception 'invalid_checkout_binding';end if;
   update manual_payments set session_id=arg->>'session_id',checkout_url=arg->>'checkout_url',status='checkout_open' where id=m.id returning * into m;
  end if;
 elsif op in ('event','refund_quote') then
  select * into strict m from manual_payments where id=(arg->>'reference')::uuid and flow_version=2 for update;
  if op='refund_quote' then
   if m.charge_id is null or m.status not in ('paid_unapplied','review') then raise exception 'refund_unavailable';end if;
   rp:=m.refund_principal_cents+(arg->>'principal_cents')::bigint;rf:=manual_refund_target(m.principal_cents,m.fee_cents,rp);
   if rf is null or rp<=m.refund_principal_cents or rf<m.refund_fee_cents then raise exception 'invalid_refund';end if;
   return jsonb_build_object('reference',m.id,'charge_id',m.charge_id,'refund_principal_cents',rp-m.refund_principal_cents,'refund_fee_cents',rf-m.refund_fee_cents,'refund_total_cents',rp-m.refund_principal_cents+rf-m.refund_fee_cents,'expected_prior_refund_cents',m.refund_gross_cents);
  end if;
  st:=arg->>'state';
  if coalesce(arg->>'event_id','') !~ '^evt_[A-Za-z0-9]+$' or coalesce(st,'') not in ('requires_action','processing','paid_unapplied','failed','expired','review','refund') or arg->'livemode' is distinct from to_jsonb(e.environment='live') then raise exception 'invalid_event';end if;
  if exists(select 1 from manual_events where event_id=arg->>'event_id' and payment_id=m.id) then return jsonb_build_object('outcome','duplicate');end if;
  if m.accepted_at is null or m.reserved_at is null or (m.method='ach' and (m.session_id is null or m.session_id is distinct from arg->>'session_id')) or (m.method<>'ach' and (m.intent_id is null or m.intent_id is distinct from arg->>'intent_id' or m.payment_method_id is distinct from arg->>'payment_method_id')) or (m.intent_id is not null and m.intent_id is distinct from arg->>'intent_id') then raise exception 'event_binding_mismatch';end if;
  if st='refund' then
   gross:=(arg->>'refund_gross_cents')::bigint;
   if m.charge_id is null or m.charge_id is distinct from arg->>'charge_id' or gross is null or gross<0 or gross>m.total_cents then raise exception 'refund_binding';end if;
   if gross<=m.refund_gross_cents then outcome:='ignored_prior_refund';
   else
    rp:=least(m.principal_cents,ceil(gross::numeric*m.principal_cents/m.total_cents)::bigint);rf:=gross-rp;
    if rf<>manual_refund_target(m.principal_cents,m.fee_cents,rp) or rp<m.refund_principal_cents or rf<m.refund_fee_cents then update manual_payments set status='review' where id=m.id;outcome:='refund_allocation_review';
    else update manual_payments set refund_gross_cents=gross,refund_principal_cents=rp,refund_fee_cents=rf,status='review' where id=m.id;outcome:='refund_recorded';end if;
   end if;
  elsif m.status in ('paid_unapplied','review') and st not in ('review','paid_unapplied') then outcome:='ignored_prior_terminal';
  elsif st='paid_unapplied' then
   if m.status='review' then outcome:='prior_review';
   elsif arg->'verified_success' is distinct from 'true'::jsonb or arg->>'currency' is distinct from 'usd' or (arg->>'gross_cents')::bigint is distinct from m.total_cents or (arg->>'fee_cents')::bigint is distinct from m.fee_cents or arg->>'funding' is distinct from m.method or coalesce(arg->>'intent_id','') !~ '^pi_[A-Za-z0-9]+$' or coalesce(arg->>'charge_id','') !~ '^ch_[A-Za-z0-9]+$' then update manual_payments set status='review' where id=m.id;outcome:='review';
   elsif m.status='paid_unapplied' and m.charge_id=arg->>'charge_id' then outcome:='duplicate_payment';
   elsif m.status='paid_unapplied' then update manual_payments set status='review' where id=m.id;outcome:='review';
   else update manual_payments set status='paid_unapplied',intent_id=arg->>'intent_id',charge_id=arg->>'charge_id' where id=m.id;outcome:='paid_unapplied';end if;
  else update manual_payments set status=st,intent_id=coalesce(intent_id,arg->>'intent_id') where id=m.id;outcome:=st;end if;
  insert into manual_events(event_id,payment_id,disposition) values(arg->>'event_id',m.id,outcome);
  return jsonb_build_object('outcome',outcome);
 else raise exception 'unsupported_operation';end if;
 return jsonb_build_object('reference',m.id,'status',m.status,'method',m.method,'principal_cents',m.principal_cents,'fee_cents',m.fee_cents,'tax_cents',0,'total_cents',m.total_cents,'policy_version',m.policy_version,'simulation',m.simulation,'expires_at',m.quote_expires_at,'accepted_at',m.accepted_at,'payment_method_id',m.payment_method_id,'intent_id',m.intent_id,'native_status',m.native_status,'native_max_cents',m.native_max_cents,'payer_name',m.payer_name,'child_reference',m.child_reference,'session_id',m.session_id,'checkout_url',m.checkout_url,'checkout_expires_at',extract(epoch from m.checkout_expires_at)::bigint,'confirm_sequence',m.confirm_sequence,'refund_gross_cents',m.refund_gross_cents);
end $$;
revoke all on function public.h2h_manual_payment_v2(text,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_manual_payment_v2(text,jsonb) to service_role;
create or replace function public.h2h_public_checkout_binding(flow text,ref uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare r jsonb;begin
 if flow='manual' then select jsonb_build_object('session_id',session_id,'method',method,'total_cents',total_cents,'status',status,'flow_version',flow_version,'intent_id',intent_id,'payment_method_id',payment_method_id,'principal_cents',principal_cents,'fee_cents',fee_cents,'charge_id',charge_id,'refund_gross_cents',refund_gross_cents) into r from manual_payments where id=ref;
 elsif flow='registration' then select jsonb_build_object('session_id',session_id,'customer_id',customer_id,'method',method,'status',status) into r from enrollment_payment_registrations where id=ref;
 else raise exception 'unsupported_flow';end if;return coalesce(r,'null'::jsonb);end $$;
revoke all on function public.h2h_public_checkout_binding(text,uuid) from public,anon,authenticated;
grant execute on function public.h2h_public_checkout_binding(text,uuid) to service_role;
commit;