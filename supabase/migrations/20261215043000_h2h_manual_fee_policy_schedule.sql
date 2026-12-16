begin;

alter table h2h_billing.manual_fee_evidence
 drop constraint manual_fee_evidence_eligible_category_check,
 add constraint manual_fee_evidence_eligible_category_check check(eligible_category in ('private','pfcc','verified'));

create table h2h_billing.manual_fee_schedules(
 id uuid primary key default gen_random_uuid(),
 schedule_version text not null unique check(length(trim(schedule_version)) between 3 and 80),
 policy_version text not null default 'manual-native-v2' check(policy_version='manual-native-v2'),
 private_eligible boolean not null default false,
 pfcc_eligible boolean not null default false,
 credit_permitted_bps integer not null check(credit_permitted_bps between 0 and 10000),
 credit_permitted_fixed_cents bigint not null default 0 check(credit_permitted_fixed_cents>=0),
 credit_permitted_cap_cents bigint check(credit_permitted_cap_cents is null or credit_permitted_cap_cents>=0),
 ach_permitted_bps integer not null check(ach_permitted_bps between 0 and 10000),
 ach_permitted_fixed_cents bigint not null default 0 check(ach_permitted_fixed_cents>=0),
 ach_permitted_cap_cents bigint check(ach_permitted_cap_cents is null or ach_permitted_cap_cents>=0),
 evidence_reference text not null check(length(trim(evidence_reference)) between 3 and 500),
 evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 simulation boolean not null default false,
 approved_by uuid not null references h2h_billing.staff(actor),
 approved_at timestamptz not null default now(),
 effective_at timestamptz not null default now(),
 expires_at timestamptz not null check(expires_at>effective_at),
 active boolean not null default true,
 created_at timestamptz not null default now()
);

create unique index manual_fee_schedules_active_singleton on h2h_billing.manual_fee_schedules((active)) where active;

alter table h2h_billing.manual_fee_schedules enable row level security;
revoke all on h2h_billing.manual_fee_schedules from public,anon,authenticated,service_role;

alter table h2h_billing.manual_payments
 drop constraint manual_payments_payment_category_check,
 add constraint manual_payments_payment_category_check check(payment_category in ('private','pfcc','unsure','verified')),
 add column fee_schedule_id uuid references h2h_billing.manual_fee_schedules(id),
 add column fee_schedule_version text,
 add column balance_transaction_id text unique check(balance_transaction_id is null or balance_transaction_id ~ '^txn_[A-Za-z0-9]+$'),
 add column processor_cost_cents bigint check(processor_cost_cents is null or processor_cost_cents>=0),
 add column net_cents bigint,
 add constraint manual_processor_cost_balance check(
  (balance_transaction_id is null and processor_cost_cents is null and net_cents is null) or
  (balance_transaction_id is not null and processor_cost_cents is not null and net_cents is not null and total_cents=processor_cost_cents+net_cents)
 );

create function h2h_billing.manual_schedule_cost_v2(principal bigint,funding text,s h2h_billing.manual_fee_schedules)
returns bigint language sql immutable set search_path=pg_catalog as $$
 select case
  when s is null or principal is null or principal<=0 then null
  when funding='credit' then
   case when s.credit_permitted_cap_cents is not null
    then least(floor(principal::numeric*s.credit_permitted_bps/10000)::bigint+s.credit_permitted_fixed_cents,s.credit_permitted_cap_cents)
    else floor(principal::numeric*s.credit_permitted_bps/10000)::bigint+s.credit_permitted_fixed_cents
   end
  when funding='ach' then
   case when s.ach_permitted_cap_cents is not null
    then least(floor(principal::numeric*s.ach_permitted_bps/10000)::bigint+s.ach_permitted_fixed_cents,s.ach_permitted_cap_cents)
    else floor(principal::numeric*s.ach_permitted_bps/10000)::bigint+s.ach_permitted_fixed_cents
   end
  else 0
 end
$$;
revoke all on function h2h_billing.manual_schedule_cost_v2(bigint,text,h2h_billing.manual_fee_schedules) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.h2h_manual_payment_v2(op text, arg jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'h2h_billing'
AS $function$
declare
 c manual_controls;e release_controls;m manual_payments;v manual_fee_evidence;s manual_fee_schedules;
 has_override boolean:=false;has_schedule boolean:=false;
 f bigint:=0;principal bigint;funding text;native text;mx bigint;elig boolean:=false;
 eff_cost bigint;eff_sha text;eff_cat text:='unsure';eff_sched uuid;eff_sched_ver text;eff_expires timestamptz;
 bt_id text;proc_cost bigint;net_in bigint;
 pv constant text:='manual-native-v2';st text;outcome text;gross bigint;rp bigint;rf bigint;expected_fee bigint;
begin
 select * into strict c from manual_controls where singleton;select * into strict e from release_controls where singleton;
 if op='capabilities' then
  select * into s from manual_fee_schedules where active and effective_at<=now() and expires_at>now() and policy_version=pv and (e.environment='sandbox' or not simulation);
  has_schedule:=found and s.private_eligible and s.pfcc_eligible;
  return jsonb_build_object('api_version','2','environment',e.environment,'checkout_enabled',c.checkout_enabled,'verified_fees_enabled',c.verified_fees_enabled and has_schedule,'fee_policy',pv,'fee_schedule_version',case when has_schedule then s.schedule_version else null end,'tax_cents',0,'minimum_cents',50,'maximum_cents',99999999,'family_account_required',false,'automatic_billing',false,'card_flow','payment_element','ach_flow','hosted_checkout');
 end if;
 if op='start' then
  if not c.checkout_enabled then raise exception 'manual_checkout_disabled';end if;
  principal:=(arg->>'principal_cents')::bigint;
  if principal is null or principal not between 50 and 99999999 or coalesce(arg->>'method','') not in ('card','ach') or length(trim(coalesce(arg->>'payer_name',''))) not between 2 and 100 or length(trim(coalesce(arg->>'child_reference',''))) not between 2 and 100 or (arg->>'payer_name') ~ '[[:cntrl:]]|[0-9]{9,}' or (arg->>'child_reference') ~ '[[:cntrl:]]|[0-9]{9,}' then raise exception 'invalid_fields';end if;
  perform pg_advisory_xact_lock(hashtextextended('h2h_manual_quote_rate',0));
  if (select count(*) from manual_payments where created_at>now()-interval '1 minute')>=60 then raise exception 'rate_limited';end if;
  insert into manual_payments(token_hash,payer_name,child_reference,designation,payment_category,method,principal_cents,fee_cents,policy_version,simulation,status,flow_version)
  values(arg->>'token_hash',trim(arg->>'payer_name'),trim(arg->>'child_reference'),'manual','unsure',arg->>'method',principal,0,pv,e.environment='sandbox','preparing',2) returning * into m;
 elsif op in ('lookup','claim_method','quote','accept','reserve','bind','status','reconfirm','action_required') then
  select * into strict m from manual_payments where id=(arg->>'reference')::uuid and token_hash=arg->>'token_hash' and flow_version=2 and created_at>now()-interval '24 hours' for update;
  if op not in ('status','lookup') and not c.checkout_enabled then raise exception 'manual_checkout_disabled';end if;
  select * into v from manual_fee_evidence where payment_id=m.id;
  has_override:=found;
  if has_override then
   elig:=c.verified_fees_enabled and not v.waived and v.expires_at>now();
   eff_expires:=case when elig then v.expires_at else null end;
   eff_sha:=case when elig then v.evidence_sha256 else null end;
   eff_cat:=case when elig then v.eligible_category else 'unsure' end;
   eff_sched:=null;
   eff_sched_ver:=null;
  else
   select * into s from manual_fee_schedules where active and effective_at<=now() and expires_at>now() and policy_version=pv and (e.environment='sandbox' or not simulation);
   has_schedule:=found;
   elig:=has_schedule and c.verified_fees_enabled and s.private_eligible and s.pfcc_eligible;
   eff_expires:=case when elig then s.expires_at else null end;
   eff_sha:=case when elig then s.evidence_sha256 else null end;
   eff_cat:=case when elig then 'verified' else 'unsure' end;
   eff_sched:=case when elig then s.id else null end;
   eff_sched_ver:=case when elig then s.schedule_version else null end;
  end if;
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
   eff_cost:=case when not elig then null when has_override then v.permitted_cost_cents else manual_schedule_cost_v2(m.principal_cents,funding,s) end;
   f:=manual_fee_v2(m.principal_cents,funding,native,mx,eff_cost,elig);
   if m.principal_cents+f>99999999 then raise exception 'amount_limit';end if;
   update manual_payments set method=funding,fee_cents=f,native_status=native,native_max_cents=mx,acceptance_cost_cents=eff_cost,fee_evidence_sha256=eff_sha,fee_schedule_id=eff_sched,fee_schedule_version=eff_sched_ver,payment_category=eff_cat,intent_id=arg->>'intent_id',status='quoted',quote_expires_at=now()+interval '15 minutes' where id=m.id returning * into m;
  elsif op='accept' then
   if m.status not in ('quoted','accepted') or m.quote_expires_at<=now() or m.policy_version<>pv then raise exception 'quote_expired_or_changed';end if;
   eff_cost:=case when not elig then null when has_override then v.permitted_cost_cents else manual_schedule_cost_v2(m.principal_cents,m.method,s) end;
   expected_fee:=manual_fee_v2(m.principal_cents,m.method,m.native_status,m.native_max_cents,eff_cost,elig);
   if m.policy_version<>pv or expected_fee<>m.fee_cents or eff_sha is distinct from m.fee_evidence_sha256 or eff_cost is distinct from m.acceptance_cost_cents or eff_cat is distinct from m.payment_category or eff_sched is distinct from m.fee_schedule_id or eff_sched_ver is distinct from m.fee_schedule_version then raise exception 'quote_expired_or_changed';end if;
   if arg->'agree' is distinct from 'true'::jsonb or arg->>'policy_version' is distinct from m.policy_version or arg->>'method' is distinct from m.method or (arg->>'principal_cents')::bigint is distinct from m.principal_cents or (arg->>'fee_cents')::bigint is distinct from m.fee_cents or (arg->>'total_cents')::bigint is distinct from m.total_cents then raise exception 'exact_affirmative_acceptance_required';end if;
   update manual_payments set accepted_at=coalesce(accepted_at,now()),status='accepted' where id=m.id returning * into m;
  elsif op='action_required' then
   if m.method='ach' or m.status not in ('reserved','requires_action') or m.accepted_at is null or m.checkout_expires_at<=now() or arg->>'intent_id' is distinct from m.intent_id or arg->>'payment_method_id' is distinct from m.payment_method_id or (arg->>'sequence')::int is distinct from m.confirm_sequence then raise exception 'reconfirmation_denied';end if;
   update manual_payments set status='requires_action' where id=m.id returning * into m;
  elsif op in ('reserve','reconfirm') then
   if m.accepted_at is null or m.status not in ('accepted','reserved','checkout_open','requires_action','processing','paid_unapplied') then raise exception 'accepted_quote_required';end if;
   if m.status in ('accepted','reserved','requires_action') then
    eff_cost:=case when not elig then null when has_override then v.permitted_cost_cents else manual_schedule_cost_v2(m.principal_cents,m.method,s) end;
    expected_fee:=manual_fee_v2(m.principal_cents,m.method,m.native_status,m.native_max_cents,eff_cost,elig);
    if m.policy_version<>pv or expected_fee<>m.fee_cents or eff_sha is distinct from m.fee_evidence_sha256 or eff_cost is distinct from m.acceptance_cost_cents or eff_cat is distinct from m.payment_category or eff_sched is distinct from m.fee_schedule_id or eff_sched_ver is distinct from m.fee_schedule_version then raise exception 'quote_expired_or_changed';end if;
   end if;
   if op='reconfirm' then
    if m.method='ach' or m.status<>'requires_action' or m.checkout_expires_at<=now() or m.confirm_sequence>=3 or (arg->>'sequence')::int is distinct from m.confirm_sequence then raise exception 'reconfirmation_denied';end if;
    update manual_payments set confirm_sequence=confirm_sequence+1,status='reserved' where id=m.id returning * into m;
   elsif m.status='accepted' then
    if m.quote_expires_at<=now() or (elig and eff_expires<now()+interval '60 minutes') then raise exception 'quote_expired_or_changed';end if;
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
   if m.charge_id is null or m.status not in ('paid_unapplied','review') or m.refund_allocation_review then raise exception 'refund_unavailable';end if;
   rp:=m.refund_principal_cents+(arg->>'principal_cents')::bigint;rf:=manual_refund_target(m.principal_cents,m.fee_cents,rp);
   if rf is null or rp<=m.refund_principal_cents or rf<m.refund_fee_cents then raise exception 'invalid_refund';end if;
   return jsonb_build_object('reference',m.id,'charge_id',m.charge_id,'refund_principal_cents',rp-m.refund_principal_cents,'refund_fee_cents',rf-m.refund_fee_cents,'refund_total_cents',rp-m.refund_principal_cents+rf-m.refund_fee_cents,'expected_prior_refund_cents',m.refund_gross_cents);
  end if;
  st:=arg->>'state';
  if coalesce(arg->>'event_id','') !~ '^evt_[A-Za-z0-9]+$' or coalesce(st,'') not in ('requires_action','processing','paid_unapplied','failed','expired','review','refund') or arg->'livemode' is distinct from to_jsonb(e.environment='live') then raise exception 'invalid_event';end if;
  if exists(select 1 from manual_events where event_id=arg->>'event_id' and payment_id=m.id) then return jsonb_build_object('outcome','duplicate');end if;
  if m.accepted_at is null or m.reserved_at is null or (m.method='ach' and (m.session_id is null or m.session_id is distinct from arg->>'session_id')) or (m.method<>'ach' and (m.intent_id is null or m.intent_id is distinct from arg->>'intent_id' or m.payment_method_id is distinct from arg->>'payment_method_id')) or (m.intent_id is not null and m.intent_id is distinct from arg->>'intent_id') then raise exception 'event_binding_mismatch';end if;
  bt_id:=arg->>'balance_transaction_id';
  proc_cost:=(arg->>'processor_cost_cents')::bigint;
  net_in:=(arg->>'net_cents')::bigint;
  if (bt_id is not null or proc_cost is not null or net_in is not null) and (bt_id is null or bt_id !~ '^txn_[A-Za-z0-9]+$' or proc_cost is null or net_in is null or proc_cost<0 or proc_cost+net_in<>m.total_cents or (m.balance_transaction_id is not null and m.balance_transaction_id<>bt_id)) then
   raise exception 'processor_cost_mismatch';
  end if;
  if st='refund' then
   gross:=(arg->>'refund_gross_cents')::bigint;
   if coalesce(arg->>'charge_id','') !~ '^ch_[A-Za-z0-9]+$' or (m.charge_id is not null and m.charge_id is distinct from arg->>'charge_id') or gross is null or gross<=0 or gross>m.total_cents or arg->'verified_success' is distinct from 'true'::jsonb or arg->>'currency' is distinct from 'usd' or (arg->>'gross_cents')::bigint is distinct from m.total_cents or (arg->>'fee_cents')::bigint is distinct from m.fee_cents or arg->>'funding' is distinct from m.method or coalesce(arg->>'intent_id','') !~ '^pi_[A-Za-z0-9]+$' then raise exception 'refund_binding';end if;
   if gross<=m.refund_observed_gross_cents then outcome:='ignored_prior_refund';
   else
    rp:=least(m.principal_cents,ceil(gross::numeric*m.principal_cents/m.total_cents)::bigint);rf:=gross-rp;
    if rf<>manual_refund_target(m.principal_cents,m.fee_cents,rp) or rp<m.refund_principal_cents or rf<m.refund_fee_cents then
     update manual_payments set status='review',charge_id=arg->>'charge_id',intent_id=arg->>'intent_id',balance_transaction_id=coalesce(balance_transaction_id,bt_id),processor_cost_cents=coalesce(processor_cost_cents,proc_cost),net_cents=coalesce(net_cents,net_in),refund_observed_gross_cents=gross,refund_allocation_review=true where id=m.id;
     outcome:='refund_allocation_review';
    else
     update manual_payments set charge_id=arg->>'charge_id',intent_id=arg->>'intent_id',balance_transaction_id=coalesce(balance_transaction_id,bt_id),processor_cost_cents=coalesce(processor_cost_cents,proc_cost),net_cents=coalesce(net_cents,net_in),refund_gross_cents=gross,refund_observed_gross_cents=gross,refund_principal_cents=rp,refund_fee_cents=rf,status='review' where id=m.id;
     outcome:='refund_recorded';
    end if;
   end if;
  elsif m.status in ('paid_unapplied','review') and st not in ('review','paid_unapplied') then outcome:='ignored_prior_terminal';
  elsif st='paid_unapplied' then
   if m.status='review' then outcome:='prior_review';
   elsif arg->'verified_success' is distinct from 'true'::jsonb or arg->>'currency' is distinct from 'usd' or (arg->>'gross_cents')::bigint is distinct from m.total_cents or (arg->>'fee_cents')::bigint is distinct from m.fee_cents or arg->>'funding' is distinct from m.method or coalesce(arg->>'intent_id','') !~ '^pi_[A-Za-z0-9]+$' or coalesce(arg->>'charge_id','') !~ '^ch_[A-Za-z0-9]+$' or (proc_cost is not null and m.fee_cents>proc_cost) then
    update manual_payments set status='review',charge_id=coalesce(charge_id,arg->>'charge_id'),intent_id=coalesce(intent_id,arg->>'intent_id'),balance_transaction_id=coalesce(balance_transaction_id,bt_id),processor_cost_cents=coalesce(processor_cost_cents,proc_cost),net_cents=coalesce(net_cents,net_in) where id=m.id;
    outcome:='review';
   elsif m.status='paid_unapplied' and m.charge_id=arg->>'charge_id' then
    update manual_payments set balance_transaction_id=coalesce(balance_transaction_id,bt_id),processor_cost_cents=coalesce(processor_cost_cents,proc_cost),net_cents=coalesce(net_cents,net_in) where id=m.id;
    outcome:='duplicate_payment';
   elsif m.status='paid_unapplied' then update manual_payments set status='review' where id=m.id;outcome:='review';
   else
    update manual_payments set status='paid_unapplied',intent_id=arg->>'intent_id',charge_id=arg->>'charge_id',balance_transaction_id=coalesce(balance_transaction_id,bt_id),processor_cost_cents=coalesce(processor_cost_cents,proc_cost),net_cents=coalesce(net_cents,net_in) where id=m.id;
    outcome:='paid_unapplied';
   end if;
  else update manual_payments set status=st,intent_id=coalesce(intent_id,arg->>'intent_id') where id=m.id;outcome:=st;end if;
  insert into manual_events(event_id,payment_id,disposition) values(arg->>'event_id',m.id,outcome);
  return jsonb_build_object('outcome',outcome);
 else raise exception 'unsupported_operation';end if;
 return jsonb_build_object('reference',m.id,'status',m.status,'method',m.method,'principal_cents',m.principal_cents,'fee_cents',m.fee_cents,'tax_cents',0,'total_cents',m.total_cents,'policy_version',m.policy_version,'fee_schedule_version',m.fee_schedule_version,'simulation',m.simulation,'expires_at',m.quote_expires_at,'accepted_at',m.accepted_at,'payment_method_id',m.payment_method_id,'intent_id',m.intent_id,'native_status',m.native_status,'native_max_cents',m.native_max_cents,'payer_name',m.payer_name,'child_reference',m.child_reference,'session_id',m.session_id,'checkout_url',m.checkout_url,'checkout_expires_at',extract(epoch from m.checkout_expires_at)::bigint,'confirm_sequence',m.confirm_sequence,'refund_gross_cents',m.refund_gross_cents,'refund_observed_gross_cents',m.refund_observed_gross_cents,'refund_allocation_review',m.refund_allocation_review);
end $function$;

revoke all on function public.h2h_manual_payment_v2(text,jsonb) from public,anon,authenticated;
grant execute on function public.h2h_manual_payment_v2(text,jsonb) to service_role;

commit;
