-- 003: Per-product markup overrides for partners (0-100%)
alter table public.partners
  add column if not exists product_markups jsonb not null default '{}'::jsonb;
