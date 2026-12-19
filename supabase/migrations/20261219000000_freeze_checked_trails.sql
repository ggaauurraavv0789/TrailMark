-- Once a trail is being checked or is checked, its maker cannot change it.
-- Changing names, stops or inside media after that would change what the checker confirmed. To change it, share a new trail.
drop policy "edit your own trail" on public.trails;
create policy "edit your own trail while new" on public.trails for update to authenticated
  using (owner = auth.uid() and status = 'new') with check (owner = auth.uid() and status = 'new');
