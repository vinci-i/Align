begin;
create or replace function public.delete_align_entry(target_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then return false; end if;
  delete from public.align_entries where user_id=owner_id and id=target_id;
  if not found then
    delete from public.align_thoughts where user_id=owner_id and id=target_id;
    if not found then return false; end if;
  end if;
  delete from public.align_practice_sessions where user_id=owner_id and entry_id=target_id::text;
  return true;
end;
$$;
revoke all on function public.delete_align_entry(uuid) from public, anon;
grant execute on function public.delete_align_entry(uuid) to authenticated;
commit;
