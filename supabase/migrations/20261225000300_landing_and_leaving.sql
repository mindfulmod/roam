-- Tandem Roads: the day you all land, and the day you fly home.
--
-- Two friends can only share the ride into Tokyo when they land at the same airport, so the time you
-- tell the group may say which one: its three-letter code, or 'land' for a train, a bus or a car.
-- Never the airline or the flight number: that would be enough to follow somebody's plane.
-- The app's side is in src/meetup.js; the reasons are in docs/group-ease.md.
--
-- Nothing new is shared by itself. The rules of trip_parties stay (20261225000100_come_and_go.sql):
-- travellers only, only you set yours, and leaving the trip removes it.
-- Tests: supabase/tests/99_landing.sql.

alter table public.trip_parties
  add column arrives_via text,
  add column leaves_via text,
  add constraint trip_parties_via check (
    (arrives_via is null or arrives_via ~ '^([A-Z]{3}|land)$')
    and (leaves_via is null or leaves_via ~ '^([A-Z]{3}|land)$')
  );
grant insert (arrives_via, leaves_via), update (arrives_via, leaves_via)
  on public.trip_parties to authenticated;

-- As before, and an airport goes with its time: an app from before this takes a time back without
-- knowing about the airport.
create or replace function private.guard_trip_party() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.trip_id, new.account_id) is distinct from (old.trip_id, old.account_id) then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  if new.arrives_at is null then
    new.arrives_via := null;
  end if;
  if new.leaves_at is null then
    new.leaves_via := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

alter function public.trip_plan(uuid, bigint) rename to trip_plan_before_landing;
alter function public.trip_plan_before_landing(uuid, bigint) set schema private;
create function public.trip_plan(p_trip uuid, p_version bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v jsonb := private.trip_plan_before_landing(p_trip, p_version);
begin
  if v is null or v ? 'same' then
    return v;
  end if;
  return v || jsonb_build_object(
    'parties', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'who', x.account_id, 'from', x.arrives_on, 'from_at', to_char(x.arrives_at, 'HH24:MI'),
        'from_via', x.arrives_via,
        'to', x.leaves_on, 'to_at', to_char(x.leaves_at, 'HH24:MI'), 'to_via', x.leaves_via,
        'adults', x.adults, 'kids', x.kids
      ) order by x.account_id), '[]'::jsonb)
      from public.trip_parties x where x.trip_id = p_trip
    )
  );
end;
$$;

alter function public.export_my_data() rename to export_my_data_before_landing;
alter function public.export_my_data_before_landing() set schema private;
create function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.export_my_data_before_landing() || jsonb_build_object(
    'when_you_come_and_go', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', x.trip_id, 'arrives_on', x.arrives_on, 'arrives_at', x.arrives_at,
        'arrives_by', x.arrives_via, 'leaves_on', x.leaves_on, 'leaves_at', x.leaves_at,
        'leaves_by', x.leaves_via, 'grown_ups_with_you', x.adults, 'children_with_you', x.kids
      ) order by x.updated_at), '[]'::jsonb)
      from public.trip_parties x where x.account_id = (select auth.uid())
    )
  );
$$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function private.guard_trip_party() from authenticated;
grant execute on function
  private.trip_plan_before_landing(uuid, bigint),
  private.export_my_data_before_landing()
to authenticated;
grant execute on function
  public.trip_plan(uuid, bigint),
  public.export_my_data()
to authenticated;
