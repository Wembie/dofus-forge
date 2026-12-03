-- Owner-requested baseline for existing builds, using the current catalog.
-- This assigns a starting version; it does not reconstruct historical origins.
do $backfill$
begin
  -- ALTER TABLE holds an exclusive lock until this atomic block completes,
  -- so concurrent saves cannot bypass the temporarily disabled trigger.
  alter table public.builds disable trigger protect_build_game_origin;

  update public.builds
    set created_game_version = '3.7.12.12'
    where nullif(btrim(created_game_version), '') is null;

  alter table public.builds enable trigger protect_build_game_origin;

  comment on column public.builds.created_game_version is
    'Game version at first publication, immutable on updates; legacy missing origins assigned the 3.7.12.12 rollout baseline.';
end;
$backfill$;
