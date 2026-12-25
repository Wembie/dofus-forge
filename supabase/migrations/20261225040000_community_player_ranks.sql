-- Players directory: public custom ranks on each card (0.4.66).
--
-- list_community_profiles adds 'ranks' to each of the (at most 24) players
-- of a page: the same public, active, unexpired ranks a profile shows
-- (get_public_custom_ranks, indexed by user_id), in their display order.
-- Internal notes, assignment dates and hidden ranks are never included.
begin;

create or replace function public.list_community_profiles(p_sort text default 'builds', p_page int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  with stats as (
    select b.user_id, count(*) as builds, coalesce(sum(b.like_count), 0) as likes
      from builds b where b.visibility = 'public' and not b.moderation_hidden
     group by b.user_id
  ),
  rows as (
    select p, coalesce(s.builds, 0) as builds, coalesce(s.likes, 0) as likes,
           case when p.last_active_date >= (now() at time zone 'utc')::date - 1 then p.login_streak_current else 0 end as streak
      from profiles p left join stats s on s.user_id = p.id
  ),
  ranked as (
    select r.*, row_number() over (order by
       case when p_sort = 'streak' then r.streak end desc nulls last,
       case when p_sort = 'newest' then (r.p).created_at end desc nulls last,
       case when p_sort = 'name' then (r.p).username end asc,
       case when p_sort not in ('streak', 'newest', 'name') then r.builds end desc nulls last,
       r.likes desc, (r.p).username) as n
      from rows r
  ),
  page as (
    select * from ranked
     where n > greatest(least(coalesce(p_page, 0), 1000), 0) * 24
     order by n limit 24
  )
  select jsonb_build_object(
    'total', (select count(*) from profiles),
    'players', coalesce((select jsonb_agg(community_member_json(pg.p) || jsonb_build_object(
        'likes', pg.likes, 'joined', (pg.p).created_at,
        'ranks', coalesce((select jsonb_agg(to_jsonb(r)) from get_public_custom_ranks((pg.p).id) r), '[]'::jsonb))
        order by pg.n) from page pg), '[]'::jsonb)
  )
$$;
revoke all on function public.list_community_profiles(text, int) from public;
grant execute on function public.list_community_profiles(text, int) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
