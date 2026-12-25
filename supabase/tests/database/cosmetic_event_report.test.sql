-- LOCAL Supabase only. Admin event analytics (0.4.66): who could claim an
-- event, who did, who never did, what they picked, and who may ask.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000e0','er-admin@test.invalid','{"username":"er_admin"}'),
 ('00000000-0000-4000-8000-0000000000e1','er-alba@test.invalid','{"username":"er_alba"}'),
 ('00000000-0000-4000-8000-0000000000e2','er-bruno@test.invalid','{"username":"er_bruno"}'),
 ('00000000-0000-4000-8000-0000000000e3','er-carla@test.invalid','{"username":"er_carla"}'),
 ('00000000-0000-4000-8000-0000000000e4','er-late@test.invalid','{"username":"er_late"}');
update profiles set role='admin' where id='00000000-0000-4000-8000-0000000000e0';

insert into cosmetic_events(slug,title_key,starts_at,ends_at,audience,status) values
 ('er_open','er_open',now() - interval '3 days',now() + interval '1 day','everyone','published'),
 ('er_closed','er_closed',now() - interval '10 days',now() - interval '2 days','everyone','published'),
 ('er_selected','er_selected',now() - interval '1 day',now() + interval '1 day','selected','published');
insert into cosmetic_event_recipients(event_slug,user_id) values
 ('er_selected','00000000-0000-4000-8000-0000000000e1'),('er_selected','00000000-0000-4000-8000-0000000000e2');
insert into cosmetic_claims(user_id,event_slug,claimed_at,choices) values
 ('00000000-0000-4000-8000-0000000000e1','er_open',now() - interval '2 days','{"avatar":"kerubim_avatar","banner":"julith_banner"}'),
 ('00000000-0000-4000-8000-0000000000e2','er_open',now() - interval '1 hour','{"avatar":"kerubim_avatar","banner":"kerubim_banner"}'),
 ('00000000-0000-4000-8000-0000000000e1','er_selected',now(),'{}');
-- er_late joined after er_closed ended: it never had the chance to claim it.
update profiles set created_at = now() - interval '30 days' where username in ('er_alba','er_bruno','er_carla','er_admin');
update profiles set created_at = now() - interval '1 day' where username = 'er_late';

set local role anon;
select throws_ok($$select admin_cosmetic_event_report('er_open')$$,'42501',null,'anonymous visitors cannot read event analytics');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}',true);
select throws_ok($$select admin_cosmetic_event_report('er_open')$$,'42501','ADMIN_REQUIRED','members cannot read event analytics');

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000e0","role":"authenticated"}',true);
create temporary table er as select admin_cosmetic_event_report('er_open') as r;
select is((select (r->>'claimed')::int from er),2,'counts every claim of the event');
select is((select (r->>'pending')::int from er),(select (r->>'eligible')::int - 2 from er),'pending is eligible minus claimed');
select ok((select (r->>'eligible')::int >= 5 from er),'everyone events count every account that existed before they closed');
select is((select r->'rows'->0->>'username' from er),'er_bruno','the claimed list shows the newest claim first');
select is((select r->'rows'->1->'choices'->>'banner' from er),'julith_banner','each claim keeps the options picked');
select is((select (x->>'count')::int from er, jsonb_array_elements(r->'choices') x where x->>'group'='avatar' and x->>'option'='kerubim_avatar'),2,
  'choices count how many players picked each option');
select is((select jsonb_array_length(r->'choices') from er),3,'one row per group and option');
select is((select sum((x->>'count')::int)::int from er, jsonb_array_elements(r->'days') x),2,'claims per day add up to the claims');
select ok(not ((select r->'rows'->0 from er) ?| array['user_id','id','email','role']),'a row exposes no private account field');

create temporary table erp as select admin_cosmetic_event_report('er_open','pending',0,'ER_') as r;
select ok(exists (select 1 from erp, jsonb_array_elements(r->'rows') x where x->>'username'='er_carla'),'someone who never claimed is in the pending list');
select ok(not exists (select 1 from erp, jsonb_array_elements(r->'rows') x where x->>'username' in ('er_alba','er_bruno')),'claimers are not pending');
select is((select (r->>'row_total')::int from erp),3,'the username filter is case-insensitive and counts the filtered list');
select is((select r->>'list' from erp),'pending','the report says which list it returns');

select ok(not exists (select 1 from jsonb_array_elements(admin_cosmetic_event_report('er_closed','pending',0,'er_')->'rows') x where x->>'username'='er_late'),
  'an account created after the event closed is not counted as pending');
select is((admin_cosmetic_event_report('er_selected')->>'eligible')::int,2,'selected events count only their recipients');
select is((select x->>'username' from jsonb_array_elements(admin_cosmetic_event_report('er_selected','pending')->'rows') x),'er_bruno','a recipient who never claimed is pending');
select is(jsonb_array_length(admin_cosmetic_event_report('er_open','claimed',1000)->'rows'),0,'pages past the end are empty');
select throws_ok($$select admin_cosmetic_event_report('er_missing')$$,'P0002','COSMETIC_EVENT_NOT_FOUND','an unknown event is reported, not empty');
reset role;

select * from finish();
rollback;
