begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data)values
 ('00000000-0000-4000-8000-0000000000d1','event-admin@test.invalid','{"username":"event_admin"}'),
 ('00000000-0000-4000-8000-0000000000d2','event-member@test.invalid','{"username":"event_member"}'),
 ('00000000-0000-4000-8000-0000000000d3','event-recipient@test.invalid','{"username":"event_recipient"}');
update profiles set role='admin'where id='00000000-0000-4000-8000-0000000000d1';
create function pg_temp.event_doc(slug text,revision integer default 0,status text default 'draft')returns jsonb language sql as $$
 select jsonb_build_object('slug',slug,'revision',revision,'title',jsonb_build_object('es','Fiesta','en','Party'),
 'description',jsonb_build_object('es','Una edición de la comunidad.'),'starts_at',clock_timestamp()-interval '1 hour','ends_at',clock_timestamp()+interval '1 hour',
 'status',status,'popup_mode','manual','audience','everyone','recipients','[]'::jsonb,
 'groups',jsonb_build_array(jsonb_build_object('slug','surprise','title',jsonb_build_object('es','Elige tu regalo'),'mode','one','items',jsonb_build_array('kerubim_avatar','julith_banner')),
 jsonb_build_object('slug','included','title',jsonb_build_object('es','Incluido'),'mode','all','items',jsonb_build_array('frame_silver'))));
$$;
set local role anon;
select throws_ok($$select admin_cosmetic_workspace()$$,'42501',null,'anonymous admin access denied');
select throws_ok($$select admin_save_cosmetic_event('{}')$$,'42501',null,'anonymous event writes denied');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}',true);
select throws_ok($$select admin_cosmetic_workspace()$$,'42501','ADMIN_REQUIRED','member cannot read admin workspace');
select throws_ok($$select admin_save_cosmetic_event(pg_temp.event_doc('forged'))$$,'42501','ADMIN_REQUIRED','member cannot create events');
select throws_ok($$select admin_grant_cosmetic(auth.uid(),'frame_gold','forged')$$,'42501','ADMIN_REQUIRED','member cannot grant cosmetics');
select throws_ok($$select admin_register_cosmetic('{}')$$,'42501','ADMIN_REQUIRED','member cannot register assets');
select is((select count(*)from cosmetic_admin_history),0::bigint,'internal audit rows remain private');
select throws_ok($$insert into cosmetic_reward_groups(event_slug,slug,mode)values('christmas_2026','forged','all')$$,'42501',null,'group writes cannot bypass RPC');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}',true);
select lives_ok($$select admin_save_cosmetic_event(pg_temp.event_doc('community_party'))$$,'admin creates a draft with generic text and mixed rewards');
select is((select count(*)from jsonb_array_elements(admin_cosmetic_workspace()->'events')e where e->>'slug'='community_party'),1::bigint,'draft appears in admin workspace');
select is((select count(*)from jsonb_array_elements(get_cosmetic_events())e where e->>'slug'='community_party'),0::bigint,'draft is not public');
select throws_ok($$select claim_cosmetic_event('community_party','{"surprise":"kerubim_avatar"}')$$,'P0001','COSMETIC_EVENT_UNAVAILABLE','even an admin cannot claim a draft');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(pg_temp.event_doc('invalid'),'{title}','{}'))$$,'P0001','COSMETIC_EVENT_INVALID','Spanish title required');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(pg_temp.event_doc('invalid'),'{groups,0,items}','["unknown"]'))$$,'P0001','COSMETIC_ITEM_INVALID','unknown reward rejected');
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(pg_temp.event_doc('invalid'),'{groups,1,items}','["kerubim_avatar"]'))$$,'P0001','COSMETIC_GROUPS_INVALID','one reward cannot occur in multiple groups');
select lives_ok($$select admin_save_cosmetic_event(pg_temp.event_doc('community_party',1,'published'))$$,'publish generic event');
select throws_ok($$select admin_save_cosmetic_event(pg_temp.event_doc('community_party',1,'published'))$$,'P0001','COSMETIC_EVENT_CONFLICT','stale admin edits rejected');
select is((select e->'title_i18n'->>'en'from jsonb_array_elements(get_cosmetic_events())e where e->>'slug'='community_party'),'Party','public title comes from database');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}',true);
select throws_ok($$select claim_cosmetic_event('community_party','{"avatar":"kerubim_avatar"}')$$,'P0001','COSMETIC_CHOICES_INVALID','choices use group IDs, not hardcoded kinds');
select lives_ok($$select claim_cosmetic_event('community_party','{"surprise":"kerubim_avatar"}')$$,'member claims an arbitrary mixed-kind group');
select is((select count(*)from user_cosmetics),2::bigint,'one selected and one included item granted');
select lives_ok($$update profiles set exclusive_avatar_slug='kerubim',frame_mode='custom',cosmetic_frame_id='frame_silver'where id=auth.uid()$$,'event inventory overrides absent streak eligibility');
select throws_ok($$update profiles set exclusive_banner_slug='julith'where id=auth.uid()$$,'P0001','EXCLUSIVE_REWARD_LOCKED','unselected cross-kind alternative remains locked');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}',true);
select throws_ok($$select admin_save_cosmetic_event(jsonb_set(pg_temp.event_doc('community_party',2,'published'),'{groups,0,items}','["julith_banner"]'))$$,'P0001','COSMETIC_EVENT_RULES_LOCKED','claimed rules cannot be rewritten');
select lives_ok($$select admin_save_cosmetic_event(pg_temp.event_doc('community_party',2,'paused'))$$,'claimed event can be paused without changing receipts');
select lives_ok($$select admin_save_cosmetic_event(pg_temp.event_doc('another_edition',0,'published'))$$,'same cosmetics reusable in a separate campaign');
select lives_ok($$select admin_save_cosmetic_event(pg_temp.event_doc('private_party',0,'published')||'{"audience":"selected","recipients":["00000000-0000-4000-8000-0000000000d3"]}')$$,'admin publishes a selected-audience event');
select is((admin_grant_cosmetic('00000000-0000-4000-8000-0000000000d2','julith_banner','Community contribution')->>'already_owned')::boolean,false,'direct grant independent of any campaign');
select is((admin_grant_cosmetic('00000000-0000-4000-8000-0000000000d2','julith_banner','Repeat acknowledgement')->>'already_owned')::boolean,true,'repeated grant does not duplicate ownership');
select throws_ok($$select admin_grant_cosmetic('00000000-0000-4000-8000-0000000000d2','frame_gold','')$$,'P0001','COSMETIC_GRANT_INVALID','grant reason required');
select throws_ok($$select admin_register_cosmetic('{"id":"bad_item","kind":"frame","asset_path":"https://tracker.invalid/frame.svg","name":{"es":"Bad"}}')$$,'P0001','COSMETIC_ITEM_INVALID','external frame URL rejected');
select lives_ok($$select admin_register_cosmetic('{"id":"new_event_frame","kind":"frame","asset_path":"/frames/v1/new-event.svg","name":{"es":"Marco de prueba"},"frame_outset":8}')$$,'new local frame registered without a source-code entry');
select throws_ok($$select admin_register_cosmetic('{"id":"new_event_frame","kind":"frame","asset_path":"/frames/v1/another.svg","name":{"es":"Replaced"}}')$$,'P0001','COSMETIC_ITEM_IDENTITY_LOCKED','asset identity cannot be replaced under an existing ID');
select is((select count(*)from cosmetic_admin_history where action='cosmetic_granted'),2::bigint,'both manual grants are audited');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}',true);
select is((select count(*)from jsonb_array_elements(get_cosmetic_events())e where e->>'slug'='private_party'),0::bigint,'unselected users cannot see targeted event');
select throws_ok($$select claim_cosmetic_event('private_party','{"surprise":"julith_banner"}')$$,'P0001','COSMETIC_EVENT_UNAVAILABLE','unselected users cannot claim targeted event');
select lives_ok($$update profiles set exclusive_banner_slug='julith'where id=auth.uid()$$,'manual grant immediately allows profile selection');
select is((select count(*)from cosmetic_admin_history),0::bigint,'manual grant reasons are never public');
select lives_ok($$select claim_cosmetic_event('community_party','{}')$$,'paused claimed event still returns its original receipt');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}',true);
select is((select count(*)from jsonb_array_elements(get_cosmetic_events())e where e->>'slug'='private_party'),1::bigint,'recipient sees targeted event');
select lives_ok($$select claim_cosmetic_event('private_party','{"surprise":"julith_banner"}')$$,'recipient claims selected audience reward');
select throws_ok($$select claim_cosmetic_event('community_party','{"surprise":"julith_banner"}')$$,'P0001','COSMETIC_EVENT_UNAVAILABLE','paused event refuses new claims');
reset role;
set local role anon;
select is((select count(*)from cosmetic_events where slug='private_party'),0::bigint,'direct table reads do not reveal private campaign');
select * from finish();
rollback;
