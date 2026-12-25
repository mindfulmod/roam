-- Rules: when you land and leave, and at which airport, is known only once you say so.
begin;
select t.sample_trip() as trip \gset
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id, audience_choice) values (:'trip', t.id('jo'), 'viewers_after');
select t.share_with_maya(:'trip');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('jo'));

select t.as('sam');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'parties'), 0, 'nobody''s flight is known by itself');
select t.as('jo');
select t.changes(format($$insert into public.trip_parties (trip_id, account_id, arrives_on, arrives_at, arrives_via) values (%L, t.id('jo'), current_date + 2, '15:20', 'NRT')$$, :'trip'), 1, 'Jo says when and where');
select t.refused($$update public.trip_parties set arrives_via = 'AC 001'$$, 'an airport, never a flight number');
select t.refused($$update public.trip_parties set arrives_via = 'nrt'$$, 'a code as the app writes it');
select t.changes($$update public.trip_parties set arrives_via = 'land'$$, 1, 'a train, a bus or a car');
select t.changes($$update public.trip_parties set arrives_via = 'HND', leaves_on = current_date + 5, leaves_at = '18:00', leaves_via = 'NRT'$$, 1, 'home from another airport');

select t.as('sam');
select t.is(public.trip_plan(:'trip') -> 'parties' -> 0 ->> 'from_via', 'HND', 'the others see the airport');
select t.is(public.trip_plan(:'trip') -> 'parties' -> 0 ->> 'to_via', 'NRT', '...and the one for the way home');
select t.changes($$update public.trip_parties set arrives_via = 'KIX'$$, 0, '...and cannot change it');
select t.as('maya');
select t.sees($$select 1 from public.trip_parties$$, 0, 'a viewer sees none of it');

select t.as('jo');
select t.is(public.export_my_data() -> 'when_you_come_and_go' -> 0 ->> 'arrives_by', 'HND', 'it is in your copy of your data');
update public.trip_parties set arrives_at = null;
select t.is(public.trip_plan(:'trip') -> 'parties' -> 0 ->> 'from_via', null, 'taking the time back takes the airport too');
delete from public.trip_travellers where trip_id = :'trip' and account_id = t.id('jo');
select t.as('sam');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'parties'), 0, 'leaving takes it all');
select t.finish();
rollback;
