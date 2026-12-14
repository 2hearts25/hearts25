create schema h2h_webhooks;
revoke all on schema h2h_webhooks from public, anon, authenticated, service_role;
create table h2h_webhooks.inbox (
 event_id text primary key check(event_id ~ '^evt_[a-zA-Z0-9]{1,200}$'),
 kind text not null check(kind in ('checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','payment_intent.processing','payment_intent.succeeded','payment_intent.payment_failed','payment_intent.canceled','setup_intent.succeeded','setup_intent.setup_failed','charge.refunded','charge.dispute.created')),
 object_id text not null check(object_id ~ '^[a-zA-Z0-9_]{1,255}$'),
 created_epoch bigint not null check(created_epoch>0),
 received_at timestamptz not null default clock_timestamp()
);
alter table h2h_webhooks.inbox enable row level security;
revoke all on h2h_webhooks.inbox from public,anon,authenticated,service_role;
create function public.h2h_live_receive(eid text,kind_in text,oid_in text,created_in bigint)
returns text language plpgsql security definer set search_path=pg_catalog as $$
begin
 insert into h2h_webhooks.inbox(event_id,kind,object_id,created_epoch)
 values(eid,kind_in,oid_in,created_in) on conflict(event_id) do nothing;
 if found then return 'recorded'; end if;
 if exists(select from h2h_webhooks.inbox where event_id=eid and kind=kind_in and object_id=oid_in and created_epoch=created_in)
 then return 'duplicate'; end if;
 raise exception 'inconsistent event';
end $$;
revoke all on function public.h2h_live_receive(text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.h2h_live_receive(text,text,text,bigint) to service_role;
