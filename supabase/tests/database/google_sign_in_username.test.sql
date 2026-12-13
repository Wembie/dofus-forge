-- LOCAL Supabase only. Profiles for accounts that arrive without a username
-- (Sign in with Google) get a placeholder that never reveals the email.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'ab@test.invalid', '{"full_name":"Short Local","provider":"google"}'),
  ('a1b2c3d4-e5f6-4000-8000-0000000000d2', 'jane.doe@test.invalid', '{"provider":"google"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'chosen@test.invalid', '{"username":"chosen_name"}');

select is((select username from public.profiles where id = '00000000-0000-4000-8000-0000000000d1'), 'player_0000000000',
  'an account without a username gets a placeholder from its id, even with a short email');
select is((select username from public.profiles where id = 'a1b2c3d4-e5f6-4000-8000-0000000000d2'), 'player_a1b2c3d4e5',
  'the placeholder takes the first ten hex digits of the id');
select ok(not exists (select 1 from public.profiles where username like '%jane%' or username like 'ab%'),
  'no placeholder reveals part of the email');
select is((select username from public.profiles where id = '00000000-0000-4000-8000-0000000000d3'), 'chosen_name',
  'a username chosen at sign-up is kept');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d4', 'other@test.invalid', '{}');
select is((select username from public.profiles where id = '00000000-0000-4000-8000-0000000000d4'), 'player_00000000001',
  'a placeholder already taken gets a numeric suffix');

select ok((select proconfig @> array['search_path=public'] from pg_proc where oid = 'public.handle_new_user()'::regprocedure),
  'handle_new_user keeps its fixed search_path');

select * from finish();
rollback;
