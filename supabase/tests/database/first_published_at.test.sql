-- LOCAL Supabase only. A build's publication date is set the first time it
-- becomes public, never moves again, and its owner cannot choose it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000000420','fp-author@test.invalid','{"username":"fp_author"}');

create function pg_temp.published(p uuid) returns timestamptz language sql as $$ select first_published_at from public.builds where id = p $$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000420","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000420',true);
insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot,first_published_at) values
 ('00000000-0000-4000-8000-000000000430','00000000-0000-4000-8000-000000000420','Draft','3.8.0.0','cra','private','{"v":1}','2099-01-01'),
 ('00000000-0000-4000-8000-000000000431','00000000-0000-4000-8000-000000000420','Direct','3.8.0.0','cra','public','{"v":1}','2099-01-01');
reset role;
select is(pg_temp.published('00000000-0000-4000-8000-000000000430'), null::timestamptz, 'a private build has no publication date');
select is(pg_temp.published('00000000-0000-4000-8000-000000000431'), now(), 'a build published directly takes the moment it is saved, not one the client sends');

-- The draft is three weeks old, the other build a week old.
update builds set created_at = now() - interval '21 days' where id = '00000000-0000-4000-8000-000000000430';
alter table builds disable trigger track_build_public_since;
update builds set created_at = now() - interval '7 days', public_since = now() - interval '7 days', first_published_at = now() - interval '7 days'
 where id = '00000000-0000-4000-8000-000000000431';
alter table builds enable trigger track_build_public_since;

set local role authenticated;
select throws_ok($$ update public.builds set first_published_at = now() where id = '00000000-0000-4000-8000-000000000431' $$, '42501', null, 'the owner cannot move the date');
select lives_ok($$ update public.builds set visibility = 'unlisted' where id = '00000000-0000-4000-8000-000000000430' $$, 'the draft is shared by link');
select is(pg_temp.published('00000000-0000-4000-8000-000000000430'), null::timestamptz, 'which is not publishing it');
select lives_ok($$ update public.builds set visibility = 'public' where id = '00000000-0000-4000-8000-000000000430' $$, 'the draft is published');
reset role;
select ok(pg_temp.published('00000000-0000-4000-8000-000000000430') >= now(), 'and dated the day it was published');
select results_eq($$ select name from public.builds where user_id = '00000000-0000-4000-8000-000000000420' and visibility = 'public' order by first_published_at desc $$,
  array['Draft','Direct'], 'so it is listed first');

select set_config('test.first', pg_temp.published('00000000-0000-4000-8000-000000000431')::text, true);
set local role authenticated;
update public.builds set visibility = 'private' where id = '00000000-0000-4000-8000-000000000431';
select is(pg_temp.published('00000000-0000-4000-8000-000000000431'), current_setting('test.first')::timestamptz, 'making it private keeps the date');
update public.builds set visibility = 'public' where id = '00000000-0000-4000-8000-000000000431';
reset role;
select is(pg_temp.published('00000000-0000-4000-8000-000000000431'), current_setting('test.first')::timestamptz, 'publishing it again does not bump it');
select ok((select public_since >= now() from builds where id = '00000000-0000-4000-8000-000000000431'), 'while its points still start from the new publication');

update builds set moderation_hidden = true where id = '00000000-0000-4000-8000-000000000431';
update builds set moderation_hidden = false where id = '00000000-0000-4000-8000-000000000431';
select is(pg_temp.published('00000000-0000-4000-8000-000000000431'), current_setting('test.first')::timestamptz, 'nor does moderation hiding and restoring it');

select has_index('public','builds','idx_builds_public_first_published','recent builds are indexed');
select has_index('public','builds','idx_builds_class_first_published','per class');
select has_index('public','builds','idx_builds_language_first_published','per language');
select has_index('public','builds','idx_builds_user_first_published','and per creator');

select * from finish();
rollback;
