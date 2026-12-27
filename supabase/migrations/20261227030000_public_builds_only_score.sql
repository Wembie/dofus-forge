-- Only public builds earn points (owner decision, 2026-12-27).
--
-- A public build is visibility = 'public' and not moderation_hidden. Private
-- and unlisted builds still take a build slot (build_quota_for and
-- check_build_limit are unchanged) but must never add to a score, a board or
-- a profile's public numbers.
--
-- Gaps closed here:
--   * The weekly creators board filtered on the build's CURRENT visibility,
--     so likes, ratings, comments, remixes and views a build collected while
--     it was unlisted (shared by link) or private started to count the moment
--     it was published, if that happened in the same week. builds.public_since
--     records when the build last became public; the board only counts
--     activity from then on. Views get their own counter (public_views) that
--     record_view only feeds while the build is public; build_view_weeks.views
--     keeps counting every view for the admin analytics.
--   * Visibility can change in any direction, any number of times. The board
--     follows the current state: a build that stops being public (private,
--     unlisted or hidden by moderation) stops counting at once, including
--     what it collected while public; when it becomes public again only what
--     happens from that new moment counts, so nothing is counted twice.
--   * get_public_profile_summary counted builds hidden by moderation if their
--     visibility still read 'public'.
--
-- Nothing already granted is taken back: streak frames and exclusive rewards
-- depend only on login_streak_best, and past weekly boards were never stored.
-- Existing public builds get public_since = created_at (the real publication
-- time was never recorded), and this week's views on builds that are public
-- now are carried into public_views once.
begin;

do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'builds' and column_name = 'public_since') then
    alter table public.builds add column public_since timestamptz;
    update public.builds set public_since = created_at
     where visibility = 'public' and not moderation_hidden;
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'build_view_weeks' and column_name = 'public_views') then
    alter table public.build_view_weeks add column public_views int not null default 0 check (public_views >= 0);
    update public.build_view_weeks w set public_views = w.views
      from public.builds b
     where b.id = w.build_id and b.visibility = 'public' and not b.moderation_hidden;
  end if;
end;
$$;

-- Entering the public state resets the build's public_views; the table's key
-- is (week_start, build_id), so without this the reset scans every row.
create index if not exists idx_build_view_weeks_build on public.build_view_weeks(build_id);

-- Clients never choose public_since: an insert takes it from the visibility
-- it is created with, an update only moves it when the build enters or leaves
-- the public state (visibility or moderation_hidden); edits that keep the
-- state keep the stamp. Every new public period starts from zero: entering
-- the public state stamps clock_timestamp() (so activity recorded earlier in
-- the same transaction stays before it) and clears the public views counted
-- during an earlier public period, the same way likes, ratings, comments and
-- remixes from before the new stamp stop counting. Security definer because
-- owners cannot write build_view_weeks themselves.
create or replace function public.track_build_public_since()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_public boolean := NEW.visibility = 'public' and not coalesce(NEW.moderation_hidden, false);
begin
  if TG_OP = 'INSERT' then
    NEW.public_since := case when v_public then now() end;
  elsif not v_public then
    NEW.public_since := null;
  elsif OLD.visibility = 'public' and not OLD.moderation_hidden then
    NEW.public_since := coalesce(OLD.public_since, OLD.created_at);
  else
    NEW.public_since := clock_timestamp();
    update build_view_weeks set public_views = 0 where build_id = NEW.id and public_views > 0;
  end if;
  return NEW;
end; $$;
revoke all on function public.track_build_public_since() from public, anon, authenticated;
drop trigger if exists track_build_public_since on public.builds;
create trigger track_build_public_since before insert or update on public.builds
  for each row execute procedure public.track_build_public_since();

-- Same as 20261225010000_community_week.sql, plus public_views: only views
-- by someone else while the build is public feed the creators board.
create or replace function public.record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user    uuid := auth.uid();
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip      text;
  v_visitor text;
  v_owner   uuid;
  v_public  boolean;
begin
  select user_id, visibility = 'public' and not moderation_hidden into v_owner, v_public from builds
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
      insert into build_view_weeks (week_start, build_id, views, public_views)
      values ((date_trunc('week', now() at time zone 'utc'))::date, p_build_id, 1, case when v_public then 1 else 0 end)
      on conflict (week_start, build_id) do update
        set views = build_view_weeks.views + 1,
            public_views = build_view_weeks.public_views + excluded.public_views;
    end if;
  end if;
end; $$;
revoke all on function public.record_view(uuid, uuid, text) from public;
grant execute on function public.record_view(uuid, uuid, text) to anon, authenticated;

-- Same as 20261225020000_community_players.sql, except that each activity
-- only counts from the moment its build became public (public_since) and
-- views come from public_views.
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

-- Same as 20261225030000_profile_stats.sql, with builds hidden by moderation
-- left out of every count, like the community boards.
create or replace function public.get_public_profile_summary(p_user_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ranks',                coalesce((select jsonb_agg(to_jsonb(r)) from get_public_custom_ranks(p_user_id) r), '[]'::jsonb),
    'login_streak_best',     (select login_streak_best from profiles where id = p_user_id),
    'exclusive_avatar_slug', (select exclusive_avatar_slug from profiles where id = p_user_id),
    'exclusive_banner_slug', (select exclusive_banner_slug from profiles where id = p_user_id),
    'frame_mode', (select frame_mode from profiles where id = p_user_id),
    'cosmetic_frame_id', (select cosmetic_frame_id from profiles where id = p_user_id),
    'build_count',   (select count(*) from builds where user_id = p_user_id and visibility = 'public' and not moderation_hidden),
    'like_count',    (select coalesce(sum(like_count), 0) from builds where user_id = p_user_id and visibility = 'public' and not moderation_hidden),
    'view_count',    (select coalesce(sum(view_count), 0) from builds where user_id = p_user_id and visibility = 'public' and not moderation_hidden),
    'remix_count',   (select count(*) from (
                        select distinct f.fork_of, f.user_id
                          from builds o join builds f on f.fork_of = o.id
                         where o.user_id = p_user_id and o.visibility = 'public' and not o.moderation_hidden
                           and f.visibility = 'public' and not f.moderation_hidden
                           and f.user_id <> p_user_id) r),
    'comment_count', (select count(*) from build_comments c join builds b on b.id = c.build_id
                      where c.user_id = p_user_id and c.deleted_at is null
                        and b.visibility = 'public' and not b.moderation_hidden)
  )
$$;
revoke all on function public.get_public_profile_summary(uuid) from public;
grant execute on function public.get_public_profile_summary(uuid) to anon, authenticated;

select public.refresh_community_week();

notify pgrst, 'reload schema';
commit;
