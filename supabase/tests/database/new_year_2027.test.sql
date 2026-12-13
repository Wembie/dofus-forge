-- Local database only. Exercise the seeded campaign through real API roles.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000000ab1','new-year-a@test.invalid','{"username":"new_year_a"}'),
 ('00000000-0000-4000-8000-000000000ab2','new-year-b@test.invalid','{"username":"new_year_b"}'),
 ('00000000-0000-4000-8000-000000000ab3','new-year-admin@test.invalid','{"username":"new_year_admin"}');
update profiles set role='admin' where id='00000000-0000-4000-8000-000000000ab3';

select is((select starts_at from cosmetic_events where slug='new_year_2027'),'2026-12-31T00:00:00Z'::timestamptz,'claim window begins on December 31 UTC');
select is((select ends_at from cosmetic_events where slug='new_year_2027'),'2027-01-02T00:00:00Z'::timestamptz,'claim window includes all of January 1 UTC');
select is((select status||':'||popup_mode||':'||audience from cosmetic_events where slug='new_year_2027'),'published:auto:everyone','campaign uses the shared public automatic announcement');
select is((select count(*) from cosmetic_reward_groups where event_slug='new_year_2027' and mode='one'),2::bigint,'portrait and banner are separate choices');
select is((select count(*) from cosmetic_reward_groups where event_slug='new_year_2027' and mode='all'),1::bigint,'one included group delivers the common frame');
select is((select count(*) from cosmetic_event_rewards where event_slug='new_year_2027'),5::bigint,'exactly two portraits, two banners and one frame');
select is((select frame_outset from cosmetic_items where id='frame_new_year_2027'),10::numeric,'frame uses the centered shared geometry');
select is(cosmetic_event_state('2026-12-31Z','2027-01-02Z','2026-12-30 23:59:59.999999Z'),'scheduled','before the inclusive UTC start');
select is(cosmetic_event_state('2026-12-31Z','2027-01-02Z','2026-12-31Z'),'active','December 31 is claimable');
select is(cosmetic_event_state('2026-12-31Z','2027-01-02Z','2027-01-01 23:59:59.999999Z'),'active','last instant of January 1 is claimable');
select is(cosmetic_event_state('2026-12-31Z','2027-01-02Z','2027-01-02Z'),'ended','January 2 is outside the window');

-- Simulate future/active/expired windows without depending on CI's date.
update cosmetic_events set starts_at=clock_timestamp()+interval '1 day',ends_at=clock_timestamp()+interval '3 days' where slug='new_year_2027';
set local role anon;
select is((select count(*) from jsonb_array_elements(get_cosmetic_events()) e where e->>'slug'='new_year_2027'),1::bigint,'visitors can preview the scheduled campaign');
select throws_ok($$select claim_cosmetic_event('new_year_2027','{}')$$,'42501',null,'anonymous users cannot claim');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000ab3","role":"authenticated"}',true);
select is((select count(*) from jsonb_array_elements(admin_cosmetic_workspace()->'events') e where e->>'slug'='new_year_2027'),1::bigint,'campaign is visible and manageable in the existing admin');
select is((select count(*) from jsonb_array_elements(get_my_cosmetics()) i where i->>'id' like '%new_year_2027%' and (i->>'eligible')::boolean),5::bigint,'admins can use all five cosmetics before the event');
select throws_ok($$select claim_cosmetic_event('new_year_2027','{"avatar":"tristepin_new_year_2027_avatar","banner":"bakara_new_year_2027_banner"}')$$,'P0001','COSMETIC_EVENT_UNAVAILABLE','admin access does not bypass claim dates');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000ab1","role":"authenticated"}',true);
select throws_ok($$update profiles set exclusive_avatar_slug='bakara_new_year_2027' where id=auth.uid()$$,'P0001','EXCLUSIVE_REWARD_LOCKED','new portrait cannot be equipped before ownership');
select throws_ok($$select claim_cosmetic_event('new_year_2027','{"avatar":"tristepin_new_year_2027_avatar","banner":"bakara_new_year_2027_banner"}')$$,'P0001','COSMETIC_EVENT_UNAVAILABLE','members cannot claim before the event');
reset role;
update cosmetic_events set starts_at=clock_timestamp()-interval '1 hour',ends_at=clock_timestamp()+interval '1 hour' where slug='new_year_2027';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000ab1","role":"authenticated"}',true);
select throws_ok($$select claim_cosmetic_event('new_year_2027','{"avatar":"tristepin_new_year_2027_avatar"}')$$,'P0001','COSMETIC_CHOICES_INVALID','a banner must be chosen independently');
select throws_ok($$select claim_cosmetic_event('new_year_2027','{"avatar":"tristepin_new_year_2027_banner","banner":"bakara_new_year_2027_banner"}')$$,'P0001','COSMETIC_CHOICES_INVALID','a banner cannot satisfy the portrait group');
select throws_ok($$select claim_cosmetic_event('new_year_2027','{"avatar":"kerubim_nowel_2026_avatar","banner":"bakara_new_year_2027_banner"}')$$,'P0001','COSMETIC_CHOICES_INVALID','another event reward cannot be injected');
select throws_ok($$select claim_cosmetic_event('new_year_2027','{"avatar":"tristepin_new_year_2027_avatar","banner":"bakara_new_year_2027_banner","included":"frame_gold"}')$$,'P0001','COSMETIC_CHOICES_INVALID','the common frame cannot be substituted');
select is((claim_cosmetic_event('new_year_2027','{"avatar":"tristepin_new_year_2027_avatar","banner":"bakara_new_year_2027_banner"}')->>'already_claimed')::boolean,false,'mixed characters are valid independent choices');
select is((select count(*) from user_cosmetics where event_slug='new_year_2027'),3::bigint,'claim grants exactly one portrait, one banner and the shared frame');
select is((select count(*) from profiles where id=auth.uid() and exclusive_avatar_slug is null and exclusive_banner_slug is null and frame_mode='auto'),1::bigint,'claiming does not change the published appearance');
select is((claim_cosmetic_event('new_year_2027','{"avatar":"bakara_new_year_2027_avatar","banner":"tristepin_new_year_2027_banner"}')->>'already_claimed')::boolean,true,'retry returns the original receipt');
select is((select count(*) from user_cosmetics where event_slug='new_year_2027'),3::bigint,'retry cannot grant the unchosen alternatives');
select is((claim_cosmetic_event('new_year_2027','{}')->'choices'->>'avatar'),'tristepin_new_year_2027_avatar','the first portrait choice is immutable');
select throws_ok($$update profiles set exclusive_avatar_slug='bakara_new_year_2027' where id=auth.uid()$$,'P0001','EXCLUSIVE_REWARD_LOCKED','the unchosen portrait stays locked');
select lives_ok($$update profiles set exclusive_avatar_slug='tristepin_new_year_2027',exclusive_banner_slug='bakara_new_year_2027',frame_mode='custom',cosmetic_frame_id='frame_new_year_2027' where id=auth.uid()$$,'owned mixed cosmetics and 2027 frame can be equipped explicitly');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000ab2","role":"authenticated"}',true);
select is((select count(*) from user_cosmetics),0::bigint,'another account cannot read the inventory');
select is((select count(*) from cosmetic_claims),0::bigint,'another account cannot read the receipt');
reset role;
update profiles set login_streak_best=365 where id='00000000-0000-4000-8000-000000000ab2';
update cosmetic_events set starts_at=clock_timestamp()-interval '2 hours',ends_at=clock_timestamp()-interval '1 hour' where slug='new_year_2027';
set local role authenticated;
select throws_ok($$select claim_cosmetic_event('new_year_2027','{"avatar":"tristepin_new_year_2027_avatar","banner":"bakara_new_year_2027_banner"}')$$,'P0001','COSMETIC_EVENT_UNAVAILABLE','new claims are rejected after expiry');
select throws_ok($$update profiles set exclusive_avatar_slug='tristepin_new_year_2027' where id=auth.uid()$$,'P0001','EXCLUSIVE_REWARD_LOCKED','a 365-day streak does not unlock an unclaimed event');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000ab1","role":"authenticated"}',true);
select is((claim_cosmetic_event('new_year_2027','{}')->>'already_claimed')::boolean,true,'the original receipt remains valid after expiry');
select lives_ok($$update profiles set frame_mode='custom',cosmetic_frame_id='frame_new_year_2027' where id=auth.uid()$$,'owned 2027 frame remains usable after expiry');
select * from finish();
rollback;
