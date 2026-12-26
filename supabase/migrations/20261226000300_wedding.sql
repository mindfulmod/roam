-- Tandem Roads: a wedding on a shared trip (src/bigday.js).
--
-- Whose it is, its day and hours, how the group gets back, and where it is on the map. It belongs to
-- the route, so it goes with its `ways`, which only travellers can read.

-- { "name": "Anna and Marco", "day": "2027-06-19", "at": "16:30", "to": "01:00", "eve": "", "next": "",
--   "ride": "taxi", "spot": { "label": "Villa", "address": "", "lat": 43.4, "lon": 11.4 } }
create function private.wed_ok(w jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  s jsonb := w -> 'spot';
begin
  if jsonb_typeof(w) <> 'object'
    or (w - 'name' - 'day' - 'at' - 'to' - 'eve' - 'next' - 'ride' - 'spot') <> '{}'::jsonb then
    return false;
  end if;
  if exists (
    select 1 from jsonb_each(w - 'spot') f where jsonb_typeof(f.value) <> 'string'
  ) or length(coalesce(w ->> 'name', '')) > 60
    or coalesce(w ->> 'day', '') !~ '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$'
    or coalesce(w ->> 'ride', '') not in ('', 'bus', 'taxi', 'own', 'sleep')
    or exists (
      select 1 from jsonb_each_text(w) f
      where f.key in ('at', 'to', 'eve', 'next') and f.value !~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'
    ) then
    return false;
  end if;
  if s is null or jsonb_typeof(s) = 'null' then
    return true;
  end if;
  if jsonb_typeof(s) <> 'object' or (s - 'label' - 'address' - 'lat' - 'lon') <> '{}'::jsonb
    or coalesce(jsonb_typeof(s -> 'label'), '') <> 'string'
    or coalesce(jsonb_typeof(s -> 'address'), 'string') <> 'string'
    or length(s ->> 'label') > 180 or length(coalesce(s ->> 'address', '')) > 350
    or coalesce(jsonb_typeof(s -> 'lat'), '') <> 'number'
    or coalesce(jsonb_typeof(s -> 'lon'), '') <> 'number' then
    return false;
  end if;
  return abs((s ->> 'lat')::numeric) <= 90 and abs((s ->> 'lon')::numeric) <= 180;
end;
$$;

-- The ways as before, and the wedding beside them.
alter function private.ways_ok(jsonb) rename to ways_before_wed_ok;
create function private.ways_ok(w jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if w is null or jsonb_typeof(w) <> 'object' then
    return false;
  end if;
  if w ? 'wed' and not private.wed_ok(w -> 'wed') then
    return false;
  end if;
  return private.ways_before_wed_ok(w - 'wed');
end;
$$;
-- The check on the table still named the old function.
alter table public.trip_routes drop constraint trip_routes_ways;
alter table public.trip_routes add constraint trip_routes_ways check (ways is null or private.ways_ok(ways));
revoke execute on all functions in schema private from public, anon;
