-- When a build was published for the first time.
--
-- Explore's "Recent", the people-I-follow feed and profiles sorted by
-- created_at, and a build's page showed it as its publication date. A build
-- saved as private or unlisted and published weeks later was therefore listed
-- behind everything published since, with the date of its draft.
--
-- public_since does not fit: it restarts every time a build becomes public
-- again, so hiding and showing a build would bump it. first_published_at is
-- set once and never moves. Clients cannot choose it: inserts take it from the
-- visibility, and updates have no grant on the column.
begin;

alter table public.builds add column if not exists first_published_at timestamptz;

-- Dates for the builds that exist already:
--   * public now: public_since, the only publication moment on record
--     (created_at for builds published before it was recorded);
--   * not public now, but known to have been (hidden by moderation, or seen
--     while public): created_at, so publishing them again does not bump them;
--   * the rest stay null: drafts that count as new the day they are published.
alter table public.builds disable trigger track_build_public_since;
update public.builds b
   set first_published_at = case when b.visibility = 'public' and not b.moderation_hidden
                                 then coalesce(b.public_since, b.created_at) else b.created_at end
 where b.first_published_at is null
   and (b.visibility = 'public' or b.moderation_hidden
        or exists (select 1 from public.build_view_weeks w where w.build_id = b.id and w.public_views > 0));
alter table public.builds enable trigger track_build_public_since;

-- Same as 20261227030000_public_builds_only_score.sql, plus first_published_at.
create or replace function public.track_build_public_since()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_public boolean := NEW.visibility = 'public' and not coalesce(NEW.moderation_hidden, false);
begin
  if TG_OP = 'INSERT' then
    NEW.public_since := case when v_public then now() end;
    NEW.first_published_at := NEW.public_since;
    return NEW;
  end if;
  if not v_public then
    NEW.public_since := null;
  elsif OLD.visibility = 'public' and not OLD.moderation_hidden then
    NEW.public_since := coalesce(OLD.public_since, OLD.created_at);
  else
    NEW.public_since := clock_timestamp();
    update build_view_weeks set public_views = 0 where build_id = NEW.id and public_views > 0;
  end if;
  NEW.first_published_at := coalesce(OLD.first_published_at, NEW.public_since);
  return NEW;
end; $$;
revoke all on function public.track_build_public_since() from public, anon, authenticated;

-- The lists that sort by it: all classes, one class, one language, one or
-- several creators. Their created_at twins stay for now, sites deployed before
-- this migration still sort by that column.
create index if not exists idx_builds_public_first_published
  on public.builds(first_published_at desc, id) where visibility = 'public';
create index if not exists idx_builds_class_first_published
  on public.builds(class_slug, first_published_at desc, id) where visibility = 'public';
create index if not exists idx_builds_language_first_published
  on public.builds(language, first_published_at desc, id) where visibility = 'public' and language is not null;
create index if not exists idx_builds_user_first_published
  on public.builds(user_id, first_published_at desc, id) where visibility = 'public';

notify pgrst, 'reload schema';

commit;
