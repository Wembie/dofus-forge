-- Deleting an account must work from every documented path (Dashboard, Auth
-- admin API, SQL editor), whatever the account did on the site.
--
-- Two blockers:
--   * sync_builds_count was the only counter trigger still running as the
--     caller and without a fixed search_path. Supabase Auth deletes as
--     supabase_auth_admin with search_path = auth, so the cascade over the
--     account's builds failed there ('relation "profiles" does not exist')
--     and the whole deletion rolled back. Same settings as the other sync_*
--     functions now.
--   * build_reports.reviewed_by and comment_reports.reviewed_by had no ON
--     DELETE rule, so anyone who had reviewed a report could not be deleted.
--     The report keeps its status and reviewed_at; only the reviewer is
--     forgotten, like custom_rank_assignments.assigned_by.
begin;

create or replace function public.sync_builds_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if TG_OP = 'INSERT' then
    update profiles set builds_count = builds_count + 1 where id = NEW.user_id;
  else
    update profiles set builds_count = builds_count - 1 where id = OLD.user_id;
  end if;
  return null;
end; $$;
revoke all on function public.sync_builds_count() from public, anon, authenticated;

alter table public.build_reports drop constraint if exists build_reports_reviewed_by_fkey;
alter table public.build_reports add constraint build_reports_reviewed_by_fkey
  foreign key (reviewed_by) references public.profiles(id) on delete set null;
alter table public.comment_reports drop constraint if exists comment_reports_reviewed_by_fkey;
alter table public.comment_reports add constraint comment_reports_reviewed_by_fkey
  foreign key (reviewed_by) references public.profiles(id) on delete set null;

commit;
