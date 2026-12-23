-- Holes found by going at the rules from the inside, before friends join: what an invited friend,
-- a viewer, the one who asked a secret poll, or someone who has been blocked could learn or do
-- that the design never meant (supabase/tests/99_friend_safety.sql tries each one).
--   1. Being invited to a trip opened the profiles of everyone on it, before they had said yes.
--      Now it opens once you are on the trip. The invite itself still says who sent it.
--   2. A viewer could see who else had been suggested as a viewer, before everyone had agreed,
--      when even that person is not told.
--   3. The one who asked a secret poll could work out one person's answer: by taking options away
--      and seeing whose answer went with them, or by closing the poll after a single answer that
--      was not their own.
--   4. "After the trip" went by the date in London, so a trip in the Americas opened to viewers on
--      its last evening; and one traveller could bring the end date forward while the others were
--      still away. Now the last day has to be over everywhere, and a day with a stop logged on it
--      is a day of the trip.
--   5. A yes given to an invited friend outlived a block, and an invite from someone you had
--      blocked stayed on your screen.
--   6. A traveller could put a file under a photo someone else had added.

-- ---------------------------------------------------------------------------------------------
-- Profiles and the viewers' list
-- ---------------------------------------------------------------------------------------------

-- Whether every traveller has said yes to this viewer. Says nothing about whether the trip is
-- open to viewers yet; private.is_viewer does.
create function private.viewer_approved(p_trip uuid, p_viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.trip_travellers t
    where t.trip_id = p_trip and t.status = 'active'
      and not exists (
        select 1 from public.trip_viewer_approvals a
        where a.trip_id = p_trip and a.viewer_id = p_viewer and a.traveller_id = t.account_id
      )
  );
$$;

-- Whose profile the caller may open: their own, a friend's, that of someone asking to be one, the
-- others on a trip they are on (not merely invited to), and the people on a trip they may view.
create or replace function private.knows(p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_other = (select auth.uid())
    or (
      not private.is_leaving(p_other)
      and exists (
        select 1 from public.friendships f
        where (
            f.status = 'accepted'
            and ((f.requester_id = (select auth.uid()) and f.addressee_id = p_other)
              or (f.addressee_id = (select auth.uid()) and f.requester_id = p_other))
          )
          or (f.status = 'pending' and f.addressee_id = (select auth.uid()) and f.requester_id = p_other
              and not private.has_blocked((select auth.uid()), p_other))
      )
    )
    or exists (
      select 1 from public.trip_travellers o
      where o.account_id = p_other
        and (private.is_traveller(o.trip_id) or (o.status = 'active' and private.is_viewer(o.trip_id)))
    )
    or exists (
      select 1 from public.trip_viewers o
      where o.viewer_id = p_other
        and (
          private.is_traveller(o.trip_id)
          or (private.is_viewer(o.trip_id) and private.viewer_approved(o.trip_id, o.viewer_id))
        )
    );
$$;

-- A viewer sees the other viewers everyone has agreed to, never a suggestion.
drop policy trip_viewers_read on public.trip_viewers;
create policy trip_viewers_read on public.trip_viewers for select to authenticated
  using (
    private.is_traveller(trip_id)
    or (private.is_viewer(trip_id) and private.viewer_approved(trip_id, viewer_id))
  );

-- ---------------------------------------------------------------------------------------------
-- When a trip is over
-- ---------------------------------------------------------------------------------------------

-- The date where the day ends last (twelve hours behind UTC). A trip has no time zone of its own,
-- so its last day counts as over once it is over everywhere.
create function private.last_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Etc/GMT+12')::date;
$$;

-- A trip is over once its end date and the last day with a stop on it have both passed. A trip
-- with no end date is still going. Stops dated beyond tomorrow are typing mistakes, not travel.
create function private.trip_over(p_trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip and t.ends_on < private.last_today()
      and not exists (
        select 1 from public.trip_stops s
        where s.trip_id = p_trip and s.day between private.last_today() and current_date + 1
      )
  );
$$;

-- The viewer rule as before (20261115000100), with "over" as above.
create or replace function private.is_viewer(p_trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select
    exists (
      select 1 from public.trip_viewers v
      where v.trip_id = p_trip and v.viewer_id = (select auth.uid())
    )
    and exists (
      select 1 from public.trip_travellers t where t.trip_id = p_trip and t.status = 'active'
    )
    and not exists (
      select 1
      from public.trip_travellers t
      where t.trip_id = p_trip
        and t.status = 'active'
        and (
          not exists (
            select 1 from public.trip_viewer_approvals a
            where a.trip_id = p_trip
              and a.viewer_id = (select auth.uid())
              and a.traveller_id = t.account_id
          )
          or not exists (
            select 1 from public.trip_traveller_settings s
            where s.trip_id = p_trip
              and s.account_id = t.account_id
              and s.audience_choice >= (
                case when private.trip_over(p_trip)
                  then 'viewers_after' else 'viewers_live' end
              )::public.trip_audience
          )
        )
    );
$$;

-- A trip that has not ended cannot be given an end date in the past, by the same clock.
create or replace function private.guard_trip_dates() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.ends_on is distinct from old.ends_on
     and new.ends_on is not null
     and new.ends_on < private.last_today()
     and (old.ends_on is null or old.ends_on >= private.last_today()) then
    raise exception 'A trip that has not ended cannot be given an end date in the past'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.trip_sharing(p_trip uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_trip public.trips;
  v_open public.trip_audience;
  v_over boolean;
begin
  if not private.is_traveller(p_trip) then
    return null;
  end if;
  select * into v_trip from public.trips t where t.id = p_trip;
  select min(coalesce(s.audience_choice, 'travellers')) into v_open
  from public.trip_travellers x
  left join public.trip_traveller_settings s on s.trip_id = x.trip_id and s.account_id = x.account_id
  where x.trip_id = p_trip and x.status = 'active';
  v_over := private.trip_over(p_trip);
  return jsonb_build_object(
    'trip', p_trip,
    'ends_on', v_trip.ends_on,
    'over', v_over,
    'open', v_open,
    -- Whether viewers who have every yes can open the story at this moment.
    'letting_in', v_open = 'viewers_live' or (v_open = 'viewers_after' and v_over),
    'choices', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.account_id, 'name', coalesce(p.display_name, 'Someone'),
        'choice', coalesce(s.audience_choice, 'travellers')
      ) order by x.created_at, x.account_id), '[]'::jsonb)
      from public.trip_travellers x
      left join public.trip_traveller_settings s on s.trip_id = x.trip_id and s.account_id = x.account_id
      left join public.profiles p on p.id = x.account_id
      where x.trip_id = p_trip and x.status = 'active'
    ),
    'viewers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', v.viewer_id, 'name', coalesce(p.display_name, 'Someone'), 'by', v.invited_by,
        'at', v.created_at,
        'yes', (
          select coalesce(jsonb_agg(a.traveller_id order by a.created_at), '[]'::jsonb)
          from public.trip_viewer_approvals a
          join public.trip_travellers x
            on x.trip_id = a.trip_id and x.account_id = a.traveller_id and x.status = 'active'
          where a.trip_id = v.trip_id and a.viewer_id = v.viewer_id
        )
      ) order by v.created_at, v.viewer_id), '[]'::jsonb)
      from public.trip_viewers v
      left join public.profiles p on p.id = v.viewer_id
      where v.trip_id = p_trip and not private.is_leaving(v.viewer_id)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Secret polls
-- ---------------------------------------------------------------------------------------------

-- An option cannot be taken from a secret poll once anyone has answered.
create function private.plan_answered(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trip_plan_votes v where v.item_id = p_item);
$$;
drop policy trip_plan_options_remove on public.trip_plan_options;
create policy trip_plan_options_remove on public.trip_plan_options for delete to authenticated
  using (
    private.is_traveller(trip_id)
    and exists (
      select 1 from public.trip_plan_items i
      where i.id = item_id and (i.added_by = (select auth.uid()) or i.added_by is null)
        and i.closes_at > now()
        and not (i.secret and private.plan_answered(i.id))
    )
  );

-- As before (20261128000400), and a secret poll that has closed stays closed.
create or replace function private.guard_plan_item_change() returns trigger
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
  -- Closed, looked at, opened again and closed again would show each new answer by itself.
  if old.secret and old.closes_at <= now() and new.closes_at is distinct from old.closes_at then
    raise exception 'A secret poll that has closed stays closed. Ask a new one instead'
      using errcode = 'check_violation';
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

-- What the group may know of each secret poll on a trip: who has answered, and the lowest option
-- anyone picked, once everyone on the trip has answered or the poll has closed with at least three
-- answers. With two of a bigger group, each would learn the other's. Never whose answer was whose.
create or replace function public.plan_secret_results(p_trip uuid) returns jsonb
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
          (
            v_n.votes >= 2 and not exists (
              select 1 from public.trip_travellers x
              where x.trip_id = i.trip_id and x.status = 'active'
                and not exists (
                  select 1 from public.trip_plan_votes v
                  where v.item_id = i.id and v.account_id = x.account_id
                )
            )
          )
          or (v_n.votes >= 3 and i.closes_at <= now())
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
    cross join lateral (
      select count(*) as votes from public.trip_plan_votes v where v.item_id = i.id
    ) v_n
    where i.trip_id = p_trip and i.kind = 'poll' and i.secret
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Blocks and invites
-- ---------------------------------------------------------------------------------------------

-- Blocking someone takes back your yes to them joining a trip, and an invite you sent them. They
-- are not told: to them, not everyone has agreed yet.
create function private.on_block_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.trip_traveller_approvals a
  where a.traveller_id = new.blocker_id and a.invitee_id = new.blocked_id;
  delete from public.trip_travellers t
  where t.account_id = new.blocked_id and t.invited_by = new.blocker_id and t.status = 'invited';
  return new;
end;
$$;
create trigger on_block_invite after insert on public.blocks
  for each row execute function private.on_block_invite();

-- An invite from someone you have blocked is not shown to you. To them it still waits.
create or replace function public.my_trip_invites()
returns table (trip_id uuid, title text, invited_by_name text, ready boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, p.display_name,
    not exists (
      select 1 from public.trip_travellers a
      where a.trip_id = t.id and a.status = 'active'
        and not exists (
          select 1 from public.trip_traveller_approvals ap
          where ap.trip_id = t.id and ap.invitee_id = me.account_id and ap.traveller_id = a.account_id
        )
    )
  from public.trip_travellers me
  join public.trips t on t.id = me.trip_id
  left join public.profiles p on p.id = me.invited_by
  where me.account_id = (select auth.uid()) and me.status = 'invited'
    and not private.has_blocked(me.account_id, me.invited_by);
$$;

create or replace function public.accept_trip_invite(p_trip uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
begin
  if not exists (
    select 1 from public.trip_travellers t
    where t.trip_id = p_trip and t.account_id = v_me and t.status = 'invited'
      and not private.has_blocked(v_me, t.invited_by)
  ) then
    raise exception 'No invite to accept' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.trip_travellers a
    where a.trip_id = p_trip and a.status = 'active'
      and not exists (
        select 1 from public.trip_traveller_approvals ap
        where ap.trip_id = p_trip and ap.invitee_id = v_me and ap.traveller_id = a.account_id
      )
  ) then
    raise exception 'Not every traveller has approved this invite yet' using errcode = 'insufficient_privilege';
  end if;
  update public.trip_travellers t set status = 'active' where t.trip_id = p_trip and t.account_id = v_me;
  insert into public.trip_traveller_settings (trip_id, account_id) values (p_trip, v_me)
    on conflict do nothing;
  delete from public.trip_traveller_approvals ap where ap.trip_id = p_trip and ap.invitee_id = v_me;
  delete from public.trip_viewers v where v.trip_id = p_trip and v.viewer_id = v_me;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Photo files
-- ---------------------------------------------------------------------------------------------

-- Whether this file is for a photo someone else has already added.
create function private.photo_file_is_anothers(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.photos p
    where p.id = private.photo_file_photo(p_name) and p.added_by is distinct from (select auth.uid())
  );
$$;
drop policy trip_photos_add on storage.objects;
create policy trip_photos_add on storage.objects for insert to authenticated
  with check (
    bucket_id = 'trip-photos'
    and owner_id = (select auth.uid())::text
    and private.is_traveller(private.photo_file_trip(name))
    and not private.photo_file_is_anothers(name)
  );

-- ---------------------------------------------------------------------------------------------
-- Who may run what
-- ---------------------------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function private.on_block_invite() from authenticated;
grant execute on function
  private.viewer_approved(uuid, uuid),
  private.last_today(),
  private.trip_over(uuid),
  private.plan_answered(uuid),
  private.photo_file_is_anothers(text)
to authenticated;
