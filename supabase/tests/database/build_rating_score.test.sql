-- LOCAL Supabase only. Top rated (0.4.66): rating_score weighs the average by
-- how many players rated, so one 5-star vote no longer beats many near-5 votes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id,email,raw_user_meta_data)
select ('00000000-0000-4000-8000-0000000001' || lpad(n::text,2,'0'))::uuid,
       'rs-' || n || '@test.invalid',
       jsonb_build_object('username','rs_user_' || n)
  from generate_series(0,6) n;

insert into builds (id,user_id,name,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-0000000002a1','00000000-0000-4000-8000-000000000100','One vote','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000002a2','00000000-0000-4000-8000-000000000100','Many votes','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000002a3','00000000-0000-4000-8000-000000000100','Two votes','3.7.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-0000000002a4','00000000-0000-4000-8000-000000000100','Unrated','3.7.0.0','cra','public','{"v":1}');

-- One vote of 5; six votes (five 5s and a 4); two votes of 5.
insert into build_ratings (build_id,user_id,rating) values
 ('00000000-0000-4000-8000-0000000002a1','00000000-0000-4000-8000-000000000101',5);
insert into build_ratings (build_id,user_id,rating)
select '00000000-0000-4000-8000-0000000002a2',
       ('00000000-0000-4000-8000-0000000001' || lpad(n::text,2,'0'))::uuid,
       case when n = 6 then 4 else 5 end
  from generate_series(1,6) n;
insert into build_ratings (build_id,user_id,rating) values
 ('00000000-0000-4000-8000-0000000002a3','00000000-0000-4000-8000-000000000101',5),
 ('00000000-0000-4000-8000-0000000002a3','00000000-0000-4000-8000-000000000102',5);

select is((select rating_score from builds where id = '00000000-0000-4000-8000-0000000002a1'),
  3.3333::numeric(5,4), 'one 5-star vote scores (5 + 5 x 3) / 6');
select is((select rating_score from builds where id = '00000000-0000-4000-8000-0000000002a2'),
  round((4.83 * 6 + 15) / 11, 4)::numeric(5,4), 'six votes averaging 4.83 score near 4');
select is((select rating_score from builds where id = '00000000-0000-4000-8000-0000000002a4'),
  0::numeric(5,4), 'an unrated build scores 0');

select results_eq(
  $$select name from builds
     where user_id = '00000000-0000-4000-8000-000000000100' and visibility = 'public'
     order by rating_score desc, rating_count desc, id$$,
  array['Many votes','Two votes','One vote','Unrated'],
  'top rated: many near-5 votes, then two 5s, then one 5, unrated last');

delete from build_ratings
 where build_id = '00000000-0000-4000-8000-0000000002a3'
   and user_id = '00000000-0000-4000-8000-000000000102';
select is((select rating_score from builds where id = '00000000-0000-4000-8000-0000000002a3'),
  3.3333::numeric(5,4), 'the score follows the ratings when one is removed');
select results_eq(
  $$select name from builds
     where id in ('00000000-0000-4000-8000-0000000002a1','00000000-0000-4000-8000-0000000002a3')
     order by rating_score desc, rating_count desc, id$$,
  array['One vote','Two votes'],
  'equal scores fall back to a stable id order');

select throws_ok(
  $$update builds set rating_score = 5 where id = '00000000-0000-4000-8000-0000000002a1'$$,
  '428C9', null, 'nobody can write rating_score: it is generated');

select has_index('public','builds','idx_builds_public_rating_score','public top-rated index exists');
select has_index('public','builds','idx_builds_class_rating_score','per-class top-rated index exists');
select hasnt_index('public','builds','idx_builds_public_rating','the old average-only index is gone');

select * from finish();
rollback;
