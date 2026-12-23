-- Tandem Roads: splitting up for a while, and finding each other again.
--
-- A meeting point (20261206000100) says where and when. This adds who is doing what until then:
-- a few options, and each of you puts yourself in one, or on your own, or resting. The app's side
-- is in src/split.js; the reasons are in docs/group-ease.md.
--
-- Rules added here (tests: supabase/tests/99_split.sql):
--   1. Travellers only. A viewer never learns that someone is on their own, or until when.
--   2. Only you say where you are going. Nobody puts someone else in a half, and whoever has said
--      nothing is only "not said yet".
--   3. No positions, no times of arrival, no "seen": only what each person chose to say.
--   4. Anyone adds an option or says the group is back together. A split hangs on its meeting
--      point: with that removed, the split is over.
--   5. Leaving the trip takes what you said.

create table public.trip_splits (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  meet_id uuid not null,
  added_by uuid references public.profiles (id) on delete set null,
  -- When you parted, by the clock there, like the trip log.
  day date not null,
  starts_at time not null,
  -- If someone is not there half an hour later: go back to the stay, or call each other.
  otherwise text not null default 'call' check (otherwise in ('stay', 'call')),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (trip_id, id),
  unique (meet_id),
  foreign key (trip_id, meet_id) references public.trip_meets (trip_id, id) on delete cascade
);
create index trip_splits_trip on public.trip_splits (trip_id, day);
create index trip_splits_added_by on public.trip_splits (added_by);

create table public.trip_split_sides (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  split_id uuid not null,
  added_by uuid references public.profiles (id) on delete set null,
  label text not null,
  place_id text references public.places (id),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (split_id, id),
  foreign key (trip_id, split_id) references public.trip_splits (trip_id, id) on delete cascade,
  constraint trip_split_sides_label check (
    char_length(label) between 1 and 120 and label ~ '\S'
    and label !~ '[\x01-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufeff]'
  )
);
create index trip_split_sides_trip on public.trip_split_sides (trip_id);
create index trip_split_sides_added_by on public.trip_split_sides (added_by);

create table public.trip_split_picks (
  trip_id uuid not null,
  split_id uuid not null,
  account_id uuid not null references public.profiles (id) on delete cascade,
  state text not null check (state in ('side', 'own', 'rest')),
  side_id uuid,
  updated_at timestamptz not null default now(),
  primary key (split_id, account_id),
  foreign key (trip_id, split_id) references public.trip_splits (trip_id, id) on delete cascade,
  foreign key (split_id, side_id) references public.trip_split_sides (split_id, id) on delete cascade,
  constraint trip_split_picks_side check ((state = 'side') = (side_id is not null))
);
create index trip_split_picks_trip on public.trip_split_picks (trip_id);
create index trip_split_picks_account on public.trip_split_picks (account_id);
create index trip_split_picks_side_of on public.trip_split_picks (split_id, side_id);

-- ---------------------------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------------------------

create function private.guard_trip_split() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    -- "Back together": the only change, once. Leaving takes the name off (depth > 1).
    if pg_trigger_depth() > 1 then
      return new;
    end if;
    new.ended_at := coalesce(old.ended_at, now());
    return new;
  end if;
  if new.day not between current_date - 1 and current_date + 2 then
    raise exception 'Splitting up is for today or tomorrow' using errcode = 'check_violation';
  end if;
  new.ended_at := null;
  new.created_at := now();
  return new;
end;
$$;
create trigger guard_trip_split before insert or update on public.trip_splits
  for each row execute function private.guard_trip_split();

create function private.guard_trip_split_side() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.trip_split_sides s where s.split_id = new.split_id) >= 6 then
    raise exception 'Six ways to go is plenty' using errcode = 'check_violation';
  end if;
  if new.place_id is not null and not exists (
    select 1 from public.places p where p.id = new.place_id and p.kind = 'guide'
  ) then
    raise exception 'That is not a place in the guide' using errcode = 'check_violation';
  end if;
  new.created_at := now();
  return new;
end;
$$;
create trigger guard_trip_split_side before insert on public.trip_split_sides
  for each row execute function private.guard_trip_split_side();

create function private.guard_trip_split_pick() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.trip_id, new.split_id, new.account_id)
     is distinct from (old.trip_id, old.split_id, old.account_id) then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger guard_trip_split_pick before insert or update on public.trip_split_picks
  for each row execute function private.guard_trip_split_pick();

create function private.on_traveller_left_split() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.trips t where t.id = old.trip_id) then
    return old;
  end if;
  delete from public.trip_split_picks x where x.trip_id = old.trip_id and x.account_id = old.account_id;
  update public.trip_splits x set added_by = null
    where x.trip_id = old.trip_id and x.added_by = old.account_id;
  update public.trip_split_sides x set added_by = null
    where x.trip_id = old.trip_id and x.added_by = old.account_id;
  return old;
end;
$$;
create trigger on_traveller_left_split after delete on public.trip_travellers
  for each row execute function private.on_traveller_left_split();

create trigger bump_trip_plan after insert or update or delete on public.trip_splits
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or delete on public.trip_split_sides
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or update or delete on public.trip_split_picks
  for each row execute function private.bump_trip_plan();

-- ---------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------

alter table public.trip_splits enable row level security;
alter table public.trip_split_sides enable row level security;
alter table public.trip_split_picks enable row level security;
revoke all on public.trip_splits, public.trip_split_sides, public.trip_split_picks
  from anon, authenticated, public;

grant select on public.trip_splits to authenticated;
grant insert (id, trip_id, meet_id, added_by, day, starts_at, otherwise) on public.trip_splits to authenticated;
grant update (ended_at) on public.trip_splits to authenticated;
create policy trip_splits_read on public.trip_splits for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_splits_add on public.trip_splits for insert to authenticated
  with check (added_by = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_splits_end on public.trip_splits for update to authenticated
  using (private.is_traveller(trip_id)) with check (private.is_traveller(trip_id));

grant select on public.trip_split_sides to authenticated;
grant insert (id, trip_id, split_id, added_by, label, place_id, position)
  on public.trip_split_sides to authenticated;
create policy trip_split_sides_read on public.trip_split_sides for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_split_sides_add on public.trip_split_sides for insert to authenticated
  with check (added_by = (select auth.uid()) and private.is_traveller(trip_id));

grant select, delete on public.trip_split_picks to authenticated;
grant insert (trip_id, split_id, account_id, state, side_id) on public.trip_split_picks to authenticated;
grant update (state, side_id) on public.trip_split_picks to authenticated;
create policy trip_split_picks_read on public.trip_split_picks for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_split_picks_add on public.trip_split_picks for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_split_picks_change on public.trip_split_picks for update to authenticated
  using (account_id = (select auth.uid()) and private.is_traveller(trip_id))
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_split_picks_remove on public.trip_split_picks for delete to authenticated
  using (account_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- What the phones call
-- ---------------------------------------------------------------------------------------------

alter function public.trip_plan(uuid, bigint) rename to trip_plan_before_split;
alter function public.trip_plan_before_split(uuid, bigint) set schema private;
create function public.trip_plan(p_trip uuid, p_version bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v jsonb := private.trip_plan_before_split(p_trip, p_version);
begin
  if v is null or v ? 'same' then
    return v;
  end if;
  return v || jsonb_build_object('splits', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'meet', s.meet_id, 'by', s.added_by, 'day', s.day,
      'from', to_char(s.starts_at, 'HH24:MI'), 'otherwise', s.otherwise,
      'ended', s.ended_at is not null,
      'sides', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', x.id, 'label', x.label, 'place', x.place_id
        ) order by x.position, x.created_at, x.id), '[]'::jsonb)
        from public.trip_split_sides x where x.split_id = s.id
      ),
      'picks', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'who', k.account_id, 'state', k.state, 'side', k.side_id
        ) order by k.account_id), '[]'::jsonb)
        from public.trip_split_picks k where k.split_id = s.id
      )
    ) order by s.created_at, s.id), '[]'::jsonb)
    from public.trip_splits s where s.trip_id = p_trip and s.day >= current_date - 1
  ));
end;
$$;

alter function public.export_my_data() rename to export_my_data_before_split;
alter function public.export_my_data_before_split() set schema private;
create function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.export_my_data_before_split() || jsonb_build_object(
    'when_you_split_up', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', k.trip_id, 'day', s.day, 'you', k.state, 'where', x.label
      ) order by s.created_at), '[]'::jsonb)
      from public.trip_split_picks k
      join public.trip_splits s on s.id = k.split_id
      left join public.trip_split_sides x on x.id = k.side_id
      where k.account_id = (select auth.uid())
    )
  );
$$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function
  private.guard_trip_split(),
  private.guard_trip_split_side(),
  private.guard_trip_split_pick(),
  private.on_traveller_left_split()
from authenticated;
grant execute on function
  private.trip_plan_before_split(uuid, bigint),
  private.export_my_data_before_split()
to authenticated;
grant execute on function
  public.trip_plan(uuid, bigint),
  public.export_my_data()
to authenticated;
