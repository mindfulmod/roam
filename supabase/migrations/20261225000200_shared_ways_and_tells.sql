-- Tandem Roads: what a shared trip was missing from the newer features.
--
--   - Ways: how the group's route is travelled. A last night back in the first city before the
--     flight home, which moves go by night, where you rent a car, and how far a long trip is fixed.
--     They belong to the route, so they travel with it.
--   - Tells: what one of you chooses to tell the others about yourself. Food you can't have, the
--     hours you work, and whether you need step-free ways in or gentle days. Nothing is told unless
--     you say so, each on its own, and taking it back removes it from everyone's phone.
-- The app's side is in src/plan.js and src/tells.js; the reasons are in docs/trip-plan.md and
-- docs/group-ease.md.
--
-- Rules added here (tests: supabase/tests/99_tells.sql):
--   1. Travellers only, like the plan. Viewers never see any of it.
--   2. Ways are the group's, like the route: the last change stands. An older app that doesn't
--      know them leaves them as they are.
--   3. A tell is yours alone to add, change or remove. Leaving the trip removes it, and once the
--      trip is over nobody else gets it any more and the daily tidy-up deletes it.

-- ---------------------------------------------------------------------------------------------
-- Ways
-- ---------------------------------------------------------------------------------------------

-- Null until someone's phone has said, so a trip from before this keeps what each phone had.
alter table public.trip_routes add column ways jsonb;

-- { "back": true, "nights": ["a>b"], "wheels": ["naxos"], "firm": "quito" }, each one optional.
create function private.ways_ok(w jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if w is null or jsonb_typeof(w) <> 'object' or (w - 'back' - 'nights' - 'wheels' - 'firm') <> '{}'::jsonb then
    return false;
  end if;
  if w ? 'back' and jsonb_typeof(w -> 'back') <> 'boolean' then
    return false;
  end if;
  if w ? 'firm' and (jsonb_typeof(w -> 'firm') <> 'string' or (w ->> 'firm') !~ '^[a-z0-9-]{1,80}$') then
    return false;
  end if;
  if w ? 'nights' then
    if jsonb_typeof(w -> 'nights') <> 'array' or jsonb_array_length(w -> 'nights') > 40 then
      return false;
    end if;
    if exists (
      select 1 from jsonb_array_elements(w -> 'nights') x
      where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[a-z0-9-]{1,80}>[a-z0-9-]{1,80}$'
    ) then
      return false;
    end if;
  end if;
  if w ? 'wheels' then
    if jsonb_typeof(w -> 'wheels') <> 'array' or jsonb_array_length(w -> 'wheels') > 40 then
      return false;
    end if;
    if exists (
      select 1 from jsonb_array_elements(w -> 'wheels') x
      where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[a-z0-9-]{1,80}$'
    ) then
      return false;
    end if;
  end if;
  return true;
end;
$$;
alter table public.trip_routes add constraint trip_routes_ways check (ways is null or private.ways_ok(ways));

-- As before (20261128000400), and how the route is travelled in the same change.
alter function public.set_trip_route(uuid, jsonb, date) rename to set_trip_route_before_ways;
alter function public.set_trip_route_before_ways(uuid, jsonb, date) set schema private;
create function public.set_trip_route(
  p_trip uuid, p_cities jsonb, p_starts_on date default null, p_ways jsonb default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_rev bigint;
begin
  if p_ways is not null and not private.ways_ok(p_ways) then
    raise exception 'That is not a way to travel a route' using errcode = 'check_violation';
  end if;
  -- Checks who asks, and the cities.
  v_rev := private.set_trip_route_before_ways(p_trip, p_cities, p_starts_on);
  if p_ways is not null then
    update public.trip_routes r set ways = p_ways where r.trip_id = p_trip;
  end if;
  return v_rev;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Tells
-- ---------------------------------------------------------------------------------------------

-- { "dont": ["pork"], "allergic": ["peanut"], "pen": true }: the app's own words, never free text.
create function private.tell_food_ok(f jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(f) <> 'object' or (f - 'dont' - 'allergic' - 'pen') <> '{}'::jsonb
    or coalesce(jsonb_typeof(f -> 'dont'), '') <> 'array'
    or coalesce(jsonb_typeof(f -> 'allergic'), '') <> 'array'
    or coalesce(jsonb_typeof(f -> 'pen'), '') <> 'boolean' then
    return false;
  end if;
  return jsonb_array_length(f -> 'dont') <= 20 and jsonb_array_length(f -> 'allergic') <= 20
    and not exists (
      select 1 from jsonb_array_elements((f -> 'dont') || (f -> 'allergic')) x
      where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[a-z]{2,12}$'
    );
end;
$$;

-- { "2027-04-07": ["09:00", "17:00"] }: hours only, never what for or where.
create function private.tell_work_ok(w jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(w) <> 'object' or (select count(*) from jsonb_object_keys(w)) not between 1 and 120 then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_each(w) d
    where d.key !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
      or case
        when jsonb_typeof(d.value) <> 'array' then true
        when jsonb_array_length(d.value) <> 2 then true
        else exists (
          select 1 from jsonb_array_elements(d.value) t
          where jsonb_typeof(t) <> 'string' or (t #>> '{}') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        )
      end
  );
end;
$$;

create table public.trip_tells (
  trip_id uuid not null references public.trips (id) on delete cascade,
  account_id uuid not null references public.profiles (id) on delete cascade,
  -- Null is "not told". Each is turned on and off by itself.
  food jsonb,
  work jsonb,
  pace text,
  updated_at timestamptz not null default now(),
  primary key (trip_id, account_id),
  constraint trip_tells_food check (food is null or private.tell_food_ok(food)),
  constraint trip_tells_work check (work is null or private.tell_work_ok(work)),
  constraint trip_tells_pace check (pace is null or pace in ('chair', 'gentle'))
);
create index trip_tells_account on public.trip_tells (account_id);

create function private.guard_trip_tell() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.trip_id, new.account_id) is distinct from (old.trip_id, old.account_id) then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger guard_trip_tell before insert or update on public.trip_tells
  for each row execute function private.guard_trip_tell();

create function private.on_traveller_left_tell() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.trip_tells x where x.trip_id = old.trip_id and x.account_id = old.account_id;
  return old;
end;
$$;
create trigger on_traveller_left_tell after delete on public.trip_travellers
  for each row execute function private.on_traveller_left_tell();

create trigger bump_trip_plan after insert or update or delete on public.trip_tells
  for each row execute function private.bump_trip_plan();

alter table public.trip_tells enable row level security;
revoke all on public.trip_tells from anon, authenticated, public;
grant select, delete on public.trip_tells to authenticated;
grant insert (trip_id, account_id, food, work, pace) on public.trip_tells to authenticated;
grant update (food, work, pace) on public.trip_tells to authenticated;
-- Yours always; the others' only while the trip is still to come or going on.
create policy trip_tells_read on public.trip_tells for select to authenticated
  using (
    account_id = (select auth.uid())
    or (private.is_traveller(trip_id) and not private.trip_over(trip_id))
  );
create policy trip_tells_add on public.trip_tells for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_tells_change on public.trip_tells for update to authenticated
  using (account_id = (select auth.uid()) and private.is_traveller(trip_id))
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_tells_remove on public.trip_tells for delete to authenticated
  using (account_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- What the phones call
-- ---------------------------------------------------------------------------------------------

alter function public.trip_plan(uuid, bigint) rename to trip_plan_before_tells;
alter function public.trip_plan_before_tells(uuid, bigint) set schema private;
create function public.trip_plan(p_trip uuid, p_version bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v jsonb := private.trip_plan_before_tells(p_trip, p_version);
begin
  if v is null or v ? 'same' then
    return v;
  end if;
  return v || jsonb_build_object(
    'ways', (select r.ways from public.trip_routes r where r.trip_id = p_trip),
    'tells', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'who', x.account_id, 'food', x.food, 'work', x.work, 'pace', x.pace
      ) order by x.account_id), '[]'::jsonb)
      from public.trip_tells x
      where x.trip_id = p_trip and (x.food is not null or x.work is not null or x.pace is not null)
    )
  );
end;
$$;

alter function public.export_my_data() rename to export_my_data_before_tells;
alter function public.export_my_data_before_tells() set schema private;
create function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.export_my_data_before_tells() || jsonb_build_object(
    'what_you_told_a_trip', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', x.trip_id, 'food', x.food, 'work_hours', x.work, 'pace', x.pace
      ) order by x.updated_at), '[]'::jsonb)
      from public.trip_tells x where x.account_id = (select auth.uid())
    )
  );
$$;

-- The daily tidy-up as before (20261128000100), and what was told for a trip that is over.
alter function private.housekeeping() rename to housekeeping_before_tells;
create function private.housekeeping() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.housekeeping_before_tells();
  delete from public.trip_tells x where private.trip_over(x.trip_id);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Who may run what
-- ---------------------------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function
  private.set_trip_route_before_ways(uuid, jsonb, date),
  private.guard_trip_tell(),
  private.on_traveller_left_tell(),
  private.housekeeping(),
  private.housekeeping_before_tells()
from authenticated;
grant execute on function
  private.trip_plan_before_tells(uuid, bigint),
  private.export_my_data_before_tells(),
  private.tell_food_ok(jsonb),
  private.tell_work_ok(jsonb)
to authenticated;
grant execute on function
  public.set_trip_route(uuid, jsonb, date, jsonb),
  public.trip_plan(uuid, bigint),
  public.export_my_data()
to authenticated;
