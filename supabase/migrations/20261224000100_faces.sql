-- Tandem Roads: the avatar a member makes for themselves.
--
-- A short code of numbers ('p.4.0.0.0.0.0.0.0.0'), drawn by the app (src/faces.js). It is not a
-- picture and holds nothing about anyone but the choices they made. Empty means the member keeps
-- the plain stone with their initial. It is read and changed under the rules profiles already
-- have (private.knows): people you know see it, only you change it. avatar_path stays unused.
-- Tests: supabase/tests/60_profiles_friends.sql.

alter table public.profiles
  add column face text check (face ~ '^[a-z]([.][0-9]{1,2}){1,12}$');

grant update (face) on public.profiles to authenticated;
