begin;

alter table public.exclusive_rewards add column unlock_source text not null default 'streak'
  check (unlock_source in ('streak', 'event'));
alter table public.exclusive_rewards alter column threshold drop not null;
alter table public.exclusive_rewards add constraint exclusive_reward_source_threshold check (
  (unlock_source = 'streak' and threshold is not null and threshold > 0)
  or (unlock_source = 'event' and threshold is null)
);

create table public.cosmetic_events (
  slug text primary key check (slug ~ '^[a-z][a-z0-9_]*$'),
  title_key text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  enabled boolean not null default true,
  check (ends_at > starts_at)
);
grant all on public.cosmetic_events to service_role;
create table public.cosmetic_items (
  id text primary key check (id ~ '^[a-z][a-z0-9_]*$'),
  kind text not null check (kind in ('avatar', 'banner', 'frame')),
  appearance_slug text references public.exclusive_rewards(slug) on delete restrict,
  unlock_source text not null default 'event' check (unlock_source in ('streak', 'event')),
  threshold integer,
  asset_path text not null,
  unique (appearance_slug, kind),
  check ((kind in ('avatar', 'banner') and appearance_slug is not null
      and asset_path = '/' || case kind when 'avatar' then 'avatars' else 'banners' end
        || '/exclusive/v1/' || replace(appearance_slug, '_', '-') || '.webp')
    or (kind = 'frame' and appearance_slug is null
      and asset_path ~ '^/frames/v1/[a-z][a-z0-9-]*[.](svg|png|webp)$')),
  check ((unlock_source = 'event' and threshold is null)
    or (unlock_source = 'streak' and kind = 'frame' and threshold is not null and threshold > 0))
);
grant all on public.cosmetic_items to service_role;
create table public.cosmetic_event_rewards (
  event_slug text not null references public.cosmetic_events(slug) on delete restrict,
  cosmetic_id text not null references public.cosmetic_items(id) on delete restrict,
  selection_mode text not null default 'choice' check (selection_mode in ('choice', 'included')),
  primary key (event_slug, cosmetic_id)
);
grant all on public.cosmetic_event_rewards to service_role;
create table public.cosmetic_claims (
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_slug text not null references public.cosmetic_events(slug) on delete restrict,
  claimed_at timestamptz not null default clock_timestamp(),
  choices jsonb not null default '{}'::jsonb check (jsonb_typeof(choices) = 'object'),
  primary key (user_id, event_slug)
);
grant all on public.cosmetic_claims to service_role;
create table public.user_cosmetics (
  user_id uuid not null references public.profiles(id) on delete cascade,
  cosmetic_id text not null references public.cosmetic_items(id) on delete restrict,
  event_slug text not null,
  acquired_at timestamptz not null default clock_timestamp(),
  primary key (user_id, cosmetic_id),
  foreign key (user_id, event_slug) references public.cosmetic_claims(user_id, event_slug) on delete cascade,
  foreign key (event_slug, cosmetic_id) references public.cosmetic_event_rewards(event_slug, cosmetic_id) on delete restrict
);
grant all on public.user_cosmetics to service_role;

alter table public.cosmetic_events enable row level security;
alter table public.cosmetic_items enable row level security;
alter table public.cosmetic_event_rewards enable row level security;
alter table public.cosmetic_claims enable row level security;
alter table public.user_cosmetics enable row level security;
revoke all on public.cosmetic_events, public.cosmetic_items, public.cosmetic_event_rewards,
  public.cosmetic_claims, public.user_cosmetics from public, anon, authenticated;
grant all on public.cosmetic_events, public.cosmetic_items, public.cosmetic_event_rewards,
  public.cosmetic_claims, public.user_cosmetics to service_role;
grant select on public.cosmetic_events, public.cosmetic_items, public.cosmetic_event_rewards to anon, authenticated;
grant select on public.cosmetic_claims, public.user_cosmetics to authenticated;
drop policy if exists "cosmetic events public read" on public.cosmetic_events;
create policy "cosmetic events public read" on public.cosmetic_events for select using (enabled);
drop policy if exists "cosmetic items public read" on public.cosmetic_items;
create policy "cosmetic items public read" on public.cosmetic_items for select using (true);
drop policy if exists "cosmetic rewards public read" on public.cosmetic_event_rewards;
create policy "cosmetic rewards public read" on public.cosmetic_event_rewards for select using (true);
drop policy if exists "cosmetic claims own read" on public.cosmetic_claims;
create policy "cosmetic claims own read" on public.cosmetic_claims for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "cosmetic inventory own read" on public.user_cosmetics;
create policy "cosmetic inventory own read" on public.user_cosmetics for select to authenticated using (user_id = (select auth.uid()));

alter table public.profiles add column frame_mode text not null default 'auto' check (frame_mode in ('auto', 'none', 'custom'));
alter table public.profiles add column cosmetic_frame_id text references public.cosmetic_items(id) on delete restrict;
alter table public.profiles add constraint profile_frame_selection check (
  (frame_mode in ('auto', 'none') and cosmetic_frame_id is null)
  or (frame_mode = 'custom' and cosmetic_frame_id is not null)
);

create function public.cosmetic_event_state(p_start timestamptz, p_end timestamptz, p_now timestamptz)
returns text language sql immutable set search_path = public as $$
  select case when p_now < p_start then 'scheduled' when p_now < p_end then 'active' else 'ended' end;
$$;
revoke all on function public.cosmetic_event_state(timestamptz, timestamptz, timestamptz) from public, anon, authenticated;

create function public.get_cosmetic_events() returns jsonb
language sql volatile security definer set search_path = public as $$
  with clock as materialized (select clock_timestamp() as server_now)
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', e.slug, 'title_key', e.title_key, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'server_now', clock.server_now,
    'state', public.cosmetic_event_state(e.starts_at, e.ends_at, clock.server_now),
    'claimed_at', c.claimed_at, 'choices', coalesce(c.choices, '{}'::jsonb),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'kind', i.kind, 'appearance_slug', i.appearance_slug, 'asset_path', i.asset_path, 'selection_mode', r.selection_mode,
      'owned', exists(select 1 from public.user_cosmetics u where u.user_id = auth.uid() and u.cosmetic_id = i.id)
    ) order by i.kind), '[]'::jsonb)
      from public.cosmetic_event_rewards r join public.cosmetic_items i on i.id = r.cosmetic_id where r.event_slug = e.slug)
  ) order by e.starts_at, e.slug), '[]'::jsonb)
  from public.cosmetic_events e cross join clock
  left join public.cosmetic_claims c on c.event_slug = e.slug and c.user_id = auth.uid()
  where e.enabled or c.user_id is not null;
$$;
revoke all on function public.get_cosmetic_events() from public;
grant execute on function public.get_cosmetic_events() to anon, authenticated;

create function public.claim_cosmetic_event(p_event_slug text, p_choices jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_event public.cosmetic_events;
  v_claim public.cosmetic_claims;
  v_now timestamptz;
  v_inserted boolean;
begin
  if v_user is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_event from public.cosmetic_events where slug = p_event_slug for share;
  if not found then raise exception 'COSMETIC_EVENT_NOT_FOUND'; end if;
  select * into v_claim from public.cosmetic_claims where user_id = v_user and event_slug = p_event_slug;
  if found then
    return jsonb_build_object('event_slug', p_event_slug, 'claimed_at', v_claim.claimed_at, 'choices', v_claim.choices, 'already_claimed', true);
  end if;
  v_now := clock_timestamp();
  if not v_event.enabled or public.cosmetic_event_state(v_event.starts_at, v_event.ends_at, v_now) <> 'active' then
    raise exception 'COSMETIC_EVENT_UNAVAILABLE';
  end if;
  if not exists(select 1 from public.cosmetic_event_rewards where event_slug = p_event_slug) then
    raise exception 'COSMETIC_EVENT_EMPTY';
  end if;
  if p_choices is null or jsonb_typeof(p_choices) <> 'object' then
    raise exception 'COSMETIC_CHOICES_INVALID';
  end if;
  -- Exactly one registered choice for every offered kind; fixed rewards
  -- are granted by the server and cannot be substituted by the request.
  if exists(select 1 from jsonb_each(p_choices) c where jsonb_typeof(c.value) <> 'string' or not exists(
      select 1 from public.cosmetic_event_rewards r join public.cosmetic_items i on i.id = r.cosmetic_id
      where r.event_slug = p_event_slug and r.selection_mode = 'choice' and i.kind = c.key and i.id = (c.value #>> '{}')))
    or exists(select 1 from public.cosmetic_event_rewards r join public.cosmetic_items i on i.id = r.cosmetic_id
      where r.event_slug = p_event_slug and r.selection_mode = 'choice' and not (p_choices ? i.kind)) then
    raise exception 'COSMETIC_CHOICES_INVALID';
  end if;
  insert into public.cosmetic_claims(user_id, event_slug, claimed_at, choices) values(v_user, p_event_slug, v_now, p_choices)
    on conflict (user_id, event_slug) do nothing returning * into v_claim;
  v_inserted := found;
  if v_inserted then
    insert into public.user_cosmetics(user_id, cosmetic_id, event_slug, acquired_at)
      select v_user, i.id, p_event_slug, v_claim.claimed_at
      from public.cosmetic_event_rewards r join public.cosmetic_items i on i.id = r.cosmetic_id
      where r.event_slug = p_event_slug and (r.selection_mode = 'included' or i.id = (p_choices->>i.kind))
      on conflict (user_id, cosmetic_id) do nothing;
  else
    select * into v_claim from public.cosmetic_claims where user_id = v_user and event_slug = p_event_slug;
  end if;
  return jsonb_build_object('event_slug', p_event_slug, 'claimed_at', v_claim.claimed_at, 'choices', v_claim.choices, 'already_claimed', not v_inserted);
end;
$$;
revoke all on function public.claim_cosmetic_event(text, jsonb) from public, anon;
grant execute on function public.claim_cosmetic_event(text, jsonb) to authenticated;

create function public.can_use_profile_cosmetic(p_user uuid, p_slug text, p_kind text, p_role public.user_role, p_best integer)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p_role = 'admin' or case when r.unlock_source = 'streak' then p_best >= r.threshold
    else exists(select 1 from public.cosmetic_items i join public.user_cosmetics u on u.cosmetic_id = i.id
      where i.appearance_slug = r.slug and i.kind = p_kind and u.user_id = p_user) end
    from public.exclusive_rewards r where r.slug = p_slug), false);
$$;
revoke all on function public.can_use_profile_cosmetic(uuid, text, text, public.user_role, integer) from public, anon, authenticated;

create or replace function public.check_exclusive_reward_claim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if NEW.exclusive_avatar_slug is not null and NEW.exclusive_avatar_slug is distinct from OLD.exclusive_avatar_slug
    and OLD.role <> 'admin' and not public.can_use_profile_cosmetic(OLD.id, NEW.exclusive_avatar_slug, 'avatar', OLD.role, OLD.login_streak_best) then
    raise exception 'EXCLUSIVE_REWARD_LOCKED';
  end if;
  if NEW.exclusive_banner_slug is not null and NEW.exclusive_banner_slug is distinct from OLD.exclusive_banner_slug
    and OLD.role <> 'admin' and not public.can_use_profile_cosmetic(OLD.id, NEW.exclusive_banner_slug, 'banner', OLD.role, OLD.login_streak_best) then
    raise exception 'EXCLUSIVE_REWARD_LOCKED';
  end if;
  if NEW.frame_mode = 'custom' and (NEW.cosmetic_frame_id is distinct from OLD.cosmetic_frame_id or NEW.frame_mode is distinct from OLD.frame_mode)
    and not exists(select 1 from public.cosmetic_items i where i.id = NEW.cosmetic_frame_id and i.kind = 'frame'
      and (OLD.role = 'admin' or (i.unlock_source = 'streak' and OLD.login_streak_best >= i.threshold)
        or exists(select 1 from public.user_cosmetics u where u.user_id = OLD.id and u.cosmetic_id = i.id))) then
    raise exception 'COSMETIC_FRAME_LOCKED';
  end if;
  return NEW;
end;
$$;

create or replace function public.get_my_exclusive_unlocks() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', r.slug, 'threshold', r.threshold, 'progress', p.login_streak_best,
    'eligible', public.can_use_profile_cosmetic(p.id, r.slug, 'avatar', p.role, p.login_streak_best)
      and public.can_use_profile_cosmetic(p.id, r.slug, 'banner', p.role, p.login_streak_best),
    'avatar_eligible', public.can_use_profile_cosmetic(p.id, r.slug, 'avatar', p.role, p.login_streak_best),
    'banner_eligible', public.can_use_profile_cosmetic(p.id, r.slug, 'banner', p.role, p.login_streak_best)
  ) order by r.sort_order), '[]'::jsonb)
  from public.exclusive_rewards r, public.profiles p where p.id = auth.uid();
$$;
revoke all on function public.get_my_exclusive_unlocks() from public, anon;
grant execute on function public.get_my_exclusive_unlocks() to authenticated;

create function public.get_my_cosmetics() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'kind', i.kind, 'appearance_slug', i.appearance_slug, 'asset_path', i.asset_path,
    'unlock_source', i.unlock_source, 'threshold', i.threshold, 'acquired_at', u.acquired_at,
    'owned', u.user_id is not null or (i.unlock_source = 'streak' and p.login_streak_best >= i.threshold),
    'eligible', p.role = 'admin' or u.user_id is not null or (i.unlock_source = 'streak' and p.login_streak_best >= i.threshold)
  ) order by i.kind, i.id), '[]'::jsonb)
  from public.cosmetic_items i cross join public.profiles p
  left join public.user_cosmetics u on u.cosmetic_id = i.id and u.user_id = p.id
  where p.id = auth.uid();
$$;
revoke all on function public.get_my_cosmetics() from public, anon;
grant execute on function public.get_my_cosmetics() to authenticated;

insert into public.exclusive_rewards(slug, threshold, sort_order, unlock_source)
  values('kerubim_nowel_2026', null, 50, 'event'), ('evangelyne_nowel_2026', null, 51, 'event');
insert into public.cosmetic_events(slug, title_key, starts_at, ends_at)
  values('christmas_2026', 'cosmetic_christmas_2026_title', '2026-12-24 00:00:00+00', '2026-12-25 00:00:00+00');
insert into public.cosmetic_items(id, kind, appearance_slug, asset_path) values
  ('kerubim_nowel_2026_avatar', 'avatar', 'kerubim_nowel_2026', '/avatars/exclusive/v1/kerubim-nowel-2026.webp'),
  ('kerubim_nowel_2026_banner', 'banner', 'kerubim_nowel_2026', '/banners/exclusive/v1/kerubim-nowel-2026.webp'),
  ('evangelyne_nowel_2026_avatar', 'avatar', 'evangelyne_nowel_2026', '/avatars/exclusive/v1/evangelyne-nowel-2026.webp'),
  ('evangelyne_nowel_2026_banner', 'banner', 'evangelyne_nowel_2026', '/banners/exclusive/v1/evangelyne-nowel-2026.webp');
insert into public.cosmetic_items(id, kind, asset_path, unlock_source, threshold) values
  ('frame_bronze', 'frame', '/frames/v1/frame-bronze.svg', 'streak', 7),
  ('frame_silver', 'frame', '/frames/v1/frame-silver.svg', 'streak', 30),
  ('frame_gold', 'frame', '/frames/v1/frame-gold.svg', 'streak', 100),
  ('frame_ancestral', 'frame', '/frames/v1/frame-ancestral.svg', 'streak', 365),
  ('frame_nowel_2026', 'frame', '/frames/v1/frame-nowel-2026.svg', 'event', null);
insert into public.cosmetic_event_rewards(event_slug, cosmetic_id, selection_mode) values
  ('christmas_2026', 'kerubim_nowel_2026_avatar', 'choice'), ('christmas_2026', 'kerubim_nowel_2026_banner', 'choice'),
  ('christmas_2026', 'evangelyne_nowel_2026_avatar', 'choice'), ('christmas_2026', 'evangelyne_nowel_2026_banner', 'choice'),
  ('christmas_2026', 'frame_nowel_2026', 'included');

create or replace function public.get_public_profile_summary(p_user_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ranks',                coalesce((select jsonb_agg(to_jsonb(r)) from get_public_custom_ranks(p_user_id) r), '[]'::jsonb),
    'login_streak_best',     (select login_streak_best from profiles where id = p_user_id),
    'exclusive_avatar_slug', (select exclusive_avatar_slug from profiles where id = p_user_id),
    'exclusive_banner_slug', (select exclusive_banner_slug from profiles where id = p_user_id),
    'frame_mode', (select frame_mode from profiles where id = p_user_id),
    'cosmetic_frame_id', (select cosmetic_frame_id from profiles where id = p_user_id),
    'build_count',   (select count(*) from builds where user_id = p_user_id and visibility = 'public'),
    'like_count',    (select coalesce(sum(like_count), 0) from builds where user_id = p_user_id and visibility = 'public'),
    'comment_count', (select count(*) from build_comments c join builds b on b.id = c.build_id
                      where c.user_id = p_user_id and c.deleted_at is null and b.visibility = 'public')
  )
$$;

notify pgrst, 'reload schema';
commit;
