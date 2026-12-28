-- LOCAL Supabase only. "People I follow" in Explore (following_builds): only
-- the public, not moderation-hidden builds of the creators the caller
-- follows; anonymous callers get nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000002f0','ff-reader@test.invalid','{"username":"ff_reader"}'),
 ('00000000-0000-4000-8000-0000000002f1','ff-followed@test.invalid','{"username":"ff_followed"}'),
 ('00000000-0000-4000-8000-0000000002f2','ff-stranger@test.invalid','{"username":"ff_stranger"}'),
 ('00000000-0000-4000-8000-0000000002f3','ff-quiet@test.invalid','{"username":"ff_quiet"}');

insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,created_at) values
 ('00000000-0000-4000-8000-0000000002a1','00000000-0000-4000-8000-0000000002f1','Old public','3.7.0.0','cra','public','{"v":1}',now() - interval '2 days'),
 ('00000000-0000-4000-8000-0000000002a2','00000000-0000-4000-8000-0000000002f1','New public','3.7.0.0','iop','public','{"v":1}',now() - interval '1 day'),
 ('00000000-0000-4000-8000-0000000002a3','00000000-0000-4000-8000-0000000002f1','Unlisted','3.7.0.0','cra','unlisted','{"v":1}',now()),
 ('00000000-0000-4000-8000-0000000002a4','00000000-0000-4000-8000-0000000002f1','Private','3.7.0.0','cra','private','{"v":1}',now()),
 ('00000000-0000-4000-8000-0000000002a5','00000000-0000-4000-8000-0000000002f1','Hidden','3.7.0.0','cra','public','{"v":1}',now()),
 ('00000000-0000-4000-8000-0000000002b1','00000000-0000-4000-8000-0000000002f2','Stranger public','3.7.0.0','cra','public','{"v":1}',now()),
 ('00000000-0000-4000-8000-0000000002c1','00000000-0000-4000-8000-0000000002f3','Quiet private','3.7.0.0','cra','private','{"v":1}',now()),
 ('00000000-0000-4000-8000-0000000002d1','00000000-0000-4000-8000-0000000002f0','My own public','3.7.0.0','cra','public','{"v":1}',now());
-- reset_build_counters() stamps created_at with now() on insert: date them after.
update builds set created_at = now() - interval '2 days' where id = '00000000-0000-4000-8000-0000000002a1';
update builds set created_at = now() - interval '1 day' where id = '00000000-0000-4000-8000-0000000002a2';
update builds set moderation_hidden = true where id = '00000000-0000-4000-8000-0000000002a5';

-- ff_reader follows ff_followed and ff_quiet (no public builds); ff_stranger follows ff_reader.
insert into follows (follower_id,following_id) values
 ('00000000-0000-4000-8000-0000000002f0','00000000-0000-4000-8000-0000000002f1'),
 ('00000000-0000-4000-8000-0000000002f0','00000000-0000-4000-8000-0000000002f3'),
 ('00000000-0000-4000-8000-0000000002f2','00000000-0000-4000-8000-0000000002f0');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000002f0","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000002f0',true);

select set_eq($$ select id from public.following_builds() $$,
  $$ values ('00000000-0000-4000-8000-0000000002a1'::uuid), ('00000000-0000-4000-8000-0000000002a2'::uuid) $$,
  'the feed lists only the public builds of the creators I follow');
select ok(not exists (select 1 from public.following_builds() where visibility <> 'public'),
  'no unlisted or private build is listed');
select ok(not exists (select 1 from public.following_builds() where id = '00000000-0000-4000-8000-0000000002a5'),
  'a build hidden by moderation is not listed');
select ok(not exists (select 1 from public.following_builds() where user_id = '00000000-0000-4000-8000-0000000002f2'),
  'a creator I do not follow is not listed');
select ok(not exists (select 1 from public.following_builds() where user_id = '00000000-0000-4000-8000-0000000002f0'),
  'my own builds are not listed');
select is((select id from public.following_builds() order by created_at desc limit 1),
  '00000000-0000-4000-8000-0000000002a2'::uuid, 'newest first is a plain order on the result');

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000002f3","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000002f3',true);
select is((select count(*)::int from public.following_builds()), 0, 'following nobody lists nothing');

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000002f2","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000002f2',true);
select set_eq($$ select id from public.following_builds() $$,
  $$ values ('00000000-0000-4000-8000-0000000002d1'::uuid) $$,
  'another follower sees the builds of the creator they follow');
reset role;

set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.sub','',true);
select throws_ok($$ select * from public.following_builds() $$, '42501',
  null, 'anonymous visitors cannot read the feed');
reset role;

select * from finish();
rollback;
