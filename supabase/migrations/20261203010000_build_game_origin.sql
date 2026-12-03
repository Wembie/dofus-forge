begin;

-- Earlier saves replaced game_version, so existing origins cannot be backfilled.
alter table public.builds add column if not exists created_game_version text;

create or replace function public.protect_build_game_origin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    NEW.created_game_version := nullif(btrim(NEW.game_version), '');
  else
    NEW.created_game_version := OLD.created_game_version;
  end if;
  return NEW;
end;
$$;
revoke all on function public.protect_build_game_origin() from public, anon, authenticated;

drop trigger if exists protect_build_game_origin on public.builds;
create trigger protect_build_game_origin before insert or update on public.builds
  for each row execute function public.protect_build_game_origin();

comment on column public.builds.created_game_version is
  'Game data version at first publication; immutable on updates, unknown for legacy builds.';

notify pgrst, 'reload schema';
commit;
