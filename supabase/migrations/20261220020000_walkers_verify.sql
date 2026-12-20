-- Any signed-in walker who is not the maker can verify a new trail by walking it (verify-walk function).
-- To undo: drop the three functions, the verifications table and the two new trails columns.

-- A scrambled mark of the phone the trail was made on, different for each trail. It shows that a walker uses another phone.
alter table public.trails add column maker_phone text check (maker_phone ~ '^[0-9a-f]{16}$');
-- Who recorded it: a label only. It never changes a check or points.
alter table public.trails add column source_tag text check (source_tag in ('store-seeded', 'guard-pinned', 'rider'));
grant update (maker_phone, source_tag) on public.trails to authenticated;

-- Kept apart from trails, so deleting a trail does not reset the limits. Only server functions read it.
create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  trail_id text not null,
  maker uuid not null references auth.users (id) on delete cascade,
  checker uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index verifications_checker on public.verifications (checker, at);
alter table public.verifications enable row level security;
revoke all on public.verifications from public, anon, authenticated;
grant select, insert on public.verifications to service_role;

-- 'yes', or why this person's walk cannot count on this trail now.
create function public.verify_state(p_trail text, p_user uuid, p_phone text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare t public.trails;
begin
  select * into t from public.trails where id = p_trail;
  if t.id is null then return 'missing'; end if;
  if t.owner = p_user then return 'own'; end if;
  if t.status = 'checked' then return 'checked'; end if;
  if t.status = 'checking' and exists (select 1 from public.check_assignments c where c.trail_id = t.id and c.state = 'open' and c.expires_at >= now()) then return 'busy'; end if;
  if t.maker_phone is null or p_phone is null or p_phone !~ '^[0-9a-f]{16}$' then return 'no_phone'; end if;
  if t.maker_phone = p_phone then return 'same_phone'; end if;
  if exists (select 1 from public.verifications v where v.at > now() - interval '7 days' and ((v.maker = t.owner and v.checker = p_user) or (v.maker = p_user and v.checker = t.owner)))
    or exists (select 1 from public.check_assignments c join public.trails x on x.id = c.trail_id where c.state = 'passed' and c.done_at > now() - interval '7 days'
               and ((x.owner = t.owner and c.checker = p_user) or (x.owner = p_user and c.checker = t.owner))) then return 'pair_limit'; end if;
  if (select count(*) from public.verifications v where v.checker = p_user and v.at > now() - interval '24 hours') >= 3 then return 'day_limit'; end if;
  return 'yes';
end $$;

-- The app asks this before it says "This walk counts as a check". It answers only for the person who asks.
create function public.can_verify(p_trail text, p_phone text) returns text
language sql stable security definer set search_path = '' as $$ select case when auth.uid() is null then 'signed_out' else public.verify_state(p_trail, auth.uid(), p_phone) end $$;

-- A walk that passed. One at a time, and everything is looked at again, so two phones at the same moment cannot pass a limit.
create function public.record_verification(p_trail text, p_user uuid, p_phone text, p_pay boolean, p_result jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trails; s text; a uuid;
begin
  perform pg_advisory_xact_lock(hashtext('trailmark-verify'));
  select * into t from public.trails where id = p_trail for update;
  perform public.expire_checks();
  s := public.verify_state(p_trail, p_user, p_phone);
  if s <> 'yes' then return s; end if;
  insert into public.verifications (trail_id, maker, checker) values (t.id, t.owner, p_user);
  insert into public.check_assignments (trail_id, checker, state, result, done_at) values (t.id, p_user, 'passed', p_result, now()) returning id into a;
  if p_pay then
    insert into public.points_ledger (user_id, amount, state, reason, trail_id, assignment_id, settled_at) values
      (t.owner, 10, 'released', 'trail_checked', t.id, a, now()), (p_user, 5, 'released', 'did_check', t.id, a, now());
  end if;
  update public.trails set status = 'checked' where id = t.id;
  return 'yes';
end $$;

revoke all on function public.verify_state(text, uuid, text), public.can_verify(text, text), public.record_verification(text, uuid, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.can_verify(text, text) to authenticated;
grant execute on function public.verify_state(text, uuid, text), public.record_verification(text, uuid, text, boolean, jsonb) to service_role;
