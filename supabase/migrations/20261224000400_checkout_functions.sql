-- The pricing and checkout engine. Every price, discount and stock decision is
-- made here, so the cart page, checkout and the final order can never disagree.
set search_path = public, extensions;

-- Why a discount cannot be used right now, or null when it can.
create function public.discount_problem(
  d public.discounts, p_subtotal integer, p_quantity integer, p_email citext
) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not d.is_active or d.starts_at > now() then return 'not_active'; end if;
  if d.ends_at is not null and d.ends_at <= now() then return 'expired'; end if;
  if p_subtotal < d.min_subtotal_cents then return 'min_subtotal'; end if;
  if p_quantity < d.min_quantity then return 'min_quantity'; end if;
  if d.usage_limit is not null
     and (select count(*) from discount_redemptions r where r.discount_id = d.id) >= d.usage_limit then
    return 'used_up';
  end if;
  if p_email is not null then
    if d.per_customer_limit is not null
       and (select count(*) from discount_redemptions r where r.discount_id = d.id and r.email = p_email) >= d.per_customer_limit then
      return 'already_used';
    end if;
    if d.first_order_only
       and exists (select 1 from orders o where o.email = p_email and o.paid_at is not null) then
      return 'first_order_only';
    end if;
  end if;
  return null;
end $$;

-- Price a basket. p_items: [{"variant_id": uuid, "quantity": int}, ...]
create function public.quote_items(
  p_items jsonb, p_discount_code text default null, p_shipping_method_id uuid default null,
  p_email text default null, p_province text default null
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
        'available', available_units(v),
        'purchasable', p.status in ('active', 'unlisted') and p.published_at <= now(),
        'image_path', (select im.path from product_images im where im.product_id = p.id
                       order by (im.variant_id is not distinct from v.id) desc, im.position limit 1)
      ) as line,
      case
        when p.status not in ('active', 'unlisted') or p.published_at > now() or available_units(v) = 0
          then jsonb_build_object('variant_id', v.id, 'title', p.title, 'code', 'sold_out', 'available', 0)
        when available_units(v) < i.quantity
          then jsonb_build_object('variant_id', v.id, 'title', p.title, 'code', 'insufficient_stock', 'available', available_units(v))
      end as issue
    from (
      select (e.value ->> 'variant_id')::uuid as variant_id,
             greatest(1, least(99, (e.value ->> 'quantity')::integer)) as quantity, e.ordinality as ord
      from jsonb_array_elements(coalesce(p_items, '[]')) with ordinality e
    ) i
    join product_variants v on v.id = i.variant_id
    join products p on p.id = v.product_id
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

-- Split a discount over the lines it applies to: {"variant_id": cents}.
create function public.allocate_discount(d public.discounts, p_lines jsonb) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  with eligible as (
    select l.value ->> 'variant_id' as variant_id, (l.value ->> 'subtotal_cents')::bigint as subtotal, l.ordinality as ord
    from jsonb_array_elements(p_lines) with ordinality l
    where d.kind <> 'free_shipping'
      and (l.value ->> 'purchasable')::boolean
      and (d.applies_to = 'all'
        or (d.applies_to = 'products' and (l.value ->> 'product_id')::uuid = any (d.product_ids))
        or (d.applies_to = 'collections' and exists (
              select 1 from collection_products cp
              where cp.product_id = (l.value ->> 'product_id')::uuid and cp.collection_id = any (d.collection_ids))))
      and not (d.excludes_sale_items
        and coalesce((l.value ->> 'compare_at_price_cents')::integer, 0) > (l.value ->> 'unit_price_cents')::integer)
  ), totals as (
    select sum(subtotal) as total,
           case d.kind when 'percentage' then round(sum(subtotal) * d.value / 100.0)::bigint
                       else least(d.value, sum(subtotal)) end as amount
    from eligible
  ), running as (
    -- Cumulative rounding, so the parts always add up to the exact amount.
    select e.variant_id, t.amount, t.total,
           sum(e.subtotal) over (order by e.ord) as upto,
           sum(e.subtotal) over (order by e.ord) - e.subtotal as before
    from eligible e cross join totals t where t.total > 0
  )
  select coalesce(jsonb_object_agg(variant_id,
    (round(amount * upto::numeric / total) - round(amount * before::numeric / total))::integer), '{}')
  from running;
$$;

create function public.quote_cart(
  p_cart_id uuid, p_shipping_method_id uuid default null, p_province text default null
) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select quote_items(
    coalesce((select jsonb_agg(jsonb_build_object('variant_id', ci.variant_id, 'quantity', ci.quantity) order by ci.created_at, ci.variant_id)
              from cart_items ci where ci.cart_id = c.id), '[]'),
    c.discount_code::text, p_shipping_method_id, c.email::text, p_province)
  from carts c where c.id = p_cart_id;
$$;

-- Give reserved or sold units back. Safe to call twice.
create function public.release_order_stock(p_order_id uuid, p_restock boolean, p_actor uuid default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  o orders;
  r record;
  v_after integer;
begin
  select * into o from orders where id = p_order_id for update;
  if o.stock_state = 'released' then return; end if;
  for r in select variant_id, sum(quantity)::integer as quantity from order_items
           where order_id = p_order_id and variant_id is not null group by variant_id order by variant_id
  loop
    if o.stock_state = 'reserved' then
      update product_variants set stock_reserved = greatest(stock_reserved - r.quantity, 0)
      where id = r.variant_id and track_inventory;
    elsif p_restock then
      update product_variants set stock_on_hand = stock_on_hand + r.quantity
      where id = r.variant_id and track_inventory returning stock_on_hand into v_after;
      if found then
        insert into inventory_movements (variant_id, delta, stock_after, reason, order_id, actor_id)
        values (r.variant_id, r.quantity, v_after, 'restock', p_order_id, p_actor);
      end if;
    end if;
  end loop;
  if o.stock_state = 'reserved' or p_restock then
    update orders set stock_state = 'released', reserved_until = null where id = p_order_id;
  end if;
end $$;

-- Payload every order email needs; rendered later by the Worker.
create function public.order_email_payload(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('order_id', o.id, 'order_number', o.number, 'first_name', o.first_name)
  from orders o where o.id = p_order_id;
$$;

-- Record money received. Idempotent per provider payment id, so repeated
-- notifications are harmless.
create function public.confirm_payment(
  p_order_id uuid, p_provider text, p_provider_payment_id text,
  p_amount_cents integer, p_fee_cents integer default 0, p_raw jsonb default '{}'
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  o orders;
  r record;
  v_variant product_variants;
  v_short text[] := '{}';
  v_problem text;
begin
  select * into o from orders where id = p_order_id for update;
  if not found then return 'order_not_found'; end if;

  insert into payments (order_id, provider, provider_payment_id, status, amount_cents, fee_cents, raw)
  values (p_order_id, p_provider, p_provider_payment_id,
          case when p_amount_cents = o.total_cents then 'complete' else 'mismatch' end,
          p_amount_cents, p_fee_cents, p_raw)
  on conflict (provider, provider_payment_id) do nothing;
  if not found then return 'duplicate'; end if;

  if p_amount_cents <> o.total_cents then
    update orders set needs_attention = format('Received R%s but the order total is R%s',
      to_char(p_amount_cents / 100.0, 'FM999990.00'), to_char(o.total_cents / 100.0, 'FM999990.00')) where id = o.id;
    insert into order_events (order_id, kind, message) values (o.id, 'payment_problem', 'Payment amount does not match the order total');
    return 'amount_mismatch';
  end if;

  if o.payment_status <> 'pending' then
    update orders set needs_attention = 'Paid twice: refund one of the payments' where id = o.id;
    insert into order_events (order_id, kind, message) values (o.id, 'payment_problem', 'A second payment was received for this order');
    return 'already_paid';
  end if;

  for r in select variant_id, sum(quantity)::integer as quantity from order_items
           where order_id = o.id and variant_id is not null group by variant_id order by variant_id
  loop
    update product_variants
      set stock_on_hand  = stock_on_hand - r.quantity,
          stock_reserved = case when o.stock_state = 'reserved' then greatest(stock_reserved - r.quantity, 0) else stock_reserved end
      where id = r.variant_id and track_inventory
      returning * into v_variant;
    if found then
      insert into inventory_movements (variant_id, delta, stock_after, reason, order_id)
      values (r.variant_id, -r.quantity, v_variant.stock_on_hand, 'sale', o.id);
      if v_variant.stock_on_hand < v_variant.stock_reserved and not v_variant.allow_backorder then
        v_short := v_short || (select oi.title from order_items oi where oi.order_id = o.id and oi.variant_id = r.variant_id limit 1);
      end if;
    end if;
  end loop;

  if cardinality(v_short) > 0 then
    v_problem := 'Paid after the reservation ran out. Not enough stock for: ' || array_to_string(v_short, ', ');
  end if;

  update orders set payment_status = 'paid', paid_at = now(), stock_state = 'committed', reserved_until = null,
                    cancelled_at = null, cancel_reason = null, needs_attention = v_problem
  where id = o.id;
  insert into order_events (order_id, kind, message)
  values (o.id, 'paid', format('Payment of R%s received via %s', to_char(p_amount_cents / 100.0, 'FM999990.00'), p_provider));
  -- The redemption is removed if an unpaid order expires, so put it back.
  if o.discount_id is not null then
    insert into discount_redemptions (discount_id, order_id, email) values (o.discount_id, o.id, o.email) on conflict do nothing;
  end if;
  if o.cart_id is not null then
    delete from cart_items where cart_id = o.cart_id;
    update carts set pending_order_id = null, discount_code = null, recovery_queued_at = null where id = o.cart_id;
  end if;

  perform queue_email('order_confirmation', o.email::text, order_email_payload(o.id), 'order_confirmation:' || o.id, o.id);
  perform queue_email('staff_new_order', (select coalesce(nullif(notification_email, ''), support_email) from store_settings),
                      order_email_payload(o.id), 'staff_new_order:' || o.id, o.id);
  return 'confirmed';
end $$;

-- Cancel an unpaid order and free what it was holding.
create function public.expire_order(p_order_id uuid, p_message text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform 1 from orders where id = p_order_id and payment_status = 'pending' and cancelled_at is null for update;
  if not found then return; end if;
  perform release_order_stock(p_order_id, false);
  delete from discount_redemptions where order_id = p_order_id;
  update orders set cancelled_at = now(), cancel_reason = p_message where id = p_order_id;
  update carts set pending_order_id = null where pending_order_id = p_order_id;
  insert into order_events (order_id, kind, message) values (p_order_id, 'expired', p_message);
end $$;

create function public.expire_unpaid_orders() returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from orders
           where stock_state = 'reserved' and payment_status = 'pending' and cancelled_at is null and reserved_until < now()
           order by reserved_until limit 100 for update skip locked
  loop
    perform expire_order(r.id, 'Payment was not completed in time');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Turn a cart into an unpaid order that holds stock.
-- p_details: email, first_name, last_name, phone, shipping_method_id, address{},
--            customer_note, accepts_marketing, expected_total_cents
create function public.place_order(p_cart_id uuid, p_details jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  c          carts;
  o          orders;
  q          jsonb;
  v_method   shipping_methods;
  v_customer uuid;
  v_email    citext := lower(trim(p_details ->> 'email'));
  v_province text := p_details -> 'address' ->> 'province';
  v_settings store_settings;
begin
  select * into c from carts where id = p_cart_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'cart_not_found'); end if;
  select * into v_settings from store_settings;

  -- Going back to checkout replaces the earlier unpaid attempt.
  if c.pending_order_id is not null then
    perform expire_order(c.pending_order_id, 'Replaced by a newer checkout');
  end if;

  update carts set email = v_email, first_name = coalesce(p_details ->> 'first_name', ''),
    accepts_marketing = coalesce((p_details ->> 'accepts_marketing')::boolean, false) where id = c.id;

  -- Lock in a fixed order so two checkouts for the same plants cannot deadlock.
  perform 1 from product_variants v join cart_items ci on ci.variant_id = v.id
    where ci.cart_id = c.id order by v.id for update of v;
  perform 1 from discounts where code = c.discount_code or (code is null and is_active) order by id for update;

  select * into v_method from shipping_methods
  where id = (p_details ->> 'shipping_method_id')::uuid and is_active
    and (kind = 'pickup' or cardinality(provinces) = 0 or v_province = any (provinces));
  if not found then return jsonb_build_object('ok', false, 'error', 'shipping_unavailable'); end if;

  q := quote_cart(c.id, v_method.id, v_province);
  if jsonb_array_length(q -> 'lines') = 0 then
    return jsonb_build_object('ok', false, 'error', 'cart_empty');
  end if;
  if jsonb_array_length(q -> 'issues') > 0 then
    return jsonb_build_object('ok', false, 'error', 'stock', 'issues', q -> 'issues');
  end if;
  if (p_details ->> 'expected_total_cents')::integer is distinct from (q ->> 'total_cents')::integer then
    return jsonb_build_object('ok', false, 'error', 'price_changed', 'quote', q);
  end if;

  -- Guests may type any email, so only fill blanks on an existing customer.
  insert into customers (email, first_name, last_name, phone)
  values (v_email, coalesce(p_details ->> 'first_name', ''), coalesce(p_details ->> 'last_name', ''), coalesce(p_details ->> 'phone', ''))
  on conflict (email) do update
    set first_name = coalesce(nullif(customers.first_name, ''), excluded.first_name),
        last_name  = coalesce(nullif(customers.last_name, ''), excluded.last_name),
        phone      = coalesce(nullif(customers.phone, ''), excluded.phone)
  returning id into v_customer;

  insert into orders (customer_id, cart_id, email, first_name, last_name, phone, shipping_address,
    shipping_method_id, shipping_name, shipping_kind, subtotal_cents, discount_cents, shipping_cents, total_cents,
    discount_id, discount_label, customer_note, reserved_until)
  values (v_customer, c.id, v_email, coalesce(p_details ->> 'first_name', ''), coalesce(p_details ->> 'last_name', ''),
    coalesce(p_details ->> 'phone', ''), case when v_method.kind = 'pickup' then null else p_details -> 'address' end,
    v_method.id, v_method.name, v_method.kind,
    (q ->> 'subtotal_cents')::integer, (q ->> 'discount_cents')::integer, (q ->> 'shipping_cents')::integer, (q ->> 'total_cents')::integer,
    (q -> 'discount' ->> 'id')::uuid, coalesce(q -> 'discount' ->> 'code', q -> 'discount' ->> 'title'),
    coalesce(p_details ->> 'customer_note', ''), now() + make_interval(mins => v_settings.reservation_minutes))
  returning * into o;

  insert into order_items (order_id, product_id, variant_id, product_handle, title, variant_title, sku, image_path,
    quantity, unit_price_cents, discount_cents, total_cents)
  select o.id, (l ->> 'product_id')::uuid, (l ->> 'variant_id')::uuid, l ->> 'handle', l ->> 'title', l ->> 'variant_title',
    l ->> 'sku', l ->> 'image_path', (l ->> 'quantity')::integer, (l ->> 'unit_price_cents')::integer,
    (l ->> 'discount_cents')::integer, (l ->> 'total_cents')::integer
  from jsonb_array_elements(q -> 'lines') l;

  update product_variants v set stock_reserved = v.stock_reserved + ci.quantity
  from cart_items ci where ci.cart_id = c.id and ci.variant_id = v.id and v.track_inventory;

  if o.discount_id is not null then
    insert into discount_redemptions (discount_id, order_id, email) values (o.discount_id, o.id, v_email);
  end if;
  update carts set pending_order_id = o.id, customer_id = v_customer where id = c.id;
  insert into order_events (order_id, kind, message) values (o.id, 'placed', 'Order placed, waiting for payment');

  if o.total_cents = 0 then
    perform confirm_payment(o.id, 'free', o.id::text, 0);
  end if;

  return jsonb_build_object('ok', true, 'order_id', o.id, 'number', o.number, 'access_token', o.access_token,
    'total_cents', o.total_cents, 'needs_payment', o.total_cents > 0);
end $$;

-- ---------------------------------------------------------------- staff order actions
create function public.mark_order_paid(p_order_id uuid, p_reference text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform assert_staff();
  return confirm_payment(p_order_id, 'manual', coalesce(nullif(trim(p_reference), ''), p_order_id::text),
    (select total_cents from orders where id = p_order_id));
end $$;

create function public.set_fulfilment(
  p_order_id uuid, p_status text, p_courier text default '', p_tracking_number text default '', p_tracking_url text default ''
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  o orders;
  v_url text := coalesce(p_tracking_url, '');
begin
  perform assert_staff();
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if o.payment_status = 'pending' or o.cancelled_at is not null then
    raise exception 'Only paid, open orders can be fulfilled';
  end if;
  if v_url = '' and coalesce(p_tracking_number, '') <> '' then
    select replace(tracking_url_template, '{number}', trim(p_tracking_number)) into v_url from shipping_methods where id = o.shipping_method_id;
  end if;
  update orders set
    fulfilment_status = p_status,
    courier         = coalesce(nullif(p_courier, ''), courier),
    tracking_number = coalesce(nullif(trim(p_tracking_number), ''), tracking_number),
    tracking_url    = coalesce(nullif(v_url, ''), tracking_url),
    shipped_at      = case when p_status = 'shipped' then coalesce(shipped_at, now()) else shipped_at end,
    delivered_at    = case when p_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end
  where id = p_order_id;
  insert into order_events (order_id, kind, message, actor_id)
  values (p_order_id, 'fulfilment', case p_status when 'shipped' then 'Marked as shipped' when 'ready_for_pickup' then 'Ready for pickup'
    when 'delivered' then case when o.shipping_kind = 'pickup' then 'Collected by customer' else 'Marked as delivered' end
    else 'Moved back to unfulfilled' end, (select auth.uid()));
  if p_status in ('shipped', 'ready_for_pickup') then
    perform queue_email('order_' || p_status, o.email::text, order_email_payload(o.id), 'order_' || p_status || ':' || o.id, o.id);
  elsif p_status = 'delivered' then
    perform queue_email('care_follow_up', o.email::text, order_email_payload(o.id), 'care_follow_up:' || o.id, o.id);
  end if;
end $$;

create function public.cancel_order(p_order_id uuid, p_reason text, p_restock boolean default true, p_notify boolean default true) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare o orders;
begin
  perform assert_staff();
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if o.cancelled_at is not null then return; end if;
  if o.fulfilment_status in ('shipped', 'delivered') then
    raise exception 'This order has already been sent. Record a refund instead';
  end if;
  perform release_order_stock(p_order_id, p_restock, (select auth.uid()));
  update orders set cancelled_at = now(), cancel_reason = coalesce(p_reason, ''), needs_attention = null where id = p_order_id;
  update carts set pending_order_id = null where pending_order_id = p_order_id;
  if o.payment_status = 'pending' then
    delete from discount_redemptions where order_id = p_order_id;
  end if;
  insert into order_events (order_id, kind, message, actor_id)
  values (p_order_id, 'cancelled', 'Order cancelled' || case when coalesce(p_reason, '') = '' then '' else ': ' || p_reason end, (select auth.uid()));
  if p_notify then
    perform queue_email('order_cancelled', o.email::text, order_email_payload(o.id), 'order_cancelled:' || o.id, o.id);
  end if;
end $$;

-- Records a refund that staff made in the payment provider's dashboard.
create function public.record_refund(p_order_id uuid, p_amount_cents integer, p_reason text default '', p_restock boolean default false) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  o orders;
  v_refund uuid;
begin
  perform assert_staff();
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if o.payment_status = 'pending' then raise exception 'This order has not been paid'; end if;
  if p_amount_cents <= 0 or p_amount_cents > o.total_cents - o.refunded_cents then
    raise exception 'Refund must be between R0.01 and the amount still refundable';
  end if;
  insert into refunds (order_id, amount_cents, reason, restocked, actor_id)
  values (p_order_id, p_amount_cents, coalesce(p_reason, ''), p_restock, (select auth.uid())) returning id into v_refund;
  if p_restock then
    perform release_order_stock(p_order_id, true, (select auth.uid()));
  end if;
  update orders set refunded_cents = refunded_cents + p_amount_cents,
    payment_status = case when refunded_cents + p_amount_cents >= total_cents then 'refunded' else 'partially_refunded' end
  where id = p_order_id;
  insert into order_events (order_id, kind, message, actor_id)
  values (p_order_id, 'refund', format('Refund of R%s recorded', to_char(p_amount_cents / 100.0, 'FM999990.00')), (select auth.uid()));
  perform queue_email('order_refunded', o.email::text,
    order_email_payload(o.id) || jsonb_build_object('refund_cents', p_amount_cents), 'order_refunded:' || v_refund, o.id);
end $$;

-- ---------------------------------------------------------------- stock emails
create function public.variant_stock_changed() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_was integer := available_units(old);
  v_now integer := available_units(new);
  v_settings store_settings;
  v_title text;
begin
  if v_was = v_now then return null; end if;
  select title into v_title from products where id = new.product_id and status in ('active', 'unlisted');
  if not found then return null; end if;

  if v_was <= 0 and v_now > 0 then
    perform queue_email('back_in_stock', a.email::text, jsonb_build_object('variant_id', new.id), 'back_in_stock:' || a.id)
    from stock_alerts a where a.variant_id = new.id and a.notified_at is null;
    update stock_alerts set notified_at = now() where variant_id = new.id and notified_at is null;
  end if;

  select * into v_settings from store_settings;
  if v_was > v_settings.low_stock_threshold and v_now <= v_settings.low_stock_threshold then
    perform queue_email('staff_low_stock', coalesce(nullif(v_settings.notification_email, ''), v_settings.support_email),
      jsonb_build_object('variant_id', new.id), format('staff_low_stock:%s:%s', new.id, current_date));
  end if;
  return null;
end $$;
create trigger variant_stock_changed after update of stock_on_hand, stock_reserved, track_inventory, allow_backorder
  on public.product_variants for each row execute function public.variant_stock_changed();

-- ---------------------------------------------------------------- lifecycle emails
-- Reminders go only to people who opted in or have bought before, and never to
-- anyone who has unsubscribed.
create function public.queue_abandoned_carts() returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare
  a email_automations;
  r record;
  n integer := 0;
begin
  select * into a from email_automations where key = 'abandoned_cart' and is_enabled;
  if not found then return 0; end if;
  for r in
    select c.id, c.email from carts c
    where c.email is not null and c.recovery_queued_at is null
      and c.updated_at < now() - make_interval(mins => a.delay_minutes)
      and c.updated_at > now() - interval '7 days'
      and exists (select 1 from cart_items ci where ci.cart_id = c.id)
      and not exists (select 1 from subscribers s where s.email = c.email and s.status in ('unsubscribed', 'bounced', 'complained'))
      and (c.accepts_marketing
        or exists (select 1 from subscribers s where s.email = c.email and s.status = 'subscribed')
        or exists (select 1 from orders o where o.email = c.email and o.paid_at is not null))
      and not exists (select 1 from orders o where o.email = c.email and o.paid_at > c.updated_at)
    limit 100 for update of c skip locked
  loop
    insert into email_outbox (automation_key, to_email, payload, idempotency_key)
    values ('abandoned_cart', r.email, jsonb_build_object('cart_id', r.id), format('abandoned_cart:%s:%s', r.id, current_date))
    on conflict (idempotency_key) do nothing;
    update carts set recovery_queued_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Record consent. Returns the token for the confirm link, or null when no
-- confirmation is needed.
create function public.subscribe(p_email text, p_first_name text default '', p_source text default 'footer', p_confirmed boolean default false) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  s subscribers;
  v_was text;
begin
  select status into v_was from subscribers where email = p_email::citext;
  insert into subscribers (email, first_name, source, status, consent_at)
  values (lower(trim(p_email)), coalesce(p_first_name, ''), p_source,
          case when p_confirmed then 'subscribed' else 'pending' end, case when p_confirmed then now() end)
  on conflict (email) do update set
    first_name = coalesce(nullif(subscribers.first_name, ''), excluded.first_name),
    status     = case when subscribers.status in ('subscribed', 'complained') then subscribers.status
                      when p_confirmed then 'subscribed' else 'pending' end,
    consent_at = case when p_confirmed and subscribers.status <> 'subscribed' then now() else subscribers.consent_at end
  returning * into s;
  if s.status = 'subscribed' and v_was is distinct from 'subscribed' then
    perform queue_email('welcome', s.email::text, jsonb_build_object('first_name', s.first_name), 'welcome:' || s.id);
  elsif s.status = 'pending' then
    perform queue_email('confirm_subscription', s.email::text, jsonb_build_object('token', s.token),
      format('confirm_subscription:%s:%s', s.id, to_char(now(), 'YYYYMMDDHH24')));
    return s.token;
  end if;
  return null;
end $$;

create function public.confirm_subscription(p_token uuid) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare s subscribers;
begin
  update subscribers set status = 'subscribed', consent_at = now(), unsubscribed_at = null
  where token = p_token and status = 'pending' returning * into s;
  if found then
    perform queue_email('welcome', s.email::text, jsonb_build_object('first_name', s.first_name), 'welcome:' || s.id);
    return true;
  end if;
  return exists (select 1 from subscribers where token = p_token and status = 'subscribed');
end $$;

create function public.unsubscribe(p_token uuid) returns text
language sql security definer set search_path = public, extensions as $$
  update subscribers set status = 'unsubscribed', unsubscribed_at = now() where token = p_token
  returning email::text;
$$;

-- ---------------------------------------------------------------- campaigns
create function public.audience_members(p_audience jsonb) returns setof public.subscribers
language sql stable security definer set search_path = public, extensions as $$
  select s.* from subscribers s
  where s.status = 'subscribed'
    and case coalesce(p_audience ->> 'type', 'all')
      when 'all' then true
      when 'customers' then exists (select 1 from orders o where o.email = s.email and o.paid_at is not null)
      when 'never_ordered' then not exists (select 1 from orders o where o.email = s.email and o.paid_at is not null)
      when 'tag' then (p_audience ->> 'tag') = any (s.tags)
      else false end;
$$;

create function public.audience_count(p_audience jsonb) returns integer
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  perform assert_staff();
  return (select count(*) from audience_members(p_audience));
end $$;

-- Freeze the audience and start sending.
create function public.start_campaign(p_campaign_id uuid) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare
  c campaigns;
  n integer;
begin
  perform assert_staff();
  select * into c from campaigns where id = p_campaign_id for update;
  if not found or c.status not in ('draft', 'scheduled') then return 0; end if;
  insert into campaign_recipients (campaign_id, subscriber_id, email)
  select c.id, s.id, s.email from audience_members(c.audience) s on conflict do nothing;
  get diagnostics n = row_count;
  update campaigns set status = case when n = 0 then 'sent' else 'sending' end, started_at = now(),
    finished_at = case when n = 0 then now() end where id = c.id;
  return n;
end $$;

create function public.start_due_campaigns() returns integer
language sql security definer set search_path = public, extensions as $$
  select count(start_campaign(id))::integer from campaigns where status = 'scheduled' and scheduled_at <= now();
$$;

-- Hands out recipients in batches. Skips anyone who unsubscribed since the
-- campaign started and closes the campaign when nobody is left.
create function public.claim_campaign_batch(p_limit integer default 100)
returns table (recipient_id uuid, campaign_id uuid, email text, first_name text, token uuid)
language plpgsql security definer set search_path = public, extensions as $$
declare v_campaign uuid;
begin
  update campaign_recipients r set status = 'skipped', last_error = 'No longer subscribed'
  from campaigns c where c.id = r.campaign_id and c.status = 'sending' and r.status = 'queued'
    and not exists (select 1 from subscribers s where s.id = r.subscriber_id and s.status = 'subscribed');
  update campaigns c set status = 'sent', finished_at = now()
  where c.status = 'sending' and not exists (
    select 1 from campaign_recipients r where r.campaign_id = c.id and r.status in ('queued', 'sending'));
  select c.id into v_campaign from campaigns c
  where c.status = 'sending' and exists (select 1 from campaign_recipients r where r.campaign_id = c.id
    and (r.status = 'queued' or (r.status = 'sending' and r.locked_at < now() - interval '10 minutes')))
  order by c.started_at limit 1;
  if v_campaign is null then return; end if;
  return query
    with picked as (
      select r.id from campaign_recipients r where r.campaign_id = v_campaign
        and (r.status = 'queued' or (r.status = 'sending' and r.locked_at < now() - interval '10 minutes'))
      order by r.id limit p_limit for update skip locked
    ), taken as (
      update campaign_recipients r set status = 'sending', attempts = r.attempts + 1, locked_at = now()
      from picked where r.id = picked.id returning r.id, r.campaign_id, r.email, r.subscriber_id
    )
    select t.id, t.campaign_id, t.email::text, s.first_name, s.token from taken t join subscribers s on s.id = t.subscriber_id;
end $$;

create view public.campaign_stats with (security_invoker = true) as
select campaign_id,
       count(*)::integer as recipients,
       count(*) filter (where status = 'sent')::integer as sent,
       count(*) filter (where status in ('queued', 'sending'))::integer as waiting,
       count(*) filter (where status = 'failed')::integer as failed,
       count(delivered_at)::integer as delivered,
       count(opened_at)::integer as opened,
       count(clicked_at)::integer as clicked,
       count(bounced_at)::integer as bounced,
       count(complained_at)::integer as complained
from public.campaign_recipients group by campaign_id;

-- ---------------------------------------------------------------- reporting
create function public.dashboard_stats(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_from timestamptz := (date_trunc('day', now() at time zone 'Africa/Johannesburg') - make_interval(days => p_days - 1)) at time zone 'Africa/Johannesburg';
  v_prev timestamptz := v_from - make_interval(days => p_days);
begin
  perform assert_staff();
  return jsonb_build_object(
    'revenue_cents', (select coalesce(sum(total_cents - refunded_cents), 0) from orders where paid_at >= v_from),
    'previous_revenue_cents', (select coalesce(sum(total_cents - refunded_cents), 0) from orders where paid_at >= v_prev and paid_at < v_from),
    'orders', (select count(*) from orders where paid_at >= v_from),
    'previous_orders', (select count(*) from orders where paid_at >= v_prev and paid_at < v_from),
    'to_fulfil', (select count(*) from orders where paid_at is not null and cancelled_at is null and fulfilment_status = 'unfulfilled' and payment_status <> 'refunded'),
    'needs_attention', (select count(*) from orders where needs_attention is not null),
    'new_subscribers', (select count(*) from subscribers where status = 'subscribed' and consent_at >= v_from),
    'daily', (select jsonb_agg(jsonb_build_object('date', d::date, 'revenue_cents', coalesce(x.revenue, 0), 'orders', coalesce(x.n, 0)) order by d)
      from generate_series(v_from at time zone 'Africa/Johannesburg', now() at time zone 'Africa/Johannesburg', interval '1 day') d
      left join (select date_trunc('day', paid_at at time zone 'Africa/Johannesburg') as day, sum(total_cents - refunded_cents) as revenue, count(*) as n
                 from orders where paid_at >= v_from group by 1) x on x.day = d),
    'top_products', (select coalesce(jsonb_agg(t), '[]') from (
      select oi.product_id, max(oi.title) as title, sum(oi.quantity)::integer as units, sum(oi.total_cents)::integer as revenue_cents
      from order_items oi join orders o on o.id = oi.order_id where o.paid_at >= v_from
      group by oi.product_id order by revenue_cents desc limit 5) t),
    'low_stock', (select coalesce(jsonb_agg(t), '[]') from (
      select v.id as variant_id, p.id as product_id, p.title, case when cardinality(p.option_names) = 0 then '' else v.title end as variant_title, available_units(v) as available
      from product_variants v join products p on p.id = v.product_id
      where p.status in ('active', 'unlisted') and v.track_inventory and not v.allow_backorder
        and available_units(v) <= (select low_stock_threshold from store_settings)
      order by available_units(v), p.title limit 8) t)
  );
end $$;
