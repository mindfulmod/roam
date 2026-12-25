-- Tandem Roads: a ski week on a shared trip (src/ski.js).
--
-- How many of the group ski for the first time, how many don't ski, and which days of a stay are for
-- the lifts. It belongs to the route, like the night boat, so it goes with its `ways`
-- (20261225000200, 20261226000100): numbers only, never who.

-- { "first": 2, "none": 1, "days": { "whistler": [2, 3, 4, 6] } }
create function private.ski_ok(k jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(k) <> 'object' or (k - 'first' - 'none' - 'days') <> '{}'::jsonb
    or coalesce(k ->> 'first', '') !~ '^[0-9]{1,2}$' or jsonb_typeof(k -> 'first') <> 'number'
    or coalesce(k ->> 'none', '') !~ '^[0-9]{1,2}$' or jsonb_typeof(k -> 'none') <> 'number'
    or coalesce(jsonb_typeof(k -> 'days'), '') <> 'object' then
    return false;
  end if;
  if (select count(*) from jsonb_object_keys(k -> 'days')) > 20
    or exists (
      select 1 from jsonb_each(k -> 'days') d
      where d.key !~ '^[a-z0-9-]{1,80}$' or jsonb_typeof(d.value) <> 'array'
    ) then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_each(k -> 'days') d
    where jsonb_array_length(d.value) > 60
  ) and not exists (
    select 1 from jsonb_each(k -> 'days') d, jsonb_array_elements(d.value) n
    where jsonb_typeof(n) <> 'number' or (n #>> '{}') !~ '^[0-9]{1,2}$'
  );
end;
$$;

-- The ways as before, and the ski week beside them.
alter function private.ways_ok(jsonb) rename to ways_before_ski_ok;
create function private.ways_ok(w jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if w is null or jsonb_typeof(w) <> 'object' then
    return false;
  end if;
  if w ? 'ski' and not private.ski_ok(w -> 'ski') then
    return false;
  end if;
  return private.ways_before_ski_ok(w - 'ski');
end;
$$;
-- The check on the table still named the old function.
alter table public.trip_routes drop constraint trip_routes_ways;
alter table public.trip_routes add constraint trip_routes_ways check (ways is null or private.ways_ok(ways));
revoke execute on all functions in schema private from public, anon;
