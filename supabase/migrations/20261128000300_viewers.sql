-- Tandem Roads: friends who did not travel see the story.
--
-- Who may see a trip was settled in the first migration (private.is_viewer): a viewer is a friend
-- one traveller proposed, every traveller said yes to, and every traveller's sharing choice lets
-- in right now. This adds what a viewer can do once they are in, and what the screens ask for.
-- The app's side is in src/viewers.js; the reasons are in docs/viewers.md.
--
-- Rules added here (tests: supabase/tests/97_viewers.sql):
--   1. Anyone who can see the trip can love a stop and comment on it. Loves are shown as faces,
--      never added up anywhere.
--   2. "Want to go" from a friend's story is the viewer's own. The travellers see who it sent where
--      (the ripple); other viewers never do.
--   3. You remove your own comment, and any traveller can remove any comment on their trip.
--   4. Your part goes with you: when a viewer is removed or steps away, or a traveller leaves,
--      their loves, comments and saves on that trip go too. A viewer who becomes a traveller keeps
--      theirs.
--   5. Blocks never show. You never see the loves, comments or saves of someone you blocked, and
--      blocking a viewer of your trip takes them off it, which to them looks like any traveller
--      closing the trip. Someone leaving Tandem Roads disappears from every story at once.
--   6. Nothing here is open to someone who cannot see the trip, and none of it is ever public.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.trip_loves (
  trip_id uuid not null,
  stop_id uuid not null,
  account_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (stop_id, account_id),
  foreign key (trip_id, stop_id) references public.trip_stops (trip_id, id) on delete cascade
);
create index trip_loves_trip on public.trip_loves (trip_id);
create index trip_loves_account on public.trip_loves (account_id);

-- The id is made on the phone, so sending a comment again after a lost answer adds nothing.
create table public.trip_comments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  stop_id uuid not null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  foreign key (trip_id, stop_id) references public.trip_stops (trip_id, id) on delete cascade,
  constraint trip_comments_length check (char_length(body) between 1 and 500 and body ~ '\S'),
  constraint trip_comments_plain check (
    body !~ '[\x01-\x09\x0b-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]'
  )
);
create index trip_comments_trip on public.trip_comments (trip_id, created_at);
create index trip_comments_author on public.trip_comments (author_id);

-- "Want to go", tapped on a stop of a friend's story. The list itself lives on the viewer's phone;
-- this row is what tells the travellers their story sent someone somewhere.
create table public.trip_saves (
  trip_id uuid not null,
  stop_id uuid not null,
  account_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (stop_id, account_id),
  foreign key (trip_id, stop_id) references public.trip_stops (trip_id, id) on delete cascade
);
create index trip_saves_trip on public.trip_saves (trip_id);
create index trip_saves_account on public.trip_saves (account_id);

-- Whether the caller should see what this person wrote or loved: not if the caller blocked them,
-- and not once they are leaving Tandem Roads.
create function private.shows(p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.is_leaving(p_other)
    and not private.has_blocked((select auth.uid()), p_other);
$$;

-- ---------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------

alter table public.trip_loves enable row level security;
alter table public.trip_comments enable row level security;
alter table public.trip_saves enable row level security;
revoke all on public.trip_loves, public.trip_comments, public.trip_saves
  from anon, authenticated, public;

grant select, delete on public.trip_loves to authenticated;
grant insert (trip_id, stop_id, account_id) on public.trip_loves to authenticated;
create policy trip_loves_read on public.trip_loves for select to authenticated
  using (private.can_see_trip(trip_id) and private.shows(account_id));
create policy trip_loves_add on public.trip_loves for insert to authenticated
  with check (account_id = (select auth.uid()) and private.can_see_trip(trip_id));
create policy trip_loves_remove on public.trip_loves for delete to authenticated
  using (account_id = (select auth.uid()));

grant select, delete on public.trip_comments to authenticated;
grant insert (id, trip_id, stop_id, author_id, body) on public.trip_comments to authenticated;
create policy trip_comments_read on public.trip_comments for select to authenticated
  using (private.can_see_trip(trip_id) and private.shows(author_id));
create policy trip_comments_add on public.trip_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_see_trip(trip_id));
-- Yours, or any comment on a trip you travelled on.
create policy trip_comments_remove on public.trip_comments for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_traveller(trip_id));

grant select, delete on public.trip_saves to authenticated;
grant insert (trip_id, stop_id, account_id) on public.trip_saves to authenticated;
create policy trip_saves_read on public.trip_saves for select to authenticated
  using (
    account_id = (select auth.uid())
    or (private.is_traveller(trip_id) and private.shows(account_id))
  );
create policy trip_saves_add on public.trip_saves for insert to authenticated
  with check (account_id = (select auth.uid()) and private.is_viewer(trip_id));
create policy trip_saves_remove on public.trip_saves for delete to authenticated
  using (account_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------------------------

-- At most 300 comments from one person on one trip, and 30 in any ten minutes.
create function private.guard_comments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (
    select count(*) from public.trip_comments c
    where c.trip_id = new.trip_id and c.author_id = new.author_id
  ) >= 300 then
    raise exception 'That is a lot of comments on one trip' using errcode = 'check_violation';
  end if;
  if (
    select count(*) from public.trip_comments c
    where c.author_id = new.author_id and c.created_at > now() - interval '10 minutes'
  ) >= 30 then
    raise exception 'Slow down a little, then try again' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_comments before insert on public.trip_comments
  for each row execute function private.guard_comments();

-- A viewer removed, or stepping away, takes their part with them. Someone who stopped being a
-- viewer because they joined the trip keeps theirs.
create function private.on_viewer_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.trip_travellers t
    where t.trip_id = old.trip_id and t.account_id = old.viewer_id
  ) then
    return old;
  end if;
  delete from public.trip_loves x where x.trip_id = old.trip_id and x.account_id = old.viewer_id;
  delete from public.trip_comments x where x.trip_id = old.trip_id and x.author_id = old.viewer_id;
  delete from public.trip_saves x where x.trip_id = old.trip_id and x.account_id = old.viewer_id;
  return old;
end;
$$;
create trigger on_viewer_removed after delete on public.trip_viewers
  for each row execute function private.on_viewer_removed();

-- A traveller leaving takes their loves and comments with them, as with their photos and notes.
create function private.on_traveller_left_talk() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'active' then
    delete from public.trip_loves x where x.trip_id = old.trip_id and x.account_id = old.account_id;
    delete from public.trip_comments x where x.trip_id = old.trip_id and x.author_id = old.account_id;
  end if;
  return old;
end;
$$;
create trigger on_traveller_left_talk after delete on public.trip_travellers
  for each row execute function private.on_traveller_left_talk();

-- Blocking a viewer of your trip takes them off it.
create function private.on_block_viewer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.trip_viewers v
  where v.viewer_id = new.blocked_id
    and exists (
      select 1 from public.trip_travellers t
      where t.trip_id = v.trip_id and t.account_id = new.blocker_id and t.status = 'active'
    );
  return new;
end;
$$;
create trigger on_block_viewer after insert on public.blocks
  for each row execute function private.on_block_viewer();

-- ---------------------------------------------------------------------------------------------
-- What the screens ask for
-- ---------------------------------------------------------------------------------------------

-- Stories friends have shared with you that you can open right now, the latest trip first. The
-- cover is the trip's own unless someone hid it, then the first photo nobody hid.
create function public.shared_with_me()
returns table (
  id uuid, title text, starts_on date, ends_on date, version bigint,
  travellers text[], cover uuid
)
language sql stable security invoker set search_path = '' as $$
  select t.id, t.title, t.starts_on, t.ends_on, t.log_version,
    array(
      select coalesce(p.display_name, 'Someone')
      from public.trip_travellers x
      left join public.profiles p on p.id = x.account_id
      where x.trip_id = t.id and x.status = 'active'
      order by x.created_at, x.account_id
    ),
    (
      select ph.id from public.photos ph
      where ph.trip_id = t.id
      order by (ph.id = t.cover_photo_id) desc, ph.taken_at nulls last, ph.created_at
      limit 1
    )
  from public.trip_viewers v
  join public.trips t on t.id = v.trip_id
  where v.viewer_id = (select auth.uid())
    and not exists (
      select 1 from public.trip_travellers me
      where me.trip_id = t.id and me.account_id = (select auth.uid())
    )
  order by coalesce(t.ends_on, t.starts_on) desc nulls last, t.created_at desc;
$$;

-- For a traveller: who the trip is shared with, and why it is open or closed. Everyone's choice is
-- shown to the travellers (never to viewers), so nobody wonders why the trip stays closed.
create function public.trip_sharing(p_trip uuid) returns jsonb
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
  v_over := v_trip.ends_on is not null and v_trip.ends_on < current_date;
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

-- Loves, comments and saves on a trip's stops, for whoever can see it. Each person's rows come
-- with their name; what the caller may not see is already left out by the rules above.
create function public.trip_talk(p_trip uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.can_see_trip(p_trip) then
    return null;
  end if;
  return jsonb_build_object(
    'loves', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'stop', l.stop_id, 'who', l.account_id, 'name', coalesce(p.display_name, 'Someone')
      ) order by l.created_at, l.account_id), '[]'::jsonb)
      from public.trip_loves l
      left join public.profiles p on p.id = l.account_id
      where l.trip_id = p_trip
    ),
    'comments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'stop', c.stop_id, 'by', c.author_id,
        'name', coalesce(p.display_name, 'Someone'), 'body', c.body, 'at', c.created_at
      ) order by c.created_at, c.id), '[]'::jsonb)
      from public.trip_comments c
      left join public.profiles p on p.id = c.author_id
      where c.trip_id = p_trip
    ),
    'saves', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'stop', s.stop_id, 'who', s.account_id, 'name', coalesce(p.display_name, 'Someone'),
        'at', s.created_at
      ) order by s.created_at, s.account_id), '[]'::jsonb)
      from public.trip_saves s
      left join public.profiles p on p.id = s.account_id
      where s.trip_id = p_trip
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Your data now includes what you loved, wrote and saved on friends' stories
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
    )
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Who may run what
-- ---------------------------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function
  private.guard_comments(),
  private.on_viewer_removed(),
  private.on_traveller_left_talk(),
  private.on_block_viewer()
from authenticated;
grant execute on function private.shows(uuid) to authenticated;
grant execute on function
  public.shared_with_me(),
  public.trip_sharing(uuid),
  public.trip_talk(uuid),
  public.export_my_data()
to authenticated;
