begin;
create function public.h2h_public_checkout_binding(flow text,ref uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,h2h_billing as $$
declare r jsonb;
begin
 if flow='manual' then
  select jsonb_build_object('session_id',session_id,'method',method,'total_cents',total_cents,'status',status) into r from manual_payments where id=ref;
 elsif flow='registration' then
  select jsonb_build_object('session_id',session_id,'customer_id',customer_id,'method',method,'status',status) into r from enrollment_payment_registrations where id=ref;
 else raise exception 'unsupported_flow';end if;
 return coalesce(r,'null'::jsonb);
end $$;
revoke all on function public.h2h_public_checkout_binding(text,uuid) from public,anon,authenticated;
grant execute on function public.h2h_public_checkout_binding(text,uuid) to service_role;
commit;