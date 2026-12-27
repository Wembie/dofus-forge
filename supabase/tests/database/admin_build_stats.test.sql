-- LOCAL Supabase only. Builds analytics for admins: counts per visibility,
-- per class, per day and per creator, never what a private build is.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000b0','bs-admin@test.invalid','{"username":"bs_admin"}'),
 ('00000000-0000-4000-8000-0000000000b1','bs-alba@test.invalid','{"username":"bs_alba"}'),
 ('00000000-0000-4000-8000-0000000000b2','bs-bruno@test.invalid','{"username":"bs_bruno"}'),
 ('00000000-0000-4000-8000-0000000000b3','bs-carla@test.invalid','{"username":"bs_carla"}'),
 ('00000000-0000-4000-8000-0000000000b4','bs-member@test.invalid','{"username":"bs_member"}');
update profiles set role='admin' where id='00000000-0000-4000-8000-0000000000b0';

insert into builds(id,user_id,name,slug,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000b1','Alba public cra',null,'3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000c2','00000000-0000-4000-8000-0000000000b1','Zxq Unlisted Stash','zxq-unlisted-stash','3.7.0.0','iop','unlisted','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000c3','00000000-0000-4000-8000-0000000000b1','Zxq Secret Hoard','zxq-secret-hoard','3.7.0.0','cra','private','{"secret":"zxq-snapshot-marker"}'),
 ('00000000-0000-4000-8000-0000000000c4','00000000-0000-4000-8000-0000000000b2','Bruno old private',null,'3.7.0.0','sram','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000c5','00000000-0000-4000-8000-0000000000b2','Bruno older private',null,'3.7.0.0','sram','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000c6','00000000-0000-4000-8000-0000000000b3','Carla public',null,'3.7.0.0','cra','public','{"v":1}');
-- The insert trigger stamps created_at; backdate afterwards for the sorts and windows.
update builds set created_at = now() - interval '2 days' where user_id = '00000000-0000-4000-8000-0000000000b1';
update builds set created_at = now() - interval '20 days' where id = '00000000-0000-4000-8000-0000000000c4';
update builds set created_at = now() - interval '40 days' where id = '00000000-0000-4000-8000-0000000000c5';

set local role anon;
select throws_ok($$select admin_build_stats()$$,'42501',null,'anonymous visitors cannot read build analytics');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}',true);
select throws_ok($$select admin_build_stats()$$,'42501','ADMIN_REQUIRED','members cannot read build analytics');

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000b0","role":"authenticated"}',true);
create temporary table bs as select admin_build_stats() as r;
create temporary table bs_total as select admin_build_stats(0,'bs_','total') as r;
create temporary table bs_private as select admin_build_stats(0,'bs_','private') as r;
create temporary table bs_recent as select admin_build_stats(0,'bs_','recent') as r;
create temporary table bs_filter as select admin_build_stats(0,'BS_B',null) as r;
create temporary table bs_wild as select admin_build_stats(0,'_s_%','total') as r;
create temporary table bs_far as select admin_build_stats(1000,'bs_','total') as r;
reset role;

-- Expected figures come straight from the table, so rows from other seeds do not matter.
select is((select (r->'totals'->>'builds')::bigint from bs),(select count(*) from builds),'counts every build');
select is((select (r->'totals'->>'public')::bigint from bs),(select count(*) from builds where visibility='public'),'counts public builds');
select is((select (r->'totals'->>'unlisted')::bigint from bs),(select count(*) from builds where visibility='unlisted'),'counts unlisted builds');
select is((select (r->'totals'->>'private')::bigint from bs),(select count(*) from builds where visibility='private'),'counts private builds');
select is((select (r->'totals'->>'creators')::bigint from bs),(select count(distinct user_id) from builds),'counts accounts with at least one build');
select is((select (r->'totals'->'last_30'->>'total')::bigint from bs),(select count(*) from builds where created_at >= now() - interval '30 days'),
  'counts builds created in the last 30 days');
select is((select (r->'totals'->'last_7'->>'private')::bigint from bs),
  (select count(*) from builds where created_at >= now() - interval '7 days' and visibility='private'),'splits the last 7 days by visibility');
select is((select jsonb_array_length(r->'per_day') from bs),30,'per_day always has the last 30 UTC days');
select is((select sum((x->>'count')::int)::bigint from bs, jsonb_array_elements(r->'per_day') x),
  (select count(*) from builds where created_at >= ((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc'),
  'per_day adds up to the builds of those days');
select is((select (x->>'private')::bigint from bs, jsonb_array_elements(r->'by_class') x where x->>'class_slug'='cra'),
  (select count(*) from builds where class_slug='cra' and visibility='private'),'by_class splits each class by visibility');

select is((select (r->>'row_total')::int from bs_total),3,'the username filter counts only matching creators');
select is((select array_agg(x->>'username' order by o) from bs_total, jsonb_array_elements(r->'creators') with ordinality e(x,o)),
  array['bs_alba','bs_bruno','bs_carla'],'sorts by total builds');
select is((select ((r->'creators'->0) - 'last_created_at') - 'display_name' from bs_total),
  '{"username":"bs_alba","total":3,"public":1,"unlisted":1,"private":1,"quota_limit":50,"quota_unlimited":false}'::jsonb,
  'a creator row counts each visibility and carries the build quota');
select is((select r->'creators'->0->>'username' from bs_private),'bs_bruno','sorts by private builds');
select is((select array_agg(x->>'username' order by o) from bs_recent, jsonb_array_elements(r->'creators') with ordinality e(x,o)),
  array['bs_carla','bs_alba','bs_bruno'],'sorts by latest build');
select is((select r->>'sort' from bs_recent),'recent','the answer says which sort it used');
select is((select (r->>'row_total')::int || ':' || (r->'creators'->0->>'username') from bs_filter),'1:bs_bruno','the prefix filter is case-insensitive');
select is((select (r->>'row_total')::int from bs_wild),0,'underscores and percent signs are never wildcards');
select is((select jsonb_array_length(r->'creators') from bs_far),0,'pages past the end are empty');

-- The privacy boundary: nothing that identifies a build is in any answer.
select ok(not exists (select 1 from (select r from bs union all select r from bs_total union all select r from bs_private
                                     union all select r from bs_recent union all select r from bs_filter) a
                       where r::text ilike '%zxq%'),
  'no build name, slug or snapshot of a private or unlisted build appears');
select ok(not exists (select 1 from (select r from bs union all select r from bs_total union all select r from bs_recent) a
                       where r::text like '%00000000-0000-4000-8000-0000000000c%'),
  'no build id appears');
select ok(not exists (select 1 from bs_total, jsonb_array_elements(r->'creators') x
                       where x ?| array['id','user_id','email','role','name','slug','snapshot','builds']),
  'a creator row exposes no account or build field beyond counts');

select is(has_function_privilege('anon','public.admin_build_stats(int, text, text)','execute'),false,'anon cannot execute it');
select is(has_function_privilege('authenticated','public.admin_build_stats(int, text, text)','execute'),true,'signed-in users may call it and are checked inside');

select * from finish();
rollback;
