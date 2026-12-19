-- =====================================================================
-- HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ - Initial schema
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- Enums ----------
create type public.user_role as enum ('super_admin', 'admin', 'staff', 'customer');
create type public.stock_status as enum ('in_stock', 'low_stock', 'out_of_stock');
create type public.order_status as enum ('pending_payment', 'paid_processing', 'completed', 'cancelled', 'refunded');

-- ---------- Tables ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  icon text,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories (id) on delete set null,
  name text not null,
  slug text not null unique,
  short_description text,
  description text,
  thumbnail_url text,
  badge text,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category_id);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  original_price numeric(14, 0) not null check (original_price >= 0),
  sale_price numeric(14, 0) not null check (sale_price >= 0),
  warranty_policy text,
  stock_status public.stock_status not null default 'in_stock',
  sort_order int not null default 0
);
create index variants_product_idx on public.product_variants (product_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  ticket_code text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text,
  total_amount numeric(14, 0) not null check (total_amount >= 0),
  status public.order_status not null default 'pending_payment',
  payment_method text not null default 'vietqr',
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_email_idx on public.orders (lower(customer_email));

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_name_snapshot text not null,
  variant_name_snapshot text not null,
  unit_price numeric(14, 0) not null,
  quantity int not null check (quantity > 0)
);
create index order_items_order_idx on public.order_items (order_id);

create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  quote_code text not null unique,
  title text,
  customer_name text not null,
  customer_contact text,
  items_json jsonb not null default '[]'::jsonb,
  total_amount numeric(14, 0) not null default 0,
  discount_amount numeric(14, 0) not null default 0,
  note text,
  valid_until date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id text,
  actor_source text not null check (actor_source in ('web_admin', 'telegram')),
  action text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

-- ---------- Helper functions ----------
create or replace function public.current_role_name()
returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.has_role(roles public.user_role[])
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = any (roles) from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------- Auto-create profile on signup ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent users from escalating their own role through the API.
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.has_role(array['super_admin']::public.user_role[]) then
    raise exception 'Only super_admin can change roles';
  end if;
  return new;
end $$;

create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.quotations enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_logs enable row level security;

-- profiles
create policy "profiles: read own or staff+" on public.profiles for select
  using (id = auth.uid() or public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "profiles: update own (role guarded by trigger)" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: super_admin manage" on public.profiles for all
  using (public.has_role(array['super_admin']::public.user_role[]))
  with check (public.has_role(array['super_admin']::public.user_role[]));

-- catalog: public read, admin+ write (delete only admin+, staff cannot)
create policy "categories: public read" on public.categories for select using (is_active or public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "categories: admin write" on public.categories for all
  using (public.has_role(array['super_admin','admin']::public.user_role[]))
  with check (public.has_role(array['super_admin','admin']::public.user_role[]));

create policy "products: public read" on public.products for select using (is_active or public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "products: admin write" on public.products for all
  using (public.has_role(array['super_admin','admin']::public.user_role[]))
  with check (public.has_role(array['super_admin','admin']::public.user_role[]));

create policy "variants: public read" on public.product_variants for select using (true);
create policy "variants: admin write" on public.product_variants for all
  using (public.has_role(array['super_admin','admin']::public.user_role[]))
  with check (public.has_role(array['super_admin','admin']::public.user_role[]));

-- orders: customers read their own; staff+ read/update. Creation goes through server API (service role).
create policy "orders: read own" on public.orders for select using (user_id = auth.uid());
create policy "orders: staff read" on public.orders for select
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "orders: staff update" on public.orders for update
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]))
  with check (public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "orders: admin delete" on public.orders for delete
  using (public.has_role(array['super_admin','admin']::public.user_role[]));

create policy "order_items: read own" on public.order_items for select
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "order_items: staff read" on public.order_items for select
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]));

-- quotations: staff+ create/read/update, admin+ delete
create policy "quotations: staff read" on public.quotations for select
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "quotations: staff insert" on public.quotations for insert
  with check (public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "quotations: staff update" on public.quotations for update
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "quotations: admin delete" on public.quotations for delete
  using (public.has_role(array['super_admin','admin']::public.user_role[]));

-- app_settings: only super_admin writes; keys prefixed public_ are readable by everyone
create policy "settings: public keys read" on public.app_settings for select using (key like 'public\_%');
create policy "settings: staff read" on public.app_settings for select
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "settings: super_admin write" on public.app_settings for all
  using (public.has_role(array['super_admin']::public.user_role[]))
  with check (public.has_role(array['super_admin']::public.user_role[]));

-- audit_logs: staff+ read; writes come from server (service role) or admin+
create policy "audit: staff read" on public.audit_logs for select
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]));
create policy "audit: staff insert" on public.audit_logs for insert
  with check (public.has_role(array['super_admin','admin','staff']::public.user_role[]));

-- ---------- Storage: product images ----------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "product-images: public read" on storage.objects for select
  using (bucket_id = 'product-images');
create policy "product-images: admin write" on storage.objects for insert
  with check (bucket_id = 'product-images' and public.has_role(array['super_admin','admin']::public.user_role[]));
create policy "product-images: admin update" on storage.objects for update
  using (bucket_id = 'product-images' and public.has_role(array['super_admin','admin']::public.user_role[]));
create policy "product-images: admin delete" on storage.objects for delete
  using (bucket_id = 'product-images' and public.has_role(array['super_admin','admin']::public.user_role[]));

-- ---------- Default settings ----------
insert into public.app_settings (key, value) values
  ('vietqr', '{"bank_id":"MB","account_no":"0000000000","account_name":"TEN CHU TAI KHOAN"}'),
  ('company', '{"name":"HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ","zalo":"0764894250","zalo_url":"https://zalo.me/0764894250","address":"","website":""}')
on conflict (key) do nothing;
