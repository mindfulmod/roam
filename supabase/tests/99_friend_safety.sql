-- Attacks tried by people who are already inside: an invited friend, a viewer, the one who asked
-- a secret poll, a traveller who wants the story open early, someone who has been blocked. Each
-- of these worked, or half worked, before 20261223000300_friend_safety.sql.
begin;
select t.sample_trip() as trip \gset
update public.profiles set home_city = 'Toronto', bio = 'Just moved' where id = t.id('sam');

-- ---------------------------------------------------------------- an invited friend
-- Leo knows Alex only. Alex invites Leo, and Sam has not said yes.
insert into public.friendships (requester_id, addressee_id, status) values (t.id('alex'), t.id('leo'), 'accepted');
select t.as('alex');
select t.changes(format($$insert into public.trip_travellers (trip_id, account_id, status, invited_by) values (%L, t.id('leo'), 'invited', t.id('alex'))$$, :'trip'), 1, 'Alex invites Leo');
select t.as('leo');
select t.sees($$select 1 from public.my_trip_invites() where invited_by_name = 'Alex'$$, 1, 'Leo sees who invited them');
select t.sees($$select 1 from public.profiles where id = t.id('sam')$$, 0, '...but not the profile of a traveller they do not know');
select t.sees($$select 1 from public.trip_travellers where account_id <> t.id('leo')$$, 0, '...nor who else is going');
select t.as('sam');
select t.sees($$select 1 from public.profiles where id = t.id('leo')$$, 1, 'Sam can see who they are asked to say yes to');
insert into public.trip_traveller_approvals (trip_id, invitee_id, traveller_id) values (:'trip', t.id('leo'), t.id('sam'));
select t.as('leo');
select t.changes(format($$select public.accept_trip_invite(%L)$$, :'trip'), 1, 'Leo joins once Sam has said yes');
select t.sees($$select 1 from public.profiles where id = t.id('sam')$$, 1, '...and now can open Sam''s profile');
select t.changes($$delete from public.trip_travellers where account_id = t.id('leo')$$, 1, 'Leo leaves again');

-- ---------------------------------------------------------------- a viewer
-- Maya may see the story. Jo has only been suggested: one yes of two.
select t.as_setup();
select t.share_with_maya(:'trip');
select t.as('alex');
select t.changes(format($$insert into public.trip_viewers (trip_id, viewer_id, invited_by) values (%L, t.id('jo'), t.id('alex'))$$, :'trip'), 1, 'Alex suggests Jo as a viewer');
select t.as('maya');
select t.sees($$select 1 from public.trips$$, 1, 'Maya sees the story');
select t.sees($$select 1 from public.trip_viewers where viewer_id = t.id('jo')$$, 0, '...but not that Jo has been suggested');
select t.sees($$select 1 from public.profiles where id = t.id('jo')$$, 0, '...nor Jo''s profile');
select t.sees($$select 1 from public.trip_viewers where viewer_id = t.id('maya')$$, 1, '...while their own place on the list is there');
select t.as('sam');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('jo'), t.id('sam'));
select t.as('maya');
select t.sees($$select 1 from public.trip_viewers where viewer_id = t.id('jo')$$, 1, 'once everyone has said yes to Jo, the other viewers may know');
select t.sees($$select 1 from public.profiles where id = t.id('jo')$$, 1, '...and can put a name to what Jo writes');

-- ---------------------------------------------------------------- a photo's file
-- A photo's file is put there by whoever added the photo, not by another traveller.
select t.as('sam');
select t.refused(format($$insert into storage.objects (bucket_id, name, owner_id) values ('trip-photos', %L || '/' || t.id('photo-alex') || '.webp', t.id('sam')::text)$$, :'trip'), 'Sam cannot put a file under Alex''s photo');
select t.changes(format($$insert into storage.objects (bucket_id, name, owner_id) values ('trip-photos', %L || '/' || t.id('photo-sam') || '.webp', t.id('sam')::text)$$, :'trip'), 1, '...but can under their own');
select t.changes(format($$insert into storage.objects (bucket_id, name, owner_id) values ('trip-photos', %L || '/' || t.id('photo-new') || '.jpg', t.id('sam')::text)$$, :'trip'), 1, '...or for a photo about to be added');

-- ---------------------------------------------------------------- the story opening early
-- Still away: the end date is days off and Alex logged a stop today.
select t.as_setup();
update public.trips set starts_on = current_date - 12, ends_on = current_date + 5 where id = :'trip';
select t.as('alex');
insert into public.trip_stops (id, trip_id, place_id, day, arrived_at, logged_by) values (t.id('stop-today'), :'trip', 'tokyo-sensoji', current_date, '09:00', t.id('alex'));
select t.as_setup();
-- What one traveller could reach by bringing the end date forward and waiting a night. The date
-- guard is put aside to stand in for the waiting.
alter table public.trips disable trigger guard_trip_dates;
update public.trips set ends_on = current_date - 4 where id = :'trip';
alter table public.trips enable trigger guard_trip_dates;
select t.as('maya');
select t.sees($$select 1 from public.trips$$, 0, 'the end date was brought forward, but the group is still logging: viewers wait');
select t.as('alex');
select t.is(public.trip_sharing(:'trip') -> 'over', 'false'::jsonb, '...and the travellers are told it is not over');
select t.changes($$delete from public.trip_stops where id = t.id('stop-today')$$, 1, 'with nothing logged since');
select t.as('maya');
select t.sees($$select 1 from public.trips$$, 1, '...the trip is over and the story opens');
-- A mistyped year does not keep the story shut for good.
select t.as('sam');
insert into public.trip_stops (id, trip_id, place_id, day, logged_by) values (t.id('stop-typo'), :'trip', 'tokyo-sensoji', current_date + 3650, t.id('sam'));
select t.as('maya');
select t.sees($$select 1 from public.trips$$, 1, 'a stop dated years ahead does not count');
-- The last day is not over until it is over everywhere.
select t.as_setup();
delete from public.trip_stops where id = t.id('stop-typo');
update public.trips set ends_on = (now() at time zone 'Etc/GMT+12')::date where id = :'trip';
select t.as('maya');
select t.sees($$select 1 from public.trips$$, 0, 'while it is still the last day somewhere, viewers wait');
select t.as('sam');
select t.refused($$update public.trips set ends_on = (now() at time zone 'Etc/GMT+12')::date - 1$$, '...and nobody can back-date the end');

-- ---------------------------------------------------------------- a secret poll
-- Jo and Leo travel too, so four people. Alex asks.
select t.as_setup();
delete from public.trip_viewers where viewer_id = t.id('jo');
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active'), (:'trip', t.id('leo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id) values (:'trip', t.id('jo')), (:'trip', t.id('leo'));
select t.as('alex');
insert into public.trip_plan_items (id, trip_id, kind, added_by, title, closes_at, secret) values (t.id('budget'), :'trip', 'poll', t.id('alex'), 'Hotel per night', now() + interval '3 days', true);
insert into public.trip_plan_options (id, trip_id, item_id, label, position) values
  (t.id('low'), :'trip', t.id('budget'), 'Under $80', 0),
  (t.id('mid'), :'trip', t.id('budget'), '$80 to $150', 1),
  (t.id('high'), :'trip', t.id('budget'), 'Over $150', 2),
  (t.id('typo'), :'trip', t.id('budget'), 'Ovr $200', 3);
select t.changes($$delete from public.trip_plan_options where id = t.id('typo')$$, 1, 'before anyone answers, the asker can take an option away');
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('budget'), t.id('alex'), t.id('high'));
select t.as('sam');
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('budget'), t.id('sam'), t.id('low'));
select t.as('alex');
select t.changes($$delete from public.trip_plan_options where id = t.id('low')$$, 0, 'the asker cannot take away an option to see whose answer goes with it');
select t.is(jsonb_array_length(public.plan_secret_results(:'trip') -> 0 -> 'answered'), 2, '...both answers are still there');
select t.changes($$update public.trip_plan_items set closes_at = now() where id = t.id('budget')$$, 1, 'the asker closes the poll early');
select t.is(public.plan_secret_results(:'trip') -> 0 -> 'lowest', 'null'::jsonb, '...with two of four answers, the other one is not given away');
select t.refused($$update public.trip_plan_items set closes_at = now() + interval '1 day' where id = t.id('budget')$$, 'a secret poll that has closed is not opened again');
insert into public.trip_plan_items (id, trip_id, kind, added_by, title, closes_at, secret) values (t.id('budget-2'), :'trip', 'poll', t.id('alex'), 'Dinner', now() + interval '3 days', true);
insert into public.trip_plan_options (id, trip_id, item_id, label, position) values
  (t.id('low-2'), :'trip', t.id('budget-2'), '$20', 0), (t.id('high-2'), :'trip', t.id('budget-2'), '$60', 1);
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('budget-2'), t.id('alex'), t.id('high-2'));
select t.as('sam');
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('budget-2'), t.id('sam'), t.id('low-2'));
select t.as('jo');
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('budget-2'), t.id('jo'), t.id('high-2'));
select t.as('alex');
update public.trip_plan_items set closes_at = now() where id = t.id('budget-2');
select t.is(public.plan_secret_results(:'trip') -> (select (o - 1)::int from jsonb_array_elements(public.plan_secret_results(:'trip')) with ordinality r(v, o) where v ->> 'item' = t.id('budget-2')::text) ->> 'lowest', t.id('low-2')::text, 'closed with three answers, the lowest shows');

-- ---------------------------------------------------------------- blocking
-- Alex has invited Maya along; Sam said yes, then blocks Maya.
select t.as_setup();
delete from public.trip_travellers where account_id in (t.id('jo'), t.id('leo'));
delete from public.trip_viewers where viewer_id = t.id('maya');
select t.as('alex');
insert into public.trip_travellers (trip_id, account_id, status, invited_by) values (:'trip', t.id('maya'), 'invited', t.id('alex'));
select t.as('sam');
insert into public.trip_traveller_approvals (trip_id, invitee_id, traveller_id) values (:'trip', t.id('maya'), t.id('sam'));
insert into public.blocks (blocker_id, blocked_id) values (t.id('sam'), t.id('maya'));
select t.as('maya');
select t.sees($$select 1 from public.my_trip_invites() where not ready$$, 1, 'Sam''s yes goes with the block, and Maya sees only that not everyone has agreed');
select t.refused(format($$select public.accept_trip_invite(%L)$$, :'trip'), '...so Maya cannot join');
-- An invite from someone you blocked is not shown to you, and they are not told.
insert into public.blocks (blocker_id, blocked_id) values (t.id('maya'), t.id('alex'));
select t.sees($$select 1 from public.my_trip_invites()$$, 0, 'after blocking whoever invited you, the invite is gone from your screens');
select t.refused(format($$select public.accept_trip_invite(%L)$$, :'trip'), '...and cannot be accepted by mistake');
select t.as('alex');
select t.sees($$select 1 from public.trip_travellers where account_id = t.id('maya') and status = 'invited'$$, 1, '...while Alex still sees it waiting');
-- Blocking someone you invited yourself takes the invite back.
insert into public.blocks (blocker_id, blocked_id) values (t.id('alex'), t.id('maya'));
select t.sees($$select 1 from public.trip_travellers where account_id = t.id('maya')$$, 0, 'blocking someone you invited takes the invite back');

select t.finish();
rollback;
