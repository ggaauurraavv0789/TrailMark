-- A maker may add, replace or remove their trail's photos and clips only while the trail is new.
-- Once it is being checked or is checked, the files are frozen too, like the trail itself.
drop policy "owner uploads trail media" on storage.objects;
drop policy "owner removes trail media" on storage.objects;
create policy "owner adds media to a new trail" on storage.objects for insert to authenticated
  with check (bucket_id = 'trail-media' and exists (select 1 from public.trails t where t.id = (storage.foldername(name))[1] and t.owner = auth.uid() and t.status = 'new'));
create policy "owner replaces media of a new trail" on storage.objects for update to authenticated
  using (bucket_id = 'trail-media' and exists (select 1 from public.trails t where t.id = (storage.foldername(name))[1] and t.owner = auth.uid() and t.status = 'new'))
  with check (bucket_id = 'trail-media' and exists (select 1 from public.trails t where t.id = (storage.foldername(name))[1] and t.owner = auth.uid() and t.status = 'new'));
create policy "owner removes media of a new trail" on storage.objects for delete to authenticated
  using (bucket_id = 'trail-media' and exists (select 1 from public.trails t where t.id = (storage.foldername(name))[1] and t.owner = auth.uid() and t.status = 'new'));
