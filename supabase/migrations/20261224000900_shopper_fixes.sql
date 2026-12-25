-- Plants held by a cart's own unpaid order are still available to that cart. Without this, someone who cancels a
-- payment is told that the last plant, which they are holding, has sold out.
set search_path = public, extensions;

drop function public.quote_items(jsonb, text, uuid, text, text);
create function public.quote_items(
  p_items jsonb, p_discount_code text default null, p_shipping_method_id uuid default null,
  p_email text default null, p_province text default null, p_held_order_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_lines          jsonb := '[]';
  v_issues         jsonb := '[]';
  v_subtotal       integer := 0;
  v_quantity       integer := 0;
  v_discount       discounts;
  v_candidate      discounts;
  v_error          text;
  v_problem        text;
  v_alloc          jsonb;
  v_best_alloc     jsonb := '{}';
  v_best_amount    integer := 0;
  v_amount         integer;
  v_shipping       shipping_methods;
  v_shipping_cents integer := 0;
  v_email          citext := nullif(trim(coalesce(p_email, '')), '');
  v_code           citext := nullif(trim(coalesce(p_discount_code, '')), '');
begin
  select coalesce(jsonb_agg(line order by ord), '[]'),
         coalesce(jsonb_agg(issue order by ord) filter (where issue is not null), '[]'),
         coalesce(sum((line ->> 'subtotal_cents')::integer) filter (where (line ->> 'purchasable')::boolean), 0),
         coalesce(sum((line ->> 'quantity')::integer) filter (where (line ->> 'purchasable')::boolean), 0)
  into v_lines, v_issues, v_subtotal, v_quantity
  from (
    select i.ord,
      jsonb_build_object(
        'variant_id', v.id, 'product_id', p.id, 'handle', p.handle, 'title', p.title,
        'variant_title', case when cardinality(p.option_names) = 0 then '' else v.title end,
        'sku', coalesce(v.sku, ''), 'quantity', i.quantity,
        'unit_price_cents', v.price_cents, 'compare_at_price_cents', v.compare_at_price_cents,
        'subtotal_cents', v.price_cents * i.quantity,
        'available', a.units,
        'purchasable', p.status in ('active', 'unlisted') and p.published_at <= now(),
        'image_path', (select im.path from product_images im where im.product_id = p.id
                       order by (im.variant_id is not distinct from v.id) desc, im.position limit 1)
      ) as line,
      case
        when p.status not in ('active', 'unlisted') or p.published_at > now() or a.units = 0
          then jsonb_build_object('variant_id', v.id, 'title', p.title, 'code', 'sold_out', 'available', 0)
        when a.units < i.quantity
          then jsonb_build_object('variant_id', v.id, 'title', p.title, 'code', 'insufficient_stock', 'available', a.units)
      end as issue
    from (
      select (e.value ->> 'variant_id')::uuid as variant_id,
             greatest(1, least(99, (e.value ->> 'quantity')::integer)) as quantity, e.ordinality as ord
      from jsonb_array_elements(coalesce(p_items, '[]')) with ordinality e
    ) i
    join product_variants v on v.id = i.variant_id
    join products p on p.id = v.product_id
    cross join lateral (
      select available_units(v) + case when v.track_inventory and not v.allow_backorder then coalesce((
        select sum(oi.quantity)::integer from order_items oi join orders o on o.id = oi.order_id
        where o.id = p_held_order_id and o.stock_state = 'reserved' and oi.variant_id = v.id), 0) else 0 end as units
    ) a
  ) priced;

  -- A typed code wins over automatic discounts; otherwise the best automatic one applies.
  if v_code is not null then
    select * into v_discount from discounts where code = v_code;
    if not found then
      v_error := 'not_found';
    else
      v_error := discount_problem(v_discount, v_subtotal, v_quantity, v_email);
    end if;
  end if;

  for v_candidate in
    select * from discounts d
    where (v_code is not null and v_error is null and d.id = v_discount.id)
       or ((v_code is null or v_error is not null) and d.code is null and d.is_active)
    order by d.created_at
  loop
    v_problem := discount_problem(v_candidate, v_subtotal, v_quantity, v_email);
    continue when v_problem is not null;
    v_alloc := allocate_discount(v_candidate, v_lines);
    select coalesce(sum(value::integer), 0) into v_amount from jsonb_each_text(v_alloc);
    if v_code is not null and v_error is null and v_candidate.kind <> 'free_shipping' and v_amount = 0 then
      v_error := 'no_eligible_items';
      v_discount := null;
      exit;
    end if;
    if v_code is not null and v_error is null then
      v_best_alloc := v_alloc; v_best_amount := v_amount;
      exit;
    end if;
    if v_amount > v_best_amount or (v_best_amount = 0 and v_candidate.kind = 'free_shipping') then
      v_discount := v_candidate; v_best_alloc := v_alloc; v_best_amount := v_amount;
    end if;
  end loop;
  -- Nothing automatic was better, and the typed code failed: no discount.
  if v_code is not null and v_error is not null and v_discount.code is not null then
    v_discount := null;
  end if;

  select coalesce(jsonb_agg(
           l.value || jsonb_build_object(
             'discount_cents', coalesce((v_best_alloc ->> (l.value ->> 'variant_id'))::integer, 0),
             'total_cents', (l.value ->> 'subtotal_cents')::integer - coalesce((v_best_alloc ->> (l.value ->> 'variant_id'))::integer, 0))
           order by l.ordinality), '[]')
  into v_lines from jsonb_array_elements(v_lines) with ordinality l;

  if p_shipping_method_id is not null then
    select * into v_shipping from shipping_methods
    where id = p_shipping_method_id and is_active
      and (kind = 'pickup' or cardinality(provinces) = 0 or p_province is null or p_province = any (provinces));
    if found then
      v_shipping_cents := case
        when v_discount.kind = 'free_shipping' then 0
        when v_shipping.free_over_cents is not null and v_subtotal - v_best_amount >= v_shipping.free_over_cents then 0
        else v_shipping.price_cents end;
    end if;
  end if;

  return jsonb_build_object(
    'lines', v_lines,
    'issues', v_issues,
    'item_count', v_quantity,
    'subtotal_cents', v_subtotal,
    'discount', case when v_discount.id is null then null else jsonb_build_object(
      'id', v_discount.id, 'code', v_discount.code, 'title', v_discount.title,
      'kind', v_discount.kind, 'amount_cents', v_best_amount) end,
    'discount_error', case when v_error is null then null else jsonb_build_object(
      'code', v_error,
      'min_subtotal_cents', (select d.min_subtotal_cents from discounts d where d.code = v_code),
      'min_quantity', (select d.min_quantity from discounts d where d.code = v_code)) end,
    'discount_cents', v_best_amount,
    'shipping', case when v_shipping.id is null then null else jsonb_build_object(
      'id', v_shipping.id, 'name', v_shipping.name, 'kind', v_shipping.kind) end,
    'shipping_cents', v_shipping_cents,
    'total_cents', v_subtotal - v_best_amount + v_shipping_cents
  );
end $$;
revoke execute on function public.quote_items(jsonb, text, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.quote_items(jsonb, text, uuid, text, text, uuid) to service_role;

create or replace function public.quote_cart(
  p_cart_id uuid, p_shipping_method_id uuid default null, p_province text default null
) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select quote_items(
    coalesce((select jsonb_agg(jsonb_build_object('variant_id', ci.variant_id, 'quantity', ci.quantity) order by ci.created_at, ci.variant_id)
              from cart_items ci where ci.cart_id = c.id), '[]'),
    c.discount_code::text, p_shipping_method_id, c.email::text, p_province, c.pending_order_id)
  from carts c where c.id = p_cart_id;
$$;

-- Search ignores apostrophes, so "judiths" and "judith's" are the same.
create or replace function public.products_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  if new.status in ('active', 'unlisted') and new.published_at is null then
    new.published_at = now();
  end if;
  new.search_text = translate(lower(concat_ws(' ', new.title, new.product_type, array_to_string(new.tags, ' '),
    regexp_replace(new.description_html, '<[^>]+>', ' ', 'g'))), '''’‘', '');
  return new;
end $$;
update public.products set title = title;

-- The nearest names, for when nothing matches exactly. Latin names are easy to misspell.
create function public.closest_products(p_query text) returns setof public.storefront_products
language sql stable set search_path = public, extensions as $$
  select sp.* from storefront_products sp
  cross join lateral (
    select word_similarity(translate(lower(p_query), '''’‘', ''),
      translate(lower(concat_ws(' ', sp.title, sp.product_type, array_to_string(sp.tags, ' '))), '''’‘', '')) as score
  ) s
  where s.score > 0.4
  order by s.score desc, sp.in_stock desc
  limit 12;
$$;
revoke execute on function public.closest_products(text) from public;
grant execute on function public.closest_products(text) to anon, authenticated, service_role;

-- The refund policy needs photos within 12 hours, so say so while there is still time.
update public.email_automations
set body = 'Open the box as soon as it arrives. If anything is damaged, reply with photos within 12 hours of delivery.'
where key = 'order_shipped' and body = 'Open the box as soon as it arrives and take a few photos while you unpack.';
