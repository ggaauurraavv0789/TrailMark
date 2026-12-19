-- An uploaded trail, its photos and its clip can be read only by its maker and the people the server picked to check it.

-- Was the signed-in person picked to check this trail? A check that ran out of time no longer counts.
-- It runs with the owner's rights so the rule on trails does not go round in a circle with the rule on check_assignments.
create function public.is_checker_of(p_trail text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.check_assignments c
                 where c.trail_id = p_trail and c.checker = auth.uid() and c.state <> 'expired')
$$;
revoke all on function public.is_checker_of(text) from public, anon, authenticated;
grant execute on function public.is_checker_of(text) to authenticated;

drop policy "signed-in riders read shared trails" on public.trails;
create policy "maker and checker read a trail" on public.trails for select to authenticated
  using (owner = auth.uid() or public.is_checker_of(id));

-- A file can be read by whoever can read its trail (the rule above decides).
drop policy "riders read trail media" on storage.objects;
create policy "maker and checker read trail media" on storage.objects for select to authenticated
  using (bucket_id = 'trail-media' and exists (select 1 from public.trails t where t.id = (storage.foldername(name))[1]));
