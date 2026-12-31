-- LOCAL Supabase only. Several custom ranks per player: assigning one leaves
-- the others alone, assigning the same one again replaces it, and cancelling a
-- replacement that has not started gives the rank back as it was.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000000400','cr-admin@test.invalid','{"username":"cr_admin"}'),
 ('00000000-0000-4000-8000-000000000401','cr-player@test.invalid','{"username":"cr_player"}');
update profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000400';
insert into custom_rank_definitions (id,slug,name,icon,color,sort_order) values
 ('00000000-0000-4000-8000-000000000410','cr-owner','CR Owner','crown','#C9A24B',1),
 ('00000000-0000-4000-8000-000000000411','cr-tuber','CR Tuber','camera','#C9A24B',2);
insert into custom_rank_benefits (rank_id,benefit_key,benefit_value) values
 ('00000000-0000-4000-8000-000000000410','build_limit','200');

create function pg_temp.assign(p_slug text, p_starts timestamptz, p_expires timestamptz default null) returns uuid language sql as $$
  select public.admin_assign_custom_rank('00000000-0000-4000-8000-000000000401',
    (select id from public.custom_rank_definitions where slug = p_slug), p_starts, p_expires, '') $$;
create function pg_temp.badges() returns text[] language sql as $$
  select coalesce(array_agg(rank_name), '{}') from public.get_public_custom_ranks('00000000-0000-4000-8000-000000000401') $$;
create function pg_temp.ends(p_id uuid) returns timestamptz language sql as $$
  select revoked_at from public.custom_rank_assignments where id = p_id $$;
create temporary table a (k text primary key, id uuid);
grant all on a to authenticated;
create function pg_temp.a(p_k text) returns uuid language sql as $$ select id from pg_temp.a where k = p_k $$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000401","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000401',true);
select throws_ok($$ select pg_temp.assign('cr-owner', now()) $$, '42501', 'admin_required', 'a player cannot assign ranks');

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000400","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000400',true);

-- Two different ranks.
insert into a values ('owner', pg_temp.assign('cr-owner', now()));
insert into a values ('tuber', pg_temp.assign('cr-tuber', now()));
select is(pg_temp.badges(), array['CR Owner','CR Tuber'], 'a second rank keeps the first');
select is(pg_temp.ends(pg_temp.a('owner')), null::timestamptz, 'the first assignment has no end date');
reset role;
select is((build_quota_for('00000000-0000-4000-8000-000000000401')->>'base_limit')::int, 200, 'and its build limit stays');
set local role authenticated;
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('tuber')) $$, 'one of the two can be revoked');
select is(pg_temp.badges(), array['CR Owner'], 'leaving the other in place');

-- A different rank scheduled, then cancelled.
insert into a values ('tuber2', pg_temp.assign('cr-tuber', now() + interval '6 days'));
select is(pg_temp.ends(pg_temp.a('owner')), null::timestamptz, 'scheduling another rank does not end the current one');
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('tuber2')) $$, 'a scheduled rank can be cancelled');
select is(pg_temp.badges(), array['CR Owner'], 'the current rank goes on');

-- The same rank again: replaced now.
insert into a values ('owner2', pg_temp.assign('cr-owner', now(), now() + interval '30 days'));
select is(pg_temp.badges(), array['CR Owner'], 'assigning the same rank again replaces it, no double badge');
select ok(pg_temp.ends(pg_temp.a('owner')) <= now(), 'the previous assignment is history');
select throws_ok($$ insert into public.custom_rank_assignments (user_id, rank_id) values ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000410') $$,
  '42501', null, 'admins write assignments through the functions only');

-- Scheduled replacement of the same rank, then cancelled.
insert into a values ('owner3', pg_temp.assign('cr-owner', now() + interval '5 days'));
select is(pg_temp.ends(pg_temp.a('owner2')), now() + interval '5 days', 'the current one ends when the replacement starts');
select is(pg_temp.badges(), array['CR Owner'], 'and is active until then');
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('owner3')) $$, 'the replacement is cancelled');
select is(pg_temp.ends(pg_temp.a('owner2')), null::timestamptz, 'the current one goes on');
select is((select expires_at from public.custom_rank_assignments where id = pg_temp.a('owner2')), now() + interval '30 days', 'with its own expiry');
select throws_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('owner3')) $$, 'P0002', 'assignment_not_revocable', 'a cancelled one cannot be cancelled twice');

-- Two scheduled replacements in a row: cancelling the first joins the rest.
insert into a values ('owner4', pg_temp.assign('cr-owner', now() + interval '5 days'));
insert into a values ('owner5', pg_temp.assign('cr-owner', now() + interval '10 days'));
select is(pg_temp.ends(pg_temp.a('owner4')), now() + interval '10 days', 'the first replacement ends at the second');
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('owner4')) $$, 'the first replacement is cancelled');
select is(pg_temp.ends(pg_temp.a('owner2')), now() + interval '10 days', 'the current one now lasts until the second');
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('owner5')) $$, 'the second is cancelled too');
select is(pg_temp.ends(pg_temp.a('owner2')), null::timestamptz, 'and nothing ends the current one');

-- An earlier replacement drops the one already scheduled.
insert into a values ('owner6', pg_temp.assign('cr-owner', now() + interval '5 days'));
insert into a values ('owner7', pg_temp.assign('cr-owner', now() + interval '3 days'));
select is(pg_temp.ends(pg_temp.a('owner2')), now() + interval '3 days', 'the current one ends at the earlier replacement');
select ok((select revoked_at <= starts_at from public.custom_rank_assignments where id = pg_temp.a('owner6')), 'the later one never starts');
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('owner7')) $$, 'the earlier replacement is cancelled');
select is(pg_temp.ends(pg_temp.a('owner2')), null::timestamptz, 'the current one goes on');

-- Replacing it right now while a replacement is scheduled leaves nothing behind.
insert into a values ('owner8', pg_temp.assign('cr-owner', now() + interval '5 days'));
insert into a values ('owner9', pg_temp.assign('cr-owner', now()));
select is((select count(*)::int from public.custom_rank_assignments where user_id = '00000000-0000-4000-8000-000000000401'
            and (revoked_at is null or revoked_at > now())), 1, 'only the new assignment is left');
select is(pg_temp.ends(pg_temp.a('owner9')), null::timestamptz, 'without an end date');

-- A revocation is final, whatever was scheduled after it.
insert into a values ('owner10', pg_temp.assign('cr-owner', now() + interval '5 days'));
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('owner9')) $$, 'the current one is revoked');
select lives_ok($$ select public.admin_revoke_custom_rank(pg_temp.a('owner10')) $$, 'and so is its replacement');
select is(pg_temp.badges(), '{}'::text[], 'the player has no rank left');
select ok(pg_temp.ends(pg_temp.a('owner9')) <= now(), 'the revoked one did not come back');
reset role;

select throws_ok($$ insert into custom_rank_assignments (user_id, rank_id) values
  ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000411'),
  ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000411') $$, '23505', null,
  'a player never has the same rank open twice');

select * from finish();
rollback;
