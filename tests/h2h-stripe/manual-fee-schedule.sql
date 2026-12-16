begin;
do $$
declare
 actor uuid := gen_random_uuid();
 sched_id uuid;
 t text;
 q jsonb;
 r jsonb;
 ref uuid;
 ev jsonb;
 matrix bigint[][] := array[
  array[2500, 72, 2572],
  array[5000, 145, 5145],
  array[10000, 290, 10290],
  array[12500, 362, 12862],
  array[15000, 435, 15435],
  array[17242, 500, 17742],
  array[20000, 500, 20500],
  array[50000, 500, 50500]
 ];
 ach_matrix bigint[][] := array[
  array[2500, 20, 2520],
  array[5000, 40, 5040],
  array[10000, 80, 10080],
  array[12500, 100, 12600],
  array[20000, 100, 20100],
  array[50000, 100, 50100]
 ];
 i int;
 p bigint;
 exp_fee bigint;
 exp_tot bigint;
begin
 -- 0. Role & RLS checks
 if has_table_privilege('anon','h2h_billing.manual_fee_schedules','SELECT')
  or has_table_privilege('authenticated','h2h_billing.manual_fee_schedules','SELECT')
  or has_table_privilege('service_role','h2h_billing.manual_fee_schedules','SELECT')
  or has_function_privilege('authenticated','public.h2h_manual_payment_v2(text,jsonb)','EXECUTE') then
  raise exception 'privilege violation';
 end if;

 insert into h2h_billing.staff(actor) values(actor);
 update h2h_billing.manual_controls set checkout_enabled=true, verified_fees_enabled=true where singleton;

 -- 1. Without an active schedule, capabilities.verified_fees_enabled must be false and quotes must fail-closed to $0 fee
 if (public.h2h_manual_payment_v2('capabilities','{}'::jsonb)->>'verified_fees_enabled')::boolean <> false then
  raise exception 'capabilities should report verified_fees_enabled=false without active schedule';
 end if;

 -- 2. Insert merchant-level verified fee policy & permitted-cost schedule (290 bps + 30c credit cost, 80 bps capped at 500c ACH cost)
 insert into h2h_billing.manual_fee_schedules(
  schedule_version, policy_version, private_eligible, pfcc_eligible,
  credit_permitted_bps, credit_permitted_fixed_cents, credit_permitted_cap_cents,
  ach_permitted_bps, ach_permitted_fixed_cents, ach_permitted_cap_cents,
  evidence_reference, evidence_sha256, simulation, approved_by, effective_at, expires_at, active
 ) values (
  'sandbox-verified-schedule-v1', 'manual-native-v2', true, true,
  290, 30, null,
  80, 0, 500,
  'Stripe sandbox verified BalanceTransaction processor cost schedule', repeat('d',64), true,
  actor, now()-interval '5 minutes', now()+interval '30 days', true
 ) returning id into sched_id;

 if (public.h2h_manual_payment_v2('capabilities','{}'::jsonb)->>'verified_fees_enabled')::boolean <> true
  or public.h2h_manual_payment_v2('capabilities','{}'::jsonb)->>'fee_schedule_version' <> 'sandbox-verified-schedule-v1' then
  raise exception 'capabilities schedule discovery failed';
 end if;

 -- 3. Full Credit Card Fee Matrix ($25 -> $500) automatic operational assessment without per-transaction staff insertion
 for i in 1..array_length(matrix, 1) loop
  p := matrix[i][1]; exp_fee := matrix[i][2]; exp_tot := matrix[i][3];
  t := lpad(to_hex(i), 64, '1');
  q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',t,'payer_name','Synthetic Matrix Parent','child_reference','ZZTEST Matrix Child','method','card','principal_cents',p));
  ref := (q->>'reference')::uuid;
  perform public.h2h_manual_payment_v2('claim_method', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_cc'||i));
  q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_cc'||i,'intent_id','pi_cc'||i,'funding','credit','native_status','available','native_max_cents',floor(p::numeric*30/1000)::bigint));
  if (q->>'fee_cents')::bigint <> exp_fee or (q->>'total_cents')::bigint <> exp_tot or q->>'fee_schedule_version' <> 'sandbox-verified-schedule-v1' then
   raise exception 'credit matrix mismatch at %: got fee=% total=%', p, q->>'fee_cents', q->>'total_cents';
  end if;
 end loop;

 -- 4. Full ACH Fee Matrix ($25 -> $500) automatic operational assessment
 for i in 1..array_length(ach_matrix, 1) loop
  p := ach_matrix[i][1]; exp_fee := ach_matrix[i][2]; exp_tot := ach_matrix[i][3];
  t := lpad(to_hex(100+i), 64, '2');
  q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',t,'payer_name','Synthetic ACH Parent','child_reference','ZZTEST ACH Child','method','ach','principal_cents',p));
  ref := (q->>'reference')::uuid;
  q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',t));
  if (q->>'fee_cents')::bigint <> exp_fee or (q->>'total_cents')::bigint <> exp_tot then
   raise exception 'ach matrix mismatch at %: got fee=% total=%', p, q->>'fee_cents', q->>'total_cents';
  end if;
 end loop;

 -- 5. Debit, prepaid, unknown funding, and unavailable native surcharge exclusions -> $0.00
 foreach t in array array['debit','prepaid','unknown'] loop
  q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',md5(t)||md5(t),'payer_name','Synthetic Card Parent','child_reference','ZZTEST Card Child','method','card','principal_cents',10000));
  ref := (q->>'reference')::uuid;
  perform public.h2h_manual_payment_v2('claim_method', jsonb_build_object('reference',ref,'token_hash',md5(t)||md5(t),'payment_method_id','pm_ex'||t));
  q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',md5(t)||md5(t),'payment_method_id','pm_ex'||t,'intent_id','pi_ex'||t,'funding',t,'native_status','available','native_max_cents',300));
  if (q->>'fee_cents')::bigint <> 0 then raise exception 'funding exclusion failed for %', t; end if;
 end loop;

 t := repeat('3', 64);
 q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',t,'payer_name','Synthetic Unavail','child_reference','ZZTEST Unavail','method','card','principal_cents',10000));
 ref := (q->>'reference')::uuid;
 perform public.h2h_manual_payment_v2('claim_method', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_unavail'));
 q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_unavail','intent_id','pi_unavail','funding','credit','native_status','unavailable','native_max_cents',null));
 if (q->>'fee_cents')::bigint <> 0 then raise exception 'unavailable native surcharge exclusion failed'; end if;

 -- 6. Lower Stripe native surcharge maximum ($1.95 < $2.90 on $100) AND lower permitted merchant acceptance cost ($1.80 < $2.90 on $100)
 t := repeat('4', 64);
 q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',t,'payer_name','Synthetic Native Cap','child_reference','ZZTEST Cap','method','card','principal_cents',10000));
 ref := (q->>'reference')::uuid;
 perform public.h2h_manual_payment_v2('claim_method', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_natcap'));
 q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_natcap','intent_id','pi_natcap','funding','credit','native_status','available','native_max_cents',195));
 if (q->>'fee_cents')::bigint <> 195 then raise exception 'lower Stripe native surcharge max failed'; end if;

 update h2h_billing.manual_fee_schedules set credit_permitted_bps=180, credit_permitted_fixed_cents=0 where id=sched_id;
 -- Changing schedule invalidates previously unaccepted quote!
 begin
  perform public.h2h_manual_payment_v2('accept', q||jsonb_build_object('token_hash',t,'agree',true));
  raise exception 'expected quote_expired_or_changed after schedule cost change';
 exception when others then
  if sqlerrm <> 'quote_expired_or_changed' then raise; end if;
 end;

 t := repeat('5', 64);
 q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',t,'payer_name','Synthetic Cost Cap','child_reference','ZZTEST Cost','method','card','principal_cents',10000));
 ref := (q->>'reference')::uuid;
 perform public.h2h_manual_payment_v2('claim_method', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_costcap'));
 q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_costcap','intent_id','pi_costcap','funding','credit','native_status','available','native_max_cents',300));
 if (q->>'fee_cents')::bigint <> 180 then raise exception 'lower permitted merchant cost failed'; end if;

 -- Restore 290 bps + 30c
 update h2h_billing.manual_fee_schedules set credit_permitted_bps=290, credit_permitted_fixed_cents=30 where id=sched_id;

 -- 7. Authorized internal service fee waiver (waived=true) & explicit PFCC override (eligible_category='pfcc')
 t := repeat('6', 64);
 q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',t,'payer_name','Synthetic Waived','child_reference','ZZTEST Waived','method','card','principal_cents',10000));
 ref := (q->>'reference')::uuid;
 insert into h2h_billing.manual_fee_evidence(payment_id,eligible_category,permitted_cost_cents,evidence_sha256,reviewed_by,expires_at,waived)
  values(ref,'pfcc',320,repeat('a',64),actor,now()+interval '2 hours',true);
 perform public.h2h_manual_payment_v2('claim_method', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_waived'));
 q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_waived','intent_id','pi_waived','funding','credit','native_status','available','native_max_cents',300));
 if (q->>'fee_cents')::bigint <> 0 then raise exception 'internal waiver failed'; end if;

 t := repeat('7', 64);
 q := public.h2h_manual_payment_v2('start', jsonb_build_object('token_hash',t,'payer_name','Synthetic PFCC Parent','child_reference','ZZTEST PFCC Child','method','card','principal_cents',10000));
 ref := (q->>'reference')::uuid;
 insert into h2h_billing.manual_fee_evidence(payment_id,eligible_category,permitted_cost_cents,evidence_sha256,reviewed_by,expires_at,waived)
  values(ref,'pfcc',320,repeat('b',64),actor,now()+interval '2 hours',false);
 perform public.h2h_manual_payment_v2('claim_method', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_pfcc'));
 q := public.h2h_manual_payment_v2('quote', jsonb_build_object('reference',ref,'token_hash',t,'payment_method_id','pm_pfcc','intent_id','pi_pfcc','funding','credit','native_status','available','native_max_cents',300));
 if (q->>'fee_cents')::bigint <> 290 then raise exception 'explicit PFCC surcharge failed'; end if;
 perform public.h2h_manual_payment_v2('accept', q||jsonb_build_object('token_hash',t,'agree',true));
 r := public.h2h_manual_payment_v2('reserve', q||jsonb_build_object('token_hash',t));

 -- 8. Settlement records actual BalanceTransaction processor_cost_cents and flags review if processor_cost_cents < fee_cents
 ev := jsonb_build_object('reference',ref,'event_id','evt_pfccsettled','state','paid_unapplied','intent_id','pi_pfcc','payment_method_id','pm_pfcc','charge_id','ch_pfcc','livemode',false,'currency','usd','gross_cents',10290,'fee_cents',290,'funding','credit','verified_success',true,'balance_transaction_id','txn_pfcc1','processor_cost_cents',328,'net_cents',9962);
 if public.h2h_manual_payment_v2('event',ev)->>'outcome' <> 'paid_unapplied' then raise exception 'pfcc settlement failed'; end if;

 -- 9. Live environment guard rejects simulation=true schedule
 update h2h_billing.release_controls set environment='live' where singleton;
 if (public.h2h_manual_payment_v2('capabilities','{}'::jsonb)->>'verified_fees_enabled')::boolean <> false then
  raise exception 'live mode must reject simulation=true fee schedule';
 end if;
end $$;
rollback;
