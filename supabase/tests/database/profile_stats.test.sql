-- LOCAL Supabase only. Profile stats (0.4.66): what the public summary counts
-- and what only the owner's breakdown reveals.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000d0','ps-owner@test.invalid','{"username":"ps_owner"}'),
 ('00000000-0000-4000-8000-0000000000d1','ps-fan@test.invalid','{"username":"ps_fan"}');

insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000000e1','00000000-0000-4000-8000-0000000000d0','Public','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000e2','00000000-0000-4000-8000-0000000000d0','Public 2','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000e3','00000000-0000-4000-8000-0000000000d0','Unlisted','3.7.0.0','cra','unlisted','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000e4','00000000-0000-4000-8000-0000000000d0','Private','3.7.0.0','cra','private','{"v":1}');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,fork_of) values
 ('00000000-0000-4000-8000-0000000000e5','00000000-0000-4000-8000-0000000000d1','Remix','3.7.0.0','cra','private','{"v":1}','00000000-0000-4000-8000-0000000000e1'),
 ('00000000-0000-4000-8000-0000000000e6','00000000-0000-4000-8000-0000000000d1','Remix again','3.7.0.0','cra','public','{"v":1}','00000000-0000-4000-8000-0000000000e1'),
 ('00000000-0000-4000-8000-0000000000e7','00000000-0000-4000-8000-0000000000d1','Remix 2','3.7.0.0','cra','public','{"v":1}','00000000-0000-4000-8000-0000000000e2'),
 ('00000000-0000-4000-8000-0000000000e8','00000000-0000-4000-8000-0000000000d1','Remix unlisted','3.7.0.0','cra','public','{"v":1}','00000000-0000-4000-8000-0000000000e3'),
 ('00000000-0000-4000-8000-0000000000e9','00000000-0000-4000-8000-0000000000d0','Own remix','3.7.0.0','cra','private','{"v":1}','00000000-0000-4000-8000-0000000000e1');

update builds set view_count = case id
  when '00000000-0000-4000-8000-0000000000e1' then 10
  when '00000000-0000-4000-8000-0000000000e2' then 5
  else 100 end
 where user_id = '00000000-0000-4000-8000-0000000000d0';

create temporary table ps as select get_public_profile_summary('00000000-0000-4000-8000-0000000000d0') as s;
select is((select (s->>'build_count')::int from ps),2,'only public builds are counted');
select is((select (s->>'view_count')::int from ps),15,'views of public builds only');
select is((select (s->>'remix_count')::int from ps),2,
  'one remix per person and public build; own remixes and remixes of unlisted builds do not count');
select ok(not ((select s from ps) ?| array['unlisted','private','unlisted_count','private_count']),
  'the public summary never reveals unlisted or private counts');

set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select lives_ok($$select get_public_profile_summary('00000000-0000-4000-8000-0000000000d0')$$,
  'anyone can read a public summary');
select throws_ok($$select get_my_build_breakdown()$$,'42501',null,'anonymous visitors cannot call the owner breakdown');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d0","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d0',true);
create temporary table mine as select get_my_build_breakdown() as b;
reset role;
select is((select (b->>'public')::int from mine),2,'owner sees their public builds');
select is((select (b->>'unlisted')::int from mine),1,'owner sees their unlisted builds');
select is((select (b->>'private')::int from mine),2,'owner sees their private builds, remixes included');
select is((select (b->'quota'->>'used')::int from mine),5,'the breakdown carries the build quota');
select is((select (b->'quota'->>'limit')::int from mine),50,'the default build limit is 50');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d1',true);
select is((select (get_my_build_breakdown()->>'public')::int),3,'each account only sees its own breakdown');
select is((select (get_my_build_breakdown()->>'unlisted')::int),0,'another account''s unlisted builds stay hidden');
select set_config('request.jwt.claims','{"role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','',true);
select is(get_my_build_breakdown(),null,'no account, no breakdown');
reset role;

select * from finish();
rollback;
