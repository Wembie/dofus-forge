-- The language a build was written in (owner request, 2026-12-27), so players
-- can browse builds in Spanish, English, French or Portuguese.
--
-- The publish dialog fills it from the site language the build was created in
-- and the owner can change it on any later update. Builds published before
-- this column existed stay null (unknown): Explore lists them only when no
-- language is picked. The language never touches slots, points or the
-- weekly boards; it is plain metadata.
--
-- Clients already insert any builds column (table-level insert grant);
-- updates are column-level since 20261020000000_integrity_fixes.sql, so the
-- new column is added to that list here.
begin;

alter table public.builds add column if not exists language text;

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.builds'::regclass and conname = 'builds_language_check') then
    alter table public.builds add constraint builds_language_check
      check (language in ('es', 'en', 'fr', 'pt'));
  end if;
end;
$$;

grant update (language) on public.builds to authenticated;

-- Explore filters public builds by language and sorts them (newest first by
-- default); the other sorts still use their own indexes and filter the
-- language on top.
create index if not exists idx_builds_public_language_recent
  on public.builds(language, created_at desc, id)
  where visibility = 'public' and language is not null;

commit;
