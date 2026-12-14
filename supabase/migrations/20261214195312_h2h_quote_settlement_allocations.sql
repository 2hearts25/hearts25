begin;
create table h2h_billing.payment_settlements(
 attempt uuid primary key references h2h_billing.attempts(id),
 quote uuid not null unique references h2h_billing.payment_quotes(id),
 intent text not null unique check(intent ~ '^pi_[A-Za-z0-9]+$'),
 charge_id text not null unique check(charge_id ~ '^ch_[A-Za-z0-9]+$'),
 event_id text not null unique references h2h_billing.events(id),
 principal_cents bigint not null check(principal_cents>0),
 service_fee_cents bigint not null check(service_fee_cents>=0),
 tax_cents bigint not null check(tax_cents=0),
 gross_cents bigint not null check(gross_cents=principal_cents+service_fee_cents+tax_cents),
 funding text not null check(funding in ('credit','debit','prepaid','ach','unknown')),
 balance_transaction text unique,
 processor_cost_cents bigint check(processor_cost_cents>=0),
 net_cents bigint,
 posted_at timestamptz not null default now(),
 check((balance_transaction is null and processor_cost_cents is null and net_cents is null) or
 (balance_transaction ~ '^txn_[A-Za-z0-9]+$' and processor_cost_cents is not null and net_cents is not null and gross_cents=processor_cost_cents+net_cents))
);
create table h2h_billing.settlement_reviews(
 event_id text primary key references h2h_billing.events(id),
 attempt uuid not null references h2h_billing.attempts(id),
 reason text not null,
 received_at timestamptz not null default now()
);
alter table h2h_billing.payment_settlements enable row level security;
alter table h2h_billing.settlement_reviews enable row level security;
create trigger settlement_immutable before update or delete on h2h_billing.payment_settlements for each row execute function h2h_billing.immutable_entry();
revoke all on h2h_billing.payment_settlements,h2h_billing.settlement_reviews from public,anon,authenticated,service_role;
-- Called only after server-side Stripe account/signature/canonical object checks.
-- This release intentionally permits sandbox reconciliation only.
create function public.h2h_settle_quote(arg jsonb) returns text
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare a attempts; q payment_quotes; f families; d balances; c release_controls; prior payment_settlements; reason text;
 eid text:=arg->>'event'; etype text:=arg->>'kind'; ext text:=arg->>'external';
 pid text:=arg->>'intent'; cid text:=arg->>'charge'; funding_in text:=arg->>'funding';
 gross bigint:=(arg->>'gross_cents')::bigint; cost bigint:=(arg->>'processor_cost_cents')::bigint;
 net bigint:=(arg->>'net_cents')::bigint; txn text:=arg->>'balance_transaction';
begin
 select * into strict c from release_controls where singleton;
 if c.environment<>'sandbox' or not c.collections_enabled then raise exception 'settlement disabled';end if;
 if arg->>'attempt' is null then return 'not_linked';end if;
 select * into q from payment_quotes where attempt_id=(arg->>'attempt')::uuid;
 if not found then return 'not_linked';end if;
 select * into strict a from attempts where id=q.attempt_id for update;
 select * into strict f from families where id=a.family;
 if eid is null or eid !~ '^evt_[A-Za-z0-9]+$' or etype not in ('payment_intent.succeeded','checkout.session.completed','checkout.session.async_payment_succeeded') or ext is null then raise exception 'invalid event';end if;
 insert into events(id,kind,external_id) values(eid,etype,ext) on conflict do nothing;
 if not found then
  if not exists(select 1 from events where id=eid and kind=etype and external_id=ext) then raise exception 'event conflict';end if;
  return 'duplicate';
 end if;
 select * into prior from payment_settlements where attempt=a.id;
 if found then
  if prior.intent=pid and prior.charge_id=cid and prior.gross_cents=gross then
   update events set disposition='handled' where id=eid;return 'duplicate_payment';
  end if;
  reason:='settled_attempt_conflict';
 elsif q.accepted_at is null or a.mode<>'pay' or q.family<>a.family or q.due<>a.due
   or a.cents<>q.principal_cents or arg->>'customer' is distinct from f.customer
   or a.session_id is null or arg->>'session' is distinct from a.session_id
   or (a.intent is not null and a.intent is distinct from pid)
   or pid is null or pid !~ '^pi_[A-Za-z0-9]+$' or cid is null or cid !~ '^ch_[A-Za-z0-9]+$' then reason:='binding_mismatch';
 elsif arg->'livemode' is distinct from 'false'::jsonb or arg->>'currency' is distinct from 'usd'
   or arg->'verified_success' is distinct from 'true'::jsonb or gross is distinct from q.total_cents then reason:='gross_or_status_mismatch';
 elsif a.state not in ('open','processing','review') then reason:='invalid_attempt_state';
 elsif funding_in is null or funding_in not in ('credit','debit','prepaid','ach','unknown') then reason:='unknown_funding';
 elsif q.method<>'unknown' and q.method<>funding_in then reason:='funding_mismatch';
 elsif q.fee_cents>0 and (funding_in not in ('credit','ach') or f.hardship or cost is null or cost<q.fee_cents) then reason:='fee_eligibility_review';
 elsif (txn is null and (cost is not null or net is not null)) or (txn is not null and (txn !~ '^txn_[A-Za-z0-9]+$' or cost is null or net is null or cost<0 or cost+net<>gross)) then reason:='processor_cost_mismatch';
 elsif exists(select 1 from payment_settlements where intent=pid or charge_id=cid or (txn is not null and balance_transaction=txn)) or exists(select 1 from ledger where source='stripe' and reference=pid) then reason:='duplicate_external_payment';
 else
  perform 1 from dues where id=q.due for update;
  select * into strict d from balances where id=q.due;
  if d.remaining<>q.principal_cents then reason:='balance_changed';end if;
 end if;
 if reason is not null then
  insert into settlement_reviews(event_id,attempt,reason) values(eid,a.id,reason);
  if a.state<>'succeeded' then update attempts set state='review' where id=a.id;end if;
  return 'review';
 end if;
 insert into ledger(due,source,reference,cents) values(q.due,'stripe',pid,q.principal_cents);
 insert into payment_settlements(attempt,quote,intent,charge_id,event_id,principal_cents,service_fee_cents,tax_cents,gross_cents,funding,balance_transaction,processor_cost_cents,net_cents)
 values(a.id,q.id,pid,cid,eid,q.principal_cents,q.fee_cents,q.tax_cents,gross,funding_in,txn,cost,net);
 update attempts set state='succeeded',intent=pid,method=arg->>'method' where id=a.id;
 update events set disposition='handled' where id=eid;
 return 'handled';
end $$;
revoke all on function public.h2h_settle_quote(jsonb) from public,anon,authenticated;
grant execute on function public.h2h_settle_quote(jsonb) to service_role;
commit;