-- =====================================================================
-- 002: Partner / Reseller multi-storefront & affiliate payout system
-- =====================================================================

create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  slug text not null unique,
  brand_name text not null,
  zalo_phone text,
  zalo_url text,
  markup_percent numeric(5, 2) not null default 0 check (markup_percent >= 0 and markup_percent <= 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists partners_user_idx on public.partners (user_id);

create trigger partners_touch before update on public.partners
  for each row execute function public.touch_updated_at();

alter table public.orders
  add column if not exists partner_id uuid references public.partners (id) on delete set null,
  add column if not exists base_amount numeric(14, 0) not null default 0,
  add column if not exists commission_amount numeric(14, 0) not null default 0;

create index if not exists orders_partner_idx on public.orders (partner_id, created_at desc);

create table if not exists public.payout_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text not null unique,
  partner_id uuid not null references public.partners (id) on delete cascade,
  amount numeric(14, 0) not null check (amount > 0),
  bank_name text not null,
  account_no text not null,
  account_name text not null,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists payout_partner_idx on public.payout_requests (partner_id, created_at desc);

-- ---------- Row Level Security ----------
alter table public.partners enable row level security;
alter table public.payout_requests enable row level security;

create policy "partners: public read active" on public.partners for select
  using (is_active or user_id = auth.uid() or public.has_role(array['super_admin','admin','staff']::public.user_role[]));

create policy "partners: owner update own" on public.partners for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "partners: admin manage" on public.partners for all
  using (public.has_role(array['super_admin','admin']::public.user_role[]))
  with check (public.has_role(array['super_admin','admin']::public.user_role[]));

create policy "payouts: partner read own" on public.payout_requests for select
  using (exists (select 1 from public.partners p where p.id = partner_id and p.user_id = auth.uid()));

create policy "payouts: staff read" on public.payout_requests for select
  using (public.has_role(array['super_admin','admin','staff']::public.user_role[]));

create policy "payouts: admin manage" on public.payout_requests for all
  using (public.has_role(array['super_admin','admin']::public.user_role[]))
  with check (public.has_role(array['super_admin','admin']::public.user_role[]));

-- Seed default partner "duybeostore" so the second Vercel deployment works immediately
insert into public.partners (slug, brand_name, zalo_phone, zalo_url, markup_percent, is_active)
values ('duybeostore', 'DUY BÉO STORE', '0983026210', 'https://zalo.me/0983026210', 10, true)
on conflict (slug) do update set
  brand_name = excluded.brand_name,
  zalo_phone = excluded.zalo_phone,
  zalo_url = excluded.zalo_url;
