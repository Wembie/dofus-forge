-- Forge run counters and activity retention (0.4.68).
--
-- forge_runs kept one row per Forger run forever, signed-out runs included:
-- the only table that grew with use rather than with content. The owner only
-- needs how many times the Forger was used (and finished), so:
--   * forge_run_days keeps one row per UTC day with the counts, kept up by
--     triggers on forge_runs (one upsert per start and per finish; a row per
--     day spreads the lock instead of every run updating one hot row);
--   * it is backfilled from every run already logged, so nothing is lost;
--   * the detailed log is kept 180 days: admin insights compare up to 90 days
--     with the 90 before, and start_forge_run/finish_forge_run only look at
--     the last day;
--   * community stats and admin insights read the all-time totals from the
--     daily counters, so purging the log does not lower them.
-- notifications are swept daily too: read ones go, unread ones after 30 days.

begin;

create table if not exists public.forge_run_days (
  day      date primary key,
  runs     integer not null default 0,
  finished integer not null default 0,
  all_met  integer not null default 0
);
grant select, insert, update, delete on public.forge_run_days to service_role;
alter table public.forge_run_days enable row level security;
revoke all on public.forge_run_days from public, anon, authenticated;

-- Backfill from the log as it stands (rerunnable: it recounts each logged day).
insert into public.forge_run_days (day, runs, finished, all_met)
select (created_at at time zone 'utc')::date, count(*),
       count(*) filter (where finished), count(*) filter (where finished and all_met)
  from public.forge_runs
 group by 1
on conflict (day) do update
   set runs = excluded.runs, finished = excluded.finished, all_met = excluded.all_met;

create or replace function public.count_forge_run()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if TG_OP = 'INSERT' then
    insert into forge_run_days (day, runs) values ((NEW.created_at at time zone 'utc')::date, 1)
      on conflict (day) do update set runs = forge_run_days.runs + 1;
  elsif NEW.finished and not OLD.finished then
    insert into forge_run_days (day, finished, all_met)
    values ((OLD.created_at at time zone 'utc')::date, 1, case when NEW.all_met then 1 else 0 end)
      on conflict (day) do update
        set finished = forge_run_days.finished + 1,
            all_met  = forge_run_days.all_met + case when NEW.all_met then 1 else 0 end;
  end if;
  return NEW;
end;
$$;
revoke all on function public.count_forge_run() from public, anon, authenticated;

drop trigger if exists count_forge_run on public.forge_runs;
create trigger count_forge_run
  after insert or update of finished on public.forge_runs
  for each row execute procedure public.count_forge_run();

create or replace function public.purge_old_activity()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from forge_runs where created_at < now() - interval '180 days';
  delete from notifications where read or created_at < now() - interval '30 days';
end;
$$;
revoke all on function public.purge_old_activity() from public, anon, authenticated;

select cron.schedule('purge-old-activity', '23 4 * * *', 'select public.purge_old_activity()');

-- All-time Forger counts from the daily counters (the log only keeps 180 days).
create or replace function public.get_community_stats()
returns table(
  users_count          bigint,
  builds_count         bigint,
  public_builds_count  bigint,
  likes_count          bigint,
  views_count          bigint,
  builds_this_week     bigint,
  forge_runs_count     bigint,
  forge_finished_count bigint
)
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  select c.stats into v from community_stats_cache c where c.refreshed_at > now() - interval '5 minutes';
  if v is null then
    select to_jsonb(s) into v from (
      select
        (select count(*) from profiles)                                            as users_count,
        (select count(*) from builds)                                              as builds_count,
        (select count(*) from builds where visibility = 'public')                  as public_builds_count,
        (select count(*) from build_likes)                                         as likes_count,
        (select coalesce(sum(view_count), 0) from builds)                          as views_count,
        (select count(*) from builds where created_at >= now() - interval '7 days') as builds_this_week,
        (select coalesce(sum(runs), 0) from forge_run_days)                        as forge_runs_count,
        (select coalesce(sum(finished), 0) from forge_run_days)                    as forge_finished_count
    ) s;
    insert into community_stats_cache (id, stats, refreshed_at) values (true, v, now())
      on conflict (id) do update set stats = excluded.stats, refreshed_at = excluded.refreshed_at;
  end if;
  return query select
    (v->>'users_count')::bigint, (v->>'builds_count')::bigint, (v->>'public_builds_count')::bigint,
    (v->>'likes_count')::bigint, (v->>'views_count')::bigint, (v->>'builds_this_week')::bigint,
    (v->>'forge_runs_count')::bigint, (v->>'forge_finished_count')::bigint;
end; $$;
grant execute on function public.get_community_stats() to anon, authenticated;

create or replace function public.admin_site_insights(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public set jit = off as $$
declare
  v_days     int  := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_today    date := (now() at time zone 'utc')::date;
  v_start    date := v_today - (v_days - 1);
  v_prev     date := v_start - v_days;
  v_week     date := date_trunc('week', v_today::timestamp)::date;
  v_cohort   date := v_week - 49;
  v_lo       date := least(v_prev, v_cohort);
  v_start_ts timestamptz := v_start::timestamp at time zone 'utc';
  v_prev_ts  timestamptz := v_prev::timestamp at time zone 'utc';
  v_lo_ts    timestamptz := v_lo::timestamp at time zone 'utc';
  v_view_wk  date := date_trunc('week', v_start::timestamp)::date;
  v_result   jsonb;
begin
  perform require_cosmetic_admin();

  with
  ev as (
    select 'signups'::text as k, (created_at at time zone 'utc')::date as d from profiles where created_at >= v_prev_ts
    union all select 'builds', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts
    union all select 'public_builds', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts and visibility = 'public'
    union all select 'forks', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts and fork_of is not null
    union all select 'likes', (created_at at time zone 'utc')::date from build_likes where created_at >= v_prev_ts
    union all select 'ratings', (created_at at time zone 'utc')::date from build_ratings where created_at >= v_prev_ts
    union all select 'comments', (created_at at time zone 'utc')::date from build_comments where created_at >= v_prev_ts and deleted_at is null
    union all select 'follows', (created_at at time zone 'utc')::date from follows where created_at >= v_prev_ts
    union all select 'bookmarks', (created_at at time zone 'utc')::date from build_bookmarks where created_at >= v_prev_ts
    union all select 'forge_runs', (created_at at time zone 'utc')::date from forge_runs where created_at >= v_prev_ts
    union all select 'reports', (created_at at time zone 'utc')::date from build_reports where created_at >= v_prev_ts
    union all select 'reports', (created_at at time zone 'utc')::date from comment_reports where created_at >= v_prev_ts
  ),
  ev_day as (select k, d, count(*) as n from ev group by k, d),
  act as (
    select user_id, (created_at at time zone 'utc')::date as d from builds where created_at >= v_lo_ts
    union select b.user_id, (s.created_at at time zone 'utc')::date from build_snapshots s join builds b on b.id = s.build_id where s.created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_likes where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_ratings where created_at >= v_lo_ts
    union select user_id, (updated_at at time zone 'utc')::date from build_ratings where updated_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_comments where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_bookmarks where created_at >= v_lo_ts
    union select follower_id, (created_at at time zone 'utc')::date from follows where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from forge_runs where created_at >= v_lo_ts and user_id is not null
    union select user_id, (claimed_at at time zone 'utc')::date from cosmetic_claims where claimed_at >= v_lo_ts
  ),
  act_day as materialized (select d, count(distinct user_id) as n from act where d >= v_start group by d),
  feedback as (
    select b.id as build_id, b.user_id as owner_id, b.visibility, b.moderation_hidden, x.k, x.at
      from (
        select build_id, user_id, 'likes'::text as k, created_at as at from build_likes where created_at >= v_start_ts
        union all select build_id, user_id, 'ratings', created_at from build_ratings where created_at >= v_start_ts
        union all select build_id, user_id, 'comments', created_at from build_comments where created_at >= v_start_ts and deleted_at is null
      ) x join builds b on b.id = x.build_id
     where x.user_id <> b.user_id
  ),
  -- The stored counters only narrow the search; the exists checks leave out
  -- an owner's feedback on their own builds.
  fb_owner as (
    select distinct b.user_id as owner_id from builds b
     where b.visibility = 'public' and not b.moderation_hidden
       and ((b.like_count > 0 and exists (select 1 from build_likes l where l.build_id = b.id and l.user_id <> b.user_id))
        or (b.rating_count > 0 and exists (select 1 from build_ratings r where r.build_id = b.id and r.user_id <> b.user_id))
        or (b.comment_count > 0 and exists (select 1 from build_comments c where c.build_id = b.id and c.user_id <> b.user_id and c.deleted_at is null)))
  ),
  pub_owner as (select distinct user_id from builds where visibility = 'public' and not moderation_hidden),
  build_owner as (select distinct user_id from builds),
  cohort as (
    select p.id, date_trunc('week', p.created_at at time zone 'utc')::date as wk, (p.created_at at time zone 'utc')::date as joined,
           p.last_active_date
      from profiles p where p.created_at >= v_cohort::timestamp at time zone 'utc'
  ),
  cohort_act as (
    select c.id, c.wk, ((a.d - c.wk) / 7) as off, a.d > c.joined as later
      from cohort c join act a on a.user_id = c.id and a.d >= c.joined
  ),
  cohort_cell as (select wk, off, count(distinct id) as n from cohort_act group by wk, off),
  cohort_sum as (
    select c.wk, count(*) as size, count(*) filter (where c.last_active_date >= v_today - 6) as seen_7,
           (select count(distinct ca.id) from cohort_act ca where ca.wk = c.wk and ca.later) as returned
      from cohort c group by c.wk
  ),
  range_builds as (select * from builds where created_at >= v_start_ts),
  comp as materialized (
    select case when grouping(b.class_slug) = 0 then 'classes' when grouping(l.band) = 0 then 'levels'
                when grouping(b.game_version) = 0 then 'game_versions' else 'genders' end as dim,
           coalesce(b.class_slug, l.band, b.game_version, b.gender) as key,
           count(*) as n_all, count(*) filter (where b.created_at >= v_start_ts) as n_range
      from builds b
      cross join lateral (select case when b.level < 50 then '001_049' when b.level < 100 then '050_099'
                                      when b.level < 150 then '100_149' when b.level < 200 then '150_199' else '200' end as band) l
     group by grouping sets ((b.class_slug), (l.band), (b.game_version), (b.gender))
  ),
  runs as (select * from forge_runs where created_at >= v_start_ts),
  reports as (
    select 'build'::text as kind, reason, status, created_at, reviewed_at from build_reports
    union all select 'comment', reason, status, created_at, reviewed_at from comment_reports
  )
  select jsonb_build_object(
    'generated_at', now(),
    'days', v_days,
    'range', jsonb_build_object('start', v_start, 'end', v_today, 'previous_start', v_prev),
    'totals', (
      select jsonb_object_agg(k.k, jsonb_build_object(
               'current', coalesce((select sum(n) from ev_day e where e.k = k.k and e.d >= v_start), 0),
               'previous', coalesce((select sum(n) from ev_day e where e.k = k.k and e.d < v_start), 0)))
        from unnest(array['signups','builds','public_builds','forks','likes','ratings','comments','follows','bookmarks','forge_runs','reports']) k(k)
    ) || jsonb_build_object(
      'active', jsonb_build_object(
        'current', (select count(distinct user_id) from act where d >= v_start),
        'previous', (select count(distinct user_id) from act where d >= v_prev and d < v_start)),
      'avg_rating', jsonb_build_object(
        'current', (select round(avg(rating), 2) from build_ratings where created_at >= v_start_ts),
        'previous', (select round(avg(rating), 2) from build_ratings where created_at >= v_prev_ts and created_at < v_start_ts)),
      'views', jsonb_build_object(
        'current', (select coalesce(sum(views), 0) from build_view_weeks where week_start >= v_view_wk),
        'since', (select min(week_start) from build_view_weeks where week_start >= v_view_wk))
    ),
    'per_day', (
      select jsonb_agg(row_json order by day)
        from (select dd.d as day, jsonb_build_object(
                'day', dd.d,
                'signups', coalesce(sum(e.n) filter (where e.k = 'signups'), 0),
                'builds', coalesce(sum(e.n) filter (where e.k = 'builds'), 0),
                'public_builds', coalesce(sum(e.n) filter (where e.k = 'public_builds'), 0),
                'likes', coalesce(sum(e.n) filter (where e.k = 'likes'), 0),
                'ratings', coalesce(sum(e.n) filter (where e.k = 'ratings'), 0),
                'comments', coalesce(sum(e.n) filter (where e.k = 'comments'), 0),
                'forge_runs', coalesce(sum(e.n) filter (where e.k = 'forge_runs'), 0),
                'reports', coalesce(sum(e.n) filter (where e.k = 'reports'), 0),
                'active', coalesce((select n from act_day a where a.d = dd.d), 0)) as row_json
                from (select generate_series(v_start, v_today, interval '1 day')::date as d) dd
                left join ev_day e on e.d = dd.d
               group by dd.d) r
    ),
    'seen', (
      select jsonb_build_object(
        'accounts', count(*),
        'today', count(*) filter (where last_active_date >= v_today),
        'last_7', count(*) filter (where last_active_date >= v_today - 6),
        'last_30', count(*) filter (where last_active_date >= v_today - 29),
        'streaks_active', count(*) filter (where login_streak_current > 0 and last_active_date >= v_today - 1),
        'streak_avg', coalesce(round(avg(login_streak_current) filter (where login_streak_current > 0 and last_active_date >= v_today - 1), 1), 0),
        'streak_best', coalesce(max(login_streak_best), 0),
        'streak_bands', jsonb_build_object(
          '1_6', count(*) filter (where login_streak_current between 1 and 6 and last_active_date >= v_today - 1),
          '7_29', count(*) filter (where login_streak_current between 7 and 29 and last_active_date >= v_today - 1),
          '30_99', count(*) filter (where login_streak_current between 30 and 99 and last_active_date >= v_today - 1),
          '100', count(*) filter (where login_streak_current >= 100 and last_active_date >= v_today - 1)))
        from profiles
    ),
    'funnel', (
      select jsonb_build_object(
        'all', jsonb_build_object(
          'accounts', count(*),
          'with_build', count(bo.user_id),
          'with_public', count(po.user_id),
          'with_feedback', count(fo.owner_id)),
        'range', jsonb_build_object(
          'accounts', count(*) filter (where p.created_at >= v_start_ts),
          'with_build', count(bo.user_id) filter (where p.created_at >= v_start_ts),
          'with_public', count(po.user_id) filter (where p.created_at >= v_start_ts),
          'with_feedback', count(fo.owner_id) filter (where p.created_at >= v_start_ts)))
        from profiles p
        left join build_owner bo on bo.user_id = p.id
        left join pub_owner po on po.user_id = p.id
        left join fb_owner fo on fo.owner_id = p.id
    ),
    'cohorts', (
      select jsonb_agg(jsonb_build_object(
               'week', w.wk,
               'size', coalesce(cs.size, 0),
               'returned', coalesce(cs.returned, 0),
               'seen_7', coalesce(cs.seen_7, 0),
               'weeks', (select coalesce(jsonb_agg(coalesce(cc.n, 0) order by o), '[]'::jsonb)
                           from generate_series(1, (v_week - w.wk) / 7) o
                           left join cohort_cell cc on cc.wk = w.wk and cc.off = o)) order by w.wk)
        from (select generate_series(v_cohort, v_week, interval '7 days')::date as wk) w
        left join cohort_sum cs on cs.wk = w.wk
    ),
    'top_liked', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'slug', t.slug, 'class_slug', t.class_slug, 'username', t.username,
               'count', t.n, 'like_count', t.like_count, 'view_count', t.view_count,
               'avg_rating', t.avg_rating, 'rating_count', t.rating_count) order by t.n desc, t.like_count desc, t.id), '[]'::jsonb)
        from (select b.id, b.name, b.slug, b.class_slug, p.username, b.like_count, b.view_count, b.avg_rating, b.rating_count, count(*) as n
                from feedback f join builds b on b.id = f.build_id join profiles p on p.id = b.user_id
               where f.k = 'likes' and f.at >= v_start_ts and f.visibility = 'public' and not f.moderation_hidden
               group by b.id, p.username order by n desc, b.like_count desc, b.id limit 10) t
    ),
    'top_viewed', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'slug', t.slug, 'class_slug', t.class_slug, 'username', t.username,
               'count', t.n, 'like_count', t.like_count, 'view_count', t.view_count,
               'avg_rating', t.avg_rating, 'rating_count', t.rating_count) order by t.n desc, t.view_count desc, t.id), '[]'::jsonb)
        from (select b.id, b.name, b.slug, b.class_slug, p.username, b.like_count, b.view_count, b.avg_rating, b.rating_count, sum(w.views) as n
                from build_view_weeks w join builds b on b.id = w.build_id join profiles p on p.id = b.user_id
               where w.week_start >= v_view_wk and b.visibility = 'public' and not b.moderation_hidden
               group by b.id, p.username order by n desc, b.view_count desc, b.id limit 10) t
    ),
    'top_creators', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'username', t.username, 'display_name', t.display_name,
               'likes', t.likes, 'ratings', t.ratings, 'comments', t.comments,
               'builds', (select count(*) from range_builds rb where rb.user_id = t.owner_id))
               order by t.likes + t.ratings + t.comments desc, t.likes desc, t.username), '[]'::jsonb)
        from (select f.owner_id, p.username, p.display_name,
                     count(*) filter (where f.k = 'likes') as likes,
                     count(*) filter (where f.k = 'ratings') as ratings,
                     count(*) filter (where f.k = 'comments') as comments
                from feedback f join profiles p on p.id = f.owner_id
               where f.at >= v_start_ts and f.visibility = 'public' and not f.moderation_hidden
               group by f.owner_id, p.username, p.display_name
               order by count(*) desc, p.username limit 10) t
    ),
    'composition', jsonb_build_object(
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by n_all desc, key), '[]'::jsonb)
                     from comp where dim = 'classes'),
      'levels', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by key), '[]'::jsonb)
                    from comp where dim = 'levels'),
      'game_versions', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by n_all desc, key desc), '[]'::jsonb)
                           from (select * from comp where dim = 'game_versions' order by n_all desc, key desc limit 10) v),
      'genders', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by key), '[]'::jsonb)
                     from comp where dim = 'genders'),
      'providers', (
        select coalesce(jsonb_agg(jsonb_build_object('key', x.provider, 'all', x.n_all, 'range', x.n_range)
                 order by x.n_all desc, x.provider), '[]'::jsonb)
          from (select i.provider, count(distinct i.user_id) as n_all,
                       count(distinct i.user_id) filter (where p.created_at >= v_start_ts) as n_range
                  from auth.identities i join profiles p on p.id = i.user_id group by i.provider) x)
    ),
    'forge', (
      select jsonb_build_object(
        'runs', count(*),
        'signed_in', count(*) filter (where user_id is not null),
        'players', count(distinct user_id),
        'finished', count(*) filter (where finished),
        'all_met', count(*) filter (where finished and all_met),
        'transcendence', count(*) filter (where transcendence),
        'median_seconds', (select percentile_cont(0.5) within group (order by seconds) from runs where finished and seconds is not null),
        'intensities', (select coalesce(jsonb_object_agg(intensity, n), '{}'::jsonb)
                          from (select intensity, count(*) as n from runs group by intensity) i),
        -- Every run since the first, from the daily counters: the detailed
        -- log only keeps 180 days.
        'all_time_runs', (select coalesce(sum(d.runs), 0) from forge_run_days d),
        'all_time_finished', (select coalesce(sum(d.finished), 0) from forge_run_days d))
        from runs
    ),
    'moderation', (
      select jsonb_build_object(
        'open_builds', count(*) filter (where kind = 'build' and status = 'pending'),
        'open_comments', count(*) filter (where kind = 'comment' and status = 'pending'),
        'new', count(*) filter (where created_at >= v_start_ts),
        'reviewed', count(*) filter (where reviewed_at >= v_start_ts),
        'median_review_hours', (select round((percentile_cont(0.5) within group (
                                   order by extract(epoch from reviewed_at - created_at) / 3600))::numeric, 1)
                                  from reports where reviewed_at >= v_start_ts),
        'reasons', (select coalesce(jsonb_object_agg(reason, n), '{}'::jsonb)
                      from (select reason::text as reason, count(*) as n from reports where created_at >= v_start_ts group by 1) r),
        'hidden_builds', (select count(*) from builds where moderation_hidden))
        from reports
    )
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_site_insights(int) from public, anon;
grant execute on function public.admin_site_insights(int) to authenticated;

notify pgrst, 'reload schema';
commit;
