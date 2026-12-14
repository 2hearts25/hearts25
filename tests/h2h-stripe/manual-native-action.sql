begin;do $$ declare t text:=repeat('d',64);q jsonb;r jsonb;ref uuid;ac jsonb;begin
q:=public.h2h_manual_payment_v2('start',jsonb_build_object('token_hash',t,'payer_name','Synthetic Parent','child_reference','Synthetic Child','method','card','principal_cents',10000));ref:=(q->>'reference')::uuid;ac:=jsonb_build_object('reference',ref,'token_hash',t);
perform public.h2h_manual_payment_v2('claim_method',ac||'{"payment_method_id":"pm_3dsfixture"}');
q:=public.h2h_manual_payment_v2('quote',ac||'{"payment_method_id":"pm_3dsfixture","intent_id":"pi_3dsfixture","funding":"debit","native_status":"unavailable"}');
perform public.h2h_manual_payment_v2('accept',q||jsonb_build_object('token_hash',t,'agree',true));
r:=public.h2h_manual_payment_v2('reserve',ac);
begin perform public.h2h_manual_payment_v2('reconfirm',ac||'{"sequence":1}');raise exception 'test failed';exception when others then if sqlerrm<>'reconfirmation_denied' then raise;end if;end;
perform public.h2h_manual_payment_v2('action_required',ac||'{"sequence":1,"intent_id":"pi_3dsfixture","payment_method_id":"pm_3dsfixture"}');
r:=public.h2h_manual_payment_v2('reconfirm',ac||'{"sequence":1}');
if r->>'confirm_sequence'<>'2' then raise exception 'sequence';end if;
begin perform public.h2h_manual_payment_v2('reconfirm',ac||'{"sequence":1}');raise exception 'test failed';exception when others then if sqlerrm<>'reconfirmation_denied' then raise;end if;end;
end $$;rollback;