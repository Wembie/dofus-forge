-- LOCAL Supabase only. Pinned build: a player pins one of their own public
-- or unlisted builds to their profile; nobody can pin someone else's build,
-- a private or moderation-hidden build, or change another player's pin. The
-- pin clears when the build is deleted, turns private or is hidden.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000006a0','pb-owner@test.invalid','{"username":"pb_owner"}'),
 ('00000000-0000-4000-8000-0000000006a1','pb-other@test.invalid','{"username":"pb_other"}');

insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000006b1','00000000-0000-4000-8000-0000000006a0','Public','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000006b2','00000000-0000-4000-8000-0000000006a0','Unlisted','3.7.0.0','cra','unlisted','{"v":1}'),
 ('00000000-0000-4000-8000-0000000006b3','00000000-0000-4000-8000-0000000006a0','Private','3.7.0.0','cra','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000006b4','00000000-0000-4000-8000-0000000006a1','Theirs','3.7.0.0','iop','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000006b5','00000000-0000-4000-8000-0000000006a0','To delete','3.7.0.0','cra','public','{"v":1}');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', p::text, true);
$$;
create function pg_temp.pin(p uuid) returns uuid language sql as $$
  select pinned_build_id from public.profiles where id = p
$$;

select has_trigger('public', 'profiles', 'before_profile_pinned_build', 'pins are checked on write');
select has_trigger('public', 'builds', 'after_build_unpinnable', 'a build that can no longer be pinned clears its pin');

-- 1. The owner pins their own public or unlisted build.
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000006a0');
select lives_ok($$ update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b1' where id = '00000000-0000-4000-8000-0000000006a0' $$,
  'the owner can pin their own public build');
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a0'),'00000000-0000-4000-8000-0000000006b1'::uuid,'the pin is saved');
select lives_ok($$ update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b2' where id = '00000000-0000-4000-8000-0000000006a0' $$,
  'the owner can pin their own unlisted build');

-- 2. Not someone else's build, not a private one.
select throws_ok($$ update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b4' where id = '00000000-0000-4000-8000-0000000006a0' $$,
  '23514','PINNED_BUILD_NOT_ALLOWED','nobody can pin another player''s build');
select throws_ok($$ update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b3' where id = '00000000-0000-4000-8000-0000000006a0' $$,
  '23514','PINNED_BUILD_NOT_ALLOWED','a private build cannot be pinned');
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a0'),'00000000-0000-4000-8000-0000000006b2'::uuid,'a refused pin keeps the previous one');

-- Other profile edits still work while a build is pinned.
select lives_ok($$ update profiles set bio = 'Cra main' where id = '00000000-0000-4000-8000-0000000006a0' $$,
  'editing the bio does not re-check the pin');

-- 3. Another player cannot set or clear your pin.
select pg_temp.as_user('00000000-0000-4000-8000-0000000006a1');
update profiles set pinned_build_id = null where id = '00000000-0000-4000-8000-0000000006a0';
update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b4' where id = '00000000-0000-4000-8000-0000000006a0';
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a0'),'00000000-0000-4000-8000-0000000006b2'::uuid,'another player cannot change your pin');

-- 4. Turning the build private clears the pin.
select pg_temp.as_user('00000000-0000-4000-8000-0000000006a0');
update builds set visibility = 'private' where id = '00000000-0000-4000-8000-0000000006b2';
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a0'),null,'making the pinned build private unpins it');

-- 5. Deleting the build clears the pin.
update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b5' where id = '00000000-0000-4000-8000-0000000006a0';
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a0'),'00000000-0000-4000-8000-0000000006b5'::uuid,'pinned again');
delete from builds where id = '00000000-0000-4000-8000-0000000006b5';
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a0'),null,'deleting the pinned build unpins it');

-- 6. A moderator hiding the build clears the pin (moderation runs outside the owner's rights).
update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b1' where id = '00000000-0000-4000-8000-0000000006a0';
reset role;
update builds set moderation_hidden = true, visibility = 'private' where id = '00000000-0000-4000-8000-0000000006b1';
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a0'),null,'hiding the pinned build unpins it');
select throws_ok($$ update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b1' where id = '00000000-0000-4000-8000-0000000006a0' $$,
  '23514','PINNED_BUILD_NOT_ALLOWED','a hidden build cannot be pinned');

-- 7. Unpinning is always allowed.
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000006a1');
update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000006b4' where id = '00000000-0000-4000-8000-0000000006a1';
update profiles set pinned_build_id = null where id = '00000000-0000-4000-8000-0000000006a1';
reset role;
select is(pg_temp.pin('00000000-0000-4000-8000-0000000006a1'),null,'the owner can unpin');

select * from finish();
rollback;
