-- Tandem Roads: a camper van on a shared trip (src/van.js).
--
-- That the trip goes by van, and whether its first and last nights are in a bed: { "bed": true,
-- "last": false }. It changes everyone's days, so it goes with the route's `ways`.
create function private.van_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'object' then false else
    (v - 'bed' - 'last') = '{}'::jsonb
    and coalesce(jsonb_typeof(v -> 'bed'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(v -> 'last'), 'boolean') = 'boolean'
  end;
$$;

-- The ways as before, and the van beside them.
alter function private.ways_ok(jsonb) rename to ways_before_van_ok;
create function private.ways_ok(w jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if w is null or jsonb_typeof(w) <> 'object' then
    return false;
  end if;
  if w ? 'van' and not private.van_ok(w -> 'van') then
    return false;
  end if;
  return private.ways_before_van_ok(w - 'van');
end;
$$;
-- The check on the table still named the old function.
alter table public.trip_routes drop constraint trip_routes_ways;
alter table public.trip_routes add constraint trip_routes_ways check (ways is null or private.ways_ok(ways));
revoke execute on all functions in schema private from public, anon;
