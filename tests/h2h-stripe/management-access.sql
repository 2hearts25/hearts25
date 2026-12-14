begin;
do $t$ declare a uuid:=gen_random_uuid(); begin
 begin perform public.h2h_management('overview',a,gen_random_uuid(),'{}');raise exception 'test failed';exception when others then if sqlerrm<>'management access denied' then raise;end if;end;
 insert into h2h_billing.staff values(a);
 begin perform public.h2h_management('overview',a,gen_random_uuid(),'{}');raise exception 'test failed';exception when others then if sqlerrm<>'Google management session required' then raise;end if;end;
 if has_function_privilege('authenticated','public.h2h_management(text,uuid,uuid,jsonb)','EXECUTE') or has_table_privilege('anon','h2h_billing.copay_source_records','SELECT') then raise exception 'client access';end if;
end $t$;
rollback;
