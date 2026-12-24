-- Starting configuration for a new store. Everything here is editable in the admin.
update public.store_settings set
  support_email  = 'botanicbitesza@gmail.com',
  hero_heading   = 'Plants that bite back',
  hero_text      = 'Venus flytraps, pitcher plants and sundews, grown and packed by hand in South Africa.',
  pickup_name    = 'Elna Sew Mari',
  pickup_address = '390 Braam Pretorius Street',
  pickup_hours   = 'Monday to Friday 08:30–17:00, Saturday 09:00–13:00',
  dispatch_note  = 'Orders ship Monday to Wednesday. Order before Wednesday 08:00 to ship the same week.';

insert into public.shipping_methods (name, description, kind, price_cents, position, tracking_url_template) values
  ('The Courier Guy Economy', 'Door to door, tracking number provided', 'delivery', 13000, 0, 'https://portal.thecourierguy.co.za/track?ref={number}'),
  ('Collect in store', 'Elna Sew Mari, 390 Braam Pretorius Street. Usually ready the next day', 'pickup', 0, 1, '');

insert into public.email_automations (key, name, description, category, delay_minutes, subject, heading, body, position) values
  ('order_confirmation', 'Order confirmation', 'Sent as soon as a payment clears.', 'transactional', 0,
   'Order {{order_number}} confirmed', 'Thanks, {{first_name}}. Your order is in.', 'We will email you again when it is on its way or ready to collect.', 10),
  ('order_shipped', 'Order shipped', 'Sent when you mark an order as shipped.', 'transactional', 0,
   'Order {{order_number}} is on its way', 'Your plants are on the road', 'Open the box as soon as it arrives and take a few photos while you unpack.', 20),
  ('order_ready_for_pickup', 'Ready for pickup', 'Sent when you mark a pickup order as ready.', 'transactional', 0,
   'Order {{order_number}} is ready to collect', 'Ready when you are', 'Bring your order number along when you collect.', 30),
  ('order_cancelled', 'Order cancelled', 'Sent when you cancel an order.', 'transactional', 0,
   'Order {{order_number}} was cancelled', 'Your order was cancelled', 'If you have already paid, we will be in touch about your refund.', 40),
  ('order_refunded', 'Refund recorded', 'Sent when you record a refund.', 'transactional', 0,
   'Refund for order {{order_number}}', 'Your refund is on its way', 'It can take a few working days to show in your account.', 50),
  ('confirm_subscription', 'Confirm subscription', 'Asks new subscribers to confirm their email address.', 'transactional', 0,
   'Confirm your email address', 'One tap and you are in', 'Confirm your address to hear about new arrivals, restocks and care tips.', 60),
  ('welcome', 'Welcome', 'Sent once someone has confirmed their subscription.', 'marketing', 0,
   'Welcome to Botanic Bites', 'Welcome to the bog', 'You will be the first to know when new plants land and sold-out favourites come back.', 70),
  ('back_in_stock', 'Back in stock', 'Sent to everyone waiting for a plant when it is restocked.', 'transactional', 0,
   '{{product_title}} is back', 'It is back in stock', 'You asked us to let you know. Stock is limited, so do not wait too long.', 80),
  ('abandoned_cart', 'Abandoned cart', 'Reminds opted-in shoppers about plants left in their cart.', 'marketing', 240,
   'Still thinking about these?', 'Your plants are waiting', 'We cannot hold stock, but your cart is just as you left it.', 90),
  ('care_follow_up', 'Care follow-up', 'Care guides for what they bought, after delivery.', 'marketing', 2880,
   'Settling in your new plants', 'How are your plants doing?', 'A little droop after travelling is normal. These guides cover water, light and soil.', 100),
  ('staff_new_order', 'New order alert', 'Tells you when an order is paid.', 'staff', 0,
   'New order {{order_number}}', 'You have a new order', '', 110),
  ('staff_low_stock', 'Low stock alert', 'Tells you when a plant drops to your low-stock level.', 'staff', 0,
   'Low stock: {{product_title}}', 'Running low', '', 120);
