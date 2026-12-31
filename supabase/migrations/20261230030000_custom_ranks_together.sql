-- A player can hold several custom ranks at once (Owner + Youtuber), as M188
-- decided: profiles, player cards and build_quota_for already read them all.
-- Assigning still allowed a single open assignment per player, so a second
-- rank silently took the first one away, badge and build limit included.
--
--   * One open assignment per player AND rank. Assigning a rank only replaces
--     the player's assignment of that same rank.
--   * superseded_by records which assignment closed another one ahead of time.
--     Cancelling a replacement that has not started hands the rank back as it
--     was; before, the closed assignment kept an end date nobody had set.
begin;

alter table public.custom_rank_assignments add column if not exists superseded_by uuid
  references public.custom_rank_assignments(id) on delete set null;

drop index if exists public.custom_rank_one_open_assignment_per_user_idx;
create unique index if not exists custom_rank_one_open_assignment_per_rank_idx
  on public.custom_rank_assignments (user_id, rank_id)
  where revoked_at is null;

-- Assignments the previous rule closed for a replacement that has not started.
-- While the replacement is still scheduled the end date stays, now linked to
-- it: revoking either one is up to the admin. When the replacement was
-- cancelled and nothing else was assigned, the player gets the rank back.
update public.custom_rank_assignments a
   set superseded_by = n.id
  from public.custom_rank_assignments n
 where a.superseded_by is null and a.revoked_at > now()
   and n.user_id = a.user_id and n.id <> a.id and n.revoked_at is null and n.starts_at = a.revoked_at;
update public.custom_rank_assignments a
   set revoked_at = null, revoked_by = null
 where a.superseded_by is null and a.revoked_at > now() and a.starts_at < a.revoked_at
   and not exists (select 1 from public.custom_rank_assignments o
                    where o.user_id = a.user_id and o.id <> a.id
                      and (o.revoked_at is null or (o.revoked_at > now() and o.starts_at < o.revoked_at)));

create or replace function public.admin_assign_custom_rank(
  p_user_id uuid,
  p_rank_id uuid,
  p_starts_at timestamptz,
  p_expires_at timestamptz,
  p_internal_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment_id uuid;
  v_replaced uuid[];
  v_starts_at timestamptz := coalesce(p_starts_at, now());
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.custom_rank_definitions d where d.id = p_rank_id and d.is_active) then
    raise exception 'rank_not_active' using errcode = '22023';
  end if;
  if p_expires_at is not null and p_expires_at <= v_starts_at then
    raise exception 'expiry_must_follow_start' using errcode = '22023';
  end if;
  if char_length(coalesce(p_internal_note, '')) > 500 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  -- Close this rank's previous assignment at the new start, keeping history
  -- intact. One already closed for a later start ends sooner; the assignment
  -- scheduled for that later start is dropped (it never begins).
  with closed as (
    update public.custom_rank_assignments
       set revoked_at = least(coalesce(expires_at, v_starts_at), v_starts_at),
           revoked_by = auth.uid(),
           superseded_by = null
     where user_id = p_user_id and rank_id = p_rank_id
       and (revoked_at is null or (revoked_at > v_starts_at and revoked_at > now()))
    returning id, starts_at
  )
  select array_agg(id) filter (where starts_at < v_starts_at) into v_replaced from closed;

  insert into public.custom_rank_assignments
    (user_id, rank_id, assigned_by, starts_at, expires_at, internal_note)
  values
    (p_user_id, p_rank_id, auth.uid(), v_starts_at, p_expires_at, btrim(coalesce(p_internal_note, '')))
  returning id into v_assignment_id;

  update public.custom_rank_assignments set superseded_by = v_assignment_id where id = any(v_replaced);

  return v_assignment_id;
end;
$$;
revoke all on function public.admin_assign_custom_rank(uuid, uuid, timestamptz, timestamptz, text) from public;
grant execute on function public.admin_assign_custom_rank(uuid, uuid, timestamptz, timestamptz, text) to authenticated;

create or replace function public.admin_revoke_custom_rank(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.custom_rank_assignments;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  select * into v_row from public.custom_rank_assignments where id = p_assignment_id for update;
  -- Forgetting what replaced it keeps an explicit revocation final.
  update public.custom_rank_assignments
     set revoked_at = now(), revoked_by = auth.uid(), superseded_by = null
   where id = p_assignment_id and (revoked_at is null or revoked_at > now());
  if not found then
    raise exception 'assignment_not_revocable' using errcode = 'P0002';
  end if;

  -- A replacement that never started: what it had closed goes on as before,
  -- up to the next scheduled replacement if there is one.
  if v_row.starts_at > now() then
    update public.custom_rank_assignments a
       set revoked_at = case when v_row.revoked_at is not null then least(a.expires_at, v_row.revoked_at) end,
           revoked_by = v_row.revoked_by,
           superseded_by = v_row.superseded_by
     where a.id = (select s.id from public.custom_rank_assignments s
                    where s.superseded_by = p_assignment_id order by s.starts_at desc limit 1)
       and (v_row.revoked_at is not null
            or not exists (select 1 from public.custom_rank_assignments o
                            where o.user_id = a.user_id and o.rank_id = a.rank_id and o.revoked_at is null));
  end if;
end;
$$;
revoke all on function public.admin_revoke_custom_rank(uuid) from public;
grant execute on function public.admin_revoke_custom_rank(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
