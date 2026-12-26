-- Tandem Roads: a cruise on a shared trip (src/cruise.js).
--
-- The ship, the day it sails, and its ports with their hours. It belongs to the route, so it goes with
-- its `ways`, which only travellers can read. What anyone paid for it never leaves their phone.

-- { "ship": "MSC World Europa", "city": "barcelona", "p": "barcelona", "day": "2027-05-08", "gap": 1,
--   "board": "", "sail": "17:00", "off": "08:00", "ports": [{ "sea": true },
--     { "p": "marseille", "n": "", "go": "marseille", "at": "09:00", "to": "19:00", "back": "" }] }
create function private.cruise_ok(z jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  clock constant text := '^(([01][0-9]|2[0-3]):[0-5][0-9])?$';
begin
  if jsonb_typeof(z) <> 'object'
    or (z - 'ship' - 'city' - 'p' - 'day' - 'gap' - 'board' - 'sail' - 'off' - 'ports') <> '{}'::jsonb
    or exists (
      select 1 from jsonb_each(z - 'gap' - 'ports') f where jsonb_typeof(f.value) <> 'string'
    )
    or length(coalesce(z ->> 'ship', '')) > 40
    or coalesce(z ->> 'city', '') !~ '^[a-z0-9-]{0,80}$'
    or coalesce(z ->> 'p', '') !~ '^[a-z-]{0,30}$'
    or coalesce(z ->> 'day', '') !~ '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$'
    or coalesce(z ->> 'board', '') !~ clock
    or coalesce(z ->> 'sail', '') !~ clock
    or coalesce(z ->> 'off', '') !~ clock
    or coalesce(jsonb_typeof(z -> 'gap'), 'number') <> 'number'
    or coalesce(jsonb_typeof(z -> 'ports'), '') <> 'array' then
    return false;
  end if;
  if jsonb_array_length(z -> 'ports') > 40 then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_array_elements(z -> 'ports') x
    where case when jsonb_typeof(x) <> 'object' then true else
      (x - 'sea' - 'p' - 'n' - 'go' - 'at' - 'to' - 'back') <> '{}'::jsonb
      or coalesce(jsonb_typeof(x -> 'sea'), 'boolean') <> 'boolean'
      or exists (select 1 from jsonb_each(x - 'sea') f where jsonb_typeof(f.value) <> 'string')
      or length(coalesce(x ->> 'n', '')) > 40
      or coalesce(x ->> 'p', '') !~ '^[a-z-]{0,30}$'
      or coalesce(x ->> 'go', '') !~ '^[a-z0-9-]{0,80}$'
      or coalesce(x ->> 'at', '') !~ clock
      or coalesce(x ->> 'to', '') !~ clock
      or coalesce(x ->> 'back', '') !~ clock
    end
  );
end;
$$;

-- The ways as before, and the cruise beside them.
alter function private.ways_ok(jsonb) rename to ways_before_cruise_ok;
create function private.ways_ok(w jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if w is null or jsonb_typeof(w) <> 'object' then
    return false;
  end if;
  if w ? 'cruise' and not private.cruise_ok(w -> 'cruise') then
    return false;
  end if;
  return private.ways_before_cruise_ok(w - 'cruise');
end;
$$;
-- The check on the table still named the old function.
alter table public.trip_routes drop constraint trip_routes_ways;
alter table public.trip_routes add constraint trip_routes_ways check (ways is null or private.ways_ok(ways));
revoke execute on all functions in schema private from public, anon;
