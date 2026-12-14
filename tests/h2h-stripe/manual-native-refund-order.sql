begin;do $$ declare q jsonb;ref uuid;t text:=repeat('e',64);ac jsonb;ev jsonb;begin
q:=public.h2h_manual_payment_v2('start',jsonb_build_object('token_hash',t,'payer_name','Synthetic Parent','child_reference','Synthetic Child','method','card','principal_cents',10000));ref:=(q->>'reference')::uuid;ac:=jsonb_build_object('reference',ref,'token_hash',t);
perform public.h2h_manual_payment_v2('claim_method',ac||'{"payment_method_id":"pm_refundfirst"}');
q:=public.h2h_manual_payment_v2('quote',ac||'{"payment_method_id":"pm_refundfirst","intent_id":"pi_refundfirst","funding":"debit","native_status":"unavailable"}');
perform public.h2h_manual_payment_v2('accept',q||jsonb_build_object('token_hash',t,'agree',true));
perform public.h2h_manual_payment_v2('reserve',ac);
ev:=jsonb_build_object('reference',ref,'event_id','evt_refundfirst','state','refund','intent_id','pi_refundfirst','payment_method_id','pm_refundfirst','charge_id','ch_refundfirst','livemode',false,'currency','usd','gross_cents',10000,'fee_cents',0,'funding','debit','verified_success',true,'refund_gross_cents',2500);
if public.h2h_manual_payment_v2('event',ev)->>'outcome'<>'refund_recorded' then raise exception 'refund first';end if;
if public.h2h_manual_payment_v2('event',ev||'{"event_id":"evt_paidlater","state":"paid_unapplied"}')->>'outcome'<>'prior_review' then raise exception 'out of order paid';end if;
if public.h2h_manual_payment_v2('event',ev||'{"event_id":"evt_olderrefund","refund_gross_cents":2000}')->>'outcome'<>'ignored_prior_refund' then raise exception 'out of order refund';end if;
end $$;rollback;