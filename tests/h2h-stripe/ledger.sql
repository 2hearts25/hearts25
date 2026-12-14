-- Inside the migration transaction before ROLLBACK, synthetic data only.
do $test$
declare g uuid:=gen_random_uuid(); f uuid; p uuid; d uuid; j jsonb; a jsonb; e jsonb;
begin
 insert into families(guardian,customer) values(g,'cus_fixture') returning id into f;
 insert into plans(family,kind,cents,cadence,anchor_date) values(f,'pfcc',500,'monthly','2028-01-31') returning id into p;
 perform accrue('2028-03-31'); perform accrue('2028-03-31');
 if (select count(*) from dues)<>3 or not exists(select from dues where due_on='2028-02-29') then raise exception 'month'; end if;
 select id into strict d from dues where due_on='2028-02-29';
 j:=jsonb_build_object('family',f,'due',d);
 begin perform public.h2h_sandbox('pay',gen_random_uuid(),j); raise exception 'access'; exception when no_data_found then null; end;
 insert into staff values(g);
 perform public.h2h_sandbox('record',g,j||jsonb_build_object('source','cash','cents',100,'reference',gen_random_uuid()));
 a:=public.h2h_sandbox('pay',g,j);
 if (a->>'cents')::int<>400 then raise exception 'balance'; end if;
 begin perform public.h2h_sandbox('pay',g,j); raise exception 'double'; exception when unique_violation then null; end;
 perform public.h2h_sandbox('bind',null,a||'{"session":"cs_fixture"}');
 e:=a||'{"event":"evt_1","kind":"payment_intent.processing","external":"pi_fixture","intent":"pi_fixture","session":"cs_fixture","mode":"pay","state":"processing"}';
 perform public.h2h_sandbox('event',null,e);
 if (select remaining from balances where id=d)<>400 then raise exception 'early credit'; end if;
 e:=e||'{"event":"evt_2","kind":"payment_intent.succeeded","state":"succeeded"}';
 perform public.h2h_sandbox('event',null,e); perform public.h2h_sandbox('event',null,e);
 perform public.h2h_sandbox('event',null,e||'{"event":"evt_3"}');
 if (select remaining from balances where id=d)<>0 or (select count(*) from ledger)<>2 then raise exception 'posting'; end if;
 perform public.h2h_sandbox('list',g,j);
end $test$;
