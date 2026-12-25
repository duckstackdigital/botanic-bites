-- Pricing, stock reservation and payment rules. Run with: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(84);

select set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true);

-- ---------------------------------------------------------------- fixtures
delete from shipping_methods;
insert into shipping_methods (id, name, kind, price_cents, free_over_cents, provinces) values
  ('00000000-0000-0000-0000-0000000000a1', 'Courier', 'delivery', 13000, 100000, '{}'),
  ('00000000-0000-0000-0000-0000000000a2', 'Pickup', 'pickup', 0, null, '{}'),
  ('00000000-0000-0000-0000-0000000000a3', 'Gauteng only', 'delivery', 5000, null, '{Gauteng}');
insert into products (id, handle, title, status, option_names) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-flytrap', 'Test Flytrap', 'active', '{Size}'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-soil', 'Test Soil', 'active', '{}'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-draft', 'Test Draft', 'draft', '{}');
insert into product_variants (id, product_id, title, option_values, price_cents, compare_at_price_cents, stock_on_hand) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Small', '{Small}', 33333, null, 1),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', 'Default', '{}', 5000, 7500, 10),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b3', 'Default', '{}', 1000, null, 10);
insert into collections (id, handle, title) values ('00000000-0000-0000-0000-0000000000d1', 'test-traps', 'Traps');
insert into collection_products values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1');
insert into discounts (id, title, code, kind, value, applies_to, collection_ids, excludes_sale_items, min_subtotal_cents, usage_limit, per_customer_limit, first_order_only, ends_at) values
  ('00000000-0000-0000-0000-0000000000e1', 'Ten', 'TEN', 'percentage', 10, 'all', '{}', false, 0, null, 1, false, null),
  ('00000000-0000-0000-0000-0000000000e2', 'Fifty off', 'FIFTY', 'fixed', 5000, 'all', '{}', false, 0, null, null, false, null),
  ('00000000-0000-0000-0000-0000000000e3', 'Traps only', 'TRAPS', 'percentage', 50, 'collections', '{00000000-0000-0000-0000-0000000000d1}', false, 0, null, null, false, null),
  ('00000000-0000-0000-0000-0000000000e4', 'Full price', 'FULL', 'percentage', 10, 'all', '{}', true, 0, null, null, false, null),
  ('00000000-0000-0000-0000-0000000000e5', 'Ship free', 'SHIPFREE', 'free_shipping', 0, 'all', '{}', false, 20000, null, null, false, null),
  ('00000000-0000-0000-0000-0000000000e6', 'Old', 'OLD', 'fixed', 100, 'all', '{}', false, 0, null, null, false, now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000000e7', 'Once', 'ONCE', 'fixed', 100, 'all', '{}', false, 0, 1, null, false, null),
  ('00000000-0000-0000-0000-0000000000e8', 'Everything', 'FREEBIE', 'percentage', 100, 'all', '{}', false, 0, null, null, false, null);

create function pg_temp.items(small integer, soil integer) returns jsonb language sql as $$
  select jsonb_agg(x) from (values
    (jsonb_build_object('variant_id', '00000000-0000-0000-0000-0000000000c1', 'quantity', small), small),
    (jsonb_build_object('variant_id', '00000000-0000-0000-0000-0000000000c2', 'quantity', soil), soil)) t(x, n) where n > 0;
$$;
create function pg_temp.new_cart(small integer, soil integer, code text default null) returns uuid language plpgsql as $$
declare id uuid;
begin
  insert into carts (discount_code) values (code) returning carts.id into id;
  insert into cart_items (cart_id, variant_id, quantity)
  select id, (i ->> 'variant_id')::uuid, (i ->> 'quantity')::integer from jsonb_array_elements(pg_temp.items(small, soil)) i;
  return id;
end $$;
create function pg_temp.checkout(cart uuid, email text, total integer, method text default 'a2') returns jsonb language sql as $$
  select place_order(cart, jsonb_build_object('email', email, 'first_name', 'Thandi', 'last_name', 'Nkosi', 'phone', '0820000000',
    'shipping_method_id', '00000000-0000-0000-0000-0000000000' || method, 'expected_total_cents', total,
    'address', jsonb_build_object('line1', '1 Main Rd', 'city', 'Cape Town', 'province', 'Western Cape', 'postal_code', '8001')));
$$;

-- ---------------------------------------------------------------- pricing
select is((quote_items(pg_temp.items(1, 2)) ->> 'total_cents')::integer, 43333, 'adds up line totals');
select is((quote_items(pg_temp.items(1, 2), 'ten') ->> 'discount_cents')::integer, 4333, 'percentage codes ignore case and round to the cent');
select is((select sum((l ->> 'discount_cents')::integer)::integer from jsonb_array_elements(quote_items(pg_temp.items(1, 2), 'TEN') -> 'lines') l), 4333, 'line discounts add up to the order discount');
select is((quote_items(pg_temp.items(0, 1), 'FIFTY') ->> 'total_cents')::integer, 0, 'fixed codes never go below zero');
select is((select sum((l ->> 'discount_cents')::integer)::integer from jsonb_array_elements(quote_items(pg_temp.items(1, 3), 'FIFTY') -> 'lines') l), 5000, 'fixed discount splits exactly');
select is((quote_items(pg_temp.items(1, 2), 'TRAPS') ->> 'discount_cents')::integer, 16667, 'collection codes only discount that collection');
select is((quote_items(pg_temp.items(1, 2), 'FULL') ->> 'discount_cents')::integer, 3333, 'sale items can be excluded');
select is(quote_items(pg_temp.items(0, 2), 'TRAPS') -> 'discount_error' ->> 'code', 'no_eligible_items', 'explains when nothing qualifies');
select is(quote_items(pg_temp.items(1, 0), 'OLD') -> 'discount_error' ->> 'code', 'expired', 'rejects expired codes');
select is(quote_items(pg_temp.items(1, 0), 'NOPE') -> 'discount_error' ->> 'code', 'not_found', 'rejects unknown codes');
select is(quote_items(pg_temp.items(0, 1), 'SHIPFREE') -> 'discount_error' ->> 'code', 'min_subtotal', 'enforces the minimum spend');
select is((quote_items(pg_temp.items(1, 0), 'SHIPFREE', '00000000-0000-0000-0000-0000000000a1') ->> 'shipping_cents')::integer, 0, 'free shipping codes zero the courier fee');
select is((quote_items(pg_temp.items(1, 0), null, '00000000-0000-0000-0000-0000000000a1') ->> 'total_cents')::integer, 46333, 'adds the courier fee');
select is(quote_items(pg_temp.items(1, 0), null, '00000000-0000-0000-0000-0000000000a3', null, 'Limpopo') ->> 'shipping', null, 'respects province limits');
select is(quote_items('[{"variant_id":"00000000-0000-0000-0000-0000000000c3","quantity":1}]') -> 'issues' -> 0 ->> 'code', 'sold_out', 'drafts cannot be bought');
select is((quote_items(pg_temp.items(3, 0)) -> 'issues' -> 0 ->> 'available')::integer, 1, 'reports how many are left');

insert into discounts (title, code, kind, value) values ('Auto 5', null, 'percentage', 5), ('Auto 20', null, 'percentage', 20);
select is((quote_items(pg_temp.items(0, 2)) ->> 'discount_cents')::integer, 2000, 'the best automatic discount applies');
select is((quote_items(pg_temp.items(0, 2), 'TEN') ->> 'discount_cents')::integer, 1000, 'a typed code replaces automatic discounts');
select is((quote_items(pg_temp.items(0, 2), 'NOPE') ->> 'discount_cents')::integer, 2000, 'a bad code still leaves the automatic discount');
select is((quote_items(pg_temp.items(0, 2), 'TRAPS') ->> 'discount_cents')::integer, 2000, 'and so does a code for other plants');
select is(quote_items(pg_temp.items(0, 2), 'TRAPS') -> 'discount_error' ->> 'code', 'no_eligible_items', 'which is still explained');
delete from discounts where code is null;

-- ---------------------------------------------------------------- checkout
create temp table t (k text primary key, v jsonb);
insert into t values ('cart1', to_jsonb(pg_temp.new_cart(1, 2))), ('cart2', to_jsonb(pg_temp.new_cart(1, 0)));

select is(pg_temp.checkout((select v #>> '{}' from t where k = 'cart1')::uuid, 'a@example.com', 1) ->> 'error', 'price_changed', 'refuses a total the shopper did not see');
insert into t select 'order1', pg_temp.checkout((select v #>> '{}' from t where k = 'cart1')::uuid, 'A@Example.com ', 43333);
select is((select v ->> 'ok' from t where k = 'order1'), 'true', 'places the order');
select is((select stock_reserved from product_variants where id = '00000000-0000-0000-0000-0000000000c1'), 1, 'holds the stock');
select is((select stock_on_hand from product_variants where id = '00000000-0000-0000-0000-0000000000c1'), 1, 'does not deduct stock before payment');
select is(pg_temp.checkout((select v #>> '{}' from t where k = 'cart2')::uuid, 'b@example.com', 33333) ->> 'error', 'stock', 'the last plant cannot be sold twice');

insert into t select 'order1b', pg_temp.checkout((select v #>> '{}' from t where k = 'cart1')::uuid, 'a@example.com', 43333);
select is((select v ->> 'ok' from t where k = 'order1b'), 'true', 'checking out again replaces the earlier attempt');
select is((select stock_reserved from product_variants where id = '00000000-0000-0000-0000-0000000000c1'), 1, 'and does not hold stock twice');

-- ---------------------------------------------------------------- payment
create function pg_temp.oid(key text) returns uuid language sql as $$ select (v ->> 'order_id')::uuid from t where k = key $$;
select is(confirm_payment(pg_temp.oid('order1b'), 'payfast', 'pf-0', 100), 'amount_mismatch', 'an underpayment is not accepted');
select is((select payment_status from orders where id = pg_temp.oid('order1b')), 'pending', 'and leaves the order unpaid');
select is(confirm_payment(pg_temp.oid('order1b'), 'payfast', 'pf-1', 43333), 'confirmed', 'the right amount is accepted');
select is(confirm_payment(pg_temp.oid('order1b'), 'payfast', 'pf-1', 43333), 'duplicate', 'repeat notifications are ignored');
select is((select stock_on_hand - stock_reserved from product_variants where id = '00000000-0000-0000-0000-0000000000c2'), 8, 'stock is deducted exactly once');
select is((select count(*)::integer from email_outbox where order_id = pg_temp.oid('order1b')), 2, 'queues one customer and one staff email');
select is((select count(*)::integer from cart_items where cart_id = (select v #>> '{}' from t where k = 'cart1')::uuid), 0, 'empties the cart');

-- ---------------------------------------------------------------- expiry and late payment
insert into t select 'order3', pg_temp.checkout(pg_temp.new_cart(0, 3, 'ONCE'), 'c@example.com', 14900);
select is(quote_items(pg_temp.items(0, 1), 'ONCE') -> 'discount_error' ->> 'code', 'used_up', 'usage limits count open orders');
update orders set reserved_until = now() - interval '1 minute' where id = pg_temp.oid('order3');
select is(expire_unpaid_orders(), 1, 'expires unpaid orders');
select is((select stock_reserved from product_variants where id = '00000000-0000-0000-0000-0000000000c2'), 0, 'and frees their stock');
update product_variants set stock_on_hand = 1 where id = '00000000-0000-0000-0000-0000000000c2';
select is(confirm_payment(pg_temp.oid('order3'), 'payfast', 'pf-3', 14900), 'confirmed', 'a late payment still counts');
select matches((select needs_attention from orders where id = pg_temp.oid('order3')), 'Not enough stock', 'and flags the oversell for staff');

-- ---------------------------------------------------------------- free orders and cancellation
update product_variants set stock_on_hand = 5 where id = '00000000-0000-0000-0000-0000000000c2';
insert into t select 'order4', pg_temp.checkout(pg_temp.new_cart(0, 2, 'FREEBIE'), 'd@example.com', 0);
select is((select payment_status from orders where id = pg_temp.oid('order4')), 'paid', 'zero-total orders skip payment');
do $$ begin perform cancel_order(pg_temp.oid('order4'), 'Test'); end $$;
select is((select stock_on_hand from product_variants where id = '00000000-0000-0000-0000-0000000000c2'), 5, 'cancelling puts stock back');

-- ---------------------------------------------------------------- held stock and search
update product_variants set stock_on_hand = 1, stock_reserved = 0 where id = '00000000-0000-0000-0000-0000000000c1';
insert into t select 'holder', to_jsonb(pg_temp.new_cart(1, 0));
insert into t select 'rival', to_jsonb(pg_temp.new_cart(1, 0));
insert into t select 'order6', pg_temp.checkout((select v #>> '{}' from t where k = 'holder')::uuid, 'f@example.com', 33333);
select is(quote_cart((select v #>> '{}' from t where k = 'holder')::uuid) -> 'issues', '[]'::jsonb, 'the last plant stays available to the cart that holds it');
select is(quote_cart((select v #>> '{}' from t where k = 'rival')::uuid) -> 'issues' -> 0 ->> 'code', 'sold_out', 'but not to anyone else');
insert into t select 'order7', pg_temp.checkout((select v #>> '{}' from t where k = 'holder')::uuid, 'f@example.com', 33333);
select is((select v ->> 'ok' from t where k = 'order7'), 'true', 'and checking out again works');
select is((select stock_reserved from product_variants where id = '00000000-0000-0000-0000-0000000000c1'), 1, 'holding it only once');
select is((select handle from closest_products('test flytrp') limit 1), 'test-flytrap', 'search finds near misses');
select is((select count(*)::integer from closest_products('lawnmower')), 0, 'but not unrelated words');

-- ---------------------------------------------------------------- correcting orders
update shipping_methods set tracking_url_template = 'https://track.example/{number}' where id = '00000000-0000-0000-0000-0000000000a1';
insert into t select 'order5', pg_temp.checkout(pg_temp.new_cart(0, 2), 'e@example.com', 23000, 'a1');
select is(confirm_payment(pg_temp.oid('order5'), 'payfast', 'pf-5', 23000), 'confirmed', 'a delivery order is paid');
select is(set_fulfilment(pg_temp.oid('order5'), 'shipped', 'Courier', 'WRONG'), true, 'shipping emails the customer');
select is(set_fulfilment(pg_temp.oid('order5'), 'shipped', 'Courier', 'WRONG'), false, 'a double tap does not email twice');
select is(set_fulfilment(pg_temp.oid('order5'), 'shipped', 'Courier', 'RIGHT', 'https://track.example/WRONG'), true, 'a corrected number sends a new email');
select is((select tracking_url from orders where id = pg_temp.oid('order5')), 'https://track.example/RIGHT', 'and the link follows the number');
do $$ begin perform set_fulfilment(pg_temp.oid('order5'), 'delivered'); end $$;
select is((select count(*)::integer from email_outbox where order_id = pg_temp.oid('order5') and automation_key = 'care_follow_up'), 1, 'delivery queues the care email');
do $$ begin perform set_fulfilment(pg_temp.oid('order5'), 'shipped'); end $$;
select is((select delivered_at from orders where id = pg_temp.oid('order5')), null, 'delivery can be undone');
select is((select count(*)::integer from email_outbox where order_id = pg_temp.oid('order5') and automation_key = 'care_follow_up'), 0, 'which takes back the care email');
select is((select tracking_number from orders where id = pg_temp.oid('order5')), 'RIGHT', 'and keeps the tracking number');
do $$ begin perform set_fulfilment(pg_temp.oid('order5'), 'unfulfilled'); end $$;
select is((select tracking_number || tracking_url from orders where id = pg_temp.oid('order5')), '', 'moving back to To pack clears the tracking');
select throws_like(format('select record_refund(%L, 5000, %L, true)', pg_temp.oid('order5'), 'Damaged'), 'Only a refund of the full amount%', 'a part refund cannot restock');
do $$ begin perform record_refund(pg_temp.oid('order5'), 5000, 'Damaged'); end $$;
select is((select stock_on_hand from product_variants where id = '00000000-0000-0000-0000-0000000000c2'), 3, 'a part refund leaves stock alone');
do $$ begin perform record_refund(pg_temp.oid('order5'), 18000, 'All of it', true); end $$;
select is((select stock_on_hand from product_variants where id = '00000000-0000-0000-0000-0000000000c2'), 5, 'refunding the rest can restock');
update discounts set is_active = false where code = 'ONCE';
select is(quote_items(pg_temp.items(0, 1), 'ONCE') -> 'discount_error' ->> 'code', 'expired', 'a switched-off code is over');

-- ---------------------------------------------------------------- manual payments
insert into t select 'order8', pg_temp.checkout(pg_temp.new_cart(0, 1), 'g@example.com', 5000);
insert into t select 'order9', pg_temp.checkout(pg_temp.new_cart(0, 1), 'h@example.com', 5000);
select is(mark_order_paid(pg_temp.oid('order8'), 'EFT'), 'confirmed', 'staff can mark an order as paid');
select is(mark_order_paid(pg_temp.oid('order9'), ' EFT '), 'confirmed', 'and use the same reference for the next order');
select is(mark_order_paid(pg_temp.oid('order9'), 'EFT'), 'duplicate', 'while a double tap counts once');

-- ---------------------------------------------------------------- back in stock
update email_automations set is_enabled = true;
update products set status = 'draft' where handle = 'test-soil';
update product_variants set stock_on_hand = 0, stock_reserved = 0 where id = '00000000-0000-0000-0000-0000000000c2';
insert into stock_alerts (variant_id, email) values ('00000000-0000-0000-0000-0000000000c2', 'waiting@example.com');
update product_variants set stock_on_hand = 5 where id = '00000000-0000-0000-0000-0000000000c2';
select is((select count(*)::integer from email_outbox where to_email = 'waiting@example.com'), 0, 'restocking a hidden product emails nobody');
update products set status = 'active' where handle = 'test-soil';
select is((select count(*)::integer from email_outbox where to_email = 'waiting@example.com'), 1, 'publishing it tells the people who are waiting');

-- ---------------------------------------------------------------- audiences and messages
insert into customers (email, tags) values ('old-shop@example.com', '{ordered-on-shopify,vip}');
insert into subscribers (email, status) values ('old-shop@example.com', 'subscribed'), ('new-here@example.com', 'subscribed'), ('left@example.com', 'unsubscribed');
create function pg_temp.audience(p jsonb) returns text language sql as $$
  select string_agg(split_part(email::text, '@', 1), ',' order by email) from audience_members(p) where email in ('old-shop@example.com', 'new-here@example.com', 'left@example.com')
$$;
select is(pg_temp.audience('{"type":"all"}'), 'new-here,old-shop', 'campaigns skip people who unsubscribed');
select is(pg_temp.audience('{"type":"never_ordered"}'), 'new-here', 'Shopify buyers count as having ordered');
select is(pg_temp.audience('{"type":"customers"}'), 'old-shop', 'and are reached as customers');
select is(pg_temp.audience('{"type":"tag","tag":"vip"}'), 'old-shop', 'customer tags work as audiences');
insert into campaigns (id, name, status, started_at) values ('00000000-0000-0000-0000-0000000000f1', 'Stuck', 'sending', now());
insert into campaign_recipients (campaign_id, subscriber_id, email, status, locked_at) values
  ('00000000-0000-0000-0000-0000000000f1', (select id from subscribers where email = 'left@example.com'), 'left@example.com', 'sending', now() - interval '11 minutes'),
  ('00000000-0000-0000-0000-0000000000f1', null, 'deleted@example.com', 'sending', now() - interval '11 minutes');
select is((select count(*)::integer from claim_campaign_batch() where campaign_id = '00000000-0000-0000-0000-0000000000f1'), 0, 'a restarted campaign skips people who have left');
select is((select status from campaigns where id = '00000000-0000-0000-0000-0000000000f1'), 'sent', 'and still finishes');
insert into contact_messages (name, email, message) values ('Ann', 'ann@example.com', 'Hello');
select is((select count(*)::integer from email_outbox where automation_key = 'staff_new_message' and payload ->> 'first_name' = 'Ann'), 1, 'a contact message alerts the shop');

-- ---------------------------------------------------------------- saving variants
insert into products (id, handle, title, status, option_names) values
  ('00000000-0000-0000-0000-0000000000b4', 'test-sizes', 'Test Sizes', 'active', '{Size}');
insert into product_variants (id, product_id, title, option_values, price_cents, sku, stock_on_hand) values
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b4', 'Small', '{Small}', 100, 'TEST-S', 1),
  ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000b4', 'Large', '{Large}', 100, 'TEST-L', 2);
update product_variants set sku = 'TEST-SOIL' where id = '00000000-0000-0000-0000-0000000000c2';
create function pg_temp.variant(id text, size text, sku text, stock integer default null) returns jsonb language sql as $$
  select jsonb_build_object('id', '00000000-0000-0000-0000-0000000000' || id, 'title', size, 'option_values', jsonb_build_array(size),
    'sku', sku, 'price_cents', 200, 'weight_grams', 0, 'track_inventory', true, 'allow_backorder', false, 'position', 0, 'stock', stock);
$$;
create function pg_temp.sizes() returns text language sql as $$
  select string_agg(concat_ws(' ', title, sku, stock_on_hand), ', ' order by title) from product_variants
  where product_id = '00000000-0000-0000-0000-0000000000b4';
$$;
select save_variants('00000000-0000-0000-0000-0000000000b4', jsonb_build_array(
  pg_temp.variant('c4', 'Large', 'TEST-L'), pg_temp.variant('c5', 'XL', 'TEST-S', 7)));
select is(pg_temp.sizes(), 'Large TEST-L 1, XL TEST-S 7', 'variants can trade names and SKUs in one save');
select is((select count(*)::integer from inventory_movements where variant_id = '00000000-0000-0000-0000-0000000000c5' and delta = 5), 1, 'and a stock change is in the ledger');
select throws_ok($$select save_variants('00000000-0000-0000-0000-0000000000b4', jsonb_build_array(
  pg_temp.variant('c4', 'Tiny', 'TEST-T'), pg_temp.variant('c5', 'Huge', 'TEST-SOIL')))$$, '23505', null, 'the SKU of another product is refused');
select is(pg_temp.sizes(), 'Large TEST-L 1, XL TEST-S 7', 'and a refused save changes nothing');
select save_variants('00000000-0000-0000-0000-0000000000b4', jsonb_build_array(
  pg_temp.variant('c5', 'XL', 'TEST-S'), pg_temp.variant('c6', 'New', null, 4)));
select is(pg_temp.sizes(), 'New 4, XL TEST-S 7', 'variants can be added and removed');

-- ---------------------------------------------------------------- permissions
update products set status = 'unlisted' where handle = 'test-soil';
set local role anon;
select is((select count(*)::integer from products where handle = 'test-soil'), 1, 'an unlisted product opens with its link');
select is((select count(*)::integer from storefront_products where handle = 'test-soil'), 0, 'but no list shows it');
select throws_ok('select * from orders', '42501', null, 'visitors cannot read orders');
reset role;
select is(quote_items(pg_temp.items(0, 1)) -> 'lines' -> 0 ->> 'purchasable', 'true', 'and it can be bought');
select set_config('request.jwt.claims', '{"role":"authenticated"}', true), set_config('request.jwt.claim.role', 'authenticated', true);
set local role authenticated;
select throws_ok($$select save_variants('00000000-0000-0000-0000-0000000000b4', '[]')$$, '42501', null, 'customers cannot change products');
reset role;

select * from finish();
rollback;
