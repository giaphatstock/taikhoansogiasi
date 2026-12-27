-- 005_perf.sql: indexes, RLS initplan fixes ((select ...) wrapping), dashboard stats RPC.

-- ---------- Indexes ----------
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists order_items_product_idx on public.order_items (product_id);
create index if not exists order_items_variant_idx on public.order_items (variant_id);
create index if not exists quotations_created_by_idx on public.quotations (created_by);
create index if not exists quotations_created_idx on public.quotations (created_at desc);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);

-- ---------- RLS: wrap auth.uid()/has_role() in (select ...) so they are evaluated once per statement ----------
-- Policy names and permission logic are unchanged.

-- profiles
alter policy "profiles: read own or staff+" on public.profiles
  using (id = (select auth.uid()) or (select public.has_role(array['super_admin','admin','staff']::public.user_role[])));
alter policy "profiles: update own (role guarded by trigger)" on public.profiles
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter policy "profiles: super_admin manage" on public.profiles
  using ((select public.has_role(array['super_admin']::public.user_role[])))
  with check ((select public.has_role(array['super_admin']::public.user_role[])));

-- categories
alter policy "categories: public read" on public.categories
  using (is_active or (select public.has_role(array['super_admin','admin','staff']::public.user_role[])));
alter policy "categories: admin write" on public.categories
  using ((select public.has_role(array['super_admin','admin']::public.user_role[])))
  with check ((select public.has_role(array['super_admin','admin']::public.user_role[])));

-- products
alter policy "products: public read" on public.products
  using (is_active or (select public.has_role(array['super_admin','admin','staff']::public.user_role[])));
alter policy "products: admin write" on public.products
  using ((select public.has_role(array['super_admin','admin']::public.user_role[])))
  with check ((select public.has_role(array['super_admin','admin']::public.user_role[])));

-- product_variants (write policy only; read policy is `using (true)`)
alter policy "variants: admin write" on public.product_variants
  using ((select public.has_role(array['super_admin','admin']::public.user_role[])))
  with check ((select public.has_role(array['super_admin','admin']::public.user_role[])));

-- orders
alter policy "orders: read own" on public.orders
  using (user_id = (select auth.uid()));
alter policy "orders: staff read" on public.orders
  using ((select public.has_role(array['super_admin','admin','staff']::public.user_role[])));
alter policy "orders: staff update" on public.orders
  using ((select public.has_role(array['super_admin','admin','staff']::public.user_role[])))
  with check ((select public.has_role(array['super_admin','admin','staff']::public.user_role[])));
alter policy "orders: admin delete" on public.orders
  using ((select public.has_role(array['super_admin','admin']::public.user_role[])));

-- order_items
alter policy "order_items: read own" on public.order_items
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
alter policy "order_items: staff read" on public.order_items
  using ((select public.has_role(array['super_admin','admin','staff']::public.user_role[])));

-- partners
alter policy "partners: public read active" on public.partners
  using (is_active or user_id = (select auth.uid()) or (select public.has_role(array['super_admin','admin','staff']::public.user_role[])));
alter policy "partners: owner update own" on public.partners
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "partners: admin manage" on public.partners
  using ((select public.has_role(array['super_admin','admin']::public.user_role[])))
  with check ((select public.has_role(array['super_admin','admin']::public.user_role[])));

-- payout_requests
alter policy "payouts: partner read own" on public.payout_requests
  using (exists (select 1 from public.partners p where p.id = partner_id and p.user_id = (select auth.uid())));
alter policy "payouts: staff read" on public.payout_requests
  using ((select public.has_role(array['super_admin','admin','staff']::public.user_role[])));
alter policy "payouts: admin manage" on public.payout_requests
  using ((select public.has_role(array['super_admin','admin']::public.user_role[])))
  with check ((select public.has_role(array['super_admin','admin']::public.user_role[])));

-- ---------- Dashboard stats (service_role only) ----------
create or replace function public.admin_dashboard_stats()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'revenue', coalesce(sum(total_amount) filter (where status in ('completed', 'paid_processing')), 0),
    'pending', count(*) filter (where status = 'pending_payment'),
    'processing', count(*) filter (where status = 'paid_processing'),
    'completed', count(*) filter (where status = 'completed')
  )
  from public.orders;
$$;

revoke execute on function public.admin_dashboard_stats() from public, anon, authenticated;
grant execute on function public.admin_dashboard_stats() to service_role;
