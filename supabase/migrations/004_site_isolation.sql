-- 004: Isolate user accounts per storefront site_slug ('main' vs partner slug e.g. 'duybeostore')
alter table public.profiles
  add column if not exists site_slug text not null default 'main';

create index if not exists profiles_site_idx on public.profiles (site_slug);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, site_slug)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(nullif(new.raw_user_meta_data ->> 'site_slug', ''), 'main')
  )
  on conflict (id) do nothing;
  return new;
end $$;
