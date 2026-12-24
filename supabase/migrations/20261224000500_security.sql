-- Row level security. The Worker is the only client: shoppers and staff reach
-- the database with their own session, and only server jobs use the secret key.
set search_path = public, extensions;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------- public catalogue
grant select on public.products, public.product_variants, public.product_images, public.collections,
  public.collection_products, public.pages, public.shipping_methods, public.storefront_products to anon, authenticated;
grant execute on function public.available_units(public.product_variants), public.is_staff(), public.is_owner(), public.assert_staff()
  to anon, authenticated;

create policy "Anyone reads live products" on public.products for select
  using (status in ('active', 'unlisted') and published_at <= now());
create policy "Anyone reads variants of live products" on public.product_variants for select
  using (exists (select 1 from public.products p where p.id = product_id and p.status in ('active', 'unlisted') and p.published_at <= now()));
create policy "Anyone reads images of live products" on public.product_images for select
  using (exists (select 1 from public.products p where p.id = product_id and p.status in ('active', 'unlisted') and p.published_at <= now()));
create policy "Anyone reads published collections" on public.collections for select using (is_published);
create policy "Anyone reads collection contents" on public.collection_products for select using (true);
create policy "Anyone reads published pages" on public.pages for select using (is_published and published_at <= now());
create policy "Anyone reads active shipping methods" on public.shipping_methods for select using (is_active);

-- ---------------------------------------------------------------- customers see their own data
grant select on public.customers, public.orders, public.order_items to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;

create policy "Customers read themselves" on public.customers for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Customers manage their addresses" on public.addresses for all to authenticated
  using (customer_id in (select id from public.customers where user_id = (select auth.uid())))
  with check (customer_id in (select id from public.customers where user_id = (select auth.uid())));
create policy "Customers read their orders" on public.orders for select to authenticated
  using (customer_id in (select id from public.customers where user_id = (select auth.uid())));
create policy "Customers read their order items" on public.order_items for select to authenticated
  using (order_id in (select o.id from public.orders o join public.customers c on c.id = o.customer_id where c.user_id = (select auth.uid())));

-- ---------------------------------------------------------------- staff
-- Tables staff edit directly.
do $$
declare t text;
begin
  foreach t in array array['products', 'product_images', 'collections', 'collection_products', 'pages',
    'shipping_methods', 'discounts', 'customers', 'subscribers', 'campaigns', 'email_automations', 'contact_messages', 'stock_alerts'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Staff manage %s" on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t, t);
  end loop;
  -- Tables staff read, but change only through functions that keep a history.
  foreach t in array array['orders', 'order_items', 'order_events', 'payments', 'refunds', 'inventory_movements', 'discount_redemptions',
    'email_outbox', 'campaign_recipients', 'carts', 'cart_items', 'addresses'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Staff read %s" on public.%I for select to authenticated using ((select public.is_staff()))', t, t);
  end loop;
end $$;

-- Stock counts are left out of the column list so adjust_stock() is the only way to change them.
grant select, delete on public.product_variants to authenticated;
grant insert (id, product_id, title, option_values, sku, price_cents, compare_at_price_cents, track_inventory, allow_backorder, weight_grams, position)
  on public.product_variants to authenticated;
grant update (title, option_values, sku, price_cents, compare_at_price_cents, track_inventory, allow_backorder, weight_grams, position)
  on public.product_variants to authenticated;
create policy "Staff manage variants" on public.product_variants for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

grant update (needs_attention) on public.orders to authenticated;
create policy "Staff clear order alerts" on public.orders for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
grant insert (order_id, kind, message, actor_id) on public.order_events to authenticated;
create policy "Staff add order notes" on public.order_events for insert to authenticated
  with check ((select public.is_staff()) and kind = 'note' and actor_id = (select auth.uid()));

grant select, update on public.store_settings to authenticated;
create policy "Staff read settings" on public.store_settings for select to authenticated using ((select public.is_staff()));
create policy "Owners change settings" on public.store_settings for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

grant select, insert, update, delete on public.staff to authenticated;
create policy "Staff see the team" on public.staff for select to authenticated using ((select public.is_staff()));
create policy "Owners add staff" on public.staff for insert to authenticated with check ((select public.is_owner()));
create policy "Owners change staff" on public.staff for update to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));
create policy "Owners remove staff" on public.staff for delete to authenticated
  using ((select public.is_owner()) and user_id <> (select auth.uid()));

grant select on public.campaign_stats to authenticated;
grant execute on function
  public.adjust_stock(uuid, text, integer, text, text),
  public.mark_order_paid(uuid, text),
  public.set_fulfilment(uuid, text, text, text, text),
  public.cancel_order(uuid, text, boolean, boolean),
  public.record_refund(uuid, integer, text, boolean),
  public.audience_count(jsonb),
  public.start_campaign(uuid),
  public.dashboard_stats(integer)
  to authenticated;

-- ---------------------------------------------------------------- media bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
on conflict (id) do nothing;
create policy "Staff upload media" on storage.objects for insert to authenticated with check (bucket_id = 'media' and (select public.is_staff()));
create policy "Staff read media" on storage.objects for select to authenticated using (bucket_id = 'media' and (select public.is_staff()));
create policy "Staff replace media" on storage.objects for update to authenticated using (bucket_id = 'media' and (select public.is_staff()));
create policy "Staff delete media" on storage.objects for delete to authenticated using (bucket_id = 'media' and (select public.is_staff()));
