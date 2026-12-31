-- Explore's search must find a build by its own name when the name has
-- punctuation inside a word, like the one the site gives by default: "Iop
-- Strength 12/6/3".
--
-- The text parser reads "12/6/3" or "strength/agility" as one file path and
-- stores it as a single word, and "v1.2", URLs and emails likewise, so only
-- their beginning could be found. ASCII punctuation is now replaced by spaces
-- before indexing; the parser already splits on every other punctuation mark.
-- Explore splits what the player types the same way.
--
-- Anything found before is still found: searches are word prefixes, and the
-- first part of every such word is indexed on its own now.
--
-- A stored generated column cannot change its expression before PostgreSQL 17,
-- so it is dropped and added again. It only holds derived data. The table is
-- rewritten once (a brief lock) and the index is created again.
begin;

do $$
begin
  if not exists (select 1 from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                  where a.attrelid = 'public.builds'::regclass and a.attname = 'search_vector'
                    and pg_get_expr(d.adbin, d.adrelid) like '%regexp_replace%') then
    alter table public.builds drop column if exists search_vector;
    alter table public.builds add column search_vector tsvector generated always as (
      to_tsvector('simple', regexp_replace(coalesce(name, '') || ' ' || coalesce(description, ''), '[!-/:-@[-`{-~]+', ' ', 'g'))
    ) stored;
  end if;
end;
$$;
create index if not exists idx_builds_search on public.builds using gin(search_vector) where visibility = 'public';

notify pgrst, 'reload schema';

commit;
