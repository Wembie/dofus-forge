-- LOCAL Supabase only. Visibility transitions (0.4.67): a build can switch
-- between private, unlisted and public in any direction, any number of
-- times. public_since follows the public state, the creators board and the
-- profile follow the current state, a new public period only counts what
-- happens from its start, edits never move anything, and slots never change.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003a0','tr-owner@test.invalid','{"username":"tr_owner"}'),
 ('00000000-0000-4000-8000-0000000003a1','tr-fan@test.invalid','{"username":"tr_fan"}'),
 ('00000000-0000-4000-8000-0000000003a2','tr-late@test.invalid','{"username":"tr_late"}'),
 ('00000000-0000-4000-8000-0000000003a3','tr-mod@test.invalid','{"username":"tr_mod"}');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', p::text, true);
$$;
create function pg_temp.since(p uuid) returns timestamptz language sql as $$
  select public_since from public.builds where id = p
$$;
create function pg_temp.board(p_username text) returns jsonb language sql as $$
  select e from jsonb_array_elements(public.community_week_payload()->'creators') e where e->>'username' = p_username
$$;
create temporary table stamps (k text primary key, at timestamptz);
grant all on table stamps to authenticated;

-- 1. Insert with each visibility.
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000003b1','00000000-0000-4000-8000-0000000003a0','Private','3.7.0.0','cra','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000003b2','00000000-0000-4000-8000-0000000003a0','Unlisted','3.7.0.0','cra','unlisted','{"v":1}'),
 ('00000000-0000-4000-8000-0000000003b3','00000000-0000-4000-8000-0000000003a0','Public','3.7.0.0','cra','public','{"v":1}');
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b1'),null,'a build created private has no public_since');
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b2'),null,'a build created unlisted has no public_since');
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b3'),now(),'a build created public counts from its creation');
select is((select builds_count from profiles where id='00000000-0000-4000-8000-0000000003a0'),3,'three builds use three slots');

-- 2. Every pair of transitions, made by the owner through the API.
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a0');
update builds set visibility = 'unlisted' where id = '00000000-0000-4000-8000-0000000003b1';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b1'),null,'private to unlisted: still not public');
update builds set visibility = 'private' where id = '00000000-0000-4000-8000-0000000003b1';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b1'),null,'unlisted to private: still not public');
update builds set name = 'Private renamed', snapshot = '{"v":2}' where id = '00000000-0000-4000-8000-0000000003b1';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b1'),null,'editing a private build leaves it without public_since');
update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003b1';
select ok(pg_temp.since('00000000-0000-4000-8000-0000000003b1') > now(),'private to public: counts from the switch');
insert into stamps values ('b1_first', pg_temp.since('00000000-0000-4000-8000-0000000003b1'));
update builds set name = 'Public renamed', snapshot = '{"v":3}', level = 199 where id = '00000000-0000-4000-8000-0000000003b1';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b1'),(select at from stamps where k='b1_first'),
  'editing a public build (name, snapshot, level) keeps public_since');
update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003b1';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b1'),(select at from stamps where k='b1_first'),
  'saving the same visibility again keeps public_since');
update builds set visibility = 'private' where id = '00000000-0000-4000-8000-0000000003b1';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b1'),null,'public to private: stops counting');
update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003b1';
select ok(pg_temp.since('00000000-0000-4000-8000-0000000003b1') > (select at from stamps where k='b1_first'),
  'private to public again: a new public period starts');

update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003b2';
select ok(pg_temp.since('00000000-0000-4000-8000-0000000003b2') > now(),'unlisted to public: counts from the switch');
insert into stamps values ('b2_first', pg_temp.since('00000000-0000-4000-8000-0000000003b2'));
update builds set visibility = 'unlisted' where id = '00000000-0000-4000-8000-0000000003b2';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b2'),null,'public to unlisted: stops counting');
update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003b2';
select ok(pg_temp.since('00000000-0000-4000-8000-0000000003b2') > (select at from stamps where k='b2_first'),
  'unlisted to public again: a new public period starts');

select throws_ok($$ update builds set public_since = '2000-01-01' where id = '00000000-0000-4000-8000-0000000003b3' $$,
  '42501',null,'owners cannot write public_since');
reset role;

update builds set visibility = 'unlisted' where id = '00000000-0000-4000-8000-0000000003b2';
update builds set public_since = now() where id = '00000000-0000-4000-8000-0000000003b2';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b2'),null,'even a direct write cannot stamp a build that is not public');
update builds set public_since = '2000-01-01' where id = '00000000-0000-4000-8000-0000000003b3';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003b3'),now(),'nor move the stamp of a public build');

select is((select builds_count from profiles where id='00000000-0000-4000-8000-0000000003a0'),3,
  'switching visibility many times never changes the slots used');
insert into builds (user_id,name,game_version,class_slug,visibility,snapshot)
  select '00000000-0000-4000-8000-0000000003a0','Filler '||g,'3.7.0.0','cra','private','{"v":1}'
  from generate_series(1,47) g;
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a0');
select lives_ok($$ update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003b2' $$,
  'a full account can still switch visibility: the slot check only runs on new builds');
select throws_ok($$ insert into builds (user_id,name,game_version,class_slug,visibility,snapshot)
                    values ('00000000-0000-4000-8000-0000000003a0','One more','3.7.0.0','cra','private','{"v":1}') $$,
  'P0001','BUILD_LIMIT_REACHED','a full account cannot create a private build either');
reset role;
update profiles set builds_count = 3 where id = '00000000-0000-4000-8000-0000000003a0';

-- 3. The creators board across public -> private -> public on one build,
-- owned by a player with no other builds.
insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003a4','tr-score@test.invalid','{"username":"tr_score"}');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000003c1','00000000-0000-4000-8000-0000000003a4','Switcher','3.7.0.0','cra','public','{"v":1}');
insert into build_likes(user_id,build_id) values ('00000000-0000-4000-8000-0000000003a1','00000000-0000-4000-8000-0000000003c1');
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a1');
select public.record_view('00000000-0000-4000-8000-0000000003c1', null, null);
reset role;
select is((pg_temp.board('tr_score')->>'score')::int,4,'while public: a like 3 + a view 1');

set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a4');
update builds set visibility = 'private' where id = '00000000-0000-4000-8000-0000000003c1';
reset role;
select is(pg_temp.board('tr_score'),null,'public to private: everything it collected stops counting');
select is((get_public_profile_summary('00000000-0000-4000-8000-0000000003a4')->>'like_count')::int,0,
  'and the profile stops showing its likes');
select is((get_public_profile_summary('00000000-0000-4000-8000-0000000003a4')->>'build_count')::int,0,
  'and its build');

insert into build_ratings(user_id,build_id,rating,created_at,updated_at) values
 ('00000000-0000-4000-8000-0000000003a2','00000000-0000-4000-8000-0000000003c1',5,clock_timestamp(),clock_timestamp());
insert into build_comments(build_id,user_id,content) values
 ('00000000-0000-4000-8000-0000000003c1','00000000-0000-4000-8000-0000000003a2','Seen while private');

set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a4');
update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003c1';
reset role;
select is(pg_temp.board('tr_score'),null,
  'public again: neither the earlier public period nor the private one counts, so nothing is counted twice');
select is((select public_views from build_view_weeks where build_id='00000000-0000-4000-8000-0000000003c1'),0,
  'a new public period starts its public views from zero');
select is((select views from build_view_weeks where build_id='00000000-0000-4000-8000-0000000003c1'),1,
  'the site keeps every view for its analytics');
select is((get_public_profile_summary('00000000-0000-4000-8000-0000000003a4')->>'like_count')::int,1,
  'the profile follows the current state and shows the build''s likes again');

insert into build_likes(user_id,build_id,created_at) values
 ('00000000-0000-4000-8000-0000000003a2','00000000-0000-4000-8000-0000000003c1',clock_timestamp());
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a2');
select public.record_view('00000000-0000-4000-8000-0000000003c1', null, null);
reset role;
select is((pg_temp.board('tr_score')->>'score')::int,4,'what happens after publishing again counts: a like 3 + a view 1');
select is((pg_temp.board('tr_score')->>'likes')::int,1,'the like from the first public period is not counted again');

set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a4');
update builds set name = 'Switcher v2', snapshot = '{"v":2}' where id = '00000000-0000-4000-8000-0000000003c1';
reset role;
select is((pg_temp.board('tr_score')->>'score')::int,4,'editing the public build keeps its points');

set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000003a4');
update builds set visibility = 'unlisted' where id = '00000000-0000-4000-8000-0000000003c1';
update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000003c1';
reset role;
select is(pg_temp.board('tr_score'),null,'public to unlisted and back also starts a new public period');

-- 4. Moderation hiding behaves like leaving and entering the public state.
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000003d1','00000000-0000-4000-8000-0000000003a3','Moderated','3.7.0.0','cra','public','{"v":1}');
insert into build_likes(user_id,build_id) values ('00000000-0000-4000-8000-0000000003a1','00000000-0000-4000-8000-0000000003d1');
select is((pg_temp.board('tr_mod')->>'likes')::int,1,'a public build counts before moderation');
update builds set moderation_hidden = true where id = '00000000-0000-4000-8000-0000000003d1';
select is(pg_temp.since('00000000-0000-4000-8000-0000000003d1'),null,'hiding it clears public_since');
select is(pg_temp.board('tr_mod'),null,'a hidden build earns nothing');
update builds set moderation_hidden = false where id = '00000000-0000-4000-8000-0000000003d1';
select ok(pg_temp.since('00000000-0000-4000-8000-0000000003d1') > now(),'restoring it starts a new public period');
select is(pg_temp.board('tr_mod'),null,'likes from before the hide do not come back');
insert into build_likes(user_id,build_id,created_at) values
 ('00000000-0000-4000-8000-0000000003a2','00000000-0000-4000-8000-0000000003d1',clock_timestamp());
select is((pg_temp.board('tr_mod')->>'likes')::int,1,'new likes after the restore count');

select * from finish();
rollback;
