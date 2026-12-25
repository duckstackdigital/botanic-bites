-- Saves all variants of a product in one step, so a refused save changes nothing. Option values and SKUs are unique,
-- which means variants can only trade them ("Small" becomes "Large" and "Large" becomes "XL") when they are saved together.
-- Runs with the rights of the signed-in staff member. Stock is null where it stays as it is.
set search_path = public, extensions;

create function public.save_variants(p_product_id uuid, p_variants jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v    record;
  v_id uuid;
begin
  perform public.assert_staff();
  -- In the same order as place_order, so that a save and an order can never wait for each other.
  perform 1 from public.product_variants where product_id = p_product_id order by id for update;

  delete from public.product_variants pv where pv.product_id = p_product_id
    and not exists (select 1 from jsonb_to_recordset(p_variants) as x(id uuid) where x.id = pv.id);

  -- Let go of the old values first.
  update public.product_variants pv set sku = null, option_values = array[pv.id::text]
  from jsonb_to_recordset(p_variants) as x(id uuid, option_values text[], sku text)
  where pv.id = x.id and pv.product_id = p_product_id
    and (pv.option_values, pv.sku) is distinct from (x.option_values, x.sku);

  for v in
    select * from jsonb_to_recordset(p_variants) as x(
      id uuid, title text, option_values text[], sku text, price_cents integer, compare_at_price_cents integer,
      weight_grams integer, track_inventory boolean, allow_backorder boolean, position integer, stock integer)
  loop
    update public.product_variants set
      title = v.title, option_values = v.option_values, sku = v.sku, price_cents = v.price_cents,
      compare_at_price_cents = v.compare_at_price_cents, weight_grams = v.weight_grams,
      track_inventory = v.track_inventory, allow_backorder = v.allow_backorder, position = v.position
    where id = v.id and product_id = p_product_id
    returning id into v_id;
    if v_id is null then
      insert into public.product_variants (product_id, title, option_values, sku, price_cents, compare_at_price_cents,
        weight_grams, track_inventory, allow_backorder, position)
      values (p_product_id, v.title, v.option_values, v.sku, v.price_cents, v.compare_at_price_cents,
        v.weight_grams, v.track_inventory, v.allow_backorder, v.position)
      returning id into v_id;
      if v.stock is not null then perform public.adjust_stock(v_id, 'set', v.stock, 'received', 'Product editor'); end if;
    elsif v.stock is not null then
      perform public.adjust_stock(v_id, 'set', v.stock, 'correction', 'Product editor');
    end if;
  end loop;
end $$;
revoke execute on function public.save_variants(uuid, jsonb) from public, anon;
grant execute on function public.save_variants(uuid, jsonb) to authenticated, service_role;
