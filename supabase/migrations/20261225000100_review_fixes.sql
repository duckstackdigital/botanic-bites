-- A typed code that fits nothing in the cart no longer switches off the automatic discount: like every other code that
-- can't be used, it is reported and the best automatic discount still applies.
set search_path = public, extensions;

create or replace function public.quote_items(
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
      if v_error is null and v_discount.kind <> 'free_shipping' and not exists (
        select 1 from jsonb_each_text(allocate_discount(v_discount, v_lines)) where value::integer > 0) then
        v_error := 'no_eligible_items';
      end if;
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

-- People type "EFT" or "cash" for more than one order, but a payment's reference has to be unique. The order number
-- keeps them apart, and pressing the button twice is still recognised as the same payment.
create or replace function public.mark_order_paid(p_order_id uuid, p_reference text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_reference text := coalesce(nullif(trim(p_reference), ''), p_order_id::text);
begin
  perform assert_staff();
  if exists (select 1 from payments where provider = 'manual' and provider_payment_id = v_reference
             and order_id <> p_order_id) then
    v_reference := format('%s (order %s)', v_reference, (select number from orders where id = p_order_id));
  end if;
  return confirm_payment(p_order_id, 'manual', v_reference, (select total_cents from orders where id = p_order_id));
end $$;

-- An email left half-sent by a stopped run is picked up again after ten minutes. If that person has unsubscribed or been
-- deleted since, it is now skipped, instead of being sent anyway or keeping the campaign on "sending" for ever.
create or replace function public.claim_campaign_batch(p_limit integer default 100)
returns table (recipient_id uuid, campaign_id uuid, email text, first_name text, token uuid)
language plpgsql security definer set search_path = public, extensions as $$
declare v_campaign uuid;
begin
  update campaign_recipients r set status = 'skipped', last_error = 'No longer subscribed'
  from campaigns c where c.id = r.campaign_id and c.status = 'sending'
    and (r.status = 'queued' or (r.status = 'sending' and r.locked_at < now() - interval '10 minutes'))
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

-- Restocking a hidden product emails nobody, so the people who are waiting hear about it when it goes back in the shop.
create function public.product_published() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform queue_email('back_in_stock', a.email::text, jsonb_build_object('variant_id', v.id), 'back_in_stock:' || a.id)
  from product_variants v join stock_alerts a on a.variant_id = v.id
  where v.product_id = new.id and a.notified_at is null and available_units(v) > 0;
  update stock_alerts a set notified_at = now() from product_variants v
  where v.product_id = new.id and a.variant_id = v.id and a.notified_at is null and available_units(v) > 0;
  return null;
end $$;
revoke execute on function public.product_published() from public, anon, authenticated;
create trigger product_published after update of status on public.products for each row
  when (old.status not in ('active', 'unlisted') and new.status in ('active', 'unlisted'))
  execute function public.product_published();
