-- LOCAL Supabase only. "Days active this week" on the community board counts
-- the days the player signed in, not the current streak, and a player cannot
-- write that count.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003e0','wd-author@test.invalid','{"username":"wd_author"}'),
 ('00000000-0000-4000-8000-0000000003e1','wd-fan@test.invalid','{"username":"wd_fan"}');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000003f0','00000000-0000-4000-8000-0000000003e0','Public','3.8.0.0','cra','public','{"v":1}');
insert into build_likes (user_id,build_id) values ('00000000-0000-4000-8000-0000000003e1','00000000-0000-4000-8000-0000000003f0');

create function pg_temp.board_days() returns int language sql as $$
  select (e->>'active_days')::int from jsonb_array_elements(public.community_week_payload()->'creators') e where e->>'username' = 'wd_author' $$;
create function pg_temp.board_score() returns int language sql as $$
  select (e->>'score')::int from jsonb_array_elements(public.community_week_payload()->'creators') e where e->>'username' = 'wd_author' $$;
create function pg_temp.this_week() returns date language sql as $$ select (date_trunc('week', now() at time zone 'utc'))::date $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'utc')::date $$;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000003e0","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000003e0',true);

select is(pg_temp.board_days(), 0, 'no visit this week, no active days');
set local role authenticated;
select lives_ok($$ select public.bump_login_streak() $$, 'the first visit is counted');
select lives_ok($$ select public.bump_login_streak() $$, 'opening the site again the same day is fine');
reset role;
select is(pg_temp.board_days(), 1, 'the same day counts once');
select is(pg_temp.board_score(), 4, 'like 3 + 1 active day');

-- Five days in a row, one missed day, then back today.
update profiles set last_active_date = pg_temp.today() - 2, login_streak_current = 5, login_streak_best = 5,
  active_week = pg_temp.this_week(), active_week_days = 5 where id = '00000000-0000-4000-8000-0000000003e0';
set local role authenticated;
select is(public.bump_login_streak(), '{"current":1,"best":5}'::jsonb, 'a missed day restarts the streak');
reset role;
select is(pg_temp.board_days(), 6, 'but the earlier days of the week still count');
select is(pg_temp.board_score(), 9, 'and still score');

set local role authenticated;
update public.profiles set active_week = pg_temp.this_week() - 7, active_week_days = 7, bio = 'edited' where id = '00000000-0000-4000-8000-0000000003e0';
reset role;
select is((select active_week_days::int from profiles where id = '00000000-0000-4000-8000-0000000003e0'), 6, 'a player cannot write their active days');
select is((select active_week from profiles where id = '00000000-0000-4000-8000-0000000003e0'), pg_temp.this_week(), 'nor their week');
select is((select bio from profiles where id = '00000000-0000-4000-8000-0000000003e0'), 'edited', 'the rest of that edit is saved');

update profiles set last_active_date = pg_temp.today() - 1, login_streak_current = 12, active_week = pg_temp.this_week() - 7, active_week_days = 7
 where id = '00000000-0000-4000-8000-0000000003e0';
select is(pg_temp.board_days(), 0, 'last week''s days are not this week''s');
set local role authenticated;
select is((public.bump_login_streak()->>'current')::int, 13, 'the streak crosses weeks');
reset role;
select is(pg_temp.board_days(), 1, 'the active days start again');

update profiles set last_active_date = pg_temp.today() - 1, active_week_days = 7 where id = '00000000-0000-4000-8000-0000000003e0';
set local role authenticated;
select public.bump_login_streak();
reset role;
select is(pg_temp.board_days(), 7, 'never more than 7');

select * from finish();
rollback;
