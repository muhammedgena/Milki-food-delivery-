-- DRAFT ONLY — do not run until reviewed against the live schema and application rollout.
-- Target project: ckkdasyyjozlwoonwjng
-- Purpose: establish canonical business registration + admin approval.
-- This file is intentionally not applied to Supabase.

begin;

-- Fail closed: do not apply an Admin-gated workflow until at least one
-- authenticated account has a server-managed app_metadata.role = 'admin'.
do $preflight$
begin
  if not exists (
    select 1
    from auth.users u
    where coalesce(u.raw_app_meta_data ->> 'role', '') = 'admin'
  ) then
    raise exception
      'Preflight failed: no Admin account has app_metadata.role=admin. Configure the intended Admin through a trusted Supabase Auth Admin API/dashboard process, then rerun this migration.';
  end if;
end;
$preflight$;

alter table public.restaurant_settings
  add column if not exists city text,
  add column if not exists approval_status text not null default 'pending';

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.restaurant_settings'::regclass
      and conname = 'restaurant_settings_approval_status_check'
  ) then
    alter table public.restaurant_settings
      add constraint restaurant_settings_approval_status_check
      check (approval_status in ('pending','approved','rejected'));
  end if;
end;
$migration$;

-- Existing owner records have no historical approval field, so this migration
-- conservatively leaves them pending for an explicit Admin review.
-- The pre-existing unowned seed record is also not auto-approved.

create or replace function public.register_restaurant(
  p_restaurant_name text,
  p_slug text,
  p_phone text default null,
  p_address text default null,
  p_business_type text default 'restaurant',
  p_city text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_id uuid;
  v_email text;
  v_type text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in before registering a business';
  end if;

  select u.email into v_email
  from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null;

  if v_email is null then
    raise exception 'Please verify your email before registering a business';
  end if;

  if p_restaurant_name is null
     or length(trim(p_restaurant_name)) < 2
     or length(trim(p_restaurant_name)) > 120 then
    raise exception 'Enter a business name between 2 and 120 characters';
  end if;

  if p_slug is null
     or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     or length(p_slug) > 60 then
    raise exception 'Use a URL slug with lowercase letters, numbers and hyphens';
  end if;

  v_type := coalesce(nullif(trim(p_business_type), ''), 'restaurant');
  if v_type not in (
    'restaurant','hotel','pension','cafe','cafeteria','food_drink_shop','other'
  ) then
    raise exception 'Choose a valid business type';
  end if;

  insert into public.restaurant_settings (
    restaurant_name, slug, owner_id, owner_email, phone, address,
    city, business_type, approval_status
  )
  values (
    trim(p_restaurant_name), lower(p_slug), auth.uid(), lower(v_email),
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_address, '')), ''),
    nullif(trim(coalesce(p_city, '')), ''),
    v_type, 'pending'
  )
  returning id into v_id;

  return v_id;
end;
$function$;

-- Admin RPCs: role is checked server-side from the signed JWT app_metadata.
create or replace function public.admin_list_businesses()
returns table (
  id uuid,
  restaurant_name text,
  slug text,
  business_type text,
  phone text,
  city text,
  address text,
  approval_status text,
  created_at timestamptz,
  owner_email text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $function$
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select s.id, s.restaurant_name, s.slug, s.business_type, s.phone,
         s.city, s.address, s.approval_status, s.created_at, s.owner_email
  from public.restaurant_settings s
  order by s.created_at desc;
end;
$function$;

create or replace function public.admin_set_business_status(
  p_business_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_status not in ('approved','rejected','pending') then
    raise exception 'Invalid approval status';
  end if;

  update public.restaurant_settings
  set approval_status = p_status,
      updated_at = now()
  where id = p_business_id;

  if not found then
    raise exception 'Business not found';
  end if;
end;
$function$;

-- Restrict registration to signed-in users; old overloads are explicitly
-- revoked below. Exact signatures are listed to avoid granting anon access.
revoke all on function public.register_restaurant(text,text,text,text) from public, anon, authenticated;
revoke all on function public.register_restaurant(text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.register_restaurant(text,text,text,text,text,text) from public, anon;
grant execute on function public.register_restaurant(text,text,text,text,text,text) to authenticated;

revoke all on function public.admin_list_businesses() from public, anon;
revoke all on function public.admin_set_business_status(uuid,text) from public, anon;
grant execute on function public.admin_list_businesses() to authenticated;
grant execute on function public.admin_set_business_status(uuid,text) to authenticated;

-- Owner lookup RPC: drop/recreate required because its TABLE return shape changes.
drop function if exists public.get_my_restaurants();
create function public.get_my_restaurants()
returns table (
  id uuid,
  restaurant_name text,
  slug text,
  phone text,
  address text,
  currency text,
  default_language text,
  business_type text,
  city text,
  approval_status text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select s.id, s.restaurant_name, s.slug, s.phone, s.address,
         s.currency, s.default_language, s.business_type,
         s.city, s.approval_status, s.created_at
  from public.restaurant_settings s
  where auth.uid() is not null
    and (
      s.owner_id = auth.uid()
      or lower(s.owner_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  order by s.created_at asc;
$function$;

revoke all on function public.get_my_restaurants() from public, anon;
grant execute on function public.get_my_restaurants() to authenticated;

commit;

-- Rollout checks required before application integration:
-- 1) Confirm there are no dependent objects blocking DROP/CREATE of get_my_restaurants().
-- 2) Confirm every real admin has app_metadata.role='admin' set server-side.
-- 3) Test non-admin denial for both admin RPCs.
-- 4) Test anonymous denial for every register_restaurant overload.
-- 5) Test registration for all seven supported business_type values.
-- 6) Test owner isolation and pending status before public listings are filtered.
-- 7) Add an explicit public directory view/RPC before public clients read business names.
