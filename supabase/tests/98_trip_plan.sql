-- Rules: planning a trip together. Travellers only; the route is the group's; shared work is
-- anyone's to change and what someone said is theirs; votes show names; a secret poll shows only
-- who answered and the lowest answer; packing ticks are your own; polls close; your part goes
-- with you.
begin;
select t.sample_trip() as trip \gset
insert into public.places (id, kind, name) values ('kyoto-fushimi-inari', 'guide', 'Fushimi Inari');
-- Jo joins Alex and Sam on the trip. Maya can see its story as a viewer.
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id, audience_choice) values (:'trip', t.id('jo'), 'viewers_after');
select t.share_with_maya(:'trip');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('jo'));

-- ---------------------------------------------------------------- the route
select t.as('alex');
select t.is(public.trip_plan(:'trip') -> 'route', 'null'::jsonb, 'a new trip has no route yet');
select t.is(public.set_trip_route(:'trip', '[{"city":"tokyo","days":4},{"city":"kyoto","days":3}]', '2027-07-10'), 1::bigint, 'Alex sets the route');
select t.as('sam');
select t.is(public.set_trip_route(:'trip', '[{"city":"tokyo","days":4},{"city":"kyoto","days":3},{"city":"osaka","days":2}]', '2027-07-10'), 2::bigint, 'Sam changes it: the route is the group''s');
select t.is(public.trip_plan(:'trip') -> 'route' ->> 'by', t.id('sam')::text, 'everyone sees who changed it last');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'route' -> 'cities'), 3, '...and the route as it is now');
select t.refused(format($$select public.set_trip_route(%L, '[{"city":"tokyo","days":0}]')$$, :'trip'), 'a city has at least one day');
select t.refused(format($$select public.set_trip_route(%L, '[{"city":"tokyo","days":2},{"city":"tokyo","days":1}]')$$, :'trip'), 'a city is in the route once');
select t.refused(format($$select public.set_trip_route(%L, '[{"city":"Tokyo <b>","days":2}]')$$, :'trip'), 'a city id is plain');
select t.refused(format($$select public.set_trip_route(%L, '[{"city":"tokyo","days":2,"secret":"x"}]')$$, :'trip'), 'a route holds nothing else');
select t.refused(format($$select public.set_trip_route(%L, '{"city":"tokyo"}')$$, :'trip'), 'a route is a list');
select t.refused(format($$insert into public.trip_routes (trip_id, cities) values (%L, '[]')$$, :'trip'), 'the route is changed only through set_trip_route');

-- ---------------------------------------------------------------- items: shared work and what someone said
select t.as('alex');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, place_id) values (t.id('idea-inari'), %L, 'idea', t.id('alex'), 'Fushimi Inari at dawn', 'kyoto-fushimi-inari')$$, :'trip'), 1, 'Alex adds an idea for a guide place');
select t.refused(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, place_id) values (t.id('idea-inari'), %L, 'idea', t.id('alex'), 'Again', 'kyoto-fushimi-inari')$$, :'trip'), 'sending the same idea twice adds nothing');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, booking_type, due_on, starts_on, ends_on, amount, currency, per_person, city_id) values (t.id('book-ryokan'), %L, 'booking', t.id('alex'), 'Ryokan in Kyoto', 'stay', '2027-03-01', '2027-07-14', '2027-07-17', 480, 'CAD', true, 'kyoto')$$, :'trip'), 1, 'Alex adds a booking with a book-by date and a cost');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, body) values (t.id('note-alex'), %L, 'note', t.id('alex'), 'Suica', 'Get Suica on your phone before you fly.')$$, :'trip'), 1, 'Alex writes a note');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title) values (t.id('q-alex'), %L, 'question', t.id('alex'), 'Does anyone need a visa?')$$, :'trip'), 1, 'Alex asks the group a question');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, owner_id, due_on) values (t.id('todo-jr'), %L, 'todo', t.id('alex'), 'Look into the JR pass', t.id('sam'), current_date + 3)$$, :'trip'), 1, 'Alex adds a to-do for Sam, due in three days');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, everyone) values (t.id('pack-adapter'), %L, 'pack', t.id('alex'), 'Plug adapter', true)$$, :'trip'), 1, '...and a packing item each of them brings');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title) values (%L, 'note', t.id('sam'), 'Not mine')$$, :'trip'), 'nobody adds in someone else''s name');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, owner_id) values (%L, 'todo', t.id('alex'), 'Maya does it', t.id('maya'))$$, :'trip'), 'only someone on the trip can take a to-do on');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, place_id) values (%L, 'idea', t.id('alex'), 'Made up', 'u-00000000-0000-0000-0000-000000000000')$$, :'trip'), 'ideas are for places in the guide');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, amount, currency) values (%L, 'note', t.id('alex'), 'Costs here?', 10, 'CAD')$$, :'trip'), 'each kind uses only its own fields');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, booking_type, amount) values (%L, 'booking', t.id('alex'), 'No currency', 'train', 10)$$, :'trip'), 'a cost has a currency');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title) values (%L, 'note', t.id('alex'), 'Hi' || chr(8238) || 'gpj.exe')$$, :'trip'), 'a title cannot hide a direction mark');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title) values (%L, 'note', t.id('alex'), '   ')$$, :'trip'), 'a title needs words');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, body) values (%L, 'note', t.id('alex'), 'Long', repeat('a', 2001))$$, :'trip'), 'a note is at most 2,000 characters');

select t.as('sam');
select t.sees($$select 1 from public.trip_plan_items$$, 6, 'Sam sees the whole plan');
select t.changes($$update public.trip_plan_items set done = true where id = t.id('todo-jr')$$, 1, 'Sam ticks off the to-do');
select t.is((select done_by from public.trip_plan_items where id = t.id('todo-jr')), t.id('sam'), '...and it says who did');
select t.changes($$update public.trip_plan_items set owner_id = t.id('sam'), amount = 510 where id = t.id('book-ryokan')$$, 1, 'Sam takes the booking on and fixes its cost: bookings are shared work');
select t.refused($$update public.trip_plan_items set owner_id = t.id('leo') where id = t.id('book-ryokan')$$, '...but cannot hand it to someone off the trip');
select t.refused($$update public.trip_plan_items set body = 'Sam was here' where id = t.id('note-alex')$$, 'Sam cannot rewrite Alex''s note');
select t.refused($$update public.trip_plan_items set title = 'Inari at noon' where id = t.id('idea-inari')$$, '...nor Alex''s idea');
select t.refused($$update public.trip_plan_items set title = 'Visas?' where id = t.id('q-alex')$$, '...nor Alex''s question');
select t.changes($$update public.trip_plan_items set done = true where id = t.id('q-alex')$$, 1, 'but anyone can mark a question answered');
select t.refused($$update public.trip_plan_items set added_by = t.id('sam') where id = t.id('note-alex')$$, 'who added something never changes');
select t.changes($$delete from public.trip_plan_items where id = t.id('book-ryokan')$$, 0, 'Sam cannot remove what Alex added');
select t.changes(format($$insert into public.trip_plan_replies (id, trip_id, item_id, author_id, body) values (t.id('reply-sam'), %L, t.id('q-alex'), t.id('sam'), 'Not for Canadians, under 90 days.')$$, :'trip'), 1, 'Sam answers the question');
select t.refused(format($$insert into public.trip_plan_replies (id, trip_id, item_id, author_id, body) values (t.id('reply-sam'), %L, t.id('q-alex'), t.id('sam'), 'Again')$$, :'trip'), 'sending the same reply twice adds nothing');
select t.refused(format($$insert into public.trip_plan_replies (trip_id, item_id, author_id, body) values (%L, t.id('q-alex'), t.id('alex'), 'Fake')$$, :'trip'), 'nobody replies in someone else''s name');
select t.refused($$update public.trip_plan_replies set body = 'Changed'$$, 'a reply cannot be rewritten');

select t.as('alex');
select t.changes($$update public.trip_plan_items set body = 'Get Suica on your phone. Works in Kyoto too.' where id = t.id('note-alex')$$, 1, 'Alex changes their own note');
select t.changes($$delete from public.trip_plan_replies where id = t.id('reply-sam')$$, 0, 'Alex cannot remove Sam''s reply');

-- ---------------------------------------------------------------- votes show names
select t.changes(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id) values (%L, t.id('idea-inari'), t.id('alex'))$$, :'trip'), 1, 'Alex would go to Fushimi Inari');
select t.as('sam');
select t.changes(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id) values (%L, t.id('idea-inari'), t.id('sam'))$$, :'trip'), 1, '...so would Sam');
select t.refused(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id) values (%L, t.id('idea-inari'), t.id('jo'))$$, :'trip'), 'nobody votes in someone else''s name');
select t.refused(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id) values (%L, t.id('note-alex'), t.id('sam'))$$, :'trip'), 'a note is not something to vote on');
select t.sees($$select 1 from public.trip_plan_votes where item_id = t.id('idea-inari')$$, 2, 'the travellers see who would go, by name');

-- ---------------------------------------------------------------- polls
select t.as('alex');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, closes_at) values (t.id('poll-osaka'), %L, 'poll', t.id('alex'), 'Two nights in Osaka or a day trip?', now() + interval '3 days')$$, :'trip'), 1, 'Alex asks a poll that closes in three days');
insert into public.trip_plan_options (id, trip_id, item_id, label, position) values
  (t.id('opt-two'), :'trip', t.id('poll-osaka'), 'Two nights', 0),
  (t.id('opt-day'), :'trip', t.id('poll-osaka'), 'A day trip', 1);
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, closes_at) values (%L, 'poll', t.id('alex'), 'Too late', now() - interval '1 minute')$$, :'trip'), 'a poll cannot close before it is asked');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, closes_at) values (%L, 'poll', t.id('alex'), 'Forever', now() + interval '61 days')$$, :'trip'), 'a poll closes within 60 days');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title) values (%L, 'poll', t.id('alex'), 'No end')$$, :'trip'), 'a poll has a closing time');
select t.as('sam');
select t.refused(format($$insert into public.trip_plan_options (trip_id, item_id, label) values (%L, t.id('poll-osaka'), 'Skip Osaka')$$, :'trip'), 'only the asker adds options');
select t.refused($$update public.trip_plan_items set closes_at = now() where id = t.id('poll-osaka')$$, '...or closes the poll');
select t.changes(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (%L, t.id('poll-osaka'), t.id('sam'), t.id('opt-two'))$$, :'trip'), 1, 'Sam answers');
select t.changes($$update public.trip_plan_votes set option_id = t.id('opt-day') where item_id = t.id('poll-osaka') and account_id = t.id('sam')$$, 1, '...and changes their mind while it is open');
select t.refused(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (%L, t.id('poll-osaka'), t.id('sam'), t.id('opt-two'))$$, :'trip'), 'one answer each');
select t.refused(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id) values (%L, t.id('poll-osaka'), t.id('jo'))$$, :'trip'), 'a poll answer names an option');
select t.as('jo');
select t.changes(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (%L, t.id('poll-osaka'), t.id('jo'), t.id('opt-two'))$$, :'trip'), 1, 'Jo answers');
select t.sees($$select 1 from public.trip_plan_votes where item_id = t.id('poll-osaka')$$, 2, 'answers to an open poll show names');
select t.is((select count(*) from jsonb_array_elements(public.trip_needs() -> 'polls')), 0::bigint, 'Jo has nothing to answer now');
select t.as('alex');
select t.is((select count(*) from jsonb_array_elements(public.trip_needs() -> 'polls')), 1::bigint, 'Alex still has the poll waiting in Needs you');
select t.refused($$update public.trip_plan_items set decided = t.id('opt-two') where id = t.id('poll-osaka')$$, 'a poll is decided only once it has closed');
select t.changes($$update public.trip_plan_items set closes_at = now() - interval '1 second' where id = t.id('poll-osaka')$$, 1, 'Alex closes the poll early');
select t.changes($$update public.trip_plan_items set decided = t.id('opt-two') where id = t.id('poll-osaka')$$, 1, '...and settles the tie');
select t.refused($$update public.trip_plan_items set decided = t.id('opt-adapter-nope') where id = t.id('poll-osaka')$$, 'the decided option belongs to the poll');
select t.as('sam');
select t.refused(format($$insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (%L, t.id('poll-osaka'), t.id('alex'), t.id('opt-two'))$$, :'trip'), 'no answer after the poll has closed');
select t.refused($$update public.trip_plan_votes set option_id = t.id('opt-two') where item_id = t.id('poll-osaka') and account_id = t.id('sam')$$, 'nor a change of answer');
select t.refused($$delete from public.trip_plan_votes where item_id = t.id('poll-osaka') and account_id = t.id('sam')$$, 'nor taking one back');

-- ---------------------------------------------------------------- a secret poll
select t.as('alex');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, closes_at, secret) values (t.id('poll-budget'), %L, 'poll', t.id('alex'), 'Hotel per night, each', now() + interval '3 days', true)$$, :'trip'), 1, 'Alex asks a secret budget poll');
insert into public.trip_plan_options (id, trip_id, item_id, label, position) values
  (t.id('b-low'), :'trip', t.id('poll-budget'), 'Under $80', 0),
  (t.id('b-mid'), :'trip', t.id('poll-budget'), '$80 to $150', 1),
  (t.id('b-high'), :'trip', t.id('poll-budget'), 'Over $150', 2);
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('poll-budget'), t.id('alex'), t.id('b-high'));
select t.as('sam');
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('poll-budget'), t.id('sam'), t.id('b-low'));
select t.sees($$select 1 from public.trip_plan_votes where item_id = t.id('poll-budget')$$, 1, 'on a secret poll Sam sees only their own answer');
select t.is((select count(*) from jsonb_array_elements(public.trip_plan(:'trip') -> 'votes') v where v ->> 'item' = t.id('poll-budget')::text), 1::bigint, '...the plan holds no one else''s either');
select t.is(jsonb_array_length(public.plan_secret_results(:'trip') -> 0 -> 'answered'), 2, 'everyone sees who has answered');
select t.is(public.plan_secret_results(:'trip') -> 0 -> 'lowest', 'null'::jsonb, '...but no result while someone has still to answer');
select t.refused($$update public.trip_plan_items set secret = false where id = t.id('poll-budget')$$, 'nobody opens a secret poll up');
select t.as('alex');
select t.refused($$update public.trip_plan_items set secret = false where id = t.id('poll-budget')$$, '...not even the asker');
select t.as('jo');
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('poll-budget'), t.id('jo'), t.id('b-mid'));
select t.is(public.plan_secret_results(:'trip') -> 0 ->> 'lowest', t.id('b-low')::text, 'once everyone has answered, only the lowest answer shows');
select t.sees($$select 1 from public.trip_plan_votes where item_id = t.id('poll-budget') and account_id <> t.id('jo')$$, 0, '...never whose it was');
select t.as('alex');
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, closes_at) values (t.id('poll-open'), %L, 'poll', t.id('alex'), 'Karaoke night?', now() + interval '1 day')$$, :'trip'), 1, 'an open poll');
insert into public.trip_plan_options (id, trip_id, item_id, label) values (t.id('k-yes'), :'trip', t.id('poll-open'), 'Yes');
insert into public.trip_plan_votes (trip_id, item_id, account_id, option_id) values (:'trip', t.id('poll-open'), t.id('alex'), t.id('k-yes'));
select t.refused($$update public.trip_plan_items set secret = true where id = t.id('poll-open')$$, 'answers given in the open stay in the open');

-- ---------------------------------------------------------------- packing ticks are your own
select t.changes(format($$insert into public.trip_plan_ticks (trip_id, item_id, account_id) values (%L, t.id('pack-adapter'), t.id('alex'))$$, :'trip'), 1, 'Alex has packed the adapter');
select t.refused(format($$insert into public.trip_plan_ticks (trip_id, item_id, account_id) values (%L, t.id('todo-jr'), t.id('alex'))$$, :'trip'), 'ticks are only for what each of you brings');
select t.as('sam');
select t.sees($$select 1 from public.trip_plan_ticks$$, 0, 'nobody else sees what Alex has packed');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'ticks'), 0, '...not even through the plan');

-- ---------------------------------------------------------------- Needs you
select t.is((select count(*) from jsonb_array_elements(public.trip_needs() -> 'due')), 0::bigint, 'a to-do that is done is not waiting');
update public.trip_plan_items set done = false where id = t.id('todo-jr');
select t.is((public.trip_needs() -> 'due' -> 0 ->> 'what'), 'Look into the JR pass', 'Sam''s to-do due this week waits in Needs you');
select t.as('jo');
select t.is((select count(*) from jsonb_array_elements(public.trip_needs() -> 'due')), 0::bigint, '...and only in Sam''s');

-- ---------------------------------------------------------------- nobody else sees the plan
select t.as('maya');
select t.ok(private.is_viewer(:'trip'), 'Maya can see the trip''s story');
select t.is(public.trip_plan(:'trip'), null::jsonb, '...but not its plan');
select t.sees($$select 1 from public.trip_plan_items$$, 0, 'a viewer sees no plan items');
select t.sees($$select 1 from public.trip_routes$$, 0, '...no route');
select t.sees($$select 1 from public.trip_plan_votes$$, 0, '...no votes');
select t.sees($$select 1 from public.trip_plan_replies$$, 0, '...no replies');
select t.sees($$select 1 from public.trip_plan_options$$, 0, '...no options');
select t.is(public.plan_secret_results(:'trip'), null::jsonb, '...and no secret results');
select t.refused(format($$select public.set_trip_route(%L, '[]')$$, :'trip'), 'a viewer cannot change the route');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title) values (%L, 'note', t.id('maya'), 'Go here!')$$, :'trip'), '...nor add to the plan');
select t.as('leo');
select t.is(public.trip_plan(:'trip'), null::jsonb, 'a stranger gets nothing');
select t.as_signed_out();
select t.refused(format($$select public.trip_plan(%L)$$, :'trip'), 'signed out: no plan');
select t.refused($$select 1 from public.trip_plan_items$$, 'signed out: no items');

-- An invited traveller sees the plan only once they have joined.
select t.as_setup();
insert into public.friendships (requester_id, addressee_id, status) values (t.id('alex'), t.id('leo'), 'accepted');
select t.as('alex');
insert into public.trip_travellers (trip_id, account_id, status, invited_by) values (:'trip', t.id('leo'), 'invited', t.id('alex'));
select t.as('leo');
select t.is(public.trip_plan(:'trip'), null::jsonb, 'someone only invited does not see the plan yet');

-- ---------------------------------------------------------------- the version
select t.as('alex');
select (public.trip_plan(:'trip') ->> 'version')::bigint as v \gset
select t.is(public.trip_plan(:'trip', :v) -> 'same', 'true'::jsonb, 'asking with the current version costs a few bytes');
insert into public.trip_plan_replies (trip_id, item_id, author_id, body) values (:'trip', t.id('q-alex'), t.id('alex'), 'Thanks!');
select t.ok((public.trip_plan(:'trip') ->> 'version')::bigint > :v, 'a reply moves the version on');

-- ---------------------------------------------------------------- your data
select t.as('sam');
select t.is(jsonb_array_length(public.export_my_data() -> 'plan_replies_you_wrote'), 1, 'your data includes your replies');
select t.is(public.export_my_data() -> 'plan_votes_you_gave' -> 0 ->> 'about', 'Fushimi Inari at dawn', '...and your votes');

-- ---------------------------------------------------------------- leaving takes your part
select t.as('alex');
delete from public.trip_travellers where trip_id = :'trip' and account_id = t.id('alex');
select t.as('sam');
select t.sees($$select 1 from public.trip_plan_items where id in (t.id('note-alex'), t.id('idea-inari'))$$, 0, 'Alex leaving takes their note and idea');
select t.sees($$select 1 from public.trip_plan_votes where account_id = t.id('alex') and item_id <> t.id('poll-budget')$$, 0, '...and their votes');
select t.sees($$select 1 from public.trip_plan_items where id = t.id('book-ryokan') and added_by is null$$, 1, 'the booking Alex added stays with the group');
select t.sees($$select 1 from public.trip_plan_items where id = t.id('poll-osaka') and added_by is null$$, 1, '...and so does the poll, with no name');
select t.is(public.trip_plan(:'trip') -> 'route' ->> 'by', t.id('sam')::text, 'the route keeps the last change');
select t.changes($$delete from public.trip_plan_items where id = t.id('book-ryokan')$$, 1, 'what someone who left added is the group''s to remove');
select t.changes($$update public.trip_plan_items set title = 'Visas, sorted' where id = t.id('q-alex')$$, 1, '...and to change');
select t.as('jo');
select t.ok(jsonb_array_length(public.trip_plan(:'trip') -> 'secret' -> 0 -> 'answered') = 2
  and not (public.trip_plan(:'trip') -> 'secret' -> 0 -> 'answered') ? t.id('alex')::text, 'a secret answer goes with the person who gave it');

select t.finish();
rollback;
