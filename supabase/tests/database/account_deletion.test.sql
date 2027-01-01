-- LOCAL Supabase only. Deleting an account that has builds, a pin, feedback on
-- other builds and reviewed reports: everything of its own goes, and what
-- belongs to other players stays in a sane state.
--
-- Supabase Auth deletes with search_path = auth and a role that owns nothing in
-- public, so the delete runs with an empty search_path and the triggers it
-- fires are checked for security definer.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003a0','ad-leaver@test.invalid','{"username":"ad_leaver"}'),
 ('00000000-0000-4000-8000-0000000003a1','ad-stays@test.invalid','{"username":"ad_stays"}'),
 ('00000000-0000-4000-8000-0000000003a2','ad-empty@test.invalid','{"username":"ad_empty"}');
update profiles set role = 'moderator' where id = '00000000-0000-4000-8000-0000000003a0';

insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000003b0','00000000-0000-4000-8000-0000000003a0','Leaver public','3.8.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000003b1','00000000-0000-4000-8000-0000000003a0','Leaver private','3.8.0.0','cra','private','{"v":1}'),
 ('00000000-0000-4000-8000-0000000003b2','00000000-0000-4000-8000-0000000003a1','Stays public','3.8.0.0','iop','public','{"v":1}');
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,fork_of) values
 ('00000000-0000-4000-8000-0000000003b3','00000000-0000-4000-8000-0000000003a1','Stays remix','3.8.0.0','cra','public','{"v":1}','00000000-0000-4000-8000-0000000003b0');
update profiles set pinned_build_id = '00000000-0000-4000-8000-0000000003b0' where id = '00000000-0000-4000-8000-0000000003a0';

insert into follows (follower_id,following_id) values
 ('00000000-0000-4000-8000-0000000003a0','00000000-0000-4000-8000-0000000003a1'),
 ('00000000-0000-4000-8000-0000000003a1','00000000-0000-4000-8000-0000000003a0');
insert into build_likes (user_id,build_id) values ('00000000-0000-4000-8000-0000000003a0','00000000-0000-4000-8000-0000000003b2');
insert into build_bookmarks (user_id,build_id) values ('00000000-0000-4000-8000-0000000003a0','00000000-0000-4000-8000-0000000003b2');
insert into build_ratings (user_id,build_id,rating) values ('00000000-0000-4000-8000-0000000003a0','00000000-0000-4000-8000-0000000003b2',5);
insert into build_comments (id,build_id,user_id,content) values
 ('00000000-0000-4000-8000-0000000003c0','00000000-0000-4000-8000-0000000003b2','00000000-0000-4000-8000-0000000003a0','from the leaver'),
 ('00000000-0000-4000-8000-0000000003c1','00000000-0000-4000-8000-0000000003b2','00000000-0000-4000-8000-0000000003a1','from the owner');
insert into build_reports (id,reporter_id,build_id,reason) values
 ('00000000-0000-4000-8000-0000000003d0','00000000-0000-4000-8000-0000000003a2','00000000-0000-4000-8000-0000000003b2','spam');
insert into comment_reports (id,reporter_id,comment_id,reason) values
 ('00000000-0000-4000-8000-0000000003d1','00000000-0000-4000-8000-0000000003a2','00000000-0000-4000-8000-0000000003c1','spam');
update build_reports set status = 'reviewed', reviewed_by = '00000000-0000-4000-8000-0000000003a0', reviewed_at = now()
 where id = '00000000-0000-4000-8000-0000000003d0';
update comment_reports set status = 'dismissed', reviewed_by = '00000000-0000-4000-8000-0000000003a0', reviewed_at = now()
 where id = '00000000-0000-4000-8000-0000000003d1';

update builds set updated_at = now() - interval '2 days' where id = '00000000-0000-4000-8000-0000000003b3';
create temporary table remix_before as
  select updated_at, public_since from builds where id = '00000000-0000-4000-8000-0000000003b3';

select is((select builds_count from profiles where id = '00000000-0000-4000-8000-0000000003a0'), 2, 'the account has builds');
select is_empty($$
  select t.tgname from pg_catalog.pg_trigger t join pg_catalog.pg_proc p on p.oid = t.tgfoid
   where not t.tgisinternal and (t.tgtype & 8) = 8
     and t.tgrelid in (select c.oid from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace)
     and not (p.prosecdef and exists (select 1 from unnest(p.proconfig) s where s like 'search_path=%')) $$,
  'every trigger a deletion fires is security definer with a fixed search_path');
select is_empty($$
  select conname from pg_catalog.pg_constraint
   where contype = 'f' and confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
     and connamespace = 'public'::regnamespace and confdeltype not in ('c', 'n') $$,
  'no reference to an account blocks its deletion');

create function pg_temp.delete_account(p_id uuid) returns void language sql set search_path = '' as
  $$ delete from auth.users where id = p_id $$;
select lives_ok($$ select pg_temp.delete_account('00000000-0000-4000-8000-0000000003a0') $$,
  'an account with builds and reviewed reports can be deleted');

select is((select count(*)::int from profiles where id = '00000000-0000-4000-8000-0000000003a0'), 0, 'its profile is gone');
select is((select count(*)::int from builds where user_id = '00000000-0000-4000-8000-0000000003a0'), 0, 'its builds are gone, private ones too');
select is((select count(*)::int from build_comments where build_id = '00000000-0000-4000-8000-0000000003b2'), 1, 'only its own comments are gone');

select is((select fork_of from builds where id = '00000000-0000-4000-8000-0000000003b3'), null::uuid, 'a remix by another player stays, without its original');
select is((select visibility::text from builds where id = '00000000-0000-4000-8000-0000000003b3'), 'public', 'that remix stays public');
select results_eq($$ select updated_at, public_since from public.builds where id = '00000000-0000-4000-8000-0000000003b3' $$,
  $$ select updated_at, public_since from remix_before $$, 'losing the original is not an edit nor a new publication');
select is((select count(*)::int from build_snapshots where build_id = '00000000-0000-4000-8000-0000000003b3'), 0, 'nor an entry in its history');

select results_eq($$ select status::text, reviewed_by, reviewed_at is not null from public.build_reports where id = '00000000-0000-4000-8000-0000000003d0' $$,
  $$ values ('reviewed', null::uuid, true) $$, 'a build report it reviewed stays reviewed, without the reviewer');
select results_eq($$ select status::text, reviewed_by, reviewed_at is not null from public.comment_reports where id = '00000000-0000-4000-8000-0000000003d1' $$,
  $$ values ('dismissed', null::uuid, true) $$, 'a comment report it reviewed stays dismissed, without the reviewer');

select results_eq($$ select like_count, bookmark_count, rating_count, comment_count from public.builds where id = '00000000-0000-4000-8000-0000000003b2' $$,
  $$ values (0, 0, 0, 1) $$, 'the counters of the builds it reacted to are corrected');
select results_eq($$ select followers_count, following_count, builds_count from public.profiles where id = '00000000-0000-4000-8000-0000000003a1' $$,
  $$ values (0, 0, 2) $$, 'so are the follow counts, and other build counts do not move');

select lives_ok($$ delete from public.builds where id = '00000000-0000-4000-8000-0000000003b3' $$, 'a build can still be deleted on its own');
select is((select builds_count from profiles where id = '00000000-0000-4000-8000-0000000003a1'), 1, 'and lowers its owner''s count');
select lives_ok($$ select pg_temp.delete_account('00000000-0000-4000-8000-0000000003a2') $$, 'an account without builds can be deleted too');

select * from finish();
rollback;
