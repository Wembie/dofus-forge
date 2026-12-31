-- LOCAL Supabase only. Explore's search finds builds whose name has
-- punctuation inside a word. The queries are the ones fetchPublicBuilds sends:
-- word prefixes joined with &, the parts of one typed word with <->.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000000440','bs-author@test.invalid','{"username":"bs_author"}');
insert into builds (user_id,name,description,game_version,class_slug,visibility,snapshot) values
 ('00000000-0000-4000-8000-000000000440','Zqiop Strength 12/6/3',null,'3.8.0.0','iop','public','{"v":1}'),
 ('00000000-0000-4000-8000-000000000440','Zqcra Chance-Agility 11/6/6 · Lvl 150',null,'3.8.0.0','cra','public','{"v":1}'),
 ('00000000-0000-4000-8000-000000000440','Zqsac d''Ogrest','rapière/tank, v1.2 (PA/PM)','3.8.0.0','sacrier','public','{"v":1}');

create function pg_temp.found(q text) returns text[] language sql as $$
  select coalesce(array_agg(split_part(name, ' ', 1) order by name collate "C"), '{}') from public.builds
   where user_id = '00000000-0000-4000-8000-000000000440' and search_vector @@ to_tsquery('simple', q) $$;

select is(pg_temp.found('Zqiop:* & Strength:* & 12:* <-> 6:* <-> 3:*'), array['Zqiop'], 'the default name finds its build');
select is(pg_temp.found('Zqcra:* & Chance:* <-> Agility:* & 11:* <-> 6:* <-> 6:* & Lvl:* & 150:*'), array['Zqcra'], 'also with two characteristics and a level');
select is(pg_temp.found('6:* <-> 3:*'), array['Zqiop'], 'the end of the numbers is found');
select is(pg_temp.found('12:* <-> 3:* <-> 6:*'), '{}'::text[], 'the same numbers in another order are not');
select is(pg_temp.found('Agil:*'), array['Zqcra'], 'the second half of a hyphenated word is found');
select is(pg_temp.found('d:* <-> Ogrest:*'), array['Zqsac'], 'an apostrophe is a separator');
select is(pg_temp.found('tank:*'), array['Zqsac'], 'so is a slash, in descriptions too');
select is(pg_temp.found('PM:*'), array['Zqsac'], 'both sides of PA/PM are found');
select is(pg_temp.found('v1:* <-> 2:*'), array['Zqsac'], 'and version numbers');
select is(pg_temp.found('Zq:*'), array['Zqcra','Zqiop','Zqsac'], 'a prefix still finds every match while typing');
select is(pg_temp.found('rapi:*'), array['Zqsac'], 'letters with accents are untouched');
update builds set name = 'Zqnew full-agi' where user_id = '00000000-0000-4000-8000-000000000440' and class_slug = 'iop';
select is(pg_temp.found('full:* <-> agi:*'), array['Zqnew'], 'a renamed build is indexed under its new name');
select has_index('public', 'builds', 'idx_builds_search', 'the search is indexed');

select * from finish();
rollback;
