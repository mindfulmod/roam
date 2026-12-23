-- Rules: splitting up and regrouping. Travellers only; only you say where you go; anyone adds an
-- option or says you are back together; the split hangs on its meeting point; leaving takes what
-- you said.
begin;
select t.sample_trip() as trip \gset
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id, audience_choice) values (:'trip', t.id('jo'), 'viewers_after');
select t.share_with_maya(:'trip');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('jo'));

select t.as('alex');
select t.changes(format($$insert into public.trip_meets (id, trip_id, added_by, day, at, label) values (t.id('meet'), %L, t.id('alex'), current_date, '18:00', 'Our stay')$$, :'trip'), 1, 'Alex sets where and when to meet');
select t.changes(format($$insert into public.trip_splits (id, trip_id, meet_id, added_by, day, starts_at, otherwise) values (t.id('split'), %L, t.id('meet'), t.id('alex'), current_date, '14:00', 'stay')$$, :'trip'), 1, '...and the group splits up until then');
select t.changes(format($$insert into public.trip_split_sides (id, trip_id, split_id, added_by, label) values (t.id('museum'), %L, t.id('split'), t.id('alex'), 'The museum')$$, :'trip'), 1, 'one way to go');
select t.changes(format($$insert into public.trip_split_picks (trip_id, split_id, account_id, state, side_id) values (%L, t.id('split'), t.id('alex'), 'side', t.id('museum'))$$, :'trip'), 1, 'Alex is off to the museum');
select t.refused(format($$insert into public.trip_split_picks (trip_id, split_id, account_id, state) values (%L, t.id('split'), t.id('sam'), 'own')$$, :'trip'), 'nobody says it for someone else');
select t.as('sam');
select t.changes(format($$insert into public.trip_split_sides (trip_id, split_id, added_by, label) values (%L, t.id('split'), t.id('sam'), 'Shopping')$$, :'trip'), 1, 'anyone adds an option');
select t.refused(format($$insert into public.trip_split_picks (trip_id, split_id, account_id, state) values (%L, t.id('split'), t.id('sam'), 'side')$$, :'trip'), 'a half is one of the options');
select t.changes(format($$insert into public.trip_split_picks (trip_id, split_id, account_id, state) values (%L, t.id('split'), t.id('sam'), 'own')$$, :'trip'), 1, 'Sam goes on their own');
select t.changes($$update public.trip_split_picks set state = 'rest' where account_id = t.id('sam')$$, 1, '...then rests instead');
select t.changes($$update public.trip_split_picks set state = 'own', side_id = null where account_id = t.id('alex')$$, 0, 'Sam cannot change what Alex said');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'splits' -> 0 -> 'picks'), 2, 'the group sees what each has said, and Jo has said nothing yet');
select t.is(public.trip_plan(:'trip') -> 'splits' -> 0 ->> 'from', '14:00', '...and since when');
select t.is(jsonb_array_length(public.export_my_data() -> 'when_you_split_up'), 1, 'your data has what you said');

select t.as('maya');
select t.sees($$select 1 from public.trip_splits$$, 0, 'a viewer never learns the group is apart');
select t.sees($$select 1 from public.trip_split_picks$$, 0, '...nor who is on their own');
select t.sees($$select 1 from public.trip_split_sides$$, 0, '...nor where');
select t.changes($$update public.trip_splits set ended_at = now()$$, 0, '...and changes nothing');
select t.refused(format($$insert into public.trip_split_picks (trip_id, split_id, account_id, state) values (%L, t.id('split'), t.id('maya'), 'own')$$, :'trip'), '...and joins nothing');

select t.as('jo');
select t.refused($$update public.trip_splits set otherwise = 'call'$$, 'only "back together" changes a split');
select t.changes($$update public.trip_splits set ended_at = now() where id = t.id('split')$$, 1, 'anyone says you are back together');
select t.is(public.trip_plan(:'trip') -> 'splits' -> 0 ->> 'ended', 'true', '...and everyone sees it');

select t.as('sam');
delete from public.trip_travellers where trip_id = :'trip' and account_id = t.id('sam');
select t.as('alex');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'splits' -> 0 -> 'picks'), 1, 'leaving takes what Sam said');
select t.changes($$delete from public.trip_meets where id = t.id('meet')$$, 1, 'the meeting point is removed');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'splits'), 0, '...and the split with it');

select t.finish();
rollback;
