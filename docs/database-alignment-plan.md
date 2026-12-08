# MILKI FOOD HUB database alignment

## Scope and safety
- Work from `fix/align-food-hub-database-contract`, based on `feature/milki-food-hub-rebrand`.
- Keep Vercel production unchanged; use preview deployments only.
- Keep the active `ckkdasyyjozlwoonwjng` database and MILKISHOP untouched.
- Stay on Supabase Free Plan. No project pause, deletion, restore, or upgrade.

## Verified application contract (current feature branch)
`src/App.jsx` currently expects:
- `vendors`: `id, owner_id, business_name, vendor_type, phone, city, address, status, created_at`.
- `menu_items`: `id, name, category, description, price, vendor_id, available, created_at`.
- `orders`: `id, vendor_id, customer_name, customer_phone, city, neighborhood, delivery_address, delivery_notes, status, subtotal, created_at`.
- `order_items`: `order_id, item_name, unit_price, quantity, line_total`.
- RPC `place_guest_order` with vendor/customer/delivery/item arguments and a response containing `order_id, tracking_token, subtotal`.
- RPC `track_guest_order` with `p_token`.

Hotel components additionally expect:
- `hotel_rooms` with `vendor_id, nightly_price, image_url, available`.
- `room_bookings` with `customer_name, customer_phone, guest_count, special_request, status, total_price, booking_reference, payment_status, amount_due_now, amount_paid`.
- RPCs `create_guest_room_booking` and `track_guest_room_booking`.

## Verified active database contract
The active database has these public tables:
- `restaurant_settings`
- `menu_categories`
- `menu_items`
- `restaurant_tables`
- `restaurant_orders`
- `restaurant_order_items`
- `hotel_rooms`
- `hotel_bookings`

Important verified columns:
- `restaurant_settings`: `id, restaurant_name, phone, address, owner_id, owner_email, slug, business_type`.
- `menu_items`: `id, name_en/name_om/name_am, description_en/description_om/description_am, price, is_available, restaurant_id, track_stock, stock_quantity, unit_label`.
- `restaurant_orders`: `id, order_number, customer_name, table_id, order_type, status, payment_method, payment_status, notes, total_amount, restaurant_id`.
- `restaurant_order_items`: `order_id, menu_item_id, item_name, quantity, unit_price, line_total`.
- `hotel_rooms`: `restaurant_id, room_name, room_type, description, nightly_rate, capacity, is_active`. The active table does **not** currently have `image_url`, although the legacy room UI requires it.
- `hotel_bookings`: `restaurant_id, room_id, guest_name, guest_phone, guest_email, check_in, check_out, guests, status, notes`.

The database also has `register_restaurant(..., p_business_type)`, `get_my_restaurants()`, and restaurant-order RPCs. RLS is enabled on all eight public tables.

## Confirmed incompatibilities
1. No `vendors`, `orders`, or `order_items` tables.
2. App menu fields `name/category/description/vendor_id/available` do not match active menu fields `name_en/restaurant_id/is_available`.
3. App delivery-order tables and guest-order RPCs do not match active restaurant order tables and RPCs.
4. Hotel room component expects `vendor_id/nightly_price/image_url/available`, while active DB uses `restaurant_id/nightly_rate/is_active`.
5. Hotel booking component expects `room_bookings`; active DB uses `hotel_bookings` with different field names and booking RPC contract.
6. App's vendor admin approval flow expects a `vendors.status` field and `app_metadata.role = admin`; the active restaurant registration function currently inserts directly into `restaurant_settings` and does not itself implement this vendor approval workflow.
7. Legacy hotel room UI also expects `image_url`, but the active `hotel_rooms` table has no such column.
8. The active `restaurant_settings` table has a SELECT policy with `qual = true`; because it contains `owner_id` and `owner_email`, this policy would be too broad if SELECT were granted to public roles. The current table-grant inspection did **not** show SELECT granted to `anon` or `authenticated`, so an actual public disclosure was not established. Keep it that way or replace it with a narrow public directory view before granting reads.
9. Active RLS permits anonymous booking INSERT into `hotel_bookings`, while owners can read/update their own bookings. Although `anon` currently has table privileges including SELECT/UPDATE/DELETE, no matching anonymous SELECT/UPDATE/DELETE policies were found, so RLS blocks those row operations. Keep this boundary intact and implement guest confirmation/tracking through a narrowly scoped RPC rather than public booking reads.

## Implementation decision required before database writes
Do not create compatibility tables or alter active tables until the final data model is chosen. Preferred direction is to make the app consistently use `restaurant_settings` as the business identity and the active restaurant/hospitality tables as canonical storage. Preserve approval/security semantics explicitly, and implement delivery ordering separately from dine-in restaurant ordering.

## Safe implementation sequence
1. Refactor business registration, owner dashboard, and admin approval to a single business identity based on `restaurant_settings`.
2. Refactor menu CRUD to the multilingual menu columns and stock fields.
3. Decide and implement customer delivery orders with their own delivery-specific columns/tables/RPCs; do not overload dine-in orders.
4. Refactor hotel rooms and bookings to `restaurant_id/nightly_rate/is_active` and `hotel_bookings`.
5. Review RLS policies and RPC grants for owner/admin/customer access.
6. Run build/lint and test all seven business categories in Vercel Preview.
7. Only after explicit user approval, consider production deployment.

## Business categories
- Restaurant
- Hotel
- Penisiyon
- Café
- Cafeteria
- Food & Drinks Shop
- Other

No database schema was changed by this audit.


## Source-level implementation map (verified 2026-12-08)

The following call sites were rechecked before changing application code:

| Area | Current source behavior | Required canonical behavior |
|---|---|---|
| Owner business loading (src/App.jsx, loadMyVendors) | Selects vendors by owner_id | Call get_my_restaurants(); map returned restaurant fields into a UI-only business shape |
| Registration (registerVendor) | Inserts directly into vendors | Call register_restaurant with the selected supported business type; server must create pending status |
| Admin list/update (loadAdminVendors, updateVendorStatus) | Reads and updates vendors.status from browser | Use admin-only RPCs with server-side JWT app_metadata.role authorization; never rely on a client-side role check alone |
| Public menu load (loadMenuItems) | Selects name/category/description/vendor_id/available and joins vendors | Query canonical multilingual menu fields and approved parent business; normalize fields only in the UI |
| Owner menu CRUD (addItem, deleteItem) | Inserts/deletes by vendor_id and legacy field names | Use restaurant_id, translated name/description columns, menu_categories, and is_available; enforce owner RLS |
| Owner delivery orders | Reads and updates orders with vendor_id | Requires a separate delivery-order schema/RPC; do not map delivery orders onto dine-in restaurant_orders |
| Guest order tracking/creation | Calls track_guest_order and place_guest_order | Implement delivery-specific secure RPCs with hashed tracking tokens, server-side pricing/stock validation and approved-business checks |
| Hotel public listing (HotelBooking.jsx) | Joins vendors and reads legacy room fields | Query approved Hotel records and hotel_rooms.restaurant_id/nightly_rate/is_active; booking creation/tracking must use canonical booking RPCs |
| Hotel owner rooms (HotelRoomManagement.jsx) | Uses vendor_id/nightly_price/image_url/available | Use restaurant_id/nightly_rate/is_active; optional image storage/column requires separate approved design |
| Hotel owner bookings (HotelBookingManagement.jsx) | Reads/updates room_bookings and legacy payment fields | Use hotel_bookings fields and a narrowly scoped owner booking RPC; do not display unpersisted payment totals |

### Safe implementation boundary

- Do not patch only the registration form: the owner selector, admin panel, menu, delivery orders, public hotel listing, room management, and booking management all depend on the legacy identity or field contract.
- Do not create a vendors compatibility table/view just to satisfy old queries; that would preserve two competing business identities and risks weakening access controls.
- Before app refactoring, define one normalized UI business object and a single data-access module that translates canonical database rows to UI fields. Keep database field names and authorization rules explicit inside that module.
- Admin listing/status mutation must be backed by server-side authorization, not just user.app_metadata checks in React.
- Delivery orders remain blocked until the additive delivery schema and transactional RPC are reviewed and applied in a separate, explicitly scoped database migration.
- Hotel room image upload must not write image_url until the active table/storage design is settled.
- No application source was changed in this inspection pass. No SQL was executed and no deployment was made.


## Business registration + Admin approval: next migration draft

Read-only verification on the active Supabase project found:

- restaurant_settings currently has no city or approval_status columns.
- It contains 10 rows: 9 with an owner_id and 1 unowned seed row. Existing approval history cannot be inferred because no approval column exists.
- The seven supported business_type values are already constrained in the table.
- register_restaurant currently has both four- and five-argument overloads, and routine privileges show PUBLIC/anon EXECUTE on the older registration overloads. The function body checks auth.uid() and verified email, but anonymous execution should still be explicitly revoked.
- get_my_restaurants() returns business identity fields but not city, approval status, or created_at.
- restaurant_settings has a SELECT policy with qual=true, but current table grants did not show SELECT for anon/authenticated. It does show broad INSERT/UPDATE/DELETE table grants to anon/authenticated; RLS currently has no matching insert/delete policies. Review and narrow those grants separately, without granting public table reads.

A draft migration was added at supabase/migrations/DRAFT_business_registration_admin_approval.sql. It proposes city + approval_status, pending-by-default registration, authenticated-only registration, and admin-only listing/status RPCs with a server-side app_metadata role check. It deliberately does not automatically approve existing owner records because the database has no reliable historic approval state.

The migration is a REVIEW DRAFT only. It has not been applied. Before running it, verify the admin claim provisioning process, dependent objects on get_my_restaurants(), function overload resolution, owner isolation, and all seven business types in a disposable Preview database. Public discovery must use a separate narrow view/RPC filtered to approved businesses; do not grant broad SELECT on restaurant_settings.

Latest draft commit: d38666d63dcc9d75e1f921a0c65920b23c10ab1e.


## Admin claim preflight (verified 2026-12-08)

The live Auth metadata count was checked without returning user identifiers or emails: the project currently has 1 Auth user and 0 users with raw_app_meta_data.role='admin'. Therefore the proposed admin_list_businesses/admin_set_business_status RPCs would deny every current user. The migration draft was hardened with a preflight guard that aborts before schema changes unless at least one server-managed Admin claim exists.

The intended Admin identity must be explicitly confirmed by the project owner, then assigned through a trusted Supabase Auth Admin API/dashboard process (app_metadata, not user_metadata). Do not infer the Admin from the only current user and do not set this claim from the client. After claim assignment, refresh the session/JWT and verify both positive Admin access and negative non-Admin denial before rollout.

The current App.jsx still reads/writes the legacy vendors table in owner loading, registration, Admin listing/status updates, and public menu loading. Thus the draft SQL is not ready for application integration by itself. No app source or live database object was changed in this pass.

Latest migration draft commit: 6d41ddc55750ef42b7648899f49e9dfe8bc4a7a8.
