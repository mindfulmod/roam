-- Rules: easing a trip with friends. Travellers only; your energy answer is yours and the group
-- sees only the lowest once everyone answered; meeting points and "late"/"here"; money rows are
-- shared work, never rewritten; leaving takes your answers and keeps the sums.
begin;
select t.sample_trip() as trip \gset
insert into public.places (id, kind, name) values ('kyoto-fushimi-inari', 'guide', 'Fushimi Inari');
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id, audience_choice) values (:'trip', t.id('jo'), 'viewers_after');
select t.share_with_maya(:'trip');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('jo'));

-- ---------------------------------------------------------------- energy
select t.as('alex');
select t.changes(format($$insert into public.trip_energy (trip_id, account_id, day, level) values (%L, t.id('alex'), current_date, 3)$$, :'trip'), 1, 'Alex says today is a big day');
select t.refused(format($$insert into public.trip_energy (trip_id, account_id, day, level) values (%L, t.id('sam'), current_date, 3)$$, :'trip'), 'nobody answers in someone else''s name');
select t.refused(format($$insert into public.trip_energy (trip_id, account_id, day, level) values (%L, t.id('alex'), current_date - 5, 1)$$, :'trip'), 'energy is for today, not last week');
select t.refused(format($$insert into public.trip_energy (trip_id, account_id, day, level) values (%L, t.id('alex'), current_date + 1, 4)$$, :'trip'), 'three levels only');
select t.as('sam');
select t.changes(format($$insert into public.trip_energy (trip_id, account_id, day, level) values (%L, t.id('sam'), current_date, 1)$$, :'trip'), 1, 'Sam would like a gentle day');
select t.sees($$select 1 from public.trip_energy$$, 1, 'Sam sees only Sam''s own answer');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'energy' -> 0 -> 'answered'), 2, 'the group sees who has answered');
select t.is(public.trip_plan(:'trip') -> 'energy' -> 0 -> 'lowest', 'null'::jsonb, '...but no answer until everyone has');
select t.is(public.trip_plan(:'trip') -> 'energy_mine' -> 0 ->> 'level', '1', 'Sam''s own answer comes back to Sam');
select t.as('jo');
select t.changes(format($$insert into public.trip_energy (trip_id, account_id, day, level) values (%L, t.id('jo'), current_date, 2)$$, :'trip'), 1, 'Jo answers last');
select t.is(public.trip_plan(:'trip') -> 'energy' -> 0 ->> 'lowest', '1', 'once everyone has, the group sees the lowest answer');
select t.is(public.trip_plan(:'trip') -> 'energy_mine', ('[{"day": "' || current_date || '", "level": 2}]')::jsonb, '...and Jo still sees only Jo''s own');
select t.ok(public.trip_plan(:'trip')::text !~ (t.id('sam')::text || '.{0,40}"level"'), 'nothing ties an answer to a person');
select t.changes($$update public.trip_energy set level = 1 where account_id = t.id('jo')$$, 1, 'Jo changes their mind');
select t.changes($$update public.trip_energy set level = 3 where account_id = t.id('alex')$$, 0, '...but cannot change Alex''s');
select t.refused($$update public.trip_energy set day = current_date + 1 where account_id = t.id('jo')$$, 'an answer stays on its day');
select t.as('maya');
select t.is(public.trip_plan(:'trip'), null::jsonb, 'a viewer sees none of it');
select t.is(public.trip_energy_results(:'trip'), null::jsonb, '...not even who answered');
select t.refused(format($$insert into public.trip_energy (trip_id, account_id, day, level) values (%L, t.id('maya'), current_date, 2)$$, :'trip'), '...and cannot answer');

-- ---------------------------------------------------------------- meeting points
select t.as('alex');
select t.changes(format($$insert into public.trip_meets (id, trip_id, added_by, day, at, place_id, label) values (t.id('meet-inari'), %L, t.id('alex'), current_date, '17:30', 'kyoto-fushimi-inari', 'Fushimi Inari gate')$$, :'trip'), 1, 'Alex sets where and when to meet');
select t.changes(format($$insert into public.trip_meets (id, trip_id, added_by, day, at, label, lat, lng) values (t.id('meet-stay'), %L, t.id('alex'), current_date, '22:00', 'Our stay', 35.0, 135.76)$$, :'trip'), 1, '...or at a point, like the stay');
select t.refused(format($$insert into public.trip_meets (trip_id, added_by, day, at, label, lat) values (%L, t.id('alex'), current_date, '22:00', 'Half a point', 35.0)$$, :'trip'), 'a point has both halves');
select t.refused(format($$insert into public.trip_meets (trip_id, added_by, day, at, label) values (%L, t.id('alex'), current_date + 9, '10:00', 'Next week')$$, :'trip'), 'meeting points are for today or tomorrow');
select t.refused(format($$insert into public.trip_meets (trip_id, added_by, day, at, label) values (%L, t.id('sam'), current_date, '10:00', 'Not mine')$$, :'trip'), 'nobody sets one in someone else''s name');
select t.refused($$update public.trip_meets set label = 'Changed'$$, 'a meeting point is never rewritten');
select t.as('sam');
select t.changes(format($$insert into public.trip_meet_marks (trip_id, meet_id, account_id, state, late_min) values (%L, t.id('meet-inari'), t.id('sam'), 'late', 15)$$, :'trip'), 1, 'Sam is running fifteen minutes late');
select t.changes($$update public.trip_meet_marks set state = 'here', late_min = null where account_id = t.id('sam')$$, 1, '...then is there');
select t.refused(format($$insert into public.trip_meet_marks (trip_id, meet_id, account_id, state) values (%L, t.id('meet-inari'), t.id('jo'), 'here')$$, :'trip'), 'nobody marks someone else');
select t.refused(format($$insert into public.trip_meet_marks (trip_id, meet_id, account_id, state) values (%L, t.id('meet-stay'), t.id('sam'), 'late')$$, :'trip'), 'late says how late');
select t.changes($$delete from public.trip_meets where id = t.id('meet-inari')$$, 0, 'Sam cannot remove Alex''s meeting point');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'meets'), 2, 'everyone on the trip sees the meeting points');
select t.is(public.trip_plan(:'trip') -> 'marks' -> 0 ->> 'state', 'here', '...and who is there');
select t.as('maya');
select t.sees($$select 1 from public.trip_meets$$, 0, 'a viewer sees no meeting point');
select t.sees($$select 1 from public.trip_meet_marks$$, 0, '...and no marks');

-- ---------------------------------------------------------------- money
select t.as('alex');
select t.changes(format($$insert into public.trip_spends (id, trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (t.id('spend-dinner'), %L, t.id('alex'), t.id('alex'), array[t.id('alex'), t.id('sam'), t.id('jo')], 12000, 'JPY', 'food', current_date)$$, :'trip'), 1, 'Alex paid dinner for the three of them');
select t.changes(format($$insert into public.trip_spends (id, trip_id, added_by, paid_by, shared_by, amount, currency, what, note, day) values (t.id('spend-taxi'), %L, t.id('alex'), t.id('sam'), array[t.id('alex'), t.id('sam')], 3000, 'JPY', 'ride', 'Taxi home', current_date)$$, :'trip'), 1, '...and notes the taxi Sam paid for the two of them');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (%L, t.id('alex'), t.id('alex'), array[t.id('alex'), t.id('maya')], 50, 'JPY', 'food', current_date)$$, :'trip'), 'a cost is shared by travellers only');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (%L, t.id('alex'), t.id('leo'), array[t.id('alex')], 50, 'JPY', 'food', current_date)$$, :'trip'), 'whoever paid is on the trip');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (%L, t.id('alex'), t.id('alex'), array[t.id('sam'), t.id('sam')], 50, 'JPY', 'food', current_date)$$, :'trip'), 'each person shares a cost once');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (%L, t.id('alex'), t.id('alex'), array[t.id('sam')], 0, 'JPY', 'food', current_date)$$, :'trip'), 'a cost is more than nothing');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (%L, t.id('alex'), t.id('alex'), array[t.id('alex')], 50, 'JPY', 'back', current_date)$$, :'trip'), 'paying back is to someone else');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (%L, t.id('sam'), t.id('alex'), array[t.id('alex')], 50, 'JPY', 'food', current_date)$$, :'trip'), 'nobody adds in someone else''s name');
select t.refused($$update public.trip_spends set amount = 1 where id = t.id('spend-dinner')$$, 'a cost is never rewritten');
select t.as('jo');
select t.changes(format($$insert into public.trip_spends (id, trip_id, added_by, paid_by, shared_by, amount, currency, what, day) values (t.id('spend-back'), %L, t.id('jo'), t.id('jo'), array[t.id('alex')], 4000, 'JPY', 'back', current_date)$$, :'trip'), 1, 'Jo pays Alex back');
select t.changes($$delete from public.trip_spends where id = t.id('spend-dinner')$$, 0, 'Jo cannot remove what Alex paid');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'spends'), 3, 'everyone on the trip sees the money rows');
select t.as('sam');
select t.changes($$delete from public.trip_spends where id = t.id('spend-taxi')$$, 1, 'whoever paid can remove a cost someone else added');
select t.as('maya');
select t.sees($$select 1 from public.trip_spends$$, 0, 'a viewer sees no money');

-- ---------------------------------------------------------------- the version and your data
select t.as('alex');
select (public.trip_plan(:'trip') ->> 'version')::bigint as v \gset
insert into public.trip_meet_marks (trip_id, meet_id, account_id, state) values (:'trip', t.id('meet-inari'), t.id('alex'), 'here');
select t.ok((public.trip_plan(:'trip') ->> 'version')::bigint > :v, 'a mark moves the version on');
select t.is(jsonb_array_length(public.export_my_data() -> 'costs_you_added_or_paid'), 1, 'your data includes the money rows you added or paid');
select t.is(jsonb_array_length(public.export_my_data() -> 'energy_you_gave'), 1, '...and your energy answers');
select t.ok(public.export_my_data() ? 'plan_items_you_added', '...and everything it held before');

-- ---------------------------------------------------------------- leaving
select t.as('jo');
delete from public.trip_travellers where trip_id = :'trip' and account_id = t.id('jo');
select t.as('alex');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'energy' -> 0 -> 'answered'), 2, 'Jo leaving takes Jo''s energy answer');
select t.sees($$select 1 from public.trip_spends where id = t.id('spend-back') and added_by is null and paid_by = t.id('jo')$$, 1, '...but the payment stays, so the sums hold');
select t.as('alex');
delete from public.trip_travellers where trip_id = :'trip' and account_id = t.id('alex');
select t.as('sam');
select t.changes($$delete from public.trip_meets where id = t.id('meet-stay')$$, 1, 'a meeting point whose setter left is anyone''s to remove');
select t.sees($$select 1 from public.trip_meet_marks where account_id = t.id('alex')$$, 0, 'Alex leaving takes Alex''s marks');

select t.finish();
rollback;
