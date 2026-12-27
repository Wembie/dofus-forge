-- LOCAL Supabase only. Build language (0.4.67): a build stores the language
-- it was written in (es, en, fr, pt or null for unknown), its owner sets it
-- when publishing and can change it later, nobody else can, and it never
-- moves slots, public_since or points.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000004a0','bl-owner@test.invalid','{"username":"bl_owner"}'),
 ('00000000-0000-4000-8000-0000000004a1','bl-other@test.invalid','{"username":"bl_other"}');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', p::text, true);
$$;
create function pg_temp.lang(p uuid) returns text language sql as $$
  select language from public.builds where id = p
$$;
create function pg_temp.score() returns int language sql as $$
  select (e->>'score')::int from jsonb_array_elements(public.community_week_payload()->'creators') e
   where e->>'username' = 'bl_owner'
$$;

select has_column('public', 'builds', 'language', 'builds has a language column');
select col_is_null('public', 'builds', 'language', 'the language is optional (unknown for older builds)');
select has_index('public', 'builds', 'idx_builds_public_language_recent', 'public builds can be filtered by language');

-- 1. Accepted values: the four site languages and null.
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,language) values
 ('00000000-0000-4000-8000-0000000004b1','00000000-0000-4000-8000-0000000004a0','Es','3.7.0.0','cra','public','{"v":1}','es'),
 ('00000000-0000-4000-8000-0000000004b2','00000000-0000-4000-8000-0000000004a0','En','3.7.0.0','cra','private','{"v":1}','en'),
 ('00000000-0000-4000-8000-0000000004b3','00000000-0000-4000-8000-0000000004a0','Fr','3.7.0.0','cra','unlisted','{"v":1}','fr'),
 ('00000000-0000-4000-8000-0000000004b4','00000000-0000-4000-8000-0000000004a0','Pt','3.7.0.0','cra','public','{"v":1}','pt'),
 ('00000000-0000-4000-8000-0000000004b5','00000000-0000-4000-8000-0000000004a0','Unknown','3.7.0.0','cra','public','{"v":1}',null);
select is((select count(*)::int from builds where user_id='00000000-0000-4000-8000-0000000004a0' and language in ('es','en','fr','pt')),4,
  'es, en, fr and pt are accepted');
select is(pg_temp.lang('00000000-0000-4000-8000-0000000004b5'),null,'a build without a language stays unknown');
select throws_ok($$ insert into builds (user_id,name,game_version,class_slug,snapshot,language)
  values ('00000000-0000-4000-8000-0000000004a0','De','3.7.0.0','cra','{"v":1}','de') $$,
  '23514',null,'any other language is rejected');
select throws_ok($$ update builds set language = 'ES' where id = '00000000-0000-4000-8000-0000000004b1' $$,
  '23514',null,'codes are lowercase only');

-- A like from someone else, so the owner is on this week's creators board.
insert into build_likes (user_id, build_id) values ('00000000-0000-4000-8000-0000000004a1','00000000-0000-4000-8000-0000000004b1');
create temporary table before_change as
  select pg_temp.score() as score,
         (public.build_quota_for('00000000-0000-4000-8000-0000000004a0')->>'used')::int as used,
         (select public_since from builds where id='00000000-0000-4000-8000-0000000004b1') as since;
grant all on table before_change to authenticated;
select ok((select score from before_change) > 0,'the owner earns points from a public build');

-- 2. The owner publishes and edits through the API.
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000004a0');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,language) values
 ('00000000-0000-4000-8000-0000000004b6','00000000-0000-4000-8000-0000000004a0','Api','3.7.0.0','cra','public','{"v":1}','fr');
select is(pg_temp.lang('00000000-0000-4000-8000-0000000004b6'),'fr','the owner sets the language when publishing');
update builds set language = 'pt' where id = '00000000-0000-4000-8000-0000000004b1';
select is(pg_temp.lang('00000000-0000-4000-8000-0000000004b1'),'pt','the owner can change the language');
update builds set language = 'en' where id = '00000000-0000-4000-8000-0000000004b5';
select is(pg_temp.lang('00000000-0000-4000-8000-0000000004b5'),'en','the owner can give an older build its language');
update builds set language = null where id = '00000000-0000-4000-8000-0000000004b2';
select is(pg_temp.lang('00000000-0000-4000-8000-0000000004b2'),null,'the owner can clear it back to unknown');
delete from builds where id = '00000000-0000-4000-8000-0000000004b6';

-- 3. Nobody else can.
select pg_temp.as_user('00000000-0000-4000-8000-0000000004a1');
update builds set language = 'es' where id = '00000000-0000-4000-8000-0000000004b1';
update builds set language = 'es' where id = '00000000-0000-4000-8000-0000000004b4';
reset role;
select is(pg_temp.lang('00000000-0000-4000-8000-0000000004b1'),'pt','another player cannot change the language of a build');
select is(pg_temp.lang('00000000-0000-4000-8000-0000000004b4'),'pt','not even of a public build they can read');

-- 4. Slots, public_since and points do not move.
select is((public.build_quota_for('00000000-0000-4000-8000-0000000004a0')->>'used')::int,(select used from before_change),
  'changing the language does not use or free a slot');
select is((select public_since from builds where id='00000000-0000-4000-8000-0000000004b1'),(select since from before_change),
  'changing the language of a public build keeps public_since');
select is(pg_temp.score(),(select score from before_change),'changing the language does not change the points');

select * from finish();
rollback;
