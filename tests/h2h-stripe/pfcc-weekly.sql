begin;
do $test$
declare s uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); f uuid; f2 uuid; app uuid:=gen_random_uuid(); terms uuid:=gen_random_uuid(); p uuid; p2 uuid; ids uuid[]; d uuid; count_before integer; h text:=repeat('a',64);
begin
 insert into h2h_billing.staff values(s);
 insert into h2h_billing.families(guardian,customer) values(g,'cus_pffixture') returning id into f;
 insert into h2h_billing.families(guardian,customer) values(gen_random_uuid(),'cus_pfother') returning id into f2;
 insert into h2h_billing.enrollment_links(application_id,family,verified_by,evidence_sha256) values(app,f,s,h);
 insert into h2h_billing.plans(family,kind,cents,cadence,anchor_date) values(f,'pfcc',2500,'monthly','2027-03-01') returning id into p;
 insert into h2h_billing.plans(family,kind,cents,cadence,anchor_date) values(f2,'pfcc',2500,'monthly','2027-03-01') returning id into p2;
 select count(*) into count_before from h2h_billing.dues where plan=p;
 perform h2h_billing.accrue('2027-03-31');
 if (select count(*) from h2h_billing.dues where plan=p)<>count_before then raise exception 'legacy accrual not blocked';end if;
 with w as (insert into h2h_billing.pfcc_weeks(family,application_id,terms_id,terms_revision,week_start,agreed_due_on,state_copay_cents,care_cost_cap_cents,eligible,confirmed_by,evidence_sha256)
 select f,app,terms,1,dt::date,dt::date+4,2500,case when dt::date='2027-03-22' then 1000 else 5000 end,dt::date<>'2027-03-15',s,h
 from generate_series('2027-03-01'::date,'2027-03-29'::date,'7 days') dt returning id,week_start) select array_agg(id order by week_start) into ids from w;
 if (select sum(principal_cents) from h2h_billing.pfcc_weeks where family=f)<>8500 then raise exception 'actual week arithmetic';end if;
 begin perform h2h_billing.group_pfcc_weeks(p,ids,'2027-03-06',s);raise exception 'test_failed_late';exception when others then if sqlerrm<>'collection date exceeds earliest agreed weekly due date' then raise;end if;end;
 begin perform h2h_billing.group_pfcc_weeks(p2,ids,'2027-03-01',s);raise exception 'test_failed_family';exception when others then if sqlerrm<>'invalid principal or family' then raise;end if;end;
 begin perform h2h_billing.group_pfcc_weeks(p,ids,'2027-03-01',g);raise exception 'test_failed_staff';exception when others then if sqlerrm<>'staff approval required' then raise;end if;end;
 d:=h2h_billing.group_pfcc_weeks(p,ids,'2027-03-01',s);
 if (select cents from h2h_billing.dues where id=d)<>8500 or (select count(*) from h2h_billing.pfcc_collection_members where due=d)<>5 then raise exception 'group total';end if;
 begin perform h2h_billing.group_pfcc_weeks(p,ids,'2027-03-01',s);raise exception 'test_failed_duplicate';exception when others then if sqlerrm<>'week already grouped' then raise;end if;end;
 begin update h2h_billing.pfcc_weeks set eligible=true where id=ids[3];raise exception 'test_failed_immutable';exception when others then if sqlerrm<>'post a compensating entry' then raise;end if;end;
 if has_table_privilege('anon','h2h_billing.pfcc_weeks','SELECT') or has_table_privilege('authenticated','h2h_billing.enrollment_links','SELECT') or has_function_privilege('authenticated','h2h_billing.group_pfcc_weeks(uuid,uuid[],date,uuid)','EXECUTE') then raise exception 'client permissions';end if;
end $test$;
rollback;
