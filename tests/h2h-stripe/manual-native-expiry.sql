begin;do $$ declare t text:=repeat('f',64);q jsonb;ref uuid;ac jsonb;actor uuid:=gen_random_uuid();begin
q:=public.h2h_manual_payment_v2('start',jsonb_build_object('token_hash',t,'payer_name','Synthetic Parent','child_reference','Synthetic Child','method','ach','principal_cents',10000));ref:=(q->>'reference')::uuid;ac:=jsonb_build_object('reference',ref,'token_hash',t);
q:=public.h2h_manual_payment_v2('quote',ac);
insert into h2h_billing.staff values(actor);
insert into h2h_billing.manual_fee_evidence(payment_id,eligible_category,permitted_cost_cents,evidence_sha256,reviewed_by,expires_at) values(ref,'private',100,repeat('e',64),actor,now()+interval '2 hours');
update h2h_billing.manual_controls set verified_fees_enabled=true;
begin perform public.h2h_manual_payment_v2('accept',q||jsonb_build_object('token_hash',t,'agree',true));raise exception 'test failed';exception when others then if sqlerrm<>'quote_expired_or_changed' then raise;end if;end;
update h2h_billing.manual_payments set created_at=now()-interval '25 hours' where id=ref;
begin perform public.h2h_manual_payment_v2('status',ac);raise exception 'test failed';exception when no_data_found then null;end;
end $$;rollback;