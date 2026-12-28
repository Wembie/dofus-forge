-- LOCAL Supabase only. Site insights for admins: growth, funnel, cohorts,
-- engagement, composition, Forge and moderation, never a private build.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000005a0','si-admin@test.invalid','{"username":"si_admin"}'),
 ('00000000-0000-4000-8000-0000000005a1','si-alba@test.invalid','{"username":"si_alba"}'),
 ('00000000-0000-4000-8000-0000000005a2','si-bruno@test.invalid','{"username":"si_bruno"}'),
 ('00000000-0000-4000-8000-0000000005a3','si-carla@test.invalid','{"username":"si_carla"}'),
 ('00000000-0000-4000-8000-0000000005a4','si-dario@test.invalid','{"username":"si_dario"}');
update profiles set role='admin' where id='00000000-0000-4000-8000-0000000005a0';
insert into auth.identities(id,user_id,provider_id,provider,identity_data) values
 (gen_random_uuid(),'00000000-0000-4000-8000-0000000005a1','si-alba-g','google','{"sub":"si-alba-g"}'),
 (gen_random_uuid(),'00000000-0000-4000-8000-0000000005a2','si-bruno-e','email','{"sub":"si-bruno-e"}');

insert into builds(id,user_id,name,slug,game_version,class_slug,level,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000005b1','00000000-0000-4000-8000-0000000005a1','Alba Public Star','alba-public-star','3.7.0.0','cra',200,'public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000005b2','00000000-0000-4000-8000-0000000005a1','Qzv Unlisted Stash','qzv-unlisted-stash','3.7.0.0','iop',120,'unlisted','{"v":1}'),
 ('00000000-0000-4000-8000-0000000005b3','00000000-0000-4000-8000-0000000005a2','Qzv Secret Hoard','qzv-secret-hoard','3.7.0.0','sram',35,'private','{"secret":"qzv-snapshot-marker"}'),
 ('00000000-0000-4000-8000-0000000005b4','00000000-0000-4000-8000-0000000005a3','Carla Hidden','carla-hidden','3.7.0.0','cra',200,'public','{"v":1}');
update builds set moderation_hidden = true where id = '00000000-0000-4000-8000-0000000005b4';

-- Feedback from others: on the public build, the unlisted and the private one.
insert into build_likes(user_id,build_id) values
 ('00000000-0000-4000-8000-0000000005a2','00000000-0000-4000-8000-0000000005b1'),
 ('00000000-0000-4000-8000-0000000005a3','00000000-0000-4000-8000-0000000005b1'),
 ('00000000-0000-4000-8000-0000000005a3','00000000-0000-4000-8000-0000000005b2'),
 ('00000000-0000-4000-8000-0000000005a1','00000000-0000-4000-8000-0000000005b3'),
 ('00000000-0000-4000-8000-0000000005a1','00000000-0000-4000-8000-0000000005b4');
insert into build_ratings(user_id,build_id,rating) values
 ('00000000-0000-4000-8000-0000000005a2','00000000-0000-4000-8000-0000000005b1',4),
 ('00000000-0000-4000-8000-0000000005a1','00000000-0000-4000-8000-0000000005b3',2);
insert into build_comments(build_id,user_id,content) values
 ('00000000-0000-4000-8000-0000000005b3','00000000-0000-4000-8000-0000000005a1','qzv comment on a private build');
insert into follows(follower_id,following_id) values ('00000000-0000-4000-8000-0000000005a4','00000000-0000-4000-8000-0000000005a1');
insert into build_view_weeks(week_start,build_id,views) values
 ((date_trunc('week', now() at time zone 'utc'))::date,'00000000-0000-4000-8000-0000000005b1',7),
 ((date_trunc('week', now() at time zone 'utc'))::date,'00000000-0000-4000-8000-0000000005b2',99),
 ((date_trunc('week', now() at time zone 'utc'))::date,'00000000-0000-4000-8000-0000000005b3',99);
insert into forge_runs(user_id,intensity,transcendence,requirements,finished,all_met,seconds) values
 ('00000000-0000-4000-8000-0000000005a4','quick',false,3,true,true,40),
 (null,'master',true,5,true,false,120),
 (null,'quick',false,1,false,null,null);
insert into build_reports(reporter_id,build_id,reason) values
 ('00000000-0000-4000-8000-0000000005a2','00000000-0000-4000-8000-0000000005b4','spam');

-- Dario signed up 3 weeks ago and came back to follow and run the Forge; Bruno 40 days ago.
update profiles set created_at = now() - interval '21 days' where id = '00000000-0000-4000-8000-0000000005a4';
update profiles set created_at = now() - interval '40 days' where id = '00000000-0000-4000-8000-0000000005a2';
update profiles set last_active_date = (now() at time zone 'utc')::date, login_streak_current = 8, login_streak_best = 12
 where id = '00000000-0000-4000-8000-0000000005a1';
update builds set created_at = now() - interval '45 days' where id = '00000000-0000-4000-8000-0000000005b3';

set local role anon;
select throws_ok($$select admin_site_insights()$$,'42501',null,'anonymous visitors cannot read site insights');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000005a1","role":"authenticated"}',true);
select throws_ok($$select admin_site_insights(30)$$,'42501','ADMIN_REQUIRED','members cannot read site insights');

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000005a0","role":"authenticated"}',true);
create temporary table si as select admin_site_insights(30) as r;
create temporary table si7 as select admin_site_insights(7) as r;
create temporary table si90 as select admin_site_insights(90) as r;
create temporary table si_odd as select admin_site_insights(12) as r;
reset role;

select is((select (r->>'days')::int from si_odd),30,'an unknown range falls back to 30 days');
select is((select (r->>'days')::int || ':' || jsonb_array_length(r->'per_day') from si7),'7:7','per_day has one entry per day of the range');
select is((select jsonb_array_length(r->'per_day') from si90),90,'the 90-day range has 90 days');
select is((select r->'range'->>'end' from si),(now() at time zone 'utc')::date::text,'the range ends today (UTC)');

-- Expected figures come straight from the tables, so rows from other seeds do not matter.
select is((select (r->'totals'->'signups'->>'current')::bigint from si),
  (select count(*) from profiles where created_at >= ((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc'),'counts sign-ups in the range');
select is((select (r->'totals'->'signups'->>'previous')::bigint from si),
  (select count(*) from profiles where created_at >= ((now() at time zone 'utc')::date - 59)::timestamp at time zone 'utc'
     and created_at < ((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc'),'counts sign-ups in the span before');
select is((select (r->'totals'->'builds'->>'current')::bigint from si),
  (select count(*) from builds where created_at >= ((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc'),'counts builds created in the range');
select is((select (r->'totals'->'likes'->>'current')::bigint from si),
  (select count(*) from build_likes where created_at >= ((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc'),'counts likes in the range');
select is((select sum((x->>'likes')::int)::bigint from si, jsonb_array_elements(r->'per_day') x),
  (select (r->'totals'->'likes'->>'current')::bigint from si),'per_day adds up to the range totals');
select is((select (r->'totals'->'forge_runs'->>'current')::bigint from si),
  (select count(*) from forge_runs where created_at >= ((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc'),'counts Forge runs');
select ok((select (r->'totals'->'active'->>'current')::int from si) >= 4,'acting players include likers, raters, followers and Forge users');
select is((select (r->'per_day'->-1->>'active')::int from si),
  (select (r->'totals'->'active'->>'current')::int from si),'everyone in this seed acted today');
select is((select (r->'totals'->'views'->>'current')::bigint from si),
  (select sum(views) from build_view_weeks where week_start >= date_trunc('week', ((now() at time zone 'utc')::date - 29)::timestamp)::date),
  'sums the weekly views overlapping the range');

select is((select (r->'seen'->>'today')::bigint from si),
  (select count(*) from profiles where last_active_date >= (now() at time zone 'utc')::date),'counts accounts seen today');
select ok((select (r->'seen'->>'streaks_active')::int >= 1 and (r->'seen'->'streak_bands'->>'7_29')::int >= 1 from si),'an 8-day streak is in the 7 to 29 band');

select is((select (r->'funnel'->'all'->>'accounts')::bigint from si),(select count(*) from profiles),'the funnel starts from every account');
select is((select (r->'funnel'->'all'->>'with_build')::bigint from si),(select count(distinct user_id) from builds),'accounts with a build');
select is((select (r->'funnel'->'all'->>'with_public')::bigint from si),
  (select count(distinct user_id) from builds where visibility='public' and not moderation_hidden),'accounts with a visible public build');
select is((select (r->'funnel'->'all'->>'with_feedback')::bigint from si),
  (select count(distinct b.user_id) from builds b where b.visibility='public' and not b.moderation_hidden
      and (exists (select 1 from build_likes l where l.build_id=b.id and l.user_id<>b.user_id)
        or exists (select 1 from build_ratings r where r.build_id=b.id and r.user_id<>b.user_id)
        or exists (select 1 from build_comments c where c.build_id=b.id and c.user_id<>b.user_id and c.deleted_at is null))),
  'accounts whose visible public builds got feedback from someone else');
select ok((select (r->'funnel'->'all'->>'with_feedback')::int <= (r->'funnel'->'all'->>'with_public')::int from si),
  'each funnel step is a subset of the one before');
select ok((select (r->'funnel'->'range'->>'accounts')::int <= (r->'funnel'->'all'->>'accounts')::int from si),'the range funnel is a subset');

select is((select jsonb_array_length(r->'cohorts') from si),8,'eight weekly sign-up cohorts');
select is((select jsonb_array_length(r->'cohorts'->0->'weeks') from si),7,'the oldest cohort has seven later weeks');
select is((select jsonb_array_length(r->'cohorts'->7->'weeks') from si),0,'the current week has no later week yet');
select ok((select bool_or((c->>'returned')::int >= 1) from si, jsonb_array_elements(r->'cohorts') c
            where (c->>'week')::date = date_trunc('week', (now() - interval '21 days') at time zone 'utc')::date),
  'Dario''s cohort shows that he came back');

select is((select r->'top_liked'->0->>'name' from si),'Alba Public Star','the most liked public build leads');
select is((select r->'top_viewed'->0->>'slug' from si),'alba-public-star','views from unlisted or private builds never rank');
select ok((select bool_and(x->>'id' <> '00000000-0000-4000-8000-0000000005b4') from si, jsonb_array_elements(r->'top_liked') x),
  'builds hidden by moderation never rank');
select is((select (x->>'likes')::int || ':' || (x->>'ratings')::int from si, jsonb_array_elements(r->'top_creators') x where x->>'username'='si_alba'),
  '2:1','top creators count feedback on public builds only');
select ok(not exists (select 1 from si, jsonb_array_elements(r->'top_creators') x where x->>'username' = 'si_bruno'),
  'feedback on a private build does not make its owner a top creator');

select is((select (x->>'all')::bigint from si, jsonb_array_elements(r->'composition'->'classes') x where x->>'key'='cra'),
  (select count(*) from builds where class_slug='cra'),'class composition counts every build');
select is((select (x->>'all')::bigint from si, jsonb_array_elements(r->'composition'->'levels') x where x->>'key'='001_049'),
  (select count(*) from builds where level < 50),'level bands');
select ok((select (x->>'all')::int >= 1 from si, jsonb_array_elements(r->'composition'->'providers') x where x->>'key'='google'),'sign-in providers');

select is((select (r->'forge'->>'runs')::bigint from si),(select (r->'totals'->'forge_runs'->>'current')::bigint from si),'Forge runs match the totals');
select ok((select (r->'forge'->'intensities'->>'quick')::int >= 2 from si),'Forge runs by intensity');
select is((select (r->'forge'->>'all_time_runs')::bigint from si),(select coalesce(sum(runs),0) from forge_run_days),'all-time Forge runs come from the daily counters');
select is((select (r->'moderation'->>'open_builds')::bigint from si),(select count(*) from build_reports where status='pending'),'open build reports');

-- The privacy boundary: nothing that identifies a private or unlisted build, and no email.
select ok(not exists (select 1 from (select r from si union all select r from si7 union all select r from si90) a
                       where r::text ilike '%qzv%'
                          or r::text like '%00000000-0000-4000-8000-0000000005b2%'
                          or r::text like '%00000000-0000-4000-8000-0000000005b3%'),
  'no name, slug, id, snapshot or comment of a private or unlisted build appears');
select ok(not exists (select 1 from (select r from si union all select r from si90) a where r::text like '%@test.invalid%'),'no email appears');

select is(has_function_privilege('anon','public.admin_site_insights(int)','execute'),false,'anon cannot execute it');
select is(has_function_privilege('authenticated','public.admin_site_insights(int)','execute'),true,'signed-in users may call it and are checked inside');

select * from finish();
rollback;
