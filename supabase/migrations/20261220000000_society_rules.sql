-- The society's rules from its notice board travel with a shared trail: gate, lift, curfew hour and how to register.
-- Like names and photos, the maker may change them only while the trail is new.
alter table public.trails
  add column rules jsonb check (rules is null or (jsonb_typeof(rules) = 'object' and char_length(rules::text) < 2000));
grant update (rules) on public.trails to authenticated;
