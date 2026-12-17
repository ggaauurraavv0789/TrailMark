-- TRAILMARK server: shared trails, second-person checks, points, reports, gates.
-- Rules: riders read and share trails; only server functions (service_role) choose checkers,
-- record check results, change a trail's status or write points. Gate secrets are never readable by riders.

-- People -----------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  can_check boolean not null default false,          -- willing to be picked as a second person
  home_place text check (char_length(home_place) <= 60),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "create own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "edit own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Trails -----------------------------------------------------------------------------------------
create table public.trails (
  id text primary key check (char_length(id) between 8 and 64),
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  place text not null check (char_length(place) between 1 and 60),
  gate text not null check (char_length(gate) between 1 and 60),
  tower text not null check (char_length(tower) between 1 and 60),
  line jsonb not null check (jsonb_typeof(line) = 'array' and jsonb_array_length(line) between 2 and 5000),
  stops jsonb not null default '[]',
  inside jsonb not null default '[]',
  proof jsonb,
  status text not null default 'new' check (status in ('new', 'checking', 'checked')),
  gate_code_ok boolean,                               -- set only by the gate-verify function
  created_at timestamptz not null default now()
);
alter table public.trails enable row level security;
create policy "signed-in riders read shared trails" on public.trails for select to authenticated using (true);
create policy "share your own trail" on public.trails for insert to authenticated with check (owner = auth.uid() and status = 'new' and gate_code_ok is null);
create policy "edit your own trail" on public.trails for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "delete your own trail" on public.trails for delete to authenticated using (owner = auth.uid());
-- Riders may only change names, photos and the inside clip. The path, proof, status and gate result are server-only.
revoke update on public.trails from authenticated;
grant update (place, gate, tower, stops, inside) on public.trails to authenticated;

-- Checks and points (server functions only write these) -----------------------------------------
create table public.check_assignments (
  id uuid primary key default gen_random_uuid(),
  trail_id text not null references public.trails (id) on delete cascade,
  checker uuid not null references auth.users (id) on delete cascade,
  state text not null default 'open' check (state in ('open', 'passed', 'failed', 'expired')),
  result jsonb,
  assigned_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '48 hours',
  done_at timestamptz
);
create unique index one_open_check_per_trail on public.check_assignments (trail_id) where state = 'open';
alter table public.check_assignments enable row level security;
create policy "checker and maker see the assignment" on public.check_assignments for select to authenticated
  using (checker = auth.uid() or exists (select 1 from public.trails t where t.id = trail_id and t.owner = auth.uid()));

create table public.points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null check (amount > 0),
  state text not null check (state in ('locked', 'released', 'cancelled')),
  reason text not null check (reason in ('trail_checked', 'did_check')),
  trail_id text references public.trails (id) on delete set null,
  assignment_id uuid references public.check_assignments (id) on delete set null,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
alter table public.points_ledger enable row level security;
create policy "see your own points" on public.points_ledger for select to authenticated using (user_id = auth.uid());

create view public.my_points with (security_invoker = true) as
  select coalesce(sum(amount) filter (where state = 'released'), 0)::int as released,
         coalesce(sum(amount) filter (where state = 'locked'), 0)::int as locked
  from public.points_ledger where user_id = auth.uid();

-- Reports: fixed choices only, about the path, never a home or a person ------------------------
create table public.reports (
  id text primary key check (char_length(id) between 8 and 64),
  trail_id text not null references public.trails (id) on delete cascade,
  kind text not null check (kind in ('closed', 'hazard')),
  what text not null check ((kind = 'closed' and what in ('gate-locked', 'construction', 'blocked', 'no-entry'))
                         or (kind = 'hazard' and what in ('pit', 'dog', 'dark', 'slippery', 'steps'))),
  at_m integer not null check (at_m >= 0),
  pos jsonb not null,
  by uuid not null references auth.users (id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy "read reports" on public.reports for select to authenticated using (true);
create policy "report as yourself" on public.reports for insert to authenticated with check (by = auth.uid());

create table public.report_answers (
  report_id text not null references public.reports (id) on delete cascade,
  by uuid not null references auth.users (id) on delete cascade default auth.uid(),
  yes boolean not null,
  at timestamptz not null default now(),
  primary key (report_id, by)
);
alter table public.report_answers enable row level security;
create policy "read answers" on public.report_answers for select to authenticated using (true);
create policy "answer someone else's report" on public.report_answers for insert to authenticated
  with check (by = auth.uid() and not exists (select 1 from public.reports r where r.id = report_id and r.by = auth.uid()));

-- Gates: the secret is readable only by server functions ----------------------------------------
create table public.gates (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  place text not null check (char_length(place) between 1 and 60),
  gate text not null check (char_length(gate) between 1 and 60),
  secret text not null,
  created_at timestamptz not null default now()
);
alter table public.gates enable row level security;
create policy "see gates" on public.gates for select to authenticated using (true);
revoke select on public.gates from authenticated, anon;
grant select (id, owner, place, gate, created_at) on public.gates to authenticated;

-- AI clip advice (written by the clip-check function only) -------------------------------------
create table public.clip_checks (
  id uuid primary key default gen_random_uuid(),
  trail_id text not null references public.trails (id) on delete cascade,
  asked_by uuid not null references auth.users (id) on delete cascade,
  answer text not null check (answer in ('yes', 'no', 'not_sure')),
  reason text check (char_length(reason) <= 300),
  model text not null,
  created_at timestamptz not null default now()
);
alter table public.clip_checks enable row level security;
create policy "maker and asker see clip advice" on public.clip_checks for select to authenticated
  using (asked_by = auth.uid() or exists (select 1 from public.trails t where t.id = trail_id and t.owner = auth.uid()));

-- Server-only functions -------------------------------------------------------------------------
-- Points: the maker's are locked when a checker is chosen and released only when the check passes.
create function public.pick_checker(p_trail text) returns uuid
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
  insert into public.points_ledger (user_id, amount, state, reason, trail_id, assignment_id) values (t.owner, 10, 'locked', 'trail_checked', t.id, a);
  update public.trails set status = 'checking' where id = t.id;
  return who;
end $$;

create function public.record_check(p_assignment uuid, p_ok boolean, p_result jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare c public.check_assignments;
begin
  select * into c from public.check_assignments where id = p_assignment for update;
  if c is null then raise exception 'no such assignment'; end if;
  if c.state <> 'open' then raise exception 'assignment is %', c.state; end if;
  if c.expires_at < now() then perform public.expire_checks(); raise exception 'assignment expired'; end if;
  update public.check_assignments set state = case when p_ok then 'passed' else 'failed' end, result = p_result, done_at = now() where id = c.id;
  update public.points_ledger set state = case when p_ok then 'released' else 'cancelled' end, settled_at = now()
   where assignment_id = c.id and reason = 'trail_checked' and state = 'locked';
  -- The checker earns points for an honest walk either way, so there is no reason to fake a result.
  insert into public.points_ledger (user_id, amount, state, reason, trail_id, assignment_id, settled_at) values (c.checker, 5, 'released', 'did_check', c.trail_id, c.id, now());
  update public.trails set status = case when p_ok then 'checked' else 'new' end where id = c.trail_id;
  return case when p_ok then 'passed' else 'failed' end;
end $$;

create function public.expire_checks() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with x as (update public.check_assignments set state = 'expired', done_at = now() where state = 'open' and expires_at < now() returning id, trail_id)
  , p as (update public.points_ledger set state = 'cancelled', settled_at = now() where assignment_id in (select id from x) and state = 'locked')
  , t as (update public.trails set status = 'new' where id in (select trail_id from x) and status = 'checking')
  select count(*) into n from x;
  return n;
end $$;

create function public.set_gate_result(p_trail text, p_ok boolean) returns void
language sql security definer set search_path = public as $$ update public.trails set gate_code_ok = p_ok where id = p_trail $$;

revoke all on function public.pick_checker(text), public.record_check(uuid, boolean, jsonb), public.expire_checks(), public.set_gate_result(text, boolean) from public, anon, authenticated;
grant execute on function public.pick_checker(text), public.record_check(uuid, boolean, jsonb), public.expire_checks(), public.set_gate_result(text, boolean) to service_role;

-- Photos and clips --------------------------------------------------------------------------------
-- Files live at trail-media/<trail id>/<media id>. The trail's owner uploads; signed-in riders read.
insert into storage.buckets (id, name, public) values ('trail-media', 'trail-media', false) on conflict (id) do nothing;
create policy "owner uploads trail media" on storage.objects for insert to authenticated
  with check (bucket_id = 'trail-media' and exists (select 1 from public.trails t where t.id = (storage.foldername(name))[1] and t.owner = auth.uid()));
create policy "riders read trail media" on storage.objects for select to authenticated using (bucket_id = 'trail-media');
create policy "owner removes trail media" on storage.objects for delete to authenticated
  using (bucket_id = 'trail-media' and exists (select 1 from public.trails t where t.id = (storage.foldername(name))[1] and t.owner = auth.uid()));
