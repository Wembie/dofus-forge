-- "Days active this week" on the community board counted the current login
-- streak, so one missed day erased the earlier days of the week: Monday to
-- Friday plus Sunday scored 1 instead of 6. profiles now keeps the days the
-- player really signed in during the current UTC week.
--
-- Only bump_login_streak() moves the two columns, once per UTC day; direct
-- client writes are reverted like the streak ones.
begin;

alter table public.profiles add column if not exists active_week date;
alter table public.profiles add column if not exists active_week_days smallint not null default 0;

-- The days already signed in this week are only known through the streak: start
-- from what the board shows today, so nobody loses points when this is applied.
update public.profiles p
   set active_week = w.week_start,
       active_week_days = least(p.login_streak_current, p.last_active_date - w.week_start + 1, 7)
  from (select (date_trunc('week', now() at time zone 'utc'))::date as week_start) w
 where p.last_active_date >= w.week_start and p.active_week is distinct from w.week_start;

create or replace function public.protect_profile_system_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if pg_trigger_depth() <= 1 and current_user in ('anon', 'authenticated') then
    NEW.role                  := OLD.role;
    NEW.followers_count       := OLD.followers_count;
    NEW.following_count       := OLD.following_count;
    NEW.builds_count          := OLD.builds_count;
    NEW.login_streak_current  := OLD.login_streak_current;
    NEW.login_streak_best     := OLD.login_streak_best;
    NEW.last_active_date      := OLD.last_active_date;
    NEW.active_week           := OLD.active_week;
    NEW.active_week_days      := OLD.active_week_days;
  end if;
  return NEW;
end;
$$;

-- Same as 20261127000000_streak_and_activity_rewards.sql, plus the week's days.
create or replace function public.bump_login_streak() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid       uuid := auth.uid();
  v_last      date;
  v_current   int;
  v_best      int;
  v_week      date;
  v_week_days int;
  v_today     date := (now() at time zone 'utc')::date;
  v_this_week date := (date_trunc('week', now() at time zone 'utc'))::date;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select last_active_date, login_streak_current, login_streak_best, active_week, active_week_days
    into v_last, v_current, v_best, v_week, v_week_days
    from public.profiles where id = v_uid for update;

  if v_last is null or v_last < v_today - 1 then
    v_current := 1;
  elsif v_last = v_today - 1 then
    v_current := v_current + 1;
  end if; -- v_last = v_today: already bumped, v_current unchanged

  v_best := greatest(v_best, v_current);

  if v_week is distinct from v_this_week then
    v_week_days := 1;
  elsif v_last is distinct from v_today then
    v_week_days := least(v_week_days + 1, 7);
  end if;

  update public.profiles set
    last_active_date = v_today,
    login_streak_current = v_current,
    login_streak_best = v_best,
    active_week = v_this_week,
    active_week_days = v_week_days
  where id = v_uid;

  return jsonb_build_object('current', v_current, 'best', v_best);
end; $$;
revoke all on function public.bump_login_streak() from public, anon;
grant execute on function public.bump_login_streak() to authenticated;

-- Same as 20261227030000_public_builds_only_score.sql, with the real days.
create or replace function public.community_week_payload()
returns jsonb language sql stable security definer set search_path = public as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'utc'))::date as week_start,
           date_trunc('week', now() at time zone 'utc') at time zone 'utc' as since,
           (now() at time zone 'utc')::date as today
  ),
  pub as (
    select b.id, b.user_id, coalesce(b.public_since, b.created_at) as public_since
      from builds b where b.visibility = 'public' and not b.moderation_hidden
  ),
  acts as (
    select p.user_id, 'view' as kind, w.public_views::numeric as pts
      from build_view_weeks w join pub p on p.id = w.build_id cross join bounds
     where w.week_start = bounds.week_start and w.public_views > 0
    union all
    select p.user_id, 'like', 3
      from build_likes l join pub p on p.id = l.build_id cross join bounds
     where l.created_at >= bounds.since and l.created_at >= p.public_since and l.user_id <> p.user_id
    union all
    select p.user_id, 'rating', 1
      from build_ratings r join pub p on p.id = r.build_id cross join bounds
     where r.created_at >= bounds.since and r.created_at >= p.public_since and r.user_id <> p.user_id
    union all
    select c.owner_id, 'comment', 2
      from (select distinct p.user_id as owner_id, c.build_id, c.user_id
              from build_comments c join pub p on p.id = c.build_id cross join bounds
             where c.created_at >= bounds.since and c.created_at >= p.public_since
               and c.deleted_at is null and c.user_id <> p.user_id) c
    union all
    select f.owner_id, 'remix', 5
      from (select distinct p.user_id as owner_id, f.fork_of, f.user_id
              from builds f join pub p on p.id = f.fork_of cross join bounds
             where f.visibility = 'public' and not f.moderation_hidden
               and f.public_since >= bounds.since and f.public_since >= p.public_since
               and f.user_id <> p.user_id) f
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
           case when pr.active_week = bounds.week_start then pr.active_week_days else 0 end as active_days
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

select public.refresh_community_week();

commit;
