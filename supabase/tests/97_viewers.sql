-- Rules: friends who did not travel. Anyone who can see a trip loves and comments on its stops;
-- "want to go" is the viewer's own and only the travellers see where it led; you remove your own
-- comment and any traveller removes any comment on their trip; your part goes with you; blocks
-- never show; none of it reaches anyone who cannot see the trip.
begin;
select t.sample_trip() as trip \gset

-- ---------------------------------------------------------------- before the trip is shared
select t.as('maya');
select t.refused(format($$insert into public.trip_loves (trip_id, stop_id, account_id) values (%L, t.id('stop-alex'), t.id('maya'))$$, :'trip'),
  'a friend who is not yet a viewer cannot love a stop');
select t.refused(format($$insert into public.trip_comments (trip_id, stop_id, author_id, body) values (%L, t.id('stop-alex'), t.id('maya'), 'Hi')$$, :'trip'),
  '...nor comment');
select t.is((select count(*) from public.shared_with_me()), 0::bigint, 'nothing is shared with Maya yet');
select t.is(public.trip_talk(:'trip'), null::jsonb, 'Maya cannot read the talk on a trip she cannot see');
select t.is(public.trip_sharing(:'trip'), null::jsonb, '...nor how it is shared');

-- What the travellers see while they decide.
select t.as('alex');
insert into public.trip_viewers (trip_id, viewer_id, invited_by) values (:'trip', t.id('maya'), t.id('alex'));
select t.is((public.trip_sharing(:'trip') ->> 'open'), 'travellers', 'the trip is closed while anyone keeps it to the travellers');
select t.is((public.trip_sharing(:'trip') -> 'viewers' -> 0 ->> 'name'), 'Maya', 'the travellers see who was proposed');
select t.is(jsonb_array_length(public.trip_sharing(:'trip') -> 'viewers' -> 0 -> 'yes'), 1, '...and that only Alex has said yes so far');
select t.is(jsonb_array_length(public.trip_sharing(:'trip') -> 'choices'), 2, 'each traveller''s choice is listed for the travellers');
select t.as('maya');
select t.is((select count(*) from public.shared_with_me()), 0::bigint, 'a proposed viewer is still not told');

-- ---------------------------------------------------------------- once every traveller agrees
select t.as('sam');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('sam'));
update public.trip_traveller_settings set audience_choice = 'viewers_after' where account_id = t.id('sam');
select t.as('alex');
update public.trip_traveller_settings set audience_choice = 'viewers_after' where account_id = t.id('alex');
select t.is((public.trip_sharing(:'trip') ->> 'letting_in')::boolean, true, 'all agreed and the trip is over: viewers are let in');

select t.as('maya');
select t.is((select count(*) from public.shared_with_me()), 1::bigint, 'the story is shared with Maya');
select t.is((select array(select unnest(travellers) order by 1) from public.shared_with_me()), array['Alex', 'Sam'], '...naming its travellers');
select t.ok((select cover from public.shared_with_me()) is not null, '...with a photo for its cover');
select t.is(public.trip_sharing(:'trip'), null::jsonb, 'a viewer never sees who chose what');
select t.changes(format($$insert into public.trip_loves (trip_id, stop_id, account_id) values (%L, t.id('stop-alex'), t.id('maya'))$$, :'trip'), 1, 'Maya loves a stop');
select t.refused(format($$insert into public.trip_loves (trip_id, stop_id, account_id) values (%L, t.id('stop-alex'), t.id('maya'))$$, :'trip'), '...once only');
select t.refused(format($$insert into public.trip_loves (trip_id, stop_id, account_id) values (%L, t.id('stop-sam'), t.id('jo'))$$, :'trip'), 'nobody loves in someone else''s name');
select t.changes(format($$insert into public.trip_comments (id, trip_id, stop_id, author_id, body) values (t.id('maya-says'), %L, t.id('stop-alex'), t.id('maya'), 'Adding this to my list!')$$, :'trip'), 1, 'Maya comments on a stop');
select t.refused(format($$insert into public.trip_comments (id, trip_id, stop_id, author_id, body) values (t.id('maya-says'), %L, t.id('stop-alex'), t.id('maya'), 'Again')$$, :'trip'), 'sending the same comment twice adds nothing');
select t.refused(format($$insert into public.trip_comments (trip_id, stop_id, author_id, body) values (%L, t.id('stop-alex'), t.id('alex'), 'Fake')$$, :'trip'), 'nobody comments in someone else''s name');
select t.refused(format($$insert into public.trip_comments (trip_id, stop_id, author_id, body) values (%L, t.id('stop-alex'), t.id('maya'), '   ')$$, :'trip'), 'a comment needs words');
select t.refused(format($$insert into public.trip_comments (trip_id, stop_id, author_id, body) values (%L, t.id('stop-alex'), t.id('maya'), repeat('a', 501))$$, :'trip'), 'a comment is at most 500 characters');
select t.refused(format($$insert into public.trip_comments (trip_id, stop_id, author_id, body) values (%L, t.id('stop-alex'), t.id('maya'), 'ok' || chr(8238) || 'gpj.exe')$$, :'trip'), 'a comment cannot hide a direction mark');
select t.changes(format($$insert into public.trip_saves (trip_id, stop_id, account_id) values (%L, t.id('stop-alex'), t.id('maya'))$$, :'trip'), 1, 'Maya wants to go to a stop');
select t.refused($$update public.trip_comments set body = 'Changed'$$, 'a comment cannot be rewritten afterwards');
select t.is(jsonb_array_length(public.trip_talk(:'trip') -> 'loves'), 1, 'Maya reads the loves');
select t.is(public.trip_talk(:'trip') -> 'comments' -> 0 ->> 'name', 'Maya', '...and the comments, with names');

select t.as('alex');
select t.changes(format($$insert into public.trip_loves (trip_id, stop_id, account_id) values (%L, t.id('stop-sam'), t.id('alex'))$$, :'trip'), 1, 'a traveller loves a stop too');
select t.changes(format($$insert into public.trip_comments (id, trip_id, stop_id, author_id, body) values (t.id('alex-says'), %L, t.id('stop-alex'), t.id('alex'), 'Go early!')$$, :'trip'), 1, '...and answers Maya');
select t.refused(format($$insert into public.trip_saves (trip_id, stop_id, account_id) values (%L, t.id('stop-sam'), t.id('alex'))$$, :'trip'), '"want to go" is for friends who did not travel');
select t.sees($$select 1 from public.trip_saves$$, 1, 'the travellers see where their story sent Maya');
select t.is(public.trip_talk(:'trip') -> 'saves' -> 0 ->> 'name', 'Maya', '...by name');

-- A second viewer sees the talk but not where it sent anyone.
select t.as_setup();
insert into public.friendships (requester_id, addressee_id, status) values
  (t.id('alex'), t.id('leo'), 'accepted'), (t.id('sam'), t.id('leo'), 'accepted');
select t.as('alex');
insert into public.trip_viewers (trip_id, viewer_id, invited_by) values (:'trip', t.id('leo'), t.id('alex'));
select t.as('sam');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('leo'), t.id('sam'));
select t.as('leo');
select t.sees($$select 1 from public.trip_comments$$, 2, 'another viewer reads the comments');
select t.sees($$select 1 from public.trip_saves$$, 0, '...but never another viewer''s "want to go"');
select t.is(jsonb_array_length(public.trip_talk(:'trip') -> 'saves'), 0, '...not even through the talk');
select t.changes($$delete from public.trip_comments where id = t.id('maya-says')$$, 0, 'a viewer cannot remove someone else''s comment');
select t.changes($$delete from public.trip_loves where account_id = t.id('maya')$$, 0, '...nor their love');

-- ---------------------------------------------------------------- closing again
select t.as('sam');
update public.trip_traveller_settings set audience_choice = 'travellers' where account_id = t.id('sam');
select t.as('maya');
select t.is((select count(*) from public.shared_with_me()), 0::bigint, 'one traveller closing the trip takes it off Maya''s list at once');
select t.sees($$select 1 from public.trip_comments$$, 0, '...and its comments, even her own');
select t.refused(format($$insert into public.trip_loves (trip_id, stop_id, account_id) values (%L, t.id('stop-sam'), t.id('maya'))$$, :'trip'), '...and she cannot love anything on it');
select t.as('alex');
select t.sees($$select 1 from public.trip_comments where author_id = t.id('maya')$$, 1, 'what Maya wrote stays for the travellers');
select t.is((public.trip_sharing(:'trip') ->> 'letting_in')::boolean, false, 'the travellers see the trip is closed');
select t.as('sam');
update public.trip_traveller_settings set audience_choice = 'viewers_after' where account_id = t.id('sam');

-- ---------------------------------------------------------------- removing comments
select t.as('maya');
select t.changes($$delete from public.trip_comments where id = t.id('alex-says')$$, 0, 'Maya cannot remove Alex''s comment');
select t.as('sam');
select t.changes($$delete from public.trip_comments where id = t.id('alex-says')$$, 1, 'any traveller can remove a comment on their trip');

-- ---------------------------------------------------------------- your part goes with you
select t.as('leo');
insert into public.trip_loves (trip_id, stop_id, account_id) values (:'trip', t.id('stop-alex'), t.id('leo'));
insert into public.trip_comments (trip_id, stop_id, author_id, body) values (:'trip', t.id('stop-alex'), t.id('leo'), 'Lovely');
insert into public.trip_saves (trip_id, stop_id, account_id) values (:'trip', t.id('stop-alex'), t.id('leo'));
select t.changes($$delete from public.trip_viewers where viewer_id = t.id('leo')$$, 1, 'Leo steps away from the story');
select t.as_setup();
select t.is((select count(*) from public.trip_loves where account_id = t.id('leo'))
  + (select count(*) from public.trip_comments where author_id = t.id('leo'))
  + (select count(*) from public.trip_saves where account_id = t.id('leo')), 0::bigint,
  'his loves, comments and saves went with him');

-- Blocking a viewer takes them off the trip; their words go, and to them it looks like closing.
select t.as('sam');
insert into public.blocks (blocker_id, blocked_id) values (t.id('sam'), t.id('maya'));
select t.as('maya');
select t.is((select count(*) from public.shared_with_me()), 0::bigint, 'blocked by a traveller: the story is no longer shared with her');
select t.as('alex');
select t.sees($$select 1 from public.trip_viewers where viewer_id = t.id('maya')$$, 0, 'the block took her off the trip');
select t.sees($$select 1 from public.trip_comments where author_id = t.id('maya')$$, 0, '...and her comments with her');

-- What a blocked person wrote is never shown to the one who blocked them.
select t.as_setup();
delete from public.blocks;
insert into public.friendships (requester_id, addressee_id, status) values (t.id('sam'), t.id('maya'), 'accepted')
  on conflict do nothing;
select t.share_with_maya(:'trip');
select t.as('maya');
insert into public.trip_comments (id, trip_id, stop_id, author_id, body) values (t.id('maya-2'), :'trip', t.id('stop-sam'), t.id('maya'), 'Back again');
select t.as('alex');
insert into public.blocks (blocker_id, blocked_id) values (t.id('alex'), t.id('jo'));
select t.as_setup();
insert into public.friendships (requester_id, addressee_id, status) values (t.id('alex'), t.id('jo'), 'accepted')
  on conflict do nothing;
select t.as('sam');
insert into public.trip_viewers (trip_id, viewer_id, invited_by) values (:'trip', t.id('jo'), t.id('sam'));
select t.as('alex');
select t.sees($$select 1 from public.trip_viewers where viewer_id = t.id('jo')$$, 1, 'Sam proposes Jo, whom Alex blocked');
select t.as('jo');
select t.sees($$select 1 from public.trips$$, 0, '...Alex never said yes, so Jo cannot see it, as with any no');

-- Leaving Tandem Roads hides your words at once.
select t.as('maya');
select public.request_account_deletion();
select t.as('alex');
select t.sees($$select 1 from public.trip_comments where author_id = t.id('maya')$$, 0, 'someone leaving Tandem Roads disappears from every story at once');
select t.is(jsonb_array_length(public.trip_sharing(:'trip') -> 'viewers'), 1, '...and from the list of viewers');
select t.as('maya');
select public.cancel_account_deletion();

-- A traveller leaving takes their loves and comments.
select t.as('sam');
insert into public.trip_comments (trip_id, stop_id, author_id, body) values (:'trip', t.id('stop-alex'), t.id('sam'), 'Best day');
delete from public.trip_travellers where account_id = t.id('sam');
select t.as_setup();
select t.is((select count(*) from public.trip_comments where author_id = t.id('sam')), 0::bigint, 'a traveller leaving takes their comments');

-- Your data includes it all.
select t.as('maya');
select t.is(jsonb_array_length(public.export_my_data() -> 'comments_you_wrote'), 1, 'your data includes the comments you wrote');
select t.is(jsonb_array_length(public.export_my_data() -> 'stories_shared_with_you'), 1, '...and the stories shared with you');

-- And nobody signed out gets any of it.
select t.as_signed_out();
select t.refused($$select 1 from public.trip_comments$$, 'signed out: no comments');
select t.refused($$select public.trip_talk(gen_random_uuid())$$, 'signed out: cannot ask for the talk');
select t.refused($$select public.shared_with_me()$$, 'signed out: nothing is shared');

select t.finish();
rollback;
