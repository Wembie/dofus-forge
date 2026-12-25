-- M196 follow-up (user decisions, 2026-12-25):
--   * A rating is worth 1 point, whatever its stars.
--     20261225010000_community_week.sql weighted it by the stars (5 stars = 5);
--     everything else in the board stays the same.
--   * Admins take part in both boards like everyone else: their streaks and
--     the interactions on their builds are just as real.
--   * Players directory: every player, 24 per page, sorted by public builds,
--     current streak, newest or name. One aggregate over public builds and
--     one page of profiles per call; no stored state.
begin;

create or replace function public.community_week_payload()
returns jsonb language sql stable security definer set search_path = public as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'utc'))::date as week_start,
           date_trunc('week', now() at time zone 'utc') at time zone 'utc' as since,
           (now() at time zone 'utc')::date as today
  ),
  pub as (
    select b.id, b.user_id from builds b where b.visibility = 'public' and not b.moderation_hidden
  ),
  acts as (
    select p.user_id, 'view' as kind, w.views::numeric as pts
      from build_view_weeks w join pub p on p.id = w.build_id cross join bounds
     where w.week_start = bounds.week_start
    union all
    select p.user_id, 'like', 3
      from build_likes l join pub p on p.id = l.build_id cross join bounds
     where l.created_at >= bounds.since and l.user_id <> p.user_id
    union all
    select p.user_id, 'rating', 1
      from build_ratings r join pub p on p.id = r.build_id cross join bounds
     where r.created_at >= bounds.since and r.user_id <> p.user_id
    union all
    select p.user_id, 'comment', 2
      from (select distinct c.build_id, c.user_id from build_comments c cross join bounds
             where c.created_at >= bounds.since and c.deleted_at is null) c
      join pub p on p.id = c.build_id
     where c.user_id <> p.user_id
    union all
    select p.user_id, 'remix', 5
      from (select distinct f.fork_of, f.user_id from builds f cross join bounds
             where f.fork_of is not null and f.created_at >= bounds.since) f
      join pub p on p.id = f.fork_of
     where f.user_id <> p.user_id
  ),
  sums as (
    select user_id,
           coalesce(sum(pts) filter (where kind = 'view'), 0)::int  as views,
           count(*) filter (where kind = 'like')                    as likes,
           count(*) filter (where kind = 'rating')                  as ratings,
           coalesce(sum(pts) filter (where kind = 'rating'), 0)::int as rating_points,
           count(*) filter (where kind = 'comment')                 as comments,
           count(*) filter (where kind = 'remix')                   as remixes,
           sum(pts)::int                                            as earned
      from acts group by user_id
  ),
  creators as (
    select pr, s.*,
           case when pr.last_active_date >= bounds.week_start
                then least(pr.login_streak_current, pr.last_active_date - bounds.week_start + 1, 7) else 0 end as active_days
      from sums s join profiles pr on pr.id = s.user_id cross join bounds
     where s.earned > 0
  ),
  top_creators as (
    select c.*, c.earned + c.active_days as score from creators c
     order by c.earned + c.active_days desc, (c.pr).username limit 25
  ),
  top_streaks as (
    select pr from profiles pr cross join bounds
     where pr.login_streak_current > 0 and pr.last_active_date >= bounds.today - 1
     order by pr.login_streak_current desc, pr.login_streak_best desc, pr.username limit 25
  )
  select jsonb_build_object(
    'week_start', (select week_start from bounds),
    'generated_at', now(),
    'creators', coalesce((select jsonb_agg(community_member_json(t.pr) || jsonb_build_object(
        'score', t.score, 'views', t.views, 'likes', t.likes, 'ratings', t.ratings,
        'rating_points', t.rating_points, 'comments', t.comments, 'remixes', t.remixes,
        'active_days', t.active_days) order by t.score desc, (t.pr).username) from top_creators t), '[]'::jsonb),
    'streaks', coalesce((select jsonb_agg(community_member_json(t.pr)
        order by (t.pr).login_streak_current desc, (t.pr).login_streak_best desc, (t.pr).username) from top_streaks t), '[]'::jsonb)
  )
$$;
revoke all on function public.community_week_payload() from public, anon, authenticated;

create index if not exists idx_profiles_created on public.profiles(created_at desc);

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
        'likes', pg.likes, 'joined', (pg.p).created_at) order by pg.n) from page pg), '[]'::jsonb)
  )
$$;
revoke all on function public.list_community_profiles(text, int) from public;
grant execute on function public.list_community_profiles(text, int) to anon, authenticated;

select public.refresh_community_week();

notify pgrst, 'reload schema';
commit;
