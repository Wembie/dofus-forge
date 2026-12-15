begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000d1','main-a@test.invalid','{"username":"main_a"}'),
 ('00000000-0000-4000-8000-0000000000d2','main-b@test.invalid','{"username":"main_b"}'),
 ('00000000-0000-4000-8000-0000000000d3','main-admin@test.invalid','{"username":"main_admin"}');
update profiles set role='admin' where id='00000000-0000-4000-8000-0000000000d3';
select is(cosmetic_event_state('2026-01-01Z',null,'2025-12-31Z'),'scheduled','a permanent event still respects its start');
select is(cosmetic_event_state('2026-01-01Z',null,'9999-12-31Z'),'active','null end has no artificial expiration');
create temporary table main_event_spec(doc jsonb);
insert into main_event_spec values(jsonb_build_object(
 'slug','main_bundle_test','revision',0,'title','{"es":"Escoge tu main"}'::jsonb,'description','{}'::jsonb,
 'starts_at',clock_timestamp()-interval '1 hour','ends_at',null,'hide_after_claim',true,
 'status','published','popup_mode','none','audience','everyone','recipients','[]'::jsonb,
 'groups','[{"slug":"main","title":{"es":"Elige una clase"},"mode":"bundle","items":["kerubim_nowel_2026_avatar","kerubim_nowel_2026_banner","evangelyne_nowel_2026_avatar","evangelyne_nowel_2026_banner","frame_nowel_2026"],"bundles":[{"slug":"kerubim","title":{"es":"Kerubim"},"items":["kerubim_nowel_2026_avatar","kerubim_nowel_2026_banner","frame_nowel_2026"]},{"slug":"evangelyne","title":{"es":"Evangelyne"},"items":["evangelyne_nowel_2026_avatar","evangelyne_nowel_2026_banner","frame_nowel_2026"]}]}]'::jsonb));
grant select,update on main_event_spec to authenticated;
update main_event_spec set doc=jsonb_set(doc,'{groups,0,bundles}',(doc#>'{groups,0,bundles}')||'[{"slug":"pending","title":{"es":"En espera"},"description":{"es":"Sin divinidad propia"},"available":false,"items":[]}]');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}',true);
select lives_ok($$select admin_save_cosmetic_event(doc)from main_event_spec$$,'admin publishes a permanent bundle campaign');
select is((select ends_at from cosmetic_events where slug='main_bundle_test'),null::timestamptz,'stores a real null end');
select is((select hide_after_claim from cosmetic_events where slug='main_bundle_test'),true,'stores claimed visibility');
select is((select popup_mode from cosmetic_events where slug='main_bundle_test'),'none','collection-only announcement retained');
select is((select count(*)from cosmetic_reward_bundles where event_slug='main_bundle_test'),3::bigint,'two alternatives and one information-only option registered');
select is((select count(*)from cosmetic_bundle_items where event_slug='main_bundle_test'),6::bigint,'shared frame may belong to both alternatives');
select is((select jsonb_array_length(e->'groups'->0->'bundles')from jsonb_array_elements(get_cosmetic_events())e where e->>'slug'='main_bundle_test'),3,'public contract includes complete choices and standby metadata');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(doc,'{groups,0,bundles,0,items}','[]'))from main_event_spec$$,'P0001','COSMETIC_BUNDLES_INVALID','available bundle cannot be empty');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(doc,'{groups,0,bundles,0,items,0}','"unknown_cosmetic"'))from main_event_spec$$,'P0001','COSMETIC_BUNDLES_INVALID','bundle cannot include unregistered group item');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(doc,'{groups,0,bundles,1,slug}','"kerubim"'))from main_event_spec$$,'P0001','COSMETIC_BUNDLES_INVALID','duplicate bundle slugs rejected');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(doc,'{groups,0,bundles,2,items}','["frame_nowel_2026"]'))from main_event_spec$$,'P0001','COSMETIC_BUNDLES_INVALID','standby entries cannot hide claimable items');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(doc,'{groups,0,bundles,2,available}','"false"'))from main_event_spec$$,'P0001','COSMETIC_BUNDLES_INVALID','availability requires a real boolean');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}',true);
select throws_ok($$select admin_save_cosmetic_event(doc)from main_event_spec$$,'42501','ADMIN_REQUIRED','ordinary users cannot create campaigns');
select throws_ok($$select claim_cosmetic_event('main_bundle_test','{}')$$,'P0001','COSMETIC_CHOICES_INVALID','missing bundle rejected');
select throws_ok($$select claim_cosmetic_event('main_bundle_test','{"main":"kerubim_nowel_2026_avatar"}')$$,'P0001','COSMETIC_CHOICES_INVALID','cannot substitute an individual item for a bundle');
select throws_ok($$select claim_cosmetic_event('main_bundle_test','{"main":"unknown"}')$$,'P0001','COSMETIC_CHOICES_INVALID','unknown bundle rejected');
select throws_ok($$select claim_cosmetic_event('main_bundle_test','{"main":"pending"}')$$,'P0001','COSMETIC_CHOICES_INVALID','standby cannot be claimed through a forged request');
select throws_ok($$select claim_cosmetic_event('main_bundle_test','{"main":"kerubim","banner":"evangelyne_nowel_2026_banner"}')$$,'P0001','COSMETIC_CHOICES_INVALID','cross-bundle injection rejected');
select throws_ok($$select claim_cosmetic_event('main_bundle_test','{"main":["kerubim","evangelyne"]}')$$,'P0001','COSMETIC_CHOICES_INVALID','cannot claim two bundles at once');
select is((claim_cosmetic_event('main_bundle_test','{"main":"kerubim"}')->>'already_claimed')::boolean,false,'one bundle claim succeeds');
select is((select count(*)from user_cosmetics where event_slug='main_bundle_test'),3::bigint,'exactly three pieces granted');
select ok((select bool_and(cosmetic_id in ('kerubim_nowel_2026_avatar','kerubim_nowel_2026_banner','frame_nowel_2026'))from user_cosmetics where event_slug='main_bundle_test'),'all granted pieces belong to selected set');
select is((claim_cosmetic_event('main_bundle_test','{"main":"evangelyne"}')->>'already_claimed')::boolean,true,'a different retry returns original receipt');
select is((select count(*)from user_cosmetics where event_slug='main_bundle_test'),3::bigint,'retry does not grant the other class');
select is((claim_cosmetic_event('main_bundle_test','{}')->'choices'->>'main'),'kerubim','receipt preserves first choice');
select is((select exclusive_avatar_slug from profiles where id=auth.uid()),null::text,'claim does not publish appearance automatically');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}',true);
select is((select count(*)from user_cosmetics where event_slug='main_bundle_test'),0::bigint,'another account cannot read first inventory');
select is((claim_cosmetic_event('main_bundle_test','{"main":"evangelyne"}')->'choices'->>'main'),'evangelyne','another account makes its own independent set choice');
select is((select count(*)from user_cosmetics where event_slug='main_bundle_test'),3::bigint,'second account also receives exactly three');
select throws_ok($$insert into cosmetic_bundle_items values('main_bundle_test','main','evangelyne','kerubim_nowel_2026_avatar')$$,'42501',null,'users cannot alter bundle membership');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}',true);
update main_event_spec set doc=jsonb_set(doc,'{revision}','1');
update main_event_spec set doc=jsonb_set(doc,'{groups,0,bundles,0,title,es}','"Nuevo nombre"');
select lives_ok($$select admin_save_cosmetic_event(doc)from main_event_spec$$,'metadata remains editable after claims');
update main_event_spec set doc=jsonb_set(doc,'{revision}','2');
update main_event_spec set doc=jsonb_set(doc,'{groups,0,bundles,0,items,0}','"evangelyne_nowel_2026_avatar"');
update main_event_spec set doc=jsonb_set(doc,'{groups,0,bundles,1,items,0}','"kerubim_nowel_2026_avatar"');
select throws_ok($$select admin_save_cosmetic_event(doc)from main_event_spec$$,'P0001','COSMETIC_EVENT_RULES_LOCKED','admins cannot change claimed bundle rules');
select * from finish();
rollback;
