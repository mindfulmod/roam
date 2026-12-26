-- Rules: how a route is travelled, and what one of you chooses to tell the group about yourself.
begin;
select t.sample_trip() as trip \gset
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id, audience_choice) values (:'trip', t.id('jo'), 'viewers_after');
select t.share_with_maya(:'trip');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('jo'));
-- Still to come.
update public.trips set starts_on = current_date + 10, ends_on = current_date + 20 where id = :'trip';
delete from public.trip_stops where trip_id = :'trip';

-- ---------------------------------------------------------------- ways go with the route
select t.as('sam');
select public.set_trip_route(:'trip', '[{"city":"athens","days":2}]', current_date + 10);
select t.is(public.trip_plan(:'trip') -> 'ways', 'null'::jsonb, 'nobody has said yet how it is travelled');
select public.set_trip_route(:'trip', '[{"city":"athens","days":2},{"city":"naxos","days":3}]', current_date + 10,
  '{"back":true,"nights":["athens>naxos"],"wheels":["naxos"],"firm":"athens"}');
select t.as('jo');
select t.is(public.trip_plan(:'trip') -> 'ways' ->> 'back', 'true', 'everyone gets the last night back in Athens');
select t.is(public.trip_plan(:'trip') -> 'ways' -> 'nights' ->> 0, 'athens>naxos', '...and the night boat');
select public.set_trip_route(:'trip', '[{"city":"athens","days":3},{"city":"naxos","days":3}]', current_date + 10);
select t.is(public.trip_plan(:'trip') -> 'ways' ->> 'back', 'true', 'an older app changes the days and leaves the rest');
select t.is(public.trip_plan(:'trip') -> 'route' ->> 'rev', '3', 'one change is one version');
select public.set_trip_route(:'trip', '[{"city":"athens","days":3},{"city":"naxos","days":3}]', current_date + 10, '{}');
select t.is(public.trip_plan(:'trip') -> 'ways', '{}'::jsonb, 'and it can be taken back');
select public.set_trip_route(:'trip', '[{"city":"athens","days":3}]', null, '{"back":true,"hold":"hold:2027-07-10"}');
select t.is(public.trip_plan(:'trip') -> 'ways' ->> 'hold', 'hold:2027-07-10', 'a trip can wait, for everyone on it');
select public.set_trip_route(:'trip', '[{"city":"athens","days":3}]', current_date + 40, '{}');
select t.is(public.trip_plan(:'trip') -> 'ways', '{}'::jsonb, '...and be picked up again');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"hold":"because Sam is ill"}')$$, :'trip'), 'why it waits is not said in words');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"hold":true}')$$, :'trip'), 'a wait has its own shape');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"note":"hi"}')$$, :'trip'), 'only the ways the app knows');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"nights":["<b>"]}')$$, :'trip'), 'a night is two city ids');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"wheels":"naxos"}')$$, :'trip'), 'cars are a list');
select public.set_trip_route(:'trip', '[{"city":"whistler","days":7}]', current_date + 10,
  '{"ski":{"first":2,"none":1,"days":{"whistler":[2,3,4,6]}}}');
select t.is(public.trip_plan(:'trip') -> 'ways' -> 'ski' -> 'days' -> 'whistler' ->> 3, '6', 'a ski week goes with the route');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"ski":{"first":2,"none":1,"days":{"whistler":["mon"]}}}')$$, :'trip'), 'ski days are numbers');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"ski":{"first":2,"none":1,"days":{},"who":"Jo"}}')$$, :'trip'), '...and nobody is named');
select public.set_trip_route(:'trip', '[{"city":"siena","days":5}]', current_date + 10,
  '{"wed":{"name":"Anna and Marco","day":"2027-06-19","at":"16:30","to":"01:00","eve":"","next":"11:30","ride":"taxi","spot":{"label":"Villa","address":"","lat":43.4,"lon":11.4}}}');
select t.is(public.trip_plan(:'trip') -> 'ways' -> 'wed' ->> 'ride', 'taxi', 'a wedding goes with the route');
select public.set_trip_route(:'trip', '[{"city":"siena","days":5}]', current_date + 10, '{"wed":{"name":"","day":"","spot":null}}');
select t.is(public.trip_plan(:'trip') -> 'ways' -> 'wed' ->> 'day', '', '...before its day and place are known');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"wed":{"day":"2027-06-19","at":"late"}}')$$, :'trip'), 'its hour is a time');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"wed":{"day":"2027-06-19","ride":"horse"}}')$$, :'trip'), 'the ride back is one of four');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"wed":{"day":"2027-06-19","spot":{"label":"Villa","lat":"here","lon":11}}}')$$, :'trip'), 'a place is on the map');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"wed":{"day":"2027-06-19","guests":["Jo"]}}')$$, :'trip'), '...and nobody else is listed');
select public.set_trip_route(:'trip', '[{"city":"barcelona","days":9}]', current_date + 10,
  '{"cruise":{"ship":"World Europa","city":"barcelona","p":"barcelona","day":"2027-05-08","gap":1,"board":"","sail":"17:00","off":"08:00","ports":[{"p":"marseille","n":"","go":"marseille","at":"09:00","to":"19:00","back":""},{"sea":true}]}}');
select t.is(public.trip_plan(:'trip') -> 'ways' -> 'cruise' -> 'ports' -> 0 ->> 'to', '19:00', 'a cruise goes with the route');
select public.set_trip_route(:'trip', '[{"city":"vancouver","days":8},{"city":"anchorage","days":1}]', current_date + 10,
  '{"cruise":{"ship":"Anthem of the Seas","city":"vancouver","p":"vancouver","end":"seward","day":"2027-05-14","gap":1,"ports":[{"sea":true}]}}');
select t.is(public.trip_plan(:'trip') -> 'ways' -> 'cruise' ->> 'end', 'seward', '...and the other port it ends in');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"cruise":{"end":"SEWARD 1","ports":[]}}')$$, :'trip'), '...by its short name');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"cruise":{"day":"2027-05-08","fare":4000,"ports":[]}}')$$, :'trip'), '...never what it cost');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"cruise":{"day":"2027-05-08"}}')$$, :'trip'), 'it calls somewhere');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"cruise":{"ports":["marseille"]}}')$$, :'trip'), 'a port has its own shape');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"cruise":{"ports":[{"p":"marseille","at":"early"}]}}')$$, :'trip'), 'its hours are times');
select public.set_trip_route(:'trip', '[{"city":"auckland","days":2},{"city":"rotorua","days":1}]', current_date + 10, '{"van":{"bed":true,"last":false}}');
select t.is(public.trip_plan(:'trip') -> 'ways' -> 'van' ->> 'bed', 'true', 'a camper van goes with the route');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"van":{"bed":"yes"}}')$$, :'trip'), '...a night is in a bed or not');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{"van":{"plate":"ABC123"}}')$$, :'trip'), '...and nothing else is said of it');
select t.as('maya');
select t.refused(format($$select public.set_trip_route(%L, '[]', null, '{}')$$, :'trip'), 'a viewer changes nothing');
select t.refused(format($$select private.set_trip_route_before_ways(%L, '[]', null)$$, :'trip'), '...by no other door');

-- ---------------------------------------------------------------- a tell is yours
select t.as('jo');
select t.changes(format($$insert into public.trip_tells (trip_id, account_id, food) values (%L, t.id('jo'), '{"dont":["pork"],"allergic":["peanut"],"pen":true}')$$, :'trip'), 1, 'Jo tells the group about the peanuts');
select t.refused(format($$insert into public.trip_tells (trip_id, account_id, pace) values (%L, t.id('sam'), 'chair')$$, :'trip'), 'nobody tells for someone else');
select t.refused($$update public.trip_tells set food = '{"dont":["<b>hi"],"allergic":[],"pen":false}'$$, 'no free text');
select t.refused($$update public.trip_tells set food = '{"dont":[],"allergic":[],"pen":false,"why":"x"}'$$, 'nothing but the three');
select t.refused($$update public.trip_tells set work = '{"2027-04-07":["nine","five"]}'$$, 'hours are hours');
select t.refused($$update public.trip_tells set pace = 'slow'$$, 'step-free or gentle');
select t.changes($$update public.trip_tells set work = '{"2027-04-07":["09:00","17:00"]}'$$, 1, 'and when Jo works');
select t.as('sam');
select t.is(public.trip_plan(:'trip') -> 'tells' -> 0 -> 'food' -> 'allergic' ->> 0, 'peanut', 'the others on the trip know');
select t.changes($$update public.trip_tells set food = null$$, 0, '...and cannot change it');
select t.changes($$delete from public.trip_tells$$, 0, '...or remove it');
select t.as('maya');
select t.sees($$select 1 from public.trip_tells$$, 0, 'a viewer never learns what someone cannot eat');
select t.is(public.trip_plan(:'trip'), null::jsonb, '...nor through the plan');
select t.refused(format($$insert into public.trip_tells (trip_id, account_id, pace) values (%L, t.id('maya'), 'chair')$$, :'trip'), '...and has nothing to tell');

-- ---------------------------------------------------------------- taking it back, and your data
select t.as('jo');
select t.is(jsonb_array_length(public.export_my_data() -> 'what_you_told_a_trip'), 1, 'your data has what you told');
update public.trip_tells set food = null;
select t.as('sam');
select t.is(public.trip_plan(:'trip') -> 'tells' -> 0 -> 'food', 'null'::jsonb, 'taken back is gone for everyone');
select t.is(public.trip_plan(:'trip') -> 'tells' -> 0 -> 'work' ->> '2027-04-07', '["09:00", "17:00"]', '...and the rest stays as it was');

-- ---------------------------------------------------------------- once the trip is over
reset role;
-- As if time had passed: nobody can back-date a trip themselves.
alter table public.trips disable trigger guard_trip_dates;
update public.trips set starts_on = current_date - 20, ends_on = current_date - 10 where id = :'trip';
select t.as('sam');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'tells'), 0, 'over, the others no longer see it');
select t.as('jo');
select t.sees($$select 1 from public.trip_tells$$, 1, 'your own is yours to see until it is tidied away');
reset role;
select private.housekeeping();
select t.sees($$select 1 from public.trip_tells$$, 0, 'and the daily tidy-up deletes it');

-- ---------------------------------------------------------------- leaving
update public.trips set starts_on = current_date + 10, ends_on = current_date + 20 where id = :'trip';
alter table public.trips enable trigger guard_trip_dates;
select t.as('jo');
insert into public.trip_tells (trip_id, account_id, pace) values (:'trip', t.id('jo'), 'gentle');
delete from public.trip_travellers where trip_id = :'trip' and account_id = t.id('jo');
reset role;
select t.sees($$select 1 from public.trip_tells$$, 0, 'leaving takes what you told');
select t.finish();
rollback;
