-- Undoing or correcting a sent order also corrects what the customer is told. Returns true when it queued an email now.
set search_path = public, extensions;

drop function public.set_fulfilment(uuid, text, text, text, text);
create function public.set_fulfilment(
  p_order_id uuid, p_status text, p_courier text default '', p_tracking_number text default '', p_tracking_url text default ''
) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  o orders;
  v_number text := coalesce(nullif(trim(p_tracking_number), ''), '');
  v_url text := coalesce(p_tracking_url, '');
  v_email_key text;
begin
  perform assert_staff();
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if o.payment_status = 'pending' or o.cancelled_at is not null then
    raise exception 'Only paid, open orders can be fulfilled';
  end if;

  if p_status = 'unfulfilled' then
    update orders set fulfilment_status = p_status, courier = '', tracking_number = '', tracking_url = '',
      shipped_at = null, delivered_at = null
    where id = p_order_id;
    delete from email_outbox where order_id = p_order_id and status = 'queued'
      and automation_key in ('order_shipped', 'order_ready_for_pickup', 'care_follow_up');
  else
    -- A link typed for the previous number would open the wrong parcel.
    if v_number <> '' and v_number <> o.tracking_number and v_url = o.tracking_url then v_url := ''; end if;
    if v_url = '' and v_number <> '' then
      select replace(coalesce(tracking_url_template, ''), '{number}', v_number) into v_url
      from shipping_methods where id = o.shipping_method_id;
    end if;
    update orders set
      fulfilment_status = p_status,
      courier         = coalesce(nullif(p_courier, ''), courier),
      tracking_number = coalesce(nullif(v_number, ''), tracking_number),
      tracking_url    = case when v_number <> '' then coalesce(v_url, '') else coalesce(nullif(v_url, ''), tracking_url) end,
      shipped_at      = case when p_status = 'shipped' then coalesce(shipped_at, now()) else shipped_at end,
      delivered_at    = case when p_status = 'delivered' then coalesce(delivered_at, now()) end
    where id = p_order_id;
    if p_status <> 'delivered' then
      delete from email_outbox where order_id = p_order_id and status = 'queued' and automation_key = 'care_follow_up';
    end if;
  end if;

  insert into order_events (order_id, kind, message, actor_id)
  values (p_order_id, 'fulfilment', case
    when p_status = 'shipped' and o.fulfilment_status = 'shipped' then 'Tracking details changed'
    when p_status = 'shipped' and o.fulfilment_status = 'delivered' then 'Not delivered yet'
    when p_status = 'shipped' then 'Marked as shipped'
    when p_status = 'ready_for_pickup' and o.fulfilment_status = 'delivered' then 'Not collected yet'
    when p_status = 'ready_for_pickup' then 'Ready for pickup'
    when p_status = 'delivered' and o.shipping_kind = 'pickup' then 'Collected by customer'
    when p_status = 'delivered' then 'Marked as delivered'
    else 'Moved back to To pack' end, (select auth.uid()));

  if p_status = 'delivered' then
    perform queue_email('care_follow_up', o.email::text, order_email_payload(o.id), 'care_follow_up:' || o.id, o.id);
    return false;
  end if;
  -- One email per tracking number: a correction is sent, a double tap is not.
  v_email_key := case p_status
    when 'ready_for_pickup' then 'order_ready_for_pickup:' || o.id
    when 'shipped' then format('order_shipped:%s:%s', o.id, coalesce(nullif((select tracking_number from orders where id = o.id), ''), 'none')) end;
  if v_email_key is null or exists (select 1 from email_outbox where idempotency_key = v_email_key) then return false; end if;
  perform queue_email('order_' || p_status, o.email::text, order_email_payload(o.id), v_email_key, o.id);
  return exists (select 1 from email_outbox where idempotency_key = v_email_key);
end $$;
revoke execute on function public.set_fulfilment(uuid, text, text, text, text) from public, anon;
grant execute on function public.set_fulfilment(uuid, text, text, text, text) to authenticated;

-- Part of an order can't go back into stock, so only a refund of everything may restock.
create or replace function public.record_refund(p_order_id uuid, p_amount_cents integer, p_reason text default '', p_restock boolean default false) returns void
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
  if p_restock and p_amount_cents < o.total_cents - o.refunded_cents then
    raise exception 'Only a refund of the full amount can put plants back into stock';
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

-- A code that was switched off is over, not "not active yet".
create or replace function public.discount_problem(
  d public.discounts, p_subtotal integer, p_quantity integer, p_email citext
) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not d.is_active then return 'expired'; end if;
  if d.starts_at > now() then return 'not_active'; end if;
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
