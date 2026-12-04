-- The catalogue: one row per product per shop, refreshed by the ingest job.
-- Unknown stays unknown: sizes_in_stock / in_stock are NULL when the shop
-- didn't say, never guessed.
create table if not exists catalog_products (
  id               text primary key,            -- '<domain>:<shopify id>', the same id the app uses
  source           text not null,               -- which ingest source wrote it ('shopify', later a feed)
  retailer_id      text not null,
  brand            text not null,
  handle           text not null,
  title            text not null,
  url              text not null,
  product_type     text,
  category         text not null,               -- the app's bucket (constants/catalog/categories.ts)
  wearable         boolean not null,            -- passes the app's clothing/shoes gate (no occult, homeware, kids…)
  gender           text check (gender in ('women', 'men')),
  image            text not null,
  images           jsonb not null default '[]'::jsonb,
  currency         text not null,
  price_minor      integer,
  was_price_minor  integer,
  color            text,
  sizes            jsonb not null default '[]'::jsonb,
  sizes_in_stock   jsonb,                       -- NULL = the shop didn't say
  in_stock         boolean,                     -- NULL = the shop didn't say
  shop_created_at  timestamptz,
  first_seen_at    timestamptz not null default now(),
  last_checked_at  timestamptz not null,
  delisted_at      timestamptz,                 -- set when a complete refresh no longer finds it
  search           tsvector generated always as (
                     to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(brand, '') || ' ' || coalesce(product_type, ''))
                   ) stored
);

create index if not exists catalog_products_search_idx on catalog_products using gin (search);
create index if not exists catalog_products_live_idx on catalog_products (wearable, delisted_at);
create index if not exists catalog_products_retailer_idx on catalog_products (retailer_id);
create index if not exists catalog_products_category_idx on catalog_products (category);

-- One row per shop per refresh, for knowing what happened and when.
create table if not exists ingest_runs (
  id           bigserial primary key,
  source       text not null,
  retailer_id  text not null,
  started_at   timestamptz not null,
  finished_at  timestamptz,
  status       text not null,                   -- running | complete | throttled | failed
  pages        integer not null default 0,
  products     integer not null default 0,
  delisted     integer not null default 0,
  error        text
);

create index if not exists ingest_runs_started_idx on ingest_runs (started_at desc);
