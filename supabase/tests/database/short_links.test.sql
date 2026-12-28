-- LOCAL Supabase only. Short build links (dofusforge.com/b/<code>): every
-- build gets a unique 8-character code from the server, clients can neither
-- choose nor change it, and resolving a code never reveals a private or
-- moderation-hidden build.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000005a0','sl-owner@test.invalid','{"username":"sl_owner"}'),
 ('00000000-0000-4000-8000-0000000005a1','sl-other@test.invalid','{"username":"sl_other"}');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', p::text, true);
$$;
create function pg_temp.code(p uuid) returns text language sql as $$
  select short_code from public.builds where id = p
$$;

select has_column('public', 'builds', 'short_code', 'builds has a short_code column');
select col_not_null('public', 'builds', 'short_code', 'every build has a short code');
select has_index('public', 'builds', 'idx_builds_short_code', 'short codes are indexed');
select is((select indisunique from pg_index where indexrelid = 'public.idx_builds_short_code'::regclass), true,
  'short codes are unique');
select is((select count(*)::int from public.builds where short_code is null), 0,
  'the backfill gave every existing build a code');

-- 1. Generated on insert, whatever the client sends.
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,short_code) values
 ('00000000-0000-4000-8000-0000000005b1','00000000-0000-4000-8000-0000000005a0','Public','3.7.0.0','cra','public','{"v":1}','AAAAAAAA'),
 ('00000000-0000-4000-8000-0000000005b2','00000000-0000-4000-8000-0000000005a0','Unlisted','3.7.0.0','cra','unlisted','{"v":1}',null),
 ('00000000-0000-4000-8000-0000000005b3','00000000-0000-4000-8000-0000000005a0','Private','3.7.0.0','cra','private','{"v":1}',null),
 ('00000000-0000-4000-8000-0000000005b4','00000000-0000-4000-8000-0000000005a0','Hidden','3.7.0.0','cra','public','{"v":1}',null);
update builds set visibility = 'private', moderation_hidden = true where id = '00000000-0000-4000-8000-0000000005b4';

select matches(pg_temp.code('00000000-0000-4000-8000-0000000005b2'), '^[0-9A-Za-z]{8}$', 'a new build gets an 8-character base62 code');
select isnt(pg_temp.code('00000000-0000-4000-8000-0000000005b1'), 'AAAAAAAA', 'a code sent on insert is replaced by the server');
select is((select count(distinct short_code)::int from builds where user_id = '00000000-0000-4000-8000-0000000005a0'), 4,
  'each build gets its own code');
select is((select count(*)::int from (select public.new_build_short_code() from generate_series(1, 500)) c(code) where code ~ '^[0-9A-Za-z]{8}$'), 500,
  'the generator always answers the code format');
select col_has_check('public', 'builds', 'short_code', 'the code format is also enforced by a check constraint');

create temporary table codes as select id, short_code from builds where user_id = '00000000-0000-4000-8000-0000000005a0';
grant all on table codes to anon, authenticated;

-- 2. Clients cannot change it, not even the owner.
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000005a0');
select throws_ok($$ update builds set short_code = 'BBBBBBBB' where id = '00000000-0000-4000-8000-0000000005b1' $$,
  '42501', null, 'the owner cannot rewrite the code');
update builds set name = 'Renamed', visibility = 'public' where id = '00000000-0000-4000-8000-0000000005b2';
select is(pg_temp.code('00000000-0000-4000-8000-0000000005b2'),
  (select short_code from codes where id = '00000000-0000-4000-8000-0000000005b2'),
  'renaming or publishing keeps the same code');
update builds set visibility = 'unlisted' where id = '00000000-0000-4000-8000-0000000005b2';
select throws_ok($$ select public.new_build_short_code() $$, '42501', null, 'clients cannot call the generator');

-- 3. Resolving: public and unlisted only, for anyone.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true); -- auth.uid() reads this first
select is(public.resolve_build_short_code((select short_code from codes where id = '00000000-0000-4000-8000-0000000005b1')),
  '00000000-0000-4000-8000-0000000005b1'::uuid, 'a public build resolves');
select is(public.resolve_build_short_code((select short_code from codes where id = '00000000-0000-4000-8000-0000000005b2')),
  '00000000-0000-4000-8000-0000000005b2'::uuid, 'an unlisted build resolves, like its own link');
select is(public.resolve_build_short_code((select short_code from codes where id = '00000000-0000-4000-8000-0000000005b3')),
  null, 'a private build resolves to nothing');
select is(public.resolve_build_short_code((select short_code from codes where id = '00000000-0000-4000-8000-0000000005b4')),
  null, 'a moderation-hidden build resolves to nothing');
select is(public.resolve_build_short_code('../../x'), null, 'a malformed code resolves to nothing');
select is((select count(*)::int from builds where visibility = 'unlisted' and short_code is not null), 0,
  'unlisted codes cannot be listed through the table');

reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000005a1');
set local role authenticated;
select is(public.resolve_build_short_code((select short_code from codes where id = '00000000-0000-4000-8000-0000000005b3')),
  null, 'another player cannot resolve a private build either');
reset role;

select * from finish();
rollback;
