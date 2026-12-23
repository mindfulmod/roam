-- Tandem Roads: one shared day.
--
-- The group already shares its route (cities, days, start). This adds what each day holds, so
-- everyone opens the same Today:
--   - Days: the stops of one day in a city, in order, each with a time or none.
--   - Stays: where the group sleeps in each city, once one of you chooses to share it.
--   - Bookings: a time, and who is coming (nobody named means everyone).
-- The app's side is in src/dayplan.js; the reasons are in docs/trip-plan.md.
--
-- Rules added here (tests: supabase/tests/99_shared_days.sql):
--   1. Travellers only, like the plan. Viewers and everyone else see none of it: where and when
--      you will be somewhere is the most private part of a trip.
--   2. A day and a stay are the group's, like the route: any traveller changes them, the last
--      change stands, and everyone sees who made it.
--   3. A stay is only ever shared by a tap of its own. Taking it back removes it for everyone.
--   4. Only travellers on the trip can be "coming" to a booking. Leaving takes you off them all.

create table public.trip_days (
  trip_id uuid not null references public.trips (id) on delete cascade,
  city_id text not null check (city_id ~ '^[a-z0-9-]{1,80}$'),
  -- The nth day in that city, so moving the start date or another city moves nothing here.
  n smallint not null check (n between 1 and 60),
  -- [{ "p": "kyoto-fushimi-inari", "at": "09:30" }], "at" null without a time.
  stops jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (trip_id, city_id, n),
  constraint trip_days_stops check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) <= 20)
);
create index trip_days_updated_by on public.trip_days (updated_by);

create table public.trip_stays (
  trip_id uuid not null references public.trips (id) on delete cascade,
  city_id text not null check (city_id ~ '^[a-z0-9-]{1,80}$'),
  label text not null,
  address text,
  lat numeric(9, 6) not null check (lat between -90 and 90),
  lng numeric(9, 6) not null check (lng between -180 and 180),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (trip_id, city_id),
  constraint trip_stays_label check (
    char_length(label) between 1 and 160 and label ~ '\S'
    and label !~ '[\x01-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufeff]'
  ),
  constraint trip_stays_address check (
    address is null
    or (char_length(address) <= 300 and address !~ '[\x01-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufeff]')
  )
);
create index trip_stays_updated_by on public.trip_stays (updated_by);

alter table public.trip_plan_items
  add column starts_at time,
  add column who uuid[],
  add constraint trip_plan_items_when check (
    kind = 'booking' or (starts_at is null and who is null)
  ),
  add constraint trip_plan_items_who check (
    who is null or (cardinality(who) between 0 and 12 and array_position(who, null) is null)
  );

-- ---------------------------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------------------------

create function private.guard_plan_item_who() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Someone leaving: on_traveller_left_days() takes their name off.
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if exists (select 1 from unnest(new.who) w(id) where not private.travels_on(new.trip_id, w.id))
     or (select count(distinct w.id) from unnest(new.who) w(id)) <> cardinality(new.who) then
    raise exception 'Only people on the trip can be coming, each once' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_plan_item_who before insert or update of who on public.trip_plan_items
  for each row when (new.who is not null) execute function private.guard_plan_item_who();

create function private.on_traveller_left_days() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.trips t where t.id = old.trip_id) then
    return old;
  end if;
  update public.trip_plan_items x set who = array_remove(x.who, old.account_id)
    where x.trip_id = old.trip_id and old.account_id = any (x.who);
  update public.trip_days x set updated_by = null
    where x.trip_id = old.trip_id and x.updated_by = old.account_id;
  update public.trip_stays x set updated_by = null
    where x.trip_id = old.trip_id and x.updated_by = old.account_id;
  return old;
end;
$$;
create trigger on_traveller_left_days after delete on public.trip_travellers
  for each row execute function private.on_traveller_left_days();

create trigger bump_trip_plan after insert or update or delete on public.trip_days
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or update or delete on public.trip_stays
  for each row execute function private.bump_trip_plan();

-- ---------------------------------------------------------------------------------------------
-- Row level security: read here, changed through the functions below
-- ---------------------------------------------------------------------------------------------

alter table public.trip_days enable row level security;
alter table public.trip_stays enable row level security;
revoke all on public.trip_days, public.trip_stays from anon, authenticated, public;
grant select on public.trip_days, public.trip_stays to authenticated;
create policy trip_days_read on public.trip_days for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_stays_read on public.trip_stays for select to authenticated
  using (private.is_traveller(trip_id));

grant insert (starts_at, who) on public.trip_plan_items to authenticated;
grant update (starts_at, who) on public.trip_plan_items to authenticated;

-- ---------------------------------------------------------------------------------------------
-- What the phones call
-- ---------------------------------------------------------------------------------------------

-- Set one day's stops. The last change stands.
create function public.set_trip_day(p_trip uuid, p_city text, p_n int, p_stops jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_traveller(p_trip) then
    raise exception 'That trip is not one of yours' using errcode = 'insufficient_privilege';
  end if;
  if p_stops is null or jsonb_typeof(p_stops) <> 'array' or jsonb_array_length(p_stops) > 20 then
    raise exception 'A day is a list of up to 20 stops' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_stops) s
    where jsonb_typeof(s) <> 'object'
      or coalesce(jsonb_typeof(s -> 'p'), '') <> 'string'
      or (s ->> 'p') !~ '^[a-z0-9-]{1,120}$'
      or not (
        coalesce(jsonb_typeof(s -> 'at'), 'null') = 'null'
        or (jsonb_typeof(s -> 'at') = 'string' and (s ->> 'at') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
      )
      or (s - 'p' - 'at') <> '{}'::jsonb
  ) then
    raise exception 'Each stop is a place and a time' using errcode = 'check_violation';
  end if;
  if (
    select count(*) from public.trip_days d where d.trip_id = p_trip
  ) >= 400 and not exists (
    select 1 from public.trip_days d where d.trip_id = p_trip and d.city_id = p_city and d.n = p_n
  ) then
    raise exception 'This trip already has 400 days' using errcode = 'check_violation';
  end if;
  insert into public.trip_days as d (trip_id, city_id, n, stops, updated_by)
  values (p_trip, p_city, p_n, p_stops, auth.uid())
  on conflict (trip_id, city_id, n) do update
    set stops = excluded.stops, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- Share where the group stays in a city, or take it back with a null label.
create function public.set_trip_stay(
  p_trip uuid, p_city text, p_label text, p_address text default null,
  p_lat numeric default null, p_lng numeric default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_traveller(p_trip) then
    raise exception 'That trip is not one of yours' using errcode = 'insufficient_privilege';
  end if;
  if p_label is null then
    delete from public.trip_stays s where s.trip_id = p_trip and s.city_id = p_city;
    return;
  end if;
  if p_lat is null or p_lng is null then
    raise exception 'A stay is a point on the map' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.trip_stays s where s.trip_id = p_trip and s.city_id <> p_city) >= 40 then
    raise exception 'A trip has up to 40 stays' using errcode = 'check_violation';
  end if;
  insert into public.trip_stays as s (trip_id, city_id, label, address, lat, lng, updated_by)
  values (p_trip, p_city, p_label, nullif(p_address, ''), p_lat, p_lng, auth.uid())
  on conflict (trip_id, city_id) do update
    set label = excluded.label, address = excluded.address, lat = excluded.lat,
        lng = excluded.lng, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- The whole plan, now with the days, the stays, and each booking's time and people. The earlier
-- answer is kept as it was and this one adds to it.
alter function public.trip_plan(uuid, bigint) rename to trip_plan_before_days;
alter function public.trip_plan_before_days(uuid, bigint) set schema private;
create function public.trip_plan(p_trip uuid, p_version bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v jsonb := private.trip_plan_before_days(p_trip, p_version);
begin
  if v is null or v ? 'same' then
    return v;
  end if;
  return v || jsonb_build_object(
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'city', d.city_id, 'n', d.n, 'stops', d.stops, 'by', d.updated_by, 'at', d.updated_at
      ) order by d.city_id, d.n), '[]'::jsonb)
      from public.trip_days d where d.trip_id = p_trip
    ),
    'stays', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'city', s.city_id, 'label', s.label, 'address', s.address, 'lat', s.lat, 'lng', s.lng,
        'by', s.updated_by
      ) order by s.city_id), '[]'::jsonb)
      from public.trip_stays s where s.trip_id = p_trip
    ),
    'booked', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'item', i.id, 'time', to_char(i.starts_at, 'HH24:MI'), 'who', to_jsonb(i.who)
      ) order by i.created_at, i.id), '[]'::jsonb)
      from public.trip_plan_items i
      where i.trip_id = p_trip and (i.starts_at is not null or i.who is not null)
    )
  );
end;
$$;

-- Your data now includes the days and stays you last changed, and the bookings you are down for.
alter function public.export_my_data() rename to export_my_data_before_days;
alter function public.export_my_data_before_days() set schema private;
create function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.export_my_data_before_days() || jsonb_build_object(
    'days_you_changed', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', d.trip_id, 'city', d.city_id, 'n', d.n, 'stops', d.stops
      ) order by d.updated_at), '[]'::jsonb)
      from public.trip_days d where d.updated_by = (select auth.uid())
    ),
    'stays_you_shared', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', s.trip_id, 'city', s.city_id, 'label', s.label, 'address', s.address
      ) order by s.updated_at), '[]'::jsonb)
      from public.trip_stays s where s.updated_by = (select auth.uid())
    ),
    'bookings_you_are_down_for', (
      select coalesce(jsonb_agg(jsonb_build_object('trip', i.trip_id, 'title', i.title)
        order by i.created_at), '[]'::jsonb)
      from public.trip_plan_items i where (select auth.uid()) = any (i.who)
    )
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Who may run what
-- ---------------------------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function
  private.guard_plan_item_who(),
  private.on_traveller_left_days()
from authenticated;
grant execute on function
  private.trip_plan_before_days(uuid, bigint),
  private.export_my_data_before_days()
to authenticated;
grant execute on function
  public.trip_plan(uuid, bigint),
  public.export_my_data(),
  public.set_trip_day(uuid, text, int, jsonb),
  public.set_trip_stay(uuid, text, text, text, numeric, numeric)
to authenticated;
