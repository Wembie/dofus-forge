-- LOCAL Supabase only. Weekly community boards (M196): what earns points,
-- what never does, who is left out, and what anonymous callers can reach.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000c0','cw-author@test.invalid','{"username":"cw_author"}'),
 ('00000000-0000-4000-8000-0000000000c1','cw-fan@test.invalid','{"username":"cw_fan"}'),
 ('00000000-0000-4000-8000-0000000000c2','cw-old@test.invalid','{"username":"cw_old"}'),
 ('00000000-0000-4000-8000-0000000000c3','cw-admin@test.invalid','{"username":"cw_admin"}'),
 ('00000000-0000-4000-8000-0000000000c4','cw-broken@test.invalid','{"username":"cw_broken"}');
update profiles set role='admin', login_streak_current=50, login_streak_best=50, last_active_date=(now() at time zone 'utc')::date
 where id='00000000-0000-4000-8000-0000000000c3';
update profiles set login_streak_current=5, login_streak_best=5, last_active_date=(now() at time zone 'utc')::date
 where id='00000000-0000-4000-8000-0000000000c1';
update profiles set login_streak_current=9, login_streak_best=9, last_active_date=(now() at time zone 'utc')::date - 3
 where id='00000000-0000-4000-8000-0000000000c4';

insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000c0','Public','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000b2','00000000-0000-4000-8000-0000000000c0','Private','3.7.0.0','cra','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000000b3','00000000-0000-4000-8000-0000000000c3','Admin build','3.7.0.0','iop','public','{"v":1}');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,fork_of) values
 ('00000000-0000-4000-8000-0000000000b4','00000000-0000-4000-8000-0000000000c1','Remix','3.7.0.0','cra','public','{"v":1}','00000000-0000-4000-8000-0000000000b1');

insert into build_likes(user_id,build_id) values
 ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000b1'),
 ('00000000-0000-4000-8000-0000000000c0','00000000-0000-4000-8000-0000000000b1'),
 ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000b2'),
 ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000b3');
insert into build_ratings(user_id,build_id,rating) values
 ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000b1',5);
insert into build_ratings(user_id,build_id,rating,created_at,updated_at) values
 ('00000000-0000-4000-8000-0000000000c2','00000000-0000-4000-8000-0000000000b1',4,'2020-01-01','2020-01-01');
insert into build_comments(build_id,user_id,content) values
 ('00000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000c1','Nice'),
 ('00000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000c1','Really nice');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000c1',true);
select public.record_view('00000000-0000-4000-8000-0000000000b1', null, null);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000c0","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000c0',true);
select public.record_view('00000000-0000-4000-8000-0000000000b1', null, null);
reset role;

select is((select views from build_view_weeks where build_id='00000000-0000-4000-8000-0000000000b1'),1,
  'a view by another player adds to the week, the author''s own view does not');

create temporary table cw as select community_week_payload() as p;
create temporary table cw_author as
  select e from cw, jsonb_array_elements(cw.p->'creators') e where e->>'username'='cw_author';

select is((select (e->>'score')::int from cw_author),12,'view 1 + like 3 + rating 1 + comment 2 + remix 5');
select is((select (e->>'likes')::int from cw_author),1,'self-likes and likes on private builds do not count');
select is((select (e->>'ratings')::int from cw_author),1,'ratings from earlier weeks do not count');
select is((select (e->>'rating_points')::int from cw_author),1,'a rating is worth 1, whatever its stars');
select is((select (e->>'comments')::int from cw_author),1,'several comments by one player on one build count once');
select is((select (e->>'remixes')::int from cw_author),1,'a remix by another player counts');
select is((select (e->>'active_days')::int from cw_author),0,'no active days without a visit this week');
select ok(not ((select e from cw_author) ?| array['role','last_active_date','settings','id']),
  'a board entry exposes no private profile field');
select is((select (e->>'score')::int from cw, jsonb_array_elements(cw.p->'creators') e where e->>'username'='cw_admin'),
  3 + least(7, (now() at time zone 'utc')::date - (date_trunc('week', now() at time zone 'utc'))::date + 1),
  'admins take part in the creators board (a like 3 + this week''s active days)');
select is((select (e->>'streak')::int from cw, jsonb_array_elements(cw.p->'streaks') e where e->>'username'='cw_fan'),5,
  'an active streak is on the streaks board');
select is((select (e->>'streak')::int from cw, jsonb_array_elements(cw.p->'streaks') e where e->>'username'='cw_admin'),50,
  'admins take part in the streaks board');
select ok(not exists (select 1 from cw, jsonb_array_elements(cw.p->'streaks') e where e->>'username'='cw_broken'),
  'a streak that broke is not on the board');
select is((cw.p->>'week_start')::date,(date_trunc('week', now() at time zone 'utc'))::date,'the week starts on Monday UTC') from cw;

insert into build_view_weeks(week_start,build_id,views) values ('2020-01-06','00000000-0000-4000-8000-0000000000b1',3);
select public.refresh_community_week();
select ok(not exists (select 1 from build_view_weeks where week_start='2020-01-06'),'refreshing prunes weeks older than 8');
select ok((select refreshed_at > now() - interval '1 minute' from community_week_cache),'refreshing stores one cached row');

set local role anon;
select is((get_community_week()->>'week_start')::date,(date_trunc('week', now() at time zone 'utc'))::date,
  'anonymous visitors can read the boards');
select throws_ok($$ select * from build_view_weeks $$,'42501',null,'anonymous visitors cannot read the view counters');
select throws_ok($$ select * from community_week_cache $$,'42501',null,'anonymous visitors cannot read the cache table');
select throws_ok($$ select community_week_payload() $$,'42501',null,'anonymous visitors cannot force a recompute');
select throws_ok($$ select refresh_community_week() $$,'42501',null,'anonymous visitors cannot refresh the cache');
select is(jsonb_array_length(search_community_profiles('cw_')),5,'search finds every username starting with the text');
select is(search_community_profiles('cw_fan')->0->>'username','cw_fan','an exact match comes first');
select is(search_community_profiles('c%'),'[]'::jsonb,'fewer than 2 usable characters find nothing');
select is((select x.e->>'username' from jsonb_array_elements(list_community_profiles('builds',0)->'players') with ordinality x(e,i) where x.e->>'username' like 'cw\_%' order by x.i limit 1),'cw_author','most public builds first, likes break the tie');
select is((select (x.e->>'public_builds')::int from jsonb_array_elements(list_community_profiles('builds',0)->'players') x(e) where x.e->>'username'='cw_author'),1,'private builds are not counted');
select is((select x.e->>'username' from jsonb_array_elements(list_community_profiles('name',0)->'players') with ordinality x(e,i) where x.e->>'username' like 'cw\_%' order by x.i limit 1),'cw_admin','name order is alphabetical');
select is((select x.e->>'username' from jsonb_array_elements(list_community_profiles('streak',0)->'players') with ordinality x(e,i) where x.e->>'username' like 'cw\_%' order by x.i limit 1),'cw_admin','streak order puts the longest active streak first');
select is(jsonb_array_length(list_community_profiles('builds',1000)->'players'),0,'pages past the end are empty');
select ok(not ((list_community_profiles('builds',0)->'players'->0) ?| array['role','last_active_date','settings','id']),
  'a directory entry exposes no private profile field');
reset role;

insert into custom_rank_definitions(id,slug,name,icon,color,is_public,sort_order) values
 ('00000000-0000-4000-8000-0000000000a1','cw-public','Cartographer','anvil','#aabbcc',true,1),
 ('00000000-0000-4000-8000-0000000000a2','cw-hidden','Hidden helper','anvil','#aabbcc',false,0),
 ('00000000-0000-4000-8000-0000000000a3','cw-expired','Old champion','anvil','#aabbcc',true,0);
insert into custom_rank_assignments(user_id,rank_id,internal_note) values
 ('00000000-0000-4000-8000-0000000000c0','00000000-0000-4000-8000-0000000000a1','private admin note'),
 ('00000000-0000-4000-8000-0000000000c2','00000000-0000-4000-8000-0000000000a2','');
insert into custom_rank_assignments(user_id,rank_id,starts_at,expires_at) values
 ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000a3',now() - interval '10 days',now() - interval '1 day');
set local role anon;
create temporary table cw_dir as
  select x.e from jsonb_array_elements(list_community_profiles('name',0)->'players') x(e) where x.e->>'username' like 'cw\_%';
select is((select e->'ranks'->0->>'rank_name' from cw_dir where e->>'username'='cw_author'),'Cartographer','a directory card carries the player''s public rank');
select is((select e->'ranks' from cw_dir where e->>'username'='cw_fan'),'[]'::jsonb,'an expired rank is left out');
select is((select array(select jsonb_object_keys(e->'ranks'->0) order by 1) from cw_dir where e->>'username'='cw_author'),
  array['badge_style','rank_color','rank_description','rank_icon','rank_name'],'a rank exposes only what its badge shows, never notes or dates');
select is((select e->'ranks' from cw_dir where e->>'username'='cw_old'),'[]'::jsonb,'a hidden rank never reaches the directory');
select is((select e->'ranks' from cw_dir where e->>'username'='cw_broken'),'[]'::jsonb,'a player without ranks gets an empty list');
reset role;

select * from finish();
rollback;
