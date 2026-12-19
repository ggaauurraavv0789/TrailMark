-- No points for a path that nearly matches one already shared, and none again after deleting and re-uploading.
-- The assign-checker function compares paths (the maths is in geo.js) and tells pick_checker whether to lock points.

-- Where each path starts, so the server can find paths near a new one quickly.
alter table public.trails
  add column start_lat double precision generated always as ((line -> 0 ->> 'lat')::double precision) stored,
  add column start_lng double precision generated always as ((line -> 0 ->> 'lng')::double precision) stored;
create index trails_start on public.trails (start_lat, start_lng);

-- Every path that passed a check, kept even if its trail is deleted. Server only: no rider can read or change it.
create table public.checked_paths (
  id uuid primary key default gen_random_uuid(),
  trail_id text not null,
  owner uuid not null,
  line jsonb not null,
  start_lat double precision not null,
  start_lng double precision not null,
  checked_at timestamptz not null default now()
);
create index checked_paths_start on public.checked_paths (start_lat, start_lng);
alter table public.checked_paths enable row level security;
revoke all on public.checked_paths from anon, authenticated;

-- pick_checker now takes p_pay: false means the check goes ahead but the maker earns nothing.
drop function public.pick_checker(text);
create function public.pick_checker(p_trail text, p_pay boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare t public.trails; who uuid; a uuid;
begin
  select * into t from public.trails where id = p_trail for update;
  if t is null then raise exception 'no such trail'; end if;
  if t.status <> 'new' then raise exception 'trail is %', t.status; end if;
  select p.id into who from public.profiles p
   where p.can_check and p.id <> t.owner
     and not exists (select 1 from public.check_assignments c where c.trail_id = t.id and c.checker = p.id)
     and not exists (select 1 from public.check_assignments c where c.checker = p.id and c.state = 'open')
   order by (p.home_place is not distinct from t.place) desc, random() limit 1;
  if who is null then return null; end if;
  insert into public.check_assignments (trail_id, checker) values (t.id, who) returning id into a;
  if p_pay then
    insert into public.points_ledger (user_id, amount, state, reason, trail_id, assignment_id) values (t.owner, 10, 'locked', 'trail_checked', t.id, a);
  end if;
  update public.trails set status = 'checking' where id = t.id;
  return who;
end $$;
revoke all on function public.pick_checker(text, boolean) from public, anon, authenticated;
grant execute on function public.pick_checker(text, boolean) to service_role;

-- A passed path is remembered, so the same path cannot earn again.
create function public.remember_checked_path() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'checked' and old.status is distinct from 'checked' then
    insert into public.checked_paths (trail_id, owner, line, start_lat, start_lng) values (new.id, new.owner, new.line, new.start_lat, new.start_lng);
  end if;
  return new;
end $$;
create trigger remember_checked_path after update of status on public.trails for each row execute function public.remember_checked_path();

-- Deleting a trail cancels points still waiting on it. Points already earned stay, and the path stays remembered.
create function public.cancel_points_of_deleted_trail() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.points_ledger set state = 'cancelled', settled_at = now() where trail_id = old.id and state = 'locked';
  return old;
end $$;
create trigger cancel_points_of_deleted_trail before delete on public.trails for each row execute function public.cancel_points_of_deleted_trail();
revoke all on function public.remember_checked_path(), public.cancel_points_of_deleted_trail() from public, anon, authenticated;
