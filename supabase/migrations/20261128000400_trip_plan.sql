-- Tandem Roads: planning a trip together.
--
-- Before the trip, the travellers plan it as a group: the route (cities and days), ideas for
-- places with who would go, polls with a closing time, bookings with a book-by date and a cost,
-- to-dos, a packing list, notes, and questions with answers. It is all for the travellers only:
-- viewers see the story afterwards, never the planning. The app's side is in src/plan.js; the
-- reasons are in docs/trip-plan.md.
--
-- Rules added here (tests: supabase/tests/98_trip_plan.sql):
--   1. Travellers only. Nobody else, not even an approved viewer, sees any of the plan.
--   2. The route is the group's. Any traveller changes it; the last change stands, and everyone
--      sees who made it.
--   3. What is shared work is anyone's to change: to-dos, bookings and packing. What someone
--      said is theirs: ideas, notes, polls and questions are changed only by whoever added them
--      (anyone can mark a question answered). Removing is for whoever added it, or anyone once
--      they have left the trip.
--   4. Votes show names, never only a number. A secret poll (a budget, say) keeps every answer
--      to the person who gave it: the group sees who has answered and, once everyone has (or the
--      poll has closed with two answers or more), only the lowest option anyone picked. A poll
--      can be made secret, never opened up again.
--   5. Packing ticks are your own. On an item each of you brings, nobody else sees whether you
--      have packed it.
--   6. Polls close at their time. No answer is taken after it.
--   7. Your part goes with you: leaving the trip takes your votes, ticks, replies, notes and
--      ideas. Shared work you added (bookings, to-dos, packing, polls, questions) stays with the
--      group with no name on it, and anything assigned to you goes back to nobody.
--   8. Nobody is ranked: the plan never counts who did what.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

alter table public.trips add column plan_version bigint not null default 0;

-- The group's route: cities in order with days in each, and the day it starts. One row a trip.
create table public.trip_routes (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  cities jsonb not null default '[]'::jsonb,
  starts_on date,
  rev bigint not null default 0,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint trip_routes_cities check (
    jsonb_typeof(cities) = 'array' and jsonb_array_length(cities) <= 40
  )
);

create table public.trip_plan_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('idea', 'poll', 'booking', 'todo', 'pack', 'note', 'question')),
  added_by uuid references public.profiles (id) on delete set null,
  title text not null,
  body text,
  -- An idea for a place in the guide, or a city.
  place_id text references public.places (id),
  city_id text,
  -- A to-do's due date, or a booking's "book by".
  due_on date,
  -- A booking's dates.
  starts_on date,
  ends_on date,
  booking_type text check (booking_type in ('stay', 'flight', 'train', 'ticket', 'food', 'other')),
  -- Who is doing it: a to-do, a booking, or a packing item one of you brings for everyone.
  owner_id uuid references public.profiles (id) on delete set null,
  done boolean not null default false,
  done_by uuid references public.profiles (id) on delete set null,
  done_at timestamptz,
  -- A booking's cost, for each person or for the whole group.
  amount numeric(12, 2) check (amount >= 0 and amount < 1000000000),
  currency text check (currency ~ '^[A-Z]{3}$'),
  per_person boolean not null default true,
  -- A packing item each of you brings (ticked by each, privately), rather than one for all.
  everyone boolean not null default false,
  -- Polls: answers kept to each person, a closing time, and the option picked after a tie.
  secret boolean not null default false,
  closes_at timestamptz,
  decided uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_id, id),
  constraint trip_plan_items_title check (
    char_length(title) between 1 and 200 and title ~ '\S'
    and title !~ '[\x01-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]'
  ),
  constraint trip_plan_items_body check (
    body is null or (char_length(body) <= 2000 and body !~ '[\x01-\x09\x0b-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]')
  ),
  constraint trip_plan_items_city check (city_id is null or city_id ~ '^[a-z0-9-]{1,80}$'),
  constraint trip_plan_items_dates check (ends_on is null or starts_on is null or ends_on >= starts_on),
  constraint trip_plan_items_money check ((amount is null) = (currency is null)),
  -- Each kind uses only its own fields.
  constraint trip_plan_items_fields check (
    (kind = 'idea' or place_id is null)
    and (kind in ('idea', 'booking') or city_id is null)
    and (kind in ('todo', 'booking') or due_on is null)
    and (kind = 'booking' or (starts_on is null and ends_on is null and booking_type is null and amount is null))
    and (kind in ('todo', 'booking', 'pack') or owner_id is null)
    and (kind in ('todo', 'booking', 'pack', 'question') or not done)
    and (kind = 'pack' or not everyone)
    and (not everyone or owner_id is null)
    and (kind = 'poll') = (closes_at is not null)
    and (kind = 'poll' or (not secret and decided is null))
  )
);
create index trip_plan_items_trip on public.trip_plan_items (trip_id, created_at);
create index trip_plan_items_added_by on public.trip_plan_items (added_by);
create index trip_plan_items_owner on public.trip_plan_items (owner_id);

create table public.trip_plan_options (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  item_id uuid not null,
  label text not null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  unique (item_id, id),
  foreign key (trip_id, item_id) references public.trip_plan_items (trip_id, id) on delete cascade,
  constraint trip_plan_options_label check (
    char_length(label) between 1 and 120 and label ~ '\S'
    and label !~ '[\x01-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]'
  )
);
create index trip_plan_options_item on public.trip_plan_options (item_id, position);

-- The decided option belongs to the same poll.
alter table public.trip_plan_items
  add constraint trip_plan_items_decided foreign key (id, decided)
    references public.trip_plan_options (item_id, id) on delete set null (decided);

-- "I'd go" on an idea (no option), or one answer to a poll.
create table public.trip_plan_votes (
  trip_id uuid not null,
  item_id uuid not null,
  account_id uuid not null references public.profiles (id) on delete cascade,
  option_id uuid,
  created_at timestamptz not null default now(),
  primary key (item_id, account_id),
  foreign key (trip_id, item_id) references public.trip_plan_items (trip_id, id) on delete cascade,
  foreign key (item_id, option_id) references public.trip_plan_options (item_id, id) on delete cascade
);
create index trip_plan_votes_trip on public.trip_plan_votes (trip_id);
create index trip_plan_votes_account on public.trip_plan_votes (account_id);

-- "Packed", on a packing item each of you brings. Seen by you alone.
create table public.trip_plan_ticks (
  trip_id uuid not null,
  item_id uuid not null,
  account_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, account_id),
  foreign key (trip_id, item_id) references public.trip_plan_items (trip_id, id) on delete cascade
);
create index trip_plan_ticks_account on public.trip_plan_ticks (account_id);

-- Replies under any item: answers to a question, thoughts on an idea or a booking. The id is
-- made on the phone, so sending again after a lost answer adds nothing.
create table public.trip_plan_replies (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  item_id uuid not null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  foreign key (trip_id, item_id) references public.trip_plan_items (trip_id, id) on delete cascade,
  constraint trip_plan_replies_body check (
    char_length(body) between 1 and 1000 and body ~ '\S'
    and body !~ '[\x01-\x09\x0b-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]'
  )
);
create index trip_plan_replies_item on public.trip_plan_replies (item_id, created_at);
create index trip_plan_replies_trip on public.trip_plan_replies (trip_id);
create index trip_plan_replies_author on public.trip_plan_replies (author_id);

-- ---------------------------------------------------------------------------------------------
-- Helpers for the rules
-- ---------------------------------------------------------------------------------------------

-- Whether a poll keeps its answers to each person.
create function private.plan_secret(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select i.secret from public.trip_plan_items i where i.id = p_item), false);
$$;

-- Whether someone is on the trip now (not only invited).
create function private.travels_on(p_trip uuid, p_account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_travellers t
    where t.trip_id = p_trip and t.account_id = p_account and t.status = 'active'
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Triggers: what the rules cannot say on their own
-- ---------------------------------------------------------------------------------------------

-- New items: at most 1,000 on a trip, a guide place for an idea, the person doing it on the trip,
-- and a poll that is still open when asked.
create function private.guard_plan_item_new() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.trip_plan_items i where i.trip_id = new.trip_id) >= 1000 then
    raise exception 'This plan already has 1,000 things on it' using errcode = 'check_violation';
  end if;
  if new.place_id is not null and not exists (
    select 1 from public.places p where p.id = new.place_id and p.kind = 'guide'
  ) then
    raise exception 'Ideas are for places in the guide' using errcode = 'check_violation';
  end if;
  if new.owner_id is not null and not private.travels_on(new.trip_id, new.owner_id) then
    raise exception 'Only someone on the trip can take this on' using errcode = 'check_violation';
  end if;
  if new.kind = 'poll' and (new.closes_at <= now() or new.closes_at > now() + interval '60 days') then
    raise exception 'A poll closes within 60 days' using errcode = 'check_violation';
  end if;
  if new.decided is not null then
    raise exception 'A new poll has nothing decided yet' using errcode = 'check_violation';
  end if;
  new.done_by := case when new.done then auth.uid() end;
  new.done_at := case when new.done then now() end;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;
create trigger guard_plan_item_new before insert on public.trip_plan_items
  for each row execute function private.guard_plan_item_new();

-- Changes: shared work is anyone's to change; what someone said is theirs (anyone may mark a
-- question answered). A secret poll stays secret, the asker alone closes or decides it, and
-- the person doing something must be on the trip.
create function private.guard_plan_item_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_own boolean := old.added_by is null or old.added_by = v_me;
begin
  -- Someone leaving the trip: on_traveller_left_plan() takes their name off.
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if (new.id, new.trip_id, new.kind, new.created_at) is distinct from
     (old.id, old.trip_id, old.kind, old.created_at)
     or new.added_by is distinct from old.added_by then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  if not v_own and old.kind in ('idea', 'note', 'poll', 'question') then
    if old.kind <> 'question'
       or (to_jsonb(new) - 'done' - 'done_by' - 'done_at' - 'updated_at')
          is distinct from (to_jsonb(old) - 'done' - 'done_by' - 'done_at' - 'updated_at') then
      raise exception 'Only whoever added this can change it' using errcode = 'insufficient_privilege';
    end if;
  end if;
  if old.secret and not new.secret then
    raise exception 'A secret poll stays secret' using errcode = 'check_violation';
  end if;
  if new.secret and not old.secret and exists (
    select 1 from public.trip_plan_votes v where v.item_id = old.id
  ) then
    raise exception 'Answers given in the open stay in the open. Ask a new secret poll instead'
      using errcode = 'check_violation';
  end if;
  if new.place_id is distinct from old.place_id and new.place_id is not null and not exists (
    select 1 from public.places p where p.id = new.place_id and p.kind = 'guide'
  ) then
    raise exception 'Ideas are for places in the guide' using errcode = 'check_violation';
  end if;
  if new.owner_id is distinct from old.owner_id and new.owner_id is not null
     and not private.travels_on(new.trip_id, new.owner_id) then
    raise exception 'Only someone on the trip can take this on' using errcode = 'check_violation';
  end if;
  if new.closes_at is distinct from old.closes_at
     and (new.closes_at > now() + interval '60 days') then
    raise exception 'A poll closes within 60 days' using errcode = 'check_violation';
  end if;
  if new.decided is distinct from old.decided and new.decided is not null
     and new.closes_at > now() then
    raise exception 'A poll is decided once it has closed' using errcode = 'check_violation';
  end if;
  if new.done and not old.done then
    new.done_by := v_me;
    new.done_at := now();
  elsif not new.done then
    new.done_by := null;
    new.done_at := null;
  else
    new.done_by := old.done_by;
    new.done_at := old.done_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger guard_plan_item_change before update on public.trip_plan_items
  for each row execute function private.guard_plan_item_change();

-- Options: up to 12 a poll, added by the asker while it is open.
create function private.guard_plan_option() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v public.trip_plan_items;
begin
  select * into v from public.trip_plan_items i where i.id = new.item_id;
  if v.kind <> 'poll' then
    raise exception 'Only a poll has options' using errcode = 'check_violation';
  end if;
  if v.closes_at <= now() then
    raise exception 'This poll has closed' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.trip_plan_options o where o.item_id = new.item_id) >= 12 then
    raise exception 'A poll has at most 12 options' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_plan_option before insert on public.trip_plan_options
  for each row execute function private.guard_plan_option();

-- Votes: "I'd go" on an idea, one option of a poll that is still open.
create function private.guard_plan_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v public.trip_plan_items;
begin
  select * into v from public.trip_plan_items i where i.id = new.item_id;
  if v.kind = 'idea' and new.option_id is null then
    return new;
  end if;
  if v.kind <> 'poll' or new.option_id is null then
    raise exception 'That is not something to vote on' using errcode = 'check_violation';
  end if;
  if v.closes_at <= now() then
    raise exception 'This poll has closed' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and (new.item_id, new.account_id, new.trip_id)
     is distinct from (old.item_id, old.account_id, old.trip_id) then
    raise exception 'That cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
create trigger guard_plan_vote before insert or update on public.trip_plan_votes
  for each row execute function private.guard_plan_vote();

-- A closed poll keeps its answers: none can be taken back after the closing time.
create function private.guard_plan_unvote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.trip_plan_items i
    where i.id = old.item_id and i.kind = 'poll' and i.closes_at <= now()
  ) and private.travels_on(old.trip_id, old.account_id)
    and exists (select 1 from public.trips t where t.id = old.trip_id) then
    -- Leaving the trip still takes the answer (the traveller row is gone by then).
    raise exception 'This poll has closed' using errcode = 'check_violation';
  end if;
  return old;
end;
$$;
create trigger guard_plan_unvote before delete on public.trip_plan_votes
  for each row execute function private.guard_plan_unvote();

-- Ticks only on packing items each of you brings.
create function private.guard_plan_tick() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.trip_plan_items i where i.id = new.item_id and i.kind = 'pack' and i.everyone
  ) then
    raise exception 'That is not on everyone''s packing list' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_plan_tick before insert on public.trip_plan_ticks
  for each row execute function private.guard_plan_tick();

-- Replies: at most 500 from one person on one trip, and 30 in any ten minutes.
create function private.guard_plan_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (
    select count(*) from public.trip_plan_replies r
    where r.trip_id = new.trip_id and r.author_id = new.author_id
  ) >= 500 then
    raise exception 'That is a lot of replies on one trip' using errcode = 'check_violation';
  end if;
  if (
    select count(*) from public.trip_plan_replies r
    where r.author_id = new.author_id and r.created_at > now() - interval '10 minutes'
  ) >= 30 then
    raise exception 'Slow down a little, then try again' using errcode = 'check_violation';
  end if;
  new.created_at := now();
  return new;
end;
$$;
create trigger guard_plan_reply before insert on public.trip_plan_replies
  for each row execute function private.guard_plan_reply();

-- Leaving the trip takes your part with you (rule 7). Runs for leaving Tandem Roads too, which
-- is leaving every trip first.
create function private.on_traveller_left_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.trips t where t.id = old.trip_id) then
    return old;
  end if;
  delete from public.trip_plan_votes x where x.trip_id = old.trip_id and x.account_id = old.account_id;
  delete from public.trip_plan_ticks x where x.trip_id = old.trip_id and x.account_id = old.account_id;
  delete from public.trip_plan_replies x where x.trip_id = old.trip_id and x.author_id = old.account_id;
  delete from public.trip_plan_items x
    where x.trip_id = old.trip_id and x.added_by = old.account_id and x.kind in ('note', 'idea');
  update public.trip_plan_items x set owner_id = null
    where x.trip_id = old.trip_id and x.owner_id = old.account_id;
  update public.trip_plan_items x set added_by = null
    where x.trip_id = old.trip_id and x.added_by = old.account_id;
  update public.trip_plan_items x set done_by = null
    where x.trip_id = old.trip_id and x.done_by = old.account_id;
  update public.trip_routes x set updated_by = null
    where x.trip_id = old.trip_id and x.updated_by = old.account_id;
  return old;
end;
$$;
create trigger on_traveller_left_plan after delete on public.trip_travellers
  for each row execute function private.on_traveller_left_plan();

-- The plan version counts up with every change to a trip's plan, so phones fetch it only when
-- something changed.
create function private.bump_trip_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_trip uuid;
begin
  if tg_op = 'DELETE' then
    v_trip := (to_jsonb(old) ->> 'trip_id')::uuid;
  else
    v_trip := (to_jsonb(new) ->> 'trip_id')::uuid;
  end if;
  update public.trips t set plan_version = t.plan_version + 1 where t.id = v_trip;
  return null;
end;
$$;
create trigger bump_trip_plan after insert or update or delete on public.trip_routes
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or update or delete on public.trip_plan_items
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or update or delete on public.trip_plan_options
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or update or delete on public.trip_plan_votes
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or delete on public.trip_plan_ticks
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or delete on public.trip_plan_replies
  for each row execute function private.bump_trip_plan();
create trigger bump_trip_plan after insert or update or delete on public.trip_travellers
  for each row execute function private.bump_trip_plan();

create function private.bump_trip_plan_itself() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.title, new.starts_on, new.ends_on) is distinct from (old.title, old.starts_on, old.ends_on) then
    new.plan_version := old.plan_version + 1;
  end if;
  return new;
end;
$$;
create trigger bump_trip_plan_itself before update on public.trips
  for each row execute function private.bump_trip_plan_itself();

-- ---------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------

alter table public.trip_routes enable row level security;
alter table public.trip_plan_items enable row level security;
alter table public.trip_plan_options enable row level security;
alter table public.trip_plan_votes enable row level security;
alter table public.trip_plan_ticks enable row level security;
alter table public.trip_plan_replies enable row level security;
revoke all on public.trip_routes, public.trip_plan_items, public.trip_plan_options,
  public.trip_plan_votes, public.trip_plan_ticks, public.trip_plan_replies
  from anon, authenticated, public;

-- The route is read here and changed through set_trip_route(), which checks its shape.
grant select on public.trip_routes to authenticated;
create policy trip_routes_read on public.trip_routes for select to authenticated
  using (private.is_traveller(trip_id));

grant select, delete on public.trip_plan_items to authenticated;
grant insert (id, trip_id, kind, added_by, title, body, place_id, city_id, due_on, starts_on,
  ends_on, booking_type, owner_id, done, amount, currency, per_person, everyone, secret, closes_at)
  on public.trip_plan_items to authenticated;
grant update (title, body, place_id, city_id, due_on, starts_on, ends_on, booking_type, owner_id,
  done, amount, currency, per_person, everyone, secret, closes_at, decided)
  on public.trip_plan_items to authenticated;
create policy trip_plan_items_read on public.trip_plan_items for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_plan_items_add on public.trip_plan_items for insert to authenticated
  with check (added_by = (select auth.uid()) and private.is_traveller(trip_id));
-- Who may change what is in guard_plan_item_change(); here, only that it is your trip.
create policy trip_plan_items_edit on public.trip_plan_items for update to authenticated
  using (private.is_traveller(trip_id)) with check (private.is_traveller(trip_id));
create policy trip_plan_items_remove on public.trip_plan_items for delete to authenticated
  using (
    private.is_traveller(trip_id)
    and (added_by = (select auth.uid()) or added_by is null)
  );

grant select, delete on public.trip_plan_options to authenticated;
grant insert (id, trip_id, item_id, label, position) on public.trip_plan_options to authenticated;
create policy trip_plan_options_read on public.trip_plan_options for select to authenticated
  using (private.is_traveller(trip_id));
-- The asker adds and removes options; once they have left, anyone on the trip.
create policy trip_plan_options_add on public.trip_plan_options for insert to authenticated
  with check (
    private.is_traveller(trip_id)
    and exists (
      select 1 from public.trip_plan_items i
      where i.id = item_id and (i.added_by = (select auth.uid()) or i.added_by is null)
    )
  );
create policy trip_plan_options_remove on public.trip_plan_options for delete to authenticated
  using (
    private.is_traveller(trip_id)
    and exists (
      select 1 from public.trip_plan_items i
      where i.id = item_id and (i.added_by = (select auth.uid()) or i.added_by is null)
        and i.closes_at > now()
    )
  );

grant select, delete on public.trip_plan_votes to authenticated;
grant insert (trip_id, item_id, account_id, option_id) on public.trip_plan_votes to authenticated;
grant update (option_id) on public.trip_plan_votes to authenticated;
-- Everyone's votes are seen by the travellers, except on a secret poll: only your own.
create policy trip_plan_votes_read on public.trip_plan_votes for select to authenticated
  using (
    private.is_traveller(trip_id)
    and (account_id = (select auth.uid()) or not private.plan_secret(item_id))
  );
create policy trip_plan_votes_add on public.trip_plan_votes for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_plan_votes_change on public.trip_plan_votes for update to authenticated
  using (account_id = (select auth.uid()) and private.is_traveller(trip_id))
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_plan_votes_remove on public.trip_plan_votes for delete to authenticated
  using (account_id = (select auth.uid()));

grant select, delete on public.trip_plan_ticks to authenticated;
grant insert (trip_id, item_id, account_id) on public.trip_plan_ticks to authenticated;
create policy trip_plan_ticks_read on public.trip_plan_ticks for select to authenticated
  using (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_plan_ticks_add on public.trip_plan_ticks for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_plan_ticks_remove on public.trip_plan_ticks for delete to authenticated
  using (account_id = (select auth.uid()));

grant select, delete on public.trip_plan_replies to authenticated;
grant insert (id, trip_id, item_id, author_id, body) on public.trip_plan_replies to authenticated;
create policy trip_plan_replies_read on public.trip_plan_replies for select to authenticated
  using (private.is_traveller(trip_id));
create policy trip_plan_replies_add on public.trip_plan_replies for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_traveller(trip_id));
create policy trip_plan_replies_remove on public.trip_plan_replies for delete to authenticated
  using (author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- What the phones call
-- ---------------------------------------------------------------------------------------------

-- Set the group's route. The last change stands; the answer says which version it made.
create function public.set_trip_route(p_trip uuid, p_cities jsonb, p_starts_on date default null)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_rev bigint;
  v_n int;
begin
  if not private.is_traveller(p_trip) then
    raise exception 'That trip is not one of yours' using errcode = 'insufficient_privilege';
  end if;
  if p_cities is null or jsonb_typeof(p_cities) <> 'array' or jsonb_array_length(p_cities) > 40 then
    raise exception 'A route is a list of up to 40 cities' using errcode = 'check_violation';
  end if;
  select count(*) into v_n from jsonb_array_elements(p_cities) c
  where jsonb_typeof(c) <> 'object'
    or (c ->> 'city') is null or (c ->> 'city') !~ '^[a-z0-9-]{1,80}$'
    or jsonb_typeof(c -> 'days') <> 'number'
    or (c ->> 'days') !~ '^[0-9]{1,2}$' or (c ->> 'days')::int not between 1 and 60
    or (select count(*) from jsonb_object_keys(c)) <> 2;
  if v_n > 0 then
    raise exception 'Each city in a route has an id and 1 to 60 days' using errcode = 'check_violation';
  end if;
  if (select count(distinct c ->> 'city') from jsonb_array_elements(p_cities) c)
     <> jsonb_array_length(p_cities) then
    raise exception 'A city is in the route once' using errcode = 'check_violation';
  end if;
  insert into public.trip_routes as r (trip_id, cities, starts_on, rev, updated_by, updated_at)
  values (p_trip, p_cities, p_starts_on, 1, auth.uid(), now())
  on conflict (trip_id) do update
    set cities = excluded.cities, starts_on = excluded.starts_on, rev = r.rev + 1,
        updated_by = excluded.updated_by, updated_at = now()
  returning rev into v_rev;
  return v_rev;
end;
$$;

-- A trip's whole plan in one answer, or { version, same: true } when the phone already has this
-- version. Travellers only: anyone else gets null. Runs with the caller's own rights, so a
-- secret poll's answers other than the caller's are not there to leak; what the group may know
-- of them comes from plan_secret_results().
create function public.trip_plan(p_trip uuid, p_version bigint default null) returns jsonb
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
    -- Row level security leaves out other people's answers to secret polls.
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
    )
  );
end;
$$;

-- What the group may know of each secret poll on a trip: who has answered, and the lowest option
-- anyone picked, once everyone on the trip has answered or the poll has closed with at least two
-- answers. Never which answer was whose.
create function public.plan_secret_results(p_trip uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_traveller(p_trip) then
    return null;
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'item', i.id,
      'answered', (
        select coalesce(jsonb_agg(v.account_id order by v.account_id), '[]'::jsonb)
        from public.trip_plan_votes v where v.item_id = i.id
      ),
      'lowest', case
        when (
          (select count(*) from public.trip_plan_votes v where v.item_id = i.id) >= 2
          and (
            i.closes_at <= now()
            or not exists (
              select 1 from public.trip_travellers x
              where x.trip_id = i.trip_id and x.status = 'active'
                and not exists (
                  select 1 from public.trip_plan_votes v
                  where v.item_id = i.id and v.account_id = x.account_id
                )
            )
          )
        ) then (
          select o.id from public.trip_plan_votes v
          join public.trip_plan_options o on o.id = v.option_id
          where v.item_id = i.id
          order by o.position, o.created_at, o.id
          limit 1
        )
      end
    ) order by i.created_at, i.id), '[]'::jsonb)
    from public.trip_plan_items i
    where i.trip_id = p_trip and i.kind = 'poll' and i.secret
  );
end;
$$;

-- What is waiting for you across your trips, now with the plan: invites, approvals, viewers and
-- suggestions as before; polls still open that you have not answered; and what you took on that
-- is due within a week (or overdue).
create or replace function public.trip_needs() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'invites', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', i.trip_id, 'title', i.title, 'by', i.invited_by_name, 'ready', i.ready
      )), '[]'::jsonb)
      from public.my_trip_invites() i
    ),
    'approvals', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', x.trip_id, 'title', t.title, 'id', x.account_id, 'name', p.display_name,
        'by', ip.display_name
      ) order by x.created_at), '[]'::jsonb)
      from public.trip_travellers x
      join public.trips t on t.id = x.trip_id
      left join public.profiles p on p.id = x.account_id
      left join public.profiles ip on ip.id = x.invited_by
      where x.status = 'invited'
        and private.is_traveller(x.trip_id)
        and not exists (
          select 1 from public.trip_traveller_approvals a
          where a.trip_id = x.trip_id and a.invitee_id = x.account_id
            and a.traveller_id = (select auth.uid())
        )
    ),
    'viewers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', v.trip_id, 'title', t.title, 'id', v.viewer_id, 'name', p.display_name,
        'by', ip.display_name
      ) order by v.created_at), '[]'::jsonb)
      from public.trip_viewers v
      join public.trips t on t.id = v.trip_id
      left join public.profiles p on p.id = v.viewer_id
      left join public.profiles ip on ip.id = v.invited_by
      where private.is_traveller(v.trip_id)
        and not exists (
          select 1 from public.trip_viewer_approvals a
          where a.trip_id = v.trip_id and a.viewer_id = v.viewer_id
            and a.traveller_id = (select auth.uid())
        )
    ),
    'corrections', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'trip', c.trip_id, 'title', t.title, 'stop', c.stop_id,
        'by', pp.display_name
      ) order by c.created_at), '[]'::jsonb)
      from public.trip_stop_corrections c
      join public.trip_stops s on s.id = c.stop_id
      join public.trips t on t.id = c.trip_id
      left join public.profiles pp on pp.id = c.proposed_by
      where c.status = 'open'
        and c.proposed_by <> (select auth.uid())
        and (s.logged_by = (select auth.uid()) or s.logged_by is null)
    ),
    'polls', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'trip', i.trip_id, 'title', t.title, 'question', i.title,
        'closes', i.closes_at
      ) order by i.closes_at), '[]'::jsonb)
      from public.trip_plan_items i
      join public.trips t on t.id = i.trip_id
      where i.kind = 'poll' and i.closes_at > now()
        and private.is_traveller(i.trip_id)
        and not exists (
          select 1 from public.trip_plan_votes v
          where v.item_id = i.id and v.account_id = (select auth.uid())
        )
    ),
    'due', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'trip', i.trip_id, 'title', t.title, 'kind', i.kind, 'what', i.title,
        'due', i.due_on
      ) order by i.due_on), '[]'::jsonb)
      from public.trip_plan_items i
      join public.trips t on t.id = i.trip_id
      where i.owner_id = (select auth.uid()) and not i.done
        and i.due_on is not null and i.due_on <= current_date + 7
        and private.is_traveller(i.trip_id)
    )
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Your data now includes what you planned
-- ---------------------------------------------------------------------------------------------

create or replace function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = (select auth.uid())),
    'private', (select to_jsonb(a) - 'id' from public.account_private a where a.id = (select auth.uid())),
    'people', (select coalesce(jsonb_agg(to_jsonb(m) - 'id'), '[]'::jsonb) from public.my_people() m),
    'invite_links', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'note', i.note, 'made', i.created_at, 'ends', i.expires_at, 'used', i.used_at
      ) order by i.created_at), '[]'::jsonb)
      from public.friend_invites i where i.inviter_id = (select auth.uid())
    ),
    'reports_sent', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'about', r.about_kind, 'reason', r.reason, 'status', r.status, 'sent', r.created_at
      ) order by r.created_at), '[]'::jsonb)
      from public.reports r where r.reporter_id = (select auth.uid())
    ),
    'trips', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', t.title, 'starts_on', t.starts_on, 'ends_on', t.ends_on,
        'your_sharing_choice', s.audience_choice
      ) order by t.starts_on), '[]'::jsonb)
      from public.trip_travellers me
      join public.trips t on t.id = me.trip_id
      left join public.trip_traveller_settings s on s.trip_id = me.trip_id and s.account_id = me.account_id
      where me.account_id = (select auth.uid()) and me.status = 'active'
    ),
    'stops_you_logged', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', st.trip_id, 'place', st.place_id, 'day', st.day, 'arrived', st.arrived_at,
        'left', st.left_at, 'note', st.note
      ) order by st.day, st.arrived_at, st.position), '[]'::jsonb)
      from public.trip_stops st where st.logged_by = (select auth.uid())
    ),
    'photos_you_added', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', ph.trip_id, 'caption', ph.caption, 'taken', ph.taken_at, 'added', ph.created_at
      ) order by ph.created_at), '[]'::jsonb)
      from public.photos ph where ph.added_by = (select auth.uid())
    ),
    'places_you_added', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', pl.name, 'local_name', pl.local_name, 'lat', pl.lat, 'lon', pl.lon,
        'kind', pl.kind, 'review', pl.review_status
      ) order by pl.created_at), '[]'::jsonb)
      from public.places pl where pl.created_by = (select auth.uid())
    ),
    'corrections_you_suggested', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', c.trip_id, 'place', c.place_id, 'day', c.day, 'arrived', c.arrived_at,
        'left', c.left_at, 'remove', c.remove, 'reason', c.reason, 'status', c.status,
        'sent', c.created_at
      ) order by c.created_at), '[]'::jsonb)
      from public.trip_stop_corrections c where c.proposed_by = (select auth.uid())
    ),
    'stories_shared_with_you', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', t.title, 'starts_on', t.starts_on, 'ends_on', t.ends_on
      ) order by t.starts_on), '[]'::jsonb)
      from public.trip_viewers v join public.trips t on t.id = v.trip_id
      where v.viewer_id = (select auth.uid())
    ),
    'loves_you_gave', (
      select coalesce(jsonb_agg(jsonb_build_object('trip', l.trip_id, 'stop', l.stop_id, 'when', l.created_at)
        order by l.created_at), '[]'::jsonb)
      from public.trip_loves l where l.account_id = (select auth.uid())
    ),
    'comments_you_wrote', (
      select coalesce(jsonb_agg(jsonb_build_object('trip', c.trip_id, 'stop', c.stop_id, 'text', c.body, 'when', c.created_at)
        order by c.created_at), '[]'::jsonb)
      from public.trip_comments c where c.author_id = (select auth.uid())
    ),
    'places_you_saved_from_stories', (
      select coalesce(jsonb_agg(jsonb_build_object('trip', s.trip_id, 'stop', s.stop_id, 'when', s.created_at)
        order by s.created_at), '[]'::jsonb)
      from public.trip_saves s where s.account_id = (select auth.uid())
    ),
    'stops_you_were_not_at', (
      select coalesce(jsonb_agg(jsonb_build_object('trip', a.trip_id, 'stop', a.stop_id)
        order by a.created_at), '[]'::jsonb)
      from public.trip_stop_absences a where a.account_id = (select auth.uid())
    ),
    'plan_items_you_added', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', i.trip_id, 'kind', i.kind, 'title', i.title, 'text', i.body, 'place', i.place_id,
        'city', i.city_id, 'due', i.due_on, 'from', i.starts_on, 'to', i.ends_on,
        'amount', i.amount, 'currency', i.currency, 'added', i.created_at
      ) order by i.created_at), '[]'::jsonb)
      from public.trip_plan_items i where i.added_by = (select auth.uid())
    ),
    'plan_votes_you_gave', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', v.trip_id, 'about', i.title, 'answer', o.label, 'when', v.created_at
      ) order by v.created_at), '[]'::jsonb)
      from public.trip_plan_votes v
      join public.trip_plan_items i on i.id = v.item_id
      left join public.trip_plan_options o on o.id = v.option_id
      where v.account_id = (select auth.uid())
    ),
    'plan_replies_you_wrote', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'trip', r.trip_id, 'text', r.body, 'when', r.created_at
      ) order by r.created_at), '[]'::jsonb)
      from public.trip_plan_replies r where r.author_id = (select auth.uid())
    ),
    'packing_you_ticked', (
      select coalesce(jsonb_agg(jsonb_build_object('trip', k.trip_id, 'item', i.title)
        order by k.created_at), '[]'::jsonb)
      from public.trip_plan_ticks k join public.trip_plan_items i on i.id = k.item_id
      where k.account_id = (select auth.uid())
    )
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Who may run what
-- ---------------------------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function
  private.guard_plan_item_new(),
  private.guard_plan_item_change(),
  private.guard_plan_option(),
  private.guard_plan_vote(),
  private.guard_plan_unvote(),
  private.guard_plan_tick(),
  private.guard_plan_reply(),
  private.on_traveller_left_plan(),
  private.bump_trip_plan(),
  private.bump_trip_plan_itself()
from authenticated;
grant execute on function private.plan_secret(uuid), private.travels_on(uuid, uuid) to authenticated;
grant execute on function
  public.set_trip_route(uuid, jsonb, date),
  public.trip_plan(uuid, bigint),
  public.plan_secret_results(uuid),
  public.trip_needs(),
  public.export_my_data()
to authenticated;
