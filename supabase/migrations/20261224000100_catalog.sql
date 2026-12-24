-- Catalogue, stock and staff access.
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- helpers
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------- staff
create table public.staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()));
$$;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()) and role = 'owner');
$$;

-- Guard for functions that staff call directly and the Worker calls as service role.
create function public.assert_staff() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role' and not public.is_staff() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- products
create table public.products (
  id               uuid primary key default gen_random_uuid(),
  handle           text not null unique check (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null check (length(trim(title)) > 0),
  description_html text not null default '',
  -- Unlisted products can be opened and bought with their link, but no list, search or sitemap shows them.
  status           text not null default 'draft' check (status in ('draft', 'active', 'unlisted', 'archived')),
  product_type     text not null default '',
  vendor           text not null default 'Botanic Bites',
  tags             text[] not null default '{}',
  -- Up to three option names ("Size", "Pot"). Empty means a single default variant.
  option_names     text[] not null default '{}' check (cardinality(option_names) <= 3),
  is_featured      boolean not null default false,
  care_guide_handle text,
  seo_title        text,
  seo_description  text,
  shopify_id       text unique,
  search_text      text not null default '',
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index products_status_idx on public.products (status, published_at desc);
create index products_search_idx on public.products using gin (search_text extensions.gin_trgm_ops);

create function public.products_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  if new.status in ('active', 'unlisted') and new.published_at is null then
    new.published_at = now();
  end if;
  new.search_text = lower(concat_ws(' ', new.title, new.product_type, array_to_string(new.tags, ' '),
    regexp_replace(new.description_html, '<[^>]+>', ' ', 'g')));
  return new;
end $$;
create trigger products_before_write before insert or update on public.products
  for each row execute function public.products_before_write();

create table public.product_variants (
  id                     uuid primary key default gen_random_uuid(),
  product_id             uuid not null references public.products (id) on delete cascade,
  title                  text not null default 'Default',
  option_values          text[] not null default '{}',
  sku                    text,
  price_cents            integer not null check (price_cents >= 0),
  compare_at_price_cents integer check (compare_at_price_cents is null or compare_at_price_cents >= 0),
  -- May go negative only when allow_backorder is on, or when a late payment oversells.
  stock_on_hand          integer not null default 0,
  stock_reserved         integer not null default 0 check (stock_reserved >= 0),
  track_inventory        boolean not null default true,
  allow_backorder        boolean not null default false,
  weight_grams           integer not null default 0 check (weight_grams >= 0),
  position               integer not null default 0,
  shopify_id             text unique,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (product_id, option_values)
);
create index product_variants_product_idx on public.product_variants (product_id, position);
create unique index product_variants_sku_idx on public.product_variants (sku) where sku is not null and sku <> '';
create trigger product_variants_updated before update on public.product_variants
  for each row execute function public.set_updated_at();

-- Units a shopper can still buy. 9999 stands for "not limited".
create function public.available_units(v public.product_variants) returns integer
language sql immutable set search_path = '' as $$
  select case when not v.track_inventory or v.allow_backorder then 9999
              else greatest(v.stock_on_hand - v.stock_reserved, 0) end;
$$;

create table public.product_images (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  -- Path inside the "media" bucket, or an absolute URL.
  path       text not null,
  alt        text not null default '',
  width      integer,
  height     integer,
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, position);
create index product_images_variant_idx on public.product_images (variant_id);

create table public.collections (
  id               uuid primary key default gen_random_uuid(),
  handle           text not null unique check (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null,
  description_html text not null default '',
  image_path       text,
  is_published     boolean not null default true,
  position         integer not null default 0,
  seo_title        text,
  seo_description  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger collections_updated before update on public.collections
  for each row execute function public.set_updated_at();

create table public.collection_products (
  collection_id uuid not null references public.collections (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete cascade,
  position      integer not null default 0,
  primary key (collection_id, product_id)
);
create index collection_products_product_idx on public.collection_products (product_id);

-- ---------------------------------------------------------------- stock ledger
create table public.inventory_movements (
  id          bigint generated always as identity primary key,
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  delta       integer not null,
  stock_after integer not null,
  reason      text not null check (reason in ('received', 'correction', 'damaged', 'sale', 'restock', 'import')),
  note        text,
  order_id    uuid,
  actor_id    uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index inventory_movements_variant_idx on public.inventory_movements (variant_id, created_at desc);

-- The only way staff change stock: every change leaves a ledger row.
create function public.adjust_stock(
  p_variant_id uuid, p_mode text, p_quantity integer,
  p_reason text default 'correction', p_note text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_before integer;
  v_after  integer;
begin
  perform public.assert_staff();
  if p_mode not in ('set', 'delta') then
    raise exception 'p_mode must be set or delta';
  end if;
  select stock_on_hand into v_before from public.product_variants where id = p_variant_id for update;
  if not found then
    raise exception 'Variant not found' using errcode = 'P0002';
  end if;
  v_after := case when p_mode = 'set' then p_quantity else v_before + p_quantity end;
  if v_after = v_before then
    return v_after;
  end if;
  update public.product_variants set stock_on_hand = v_after where id = p_variant_id;
  insert into public.inventory_movements (variant_id, delta, stock_after, reason, note, actor_id)
  values (p_variant_id, v_after - v_before, v_after, p_reason, p_note, (select auth.uid()));
  return v_after;
end $$;

-- ---------------------------------------------------------------- storefront view
create view public.storefront_products with (security_invoker = true) as
select p.id, p.handle, p.title, p.product_type, p.tags, p.is_featured, p.published_at, p.search_text,
       v.price_min_cents, v.price_max_cents, v.compare_at_price_cents, v.variant_count,
       v.units_available, v.units_available > 0 as in_stock,
       v.compare_at_price_cents is not null as on_sale,
       v.default_variant_id,
       img.paths[1] as image_path, img.alts[1] as image_alt, img.paths[2] as hover_image_path,
       coalesce(c.handles, '{}') as collection_handles
from public.products p
join lateral (
  select min(pv.price_cents) as price_min_cents,
         max(pv.price_cents) as price_max_cents,
         max(pv.compare_at_price_cents) filter (where pv.compare_at_price_cents > pv.price_cents) as compare_at_price_cents,
         count(*)::integer as variant_count,
         least(sum(public.available_units(pv)), 9999)::integer as units_available,
         (array_agg(pv.id order by pv.position))[1] as default_variant_id
  from public.product_variants pv where pv.product_id = p.id
) v on v.variant_count > 0
left join lateral (
  select array_agg(i.path order by i.position) as paths, array_agg(i.alt order by i.position) as alts
  from public.product_images i where i.product_id = p.id
) img on true
left join lateral (
  select array_agg(col.handle) as handles
  from public.collection_products cp join public.collections col on col.id = cp.collection_id
  where cp.product_id = p.id and col.is_published
) c on true
where p.status = 'active' and p.published_at <= now();
