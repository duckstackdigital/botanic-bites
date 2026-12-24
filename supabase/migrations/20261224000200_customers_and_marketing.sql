-- Customers, consent, email delivery and store content.
set search_path = public, extensions;

create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid unique references auth.users (id) on delete set null,
  email      citext not null unique,
  first_name text not null default '',
  last_name  text not null default '',
  phone      text not null default '',
  tags       text[] not null default '{}',
  shopify_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customers_updated before update on public.customers
  for each row execute function public.set_updated_at();

create table public.addresses (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  first_name  text not null default '',
  last_name   text not null default '',
  phone       text not null default '',
  line1       text not null,
  line2       text not null default '',
  suburb      text not null default '',
  city        text not null,
  province    text not null,
  postal_code text not null,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);
create index addresses_customer_idx on public.addresses (customer_id);
create unique index addresses_one_default_idx on public.addresses (customer_id) where is_default;

-- Attach a customer record (including ones imported from Shopify or created by
-- guest checkout) to a login, but only once the login has proved the email.
create function public.link_customer_to_user() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.email is null or new.email_confirmed_at is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.email is distinct from new.email then
    update customers set email = new.email
    where user_id = new.id and not exists (select 1 from customers c where c.email = new.email::citext);
  end if;
  insert into customers (user_id, email, first_name, last_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'first_name', ''), coalesce(new.raw_user_meta_data ->> 'last_name', ''))
  on conflict (email) do update
    set user_id    = coalesce(customers.user_id, excluded.user_id),
        first_name = coalesce(nullif(customers.first_name, ''), excluded.first_name),
        last_name  = coalesce(nullif(customers.last_name, ''), excluded.last_name);
  return new;
exception when unique_violation then
  return new; -- login already linked to another customer record
end $$;
create trigger link_customer_to_user
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.link_customer_to_user();

-- ---------------------------------------------------------------- consent (POPIA)
create table public.subscribers (
  id                uuid primary key default gen_random_uuid(),
  email             citext not null unique,
  first_name        text not null default '',
  status            text not null default 'pending'
                    check (status in ('pending', 'subscribed', 'unsubscribed', 'bounced', 'complained')),
  source            text not null default 'footer',
  tags              text[] not null default '{}',
  -- Secret used in confirm and unsubscribe links.
  token             uuid not null default gen_random_uuid() unique,
  consent_at        timestamptz,
  unsubscribed_at   timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index subscribers_status_idx on public.subscribers (status, created_at desc);
create trigger subscribers_updated before update on public.subscribers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- email
create table public.email_automations (
  key           text primary key,
  name          text not null,
  description   text not null default '',
  category      text not null default 'transactional' check (category in ('transactional', 'marketing', 'staff')),
  is_enabled    boolean not null default true,
  delay_minutes integer not null default 0 check (delay_minutes >= 0),
  subject       text not null,
  heading       text not null,
  body          text not null default '',
  discount_code citext,
  position      integer not null default 0,
  updated_at    timestamptz not null default now()
);
create trigger email_automations_updated before update on public.email_automations
  for each row execute function public.set_updated_at();

-- Transactional outbox: rows are written in the same transaction as the event
-- that caused them, then delivered by the Worker's cron.
create table public.email_outbox (
  id              uuid primary key default gen_random_uuid(),
  automation_key  text not null references public.email_automations (key),
  to_email        citext not null,
  payload         jsonb not null default '{}',
  idempotency_key text not null unique,
  status          text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  attempts        integer not null default 0,
  send_after      timestamptz not null default now(),
  locked_at       timestamptz,
  provider_id     text,
  last_error      text,
  order_id        uuid,
  sent_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index email_outbox_due_idx on public.email_outbox (send_after) where status in ('queued', 'sending');
create index email_outbox_order_idx on public.email_outbox (order_id);
create index email_outbox_provider_idx on public.email_outbox (provider_id);

create function public.queue_email(
  p_key text, p_to text, p_payload jsonb, p_idempotency_key text, p_order_id uuid default null
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare a email_automations;
begin
  select * into a from email_automations where key = p_key;
  if not found or not a.is_enabled or coalesce(p_to, '') = '' then
    return;
  end if;
  insert into email_outbox (automation_key, to_email, payload, idempotency_key, order_id, send_after)
  values (p_key, p_to, p_payload, p_idempotency_key, p_order_id, now() + make_interval(mins => a.delay_minutes))
  on conflict (idempotency_key) do nothing;
end $$;

create function public.claim_outbox(p_limit integer default 20) returns setof public.email_outbox
language sql security definer set search_path = public, extensions as $$
  update email_outbox o set status = 'sending', attempts = o.attempts + 1, locked_at = now()
  where o.id in (
    select id from email_outbox
    where (status = 'queued' and send_after <= now())
       or (status = 'sending' and locked_at < now() - interval '10 minutes')
    order by send_after
    limit p_limit
    for update skip locked
  )
  returning o.*;
$$;

-- ---------------------------------------------------------------- campaigns
create table public.campaigns (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  subject      text not null default '',
  preheader    text not null default '',
  -- Ordered content blocks, validated by app/lib/email/blocks.ts
  blocks       jsonb not null default '[]',
  -- {"type":"all"} | {"type":"customers"} | {"type":"never_ordered"} | {"type":"tag","tag":"..."}
  audience     jsonb not null default '{"type":"all"}',
  status       text not null default 'draft'
               check (status in ('draft', 'scheduled', 'sending', 'paused', 'sent', 'cancelled')),
  scheduled_at timestamptz,
  started_at   timestamptz,
  finished_at  timestamptz,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger campaigns_updated before update on public.campaigns
  for each row execute function public.set_updated_at();

create table public.campaign_recipients (
  id            uuid primary key default gen_random_uuid(),
  campaign_id   uuid not null references public.campaigns (id) on delete cascade,
  subscriber_id uuid references public.subscribers (id) on delete set null,
  email         citext not null,
  status        text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  attempts      integer not null default 0,
  locked_at     timestamptz,
  provider_id   text,
  last_error    text,
  sent_at       timestamptz,
  delivered_at  timestamptz,
  opened_at     timestamptz,
  clicked_at    timestamptz,
  bounced_at    timestamptz,
  complained_at timestamptz,
  unique (campaign_id, email)
);
create index campaign_recipients_queue_idx on public.campaign_recipients (campaign_id, status);
create index campaign_recipients_provider_idx on public.campaign_recipients (provider_id);
create index campaign_recipients_subscriber_idx on public.campaign_recipients (subscriber_id);

-- Webhook deliveries already handled, keyed by the provider's message id.
create table public.email_events (
  id          text primary key,
  type        text not null,
  provider_id text,
  created_at  timestamptz not null default now()
);

create table public.stock_alerts (
  id          uuid primary key default gen_random_uuid(),
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  email       citext not null,
  notified_at timestamptz,
  created_at  timestamptz not null default now()
);
create unique index stock_alerts_open_idx on public.stock_alerts (variant_id, email) where notified_at is null;

-- ---------------------------------------------------------------- content
create table public.pages (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null default 'page' check (kind in ('guide', 'page', 'policy')),
  handle          text not null,
  title           text not null,
  excerpt         text not null default '',
  body_html       text not null default '',
  image_path      text,
  seo_title       text,
  seo_description text,
  is_published    boolean not null default true,
  published_at    timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (kind, handle)
);
create trigger pages_updated before update on public.pages
  for each row execute function public.set_updated_at();

create table public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default '',
  email      citext not null,
  phone      text not null default '',
  message    text not null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.store_settings (
  id                   boolean primary key default true check (id),
  store_name           text not null default 'Botanic Bites',
  tagline              text not null default 'Carnivorous plants, grown in South Africa',
  support_email        text not null default '',
  -- Where new-order and low-stock alerts go. Falls back to support_email.
  notification_email   text not null default '',
  phone                text not null default '',
  announcement         text not null default '',
  hero_heading         text not null default 'Plants that bite back',
  hero_text            text not null default '',
  hero_image_path      text,
  order_prefix         text not null default '#',
  low_stock_threshold  integer not null default 2 check (low_stock_threshold >= 0),
  reservation_minutes  integer not null default 60 check (reservation_minutes between 15 and 1440),
  pickup_name          text not null default '',
  pickup_address       text not null default '',
  pickup_hours         text not null default '',
  dispatch_note        text not null default '',
  social_links         jsonb not null default '{}',
  updated_at           timestamptz not null default now()
);
create trigger store_settings_updated before update on public.store_settings
  for each row execute function public.set_updated_at();
insert into public.store_settings (id) values (true);
