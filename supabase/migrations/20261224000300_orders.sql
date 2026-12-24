-- Discounts, shipping, carts, orders and payments.
set search_path = public, extensions;

create table public.discounts (
  id                    uuid primary key default gen_random_uuid(),
  title                 text not null,
  -- Null code = applies automatically.
  code                  citext unique,
  kind                  text not null check (kind in ('percentage', 'fixed', 'free_shipping')),
  -- Percentage: 1-100. Fixed: cents. Free shipping: ignored.
  value                 integer not null default 0 check (value >= 0),
  applies_to            text not null default 'all' check (applies_to in ('all', 'collections', 'products')),
  collection_ids        uuid[] not null default '{}',
  product_ids           uuid[] not null default '{}',
  excludes_sale_items   boolean not null default false,
  min_subtotal_cents    integer not null default 0 check (min_subtotal_cents >= 0),
  min_quantity          integer not null default 0 check (min_quantity >= 0),
  usage_limit           integer check (usage_limit is null or usage_limit > 0),
  per_customer_limit    integer check (per_customer_limit is null or per_customer_limit > 0),
  first_order_only      boolean not null default false,
  starts_at             timestamptz not null default now(),
  ends_at               timestamptz,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (kind <> 'percentage' or value between 1 and 100),
  check (code is null or code ~ '^[A-Za-z0-9_-]{2,40}$')
);
create trigger discounts_updated before update on public.discounts
  for each row execute function public.set_updated_at();

create table public.shipping_methods (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  description      text not null default '',
  kind             text not null default 'delivery' check (kind in ('delivery', 'pickup')),
  price_cents      integer not null default 0 check (price_cents >= 0),
  free_over_cents  integer check (free_over_cents is null or free_over_cents >= 0),
  -- Empty = every province.
  provinces        text[] not null default '{}',
  -- "{number}" is replaced with the tracking number.
  tracking_url_template text not null default '',
  is_active        boolean not null default true,
  position         integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger shipping_methods_updated before update on public.shipping_methods
  for each row execute function public.set_updated_at();

create table public.carts (
  id                  uuid primary key default gen_random_uuid(),
  customer_id         uuid references public.customers (id) on delete set null,
  email               citext,
  first_name          text not null default '',
  discount_code       citext,
  accepts_marketing   boolean not null default false,
  -- Set while an unpaid order exists for this cart.
  pending_order_id    uuid,
  recovery_queued_at  timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index carts_updated_idx on public.carts (updated_at);
create trigger carts_updated before update on public.carts
  for each row execute function public.set_updated_at();

create table public.cart_items (
  cart_id    uuid not null references public.carts (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  quantity   integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  primary key (cart_id, variant_id)
);
create index cart_items_variant_idx on public.cart_items (variant_id);

create sequence public.order_number_seq start 1001;

create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  number             integer not null unique default nextval('public.order_number_seq'),
  -- Lets guests open their own order page without an account.
  access_token       uuid not null default gen_random_uuid() unique,
  customer_id        uuid references public.customers (id) on delete set null,
  cart_id            uuid references public.carts (id) on delete set null,
  payment_status     text not null default 'pending'
                     check (payment_status in ('pending', 'paid', 'partially_refunded', 'refunded')),
  fulfilment_status  text not null default 'unfulfilled'
                     check (fulfilment_status in ('unfulfilled', 'ready_for_pickup', 'shipped', 'delivered')),
  stock_state        text not null default 'reserved' check (stock_state in ('reserved', 'committed', 'released')),
  email              citext not null,
  first_name         text not null default '',
  last_name          text not null default '',
  phone              text not null default '',
  shipping_address   jsonb,
  shipping_method_id uuid references public.shipping_methods (id) on delete set null,
  shipping_name      text not null default '',
  shipping_kind      text not null default 'delivery' check (shipping_kind in ('delivery', 'pickup')),
  subtotal_cents     integer not null check (subtotal_cents >= 0),
  discount_cents     integer not null default 0 check (discount_cents >= 0),
  shipping_cents     integer not null default 0 check (shipping_cents >= 0),
  total_cents        integer not null check (total_cents >= 0),
  refunded_cents     integer not null default 0 check (refunded_cents >= 0),
  discount_id        uuid references public.discounts (id) on delete set null,
  discount_label     text,
  customer_note      text not null default '',
  courier            text not null default '',
  tracking_number    text not null default '',
  tracking_url       text not null default '',
  -- Shown to staff when something needs a human, e.g. a late payment that oversold.
  needs_attention    text,
  reserved_until     timestamptz,
  paid_at            timestamptz,
  shipped_at         timestamptz,
  delivered_at       timestamptz,
  cancelled_at       timestamptz,
  cancel_reason      text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_created_idx on public.orders (created_at desc);
create index orders_paid_idx on public.orders (paid_at desc) where paid_at is not null;
create index orders_expiry_idx on public.orders (reserved_until) where stock_state = 'reserved';
create trigger orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.carts add foreign key (pending_order_id) references public.orders (id) on delete set null;
alter table public.inventory_movements add foreign key (order_id) references public.orders (id) on delete set null;
alter table public.email_outbox add foreign key (order_id) references public.orders (id) on delete cascade;

create table public.order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  product_id       uuid references public.products (id) on delete set null,
  variant_id       uuid references public.product_variants (id) on delete set null,
  product_handle   text not null default '',
  title            text not null,
  variant_title    text not null default '',
  sku              text not null default '',
  image_path       text,
  quantity         integer not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  discount_cents   integer not null default 0 check (discount_cents >= 0),
  total_cents      integer not null check (total_cents >= 0)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_variant_idx on public.order_items (variant_id);

create table public.order_events (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders (id) on delete cascade,
  kind       text not null check (kind in ('placed', 'paid', 'payment_problem', 'fulfilment', 'cancelled', 'refund', 'note', 'expired')),
  message    text not null,
  actor_id   uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at desc);

create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references public.orders (id) on delete cascade,
  provider            text not null,
  provider_payment_id text not null,
  status              text not null check (status in ('complete', 'mismatch')),
  amount_cents        integer not null,
  fee_cents           integer not null default 0,
  raw                 jsonb not null default '{}',
  created_at          timestamptz not null default now(),
  unique (provider, provider_payment_id)
);
create index payments_order_idx on public.payments (order_id);

create table public.refunds (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  reason       text not null default '',
  restocked    boolean not null default false,
  actor_id     uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index refunds_order_idx on public.refunds (order_id);

create table public.discount_redemptions (
  discount_id uuid not null references public.discounts (id) on delete cascade,
  order_id    uuid not null references public.orders (id) on delete cascade,
  email       citext not null,
  created_at  timestamptz not null default now(),
  primary key (discount_id, order_id)
);
create index discount_redemptions_order_idx on public.discount_redemptions (order_id);
create index discount_redemptions_email_idx on public.discount_redemptions (discount_id, email);
