-- M196 — Community page: weekly creator and streak boards, player search.
--
-- Built to cost nothing as the site grows:
--   * Weekly views add 1 to ONE row per build and week (build_view_weeks),
--     never a row per view; weeks older than 8 are pruned.
--   * pg_cron precomputes both boards every 10 minutes into one cached row,
--     so a visit reads a single jsonb value (get_community_week). The Worker
--     then serves that answer from Cloudflare's edge cache for 5 minutes.
--   * The weekly scans only read this week's rows, through created_at indexes.
--   * Search walks the username index by prefix, 10 rows at most.
--
-- Points (also in src/features/community/rules.ts, shown on the page): a view
-- by someone else 1, a comment 2 (once per player and build), a like 3, a
-- remix 5, a rating 0 to 5 (5 stars = 5, each half star less = 1 less, 2.5
-- stars or less = 0), plus 1 per day active this week (at most 7) for players
-- who earned points. Only what OTHER players do counts, on public builds not
-- hidden by moderation. Admins are left out of both boards.
begin;

create table if not exists public.build_view_weeks (
  week_start date not null,
  build_id   uuid not null references public.builds(id) on delete cascade,
  views      int  not null default 0 check (views >= 0),
  primary key (week_start, build_id)
);
grant all on public.build_view_weeks to service_role;
alter table public.build_view_weeks enable row level security;
revoke all on public.build_view_weeks from anon, authenticated;

create table if not exists public.community_week_cache (
  id           boolean primary key default true check (id),
  payload      jsonb not null,
  refreshed_at timestamptz not null default now()
);
grant all on public.community_week_cache to service_role;
alter table public.community_week_cache enable row level security;
revoke all on public.community_week_cache from anon, authenticated;

create index if not exists idx_build_likes_created    on public.build_likes(created_at);
create index if not exists idx_build_ratings_created  on public.build_ratings(created_at);
create index if not exists idx_build_comments_created on public.build_comments(created_at) where deleted_at is null;
create index if not exists idx_builds_forks_created   on public.builds(created_at) where fork_of is not null;
create index if not exists idx_profiles_username_prefix on public.profiles(username text_pattern_ops);
create index if not exists idx_profiles_active_streak on public.profiles(login_streak_current desc) where login_streak_current > 0;

-- Same as the last version, plus the weekly counter for views by someone
-- other than the author.
create or replace function public.record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user    uuid := auth.uid();
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip      text;
  v_visitor text;
  v_owner   uuid;
begin
  select user_id into v_owner from builds
   where id = p_build_id and (visibility in ('public', 'unlisted') or user_id = v_user);
  if not found then
    return;
  end if;
  if v_user is null then
    v_ip := nullif(trim(coalesce(v_headers->>'cf-connecting-ip', v_headers->>'x-real-ip',
                                 split_part(v_headers->>'x-forwarded-for', ',', 1))), '');
    if v_ip is null then
      return;
    end if;
    v_visitor := md5(p_build_id::text || current_date::text || v_ip);
  end if;
  if not exists (
    select 1 from build_view_events
    where build_id = p_build_id
      and (user_id = v_user or ip_hash = v_visitor)
      and viewed_at > now() - interval '1 hour'
  ) then
    insert into build_view_events(build_id, user_id, ip_hash)
    values (p_build_id, v_user, v_visitor);
    update builds set view_count = view_count + 1 where id = p_build_id;
    delete from build_view_events where build_id = p_build_id and viewed_at <= now() - interval '1 hour';
    if v_user is distinct from v_owner then
      insert into build_view_weeks (week_start, build_id, views)
      values ((date_trunc('week', now() at time zone 'utc'))::date, p_build_id, 1)
      on conflict (week_start, build_id) do update set views = build_view_weeks.views + 1;
    end if;
  end if;
end; $$;
revoke all on function public.record_view(uuid, uuid, text) from public;
grant execute on function public.record_view(uuid, uuid, text) to anon, authenticated;

-- What the page shows of a player: never role, settings or last_active_date.
create or replace function public.community_member_json(p public.profiles)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'username', p.username,
    'avatar_url', p.avatar_url,
    'exclusive_avatar_slug', p.exclusive_avatar_slug,
    'frame_mode', p.frame_mode,
    'cosmetic_frame_id', p.cosmetic_frame_id,
    'best_streak', p.login_streak_best,
    'streak', case when p.last_active_date >= (now() at time zone 'utc')::date - 1 then p.login_streak_current else 0 end,
    'public_builds', (select count(*) from builds b where b.user_id = p.id and b.visibility = 'public' and not b.moderation_hidden)
  )
$$;
revoke all on function public.community_member_json(public.profiles) from public, anon, authenticated;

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
    select p.user_id, 'rating', greatest(r.rating * 2 - 5, 0)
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
     where s.earned > 0 and pr.role <> 'admin'
  ),
  top_creators as (
    select c.*, c.earned + c.active_days as score from creators c
     order by c.earned + c.active_days desc, (c.pr).username limit 25
  ),
  top_streaks as (
    select pr from profiles pr cross join bounds
     where pr.login_streak_current > 0 and pr.last_active_date >= bounds.today - 1 and pr.role <> 'admin'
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

create or replace function public.refresh_community_week()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into community_week_cache (id, payload, refreshed_at) values (true, community_week_payload(), now())
    on conflict (id) do update set payload = excluded.payload, refreshed_at = excluded.refreshed_at;
  delete from build_view_weeks where week_start < (date_trunc('week', now() at time zone 'utc'))::date - 56;
end; $$;
revoke all on function public.refresh_community_week() from public, anon, authenticated;

-- Reads the cached row. If pg_cron stalled or the week just rolled over, it
-- computes the answer instead (still read-only, so PostgREST serves it on GET).
create or replace function public.get_community_week()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(
    (select c.payload from community_week_cache c
      where c.refreshed_at > now() - interval '30 minutes'
        and (c.payload->>'week_start')::date = (date_trunc('week', now() at time zone 'utc'))::date),
    community_week_payload())
$$;
revoke all on function public.get_community_week() from public;
grant execute on function public.get_community_week() to anon, authenticated;

-- Prefix search over the username index: usernames are [a-z0-9_-], so the
-- range [q, q || '~') is exactly "starts with q" with no LIKE escaping.
create or replace function public.search_community_profiles(p_query text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := left(regexp_replace(lower(coalesce(p_query, '')), '[^a-z0-9_-]', '', 'g'), 30);
begin
  if length(v_q) < 2 then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(community_member_json(m.pr) order by m.exact desc, (m.pr).username)
      from (select pr, pr.username = v_q as exact from profiles pr
             where pr.username ~>=~ v_q and pr.username ~<~ (v_q || '~')
             order by pr.username = v_q desc, pr.username limit 10) m
  ), '[]'::jsonb);
end; $$;
revoke all on function public.search_community_profiles(text) from public;
grant execute on function public.search_community_profiles(text) to anon, authenticated;

select public.refresh_community_week();

-- Same name replaces the existing job, so re-running this file is safe.
select cron.schedule('refresh-community-week', '*/10 * * * *', 'select public.refresh_community_week()');

notify pgrst, 'reload schema';
commit;
