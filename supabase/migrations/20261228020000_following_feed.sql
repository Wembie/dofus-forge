-- "People I follow" in Explore: the public builds of the creators the
-- signed-in player follows.
--
-- following_builds() returns setof builds, so PostgREST treats it like the
-- builds table: Explore keeps its column list (profile and tag embeds,
-- snapshot paths), filters, order, range and exact count on top of it, in one
-- request. Doing it client side would need the followed ids in the URL
-- (.in('user_id', ...)), which outgrows URL limits for players who follow
-- hundreds of creators.
--
-- Security invoker: the builds RLS still applies, and the function itself
-- keeps only public, not moderation-hidden builds (unlisted builds are
-- readable by link but never listed). auth.uid() is null for anonymous
-- callers, who are not granted execute anyway.
begin;

create or replace function public.following_builds()
returns setof public.builds
language sql
stable
security invoker
set search_path = public
as $$
  select b.*
    from public.builds b
   where b.visibility = 'public'
     and not b.moderation_hidden
     and b.user_id in (select f.following_id from public.follows f
                        where f.follower_id = (select auth.uid()));
$$;

revoke all on function public.following_builds() from public, anon;
grant execute on function public.following_builds() to authenticated;

-- The feed reads a handful of creators' public builds newest first:
-- (user_id, created_at) over public rows only, instead of every build each
-- followed creator owns.
create index if not exists idx_builds_public_user_created
  on public.builds(user_id, created_at desc, id) where visibility = 'public';

commit;
