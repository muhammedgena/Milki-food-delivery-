-- Staff invitations and role-scoped order operations for MILKI Food Delivery.
create table if not exists public.vendor_staff (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  invited_email text not null,
  role text not null check (role in ('manager','cashier','kitchen','waiter','delivery')),
  invite_code uuid not null unique default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','active','revoked')),
  invited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (vendor_id, invited_email)
);
alter table public.vendor_staff enable row level security;
grant select, insert, update, delete on public.vendor_staff to authenticated;

create policy "Vendor owners manage staff" on public.vendor_staff
for all to authenticated
using (exists (select 1 from public.vendors v where v.id=vendor_staff.vendor_id and v.owner_id=(select auth.uid())))
with check (exists (select 1 from public.vendors v where v.id=vendor_staff.vendor_id and v.owner_id=(select auth.uid())));
create policy "Staff view own membership" on public.vendor_staff
for select to authenticated using (user_id=(select auth.uid()));

create policy "Vendor staff can view their orders" on public.orders
for select to authenticated using (exists (
  select 1 from public.vendor_staff s where s.vendor_id=orders.vendor_id
  and s.user_id=(select auth.uid()) and s.status='active'
));
create policy "Vendor staff can view order items" on public.order_items
for select to authenticated using (exists (
  select 1 from public.orders o join public.vendor_staff s on s.vendor_id=o.vendor_id
  where o.id=order_items.order_id and s.user_id=(select auth.uid()) and s.status='active'
));

create or replace function public.accept_vendor_staff_invite(p_invite_code uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_invite public.vendor_staff%rowtype; v_email text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select lower(email) into v_email from auth.users where id=auth.uid();
  select * into v_invite from public.vendor_staff
  where invite_code=p_invite_code and status='pending' and lower(invited_email)=v_email
  for update;
  if not found then raise exception 'Invitation not found, expired, or email does not match'; end if;
  update public.vendor_staff set user_id=auth.uid(), status='active', accepted_at=now() where id=v_invite.id;
  return jsonb_build_object('vendor_id',v_invite.vendor_id,'role',v_invite.role,'status','active');
end;
$$;
revoke all on function public.accept_vendor_staff_invite(uuid) from public, anon;
grant execute on function public.accept_vendor_staff_invite(uuid) to authenticated;

create or replace function public.update_vendor_order_as_staff(
  p_order_id uuid, p_action text, p_payment_method text default null
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_staff public.vendor_staff%rowtype; v_order public.orders%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select s.* into v_staff from public.vendor_staff s
  join public.orders o on o.vendor_id=s.vendor_id
  where o.id=p_order_id and s.user_id=auth.uid() and s.status='active' limit 1;
  if not found then raise exception 'No active staff permission for this order'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if p_action in ('accepted','preparing','ready') then
    if v_staff.role not in ('manager','kitchen','waiter') then raise exception 'Your role cannot update kitchen status'; end if;
    if p_action='accepted' and v_order.status not in ('new','pending') then raise exception 'Order cannot be accepted from current status'; end if;
    if p_action='preparing' and v_order.status not in ('accepted','new','pending') then raise exception 'Order cannot move to preparing from current status'; end if;
    if p_action='ready' and v_order.status not in ('preparing','accepted') then raise exception 'Order cannot be marked ready from current status'; end if;
    update public.orders set status=p_action, updated_at=now() where id=p_order_id;
  elsif p_action='paid' then
    if v_staff.role not in ('manager','cashier') then raise exception 'Your role cannot confirm payment'; end if;
    if v_order.status <> 'delivered' or v_order.payment_status <> 'unpaid' then raise exception 'Payment can only be recorded after serving an unpaid order'; end if;
    if p_payment_method not in ('cash','telebirr','cbe_birr','bank_transfer') then raise exception 'Unsupported payment method'; end if;
    update public.orders set payment_status='paid', payment_method=p_payment_method, paid_at=now(), updated_at=now() where id=p_order_id;
  else raise exception 'Unsupported staff action';
  end if;
  return jsonb_build_object('success',true,'order_id',p_order_id,'action',p_action);
end;
$$;
revoke all on function public.update_vendor_order_as_staff(uuid,text,text) from public, anon;
grant execute on function public.update_vendor_order_as_staff(uuid,text,text) to authenticated;

-- Extend the staff action RPC with delivery handoff controls.
create or replace function public.update_vendor_order_as_staff(
  p_order_id uuid, p_action text, p_payment_method text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_staff public.vendor_staff%rowtype; v_order public.orders%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select s.* into v_staff from public.vendor_staff s
  join public.orders o on o.vendor_id=s.vendor_id
  where o.id=p_order_id and s.user_id=auth.uid() and s.status='active' limit 1;
  if not found then raise exception 'No active staff permission for this order'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if p_action in ('accepted','preparing','ready') then
    if v_staff.role not in ('manager','kitchen','waiter') then raise exception 'Your role cannot update kitchen status'; end if;
    if p_action='accepted' and v_order.status not in ('new','pending') then raise exception 'Order cannot be accepted from current status'; end if;
    if p_action='preparing' and v_order.status not in ('accepted','new','pending') then raise exception 'Order cannot move to preparing from current status'; end if;
    if p_action='ready' and v_order.status not in ('preparing','accepted') then raise exception 'Order cannot be marked ready from current status'; end if;
    update public.orders set status=p_action, updated_at=now() where id=p_order_id;
  elsif p_action in ('on_the_way','delivered') then
    if v_staff.role not in ('manager','delivery') then raise exception 'Your role cannot update delivery status'; end if;
    if p_action='on_the_way' and v_order.status not in ('ready','out_for_delivery') then raise exception 'Order must be ready before delivery starts'; end if;
    if p_action='delivered' and v_order.status not in ('on_the_way','out_for_delivery') then raise exception 'Order must be on the way before delivery completion'; end if;
    update public.orders set status=p_action, updated_at=now() where id=p_order_id;
  elsif p_action='paid' then
    if v_staff.role not in ('manager','cashier') then raise exception 'Your role cannot confirm payment'; end if;
    if v_order.status <> 'delivered' or v_order.payment_status <> 'unpaid' then raise exception 'Payment can only be recorded after serving an unpaid order'; end if;
    if p_payment_method not in ('cash','telebirr','cbe_birr','bank_transfer') then raise exception 'Unsupported payment method'; end if;
    update public.orders set payment_status='paid', payment_method=p_payment_method, paid_at=now(), updated_at=now() where id=p_order_id;
  else raise exception 'Unsupported staff action';
  end if;
  return jsonb_build_object('success',true,'order_id',p_order_id,'action',p_action);
end;
$$;
revoke all on function public.update_vendor_order_as_staff(uuid,text,text) from public, anon;
grant execute on function public.update_vendor_order_as_staff(uuid,text,text) to authenticated;
