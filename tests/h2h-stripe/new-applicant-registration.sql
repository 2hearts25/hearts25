begin;do $$ declare a uuid:=gen_random_uuid();r jsonb;j jsonb;t text:=repeat('a',64);i uuid;begin
j:=jsonb_build_object('application_id',a,'application_reference','QA-NEW-APPLICANT','token_hash',t,'fresh_submission',true);
r:=public.h2h_enrollment_registration('issue',j);i:=(r->>'registration')::uuid;
if r->>'issued'<>'true' then raise exception 'issue';end if;
if public.h2h_enrollment_registration('issue',j)->>'issued'<>'false' then raise exception 'duplicate issue';end if;
j:=jsonb_build_object('registration',i,'token_hash',t,'method','card','consent_version','registration-v1');
begin perform public.h2h_enrollment_registration('reserve',j||'{"agree":false}');raise exception 'test failed';exception when others then if sqlerrm<>'registration_consent_required' then raise;end if;end;
r:=public.h2h_enrollment_registration('reserve',j||'{"agree":true}');
if r->>'amount_due_cents'<>'0' or r->>'automatic_billing'<>'false' then raise exception 'no charges';end if;
perform public.h2h_enrollment_registration('bind_customer',j||'{"customer_id":"cus_registrationfixture"}');
perform public.h2h_enrollment_registration('bind_session',j||'{"session_id":"cs_test_registrationfixture","checkout_url":"https://checkout.stripe.com/c/pay/fixture"}');
r:=public.h2h_enrollment_registration('observe',jsonb_build_object('registration',i,'session_id','cs_test_registrationfixture','customer_id','cus_registrationfixture','livemode',false,'state','registered','verified_success',true,'setup_intent_id','seti_fixture','payment_method_id','pm_fixture','payment_method_type','card','brand','visa','last4','4242'));
if r->>'status'<>'registered' or r->>'last4'<>'4242' then raise exception 'register';end if;
begin perform public.h2h_enrollment_registration('status',j||jsonb_build_object('token_hash',repeat('b',64)));raise exception 'test failed';exception when no_data_found then null;end;
if has_function_privilege('authenticated','public.h2h_enrollment_registration(text,jsonb)','EXECUTE') then raise exception 'access';end if;
end $$;rollback;