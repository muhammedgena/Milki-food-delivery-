# MILKI FOOD HUB additive schema proposal (NOT APPLIED)

This is a review draft only. It has not been executed against Supabase. Do not apply until the app contract, access policies, and RPC implementations have been reviewed together.

## Design choice
Keep `restaurant_settings` as the canonical business record. Do not create a parallel `vendors` identity table. Additive columns/tables only; no drops, renames, truncations, or data rewrites.

## Business approval
Add `approval_status` to `restaurant_settings` with values `pending`, `approved`, `rejected`, and `suspended`. New registrations must default to `pending`. Public discovery and customer ordering must only expose approved businesses. Owners may read their own business row, but must not be able to set their own approval status. Admin updates must verify the trusted JWT `app_metadata.role = 'admin'` claim (never user-editable `user_metadata`).

Admin UI should list restaurant_settings and update only approval_status. Owner UI should show the current approval state. Existing rows require an explicit backfill decision; do not automatically approve all existing businesses without reviewing them.

## Menu mapping
The app should map:
- business ID -> `menu_items.restaurant_id`
- item name -> `name_en`, `name_om`, `name_am`
- category -> `menu_categories.id` / translated category labels
- description -> `description_en`, `description_om`, `description_am`
- availability -> `is_available`
- stock -> `track_stock`, `stock_quantity`, `unit_label`

Public menu queries should join the parent business and filter to approved businesses. Owner insert/update/delete must be restricted to their own restaurant_id.

## Hotel room compatibility
Keep `hotel_rooms.restaurant_id`, `nightly_rate`, and `is_active` canonical. Add an optional `image_url` column only if the current product requires room photos. Public room discovery must only show rooms belonging to approved Hotel businesses. Do not add legacy `vendor_id`, `nightly_price`, or `available` columns.

## Hotel booking compatibility
Keep `hotel_bookings` canonical:
- `guest_name` maps from legacy customer_name
- `guest_phone` maps from legacy customer_phone
- `guests` maps from legacy guest_count
- `notes` maps from legacy special_request
- `status` values should be consistently `pending`, `confirmed`, `rejected`, `cancelled`

Guest booking creation and private tracking must use narrowly scoped RPCs. Never grant public SELECT on all hotel_bookings rows. Owner reads/updates must be scoped through hotel_rooms.restaurant_id and the authenticated owner_id. Confirm/reject should be a conditional update from pending only.

The active table currently does not contain the old payment columns or booking_reference/token fields. Decide whether to add these or simplify the UI before implementing payment/guest tracking. Do not display payment amounts that are not backed by persisted, verified values.

## Delivery ordering
Do not overload `restaurant_orders`, which currently represents restaurant/table orders with `order_type`, `table_id`, `payment_method`, `payment_status`, and `total_amount`.

If delivery is a required product feature, introduce separate delivery tables:
- `delivery_orders`: business/restaurant_id, customer name and phone, city, area, delivery address and notes, status, subtotal/total, private tracking token hash, timestamps.
- `delivery_order_items`: delivery_order_id, menu_item_id (nullable snapshot reference), item_name snapshot, unit_price snapshot, quantity, line_total.
- A transactional RPC must validate the approved business, validate menu availability and stock, compute prices server-side, decrement tracked stock safely, create the order and line items, and return a one-time tracking token. Store only a cryptographic hash of the token.
- Customer tracking RPC must return a limited status summary after validating the token; never expose all orders publicly.
- Owner order reads/status updates must be restricted to their restaurant_id and allowed status transitions.

## Existing SECURITY DEFINER audit findings (confirmed 2026-12-08)
Supabase security advisors reported:
- `register_restaurant(..., p_business_type)` is executable by anon and authenticated. Its body checks `auth.uid()`, verified email, input length, slug format, and allowed business types, so anonymous execution currently raises an exception; still restrict EXECUTE to authenticated for least privilege.
- `get_my_restaurants()` is executable by authenticated and checks `auth.uid()`, then returns only rows owned by that user (owner_id or matching JWT email). Keep its narrow return list; consider restricting EXECUTE to authenticated only.
- `place_restaurant_order(p_restaurant_id,...)` is executable by anon and authenticated and SECURITY DEFINER. Its implementation validates item ownership, availability, stock, table ownership and quantities, computes prices server-side, and creates orders. However, it currently checks only that the restaurant exists; it does not verify a business approval state. Once approval_status is added, this RPC must reject unapproved/suspended businesses before accepting orders.
- Supabase also reports leaked-password protection disabled. Enable it in Auth password security settings before public launch.

The advisor warnings are real configuration findings, but do not blindly revoke the guest-order RPC: anonymous guest ordering may be intentional. First ensure it enforces approved-business status, input limits, rate limiting/abuse controls, and safe response fields. No permissions were changed during this audit.

## RLS and grants checklist
- Enable RLS on every new public table.
- Grant only the minimum table privileges required by the Data API.
- Owner policies must use `auth.uid() = restaurant_settings.owner_id` through a trusted relationship.
- Admin authorization must use `auth.jwt()->'app_metadata'->>'role'`, not user_metadata.
- Public SELECT should be limited to approved business directory fields and approved menu/room data; do not expose owner_email or owner_id.
- No public SELECT/UPDATE/DELETE policy on guest booking or delivery order records.
- Any SECURITY DEFINER RPC must have a fixed safe search_path, explicit authorization checks, narrow return fields, and EXECUTE grants restricted to intended roles.
- Review Storage bucket policies separately for menu/room photos.

## Required tests before release
1. New business registers as pending.
2. Owner cannot approve their own business or another business.
3. Admin can approve/reject/suspend; non-admin cannot.
4. Unapproved business is absent from public discovery, menus, room listings, and order creation.
5. Each of the seven business types registers and sees only relevant dashboard modules.
6. Menu CRUD and language fields work for all three languages.
7. Hotel room create/edit/photo/listing works.
8. Guest booking creation, private token tracking, and owner confirmation/rejection work without exposing other guests.
9. Delivery order creation, stock decrement, status changes, and token tracking work.
10. Existing restaurant/table ordering continues working unchanged.
11. Run Supabase security advisors and verify grants/policies.
12. Deploy to Vercel Preview and test with separate owner, admin, and guest accounts.

## Not done
- No SQL was executed.
- No active database tables, policies, functions, or data were changed.
- No Vercel production deployment was made.


## Additional RPC contract verification (read-only, 2026-12-08)

The live definitions were inspected directly from pg_proc:

- register_restaurant has both a legacy four-argument overload and a five-argument overload with p_business_type. The five-argument version validates authenticated user, verified email, business name, slug, and the seven allowed business types, then inserts into restaurant_settings. It currently does not set or return an approval status, and it has no city argument. The current registration UI requires city, so city must either become a canonical persisted field or be removed/represented by a reviewed address convention; do not silently discard it.
- get_my_restaurants() returns id, restaurant_name, slug, phone, address, currency, default_language, and business_type. It does not currently return approval_status, city, or created_at. The owner dashboard must not assume these values exist until the RPC contract is intentionally extended.
- There is no verified admin list/update RPC in the current inspected function set. A React check of app_metadata.role is not sufficient authorization for a direct table update; implement server-side admin RPCs and grant EXECUTE only to authenticated users, with an internal JWT app_metadata role check.
- The public five-argument place_restaurant_order wrapper delegates to private.place_restaurant_order. Its current contract is restaurant/table ordering, not delivery ordering. Do not use it for cart delivery checkout.

These findings reinforce that the next safe code change is not a direct one-file registration patch. The approval state, owner RPC return contract, city/address semantics, admin RPCs, and delivery order model must be designed together before app integration.

No SQL was executed and no database objects were changed during this verification.
