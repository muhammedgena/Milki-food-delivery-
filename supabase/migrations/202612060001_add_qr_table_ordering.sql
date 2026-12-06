-- MILKI Smart Restaurant: QR table ordering
-- Additive migration: preserves all existing delivery records and tables.

create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  table_name text not null,
  table_code text not null unique default encode(gen_random_bytes(18), 'hex'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint restaurant_tables_name_length check (char_length(trim(table_name)) between 1 and 60)
);

alter table public.orders
  add column if not exists order_type text not null default 'delivery',
  add column if not exists table_id uuid references public.restaurant_tables(id) on delete set null,
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_method text,
  add column if not exists paid_at timestamptz;

alter table public.orders drop constraint if exists orders_order_type_check;
alter table public.orders add constraint orders_order_type_check
  check (order_type in ('delivery','dine_in'));
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid','paid','partially_paid','failed'));

alter table public.restaurant_tables enable row level security;
drop policy if exists "Owners manage their restaurant tables" on public.restaurant_tables;
create policy "Owners manage their restaurant tables"
on public.restaurant_tables for all to authenticated
using (exists (
  select 1 from public.vendors v
  where v.id = restaurant_tables.vendor_id and v.owner_id = (select auth.uid())
))
with check (exists (
  select 1 from public.vendors v
  where v.id = restaurant_tables.vendor_id and v.owner_id = (select auth.uid())
));
grant select, insert, update, delete on public.restaurant_tables to authenticated;

create or replace function public.get_table_menu(p_table_code text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if p_table_code is null or length(p_table_code) < 20 or length(p_table_code) > 80 then
    raise exception 'Invalid table QR code';
  end if;
  select jsonb_build_object(
    'vendor_id', v.id, 'vendor_name', v.business_name,
    'table_id', rt.id, 'table_name', rt.table_name,
    'menu', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'category', m.category,
        'description', m.description, 'price', m.price, 'image_url', m.image_url
      ) order by m.category, m.name)
      from public.menu_items m where m.vendor_id = v.id and m.available = true
    ), '[]'::jsonb)
  ) into v_result
  from public.restaurant_tables rt
  join public.vendors v on v.id = rt.vendor_id
  where rt.table_code = p_table_code and rt.is_active = true and v.status = 'approved';
  if v_result is null then raise exception 'Table QR code is inactive or unavailable'; end if;
  return v_result;
end;
$$;

create or replace function public.place_table_order(
  p_table_code text, p_customer_name text, p_items jsonb, p_notes text default ''
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_table public.restaurant_tables%rowtype;
  v_vendor public.vendors%rowtype;
  v_order_id uuid;
  v_item jsonb;
  v_menu public.menu_items%rowtype;
  v_qty integer;
  v_subtotal numeric(12,2) := 0;
begin
  if p_table_code is null or length(p_table_code) < 20 or length(p_table_code) > 80 then
    raise exception 'Invalid table QR code';
  end if;
  select * into v_table from public.restaurant_tables
    where table_code = p_table_code and is_active = true;
  if not found then raise exception 'Table QR code is inactive or unavailable'; end if;
  select * into v_vendor from public.vendors
    where id = v_table.vendor_id and status = 'approved';
  if not found then raise exception 'Restaurant is not available'; end if;
  if p_customer_name is not null and char_length(trim(p_customer_name)) > 100 then
    raise exception 'Customer name is too long';
  end if;
  if char_length(coalesce(p_notes,'')) > 500 then raise exception 'Order notes are too long'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then
    raise exception 'Order must contain between 1 and 30 items';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) x
    where coalesce(x.value->>'menu_item_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(x.value->>'quantity','') !~ '^[1-9][0-9]{0,2}$'
  ) then raise exception 'Invalid menu item or quantity'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) x
    group by x.value->>'menu_item_id' having count(*) > 1
  ) then raise exception 'Duplicate menu items are not allowed'; end if;

  insert into public.orders (
    customer_id, vendor_id, customer_name, customer_phone, city,
    neighborhood, delivery_address, delivery_notes, status, subtotal,
    order_type, table_id, payment_status
  ) values (
    auth.uid(), v_vendor.id, coalesce(nullif(trim(p_customer_name),''), 'Guest'),
    'TABLE ORDER', v_vendor.city, v_table.table_name, 'Dine-in table: ' || v_table.table_name,
    coalesce(trim(p_notes),''), 'new', 0, 'dine_in', v_table.id, 'unpaid'
  ) returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty > 99 then raise exception 'Item quantity is too large'; end if;
    select * into v_menu from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid
        and vendor_id = v_vendor.id and available = true;
    if not found then raise exception 'An item is unavailable'; end if;
    insert into public.order_items (
      order_id, menu_item_id, item_name, unit_price, quantity, line_total
    ) values (
      v_order_id, v_menu.id, v_menu.name, v_menu.price, v_qty, v_menu.price * v_qty
    );
    v_subtotal := v_subtotal + (v_menu.price * v_qty);
  end loop;
  update public.orders set subtotal = v_subtotal where id = v_order_id;
  return jsonb_build_object(
    'order_id', v_order_id, 'table_name', v_table.table_name,
    'vendor_name', v_vendor.business_name, 'subtotal', v_subtotal,
    'payment_status', 'unpaid'
  );
end;
$$;

revoke all on function public.get_table_menu(text) from public;
revoke all on function public.place_table_order(text,text,jsonb,text) from public;
grant execute on function public.get_table_menu(text) to anon, authenticated;
grant execute on function public.place_table_order(text,text,jsonb,text) to anon, authenticated;


-- Keep the restaurant dashboard current when new orders arrive or change status.
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
