-- Rules: one shared day. Travellers only; days and stays are the group's and the last change
-- stands; who is coming to a booking is on the trip; leaving takes you off.
begin;
select t.sample_trip() as trip \gset
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id, audience_choice) values (:'trip', t.id('jo'), 'viewers_after');
select t.share_with_maya(:'trip');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('jo'));

-- ---------------------------------------------------------------- days
select t.as('alex');
select (public.trip_plan(:'trip') ->> 'version')::bigint as v \gset
select public.set_trip_day(:'trip', 'kyoto', 1, '[{"p": "kyoto-fushimi-inari", "at": "08:30"}, {"p": "kyoto-nishiki", "at": null}]');
select t.ok((public.trip_plan(:'trip') ->> 'version')::bigint > :v, 'a changed day is a new version of the plan');
select t.as('sam');
select t.is(public.trip_plan(:'trip') -> 'days' -> 0 -> 'stops' -> 0 ->> 'at', '08:30', 'Sam sees the day Alex set');
select public.set_trip_day(:'trip', 'kyoto', 1, '[{"p": "kyoto-nishiki"}]');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'days'), 1, 'the last change stands, one row a day');
select t.is(public.trip_plan(:'trip') -> 'days' -> 0 ->> 'by', t.id('sam')::text, '...and everyone sees who made it');
select t.refused(format($$select public.set_trip_day(%L, 'kyoto', 1, '[{"p": "x", "at": "25:00"}]')$$, :'trip'), 'a time is a time');
select t.refused(format($$select public.set_trip_day(%L, 'kyoto', 1, '[{"p": "<b>"}]')$$, :'trip'), 'a stop is a place');
select t.refused(format($$select public.set_trip_day(%L, 'kyoto', 1, '[{"p": "x", "note": "hi"}]')$$, :'trip'), '...and nothing else');
select t.refused(format($$select public.set_trip_day(%L, 'kyoto', 0, '[]')$$, :'trip'), 'days count from one');
select t.refused(format($$insert into public.trip_days (trip_id, city_id, n) values (%L, 'kyoto', 2)$$, :'trip'), 'days change only through set_trip_day');

-- ---------------------------------------------------------------- stays
select public.set_trip_stay(:'trip', 'kyoto', 'Hotel Kanra', '190 Kitamachi', 34.9936, 135.7594);
select t.as('jo');
select t.is(public.trip_plan(:'trip') -> 'stays' -> 0 ->> 'label', 'Hotel Kanra', 'the group sees the stay Sam shared');
select t.refused(format($$select public.set_trip_stay(%L, 'kyoto', '   ', null, 1, 1)$$, :'trip'), 'a stay has a name');
select t.refused(format($$select public.set_trip_stay(%L, 'kyoto', 'No point')$$, :'trip'), '...and a point');

-- ---------------------------------------------------------------- bookings
select t.changes(format($$insert into public.trip_plan_items (id, trip_id, kind, added_by, title, booking_type, starts_on, starts_at, who) values (t.id('dinner'), %L, 'booking', t.id('jo'), 'Kaiseki dinner', 'food', '2027-07-14', '19:00', array[t.id('jo'), t.id('sam')])$$, :'trip'), 1, 'Jo books dinner at seven for two of them');
select t.is(public.trip_plan(:'trip') -> 'booked' -> 0 ->> 'time', '19:00', 'the plan has its time');
select t.as('alex');
select t.changes($$update public.trip_plan_items set who = array[t.id('jo'), t.id('sam'), t.id('alex')] where id = t.id('dinner')$$, 1, 'Alex is coming too');
select t.refused($$update public.trip_plan_items set who = array[t.id('maya')] where id = t.id('dinner')$$, 'a viewer cannot be coming');
select t.refused($$update public.trip_plan_items set who = array[t.id('sam'), t.id('sam')] where id = t.id('dinner')$$, 'each person once');
select t.refused(format($$insert into public.trip_plan_items (trip_id, kind, added_by, title, starts_at) values (%L, 'todo', t.id('alex'), 'A to-do', '10:00')$$, :'trip'), 'only a booking has a time');

-- ---------------------------------------------------------------- viewers and strangers
select t.as('maya');
select t.is(public.trip_plan(:'trip'), null::jsonb, 'a viewer sees none of the plan');
select t.sees($$select 1 from public.trip_days$$, 0, '...no days');
select t.sees($$select 1 from public.trip_stays$$, 0, '...and not where they sleep');
select t.refused(format($$select public.set_trip_day(%L, 'kyoto', 1, '[]')$$, :'trip'), '...and changes no day');
select t.refused(format($$select public.set_trip_stay(%L, 'kyoto', null)$$, :'trip'), '...and no stay');

-- ---------------------------------------------------------------- your data, and leaving
select t.as('sam');
select t.is(jsonb_array_length(public.export_my_data() -> 'days_you_changed'), 1, 'your data has the days you changed');
select t.is(jsonb_array_length(public.export_my_data() -> 'bookings_you_are_down_for'), 1, '...and what you are down for');
select t.changes(format($$delete from public.trip_travellers where trip_id = %L and account_id = t.id('sam')$$, :'trip'), 1, 'Sam leaves the trip');
select t.as('jo');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'booked' -> 0 -> 'who'), 2, 'leaving takes Sam off dinner');
select t.is(public.trip_plan(:'trip') -> 'days' -> 0 -> 'by', 'null'::jsonb, 'the day stays, with no name on it');
select public.set_trip_stay(:'trip', 'kyoto', null);
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'stays'), 0, 'a stay can be taken back');

select t.finish();
rollback;
