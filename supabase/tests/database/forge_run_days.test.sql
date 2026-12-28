-- LOCAL Supabase only. Forger daily counters and the daily activity sweep:
-- every run and finish counted per day, the log purged after 180 days without
-- lowering the totals, read and month-old notifications removed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000007a1','frd-ana@test.invalid','{"username":"frd_ana"}'),
 ('00000000-0000-4000-8000-0000000007a2','frd-beto@test.invalid','{"username":"frd_beto"}');

delete from forge_run_days;
delete from community_stats_cache;

-- Starts: one row per run, counted on its UTC day.
insert into forge_runs(id,user_id,intensity,transcendence,requirements) overriding system value values
 (900001,'00000000-0000-4000-8000-0000000007a1','quick',false,3),
 (900002,null,'master',true,5),
 (900003,null,'quick',false,1);
select is((select runs from forge_run_days where day = (now() at time zone 'utc')::date),3,'each start adds one run to today');
select is((select finished from forge_run_days where day = (now() at time zone 'utc')::date),0,'nothing finished yet');

-- Finishes: once per run, all_met only when every goal was met.
update forge_runs set finished = true, all_met = true, seconds = 40 where id = 900001;
update forge_runs set finished = true, all_met = false, seconds = 90 where id = 900002;
update forge_runs set seconds = 41 where id = 900001;
select is((select finished from forge_run_days where day = (now() at time zone 'utc')::date),2,'each finish counts once');
select is((select all_met from forge_run_days where day = (now() at time zone 'utc')::date),1,'all goals met counts only the runs that met them');

-- An old run lands on its own day.
insert into forge_runs(id,user_id,intensity,transcendence,requirements,created_at) overriding system value values
 (900004,null,'standard',false,2,now() - interval '200 days');
update forge_runs set finished = true, all_met = true where id = 900004;
select is((select runs from forge_run_days where day = ((now() - interval '200 days') at time zone 'utc')::date),1,'an old run counts on its own day');
select is((select finished from forge_run_days where day = ((now() - interval '200 days') at time zone 'utc')::date),1,'and so does its finish');

-- Community stats read the counters.
select is((select forge_runs_count from get_community_stats()),4::bigint,'community stats count every run from the counters');
select is((select forge_finished_count from get_community_stats()),3::bigint,'and every finished run');

-- Notifications for the sweep.
insert into notifications(user_id,type,actor_id,read,created_at) values
 ('00000000-0000-4000-8000-0000000007a1','new_follower','00000000-0000-4000-8000-0000000007a2',true, now()),
 ('00000000-0000-4000-8000-0000000007a1','new_follower','00000000-0000-4000-8000-0000000007a2',false,now() - interval '5 days'),
 ('00000000-0000-4000-8000-0000000007a1','new_follower','00000000-0000-4000-8000-0000000007a2',false,now() - interval '31 days');

select purge_old_activity();

select is((select count(*) from forge_runs where id = 900004),0::bigint,'runs older than 180 days leave the log');
select is((select count(*) from forge_runs where id in (900001,900002,900003)),3::bigint,'recent runs stay');
delete from community_stats_cache;
select is((select forge_runs_count from get_community_stats()),4::bigint,'purging the log does not lower the all-time count');
select is((select count(*) from notifications where user_id = '00000000-0000-4000-8000-0000000007a1'),1::bigint,
  'read and month-old notifications are swept, a recent unread one stays');

select is(has_table_privilege('anon','public.forge_run_days','select'),false,'visitors cannot read the counters directly');
select is(has_function_privilege('anon','public.purge_old_activity()','execute'),false,'visitors cannot run the sweep');

select * from finish();
rollback;
