-- Tandem Roads: easing a trip with friends, while it happens.
--
-- Three small things the travellers of a trip share, on top of the plan (20261128000400):
--   - Energy: each morning, each of you says how much you have in you today: gentle, usual or a
--     big day. Like a secret poll, nobody else sees your answer. Once everyone has answered, the
--     group sees only the lowest one, so a tired friend never has to say it out loud.
--   - Meet again: when the group splits up for a few hours, one of you sets where and when to
--     meet. Each of you can say "I'm here" or "running late", which the group sees.
--   - Even up: who paid for something the group shared, and for whom. Each phone works out the
--     fewest payments that even it up. Paying someone back is one more row, so it evens itself.
--     Nobody is ranked: the app never shows who paid most, only who sends what to whom.
-- The app's side is in src/groupease.js; the reasons are in docs/group-ease.md.
--
-- Rules added here (tests: supabase/tests/99_group_ease.sql):
--   1. Travellers only, like the plan. Viewers and everyone else see none of it.
--   2. Your energy answer is yours: only you read it, change it or take it back. The group sees
--      who answered and, once every traveller has, the lowest answer. Answers are for yesterday,
--      today or tomorrow only (time zones), never a week of history.
--   3. A meeting point is changed only by removing it; whoever set it removes it, or anyone once
--      they have left the trip. Your "here" or "late" is yours.
--   4. Money rows are shared work: anyone on the trip adds one (who paid can be any traveller,
--      and it is shared by travellers only). Whoever added it or paid it removes it. Rows are
--      never rewritten, only removed and added again, so everyone's sums agree.
--   5. Leaving takes your energy answers and your "here"/"late". Meeting points and money rows
--      stay with the group: the sums would break without them.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.trip_energy (
  trip_id uuid not null references public.trips (id) on delete cascade,
  account_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  -- 1 gentle, 2 usual, 3 a big day.
  level smallint not null check (level between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (trip_id, account_id, day)
);
create index trip_energy_day on public.trip_energy (trip_id, day);
create index trip_energy_account on public.trip_energy (account_id);

create table public.trip_meets (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  -- Clock time at the place, like the trip log.
  day date not null,
  at time not null,
  -- A place in the guide, or a short name of where (the stay, a corner) with a point.
  place_id text references public.places (id),
  label text not null,
  lat numeric(9, 6) check (lat between -90 and 90),
  lng numeric(9, 6) check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  unique (trip_id, id),
  constraint trip_meets_label check (
    char_length(label) between 1 and 120 and label ~ '\S'
    and label !~ '[\x01-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]'
  ),
  constraint trip_meets_point check ((lat is null) = (lng is null))
);
create index trip_meets_trip on public.trip_meets (trip_id, day);
create index trip_meets_added_by on public.trip_meets (added_by);

create table public.trip_meet_marks (
  trip_id uuid not null,
  meet_id uuid not null,
  account_id uuid not null references public.profiles (id) on delete cascade,
  state text not null check (state in ('here', 'late')),
  -- Minutes late, for "late".
  late_min smallint check (late_min between 5 and 180),
  updated_at timestamptz not null default now(),
  primary key (meet_id, account_id),
  foreign key (trip_id, meet_id) references public.trip_meets (trip_id, id) on delete cascade,
  constraint trip_meet_marks_late check ((state = 'late') = (late_min is not null))
);
create index trip_meet_marks_trip on public.trip_meet_marks (trip_id);
create index trip_meet_marks_account on public.trip_meet_marks (account_id);

create table public.trip_spends (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  -- Who paid, and who it was for, split evenly. Kept when someone leaves, so the sums hold.
  paid_by uuid not null,
  shared_by uuid[] not null,
  amount numeric(12, 2) not null check (amount > 0 and amount < 1000000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- food, ride, ticket, stay, shop, other; or back = paying someone back.
  what text not null check (what in ('food', 'ride', 'ticket', 'stay', 'shop', 'other', 'back')),
  note text,
  day date not null,
  created_at timestamptz not null default now(),
  constraint trip_spends_shared check (
    cardinality(shared_by) between 1 and 12 and array_position(shared_by, null) is null
  ),
  constraint trip_spends_back check (
    what <> 'back' or (cardinality(shared_by) = 1 and shared_by[1] <> paid_by)
  ),
  constraint trip_spends_note check (
    note is null or (char_length(note) between 1 and 80 and note ~ '\S'
      and note !~ '[\x01-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]')
  )
);
create index trip_spends_trip on public.trip_spends (trip_id, created_at);
create index trip_spends_added_by on public.trip_spends (added_by);

-- ---------------------------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------------------------

create function private.guard_trip_energy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.day not between current_date - 1 and current_date + 1 then
    raise exception 'Energy is for today' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and (new.trip_id, new.account_id, new.day)
     is distinct from (old.trip_id, old.account_id, old.day) then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger guard_trip_energy before insert or update on public.trip_energy
  for each row execute function private.guard_trip_energy();

create function private.guard_trip_meet() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.trip_meets m where m.trip_id = new.trip_id) >= 300 then
    raise exception 'This trip already has 300 meeting points' using errcode = 'check_violation';
  end if;
  if new.place_id is not null and not exists (
    select 1 from public.places p where p.id = new.place_id and p.kind = 'guide'
  ) then
    raise exception 'A meeting place is a place in the guide' using errcode = 'check_violation';
  end if;
  if new.day not between current_date - 1 and current_date + 2 then
    raise exception 'Meet up today or tomorrow' using errcode = 'check_violation';
  end if;
  new.created_at := now();
  return new;
end;
$$;
create trigger guard_trip_meet before insert on public.trip_meets
  for each row execute function private.guard_trip_meet();

create function private.guard_trip_meet_mark() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.trip_id, new.meet_id, new.account_id)
     is distinct from (old.trip_id, old.meet_id, old.account_id) then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger guard_trip_meet_mark before insert or update on public.trip_meet_marks
  for each row execute function private.guard_trip_meet_mark();

-- Money rows: who paid and who shared are on the trip; at most 3,000 a trip, 60 in ten minutes.
create function private.guard_trip_spend() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.trip_spends s where s.trip_id = new.trip_id) >= 3000 then
    raise exception 'This trip already has 3,000 costs' using errcode = 'check_violation';
  end if;
  if (
    select count(*) from public.trip_spends s
    where s.added_by = new.added_by and s.created_at > now() - interval '10 minutes'
  ) >= 60 then
    raise exception 'Slow down a little, then try again' using errcode = 'check_violation';
  end if;
  if not private.travels_on(new.trip_id, new.paid_by) then
    raise exception 'Whoever paid is on the trip' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from unnest(new.shared_by) s(id) where not private.travels_on(new.trip_id, s.id)
  ) or (select count(distinct s.id) from unnest(new.shared_by) s(id)) <> cardinality(new.shared_by) then
    raise exception 'A cost is shared by people on the trip, each once' using errcode = 'check_violation';
  end if;
  new.created_at := now();
  return new;
end;
$$;
create trigger guard_trip_spend before insert on public.trip_spends
  for each row execute function private.guard_trip_spend();

-- Leaving takes your energy and your marks (rule 5). Meeting points lose your name only.
create function private.on_traveller_left_ease() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.trips t where t.id = old.trip_id) then
    return old;
  end if;
  delete from public.trip_energy x where x.trip_id = old.trip_id and x.account_id = old.account_id;
  delete from public.trip_meet_marks x where x.trip_id = old.trip_id and x.account_id = old.account_id;
  update public.trip_meets x set added_by = null
    where x.trip_id = old.trip_id and x.added_by = old.account_id;
  update public.trip_spends x set added_by = null
    where x.trip_id = old.trip_id and x.added_by = old.account_id;
  return old;
end;
$$;
create trigger on_traveller_left_ease after delete on public.trip_travellers
  for each row execute function private.on_traveller_left_ease();

create trigger bump_trip_plan after insert or update or delete on public.trip_energy
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or delete on public.trip_meets
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or update or delete on public.trip_meet_marks
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or delete on public.trip_spends
  for each row execute function private.bump_trip_plan();

-- ---------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------

alter table public.trip_energy enable row level security;
alter table public.trip_meets enable row level security;
alter table public.trip_meet_marks enable row level security;
alter table public.trip_spends enable row level security;
revoke all on public.trip_energy, public.trip_meets, public.trip_meet_marks, public.trip_spends
  from anon, authenticated, public;

grant select, delete on public.trip_energy to authenticated;
grant insert (trip_id, account_id, day, level) on public.trip_energy to authenticated;
grant update (level) on public.trip_energy to authenticated;
create policy trip_energy_read on public.trip_energy for select to authenticated
  using (account_id = (select auth.uid()));
create policy trip_energy_add on public.trip_energy for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_energy_change on public.trip_energy for update to authenticated
  using (account_id = (select auth.uid())) with check (account_id = (select auth.uid()));
create policy trip_energy_remove on public.trip_energy for delete to authenticated
  using (account_id = (select auth.uid()));

grant select, delete on public.trip_meets to authenticated;
grant insert (id, trip_id, added_by, day, at, place_id, label, lat, lng)
  on public.trip_meets to authenticated;
create policy trip_meets_read on public.trip_meets for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_meets_add on public.trip_meets for insert to authenticated
  with check (added_by = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_meets_remove on public.trip_meets for delete to authenticated
  using (
    private.is_traveller(trip_id)
    and (added_by = (select auth.uid()) or added_by is null)
  );

grant select, delete on public.trip_meet_marks to authenticated;
grant insert (trip_id, meet_id, account_id, state, late_min) on public.trip_meet_marks to authenticated;
grant update (state, late_min) on public.trip_meet_marks to authenticated;
create policy trip_meet_marks_read on public.trip_meet_marks for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_meet_marks_add on public.trip_meet_marks for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_meet_marks_change on public.trip_meet_marks for update to authenticated
  using (account_id = (select auth.uid())) with check (account_id = (select auth.uid()));
create policy trip_meet_marks_remove on public.trip_meet_marks for delete to authenticated
  using (account_id = (select auth.uid()));

grant select, delete on public.trip_spends to authenticated;
grant insert (id, trip_id, added_by, paid_by, shared_by, amount, currency, what, note, day)
  on public.trip_spends to authenticated;
create policy trip_spends_read on public.trip_spends for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_spends_add on public.trip_spends for insert to authenticated
  with check (added_by = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_spends_remove on public.trip_spends for delete to authenticated
  using (
    private.is_traveller(trip_id)
    and (added_by = (select auth.uid()) or paid_by = (select auth.uid()) or added_by is null)
  );

-- ---------------------------------------------------------------------------------------------
-- What the phones call
-- ---------------------------------------------------------------------------------------------

-- What the group may know of each day's energy: who answered and, once every traveller on the
-- trip has (and at least two have), the lowest answer. Never whose answer was which.
create function public.trip_energy_results(p_trip uuid) returns jsonb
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

-- The whole plan, now with energy, meeting points and money. Same rules as before: travellers
-- only, and with the caller's own rights, so energy answers other than the caller's are not
-- there to leak.
create or replace function public.trip_plan(p_trip uuid, p_version bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_trip public.trips;
begin
  if not private.is_traveller(p_trip) then
    return null;
  end if;
  select * into v_trip from public.trips t where t.id = p_trip;
  if p_version is not null and p_version = v_trip.plan_version then
    return jsonb_build_object('version', v_trip.plan_version, 'same', true);
  end if;
  return jsonb_build_object(
    'version', v_trip.plan_version,
    'trip', jsonb_build_object(
      'id', v_trip.id, 'title', v_trip.title,
      'starts_on', v_trip.starts_on, 'ends_on', v_trip.ends_on
    ),
    'travellers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.account_id, 'name', coalesce(p.display_name, 'Someone'), 'status', x.status
      ) order by x.created_at, x.account_id), '[]'::jsonb)
      from public.trip_travellers x
      left join public.profiles p on p.id = x.account_id
      where x.trip_id = p_trip
    ),
    'route', (
      select jsonb_build_object(
        'cities', r.cities, 'starts_on', r.starts_on, 'rev', r.rev, 'by', r.updated_by,
        'at', r.updated_at
      )
      from public.trip_routes r where r.trip_id = p_trip
    ),
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'kind', i.kind, 'by', i.added_by, 'title', i.title, 'body', i.body,
        'place', i.place_id, 'city', i.city_id, 'due', i.due_on, 'from', i.starts_on,
        'to', i.ends_on, 'type', i.booking_type, 'owner', i.owner_id, 'done', i.done,
        'done_by', i.done_by, 'amount', i.amount, 'currency', i.currency,
        'per_person', i.per_person, 'everyone', i.everyone, 'secret', i.secret,
        'closes', i.closes_at, 'decided', i.decided, 'at', i.created_at
      ) order by i.created_at, i.id), '[]'::jsonb)
      from public.trip_plan_items i where i.trip_id = p_trip
    ),
    'options', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'item', o.item_id, 'label', o.label, 'pos', o.position
      ) order by o.item_id, o.position, o.created_at, o.id), '[]'::jsonb)
      from public.trip_plan_options o where o.trip_id = p_trip
    ),
    'votes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'item', v.item_id, 'who', v.account_id, 'option', v.option_id
      ) order by v.created_at, v.account_id), '[]'::jsonb)
      from public.trip_plan_votes v where v.trip_id = p_trip
    ),
    'secret', coalesce(public.plan_secret_results(p_trip), '[]'::jsonb),
    'ticks', (
      select coalesce(jsonb_agg(k.item_id order by k.item_id), '[]'::jsonb)
      from public.trip_plan_ticks k where k.trip_id = p_trip
    ),
    'replies', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'item', r.item_id, 'by', r.author_id, 'body', r.body, 'at', r.created_at
      ) order by r.created_at, r.id), '[]'::jsonb)
      from public.trip_plan_replies r where r.trip_id = p_trip
    ),
    -- Row level security leaves only your own answers here.
    'energy_mine', (
      select coalesce(jsonb_agg(jsonb_build_object('day', e.day, 'level', e.level)
        order by e.day), '[]'::jsonb)
      from public.trip_energy e where e.trip_id = p_trip and e.day >= current_date - 1
    ),
    'energy', coalesce(public.trip_energy_results(p_trip), '[]'::jsonb),
    'meets', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'by', m.added_by, 'day', m.day, 'at', to_char(m.at, 'HH24:MI'),
        'place', m.place_id, 'label', m.label, 'lat', m.lat, 'lng', m.lng, 'made', m.created_at
      ) order by m.day, m.at, m.id), '[]'::jsonb)
      from public.trip_meets m where m.trip_id = p_trip and m.day >= current_date - 1
    ),
    'marks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'meet', k.meet_id, 'who', k.account_id, 'state', k.state, 'late', k.late_min,
        'at', k.updated_at
      ) order by k.updated_at), '[]'::jsonb)
      from public.trip_meet_marks k
      join public.trip_meets m on m.id = k.meet_id
      where k.trip_id = p_trip and m.day >= current_date - 1
    ),
    'spends', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'by', s.added_by, 'paid', s.paid_by, 'for', to_jsonb(s.shared_by),
        'amount', s.amount, 'currency', s.currency, 'what', s.what, 'note', s.note,
        'day', s.day, 'at', s.created_at
      ) order by s.created_at, s.id), '[]'::jsonb)
      from public.trip_spends s where s.trip_id = p_trip
    )
  );
end;
$$;

-- Your data now includes your energy answers, your marks, and the money rows you added or paid.
-- The earlier export is kept as it was and this one adds to it.
alter function public.export_my_data() rename to export_my_data_before_ease;
alter function public.export_my_data_before_ease() set schema private;
create function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.export_my_data_before_ease() || jsonb_build_object(
    'energy_you_gave', (
      select coalesce(jsonb_agg(jsonb_build_object('trip', e.trip_id, 'day', e.day, 'level', e.level)
        order by e.day), '[]'::jsonb)
      from public.trip_energy e where e.account_id = (select auth.uid())
    ),
    'meeting_points_you_set', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', m.trip_id, 'day', m.day, 'at', m.at, 'where', m.label
      ) order by m.created_at), '[]'::jsonb)
      from public.trip_meets m where m.added_by = (select auth.uid())
    ),
    'meeting_marks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', k.trip_id, 'state', k.state, 'late_min', k.late_min, 'when', k.updated_at
      ) order by k.updated_at), '[]'::jsonb)
      from public.trip_meet_marks k where k.account_id = (select auth.uid())
    ),
    'costs_you_added_or_paid', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', s.trip_id, 'what', s.what, 'note', s.note, 'amount', s.amount,
        'currency', s.currency, 'day', s.day, 'you_paid', s.paid_by = (select auth.uid())
      ) order by s.created_at), '[]'::jsonb)
      from public.trip_spends s
      where s.added_by = (select auth.uid()) or s.paid_by = (select auth.uid())
    )
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Who may run what
-- ---------------------------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function
  private.guard_trip_energy(),
  private.guard_trip_meet(),
  private.guard_trip_meet_mark(),
  private.guard_trip_spend(),
  private.on_traveller_left_ease()
from authenticated;
grant execute on function private.export_my_data_before_ease() to authenticated;
grant execute on function
  public.trip_plan(uuid, bigint),
  public.trip_energy_results(uuid),
  public.export_my_data()
to authenticated;
