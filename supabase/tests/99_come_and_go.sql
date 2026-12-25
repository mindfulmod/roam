-- Rules: when each of you comes and goes, who comes with you, and costs split by shares.
begin;
select t.sample_trip() as trip \gset
insert into public.trip_travellers (trip_id, account_id, status) values (:'trip', t.id('jo'), 'active');
insert into public.trip_traveller_settings (trip_id, account_id, audience_choice) values (:'trip', t.id('jo'), 'viewers_after');
select t.share_with_maya(:'trip');
insert into public.trip_viewer_approvals (trip_id, viewer_id, traveller_id) values (:'trip', t.id('maya'), t.id('jo'));

-- ---------------------------------------------------------------- your days are yours
select t.as('jo');
select t.changes(format($$insert into public.trip_parties (trip_id, account_id, arrives_on, arrives_at, adults, kids) values (%L, t.id('jo'), current_date + 2, '15:20', 1, 2)$$, :'trip'), 1, 'Jo comes two days later, with three others');
select t.refused(format($$insert into public.trip_parties (trip_id, account_id) values (%L, t.id('sam'))$$, :'trip'), 'nobody sets someone else''s days');
select t.refused($$update public.trip_parties set leaves_on = current_date$$, 'leaving comes after arriving');
select t.refused($$update public.trip_parties set leaves_at = '10:00'$$, 'a time needs its day');
select t.refused($$update public.trip_parties set kids = 40$$, 'a family, not a school');
select t.refused($$update public.trip_parties set account_id = t.id('sam')$$, 'a row stays with its person');
select t.as('sam');
select t.is(public.trip_plan(:'trip') -> 'parties' -> 0 ->> 'from_at', '15:20', 'everyone on the trip sees when Jo lands');
select t.changes($$update public.trip_parties set kids = 0$$, 0, '...and cannot change it');
select t.changes($$delete from public.trip_parties$$, 0, '...or remove it');
select t.as('maya');
select t.sees($$select 1 from public.trip_parties$$, 0, 'a viewer does not see who was there when');
select t.refused(format($$insert into public.trip_parties (trip_id, account_id) values (%L, t.id('maya'))$$, :'trip'), '...and has no days of their own');

-- ---------------------------------------------------------------- energy waits for who is there
select t.as('alex');
insert into public.trip_energy (trip_id, account_id, day, level) values (:'trip', t.id('alex'), current_date, 3);
select t.is(public.trip_plan(:'trip') -> 'energy' -> 0 -> 'lowest', 'null'::jsonb, 'one answer is never shown alone');
select t.as('sam');
insert into public.trip_energy (trip_id, account_id, day, level) values (:'trip', t.id('sam'), current_date, 2);
select t.is(public.trip_plan(:'trip') -> 'energy' -> 0 ->> 'lowest', '2', 'nobody waits for Jo, who isn''t there yet');
select t.as('jo');
update public.trip_parties set arrives_on = current_date - 1;
select t.is(public.trip_plan(:'trip') -> 'energy' -> 0 -> 'lowest', 'null'::jsonb, 'once Jo has settled in, Jo is asked too');

-- ---------------------------------------------------------------- shares
select t.as('alex');
select t.changes(format($$insert into public.trip_spends (id, trip_id, added_by, paid_by, shared_by, shares, amount, currency, what, day) values (t.id('spend-house'), %L, t.id('alex'), t.id('alex'), array[t.id('alex'), t.id('jo')], array[1, 4], 5000, 'MXN', 'stay', current_date)$$, :'trip'), 1, 'Jo''s family of four counts for four');
select t.is(public.trip_plan(:'trip') -> 'shares' -> 0 -> 'shares', '[1, 4]'::jsonb, 'every phone gets the shares');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, shares, amount, currency, what, day) values (%L, t.id('alex'), t.id('alex'), array[t.id('alex'), t.id('jo')], array[1], 50, 'MXN', 'food', current_date)$$, :'trip'), 'one share for each person');
select t.refused(format($$insert into public.trip_spends (trip_id, added_by, paid_by, shared_by, shares, amount, currency, what, day) values (%L, t.id('alex'), t.id('alex'), array[t.id('jo')], array[0], 50, 'MXN', 'food', current_date)$$, :'trip'), 'a share is at least one');
select t.refused($$update public.trip_spends set shares = array[1, 1]$$, 'shares are never rewritten');

-- ---------------------------------------------------------------- your data, and leaving
select t.as('jo');
select t.is(jsonb_array_length(public.export_my_data() -> 'when_you_come_and_go'), 1, 'your data has your days');
delete from public.trip_travellers where trip_id = :'trip' and account_id = t.id('jo');
select t.as('alex');
select t.is(jsonb_array_length(public.trip_plan(:'trip') -> 'parties'), 0, 'leaving takes your days');
select t.finish();
rollback;
