-- Builds analytics for admins.
--
-- admin_build_stats(page, query, sort) answers, as counts only:
--   totals:   every build and each visibility, accounts with at least one
--             build, builds created in the last 7 / 30 days (per visibility)
--             and the average per creator.
--   by_class: builds per class, split by visibility.
--   per_day:  builds created per UTC day over the last 30 days (gaps are 0).
--   creators: one page (50) of the accounts that have builds, with their
--             counts per visibility, latest build date and build quota;
--             sorted by total, private or recent, optionally filtered by a
--             username prefix; row_total counts that filtered list.
-- Privacy: the payload carries no build id, name, slug, description or
-- snapshot of any build, so an admin never sees what a private or unlisted
-- build is, only that it exists. Admins only (require_cosmetic_admin).
begin;

create or replace function public.admin_build_stats(
  p_page int default 0, p_query text default null, p_sort text default 'total')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_page int := greatest(least(coalesce(p_page, 0), 1000), 0);
  -- Usernames are [a-z0-9_-]: stripping the rest leaves no LIKE wildcard to
  -- escape, and the prefix match below is a range over the username index.
  v_query text := left(regexp_replace(lower(coalesce(p_query, '')), '[^a-z0-9_-]', '', 'g'), 30);
  v_sort text := case when p_sort in ('private', 'recent') then p_sort else 'total' end;
  v_today date := (now() at time zone 'utc')::date;
  v_result jsonb;
begin
  perform require_cosmetic_admin();

  with per_user as (
    select b.user_id,
      count(*) as n_total,
      count(*) filter (where b.visibility = 'public') as n_public,
      count(*) filter (where b.visibility = 'unlisted') as n_unlisted,
      count(*) filter (where b.visibility = 'private') as n_private,
      max(b.created_at) as last_created
    from builds b group by b.user_id
  ),
  matching as (
    select pu.*, p.username, p.display_name
      from per_user pu join profiles p on p.id = pu.user_id
     where v_query = '' or (p.username ~>=~ v_query and p.username ~<~ (v_query || '~'))
  ),
  page as (
    select m.* from matching m
     order by case v_sort when 'private' then m.n_private when 'total' then m.n_total end desc nulls last,
              case when v_sort = 'recent' then m.last_created end desc nulls last,
              m.n_total desc, m.username
     limit 50 offset v_page * 50
  ),
  totals as (
    select count(*) as n_total,
      count(*) filter (where visibility = 'public') as n_public,
      count(*) filter (where visibility = 'unlisted') as n_unlisted,
      count(*) filter (where visibility = 'private') as n_private,
      count(distinct user_id) as creators,
      count(*) filter (where created_at >= now() - interval '7 days') as d7_total,
      count(*) filter (where created_at >= now() - interval '7 days' and visibility = 'public') as d7_public,
      count(*) filter (where created_at >= now() - interval '7 days' and visibility = 'unlisted') as d7_unlisted,
      count(*) filter (where created_at >= now() - interval '7 days' and visibility = 'private') as d7_private,
      count(*) filter (where created_at >= now() - interval '30 days') as d30_total,
      count(*) filter (where created_at >= now() - interval '30 days' and visibility = 'public') as d30_public,
      count(*) filter (where created_at >= now() - interval '30 days' and visibility = 'unlisted') as d30_unlisted,
      count(*) filter (where created_at >= now() - interval '30 days' and visibility = 'private') as d30_private
    from builds
  )
  select jsonb_build_object(
    'generated_at', now(),
    'totals', (select jsonb_build_object(
        'builds', t.n_total, 'public', t.n_public, 'unlisted', t.n_unlisted, 'private', t.n_private,
        'creators', t.creators, 'accounts', (select count(*) from profiles),
        'avg_per_creator', case when t.creators > 0 then round(t.n_total::numeric / t.creators, 2) else 0 end,
        'last_7',  jsonb_build_object('total', t.d7_total, 'public', t.d7_public, 'unlisted', t.d7_unlisted, 'private', t.d7_private),
        'last_30', jsonb_build_object('total', t.d30_total, 'public', t.d30_public, 'unlisted', t.d30_unlisted, 'private', t.d30_private))
      from totals t),
    'by_class', (select coalesce(jsonb_agg(jsonb_build_object(
          'class_slug', x.class_slug, 'total', x.n_total, 'public', x.n_public, 'unlisted', x.n_unlisted, 'private', x.n_private)
          order by x.n_total desc, x.class_slug), '[]'::jsonb)
        from (select class_slug, count(*) as n_total,
                count(*) filter (where visibility = 'public') as n_public,
                count(*) filter (where visibility = 'unlisted') as n_unlisted,
                count(*) filter (where visibility = 'private') as n_private
                from builds group by class_slug) x),
    'per_day', (select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(c.n, 0)) order by d.day)
        from (select generate_series(v_today - 29, v_today, interval '1 day')::date as day) d
        left join (select (created_at at time zone 'utc')::date as day, count(*) as n from builds
                    where created_at >= (v_today - 29)::timestamp at time zone 'utc' group by 1) c on c.day = d.day),
    'sort', v_sort,
    'row_total', (select count(*) from matching),
    'creators', (select coalesce(jsonb_agg(jsonb_build_object(
          'username', pg.username, 'display_name', pg.display_name,
          'total', pg.n_total, 'public', pg.n_public, 'unlisted', pg.n_unlisted, 'private', pg.n_private,
          'last_created_at', pg.last_created,
          'quota_limit', q.quota -> 'limit',
          'quota_unlimited', q.quota is not null and jsonb_typeof(q.quota -> 'limit') = 'null')
          order by case v_sort when 'private' then pg.n_private when 'total' then pg.n_total end desc nulls last,
                   case when v_sort = 'recent' then pg.last_created end desc nulls last,
                   pg.n_total desc, pg.username), '[]'::jsonb)
        from page pg cross join lateral (select build_quota_for(pg.user_id) as quota) q)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_build_stats(int, text, text) from public, anon;
grant execute on function public.admin_build_stats(int, text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
