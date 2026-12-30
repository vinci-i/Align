-- Apply once in Supabase before deploying. Legacy thoughts stay read-only in the new UI.
begin;
create table public.align_entries (
 id uuid primary key,
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(),
 kind text not null check(kind in ('Draft','Notice','Reframe')),
 original text not null check(length(trim(original)) > 0),
 pattern_name text not null default '',
 pattern_id text,
 reframe text not null default '',
 underneath text,
 familiarity text,
 check(kind <> 'Reframe' or length(trim(reframe)) > 0)
);
-- Text keys also support earlier notebook IDs. Sessions are append-only.
create table public.align_practice_sessions (
 id uuid primary key,
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 entry_id text not null,
 created_at timestamptz not null default now(),
 exercise text not null,
 answer text not null check(length(trim(answer)) > 0),
 followup text
);
create index on public.align_entries(user_id,created_at desc);
create index on public.align_practice_sessions(user_id,created_at desc);
alter table public.align_entries enable row level security;
alter table public.align_practice_sessions enable row level security;
revoke all on public.align_entries, public.align_practice_sessions from public, anon, authenticated;
grant select,insert on public.align_entries, public.align_practice_sessions to authenticated;
grant update(kind,original,pattern_name,pattern_id,reframe,underneath,familiarity) on public.align_entries to authenticated;
create policy read_entries on public.align_entries for select to authenticated using(user_id=auth.uid());
create policy add_entries on public.align_entries for insert to authenticated with check(user_id=auth.uid());
create policy finish_drafts on public.align_entries for update to authenticated using(user_id=auth.uid() and kind='Draft') with check(user_id=auth.uid());
create policy read_attempts on public.align_practice_sessions for select to authenticated using(user_id=auth.uid());
create policy add_attempts on public.align_practice_sessions for insert to authenticated with check(user_id=auth.uid() and (
 exists(select 1 from public.align_entries e where e.user_id=auth.uid() and e.id::text=entry_id and e.kind<>'Draft')
 or exists(select 1 from public.align_thoughts t where t.user_id=auth.uid() and t.id::text=entry_id)
));
commit;

-- Incremental changes for accounts and pattern notes. Use only in a dedicated Align auth project.
begin;
alter table public.align_entries add column if not exists notes jsonb not null default '{}';
grant update(notes) on public.align_entries to authenticated;
create or replace function public.delete_my_align_account() returns void
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign in required'; end if;
  delete from public.align_practice_sessions where user_id=owner_id;
  delete from public.align_entries where user_id=owner_id;
  delete from public.align_thoughts where user_id=owner_id;
  delete from public.align_profiles where user_id=owner_id;
  delete from auth.users where id=owner_id;
  if not found then raise exception 'Account unavailable'; end if;
end;
$$;
revoke all on function public.delete_my_align_account() from public, anon;
grant execute on function public.delete_my_align_account() to authenticated;
commit;
