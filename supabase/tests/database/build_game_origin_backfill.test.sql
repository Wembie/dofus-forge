begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(12);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000f7','baseline-owner@test.invalid','{"username":"baseline_owner"}');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000000f4','00000000-0000-4000-8000-0000000000f7','Legacy baseline','3.6.0.0','iop','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000f5','00000000-0000-4000-8000-0000000000f7','Known origin','3.7.0.0','iop','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000f6','00000000-0000-4000-8000-0000000000f7','Empty origin','3.6.0.0','iop','public','{"v":1}');
alter table builds disable trigger protect_build_game_origin;
update builds set created_game_version = null where id='00000000-0000-4000-8000-0000000000f4';
update builds set created_game_version = '' where id='00000000-0000-4000-8000-0000000000f6';
alter table builds enable trigger protect_build_game_origin;
create temporary table baseline_before as
 select to_jsonb(b) - 'created_game_version' as value from builds b where id='00000000-0000-4000-8000-0000000000f4';

\ir ../fixtures/build_game_origin_backfill.inc

select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f4'),'3.7.12.12','private legacy builds receive the current rollout baseline');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f6'),'3.7.12.12','empty public origins receive the baseline too');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f5'),'3.7.0.0','already recorded origins are preserved');
select is((select count(*) from builds where nullif(btrim(created_game_version),'') is null),0::bigint,'no existing build is left without an origin');
select is((select to_jsonb(b) - 'created_game_version' from builds b where id='00000000-0000-4000-8000-0000000000f4'),(select value from baseline_before),'baseline assignment preserves dates, last save, equipment, visibility and counters');
select is((select count(*) from build_snapshots where build_id='00000000-0000-4000-8000-0000000000f4'),0::bigint,'baseline assignment does not create fake history');
select ok(not has_column_privilege('authenticated','public.builds','created_game_version','UPDATE'),'the backfill does not grant clients origin writes');
select is((select tgenabled::text from pg_trigger where tgrelid='public.builds'::regclass and tgname='protect_build_game_origin'),'O','origin protection is enabled after backfill');
create temporary table baseline_after as select jsonb_agg(to_jsonb(b) order by id) as value from builds b;

\ir ../fixtures/build_game_origin_backfill.inc

select is((select jsonb_agg(to_jsonb(b) order by id) from builds b),(select value from baseline_after),'reapplying the migration leaves every row unchanged');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000f7","role":"authenticated"}',true);
select lives_ok($$update builds set game_version='3.8.0.0',snapshot='{"v":1,"l":190}' where id='00000000-0000-4000-8000-0000000000f4'$$,'a backfilled build remains editable');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f4'),'3.7.12.12','subsequent saves preserve the assigned baseline');
select is((select game_version from builds where id='00000000-0000-4000-8000-0000000000f4'),'3.8.0.0','subsequent saves still record their own data version');
reset role;
select * from finish();
rollback;
