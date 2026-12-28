-- Pinned build on the profile (owner request, 2026-12-28): a player shows one
-- of their builds at the top of their public profile, and /u/<name>/stuff
-- (a link streamers put behind a !stuff chat command) opens it.
--
-- profiles.pinned_build_id and fk_pinned_build existed since the first
-- schema, but the foreign key only checks that the build exists, so a player
-- could pin someone else's build. Rules enforced here:
--   * the pinned build belongs to the same profile;
--   * it is public or unlisted and not hidden by moderation (a private build
--     can't be pinned: visitors could not open it);
--   * deleting the build clears the pin (fk_pinned_build, on delete set null,
--     re-asserted below in case an older database lacks it);
--   * turning the build private, or a moderator hiding it, clears the pin, so
--     a stale pin never lingers. The profile page and the Worker redirect also
--     check the build's visibility on read.
-- Only the owner can change their own pin: the existing "profiles own write"
-- policy and the table-level update grant on profiles already cover it.
-- Idempotent: safe to run more than once.
begin;

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.profiles'::regclass and conname = 'fk_pinned_build' and confdeltype = 'n') then
    alter table public.profiles drop constraint if exists fk_pinned_build;
    alter table public.profiles add constraint fk_pinned_build
      foreign key (pinned_build_id) references public.builds(id) on delete set null;
  end if;
end;
$$;

-- security definer: the check reads the build whatever the caller can see,
-- so an unlisted build is judged by its row, not by the link header.
create or replace function public.check_pinned_build()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.pinned_build_id is null then return NEW; end if;
  if TG_OP = 'UPDATE' and NEW.pinned_build_id is not distinct from OLD.pinned_build_id then return NEW; end if;
  if not exists (
    select 1 from public.builds b
     where b.id = NEW.pinned_build_id
       and b.user_id = NEW.id
       and b.visibility in ('public', 'unlisted')
       and not b.moderation_hidden
  ) then
    raise exception 'PINNED_BUILD_NOT_ALLOWED' using errcode = '23514';
  end if;
  return NEW;
end;
$$;
revoke all on function public.check_pinned_build() from public, anon, authenticated;

drop trigger if exists before_profile_pinned_build on public.profiles;
create trigger before_profile_pinned_build
  before insert or update of pinned_build_id on public.profiles
  for each row execute procedure public.check_pinned_build();

-- security definer: a moderator hiding someone else's build must be able to
-- clear that player's pin, which the owner-only profiles policy would block.
create or replace function public.clear_unpinnable_build()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.visibility = 'private' or NEW.moderation_hidden then
    update public.profiles set pinned_build_id = null
     where id = NEW.user_id and pinned_build_id = NEW.id;
  end if;
  return NEW;
end;
$$;
revoke all on function public.clear_unpinnable_build() from public, anon, authenticated;

drop trigger if exists after_build_unpinnable on public.builds;
create trigger after_build_unpinnable
  after update of visibility, moderation_hidden on public.builds
  for each row when (NEW.visibility = 'private' or NEW.moderation_hidden)
  execute procedure public.clear_unpinnable_build();

-- No UI ever set a pin, but clear any that break the rules above.
update public.profiles p set pinned_build_id = null
 where p.pinned_build_id is not null
   and not exists (
     select 1 from public.builds b
      where b.id = p.pinned_build_id and b.user_id = p.id
        and b.visibility in ('public', 'unlisted') and not b.moderation_hidden
   );

commit;
