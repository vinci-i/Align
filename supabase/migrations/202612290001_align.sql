create table public.align_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  onboarded boolean not null default false
);
create table public.align_thoughts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  original text not null,
  pattern_id text not null,
  pattern_name text not null,
  reframe text not null,
  created_at timestamptz not null default now()
);
create index align_history on public.align_thoughts(user_id, created_at desc);
alter table public.align_profiles enable row level security;
alter table public.align_thoughts enable row level security;
revoke all on public.align_profiles, public.align_thoughts from public, anon, authenticated;
grant select, insert, update on public.align_profiles to authenticated;
grant select, insert on public.align_thoughts to authenticated;
create policy own_profile on public.align_profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_thoughts on public.align_thoughts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
