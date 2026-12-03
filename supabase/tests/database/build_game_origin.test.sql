begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(19);

select has_column('public', 'builds', 'created_game_version', 'builds retain their creation version');
insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000f0','origin-owner@test.invalid','{"username":"origin_owner"}');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000000f1','00000000-0000-4000-8000-0000000000f0','Legacy','3.7.0.0','iop','private','{"v":1}');
-- Emulate a row predating the migration; new inserts always capture an origin.
alter table builds disable trigger protect_build_game_origin;
update builds set created_game_version = null where id='00000000-0000-4000-8000-0000000000f1';
alter table builds enable trigger protect_build_game_origin;
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f1'),null::text,'legacy origins remain unknown');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000f0","role":"authenticated"}',true);
select lives_ok($$insert into builds (id,user_id,name,game_version,created_game_version,class_slug,visibility,snapshot)
 values ('00000000-0000-4000-8000-0000000000f2',auth.uid(),'Origin','3.7.12.12','forged','iop','public','{"v":1}')$$,'publication captures its own origin server-side');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.7.12.12','a supplied origin is replaced with the publication data version');
select is((select game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.7.12.12','publication retains its data version');
select lives_ok($$update builds set game_version='3.8.0.0',snapshot='{"v":1,"l":190}' where id='00000000-0000-4000-8000-0000000000f2'$$,'editing with newer data succeeds');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.7.12.12','editing preserves the origin');
select is((select game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.8.0.0','editing records the newer data version');
select lives_ok($$update builds set game_version='3.8.1.0',snapshot='{"v":1}' where id='00000000-0000-4000-8000-0000000000f2'$$,'restoring the original snapshot with current data succeeds');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.7.12.12','restoring preserves the origin');
select is((select game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.8.1.0','restoring records the data used to save');
select throws_ok($$update builds set created_game_version='forged' where id='00000000-0000-4000-8000-0000000000f2'$$,'42501',null,'clients cannot overwrite server-owned origins');
select lives_ok($$insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,fork_of)
 values ('00000000-0000-4000-8000-0000000000f3',auth.uid(),'Remix','3.8.1.0','iop','public','{"v":1}','00000000-0000-4000-8000-0000000000f2')$$,'a remix is a new publication');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f3'),'3.8.1.0','a remix has its own origin');
select lives_ok($$update builds set game_version='3.8.1.0' where id='00000000-0000-4000-8000-0000000000f1'$$,'legacy builds remain editable');
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f1'),null::text,'editing a legacy build does not invent an origin');

reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.7.12.12','public origins are readable');
select is((select count(*) from builds where id='00000000-0000-4000-8000-0000000000f1'),0::bigint,'private build metadata remains private');
reset role;
update builds set created_game_version='forged' where id='00000000-0000-4000-8000-0000000000f2';
select is((select created_game_version from builds where id='00000000-0000-4000-8000-0000000000f2'),'3.7.12.12','the trigger also preserves origins on privileged updates');
select * from finish();
rollback;
