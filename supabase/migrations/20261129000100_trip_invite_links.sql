-- Tandem Roads: invite links that also ask someone onto a trip.
--
-- A traveller can make an invite link from a trip (for a friend who is not on Tandem Roads yet).
-- Joining with it works like any invite link, and also puts the new member on that trip as
-- invited by the link's maker. Nothing else changes: everyone already on the trip still says yes
-- to the new traveller before they can join it, and the link maker must still be on the trip
-- when the link is used. A link made from a trip says nothing about the trip to someone signed
-- out; the trip's name is shown only after joining, to the person it invited.
--
-- Tests: supabase/tests/80_joining.sql ("an invite link made for a trip").

alter table public.friend_invites
  add column trip_id uuid references public.trips (id) on delete set null;
grant select (trip_id) on public.friend_invites to authenticated;

drop function public.create_friend_invite(text);

-- Make an invite link, optionally for a trip you are travelling on. Returns the code; it cannot
-- be shown again.
create function public.create_friend_invite(p_note text default null, p_trip uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_code text;
begin
  if not private.is_member(v_me) or private.is_leaving(v_me) then
    raise exception 'Members only' using errcode = 'insufficient_privilege';
  end if;
  if (
    select count(*) from public.friend_invites i
    where i.inviter_id = v_me and i.used_at is null and i.expires_at > now()
  ) >= 10 then
    raise exception 'You have 10 invite links waiting to be used. Cancel one first.'
      using errcode = 'check_violation';
  end if;
  if (
    select count(*) from public.friend_invites i
    where i.inviter_id = v_me and i.created_at > now() - interval '1 day'
  ) >= 20 then
    raise exception 'That is enough invite links for today' using errcode = 'check_violation';
  end if;
  if p_trip is not null and not private.travels_on(p_trip, v_me) then
    raise exception 'Only someone travelling on the trip can invite people onto it'
      using errcode = 'insufficient_privilege';
  end if;
  -- 122 random bits from a version 4 UUID, written as 22 link-safe characters.
  v_code := rtrim(translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/', '-_'), '=');
  insert into public.friend_invites (inviter_id, code_hash, note, expires_at, trip_id)
  values (v_me, private.invite_hash(v_code), nullif(btrim(p_note), ''), now() + interval '14 days', p_trip);
  return v_code;
end;
$$;

-- As before (20261128000100_joining_friends_leaving.sql), and a link made for a trip also invites
-- the new member onto it. Returns, besides what it did before:
--   trip       { id, title } of the trip the link put you on as invited, or null
--   leaving    the date the account will be deleted, if the person asked to leave
create or replace function public.finish_sign_in(
  p_invite text default null, p_name text default null, p_age_band text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_created boolean := false;
  v_invite public.friend_invites;
  v_outcome text;
  v_friend uuid;
  v_trip uuid;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if v_me is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege';
  end if;
  select lower(u.email), u.email_confirmed_at into v_email, v_confirmed
  from auth.users u where u.id = v_me;
  if v_confirmed is null then
    raise exception 'Confirm your email first' using errcode = 'insufficient_privilege';
  end if;

  if p_invite is not null then
    select * into v_invite from public.friend_invites i
    where i.code_hash = private.invite_hash(p_invite)
    for update;
    if not found then
      v_outcome := 'unknown';
    elsif v_invite.inviter_id = v_me then
      v_outcome := 'own';
    elsif v_invite.used_at is not null then
      v_outcome := case when v_invite.used_by = v_me then 'already_friends' else 'used' end;
    elsif v_invite.expires_at <= now() then
      v_outcome := 'expired';
    elsif private.blocked_between(v_invite.inviter_id, v_me) or private.is_leaving(v_invite.inviter_id) then
      -- Said the same way as a link its maker stopped, so a block is never revealed, even to
      -- someone holding a real link.
      v_outcome := 'expired';
    else
      v_outcome := 'ok';
    end if;
  end if;

  if not private.is_member(v_me) then
    if v_email is not null
       and v_email = (select lower(s.value) from private.settings s where s.key = 'founder_email') then
      perform private.make_member(v_me, coalesce(v_name, 'Traveller'), p_age_band);
      insert into public.app_admins (account_id) values (v_me) on conflict do nothing;
      v_created := true;
    elsif v_outcome = 'ok' then
      if v_name is null then
        raise exception 'Add your name first' using errcode = 'check_violation';
      end if;
      if p_age_band is null or p_age_band not in ('16-17', '18+') then
        raise exception 'Tandem Roads is for people 16 and over' using errcode = 'check_violation';
      end if;
      perform private.make_member(v_me, v_name, p_age_band);
      v_created := true;
    else
      return jsonb_build_object('member', false, 'created', false, 'invite', v_outcome);
    end if;
  end if;

  if v_outcome = 'ok' then
    v_friend := v_invite.inviter_id;
    update public.friendships f set status = 'accepted'
    where ((f.requester_id = v_friend and f.addressee_id = v_me)
        or (f.requester_id = v_me and f.addressee_id = v_friend));
    if not found then
      insert into public.friendships (requester_id, addressee_id, status)
      values (v_friend, v_me, 'accepted');
    end if;
    update public.friend_invites i set used_by = v_me, used_at = now() where i.id = v_invite.id;
    -- A link made for a trip also invites you onto it, from the person who made it, if they are
    -- still travelling on it. Everyone else on the trip still says yes first, as with any invite.
    if v_invite.trip_id is not null
       and private.travels_on(v_invite.trip_id, v_friend)
       and not exists (
         select 1 from public.trip_travellers t
         where t.trip_id = v_invite.trip_id and t.account_id = v_me
       ) then
      insert into public.trip_travellers (trip_id, account_id, status, invited_by)
      values (v_invite.trip_id, v_me, 'invited', v_friend);
      v_trip := v_invite.trip_id;
    end if;
  elsif v_outcome = 'already_friends' then
    v_friend := v_invite.inviter_id;
  end if;

  return jsonb_build_object(
    'member', true,
    'created', v_created,
    'admin', private.is_admin(),
    'invite', v_outcome,
    'friend', (select jsonb_build_object('id', p.id, 'name', p.display_name)
               from public.profiles p where p.id = v_friend),
    'trip', (select jsonb_build_object('id', t.id, 'title', t.title)
             from public.trips t where t.id = v_trip),
    'leaving', (select a.delete_after from public.account_private a where a.id = v_me)
  );
end;
$$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function
  public.create_friend_invite(text, uuid),
  public.finish_sign_in(text, text, text)
to authenticated;
