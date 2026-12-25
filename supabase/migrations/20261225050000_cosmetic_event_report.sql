-- Event analytics for admins (0.4.66).
--
-- admin_cosmetic_event_report(slug, list, page, query) answers, for one event:
--   eligible: who could claim it. 'selected' events: the chosen recipients.
--             'everyone' events: accounts created before the event closed
--             (an account made afterwards never had the chance).
--   claimed / pending: who claimed it, and who was eligible and never did.
--   choices: how many players picked each option of each group.
--   days: claims per UTC day.
--   rows: one page (50) of the claimed list (newest first, with choices) or
--         of the pending list (by username), optionally filtered by a
--         username prefix; row_total counts that filtered list.
-- Admins only (require_cosmetic_admin); read-only.
begin;

create index if not exists idx_cosmetic_claims_event on public.cosmetic_claims(event_slug, claimed_at desc);

create or replace function public.admin_cosmetic_event_report(
  p_slug text, p_list text default 'claimed', p_page int default 0, p_query text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_event cosmetic_events;
  v_list text := case when p_list = 'pending' then 'pending' else 'claimed' end;
  v_page int := greatest(least(coalesce(p_page, 0), 1000), 0);
  v_query text := left(regexp_replace(lower(coalesce(p_query, '')), '[^a-z0-9_-]', '', 'g'), 30);
  v_result jsonb;
begin
  perform require_cosmetic_admin();
  select * into v_event from cosmetic_events where slug = p_slug;
  if not found then raise exception 'COSMETIC_EVENT_NOT_FOUND' using errcode = 'P0002'; end if;

  with eligible as (
    select p.id, p.username, p.created_at from profiles p
     where (v_event.audience = 'everyone' and p.created_at < coalesce(v_event.ends_at, now()))
        or (v_event.audience = 'selected' and exists (
              select 1 from cosmetic_event_recipients r where r.event_slug = p_slug and r.user_id = p.id))
  ),
  claims as (
    select c.user_id, c.claimed_at, c.choices, p.username
      from cosmetic_claims c join profiles p on p.id = c.user_id
     where c.event_slug = p_slug
  ),
  pending as (
    select e.* from eligible e where not exists (select 1 from claims c where c.user_id = e.id)
  ),
  claimed_rows as (
    select * from claims where v_query = '' or username like v_query || '%'
  ),
  pending_rows as (
    select * from pending where v_query = '' or username like v_query || '%'
  )
  select jsonb_build_object(
    'eligible', (select count(*) from eligible),
    'claimed',  (select count(*) from claims),
    'pending',  (select count(*) from pending),
    'first_claim', (select min(claimed_at) from claims),
    'last_claim',  (select max(claimed_at) from claims),
    'choices', (select coalesce(jsonb_agg(jsonb_build_object('group', x.grp, 'option', x.opt, 'count', x.n) order by x.grp, x.n desc, x.opt), '[]'::jsonb)
                  from (select ch.key as grp, ch.value #>> '{}' as opt, count(*) as n
                          from claims c cross join lateral jsonb_each(c.choices) ch group by 1, 2) x),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'count', x.n) order by x.d), '[]'::jsonb)
               from (select (claimed_at at time zone 'utc')::date as d, count(*) as n from claims group by 1) x),
    'list', v_list,
    'row_total', case when v_list = 'pending' then (select count(*) from pending_rows) else (select count(*) from claimed_rows) end,
    'rows', case when v_list = 'pending' then
        (select coalesce(jsonb_agg(jsonb_build_object('username', x.username, 'joined', x.created_at) order by x.username), '[]'::jsonb)
           from (select * from pending_rows order by username limit 50 offset v_page * 50) x)
      else
        (select coalesce(jsonb_agg(jsonb_build_object('username', x.username, 'claimed_at', x.claimed_at, 'choices', x.choices)
                  order by x.claimed_at desc, x.username), '[]'::jsonb)
           from (select * from claimed_rows order by claimed_at desc, username limit 50 offset v_page * 50) x)
      end
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_cosmetic_event_report(text, text, int, text) from public, anon;
grant execute on function public.admin_cosmetic_event_report(text, text, int, text) to authenticated;

notify pgrst, 'reload schema';
commit;
