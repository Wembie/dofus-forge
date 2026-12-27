-- LOCAL Supabase only. Only public builds earn points (0.4.67): private,
-- unlisted and moderation-hidden builds add nothing to the weekly creators
-- board, the players directory or the public profile numbers, activity from
-- before a build was published never counts, and every build still takes a
-- slot.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000f0','pb-owner@test.invalid','{"username":"pb_owner"}'),
 ('00000000-0000-4000-8000-0000000000f1','pb-fan@test.invalid','{"username":"pb_fan"}'),
 ('00000000-0000-4000-8000-0000000000f2','pb-late@test.invalid','{"username":"pb_late"}'),
 ('00000000-0000-4000-8000-0000000000f3','pb-quiet@test.invalid','{"username":"pb_quiet"}');

-- p1 public, p2 unlisted, p3 private, p4 unlisted now and published below,
-- p5 public but hidden by moderation. pb_quiet only has private and unlisted builds.
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000001a1','00000000-0000-4000-8000-0000000000f0','Public','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000001a2','00000000-0000-4000-8000-0000000000f0','Unlisted','3.7.0.0','cra','unlisted','{"v":1}'),
 ('00000000-0000-4000-8000-0000000001a3','00000000-0000-4000-8000-0000000000f0','Private','3.7.0.0','cra','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000001a4','00000000-0000-4000-8000-0000000000f0','Published later','3.7.0.0','cra','unlisted','{"v":1}'),
 ('00000000-0000-4000-8000-0000000001a5','00000000-0000-4000-8000-0000000000f0','Hidden','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000001b1','00000000-0000-4000-8000-0000000000f3','Quiet private','3.7.0.0','iop','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000001b2','00000000-0000-4000-8000-0000000000f3','Quiet unlisted','3.7.0.0','iop','unlisted','{"v":1}');
update builds set moderation_hidden = true where id = '00000000-0000-4000-8000-0000000001a5';

select ok((select public_since is not null from builds where id='00000000-0000-4000-8000-0000000001a1'),
  'a build created public starts counting at once');
select ok((select bool_and(public_since is null) from builds where id in
  ('00000000-0000-4000-8000-0000000001a2','00000000-0000-4000-8000-0000000001a3','00000000-0000-4000-8000-0000000001a5')),
  'unlisted, private and moderation-hidden builds have no public_since');

-- The same activity on every build of pb_owner and pb_quiet, all before p4 is published.
insert into build_likes(user_id,build_id)
  select '00000000-0000-4000-8000-0000000000f1', id from builds
   where user_id in ('00000000-0000-4000-8000-0000000000f0','00000000-0000-4000-8000-0000000000f3');
insert into build_ratings(user_id,build_id,rating)
  select '00000000-0000-4000-8000-0000000000f1', id, 5 from builds
   where user_id in ('00000000-0000-4000-8000-0000000000f0','00000000-0000-4000-8000-0000000000f3');
insert into build_comments(build_id,user_id,content)
  select id, '00000000-0000-4000-8000-0000000000f1', 'Nice' from builds
   where user_id in ('00000000-0000-4000-8000-0000000000f0','00000000-0000-4000-8000-0000000000f3');
insert into builds (user_id,name,game_version,class_slug,visibility,snapshot,fork_of)
  select '00000000-0000-4000-8000-0000000000f1', 'Remix', '3.7.0.0', 'cra', 'public', '{"v":1}', id from builds
   where user_id in ('00000000-0000-4000-8000-0000000000f0','00000000-0000-4000-8000-0000000000f3');
-- A private remix of a public build gives its author nothing.
insert into builds (user_id,name,game_version,class_slug,visibility,snapshot,fork_of) values
 ('00000000-0000-4000-8000-0000000000f3','Private remix','3.7.0.0','cra','private','{"v":1}','00000000-0000-4000-8000-0000000001a1');
insert into build_comments(build_id,user_id,content) values
 ('00000000-0000-4000-8000-0000000001a1','00000000-0000-4000-8000-0000000000f0','Own public comment'),
 ('00000000-0000-4000-8000-0000000001a5','00000000-0000-4000-8000-0000000000f0','Own comment on a hidden build');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000f1',true);
select public.record_view(b, null, null) from unnest(array[
  '00000000-0000-4000-8000-0000000001a1','00000000-0000-4000-8000-0000000001a2','00000000-0000-4000-8000-0000000001a3',
  '00000000-0000-4000-8000-0000000001a4','00000000-0000-4000-8000-0000000001a5','00000000-0000-4000-8000-0000000001b2']::uuid[]) b;
reset role;

select is((select views from build_view_weeks where build_id='00000000-0000-4000-8000-0000000001a2'),1,
  'a view of an unlisted build still counts as a view for the site');
select is((select public_views from build_view_weeks where build_id='00000000-0000-4000-8000-0000000001a2'),0,
  'but not as a public view');
select is((select public_views from build_view_weeks where build_id='00000000-0000-4000-8000-0000000001a1'),1,
  'a view of a public build is a public view');
select ok(not exists (select 1 from build_view_weeks where build_id='00000000-0000-4000-8000-0000000001a3'),
  'someone else cannot view a private build');

-- p4 goes public; one more like, rating and view arrive after that.
update builds set visibility = 'public' where id = '00000000-0000-4000-8000-0000000001a4';
select ok((select public_since > now() from builds where id='00000000-0000-4000-8000-0000000001a4'),
  'publishing stamps public_since after everything that happened before');
insert into build_likes(user_id,build_id,created_at) values
 ('00000000-0000-4000-8000-0000000000f2','00000000-0000-4000-8000-0000000001a4',clock_timestamp());
insert into build_ratings(user_id,build_id,rating,created_at,updated_at) values
 ('00000000-0000-4000-8000-0000000000f2','00000000-0000-4000-8000-0000000001a4',1,clock_timestamp(),clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000f2',true);
select public.record_view('00000000-0000-4000-8000-0000000001a4', null, null);
reset role;

create temporary table pb as select community_week_payload() as p;
create temporary table pb_entry as
  select e from pb, jsonb_array_elements(pb.p->'creators') e where e->>'username'='pb_owner';

-- p1: view 1 + like 3 + rating 1 + comment 2 + remix 5 = 12. p4 after
-- publishing: view 1 + like 3 + rating 1 = 5. Nothing from p2, p3, p5 or p4 before.
select is((select (e->>'score')::int from pb_entry),17,'only public builds, and only since they are public, earn points');
select is((select (e->>'views')::int from pb_entry),2,'views of unlisted, private, hidden or not yet published builds do not count');
select is((select (e->>'likes')::int from pb_entry),2,'likes on unlisted, private, hidden or not yet published builds do not count');
select is((select (e->>'ratings')::int from pb_entry),2,'ratings on unlisted, private, hidden or not yet published builds do not count');
select is((select (e->>'comments')::int from pb_entry),1,'comments on unlisted, private, hidden or not yet published builds do not count');
select is((select (e->>'remixes')::int from pb_entry),1,'only public remixes of builds that are public count');
select is((select (e->>'public_builds')::int from pb_entry),2,'the board shows public builds only');
select ok(not exists (select 1 from pb, jsonb_array_elements(pb.p->'creators') e where e->>'username'='pb_quiet'),
  'a player with only private and unlisted builds earns nothing, whatever happens on them');

create temporary table pb_dir as
  select x.e from generate_series(0, (select count(*) / 24 from profiles)::int) g,
       jsonb_array_elements(list_community_profiles('name', g)->'players') x(e)
   where x.e->>'username' like 'pb\_%';
select is((select (e->>'public_builds')::int from pb_dir where e->>'username'='pb_owner'),2,
  'the players directory counts public builds only');
select is((select (e->>'likes')::int from pb_dir where e->>'username'='pb_quiet'),0,
  'likes on private and unlisted builds do not sort the directory');
select is((select (e->>'public_builds')::int from pb_dir where e->>'username'='pb_quiet'),0,
  'private and unlisted builds never count as public builds');

create temporary table pb_sum as select get_public_profile_summary('00000000-0000-4000-8000-0000000000f0') as s;
select is((select (s->>'build_count')::int from pb_sum),2,'the profile counts public builds, not unlisted, private or hidden ones');
select is((select (s->>'like_count')::int from pb_sum),3,'the profile counts likes of public builds only');
select is((select (s->>'view_count')::int from pb_sum),3,'the profile counts views of public builds only');
select is((select (s->>'remix_count')::int from pb_sum),2,'the profile counts public remixes of public builds only');
select is((select (s->>'comment_count')::int from pb_sum),1,'comments left on hidden builds are not counted');
select is((select (get_public_profile_summary('00000000-0000-4000-8000-0000000000f3')->>'like_count')::int),0,
  'likes on private and unlisted builds never reach the profile');

select is((public.build_quota_for('00000000-0000-4000-8000-0000000000f0')->>'used')::int,5,
  'every build still takes a slot, private, unlisted and hidden ones included');
select is((public.build_quota_for('00000000-0000-4000-8000-0000000000f3')->>'used')::int,3,
  'private and unlisted builds (a private remix included) use slots even though they earn nothing');

update builds set public_since = '2000-01-01' where id = '00000000-0000-4000-8000-0000000001a1';
select ok((select public_since > '2000-01-01' from builds where id='00000000-0000-4000-8000-0000000001a1'),
  'public_since cannot be rewritten directly');
update builds set visibility = 'private' where id = '00000000-0000-4000-8000-0000000001a1';
select ok((select public_since is null from builds where id='00000000-0000-4000-8000-0000000001a1'),
  'making a build private clears public_since');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000f0","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000f0',true);
select throws_ok($$ update builds set public_since = '2000-01-01' where id = '00000000-0000-4000-8000-0000000001a4' $$,
  '42501',null,'owners cannot write public_since');
reset role;

select * from finish();
rollback;
