-- Tandem Roads: a big trip, where people come and go on different days and bring others along.
--
-- Built after living through a family reunion of ten: people fly in from different countries,
-- stay for part of the trip, and bring children or a grandparent who has no phone here.
--   - Your days: when you arrive and leave, if it isn't the whole trip, and how many come with you
--     who don't use the app. Two counts only, grown-ups and children: no names, no ages.
--   - Uneven costs: a cost can be split by shares (a family of three counts for three).
--   - Energy waits only for the people who are there the whole day.
-- The app's side is in src/comego.js; the reasons are in docs/group-ease.md.
--
-- Rules added here (tests: supabase/tests/99_come_and_go.sql):
--   1. Travellers only, like the plan. Viewers never see who was there when, or with whom.
--   2. Your days are yours: only you set, change or remove them. Leaving the trip removes them.
--   3. A cost's shares go with the people it is for, one number each, and are never rewritten.

create table public.trip_parties (
  trip_id uuid not null references public.trips (id) on delete cascade,
  account_id uuid not null references public.profiles (id) on delete cascade,
  -- Null is the whole trip. Times are the clock where the trip is.
  arrives_on date,
  arrives_at time,
  leaves_on date,
  leaves_at time,
  -- Who comes with you and has no account of their own.
  adults smallint not null default 0 check (adults between 0 and 9),
  kids smallint not null default 0 check (kids between 0 and 9),
  updated_at timestamptz not null default now(),
  primary key (trip_id, account_id),
  constraint trip_parties_order check (arrives_on is null or leaves_on is null or arrives_on <= leaves_on),
  constraint trip_parties_times check (
    (arrives_at is null or arrives_on is not null) and (leaves_at is null or leaves_on is not null)
  )
);
create index trip_parties_account on public.trip_parties (account_id);

alter table public.trip_spends
  add column shares smallint[],
  add constraint trip_spends_shares check (
    shares is null or (
      cardinality(shares) = cardinality(shared_by) and array_position(shares, null) is null
      and 1 <= all (shares) and 99 >= all (shares) and what <> 'back'
    )
  );
grant insert (shares) on public.trip_spends to authenticated;

create function private.guard_trip_party() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.trip_id, new.account_id) is distinct from (old.trip_id, old.account_id) then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger guard_trip_party before insert or update on public.trip_parties
  for each row execute function private.guard_trip_party();

create function private.on_traveller_left_party() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.trip_parties x where x.trip_id = old.trip_id and x.account_id = old.account_id;
  return old;
end;
$$;
create trigger on_traveller_left_party after delete on public.trip_travellers
  for each row execute function private.on_traveller_left_party();

create trigger bump_trip_plan after insert or update or delete on public.trip_parties
  for each row execute function private.bump_trip_plan();

alter table public.trip_parties enable row level security;
revoke all on public.trip_parties from anon, authenticated, public;
grant select, delete on public.trip_parties to authenticated;
grant insert (trip_id, account_id, arrives_on, arrives_at, leaves_on, leaves_at, adults, kids)
  on public.trip_parties to authenticated;
grant update (arrives_on, arrives_at, leaves_on, leaves_at, adults, kids)
  on public.trip_parties to authenticated;
create policy trip_parties_read on public.trip_parties for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_parties_add on public.trip_parties for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_parties_change on public.trip_parties for update to authenticated
  using (account_id = (select auth.uid()) and private.is_traveller(trip_id))
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_parties_remove on public.trip_parties for delete to authenticated
  using (account_id = (select auth.uid()));

-- As before (20261206000100), but nobody waits for someone who isn't there yet, has gone
-- home, or is on their way that day.
create or replace function public.trip_energy_results(p_trip uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_traveller(p_trip) then
    return null;
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', d.day,
      'answered', (
        select coalesce(jsonb_agg(e.account_id order by e.account_id), '[]'::jsonb)
        from public.trip_energy e where e.trip_id = p_trip and e.day = d.day
      ),
      'lowest', case
        when (select count(*) from public.trip_energy e where e.trip_id = p_trip and e.day = d.day) >= 2
          and not exists (
            select 1 from public.trip_travellers x
            where x.trip_id = p_trip and x.status = 'active'
              and not exists (
                select 1 from public.trip_energy e
                where e.trip_id = p_trip and e.day = d.day and e.account_id = x.account_id
              )
              and not exists (
                select 1 from public.trip_parties y
                where y.trip_id = p_trip and y.account_id = x.account_id
                  and (y.arrives_on >= d.day or y.leaves_on <= d.day)
              )
          )
        then (select min(e.level) from public.trip_energy e where e.trip_id = p_trip and e.day = d.day)
      end
    ) order by d.day), '[]'::jsonb)
    from (
      select distinct e.day from public.trip_energy e
      where e.trip_id = p_trip and e.day >= current_date - 1
    ) d
  );
end;
$$;

alter function public.trip_plan(uuid, bigint) rename to trip_plan_before_parties;
alter function public.trip_plan_before_parties(uuid, bigint) set schema private;
create function public.trip_plan(p_trip uuid, p_version bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v jsonb := private.trip_plan_before_parties(p_trip, p_version);
begin
  if v is null or v ? 'same' then
    return v;
  end if;
  return v || jsonb_build_object(
    'parties', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'who', x.account_id, 'from', x.arrives_on, 'from_at', to_char(x.arrives_at, 'HH24:MI'),
        'to', x.leaves_on, 'to_at', to_char(x.leaves_at, 'HH24:MI'),
        'adults', x.adults, 'kids', x.kids
      ) order by x.account_id), '[]'::jsonb)
      from public.trip_parties x where x.trip_id = p_trip
    ),
    'shares', (
      select coalesce(jsonb_agg(jsonb_build_object('spend', s.id, 'shares', to_jsonb(s.shares))
        order by s.created_at, s.id), '[]'::jsonb)
      from public.trip_spends s where s.trip_id = p_trip and s.shares is not null
    )
  );
end;
$$;

alter function public.export_my_data() rename to export_my_data_before_parties;
alter function public.export_my_data_before_parties() set schema private;
create function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.export_my_data_before_parties() || jsonb_build_object(
    'when_you_come_and_go', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', x.trip_id, 'arrives_on', x.arrives_on, 'arrives_at', x.arrives_at,
        'leaves_on', x.leaves_on, 'leaves_at', x.leaves_at,
        'grown_ups_with_you', x.adults, 'children_with_you', x.kids
      ) order by x.updated_at), '[]'::jsonb)
      from public.trip_parties x where x.account_id = (select auth.uid())
    )
  );
$$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function
  private.guard_trip_party(),
  private.on_traveller_left_party()
from authenticated;
grant execute on function
  private.trip_plan_before_parties(uuid, bigint),
  private.export_my_data_before_parties()
to authenticated;
grant execute on function
  public.trip_plan(uuid, bigint),
  public.trip_energy_results(uuid),
  public.export_my_data()
to authenticated;
