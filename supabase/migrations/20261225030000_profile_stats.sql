-- Profile stats (0.4.66).
--
-- 1. get_public_profile_summary also returns view_count (views of the
--    account's public builds) and remix_count (distinct people who remixed one
--    of its public builds; one remix per person and build, own remixes do not
--    count, the same rule as the community week).
-- 2. get_my_build_breakdown(): the signed-in account's own builds by
--    visibility plus its build quota. Only the owner sees these counts: a
--    public profile never reveals how many private or unlisted builds exist.
begin;

create or replace function public.get_public_profile_summary(p_user_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ranks',                coalesce((select jsonb_agg(to_jsonb(r)) from get_public_custom_ranks(p_user_id) r), '[]'::jsonb),
    'login_streak_best',     (select login_streak_best from profiles where id = p_user_id),
    'exclusive_avatar_slug', (select exclusive_avatar_slug from profiles where id = p_user_id),
    'exclusive_banner_slug', (select exclusive_banner_slug from profiles where id = p_user_id),
    'frame_mode', (select frame_mode from profiles where id = p_user_id),
    'cosmetic_frame_id', (select cosmetic_frame_id from profiles where id = p_user_id),
    'build_count',   (select count(*) from builds where user_id = p_user_id and visibility = 'public'),
    'like_count',    (select coalesce(sum(like_count), 0) from builds where user_id = p_user_id and visibility = 'public'),
    'view_count',    (select coalesce(sum(view_count), 0) from builds where user_id = p_user_id and visibility = 'public'),
    'remix_count',   (select count(*) from (
                        select distinct f.fork_of, f.user_id
                          from builds o join builds f on f.fork_of = o.id
                         where o.user_id = p_user_id and o.visibility = 'public'
                           and f.user_id <> p_user_id) r),
    'comment_count', (select count(*) from build_comments c join builds b on b.id = c.build_id
                      where c.user_id = p_user_id and c.deleted_at is null and b.visibility = 'public')
  )
$$;

create or replace function public.get_my_build_breakdown() returns jsonb
language sql volatile security definer set search_path = public as $$
  select case when auth.uid() is null then null else
    jsonb_build_object(
      'public',   count(*) filter (where b.visibility = 'public'),
      'unlisted', count(*) filter (where b.visibility = 'unlisted'),
      'private',  count(*) filter (where b.visibility = 'private'),
      'quota',    public.build_quota_for(auth.uid())
    ) end
    from public.builds b where b.user_id = auth.uid()
$$;
revoke all on function public.get_my_build_breakdown() from public, anon;
grant execute on function public.get_my_build_breakdown() to authenticated;

notify pgrst, 'reload schema';
commit;
