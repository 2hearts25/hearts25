begin;
do $test$
declare g uuid:=gen_random_uuid(); f uuid; p uuid; d uuid; a uuid; q uuid; j jsonb; d2 uuid; a2 uuid; q2 uuid; b jsonb;
begin
 insert into h2h_billing.families(guardian,customer) values(g,'cus_settlementfixture') returning id into f;
 insert into h2h_billing.plans(family,kind,cents,cadence,anchor_date) values(f,'private',10000,'weekly','2027-04-05') returning id into p;
 insert into h2h_billing.dues(plan,family,due_on,cents) values(p,f,'2027-04-05',10000) returning id into d;
 -- Synthetic accepted fee quote; no Stripe transaction is created.
 insert into h2h_billing.attempts(family,due,mode,cents,state,session_id) values(f,d,'pay',10000,'open','cs_test_settlementfixture') returning id into a;
 insert into h2h_billing.payment_quotes(family,due,actor,method,principal_cents,fee_cents,policy_version,simulation,accepted_at,attempt_id) values(f,d,g,'credit',10000,290,'sandbox-fee-draft-v2',true,now(),a) returning id into q;
 j:=jsonb_build_object('attempt',a,'event','evt_settlementfixture','kind','payment_intent.succeeded','external','pi_settlementfixture','intent','pi_settlementfixture','charge','ch_settlementfixture','customer','cus_settlementfixture','session','cs_test_settlementfixture','gross_cents',10290,'funding','credit','currency','usd','livemode',false,'verified_success',true,'processor_cost_cents',328,'net_cents',9962,'balance_transaction','txn_settlementfixture');
 if public.h2h_settle_quote(j||'{"event":"evt_wronggross","gross_cents":10000}')<>'review' then raise exception 'gross guard';end if;
 if (select remaining from h2h_billing.balances where id=d)<>10000 then raise exception 'premature posting';end if;
 if public.h2h_settle_quote(j||'{"event":"evt_wrongfunding","funding":"debit"}')<>'review' then raise exception 'funding guard';end if;
 if public.h2h_settle_quote(j||'{"event":"evt_wrongmode","livemode":true}')<>'review' then raise exception 'mode guard';end if;
 if public.h2h_settle_quote(j||'{"event":"evt_badcost","processor_cost_cents":100,"net_cents":10190}')<>'review' then raise exception 'cost guard';end if;
 if public.h2h_settle_quote(j)<>'handled' then raise exception 'settlement';end if;
 if (select remaining from h2h_billing.balances where id=d)<>0 or (select sum(cents) from h2h_billing.ledger where due=d)<>10000 then raise exception 'principal only';end if;
 if not exists(select 1 from h2h_billing.payment_settlements where attempt=a and service_fee_cents=290 and gross_cents=10290 and processor_cost_cents=328 and net_cents=9962) then raise exception 'allocation';end if;
 if public.h2h_settle_quote(j)<>'duplicate' or public.h2h_settle_quote(j||'{"event":"evt_secondsettlement"}')<>'duplicate_payment' then raise exception 'duplicate handling';end if;
 if (select count(*) from h2h_billing.ledger where due=d)<>1 or (select count(*) from h2h_billing.payment_settlements where attempt=a)<>1 then raise exception 'duplicate posting';end if;
 insert into h2h_billing.dues(plan,family,due_on,cents) values(p,f,'2027-04-12',10000) returning id into d2;
 insert into h2h_billing.attempts(family,due,mode,cents,state,session_id) values(f,d2,'pay',10000,'open','cs_test_settlementtwo') returning id into a2;
 insert into h2h_billing.payment_quotes(family,due,actor,method,principal_cents,fee_cents,policy_version,simulation,accepted_at,attempt_id) values(f,d2,g,'debit',10000,0,'sandbox-fee-draft-v2',true,now(),a2) returning id into q2;
 b:=j||jsonb_build_object('attempt',a2,'event','evt_debitfixture','intent','pi_debitfixture','external','pi_debitfixture','charge','ch_debitfixture','session','cs_test_settlementtwo','gross_cents',10000,'funding','debit','processor_cost_cents',null,'net_cents',null,'balance_transaction',null);
 if public.h2h_settle_quote(b)<>'handled' then raise exception 'zero fee settlement';end if;
 if not exists(select 1 from h2h_billing.payment_settlements where attempt=a2 and service_fee_cents=0 and processor_cost_cents is null) then raise exception 'pending cost';end if;
 if has_function_privilege('authenticated','public.h2h_settle_quote(jsonb)','EXECUTE') or has_table_privilege('anon','h2h_billing.payment_settlements','SELECT') then raise exception 'client access';end if;
 if (select count(*) from h2h_billing.settlement_reviews where attempt=a)<>4 then raise exception 'review persistence';end if;
end $test$;
rollback;
