-- A trip that waits, or was called off, for everyone on it (docs/changing-a-trip.md). It goes with the
-- route, as one more way: "hold:2027-07-10" or "off:2027-07-10", with the first day the trip had. The
-- route has no start date meanwhile. Anyone on the trip can say so, and anyone can pick it up again,
-- as with the rest of the route: the last change stands, and everyone sees who made it.
alter function private.ways_ok(jsonb) rename to ways_ok_before_hold;
create function private.ways_ok(w jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    private.ways_ok_before_hold(w - 'hold')
      and (not (w ? 'hold') or (
        jsonb_typeof(w -> 'hold') = 'string'
          and (w ->> 'hold') ~ '^(hold|off):([0-9]{4}-[0-9]{2}-[0-9]{2})?$'
      )),
    false
  );
$$;
-- The check on the table followed the old function under its new name.
alter table public.trip_routes drop constraint trip_routes_ways;
alter table public.trip_routes add constraint trip_routes_ways check (ways is null or private.ways_ok(ways));
revoke execute on all functions in schema private from public, anon;
