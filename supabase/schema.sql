-- ═══════════════════════════════════════════════════════════════════════
-- Dofus Forge — schema completo
-- Fuente de verdad: docs/DATABASE.md (edítalo ahí, no aquí directamente,
-- y vuelve a copiar este archivo si cambias algo)
-- Pega esto entero en Supabase Dashboard → SQL Editor → Run. Una sola vez.
-- ═══════════════════════════════════════════════════════════════════════

begin;

-- Data API grants: Supabase stops granting them automatically to new tables
-- in "public" (from 2026-10-30), so every create table below is followed by
-- an explicit grant (the same access the old default gave, narrower where a
-- table already had its own grants). RLS policies still decide which rows.

-- ═══════════════════════════════════════════════════════════════
-- ENUMS
-- ═══════════════════════════════════════════════════════════════

create type build_visibility as enum ('private', 'unlisted', 'public');
create type notification_type as enum (
  'build_liked', 'build_commented', 'build_rated', 'build_forked',
  'comment_liked', 'comment_replied', 'new_follower'
);
create type report_status as enum ('pending', 'reviewed', 'actioned', 'dismissed');
create type report_reason as enum ('spam', 'incorrect_data', 'inappropriate', 'other');
create type user_role     as enum ('user', 'moderator', 'admin');


-- ═══════════════════════════════════════════════════════════════
-- PROFILES
-- ═══════════════════════════════════════════════════════════════

create table profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  username         text unique not null,
  display_name     text,
  bio              text,
  avatar_url       text,
  banner_url       text,
  role             user_role not null default 'user',
  pinned_build_id  uuid,
  followers_count  int not null default 0,
  following_count  int not null default 0,
  builds_count     int not null default 0,
  settings         jsonb not null default '{}',
  -- M188 — daily login streak (docs/brand/streak-rank-rewards-brief.md).
  -- `login_streak_best` is a permanent high-water mark: a broken streak
  -- never takes back an earned frame/exclusive.
  login_streak_current int not null default 0,
  login_streak_best    int not null default 0,
  last_active_date     date,
  exclusive_avatar_slug text,
  exclusive_banner_slug text,
  created_at       timestamptz default now(),
  updated_at       timestamptz default now(),
  constraint username_format check (username ~ '^[a-z0-9_-]{3,30}$')
);
grant select, insert, update, delete on public.profiles to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- BUILDS
-- ═══════════════════════════════════════════════════════════════

create table game_classes (
  slug text primary key check (slug ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and length(slug) <= 64),
  breed_id integer not null unique check (breed_id between 1 and 9999)
);
grant all on public.game_classes to service_role;
alter table game_classes enable row level security;
revoke all on game_classes from anon, authenticated;
grant select on game_classes to anon, authenticated;
create policy game_classes_read on game_classes for select using (true);
insert into game_classes (slug, breed_id) values
  ('cra', 9), ('ecaflip', 6), ('eniripsa', 7), ('enutrof', 3), ('eliotrope', 16),
  ('feca', 1), ('foggernaut', 15), ('forgelance', 20), ('huppermage', 17), ('iop', 8),
  ('masqueraider', 14), ('osamodas', 2), ('ouginak', 18), ('pandawa', 12),
  ('rogue', 13), ('sacrier', 11), ('sadida', 10), ('sram', 4), ('xelor', 5);

create table builds (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles(id) on delete cascade,
  name            text not null,
  description     text,
  slug            text unique,
  game_version    text not null,  -- ej. '3.6.11.15' (public/data/version.json), sin default: siempre explícito
  class_slug      text not null references game_classes(slug),
  gender          text not null default 'male' check (gender in ('male','female')),
  level           smallint not null default 200 check (level between 1 and 200),
  visibility      build_visibility not null default 'private',
  is_featured     boolean not null default false,
  snapshot        jsonb not null,
  like_count      int not null default 0,
  bookmark_count  int not null default 0,
  comment_count   int not null default 0,
  view_count      int not null default 0,
  avg_rating      numeric(3,2) not null default 0,
  rating_count    int not null default 0,
  fork_of         uuid references builds(id) on delete set null,
  moderation_hidden boolean not null default false,  -- ocultado por moderación: el dueño no puede volver a publicarlo
  search_vector   tsvector generated always as (
    -- 'simple' (no stemming), no 'spanish': nombres/descripciones son texto libre del
    -- usuario en cualquiera de los 4 idiomas de la app (es/en/fr/pt) — un config de
    -- idioma fijo stemea mal los otros 3
    to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(description, ''))
  ) stored,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);
grant select, insert, update, delete on public.builds to anon, authenticated, service_role;

-- FK circular profiles ↔ builds
alter table profiles
  add constraint fk_pinned_build
  foreign key (pinned_build_id) references builds(id) on delete set null;


-- ═══════════════════════════════════════════════════════════════
-- TAGS
-- ═══════════════════════════════════════════════════════════════

create table tags (
  id         serial primary key,
  name       text unique not null check (name ~ '^[a-z0-9-]{2,20}$'),
  category   text not null default 'general',
  created_by uuid references profiles(id) on delete set null
);
grant select, insert, update, delete on public.tags to anon, authenticated, service_role;

create table build_tags (
  build_id  uuid references builds(id) on delete cascade,
  tag_id    int  references tags(id)   on delete cascade,
  primary key (build_id, tag_id)
);
grant select, insert, update, delete on public.build_tags to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- HISTORIAL DE VERSIONES
-- ═══════════════════════════════════════════════════════════════

create table build_snapshots (
  id          uuid primary key default gen_random_uuid(),
  build_id    uuid not null references builds(id) on delete cascade,
  snapshot    jsonb not null,
  label       text,
  created_at  timestamptz default now()
);
grant select, insert, update, delete on public.build_snapshots to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- SLUG REDIRECTS
-- ═══════════════════════════════════════════════════════════════

create table slug_redirects (
  old_slug   text primary key,
  build_id   uuid not null references builds(id) on delete cascade,
  created_at timestamptz default now()
);
grant select, insert, update, delete on public.slug_redirects to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- SOCIAL: LIKES, RATINGS, BOOKMARKS
-- ═══════════════════════════════════════════════════════════════

create table build_likes (
  user_id    uuid references profiles(id) on delete cascade,
  build_id   uuid references builds(id)  on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, build_id)
);
grant select, insert, update, delete on public.build_likes to anon, authenticated, service_role;

create table build_ratings (
  user_id    uuid references profiles(id) on delete cascade,
  build_id   uuid references builds(id)  on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  primary key (user_id, build_id)
);
grant select, insert, update, delete on public.build_ratings to anon, authenticated, service_role;

create table build_bookmarks (
  user_id    uuid references profiles(id) on delete cascade,
  build_id   uuid references builds(id)  on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, build_id)
);
grant select, insert, update, delete on public.build_bookmarks to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- VIEWS
-- ═══════════════════════════════════════════════════════════════

create table build_view_events (
  build_id   uuid references builds(id) on delete cascade,
  user_id    uuid,
  ip_hash    text,
  viewed_at  timestamptz default now()
);
grant select, insert, update, delete on public.build_view_events to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- COMMENTS
-- ═══════════════════════════════════════════════════════════════

create table build_comments (
  id          uuid primary key default gen_random_uuid(),
  build_id    uuid not null references builds(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  parent_id   uuid references build_comments(id) on delete cascade,
  content     text not null check (char_length(content) between 1 and 2000),
  like_count  int not null default 0,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  deleted_at  timestamptz
);
grant select, insert, update, delete on public.build_comments to anon, authenticated, service_role;

create table comment_likes (
  user_id    uuid references profiles(id) on delete cascade,
  comment_id uuid references build_comments(id) on delete cascade,
  primary key (user_id, comment_id)
);
grant select, insert, update, delete on public.comment_likes to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- FOLLOWS
-- ═══════════════════════════════════════════════════════════════

create table follows (
  follower_id  uuid references profiles(id) on delete cascade,
  following_id uuid references profiles(id) on delete cascade,
  created_at   timestamptz default now(),
  primary key (follower_id, following_id),
  check (follower_id != following_id)
);
grant select, insert, update, delete on public.follows to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- NOTIFICATIONS
-- ═══════════════════════════════════════════════════════════════

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  type        notification_type not null,
  actor_id    uuid references profiles(id) on delete set null,
  build_id    uuid references builds(id)   on delete cascade,
  comment_id  uuid references build_comments(id) on delete cascade,
  read        boolean not null default false,
  created_at  timestamptz default now()
);
grant select, insert, update, delete on public.notifications to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- COLLECTIONS
-- ═══════════════════════════════════════════════════════════════

create table collections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  name        text not null,
  description text,
  is_public   boolean not null default false,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
grant select, insert, update, delete on public.collections to anon, authenticated, service_role;

create table collection_builds (
  collection_id  uuid references collections(id) on delete cascade,
  build_id       uuid references builds(id)      on delete cascade,
  position       smallint not null default 0,
  added_at       timestamptz default now(),
  primary key (collection_id, build_id)
);
grant select, insert, update, delete on public.collection_builds to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- REPORTS
-- ═══════════════════════════════════════════════════════════════

create table build_reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references profiles(id) on delete cascade,
  build_id     uuid not null references builds(id)  on delete cascade,
  reason       report_reason not null,
  detail       text check (detail is null or char_length(detail) <= 500),
  status       report_status not null default 'pending',
  reviewed_by  uuid references profiles(id),
  reviewed_at  timestamptz,
  created_at   timestamptz default now(),
  unique (reporter_id, build_id)
);
grant select, insert, update, delete on public.build_reports to anon, authenticated, service_role;

-- Reportes de comentarios (M58): mismo modelo que build_reports
create table comment_reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references profiles(id) on delete cascade,
  comment_id   uuid not null references build_comments(id) on delete cascade,
  reason       report_reason not null,
  detail       text check (detail is null or char_length(detail) <= 500),
  status       report_status not null default 'pending',
  reviewed_by  uuid references profiles(id),
  reviewed_at  timestamptz,
  created_at   timestamptz default now(),
  unique (reporter_id, comment_id)
);
grant select, insert, update, delete on public.comment_reports to anon, authenticated, service_role;


-- ═══════════════════════════════════════════════════════════════
-- STORAGE: bucket de avatares
-- ═══════════════════════════════════════════════════════════════
-- profiles.avatar_url se llena solo con URLs de este bucket (nunca una URL
-- externa pegada a mano) — ruta de cada archivo: {user_id}/avatar.{ext}

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "avatar public read" on storage.objects for select
  using (bucket_id = 'avatars');

create policy "avatar upload own" on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatar update own" on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatar delete own" on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);


-- ═══════════════════════════════════════════════════════════════
-- ÍNDICES
-- ═══════════════════════════════════════════════════════════════

-- ── Explore (queries de listado con filtros + ordenamiento) ──────────
create index idx_builds_explore_rating   on builds(class_slug, avg_rating desc)  where visibility = 'public';
create index idx_builds_explore_likes    on builds(class_slug, like_count desc)  where visibility = 'public';
create index idx_builds_explore_recent   on builds(class_slug, created_at desc)  where visibility = 'public';
create index idx_builds_explore_views    on builds(class_slug, view_count desc)  where visibility = 'public';
create index idx_builds_level            on builds(level) where visibility = 'public';
create index idx_builds_featured         on builds(is_featured, avg_rating desc) where visibility = 'public';
create index idx_builds_search           on builds using gin(search_vector) where visibility = 'public';
create index idx_builds_user             on builds(user_id, updated_at desc);
create index idx_builds_slug             on builds(slug) where slug is not null;
create index idx_builds_fork             on builds(fork_of) where fork_of is not null;

-- ── Items ───────────────────────────────────────────────────────────

-- ── Social ──────────────────────────────────────────────────────────
create index idx_build_views     on build_view_events(build_id, viewed_at desc);
create index idx_notifications   on notifications(user_id, read, created_at desc);
create index idx_comments_build  on build_comments(build_id, created_at) where deleted_at is null;
create index idx_comments_parent on build_comments(parent_id) where parent_id is not null;
create index idx_follows_follower  on follows(follower_id);
create index idx_follows_following on follows(following_id);
create index idx_slug_redirects  on slug_redirects(old_slug);
create index idx_reports_pending on build_reports(status) where status = 'pending';
create index idx_tags_category   on tags(category);


-- ═══════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY
-- ═══════════════════════════════════════════════════════════════

alter table profiles          enable row level security;
alter table builds            enable row level security;
alter table build_snapshots   enable row level security;
alter table build_likes       enable row level security;
alter table build_ratings     enable row level security;
alter table build_bookmarks   enable row level security;
alter table build_view_events enable row level security;
alter table build_comments    enable row level security;
alter table comment_likes     enable row level security;
alter table follows           enable row level security;
alter table notifications     enable row level security;
alter table collections       enable row level security;
alter table collection_builds enable row level security;
alter table build_reports     enable row level security;
alter table build_tags        enable row level security;
alter table tags              enable row level security;
alter table slug_redirects    enable row level security;
alter table comment_reports   enable row level security;

-- Profiles: lectura pública
create policy "profiles public read" on profiles for select using (true);
create policy "profiles own write" on profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Builds: público/unlisted visibles a todos; privado solo al dueño
create policy "builds read" on builds for select using (
  visibility in ('public', 'unlisted') or auth.uid() = user_id
);
-- Moderadores/admins leen cualquier build (para revisar reportes de builds ocultos)
create policy "builds mod read" on builds for select
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));
create policy "builds insert" on builds for insert
  with check (auth.uid() = user_id and is_featured = false);
create policy "builds update" on builds for update
  using (auth.uid() = user_id)
  -- Aliased subquery on purpose: an unaliased `builds where id = builds.id`
  -- self-correlates to `id = id` (always true) and returns every row instead
  -- of the one being updated, raising "more than one row returned by a
  -- subquery" — this is what broke rating a build (sync_rating_stats()'s
  -- UPDATE on builds runs as the calling user, so this WITH CHECK applies).
  -- El dueño tampoco puede cambiar moderation_hidden ni volver público un build ocultado.
  with check (
    auth.uid() = user_id
    and is_featured = (select b.is_featured from builds b where b.id = builds.id)
    and moderation_hidden = (select b.moderation_hidden from builds b where b.id = builds.id)
    and (not moderation_hidden or visibility = 'private')
  );
create policy "builds delete" on builds for delete
  using (auth.uid() = user_id);

-- Tablas hijas de un build: read según visibilidad del build padre, write solo dueño
create policy "build_snapshots read" on build_snapshots for select using (
  exists (select 1 from builds where id = build_id
    and (visibility in ('public','unlisted') or auth.uid() = user_id))
);
create policy "build_snapshots write" on build_snapshots for all using (
  exists (select 1 from builds where id = build_id and auth.uid() = user_id)
);

create policy "build_tags read" on build_tags for select using (
  exists (select 1 from builds where id = build_id
    and (visibility in ('public','unlisted') or auth.uid() = user_id))
);
create policy "build_tags write" on build_tags for all using (
  exists (select 1 from builds where id = build_id and auth.uid() = user_id)
);

-- Social
create policy "likes read"       on build_likes     for select using (true);
create policy "likes write"      on build_likes     for all    using (auth.uid() = user_id);
create policy "ratings read"     on build_ratings   for select using (true);
create policy "ratings write"    on build_ratings   for all    using (auth.uid() = user_id);
create policy "bookmarks own"    on build_bookmarks for all    using (auth.uid() = user_id);
create policy "comments read"    on build_comments  for select using (true);
create policy "comments write"   on build_comments  for all    using (auth.uid() = user_id);
create policy "clikes write"     on comment_likes   for all    using (auth.uid() = user_id);
create policy "follows read"     on follows         for select using (true);
create policy "follows write"    on follows         for all    using (auth.uid() = follower_id);
create policy "notif own"        on notifications   for all    using (auth.uid() = user_id);
create policy "collections read" on collections     for select using (is_public or auth.uid() = user_id);
create policy "collections write" on collections    for all    using (auth.uid() = user_id);
create policy "col_builds read"  on collection_builds for select using (
  exists (select 1 from collections where id = collection_id and (is_public or auth.uid() = user_id))
);
-- Escritura: solo el dueño de la colección agrega/quita builds (M56)
create policy "col_builds write" on collection_builds for all
  using (exists (select 1 from collections where id = collection_id and auth.uid() = user_id))
  with check (exists (select 1 from collections where id = collection_id and auth.uid() = user_id));
-- Reports: insert para cualquier user autenticado; SELECT solo para moderadores/admins
create policy "reports insert" on build_reports for insert
  with check (auth.uid() = reporter_id);
create policy "reports admin read" on build_reports for select
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));
create policy "reports admin update" on build_reports for update
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));
create policy "creports insert" on comment_reports for insert
  with check (auth.uid() = reporter_id);
create policy "creports mod read" on comment_reports for select
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));
create policy "creports mod update" on comment_reports for update
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));

-- Tags: lectura pública; escritura solo moderadores/admins
create policy "tags read"       on tags for select using (true);
create policy "tags admin write" on tags for all
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));

create policy "slugs read" on slug_redirects for select using (true);


-- ═══════════════════════════════════════════════════════════════
-- GRANTS
-- ═══════════════════════════════════════════════════════════════
-- RLS policies above only decide which ROWS a role can touch — Postgres
-- still needs a plain GRANT before a role can attempt the operation on the
-- table at all. Supabase normally sets this up automatically for every new
-- table at project creation; broad here on purpose, RLS is the real gate
-- (e.g. authenticated gets table-wide UPDATE on build_reports, but the
-- "reports admin update" policy still blocks a non-admin's actual update).

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;
revoke all on table public.game_classes from anon, authenticated;
grant select on table public.game_classes to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;


-- ═══════════════════════════════════════════════════════════════
-- FUNCIONES Y TRIGGERS
-- ═══════════════════════════════════════════════════════════════

-- ── updated_at automático ────────────────────────────────────────────
create function touch_updated_at()
returns trigger language plpgsql as $$
begin NEW.updated_at = now(); return NEW; end;
$$;
create trigger builds_updated_at      before update on builds         for each row execute procedure touch_updated_at();
create trigger profiles_updated_at    before update on profiles       for each row execute procedure touch_updated_at();
create trigger comments_updated_at    before update on build_comments for each row execute procedure touch_updated_at();
create trigger collections_updated_at before update on collections    for each row execute procedure touch_updated_at();
create trigger ratings_updated_at     before update on build_ratings  for each row execute procedure touch_updated_at();


-- ── Auto-crear profile al registrarse (con manejo de colisión de username) ──
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
declare
  requested_username text := new.raw_user_meta_data->>'username';
  base_username       text;
  candidate           text;
  suffix              int := 0;
begin
  if requested_username is not null and requested_username ~ '^[a-z0-9_-]{3,30}$' then
    base_username := requested_username;
  else
    -- Accounts made with Google arrive without a username. They get a
    -- placeholder built from the account id, never the email (usernames are
    -- public), and choose their own name in the app's consent window.
    base_username := 'player_' || left(replace(new.id::text, '-', ''), 10);
  end if;
  loop
    candidate := case when suffix = 0 then base_username else base_username || suffix::text end;
    exit when not exists (select 1 from public.profiles where username = candidate);
    suffix := suffix + 1;
  end loop;
  insert into public.profiles(id, username)
  values (new.id, candidate);
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();


-- ── Proteger campos de sistema en profiles ───────────────────────────
create function protect_profile_system_fields()
returns trigger language plpgsql security definer as $$
begin
  if current_setting('request.jwt.claims', true)::jsonb->>'role' != 'service_role' then
    NEW.role            := OLD.role;
    NEW.followers_count := OLD.followers_count;
    NEW.following_count := OLD.following_count;
    NEW.builds_count    := OLD.builds_count;
  end if;
  return NEW;
end;
$$;
create trigger profile_system_fields_guard
  before update on profiles
  for each row execute procedure protect_profile_system_fields();

-- ── Slug redirect al renombrar ───────────────────────────────────────
create function handle_slug_change()
returns trigger language plpgsql as $$
begin
  if old.slug is not null and old.slug is distinct from new.slug then
    insert into slug_redirects(old_slug, build_id)
    values (old.slug, new.id)
    on conflict (old_slug) do nothing;
  end if;
  return new;
end;
$$;
create trigger on_build_slug_change
  before update of slug on builds
  for each row when (old.slug is distinct from new.slug)
  execute procedure handle_slug_change();


-- ── Likes ────────────────────────────────────────────────────────────
-- security definer on every sync_* below (sync_builds_count gets it at the end
-- of this file, for account deletions) — these UPDATE builds/profiles/
-- build_comments rows that belong to someone OTHER than the acting user
-- (liking/rating/commenting on someone else's build), and those tables'
-- owner-only UPDATE policies would otherwise silently block the counter
-- update (0 rows matched by RLS, no error) whenever the actor isn't the
-- row's owner — exactly what made comment_count/like_count/avg_rating never
-- move for anyone except the build's own owner testing on themselves.
create or replace function sync_like_count() returns trigger language plpgsql security definer as $$
begin
  if TG_OP = 'INSERT' then
    update builds set like_count = like_count + 1 where id = NEW.build_id;
  else
    update builds set like_count = like_count - 1 where id = OLD.build_id;
  end if;
  return null;
end; $$;
create trigger on_like after insert or delete on build_likes for each row execute procedure sync_like_count();


-- ── Ratings ──────────────────────────────────────────────────────────
create or replace function sync_rating_stats() returns trigger language plpgsql security definer as $$
declare bid uuid := coalesce(NEW.build_id, OLD.build_id);
begin
  update builds set
    avg_rating   = (select coalesce(avg(rating), 0) from build_ratings where build_id = bid),
    rating_count = (select count(*) from build_ratings where build_id = bid)
  where id = bid;
  return null;
end; $$;
create trigger on_rating after insert or update or delete on build_ratings for each row execute procedure sync_rating_stats();


-- ── Bookmarks ────────────────────────────────────────────────────────
create or replace function sync_bookmark_count() returns trigger language plpgsql security definer as $$
begin
  if TG_OP = 'INSERT' then
    update builds set bookmark_count = bookmark_count + 1 where id = NEW.build_id;
  else
    update builds set bookmark_count = bookmark_count - 1 where id = OLD.build_id;
  end if;
  return null;
end; $$;
create trigger on_bookmark after insert or delete on build_bookmarks for each row execute procedure sync_bookmark_count();


-- ── Comments ─────────────────────────────────────────────────────────
create or replace function sync_comment_count() returns trigger language plpgsql security definer as $$
begin
  if TG_OP = 'INSERT' then
    update builds set comment_count = comment_count + 1 where id = NEW.build_id;
  else
    update builds set comment_count = comment_count - 1 where id = OLD.build_id;
  end if;
  return null;
end; $$;
create trigger on_comment after insert or delete on build_comments for each row execute procedure sync_comment_count();


-- ── Comment likes ─────────────────────────────────────────────────────
create or replace function sync_comment_like_count() returns trigger language plpgsql security definer as $$
begin
  if TG_OP = 'INSERT' then
    update build_comments set like_count = like_count + 1 where id = NEW.comment_id;
  else
    update build_comments set like_count = like_count - 1 where id = OLD.comment_id;
  end if;
  return null;
end; $$;
create trigger on_comment_like after insert or delete on comment_likes for each row execute procedure sync_comment_like_count();


-- ── Follows ──────────────────────────────────────────────────────────
create or replace function sync_follow_counts() returns trigger language plpgsql security definer as $$
begin
  if TG_OP = 'INSERT' then
    update profiles set following_count = following_count + 1 where id = NEW.follower_id;
    update profiles set followers_count = followers_count + 1 where id = NEW.following_id;
  else
    update profiles set following_count = following_count - 1 where id = OLD.follower_id;
    update profiles set followers_count = followers_count - 1 where id = OLD.following_id;
  end if;
  return null;
end; $$;
create trigger on_follow after insert or delete on follows for each row execute procedure sync_follow_counts();


-- ── Builds count en profile ───────────────────────────────────────────
create function sync_builds_count() returns trigger language plpgsql as $$
begin
  if TG_OP = 'INSERT' then
    update profiles set builds_count = builds_count + 1 where id = NEW.user_id;
  else
    update profiles set builds_count = builds_count - 1 where id = OLD.user_id;
  end if;
  return null;
end; $$;
create trigger on_build after insert or delete on builds for each row execute procedure sync_builds_count();


-- ── Límite de builds por cuenta (50 de base; un rango personalizado con
-- `custom_rank_benefits.build_limit` puede subirlo) ─────────────────────
-- Hubo una fase de "membresía de apoyo" con tiers de pago (free/apprentice/
-- artisan/forger/master) — nunca llegó a tener UI ni webhook, y se retiró
-- (decisión del usuario, 2026-11-26): el sitio se mantiene gratis, sin nada
-- a la venta; a futuro una página de donaciones de aporte único reemplaza
-- esa idea. Los rangos personalizados de abajo (custom_rank_*) son un
-- sistema aparte y no se tocan.
-- before insert (not after) so it blocks the row that would be the 51st —
-- profiles.builds_count is already trigger-synced (sync_builds_count above)
-- and counts every build regardless of visibility. Lock the profile row so
-- simultaneous inserts cannot both pass against the same stale count.
create function check_build_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_build_count integer;
  v_build_limit integer;
begin
  perform p.id
  from public.profiles p
  where p.id = new.user_id
  for update;

  if exists (
    select 1
    from public.custom_rank_assignments a
    join public.custom_rank_definitions d on d.id = a.rank_id and d.is_active
    join public.custom_rank_benefits b on b.rank_id = d.id
      and b.benefit_key = 'build_limit' and b.benefit_value = 'unlimited'
    where a.user_id = new.user_id
      and a.starts_at <= now()
      and (a.expires_at is null or a.expires_at > now())
      and (a.revoked_at is null or a.revoked_at > now())
  ) then
    return new;
  end if;

  select coalesce(p.builds_count, 0), greatest(
    50, -- base free para toda cuenta
    coalesce((
      select max(b.benefit_value::integer)
      from public.custom_rank_assignments a
      join public.custom_rank_definitions d on d.id = a.rank_id and d.is_active
      join public.custom_rank_benefits b on b.rank_id = d.id and b.benefit_key = 'build_limit'
      where a.user_id = new.user_id
        and a.starts_at <= now()
        and (a.expires_at is null or a.expires_at > now())
        and (a.revoked_at is null or a.revoked_at > now())
    ), 0)
  )
  into v_build_count, v_build_limit
  from public.profiles p
  where p.id = new.user_id;

  if v_build_count >= v_build_limit then
    raise exception 'BUILD_LIMIT_REACHED';
  end if;
  return new;
end; $$;
create trigger before_build_insert before insert on builds for each row execute procedure check_build_limit();
revoke all on function public.check_build_limit() from public, anon, authenticated;


-- ── Total de builds del sitio (público+privado) para analytics públicas ─
-- security definer: builds' own RLS only lets a user see public builds +
-- their own, so a plain client-side count(*) would undercount everything
-- else. This function only ever returns a number, never row content, so
-- bypassing RLS here doesn't leak anything.
create function get_total_builds_count() returns bigint language sql security definer stable as $$
  select count(*) from builds;
$$;
grant execute on function get_total_builds_count() to anon, authenticated;


-- ── La Forjadora: registro de usos ──────────────────────────────────
-- Una fila por cada vez que se enciende la forja (start_forge_run). Si llega
-- a "Piezas forjadas", la misma fila se marca terminada (finish_forge_run);
-- las apagadas a mitad quedan con finished = false. Sin IP ni datos del
-- encargo: solo el usuario si tenía sesión y un resumen para estadísticas
-- (intensidad, runas, cuántos mínimos, si se cumplieron, duración). RLS sin
-- políticas: nadie lee ni escribe la tabla directo, solo a través de las
-- funciones security definer de abajo.
create table forge_runs (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  user_id       uuid,
  intensity     text not null check (intensity in ('quick', 'standard', 'master', 'eternal')),
  transcendence boolean not null,
  requirements  smallint not null check (requirements between 0 and 100),
  finished      boolean not null default false,
  all_met       boolean,
  seconds       integer check (seconds between 0 and 86400)
);
grant select, insert, update, delete on public.forge_runs to anon, authenticated, service_role;
alter table forge_runs enable row level security;
create index forge_runs_created_at_idx on forge_runs (created_at);
create index forge_runs_user_idx on forge_runs (user_id, created_at);

create function start_forge_run(p_intensity text, p_transcendence boolean, p_requirements int)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  -- Antispam simple: con sesión, como mucho un encendido cada 3 s por usuario.
  if auth.uid() is not null and exists (
    select 1 from forge_runs where user_id = auth.uid() and created_at > now() - interval '3 seconds'
  ) then
    return null;
  end if;
  insert into forge_runs (user_id, intensity, transcendence, requirements)
  values (auth.uid(), p_intensity, p_transcendence, least(greatest(p_requirements, 0), 100))
  returning id into v_id;
  return v_id;
end; $$;
grant execute on function start_forge_run(text, boolean, int) to anon, authenticated;

create function finish_forge_run(p_id bigint, p_all_met boolean, p_seconds int)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- Solo la misma sesión que la encendió, una sola vez y dentro del día.
  update forge_runs
     set finished = true, all_met = p_all_met, seconds = least(greatest(p_seconds, 0), 86400)
   where id = p_id and not finished
     and user_id is not distinct from auth.uid()
     and created_at > now() - interval '1 day';
end; $$;
grant execute on function finish_forge_run(bigint, boolean, int) to anon, authenticated;


-- ── Stats de comunidad para la barra de Explorar: usuarios, builds, builds
-- públicas, vistas totales, builds de esta semana, likes, en un solo round
-- trip. profiles ya es público (RLS "for select using (true)"), pero builds'
-- RLS solo deja ver las públicas + las propias del caller, así que el
-- conteo total y la suma de vistas siguen necesitando security definer
-- (misma razón que get_total_builds_count arriba). Solo devuelve números,
-- nunca contenido de filas, así que saltarse RLS acá no filtra nada.
create function get_community_stats()
returns table(
  users_count          bigint,
  builds_count         bigint,
  public_builds_count  bigint,
  likes_count          bigint,
  views_count          bigint,
  builds_this_week     bigint,
  forge_runs_count     bigint,
  forge_finished_count bigint
)
language sql security definer stable as $$
  select
    (select count(*) from profiles),
    (select count(*) from builds),
    (select count(*) from builds where visibility = 'public'),
    (select count(*) from build_likes),
    (select coalesce(sum(view_count), 0) from builds),
    (select count(*) from builds where created_at >= now() - interval '7 days'),
    (select count(*) from forge_runs),
    (select count(*) from forge_runs where finished);
$$;
grant execute on function get_community_stats() to anon, authenticated;


-- ── View deduplicado (RPC llamada desde la app) ──────────────────────
create function record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer as $$
begin
  if not exists (
    select 1 from build_view_events
    where build_id = p_build_id
      and (user_id = p_user_id or ip_hash = p_ip_hash)
      and viewed_at > now() - interval '1 hour'
  ) then
    insert into build_view_events(build_id, user_id, ip_hash)
    values (p_build_id, p_user_id, p_ip_hash);
    update builds set view_count = view_count + 1 where id = p_build_id;
  end if;
end; $$;


-- ── Slug auto-generado ────────────────────────────────────────────────
create function generate_slug(p_name text)
returns text language plpgsql as $$
declare
  base      text;
  candidate text;
  suffix    int := 0;
begin
  base := lower(regexp_replace(trim(p_name), '[^a-z0-9]+', '-', 'gi'));
  base := trim(both '-' from base);
  base := left(base, 50);
  loop
    candidate := case when suffix = 0 then base else base || '-' || suffix end;
    exit when not exists (select 1 from builds where slug = candidate)
           and not exists (select 1 from slug_redirects where old_slug = candidate);
    suffix := suffix + 1;
  end loop;
  return candidate;
end; $$;


-- ═══════════════════════════════════════════════════════════════
-- TAGS SEMILLA
-- ═══════════════════════════════════════════════════════════════

insert into tags (name, category) values
  -- Playstyle
  ('pvp',       'playstyle'),
  ('pvm',       'playstyle'),
  ('xp',        'playstyle'),
  ('kolo',      'playstyle'),
  ('treasure',  'playstyle'),
  ('boss',      'playstyle'),
  ('dofus',     'playstyle'),
  -- Elemento
  ('air',       'element'),
  ('fire',      'element'),
  ('earth',     'element'),
  ('water',     'element'),
  ('neutral',   'element'),
  ('omni',      'element'),
  -- General
  ('critical',  'general'),
  ('wisdom',    'general'),
  ('budget',    'general'),
  ('endgame',   'general'),
  ('meta',      'general'),
  ('fun',       'general'),
  ('leveling',  'general');



-- CUSTOM RANKS
create table if not exists public.custom_rank_definitions (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  name         text not null check (char_length(btrim(name)) between 1 and 40),
  description  text not null default '' check (char_length(description) <= 180),
  icon         text not null check (icon in (
    'alarm_clock', 'anvil', 'aperture', 'award', 'axe', 'badge', 'badge_alert',
    'badge_cent', 'badge_check', 'badge_plus', 'bell', 'bird', 'blocks', 'book_marked',
    'book_open', 'bot', 'briefcase', 'brush', 'bug', 'building', 'cable', 'camera',
    'candy', 'castle', 'cat', 'chart', 'chess_king', 'circle_dollar', 'circle_gauge',
    'circle_star', 'clapperboard', 'cloud_lightning', 'cloud_moon', 'cloud_sun',
    'cloud_sun_rain', 'club', 'clover', 'code', 'coffee', 'cog', 'coins', 'command',
    'compass', 'cpu', 'crosshair', 'crown', 'cylinder', 'dna', 'door', 'egg', 'eye',
    'factory', 'feather', 'file_badge', 'fingerprint', 'flag', 'flame', 'flame_kindling',
    'flask', 'flask_round', 'flower', 'footprints', 'gamepad', 'gem', 'ghost', 'gift',
    'glasses', 'globe', 'graduation_cap', 'guitar', 'hammer', 'hand_coins', 'handshake',
    'headphones', 'headset', 'heart', 'heart_handshake', 'heart_pulse', 'house',
    'infinity', 'joystick', 'key', 'keyboard', 'landmark', 'lamp', 'lamp_desk', 'leaf',
    'lightbulb', 'medal', 'microscope', 'moon', 'moon_star', 'mountain', 'mountain_snow',
    'music', 'network', 'orbit', 'palette', 'panel_top', 'paw', 'piggy_bank', 'pickaxe',
    'puzzle', 'rabbit', 'radio', 'rocket', 'satellite', 'scissors', 'scroll', 'shield',
    'shield_check', 'shield_ellipsis', 'ship', 'shopping_bag', 'shovel', 'skull',
    'snowflake', 'sparkle', 'sparkles', 'sprout', 'squirrel', 'star', 'sun', 'sword',
    'swords', 'target', 'telescope', 'tent_tree', 'ticket', 'tree', 'trophy', 'turtle',
    'umbrella', 'users', 'wand', 'waves', 'wind', 'wine', 'wrench', 'zap'
  )),
  color        text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_public    boolean not null default true,
  is_active    boolean not null default true,
  sort_order   smallint not null default 100 check (sort_order between 0 and 999),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
grant all on public.custom_rank_definitions to service_role;

create table if not exists public.custom_rank_benefits (
  rank_id       uuid not null references public.custom_rank_definitions(id) on delete cascade,
  benefit_key   text not null,
  benefit_value text not null,
  created_at    timestamptz not null default now(),
  primary key (rank_id, benefit_key),
  constraint custom_rank_benefits_catalog_check check (
    (benefit_key = 'profile_badge_style' and benefit_value in (
      'standard', 'founder', 'creator', 'royal', 'neon', 'crystal', 'holographic',
      'obsidian', 'minimal', 'arcane', 'vintage', 'champion', 'celestial', 'infernal',
      'emerald', 'sapphire', 'ruby', 'bronze', 'silver', 'platinum', 'carbon', 'aurora',
      'cosmic', 'toxic', 'gold_foil', 'royal_seal', 'blue_steel', 'copper', 'pearl',
      'marble', 'enamel', 'runic', 'dragonfire', 'frost', 'storm', 'oceanic', 'forest',
      'desert', 'sakura', 'twilight', 'bloodmoon', 'prismatic', 'glitch', 'matrix',
      'velvet', 'champagne', 'coral', 'lavender', 'moss', 'ancient', 'relic', 'crimson',
      'amethyst', 'opal', 'rose_gold', 'black_tie', 'obsidian_gold', 'sapphire_glass',
      'ruby_facet', 'emerald_facet', 'ice_crystal', 'solar_flare', 'nebula', 'void',
      'thunder', 'emberglow', 'soulfire', 'deep_space', 'royal_purple', 'monsoon',
      'bamboo', 'leatherbound', 'silk', 'porcelain', 'steel_engraved', 'constellation'
    ))
    or (benefit_key = 'build_limit' and (
      benefit_value ~ '^[1-9][0-9]{0,4}$' or benefit_value = '100000' or benefit_value = 'unlimited'
    ))
  )
);
grant all on public.custom_rank_benefits to service_role;

create table if not exists public.custom_rank_assignments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  rank_id       uuid not null references public.custom_rank_definitions(id) on delete restrict,
  assigned_by   uuid references public.profiles(id) on delete set null,
  starts_at     timestamptz not null default now(),
  expires_at    timestamptz,
  revoked_at    timestamptz,
  revoked_by    uuid references public.profiles(id) on delete set null,
  internal_note text not null default '' check (char_length(internal_note) <= 500),
  created_at    timestamptz not null default now(),
  check (expires_at is null or expires_at > starts_at)
);
grant all on public.custom_rank_assignments to service_role;

create index if not exists custom_rank_definitions_active_order_idx
  on public.custom_rank_definitions (is_active, sort_order, name);
create index if not exists custom_rank_assignments_user_history_idx
  on public.custom_rank_assignments (user_id, created_at desc);
create index if not exists custom_rank_assignments_current_idx
  on public.custom_rank_assignments (user_id, starts_at, expires_at)
  where revoked_at is null;
create unique index if not exists custom_rank_one_open_assignment_per_user_idx
  on public.custom_rank_assignments (user_id)
  where revoked_at is null;

alter table public.custom_rank_definitions enable row level security;
alter table public.custom_rank_benefits enable row level security;
alter table public.custom_rank_assignments enable row level security;

drop policy if exists "custom ranks admin read" on public.custom_rank_definitions;
create policy "custom ranks admin read" on public.custom_rank_definitions
  for select to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );
drop policy if exists "custom ranks admin insert" on public.custom_rank_definitions;
create policy "custom ranks admin insert" on public.custom_rank_definitions
  for insert to authenticated with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );
drop policy if exists "custom ranks admin update" on public.custom_rank_definitions;
create policy "custom ranks admin update" on public.custom_rank_definitions
  for update to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  ) with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

drop policy if exists "custom rank benefits admin read" on public.custom_rank_benefits;
create policy "custom rank benefits admin read" on public.custom_rank_benefits
  for select to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );
drop policy if exists "custom rank benefits admin insert" on public.custom_rank_benefits;
create policy "custom rank benefits admin insert" on public.custom_rank_benefits
  for insert to authenticated with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );
drop policy if exists "custom rank benefits admin update" on public.custom_rank_benefits;
create policy "custom rank benefits admin update" on public.custom_rank_benefits
  for update to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  ) with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );
drop policy if exists "custom rank benefits admin delete" on public.custom_rank_benefits;
create policy "custom rank benefits admin delete" on public.custom_rank_benefits
  for delete to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

drop policy if exists "custom rank assignments admin read" on public.custom_rank_assignments;
create policy "custom rank assignments admin read" on public.custom_rank_assignments
  for select to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

grant select, insert, update on public.custom_rank_definitions to authenticated;
grant select, insert, update, delete on public.custom_rank_benefits to authenticated;
grant select on public.custom_rank_assignments to authenticated;
revoke all on public.custom_rank_definitions, public.custom_rank_benefits, public.custom_rank_assignments from anon;

-- All of the account's active admin-assigned custom ranks, not just one —
-- several can and should show together (Owner + Youtuber + ... at once).
-- sort_order is the display order, not a winner-takes-all priority:
-- nothing competes for a single slot (M188).
create or replace function public.get_public_custom_ranks(p_user_id uuid)
returns table (
  rank_name text,
  rank_description text,
  rank_icon text,
  rank_color text,
  badge_style text
)
language sql
security definer
stable
set search_path = public
as $$
  select d.name, d.description, d.icon, d.color, coalesce(b.benefit_value, 'standard')
  from public.custom_rank_assignments a
  join public.custom_rank_definitions d on d.id = a.rank_id
  left join public.custom_rank_benefits b
    on b.rank_id = d.id and b.benefit_key = 'profile_badge_style'
  where a.user_id = p_user_id
    and a.starts_at <= now()
    and (a.expires_at is null or a.expires_at > now())
    and (a.revoked_at is null or a.revoked_at > now())
    and d.is_active
    and d.is_public
  order by d.sort_order, a.starts_at desc, d.created_at;
$$;
revoke all on function public.get_public_custom_ranks(uuid) from public;
grant execute on function public.get_public_custom_ranks(uuid) to anon, authenticated;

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

  -- Close the previous assignment at the scheduled start, keeping history intact.
  update public.custom_rank_assignments
     set revoked_at = least(coalesce(expires_at, v_starts_at), v_starts_at),
         revoked_by = auth.uid()
   where user_id = p_user_id and revoked_at is null;

  insert into public.custom_rank_assignments
    (user_id, rank_id, assigned_by, starts_at, expires_at, internal_note)
  values
    (p_user_id, p_rank_id, auth.uid(), v_starts_at, p_expires_at, btrim(coalesce(p_internal_note, '')))
  returning id into v_assignment_id;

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
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  update public.custom_rank_assignments
     set revoked_at = now(), revoked_by = auth.uid()
   where id = p_assignment_id and revoked_at is null;
end;
$$;
revoke all on function public.admin_revoke_custom_rank(uuid) from public;
grant execute on function public.admin_revoke_custom_rank(uuid) to authenticated;

commit;

-- ── Moderación (M58) ─────────────────────────────────────────────────
create or replace function moderate_content(p_kind text, p_target uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare v_build uuid;
begin
  if not exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')) then
    raise exception 'not_allowed';
  end if;
  if p_kind = 'build' then
    if p_action = 'hide' then
      update builds set visibility = 'private', moderation_hidden = true where id = p_target;
    elsif p_action = 'delete' then
      delete from builds where id = p_target;
    end if;
  elsif p_kind = 'comment' and p_action in ('hide', 'delete') then
    update build_comments set deleted_at = now()
      where id = p_target and deleted_at is null
      returning build_id into v_build;
    if v_build is not null then
      update builds set comment_count = greatest(comment_count - 1, 0) where id = v_build;
    end if;
  end if;
end; $$;
revoke all on function moderate_content(text, uuid, text) from public, anon;
grant execute on function moderate_content(text, uuid, text) to authenticated;

-- ── Notificaciones (M57) ─────────────────────────────────────────────
-- Las crean triggers security definer (la RLS de notifications solo deja al
-- dueño leer/escribir las suyas). Nunca se avisa de acciones propias, y el
-- mismo aviso (tipo + autor + build/comentario) no se repite en 24 h, así
-- dar y quitar like varias veces no llena la campanita.
create or replace function push_notification(p_user uuid, p_type notification_type, p_actor uuid, p_build uuid, p_comment uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_actor is null or p_user = p_actor then return; end if;
  if exists (
    select 1 from notifications
    where user_id = p_user and type = p_type and actor_id = p_actor
      and build_id is not distinct from p_build and comment_id is not distinct from p_comment
      and created_at > now() - interval '1 day'
  ) then return; end if;
  insert into notifications (user_id, type, actor_id, build_id, comment_id)
  values (p_user, p_type, p_actor, p_build, p_comment);
end; $$;
revoke all on function push_notification(uuid, notification_type, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function notify_build_like() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform push_notification((select user_id from builds where id = NEW.build_id), 'build_liked', NEW.user_id, NEW.build_id, null);
  return null;
end; $$;
drop trigger if exists notify_on_build_like on build_likes;
create trigger notify_on_build_like after insert on build_likes for each row execute procedure notify_build_like();

create or replace function notify_build_comment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform push_notification((select user_id from builds where id = NEW.build_id), 'build_commented', NEW.user_id, NEW.build_id, NEW.id);
  return null;
end; $$;
drop trigger if exists notify_on_build_comment on build_comments;
create trigger notify_on_build_comment after insert on build_comments for each row execute procedure notify_build_comment();

create or replace function notify_build_rating() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform push_notification((select user_id from builds where id = NEW.build_id), 'build_rated', NEW.user_id, NEW.build_id, null);
  return null;
end; $$;
drop trigger if exists notify_on_build_rating on build_ratings;
create trigger notify_on_build_rating after insert on build_ratings for each row execute procedure notify_build_rating();

-- Remix: avisa al autor del original, con link al remix (solo si no es privado)
create or replace function notify_build_fork() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.fork_of is not null and NEW.visibility <> 'private' then
    perform push_notification((select user_id from builds where id = NEW.fork_of), 'build_forked', NEW.user_id, NEW.id, null);
  end if;
  return null;
end; $$;
drop trigger if exists notify_on_build_fork on builds;
create trigger notify_on_build_fork after insert on builds for each row execute procedure notify_build_fork();

create or replace function notify_comment_like() returns trigger language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select user_id, build_id into c from build_comments where id = NEW.comment_id;
  perform push_notification(c.user_id, 'comment_liked', NEW.user_id, c.build_id, NEW.comment_id);
  return null;
end; $$;
drop trigger if exists notify_on_comment_like on comment_likes;
create trigger notify_on_comment_like after insert on comment_likes for each row execute procedure notify_comment_like();

create or replace function notify_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform push_notification(NEW.following_id, 'new_follower', NEW.follower_id, null, null);
  return null;
end; $$;
drop trigger if exists notify_on_follow on follows;
create trigger notify_on_follow after insert on follows for each row execute procedure notify_follow();

-- ── Notificaciones en vivo (0.3.123, antes Postgres Changes en 0.3.112) ──
-- 0.3.123 — live notifications via Realtime Broadcast instead of Postgres
-- Changes. Postgres Changes makes Realtime poll realtime.list_changes() in
-- a loop (~68% of all DB time on the free instance); Broadcast from Database
-- is fed by streaming logical replication of realtime.messages, so idle
-- costs nothing. Each user listens on the private topic
-- 'notifications:<uid>'; the RLS policy below is checked once per channel
-- join (cached for the connection), never per message. No insert policy:
-- clients can't send on these topics. Idempotent.

create or replace function public.broadcast_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform realtime.send(
      jsonb_build_object('id', NEW.id),
      'notification',
      'notifications:' || NEW.user_id::text,
      true
    );
  exception when others then
    -- Live delivery is best-effort; the bell refetches on reconnect/focus.
    null;
  end;
  return null;
end; $$;
revoke all on function public.broadcast_notification() from public, anon, authenticated;

drop trigger if exists broadcast_on_notification on public.notifications;
create trigger broadcast_on_notification
  after insert on public.notifications
  for each row execute procedure public.broadcast_notification();

drop policy if exists "notif own topic" on realtime.messages;
create policy "notif own topic" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'notifications:' || (select auth.uid())::text
  );

-- ── Integridad y permisos (0.3.113) ───────────────────────────────────

-- 1. Profile counters (followers / following / builds) were frozen: the guard
--    that stops users from editing their own counters also reverted the
--    counter triggers, since inside a trigger the JWT role is still
--    'authenticated'. It now only applies to direct API writes (roles anon /
--    authenticated, not from another trigger); the counter triggers, the
--    service role and the SQL editor (the resync below) pass. Security
--    invoker on purpose, so current_user is the caller's role.
-- Extended (M188) to also freeze the streak columns: only bump_login_streak()
-- (security definer, so current_user here is its owner, not anon/authenticated)
-- may move them — a direct client PATCH is reverted to OLD like the counters.
create or replace function protect_profile_system_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if pg_trigger_depth() <= 1 and current_user in ('anon', 'authenticated') then
    NEW.role                  := OLD.role;
    NEW.followers_count       := OLD.followers_count;
    NEW.following_count       := OLD.following_count;
    NEW.builds_count          := OLD.builds_count;
    NEW.login_streak_current  := OLD.login_streak_current;
    NEW.login_streak_best     := OLD.login_streak_best;
    NEW.last_active_date      := OLD.last_active_date;
  end if;
  return NEW;
end;
$$;

-- Resync the frozen counters.
update profiles p set
  followers_count = s.followers, following_count = s.following, builds_count = s.builds
from (
  select pr.id,
    (select count(*) from follows f where f.following_id = pr.id) as followers,
    (select count(*) from follows f where f.follower_id  = pr.id) as following,
    (select count(*) from builds b  where b.user_id      = pr.id) as builds
  from profiles pr
) s
where s.id = p.id
  and (p.followers_count, p.following_count, p.builds_count) is distinct from (s.followers, s.following, s.builds);

-- 2. Build owners could write their own counters (like_count, avg_rating,
--    view_count…) with a direct PATCH/INSERT. Only the editable columns stay
--    writable; counters are reset on insert. The counter triggers are
--    security definer, so they keep working.
revoke update on builds from authenticated;
grant update (name, description, slug, game_version, class_slug, gender, level, visibility, snapshot) on builds to authenticated;

create or replace function reset_build_counters()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  NEW.like_count        := 0;
  NEW.bookmark_count    := 0;
  NEW.comment_count     := 0;
  NEW.view_count        := 0;
  NEW.avg_rating        := 0;
  NEW.rating_count      := 0;
  NEW.moderation_hidden := false;
  return NEW;
end;
$$;
drop trigger if exists before_build_insert_counters on builds;
create trigger before_build_insert_counters before insert on builds for each row execute procedure reset_build_counters();

-- 3. Like / bookmark / follow / comment-like rows could be UPDATEd (moving a
--    like to another build), which the INSERT/DELETE counter triggers don't
--    see. Those rows are insert/delete only; a rating can only change its value.
revoke update on build_likes, build_bookmarks, follows, comment_likes from authenticated;
revoke update on build_ratings from authenticated;
grant update (rating) on build_ratings to authenticated;

-- 4. Comments: authors could un-hide a moderated comment or edit like_count
--    (the app never edits comments), and hidden comments plus comments on
--    private builds were readable through the API.
revoke update on build_comments from authenticated;
drop policy if exists "comments read" on build_comments;
create policy "comments read" on build_comments for select using (
  deleted_at is null
  and exists (select 1 from builds b where b.id = build_id
              and (b.visibility in ('public', 'unlisted') or b.user_id = auth.uid()))
);
drop policy if exists "comments mod read" on build_comments;
create policy "comments mod read" on build_comments for select
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));

-- Resync build counters that the update paths above could have skewed.
update builds b set
  like_count = s.likes, bookmark_count = s.bookmarks, comment_count = s.comments,
  rating_count = s.ratings, avg_rating = s.avg
from (
  select bb.id,
    (select count(*) from build_likes     l where l.build_id = bb.id) as likes,
    (select count(*) from build_bookmarks k where k.build_id = bb.id) as bookmarks,
    (select count(*) from build_comments  c where c.build_id = bb.id and c.deleted_at is null) as comments,
    (select count(*) from build_ratings   r where r.build_id = bb.id) as ratings,
    coalesce((select round(avg(r.rating)::numeric, 2) from build_ratings r where r.build_id = bb.id), 0) as avg
  from builds bb
) s
where s.id = b.id
  and (b.like_count, b.bookmark_count, b.comment_count, b.rating_count, b.avg_rating)
      is distinct from (s.likes, s.bookmarks, s.comments, s.ratings, s.avg);

-- 5. generate_slug ran as the caller, so RLS hid other users' private slugs
--    and publishing could collide with one (unique violation).
alter function generate_slug(text) security definer;
alter function generate_slug(text) set search_path = public;

-- 6. record_view trusted the user id sent by the client and counted views
--    of builds the caller can't see.
create or replace function record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid();
begin
  if not exists (select 1 from builds where id = p_build_id
                 and (visibility in ('public', 'unlisted') or user_id = v_user)) then
    return;
  end if;
  if not exists (
    select 1 from build_view_events
    where build_id = p_build_id
      and (user_id = v_user or ip_hash = p_ip_hash)
      and viewed_at > now() - interval '1 hour'
  ) then
    insert into build_view_events(build_id, user_id, ip_hash)
    values (p_build_id, v_user, p_ip_hash);
    update builds set view_count = view_count + 1 where id = p_build_id;
  end if;
end; $$;

-- 7. security definer functions must pin search_path (Supabase linter:
--    function_search_path_mutable).
alter function handle_new_user()               set search_path = public;
alter function sync_like_count()               set search_path = public;
alter function sync_rating_stats()             set search_path = public;
alter function sync_bookmark_count()           set search_path = public;
alter function sync_comment_count()            set search_path = public;
alter function sync_comment_like_count()       set search_path = public;
alter function sync_follow_counts()            set search_path = public;
alter function get_total_builds_count()        set search_path = public;
alter function get_community_stats()           set search_path = public;


-- 0.3.114 — updating a build failed with 42P17 "infinite recursion detected
-- in policy for relation builds" (every owner update since 0.3.112).
-- Idempotent: safe to run more than once.

-- Postgres refuses a policy on `builds` whose subquery reads `builds` when
-- the policies applied to that inner read have a subquery of their own. The
-- "builds update" WITH CHECK read `builds b`, and since 0.3.112 the SELECT
-- policy "builds mod read" has an EXISTS on profiles, so every UPDATE failed.
--
-- auth.uid() and is_moderator() are wrapped in (select …) so Postgres runs
-- them once per query (an InitPlan) instead of once per row — Supabase's
-- RLS performance guidance. The wrapper reads no table, so it cannot recurse.

-- 1. Moderator check as a function, so no builds policy reads another table.
create or replace function is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('moderator', 'admin'));
$$;
grant execute on function is_moderator() to anon, authenticated;

drop policy if exists "builds read" on builds;
create policy "builds read" on builds for select
  using (visibility in ('public', 'unlisted') or (select auth.uid()) = user_id);

drop policy if exists "builds mod read" on builds;
create policy "builds mod read" on builds for select using ((select is_moderator()));

drop policy if exists "builds insert" on builds;
create policy "builds insert" on builds for insert
  with check ((select auth.uid()) = user_id and is_featured = false);

-- 2. The UPDATE policy no longer reads builds. is_featured and
--    moderation_hidden are outside the column-level UPDATE grant (0.3.113),
--    so owners can't change them anyway; a hidden build must stay private.
drop policy if exists "builds update" on builds;
create policy "builds update" on builds for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (not moderation_hidden or visibility = 'private'));

drop policy if exists "builds delete" on builds;
create policy "builds delete" on builds for delete
  using ((select auth.uid()) = user_id);

-- 3. Every failed update attempt archived a copy of the unchanged build in
--    build_snapshots (the app archived before updating; fixed in the app).
--    Drop those copies: keep the oldest of identical versions per build.
delete from build_snapshots s
using build_snapshots t
where s.build_id = t.build_id
  and s.snapshot = t.snapshot
  and s.label is not distinct from t.label
  and (s.created_at, s.id) > (t.created_at, t.id);


-- 0.3.114 — rating a build failed with "permission denied for table
-- build_ratings" since 0.3.113.
-- Idempotent: safe to run more than once.

-- The app saves a rating with an upsert: INSERT … ON CONFLICT DO UPDATE SET
-- build_id, user_id, rating. Postgres requires UPDATE on every column in that
-- SET, even on a first rating, and 0.3.113 only granted UPDATE (rating).
-- The key columns get the grant back, and a trigger keeps them unchanged, so
-- a rating still cannot be moved to another build or user.
grant update (build_id, user_id, rating) on build_ratings to authenticated;

create or replace function keep_rating_keys()
returns trigger language plpgsql set search_path = public as $$
begin
  if NEW.build_id is distinct from OLD.build_id or NEW.user_id is distinct from OLD.user_id then
    raise exception 'a rating cannot be moved to another build or user' using errcode = '42501';
  end if;
  return NEW;
end;
$$;
drop trigger if exists before_rating_keys on build_ratings;
create trigger before_rating_keys before update on build_ratings
  for each row execute procedure keep_rating_keys();


-- 0.3.115 — unlisted builds by link only, moderation restore / feature,
-- remix notifications when a remix goes public.
-- Idempotent: safe to run more than once.

-- 1. Unlisted builds used to be readable by anyone, so the API could list
--    them all (?visibility=eq.unlisted). Now one is readable only when the
--    request names it — the app sends the build id in the x-build-id header
--    when a build is opened by its link — or when it is in the caller's own
--    bookmarks or collections (added from that link). Their likes / ratings
--    rows, which exposed build ids to everyone, are readable by their author
--    only (the app never reads anyone else's), and a public collection only
--    lists builds the visitor can read.
create or replace function requested_build_id()
returns uuid language sql stable set search_path = public as $$
  select case when h ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then h::uuid end
  from (select nullif(current_setting('request.headers', true), '')::json->>'x-build-id' as h) r;
$$;
grant execute on function requested_build_id() to anon, authenticated;

create or replace function in_my_lists(p_build uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from build_bookmarks where user_id = auth.uid() and build_id = p_build)
    or exists (select 1 from collection_builds cb join collections c on c.id = cb.collection_id
               where cb.build_id = p_build and c.user_id = auth.uid())
  );
$$;
grant execute on function in_my_lists(uuid) to anon, authenticated;
create index if not exists idx_collection_builds_build on collection_builds(build_id);

drop policy if exists "builds read" on builds;
create policy "builds read" on builds for select using (
  visibility = 'public'
  or (select auth.uid()) = user_id
  or (visibility = 'unlisted' and (id = (select requested_build_id()) or in_my_lists(id)))
);

drop policy if exists "likes read" on build_likes;
drop policy if exists "ratings read" on build_ratings;

drop policy if exists "col_builds read" on collection_builds;
create policy "col_builds read" on collection_builds for select using (
  exists (select 1 from collections where id = collection_id and (is_public or (select auth.uid()) = user_id))
  and exists (select 1 from builds where id = build_id)
);

-- 2. Moderation: undo a hide (build: clears the flag, stays private until
--    its owner publishes it again; comment: visible again), and admins can
--    feature / unfeature a public build.
create or replace function moderate_content(p_kind text, p_target uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare v_build uuid;
begin
  if not exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')) then
    raise exception 'not_allowed';
  end if;
  if p_kind = 'build' then
    if p_action = 'hide' then
      update builds set visibility = 'private', moderation_hidden = true where id = p_target;
    elsif p_action = 'delete' then
      delete from builds where id = p_target;
    elsif p_action = 'restore' then
      update builds set moderation_hidden = false where id = p_target;
    end if;
  elsif p_kind = 'comment' and p_action in ('hide', 'delete') then
    update build_comments set deleted_at = now()
      where id = p_target and deleted_at is null
      returning build_id into v_build;
    if v_build is not null then
      update builds set comment_count = greatest(comment_count - 1, 0) where id = v_build;
    end if;
  elsif p_kind = 'comment' and p_action = 'restore' then
    update build_comments set deleted_at = null
      where id = p_target and deleted_at is not null
      returning build_id into v_build;
    if v_build is not null then
      update builds set comment_count = comment_count + 1 where id = v_build;
    end if;
  end if;
end; $$;
revoke all on function moderate_content(text, uuid, text) from public, anon;
grant execute on function moderate_content(text, uuid, text) to authenticated;

create or replace function set_build_featured(p_build uuid, p_featured boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
    raise exception 'not_allowed';
  end if;
  update builds set is_featured = p_featured
    where id = p_build and (visibility = 'public' or not p_featured);
end; $$;
revoke all on function set_build_featured(uuid, boolean) from public, anon;
grant execute on function set_build_featured(uuid, boolean) to authenticated;

-- 3. A remix created private and published later now notifies the original
--    author too (it only fired on insert).
create or replace function notify_build_fork() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.fork_of is not null and NEW.visibility <> 'private'
     and (TG_OP = 'INSERT' or OLD.visibility = 'private') then
    perform push_notification((select user_id from builds where id = NEW.fork_of), 'build_forked', NEW.user_id, NEW.id, null);
  end if;
  return null;
end; $$;
drop trigger if exists notify_on_build_fork on builds;
create trigger notify_on_build_fork after insert or update of visibility on builds
  for each row execute procedure notify_build_fork();

-- Sequences of serial / identity columns (tags.id, forge_runs.id): the API
-- roles need them for inserts, as the old default grants gave.
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- ── Rendimiento: updated_at, índices y RLS (0.3.123, M140) ───────────
-- Va al final a propósito: el bloque de RLS reescribe todas las políticas
-- ya creadas arriba.
-- 0.3.123 — performance pass (M140): content-only builds.updated_at, the
-- indexes the app's queries and FK cascades were missing, and RLS that
-- evaluates auth.uid() / is_moderator() / requested_build_id() once per
-- query instead of once per row. Idempotent.

-- 1. builds.updated_at moved on every view, like, rating and comment (the
--    counter triggers UPDATE builds), and the Worker uses it as the OG
--    image ?v= — so each view re-rendered the preview image and busted
--    Discord/WhatsApp caches. Only content changes count now.
create or replace function public.touch_build_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (NEW.name, NEW.description, NEW.slug, NEW.game_version, NEW.class_slug, NEW.gender, NEW.level, NEW.visibility, NEW.snapshot)
     is distinct from
     (OLD.name, OLD.description, OLD.slug, OLD.game_version, OLD.class_slug, OLD.gender, OLD.level, OLD.visibility, OLD.snapshot) then
    NEW.updated_at = now();
  end if;
  return NEW;
end; $$;
drop trigger if exists builds_updated_at on public.builds;
create trigger builds_updated_at before update on public.builds
  for each row execute procedure public.touch_build_updated_at();

-- 2. Explore sorts by <metric> desc, id asc. The "all classes" view had no
--    usable index (all four started with class_slug) and the class ones
--    lacked the id tie-breaker.
drop index if exists public.idx_builds_explore_rating;
drop index if exists public.idx_builds_explore_likes;
drop index if exists public.idx_builds_explore_recent;
drop index if exists public.idx_builds_explore_views;
create index if not exists idx_builds_public_rating on public.builds(avg_rating desc, id) where visibility = 'public';
create index if not exists idx_builds_public_likes  on public.builds(like_count desc, id) where visibility = 'public';
create index if not exists idx_builds_public_recent on public.builds(created_at desc, id) where visibility = 'public';
create index if not exists idx_builds_public_views  on public.builds(view_count desc, id) where visibility = 'public';
create index if not exists idx_builds_class_rating  on public.builds(class_slug, avg_rating desc, id) where visibility = 'public';
create index if not exists idx_builds_class_likes   on public.builds(class_slug, like_count desc, id) where visibility = 'public';
create index if not exists idx_builds_class_recent  on public.builds(class_slug, created_at desc, id) where visibility = 'public';
create index if not exists idx_builds_class_views   on public.builds(class_slug, view_count desc, id) where visibility = 'public';

-- My Builds orders by created_at; nothing orders builds by updated_at.
drop index if exists public.idx_builds_user;
create index if not exists idx_builds_user_created on public.builds(user_id, created_at desc);

-- 3. Lookups by build/comment/user that only had the (user_id, …) primary
--    key: history on every detail view, rating stats on every rating, the
--    profile comment count, a user's collections, and the FK columns that
--    ON DELETE CASCADE / SET NULL scan when a build, comment or profile goes.
create index if not exists idx_build_snapshots_build  on public.build_snapshots(build_id, created_at desc);
create index if not exists idx_build_ratings_build    on public.build_ratings(build_id);
create index if not exists idx_build_likes_build      on public.build_likes(build_id);
create index if not exists idx_build_bookmarks_build  on public.build_bookmarks(build_id);
create index if not exists idx_comment_likes_comment  on public.comment_likes(comment_id);
create index if not exists idx_comments_user          on public.build_comments(user_id) where deleted_at is null;
create index if not exists idx_collections_user       on public.collections(user_id, updated_at desc);
create index if not exists idx_build_tags_tag         on public.build_tags(tag_id);
create index if not exists idx_build_reports_build    on public.build_reports(build_id);
create index if not exists idx_comment_reports_comment on public.comment_reports(comment_id);
create index if not exists idx_notifications_build    on public.notifications(build_id) where build_id is not null;
create index if not exists idx_notifications_comment  on public.notifications(comment_id) where comment_id is not null;
create index if not exists idx_notifications_actor    on public.notifications(actor_id) where actor_id is not null;
create index if not exists idx_profiles_pinned_build  on public.profiles(pinned_build_id) where pinned_build_id is not null;

-- Same columns as their primary key: pure write overhead.
drop index if exists public.idx_slug_redirects;
drop index if exists public.idx_follows_follower;

-- 4. A bare auth.uid() in a policy runs once per row; wrapped in a scalar
--    subquery Postgres runs it once per query (initPlan). Rewrites every
--    public policy as it currently stands in the database, so later
--    migrations' policy changes are kept; already-wrapped calls (deparsed
--    as "( SELECT auth.uid() AS uid)") are left alone.
do $$
declare
  p record;
  fn constant text := '(?<!SELECT )((?:auth\.uid|(?:public\.)?is_moderator|(?:public\.)?requested_build_id)\(\))';
  q text;
  c text;
begin
  for p in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := regexp_replace(p.qual, fn, '(select \1)', 'g');
    c := regexp_replace(p.with_check, fn, '(select \1)', 'g');
    if q is distinct from p.qual then
      execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, q);
    end if;
    if c is distinct from p.with_check then
      execute format('alter policy %I on %I.%I with check (%s)', p.policyname, p.schemaname, p.tablename, c);
    end if;
  end loop;
end $$;

-- ── Rendimiento: trabajo del cliente al servidor (0.3.123, M140) ──────
-- 0.3.123 — performance pass (M140): work the client did in several round
-- trips moves into the database. Run it BEFORE deploying 0.3.123: the new
-- client no longer archives versions itself. (The old client keeps working
-- on top of it: it sees the version already archived and skips its copy.)
-- Idempotent.

-- 1. Version history. updateBuild made 5–6 requests per save (read the old
--    snapshot, update, read the newest archived one, insert, list the stale
--    ones, delete them) and downloaded two snapshots. A trigger does it in
--    the update itself. jsonb equality ignores key order, so a snapshot that
--    only differs in key order isn't archived.
create or replace function public.archive_build_version() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if not exists (
      select 1 from (
        select snapshot from build_snapshots where build_id = OLD.id order by created_at desc, id limit 1
      ) newest where newest.snapshot = OLD.snapshot
    ) then
      insert into build_snapshots (build_id, snapshot, label) values (OLD.id, OLD.snapshot, OLD.name);
      delete from build_snapshots where id in (
        select id from build_snapshots where build_id = OLD.id order by created_at desc, id offset 3
      );
    end if;
  exception when others then
    -- History is best effort: never fail the save because of it.
    null;
  end;
  return null;
end; $$;
revoke all on function public.archive_build_version() from public, anon, authenticated;
drop trigger if exists archive_build_version on public.builds;
create trigger archive_build_version after update of snapshot on public.builds
  for each row when (OLD.snapshot is distinct from NEW.snapshot)
  execute procedure public.archive_build_version();

-- 2. Views. Anonymous visitors had no identity (the client always sent
--    p_ip_hash = null), so every refresh inserted an event and bumped
--    view_count, and build_view_events was never pruned. Anonymous visitors
--    are now told apart by a per-build, per-day hash of IP + user agent from
--    the request headers (neither is stored), and each recorded view prunes
--    that build's events older than the 1-hour window, the only part read.
create or replace function public.record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user    uuid := auth.uid();
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip      text;
  v_visitor text;
begin
  if not exists (select 1 from builds where id = p_build_id
                 and (visibility in ('public', 'unlisted') or user_id = v_user)) then
    return;
  end if;
  if v_user is null then
    v_ip := nullif(trim(coalesce(v_headers->>'cf-connecting-ip', v_headers->>'x-real-ip',
                                 split_part(v_headers->>'x-forwarded-for', ',', 1))), '');
    if v_ip is not null then
      v_visitor := md5(p_build_id::text || current_date::text || v_ip || coalesce(v_headers->>'user-agent', ''));
    end if;
  end if;
  if not exists (
    select 1 from build_view_events
    where build_id = p_build_id
      and (user_id = v_user or ip_hash = v_visitor)
      and viewed_at > now() - interval '1 hour'
  ) then
    insert into build_view_events(build_id, user_id, ip_hash)
    values (p_build_id, v_user, v_visitor);
    update builds set view_count = view_count + 1 where id = p_build_id;
    delete from build_view_events where build_id = p_build_id and viewed_at <= now() - interval '1 hour';
  end if;
end; $$;
delete from public.build_view_events where viewed_at <= now() - interval '1 hour';

-- 3. Community stats: 8 full aggregates (3 scans of builds, 2 of the
--    append-only forge_runs log) on every Explore visit. Cached in one row
--    for 5 minutes; the first call after that recomputes it.
create table if not exists public.community_stats_cache (
  id           boolean primary key default true check (id),
  stats        jsonb not null,
  refreshed_at timestamptz not null default now()
);
grant select, insert, update, delete on public.community_stats_cache to service_role;
alter table public.community_stats_cache enable row level security;

create or replace function public.get_community_stats()
returns table(
  users_count          bigint,
  builds_count         bigint,
  public_builds_count  bigint,
  likes_count          bigint,
  views_count          bigint,
  builds_this_week     bigint,
  forge_runs_count     bigint,
  forge_finished_count bigint
)
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  select c.stats into v from community_stats_cache c where c.refreshed_at > now() - interval '5 minutes';
  if v is null then
    select to_jsonb(s) into v from (
      select
        (select count(*) from profiles)                                            as users_count,
        (select count(*) from builds)                                              as builds_count,
        (select count(*) from builds where visibility = 'public')                  as public_builds_count,
        (select count(*) from build_likes)                                         as likes_count,
        (select coalesce(sum(view_count), 0) from builds)                          as views_count,
        (select count(*) from builds where created_at >= now() - interval '7 days') as builds_this_week,
        (select count(*) from forge_runs)                                          as forge_runs_count,
        (select count(*) from forge_runs where finished)                           as forge_finished_count
    ) s;
    insert into community_stats_cache (id, stats, refreshed_at) values (true, v, now())
      on conflict (id) do update set stats = excluded.stats, refreshed_at = excluded.refreshed_at;
  end if;
  return query select
    (v->>'users_count')::bigint, (v->>'builds_count')::bigint, (v->>'public_builds_count')::bigint,
    (v->>'likes_count')::bigint, (v->>'views_count')::bigint, (v->>'builds_this_week')::bigint,
    (v->>'forge_runs_count')::bigint, (v->>'forge_finished_count')::bigint;
end; $$;
grant execute on function public.get_community_stats() to anon, authenticated;

-- 4. Build detail: the signed-in viewer's like, bookmark, rating and liked
--    comments in one round trip instead of four. Security invoker: the
--    same RLS as the four separate queries applies.
create or replace function public.get_build_viewer_state(p_build_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'liked',      exists (select 1 from build_likes where build_id = p_build_id and user_id = (select auth.uid())),
    'bookmarked', exists (select 1 from build_bookmarks where build_id = p_build_id and user_id = (select auth.uid())),
    'rating',     (select rating from build_ratings where build_id = p_build_id and user_id = (select auth.uid())),
    'comment_likes', coalesce((
      select jsonb_agg(cl.comment_id)
      from comment_likes cl join build_comments c on c.id = cl.comment_id
      where c.build_id = p_build_id and cl.user_id = (select auth.uid())
    ), '[]'::jsonb)
  )
$$;
revoke all on function public.get_build_viewer_state(uuid) from public, anon;
grant execute on function public.get_build_viewer_state(uuid) to authenticated;

-- 5. Public profile: builds count + likes received, public comment count,
--    admin-assigned ranks (plural, M188), streak/activity high-water marks
--    and exclusive picks in one round trip instead of several. Security
--    invoker: the same RLS as the separate queries applies. Frame/badge
--    tier is a pure function of the two `_best` values on the client — no
--    tier lookup needed here, so a new tier never needs a migration.
create or replace function public.get_public_profile_summary(p_user_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ranks',                coalesce((select jsonb_agg(to_jsonb(r)) from get_public_custom_ranks(p_user_id) r), '[]'::jsonb),
    'login_streak_best',     (select login_streak_best from profiles where id = p_user_id),
    'exclusive_avatar_slug', (select exclusive_avatar_slug from profiles where id = p_user_id),
    'exclusive_banner_slug', (select exclusive_banner_slug from profiles where id = p_user_id),
    'build_count',   (select count(*) from builds where user_id = p_user_id and visibility = 'public'),
    'like_count',    (select coalesce(sum(like_count), 0) from builds where user_id = p_user_id and visibility = 'public'),
    'comment_count', (select count(*) from build_comments c join builds b on b.id = c.build_id
                      where c.user_id = p_user_id and c.deleted_at is null and b.visibility = 'public')
  )
$$;
revoke all on function public.get_public_profile_summary(uuid) from public;
grant execute on function public.get_public_profile_summary(uuid) to anon, authenticated;


-- ══ 0.3.135 — security audit fixes (supabase/migrations/20261027000000_security_audit_fixes.sql) ══

begin;

-- 1. INSERT kept the table-wide grant, so a client could POST server-owned
--    columns the 0.3.113 pass only locked for UPDATE: a comment with
--    like_count = 999999, a comment inserted already soft-deleted (invisible,
--    yet it bumped the build's comment_count, and moderators could not undo
--    it), or a build dated 2999 that stays first in Explore's "recent" sort.
create or replace function public.reset_comment_system_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  NEW.like_count := 0;
  NEW.deleted_at := null;
  NEW.created_at := now();
  NEW.updated_at := now();
  return NEW;
end;
$$;
drop trigger if exists before_comment_insert_reset on public.build_comments;
create trigger before_comment_insert_reset before insert on public.build_comments
  for each row execute procedure public.reset_comment_system_fields();

create or replace function public.reset_build_counters()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  NEW.like_count        := 0;
  NEW.bookmark_count    := 0;
  NEW.comment_count     := 0;
  NEW.view_count        := 0;
  NEW.avg_rating        := 0;
  NEW.rating_count      := 0;
  NEW.moderation_hidden := false;
  NEW.created_at        := now();
  NEW.updated_at        := now();
  return NEW;
end;
$$;

-- A moderator hide already takes the comment out of comment_count; the
-- author deleting that hidden row afterwards must not take it out twice.
create or replace function public.sync_comment_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if TG_OP = 'INSERT' then
    update builds set comment_count = comment_count + 1 where id = NEW.build_id;
  elsif OLD.deleted_at is null then
    update builds set comment_count = greatest(comment_count - 1, 0) where id = OLD.build_id;
  end if;
  return null;
end;
$$;

-- Reports: status and reviewer belong to the moderation flow, not the reporter.
create or replace function public.reset_report_review_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  NEW.status      := 'pending';
  NEW.reviewed_by := null;
  NEW.reviewed_at := null;
  NEW.created_at  := now();
  return NEW;
end;
$$;
drop trigger if exists before_build_report_insert on public.build_reports;
create trigger before_build_report_insert before insert on public.build_reports
  for each row execute procedure public.reset_report_review_fields();
drop trigger if exists before_comment_report_insert on public.comment_reports;
create trigger before_comment_report_insert before insert on public.comment_reports
  for each row execute procedure public.reset_report_review_fields();

-- 2. An assignment closed ahead of time by a scheduled reassignment has a
--    future revoked_at: it is still active everywhere (`revoked_at is null or
--    revoked_at > now()`), but revoke only matched `revoked_at is null`, so it
--    silently did nothing and the admin page reported success.
create or replace function public.admin_revoke_custom_rank(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  update public.custom_rank_assignments
     set revoked_at = now(), revoked_by = auth.uid()
   where id = p_assignment_id and (revoked_at is null or revoked_at > now());
  if not found then
    raise exception 'assignment_not_revocable' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.admin_revoke_custom_rank(uuid) from public;
grant execute on function public.admin_revoke_custom_rank(uuid) to authenticated;

-- 3. Anonymous views were deduplicated on IP + user agent; the user agent is
--    whatever the caller sends, so rotating it counted every request, and with
--    no IP header every call counted. Key on the gateway-provided IP only and
--    don't count an anonymous view that has none.
create or replace function public.record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user    uuid := auth.uid();
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip      text;
  v_visitor text;
begin
  if not exists (select 1 from builds where id = p_build_id
                 and (visibility in ('public', 'unlisted') or user_id = v_user)) then
    return;
  end if;
  if v_user is null then
    v_ip := nullif(trim(coalesce(v_headers->>'cf-connecting-ip', v_headers->>'x-real-ip',
                                 split_part(v_headers->>'x-forwarded-for', ',', 1))), '');
    if v_ip is null then
      return;
    end if;
    v_visitor := md5(p_build_id::text || current_date::text || v_ip);
  end if;
  if not exists (
    select 1 from build_view_events
    where build_id = p_build_id
      and (user_id = v_user or ip_hash = v_visitor)
      and viewed_at > now() - interval '1 hour'
  ) then
    insert into build_view_events(build_id, user_id, ip_hash)
    values (p_build_id, v_user, v_visitor);
    update builds set view_count = view_count + 1 where id = p_build_id;
    delete from build_view_events where build_id = p_build_id and viewed_at <= now() - interval '1 hour';
  end if;
end; $$;
revoke all on function public.record_view(uuid, uuid, text) from public;
grant execute on function public.record_view(uuid, uuid, text) to anon, authenticated;

-- 4. Forge runs: the 3 s throttle only applied with a session, so anonymous
--    callers could insert rows without limit, and every anonymous caller was
--    the "same session" for finish_forge_run (null is not distinct from null).
--    Anonymous runs are now tied to a per-day hash of the caller's IP.
alter table public.forge_runs add column if not exists visitor text;

create or replace function public.forge_visitor() returns text
language sql stable set search_path = public as $$
  select case when auth.uid() is null then (
    select md5(current_date::text || ip) from (
      select nullif(trim(coalesce(h->>'cf-connecting-ip', h->>'x-real-ip',
                                  split_part(h->>'x-forwarded-for', ',', 1))), '') as ip
      from (select nullif(current_setting('request.headers', true), '')::json as h) headers
    ) client where ip is not null
  ) end
$$;
revoke all on function public.forge_visitor() from public;

create or replace function public.start_forge_run(p_intensity text, p_transcendence boolean, p_requirements int)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_id      bigint;
  v_visitor text := forge_visitor();
begin
  if auth.uid() is null and v_visitor is null then
    return null;
  end if;
  if exists (
    select 1 from forge_runs
    where created_at > now() - interval '3 seconds'
      and (user_id = auth.uid() or (user_id is null and visitor = v_visitor))
  ) then
    return null;
  end if;
  insert into forge_runs (user_id, visitor, intensity, transcendence, requirements)
  values (auth.uid(), v_visitor, p_intensity, p_transcendence, least(greatest(p_requirements, 0), 100))
  returning id into v_id;
  return v_id;
end; $$;
revoke all on function public.start_forge_run(text, boolean, int) from public;
grant execute on function public.start_forge_run(text, boolean, int) to anon, authenticated;

create or replace function public.finish_forge_run(p_id bigint, p_all_met boolean, p_seconds int)
returns void language plpgsql security definer set search_path = public as $$
declare v_visitor text := forge_visitor();
begin
  update forge_runs
     set finished = true, all_met = p_all_met, seconds = least(greatest(p_seconds, 0), 86400)
   where id = p_id and not finished
     and created_at > now() - interval '1 day'
     and (user_id = auth.uid() or (user_id is null and auth.uid() is null and visitor = v_visitor));
end; $$;
revoke all on function public.finish_forge_run(bigint, boolean, int) from public;
grant execute on function public.finish_forge_run(bigint, boolean, int) to anon, authenticated;

-- 5. slug_redirects maps old slugs to build ids for every build, private and
--    unlisted included. No client writes it today, but once one does, the
--    rows must not list ids the reader couldn't otherwise see.
drop policy if exists "slugs read" on public.slug_redirects;
create policy "slugs read" on public.slug_redirects for select
  using (exists (select 1 from public.builds b where b.id = build_id));

-- 6. Avatars: type and size were only checked in the browser, so the public
--    bucket accepted any file sent straight to the Storage API.
update storage.buckets
   set file_size_limit = 2097152,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
 where id = 'avatars';

commit;

-- Privacy retention (M157). The Privacy Policy promises that the pseudonymous
-- visitor identifiers are short-lived:
--   * build_view_events.ip_hash (view dedup) is gone within 2 hours. Rows were
--     only pruned when the same build got another view, so a build nobody
--     opened again kept its hashes forever.
--   * forge_runs.visitor (md5 of the day + IP for signed-out optimizer runs)
--     is gone within 2 days. It is only read for 1 day (finish_forge_run) and
--     3 seconds (start_forge_run spam guard); an md5 of an IPv4 address and a
--     known date is cheap to reverse, so keeping it is keeping the IP.
-- An hourly pg_cron job enforces both.

create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.purge_visitor_identifiers()
returns void language sql security definer set search_path = public as $$
  delete from public.build_view_events where viewed_at <= now() - interval '1 hour';
  update public.forge_runs set visitor = null
   where visitor is not null and created_at <= now() - interval '1 day';
$$;
revoke all on function public.purge_visitor_identifiers() from public, anon, authenticated;

-- Same name replaces the existing job, so re-running this file is safe.
select cron.schedule('purge-visitor-identifiers', '17 * * * *', 'select public.purge_visitor_identifiers()');

select public.purge_visitor_identifiers();

-- M188 — exclusive reward catalog (daily login streak).
-- Not merged into profile_avatar_catalog/profile_banner_catalog below:
-- their path CHECK constraints are deliberately narrow
-- (/avatars/classes/v{n}/<slug>-(m|f).webp, /banners/locations/v{n}/<slug>.webp)
-- and exclusive assets (/avatars|banners/exclusive/v1/<slug>.webp,
-- docs/brand/emblematic-rewards/) don't match that shape. Real asset paths
-- live only in the TS mirror (src/features/profile/exclusiveRewards.ts) —
-- the DB only needs the threshold to judge entitlement.
begin;

create table if not exists public.exclusive_rewards (
  slug        text primary key check (slug ~ '^[a-z][a-z0-9_]*$'),
  threshold   int not null check (threshold > 0),
  sort_order  smallint not null default 100,
  created_at  timestamptz not null default now()
);
grant all on public.exclusive_rewards to service_role;
alter table public.exclusive_rewards enable row level security;
revoke all on table public.exclusive_rewards from public, anon, authenticated;
grant select on table public.exclusive_rewards to anon, authenticated;
drop policy if exists "exclusive rewards public read" on public.exclusive_rewards;
create policy "exclusive rewards public read" on public.exclusive_rewards for select using (true);

insert into public.exclusive_rewards (slug, threshold, sort_order) values
  ('kerubim',  7,   10),
  ('joris', 14, 12),
  ('atcham', 21, 14),
  ('julith',   30,  20),
  ('bakara', 45, 22),
  ('jahash', 60, 24),
  ('otomai', 90, 26),
  ('bakara_tipsy', 90, 27),
  ('goultard', 100, 30),
  ('bakara_drunk_book', 120, 31),
  ('dathura', 150, 32),
  ('bakara_drunk_lecture', 180, 33),
  ('djaul', 200, 34),
  ('bakara_drunk_toast', 240, 35),
  ('jiva', 270, 36),
  ('ogrest',   365, 40)
on conflict (slug) do nothing;

alter table public.profiles add constraint profiles_exclusive_avatar_fkey
  foreign key (exclusive_avatar_slug) references public.exclusive_rewards(slug)
  on update restrict on delete restrict;
alter table public.profiles add constraint profiles_exclusive_banner_fkey
  foreign key (exclusive_banner_slug) references public.exclusive_rewards(slug)
  on update restrict on delete restrict;

-- Entitlement check, enforced regardless of which client code path writes
-- the column (same reasoning as check_build_limit() below). Only runs when
-- a slug actually changes to a non-null value — clearing it back to null
-- (switching back to a regular avatar/banner) is always free.
--
-- Checked against OLD.login_streak_best, never NEW: "profiles own write" is
-- row-level RLS only, so a client could PATCH login_streak_best and
-- exclusive_avatar_slug in the same request — reading NEW would let that
-- request grant its own eligibility. OLD is the row before this statement,
-- so it can't be inflated by the write that's trying to spend it.
-- (login_streak_best is also frozen against direct writes in
-- protect_profile_system_fields — this check doesn't depend on that freeze
-- either, but keeps working alongside it.)
create or replace function public.check_exclusive_reward_claim()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r public.exclusive_rewards;
begin
  if NEW.exclusive_avatar_slug is not null and NEW.exclusive_avatar_slug is distinct from OLD.exclusive_avatar_slug then
    select * into r from public.exclusive_rewards where slug = NEW.exclusive_avatar_slug;
    if r is null or OLD.login_streak_best < r.threshold then
      raise exception 'EXCLUSIVE_REWARD_LOCKED';
    end if;
  end if;

  if NEW.exclusive_banner_slug is not null and NEW.exclusive_banner_slug is distinct from OLD.exclusive_banner_slug then
    select * into r from public.exclusive_rewards where slug = NEW.exclusive_banner_slug;
    if r is null or OLD.login_streak_best < r.threshold then
      raise exception 'EXCLUSIVE_REWARD_LOCKED';
    end if;
  end if;

  return NEW;
end; $$;
drop trigger if exists before_profile_exclusive_claim on public.profiles;
create trigger before_profile_exclusive_claim before update on public.profiles
  for each row execute procedure public.check_exclusive_reward_claim();

-- Bumps the caller's own daily streak — idempotent per UTC calendar day
-- (safe to call on every app load, not just once). `for update` serializes
-- concurrent calls for the same account (e.g. two open tabs) instead of a
-- lost update.
create or replace function public.bump_login_streak() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_last    date;
  v_current int;
  v_best    int;
  v_today   date := (now() at time zone 'utc')::date;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select last_active_date, login_streak_current, login_streak_best
    into v_last, v_current, v_best
    from public.profiles where id = v_uid for update;

  if v_last is null or v_last < v_today - 1 then
    v_current := 1;
  elsif v_last = v_today - 1 then
    v_current := v_current + 1;
  end if; -- v_last = v_today: already bumped, v_current unchanged

  v_best := greatest(v_best, v_current);

  update public.profiles set
    last_active_date = v_today,
    login_streak_current = v_current,
    login_streak_best = v_best
  where id = v_uid;

  return jsonb_build_object('current', v_current, 'best', v_best);
end; $$;
revoke all on function public.bump_login_streak() from public, anon;
grant execute on function public.bump_login_streak() to authenticated;

-- Per-account unlock progress for the account page's rewards panel.
create or replace function public.get_my_exclusive_unlocks() returns jsonb
language sql security definer stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug',      r.slug,
    'threshold', r.threshold,
    'progress',  p.login_streak_best,
    'eligible',  p.login_streak_best >= r.threshold
  ) order by r.sort_order), '[]'::jsonb)
  from public.exclusive_rewards r, public.profiles p
  where p.id = auth.uid();
$$;
revoke all on function public.get_my_exclusive_unlocks() from public, anon;
grant execute on function public.get_my_exclusive_unlocks() to authenticated;

commit;

-- Public avatars must be bundled Forge portraits, even through direct REST
-- requests. Clients may read the catalog but cannot expand the allowlist.
begin;

create table if not exists public.profile_avatar_catalog (
  path text primary key,
  constraint profile_avatar_catalog_path check (
    path ~ '^/avatars/classes/v[1-9][0-9]*/[a-z][a-z0-9-]*-(m|f)[.]webp$'
  )
);
grant all on public.profile_avatar_catalog to service_role;
alter table public.profile_avatar_catalog enable row level security;
revoke all on table public.profile_avatar_catalog from public, anon, authenticated;
grant select on table public.profile_avatar_catalog to anon, authenticated;
drop policy if exists "profile avatars public read" on public.profile_avatar_catalog;
create policy "profile avatars public read" on public.profile_avatar_catalog
  for select using (true);

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-m.webp'),
  ('/avatars/classes/v1/cra-f.webp'),
  ('/avatars/classes/v1/ecaflip-m.webp'),
  ('/avatars/classes/v1/ecaflip-f.webp'),
  ('/avatars/classes/v1/eniripsa-m.webp'),
  ('/avatars/classes/v1/eniripsa-f.webp'),
  ('/avatars/classes/v1/enutrof-m.webp'),
  ('/avatars/classes/v1/enutrof-f.webp'),
  ('/avatars/classes/v1/eliotrope-m.webp'),
  ('/avatars/classes/v1/eliotrope-f.webp'),
  ('/avatars/classes/v1/feca-m.webp'),
  ('/avatars/classes/v1/feca-f.webp'),
  ('/avatars/classes/v1/foggernaut-m.webp'),
  ('/avatars/classes/v1/foggernaut-f.webp'),
  ('/avatars/classes/v1/forgelance-m.webp'),
  ('/avatars/classes/v1/forgelance-f.webp'),
  ('/avatars/classes/v1/huppermage-m.webp'),
  ('/avatars/classes/v1/huppermage-f.webp'),
  ('/avatars/classes/v1/iop-m.webp'),
  ('/avatars/classes/v1/iop-f.webp'),
  ('/avatars/classes/v1/masqueraider-m.webp'),
  ('/avatars/classes/v1/masqueraider-f.webp'),
  ('/avatars/classes/v1/osamodas-m.webp'),
  ('/avatars/classes/v1/osamodas-f.webp'),
  ('/avatars/classes/v1/ouginak-m.webp'),
  ('/avatars/classes/v1/ouginak-f.webp'),
  ('/avatars/classes/v1/pandawa-m.webp'),
  ('/avatars/classes/v1/pandawa-f.webp'),
  ('/avatars/classes/v1/rogue-m.webp'),
  ('/avatars/classes/v1/rogue-f.webp'),
  ('/avatars/classes/v1/sacrier-m.webp'),
  ('/avatars/classes/v1/sacrier-f.webp'),
  ('/avatars/classes/v1/sadida-m.webp'),
  ('/avatars/classes/v1/sadida-f.webp'),
  ('/avatars/classes/v1/sram-m.webp'),
  ('/avatars/classes/v1/sram-f.webp'),
  ('/avatars/classes/v1/xelor-m.webp'),
  ('/avatars/classes/v1/xelor-f.webp')
on conflict (path) do nothing;

-- Legacy external/custom images return to the user's initial. Touch only
-- avatar_url; an unrelated profile edit must not fail the new constraint.
lock table public.profiles in share row exclusive mode;
update public.profiles p set avatar_url = null
where p.avatar_url is not null
  and not exists (select 1 from public.profile_avatar_catalog a where a.path = p.avatar_url);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_avatar_url_catalog_fkey'
  ) then
    alter table public.profiles add constraint profiles_avatar_url_catalog_fkey
      foreign key (avatar_url) references public.profile_avatar_catalog(path)
      on update restrict on delete restrict;
  end if;
end;
$$;

commit;

-- Profile covers accept only approved bundled landscapes, including direct
-- REST writes. API clients cannot expand the server-owned banner catalog.
begin;

create table if not exists public.profile_banner_catalog (
  path text primary key,
  constraint profile_banner_catalog_path check (
    path ~ '^/banners/locations/v[1-9][0-9]*/[a-z][a-z0-9-]*[.]webp$'
  )
);
grant all on public.profile_banner_catalog to service_role;
alter table public.profile_banner_catalog enable row level security;
revoke all on table public.profile_banner_catalog from public, anon, authenticated;
grant select on table public.profile_banner_catalog to anon, authenticated;
drop policy if exists "profile banners public read" on public.profile_banner_catalog;
create policy "profile banners public read" on public.profile_banner_catalog
  for select using (true);

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/bonta.webp'),
  ('/banners/locations/v1/brakmar.webp'),
  ('/banners/locations/v1/astrub.webp'),
  ('/banners/locations/v1/incarnam.webp'),
  ('/banners/locations/v1/amakna.webp'),
  ('/banners/locations/v1/sufokia.webp'),
  ('/banners/locations/v1/pandala.webp'),
  ('/banners/locations/v1/frigost.webp'),
  ('/banners/locations/v1/anutropia.webp'),
  ('/banners/locations/v1/sramvil.webp'),
  ('/banners/locations/v1/zurcalia.webp'),
  ('/banners/locations/v1/xelorium.webp')
on conflict (path) do nothing;

-- Discard legacy custom covers without touching other editable profile fields.
lock table public.profiles in share row exclusive mode;
update public.profiles p set banner_url = null
where p.banner_url is not null
  and not exists (select 1 from public.profile_banner_catalog b where b.path = p.banner_url);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_banner_url_catalog_fkey'
  ) then
    alter table public.profiles add constraint profiles_banner_url_catalog_fkey
      foreign key (banner_url) references public.profile_banner_catalog(path)
      on update restrict on delete restrict;
  end if;
end;
$$;

commit;

-- Keep existing votes and scores unchanged; widen only the allowed vote values.
-- Unconstrained numeric avoids rounding invalid inputs before the CHECK runs.
begin;

alter table public.build_ratings
  drop constraint if exists build_ratings_rating_check;

alter table public.build_ratings
  alter column rating type numeric using rating::numeric;

alter table public.build_ratings
  add constraint build_ratings_rating_check
  check (rating >= 0.5 and rating <= 5 and mod(rating, 0.5) = 0);

notify pgrst, 'reload schema';
commit;

-- Expand the approved collection with second faces and default outfits.
-- Existing avatars, profiles, grants and ownership policies remain unchanged.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-2-m.webp'),
  ('/avatars/classes/v1/cra-look-2-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-2-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-2-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-2-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-2-f.webp'),
  ('/avatars/classes/v1/enutrof-look-2-m.webp'),
  ('/avatars/classes/v1/enutrof-look-2-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-2-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-2-f.webp'),
  ('/avatars/classes/v1/feca-look-2-m.webp'),
  ('/avatars/classes/v1/feca-look-2-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-2-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-2-f.webp'),
  ('/avatars/classes/v1/forgelance-look-2-m.webp'),
  ('/avatars/classes/v1/forgelance-look-2-f.webp'),
  ('/avatars/classes/v1/huppermage-look-2-m.webp'),
  ('/avatars/classes/v1/huppermage-look-2-f.webp'),
  ('/avatars/classes/v1/iop-look-2-m.webp'),
  ('/avatars/classes/v1/iop-look-2-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-2-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-2-f.webp'),
  ('/avatars/classes/v1/osamodas-look-2-m.webp'),
  ('/avatars/classes/v1/osamodas-look-2-f.webp'),
  ('/avatars/classes/v1/ouginak-look-2-m.webp'),
  ('/avatars/classes/v1/ouginak-look-2-f.webp'),
  ('/avatars/classes/v1/pandawa-look-2-m.webp'),
  ('/avatars/classes/v1/pandawa-look-2-f.webp'),
  ('/avatars/classes/v1/rogue-look-2-m.webp'),
  ('/avatars/classes/v1/rogue-look-2-f.webp'),
  ('/avatars/classes/v1/sacrier-look-2-m.webp'),
  ('/avatars/classes/v1/sacrier-look-2-f.webp'),
  ('/avatars/classes/v1/sadida-look-2-m.webp'),
  ('/avatars/classes/v1/sadida-look-2-f.webp'),
  ('/avatars/classes/v1/sram-look-2-m.webp'),
  ('/avatars/classes/v1/sram-look-2-f.webp'),
  ('/avatars/classes/v1/xelor-look-2-m.webp'),
  ('/avatars/classes/v1/xelor-look-2-f.webp')
on conflict (path) do nothing;

commit;

-- Add current-client location art without changing saved profile covers.
-- Existing catalog entries, grants and profile ownership policies are retained.
begin;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/moon.webp'),
  ('/banners/locations/v1/wabbits.webp'),
  ('/banners/locations/v1/otomai.webp'),
  ('/banners/locations/v1/vulkania.webp'),
  ('/banners/locations/v1/tainela.webp'),
  ('/banners/locations/v1/koalaks.webp'),
  ('/banners/locations/v1/abraknid.webp'),
  ('/banners/locations/v1/minotoror.webp'),
  ('/banners/locations/v1/osavora.webp'),
  ('/banners/locations/v1/saharach.webp'),
  ('/banners/locations/v1/sarakech.webp'),
  ('/banners/locations/v1/albuera.webp'),
  ('/banners/locations/v1/ereboria.webp'),
  ('/banners/locations/v1/nawidad.webp'),
  ('/banners/locations/v1/pazcuak.webp'),
  ('/banners/locations/v1/dragocerdo.webp')
on conflict (path) do nothing;

commit;

-- Add third faces with default outfits and eight current-client landscapes.
-- Preserve saved profiles, earlier choices, ownership policies and catalog grants.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-3-m.webp'),
  ('/avatars/classes/v1/cra-look-3-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-3-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-3-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-3-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-3-f.webp'),
  ('/avatars/classes/v1/enutrof-look-3-m.webp'),
  ('/avatars/classes/v1/enutrof-look-3-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-3-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-3-f.webp'),
  ('/avatars/classes/v1/feca-look-3-m.webp'),
  ('/avatars/classes/v1/feca-look-3-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-3-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-3-f.webp'),
  ('/avatars/classes/v1/forgelance-look-3-m.webp'),
  ('/avatars/classes/v1/forgelance-look-3-f.webp'),
  ('/avatars/classes/v1/huppermage-look-3-m.webp'),
  ('/avatars/classes/v1/huppermage-look-3-f.webp'),
  ('/avatars/classes/v1/iop-look-3-m.webp'),
  ('/avatars/classes/v1/iop-look-3-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-3-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-3-f.webp'),
  ('/avatars/classes/v1/osamodas-look-3-m.webp'),
  ('/avatars/classes/v1/osamodas-look-3-f.webp'),
  ('/avatars/classes/v1/ouginak-look-3-m.webp'),
  ('/avatars/classes/v1/ouginak-look-3-f.webp'),
  ('/avatars/classes/v1/pandawa-look-3-m.webp'),
  ('/avatars/classes/v1/pandawa-look-3-f.webp'),
  ('/avatars/classes/v1/rogue-look-3-m.webp'),
  ('/avatars/classes/v1/rogue-look-3-f.webp'),
  ('/avatars/classes/v1/sacrier-look-3-m.webp'),
  ('/avatars/classes/v1/sacrier-look-3-f.webp'),
  ('/avatars/classes/v1/sadida-look-3-m.webp'),
  ('/avatars/classes/v1/sadida-look-3-f.webp'),
  ('/avatars/classes/v1/sram-look-3-m.webp'),
  ('/avatars/classes/v1/sram-look-3-f.webp'),
  ('/avatars/classes/v1/xelor-look-3-m.webp'),
  ('/avatars/classes/v1/xelor-look-3-f.webp')
on conflict (path) do nothing;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/amakna-castle.webp'),
  ('/banners/locations/v1/trool-fair.webp'),
  ('/banners/locations/v1/dragoeuf.webp'),
  ('/banners/locations/v1/nimotopia.webp'),
  ('/banners/locations/v1/akwadala.webp'),
  ('/banners/locations/v1/feudala.webp'),
  ('/banners/locations/v1/terrdala.webp'),
  ('/banners/locations/v1/aerdala.webp')
on conflict (path) do nothing;

commit;

-- Add fourth faces with default outfits and eight current-client landscapes.
-- Preserve saved profiles, earlier choices, ownership policies and catalog grants.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-4-m.webp'),
  ('/avatars/classes/v1/cra-look-4-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-4-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-4-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-4-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-4-f.webp'),
  ('/avatars/classes/v1/enutrof-look-4-m.webp'),
  ('/avatars/classes/v1/enutrof-look-4-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-4-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-4-f.webp'),
  ('/avatars/classes/v1/feca-look-4-m.webp'),
  ('/avatars/classes/v1/feca-look-4-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-4-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-4-f.webp'),
  ('/avatars/classes/v1/forgelance-look-4-m.webp'),
  ('/avatars/classes/v1/forgelance-look-4-f.webp'),
  ('/avatars/classes/v1/huppermage-look-4-m.webp'),
  ('/avatars/classes/v1/huppermage-look-4-f.webp'),
  ('/avatars/classes/v1/iop-look-4-m.webp'),
  ('/avatars/classes/v1/iop-look-4-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-4-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-4-f.webp'),
  ('/avatars/classes/v1/osamodas-look-4-m.webp'),
  ('/avatars/classes/v1/osamodas-look-4-f.webp'),
  ('/avatars/classes/v1/ouginak-look-4-m.webp'),
  ('/avatars/classes/v1/ouginak-look-4-f.webp'),
  ('/avatars/classes/v1/pandawa-look-4-m.webp'),
  ('/avatars/classes/v1/pandawa-look-4-f.webp'),
  ('/avatars/classes/v1/rogue-look-4-m.webp'),
  ('/avatars/classes/v1/rogue-look-4-f.webp'),
  ('/avatars/classes/v1/sacrier-look-4-m.webp'),
  ('/avatars/classes/v1/sacrier-look-4-f.webp'),
  ('/avatars/classes/v1/sadida-look-4-m.webp'),
  ('/avatars/classes/v1/sadida-look-4-f.webp'),
  ('/avatars/classes/v1/sram-look-4-m.webp'),
  ('/avatars/classes/v1/sram-look-4-f.webp'),
  ('/avatars/classes/v1/xelor-look-4-m.webp'),
  ('/avatars/classes/v1/xelor-look-4-f.webp')
on conflict (path) do nothing;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/evil-forest.webp'),
  ('/banners/locations/v1/cania-lake.webp'),
  ('/banners/locations/v1/gisgoul.webp'),
  ('/banners/locations/v1/bwork-village.webp'),
  ('/banners/locations/v1/zoth-village.webp'),
  ('/banners/locations/v1/mount-torrid.webp'),
  ('/banners/locations/v1/buried-village.webp'),
  ('/banners/locations/v1/castaway-island.webp')
on conflict (path) do nothing;

commit;

-- Add fifth faces with default outfits and eight current-client landscapes.
-- Preserve saved profiles, earlier choices, ownership policies and catalog grants.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-5-m.webp'),
  ('/avatars/classes/v1/cra-look-5-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-5-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-5-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-5-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-5-f.webp'),
  ('/avatars/classes/v1/enutrof-look-5-m.webp'),
  ('/avatars/classes/v1/enutrof-look-5-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-5-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-5-f.webp'),
  ('/avatars/classes/v1/feca-look-5-m.webp'),
  ('/avatars/classes/v1/feca-look-5-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-5-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-5-f.webp'),
  ('/avatars/classes/v1/forgelance-look-5-m.webp'),
  ('/avatars/classes/v1/forgelance-look-5-f.webp'),
  ('/avatars/classes/v1/huppermage-look-5-m.webp'),
  ('/avatars/classes/v1/huppermage-look-5-f.webp'),
  ('/avatars/classes/v1/iop-look-5-m.webp'),
  ('/avatars/classes/v1/iop-look-5-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-5-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-5-f.webp'),
  ('/avatars/classes/v1/osamodas-look-5-m.webp'),
  ('/avatars/classes/v1/osamodas-look-5-f.webp'),
  ('/avatars/classes/v1/ouginak-look-5-m.webp'),
  ('/avatars/classes/v1/ouginak-look-5-f.webp'),
  ('/avatars/classes/v1/pandawa-look-5-m.webp'),
  ('/avatars/classes/v1/pandawa-look-5-f.webp'),
  ('/avatars/classes/v1/rogue-look-5-m.webp'),
  ('/avatars/classes/v1/rogue-look-5-f.webp'),
  ('/avatars/classes/v1/sacrier-look-5-m.webp'),
  ('/avatars/classes/v1/sacrier-look-5-f.webp'),
  ('/avatars/classes/v1/sadida-look-5-m.webp'),
  ('/avatars/classes/v1/sadida-look-5-f.webp'),
  ('/avatars/classes/v1/sram-look-5-m.webp'),
  ('/avatars/classes/v1/sram-look-5-f.webp'),
  ('/avatars/classes/v1/xelor-look-5-m.webp'),
  ('/avatars/classes/v1/xelor-look-5-f.webp')
on conflict (path) do nothing;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/kontatras-castle.webp'),
  ('/banners/locations/v1/grobe.webp'),
  ('/banners/locations/v1/kefriho.webp'),
  ('/banners/locations/v1/petrified-forest.webp'),
  ('/banners/locations/v1/kanig-village.webp'),
  ('/banners/locations/v1/merkator.webp'),
  ('/banners/locations/v1/dramak.webp'),
  ('/banners/locations/v1/obscure-dimension.webp')
on conflict (path) do nothing;

commit;

-- Add sixth faces with usual outfits and eight current-client landscapes.
-- Preserve saved profiles, previous catalog entries and existing permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-6-m.webp'),
  ('/avatars/classes/v1/cra-look-6-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-6-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-6-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-6-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-6-f.webp'),
  ('/avatars/classes/v1/enutrof-look-6-m.webp'),
  ('/avatars/classes/v1/enutrof-look-6-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-6-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-6-f.webp'),
  ('/avatars/classes/v1/feca-look-6-m.webp'),
  ('/avatars/classes/v1/feca-look-6-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-6-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-6-f.webp'),
  ('/avatars/classes/v1/forgelance-look-6-m.webp'),
  ('/avatars/classes/v1/forgelance-look-6-f.webp'),
  ('/avatars/classes/v1/huppermage-look-6-m.webp'),
  ('/avatars/classes/v1/huppermage-look-6-f.webp'),
  ('/avatars/classes/v1/iop-look-6-m.webp'),
  ('/avatars/classes/v1/iop-look-6-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-6-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-6-f.webp'),
  ('/avatars/classes/v1/osamodas-look-6-m.webp'),
  ('/avatars/classes/v1/osamodas-look-6-f.webp'),
  ('/avatars/classes/v1/ouginak-look-6-m.webp'),
  ('/avatars/classes/v1/ouginak-look-6-f.webp'),
  ('/avatars/classes/v1/pandawa-look-6-m.webp'),
  ('/avatars/classes/v1/pandawa-look-6-f.webp'),
  ('/avatars/classes/v1/rogue-look-6-m.webp'),
  ('/avatars/classes/v1/rogue-look-6-f.webp'),
  ('/avatars/classes/v1/sacrier-look-6-m.webp'),
  ('/avatars/classes/v1/sacrier-look-6-f.webp'),
  ('/avatars/classes/v1/sadida-look-6-m.webp'),
  ('/avatars/classes/v1/sadida-look-6-f.webp'),
  ('/avatars/classes/v1/sram-look-6-m.webp'),
  ('/avatars/classes/v1/sram-look-6-f.webp'),
  ('/avatars/classes/v1/xelor-look-6-m.webp'),
  ('/avatars/classes/v1/xelor-look-6-f.webp')
on conflict (path) do nothing;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/crocuzko.webp'),
  ('/banners/locations/v1/master-crow-library.webp'),
  ('/banners/locations/v1/giant-kralove.webp'),
  ('/banners/locations/v1/dopple-village.webp'),
  ('/banners/locations/v1/breeders-village.webp'),
  ('/banners/locations/v1/dantinea-palace.webp'),
  ('/banners/locations/v1/solar-tower.webp'),
  ('/banners/locations/v1/tortured-cemetery.webp')
on conflict (path) do nothing;

commit;

-- Add seventh faces with usual outfits and eight current-client landscapes.
-- Preserve saved profiles, previous catalog entries and existing permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-7-m.webp'),
  ('/avatars/classes/v1/cra-look-7-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-7-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-7-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-7-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-7-f.webp'),
  ('/avatars/classes/v1/enutrof-look-7-m.webp'),
  ('/avatars/classes/v1/enutrof-look-7-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-7-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-7-f.webp'),
  ('/avatars/classes/v1/feca-look-7-m.webp'),
  ('/avatars/classes/v1/feca-look-7-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-7-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-7-f.webp'),
  ('/avatars/classes/v1/forgelance-look-7-m.webp'),
  ('/avatars/classes/v1/forgelance-look-7-f.webp'),
  ('/avatars/classes/v1/huppermage-look-7-m.webp'),
  ('/avatars/classes/v1/huppermage-look-7-f.webp'),
  ('/avatars/classes/v1/iop-look-7-m.webp'),
  ('/avatars/classes/v1/iop-look-7-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-7-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-7-f.webp'),
  ('/avatars/classes/v1/osamodas-look-7-m.webp'),
  ('/avatars/classes/v1/osamodas-look-7-f.webp'),
  ('/avatars/classes/v1/ouginak-look-7-m.webp'),
  ('/avatars/classes/v1/ouginak-look-7-f.webp'),
  ('/avatars/classes/v1/pandawa-look-7-m.webp'),
  ('/avatars/classes/v1/pandawa-look-7-f.webp'),
  ('/avatars/classes/v1/rogue-look-7-m.webp'),
  ('/avatars/classes/v1/rogue-look-7-f.webp'),
  ('/avatars/classes/v1/sacrier-look-7-m.webp'),
  ('/avatars/classes/v1/sacrier-look-7-f.webp'),
  ('/avatars/classes/v1/sadida-look-7-m.webp'),
  ('/avatars/classes/v1/sadida-look-7-f.webp'),
  ('/avatars/classes/v1/sram-look-7-m.webp'),
  ('/avatars/classes/v1/sram-look-7-f.webp'),
  ('/avatars/classes/v1/xelor-look-7-m.webp'),
  ('/avatars/classes/v1/xelor-look-7-f.webp')
on conflict (path) do nothing;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/bworker-cave.webp'),
  ('/banners/locations/v1/kimbo-canopy.webp'),
  ('/banners/locations/v1/tynril-lab.webp'),
  ('/banners/locations/v1/ougah-temple.webp'),
  ('/banners/locations/v1/royalmouth-greenhouse.webp'),
  ('/banners/locations/v1/obsidemon-hypogeum.webp'),
  ('/banners/locations/v1/bethel-tower.webp'),
  ('/banners/locations/v1/torkelonia-sanctuary.webp')
on conflict (path) do nothing;

commit;

-- 0.4.29: active-streak build capacity and administrator artwork access.
begin;

-- Shared by the insert guard and the own-account RPC, never callable directly.
-- Read fresh state after the insert guard acquires the profile row lock.
create or replace function public.build_quota_for(p_user uuid) returns jsonb
language sql volatile security definer set search_path = public as $$
  with account as (
    select p.builds_count,
      case when p.last_active_date between (now() at time zone 'utc')::date - 1
          and (now() at time zone 'utc')::date
        then greatest(p.login_streak_current, 0) else 0 end as active_streak
    from public.profiles p where p.id = p_user
  ), benefits as (
    select bool_or(b.benefit_value = 'unlimited') as unlimited,
      max(case when b.benefit_value ~ '^[0-9]+$' then b.benefit_value::integer end) as rank_limit
    from public.custom_rank_assignments a
    join public.custom_rank_definitions d on d.id = a.rank_id and d.is_active
    join public.custom_rank_benefits b on b.rank_id = d.id and b.benefit_key = 'build_limit'
    where a.user_id = p_user and a.starts_at <= now()
      and (a.expires_at is null or a.expires_at > now())
      and (a.revoked_at is null or a.revoked_at > now())
  )
  select jsonb_build_object(
    'used', account.builds_count,
    'active_streak', account.active_streak,
    'streak_bonus', account.active_streak / 5,
    'base_limit', case when benefits.unlimited then null else greatest(50, benefits.rank_limit) end,
    'limit', case when benefits.unlimited then null else greatest(50, benefits.rank_limit) + account.active_streak / 5 end
  ) from account cross join benefits;
$$;
revoke all on function public.build_quota_for(uuid) from public, anon, authenticated;

create or replace function public.get_my_build_quota() returns jsonb
language sql volatile security definer set search_path = public as $$
  select public.build_quota_for(auth.uid());
$$;
revoke all on function public.get_my_build_quota() from public, anon;
grant execute on function public.get_my_build_quota() to authenticated;

create or replace function public.check_build_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare quota jsonb;
begin
  perform id from public.profiles where id = NEW.user_id for update;
  quota := public.build_quota_for(NEW.user_id);
  -- AFTER triggers update the cached counter at statement end. Count real
  -- rows here so earlier rows of a bulk INSERT cannot bypass the allowance.
  if (quota->>'limit')::integer is not null
      and (select count(*) from public.builds where user_id = NEW.user_id) >= (quota->>'limit')::integer then
    raise exception 'BUILD_LIMIT_REACHED';
  end if;
  return NEW;
end;
$$;
revoke all on function public.check_build_limit() from public, anon, authenticated;

create or replace function public.check_exclusive_reward_claim() returns trigger
language plpgsql security definer set search_path = public as $$
declare reward public.exclusive_rewards;
begin
  -- OLD.role cannot be forged by a client PATCH that also changes the pick.
  if OLD.role = 'admin' then return NEW; end if;
  if NEW.exclusive_avatar_slug is not null and NEW.exclusive_avatar_slug is distinct from OLD.exclusive_avatar_slug then
    select * into reward from public.exclusive_rewards where slug = NEW.exclusive_avatar_slug;
    if reward is null or OLD.login_streak_best < reward.threshold then
      raise exception 'EXCLUSIVE_REWARD_LOCKED';
    end if;
  end if;
  if NEW.exclusive_banner_slug is not null and NEW.exclusive_banner_slug is distinct from OLD.exclusive_banner_slug then
    select * into reward from public.exclusive_rewards where slug = NEW.exclusive_banner_slug;
    if reward is null or OLD.login_streak_best < reward.threshold then
      raise exception 'EXCLUSIVE_REWARD_LOCKED';
    end if;
  end if;
  return NEW;
end;
$$;

create or replace function public.get_my_exclusive_unlocks() returns jsonb
language sql security definer stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', r.slug, 'threshold', r.threshold, 'progress', p.login_streak_best,
    'eligible', p.role = 'admin' or p.login_streak_best >= r.threshold
  ) order by r.sort_order), '[]'::jsonb)
  from public.exclusive_rewards r, public.profiles p where p.id = auth.uid();
$$;
revoke all on function public.get_my_exclusive_unlocks() from public, anon;
grant execute on function public.get_my_exclusive_unlocks() to authenticated;
commit;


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

-- Cosmetic events, persistent inventory and selectable frames.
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

-- Generic admin-managed cosmetic events.
begin;

alter table public.cosmetic_events
  add column title_i18n jsonb not null default '{}',
  add column description_i18n jsonb not null default '{}',
  add column status text not null default 'draft' check (status in ('draft','published','paused','archived')),
  add column popup_mode text not null default 'auto' check (popup_mode in ('auto','manual','none')),
  add column audience text not null default 'everyone' check (audience in ('everyone','selected')),
  add column revision integer not null default 1,
  add column updated_at timestamptz not null default clock_timestamp();
alter table public.cosmetic_items add column name_i18n jsonb not null default '{}',
  add column frame_outset numeric not null default 10 check (frame_outset between 0 and 25);
alter table public.cosmetic_items drop constraint cosmetic_items_check1;
alter table public.cosmetic_items add constraint cosmetic_item_unlock_source check (
  (unlock_source='event' and threshold is null) or (unlock_source='streak' and threshold is not null and threshold>0));

create table public.cosmetic_reward_groups (
  event_slug text not null references public.cosmetic_events(slug) on delete cascade,
  slug text not null check (slug ~ '^[a-z][a-z0-9_]{0,59}$'),
  title_i18n jsonb not null default '{}',
  mode text not null check (mode in ('one','all')),
  sort_order integer not null default 0,
  primary key(event_slug,slug)
);
grant all on public.cosmetic_reward_groups to service_role;
create table public.cosmetic_event_recipients (
  event_slug text not null references public.cosmetic_events(slug) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key(event_slug,user_id)
);
grant all on public.cosmetic_event_recipients to service_role;
create table public.cosmetic_admin_history (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  event_slug text references public.cosmetic_events(slug) on delete restrict,
  target_user_id uuid references public.profiles(id) on delete set null,
  cosmetic_id text references public.cosmetic_items(id) on delete restrict,
  note text not null default '',
  details jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
grant all on public.cosmetic_admin_history to service_role;
alter table public.cosmetic_reward_groups enable row level security;
alter table public.cosmetic_event_recipients enable row level security;
alter table public.cosmetic_admin_history enable row level security;
revoke all on public.cosmetic_reward_groups,public.cosmetic_event_recipients,public.cosmetic_admin_history from public,anon,authenticated;
grant select on public.cosmetic_admin_history to authenticated;
drop policy if exists "cosmetic admin history" on public.cosmetic_admin_history;
create policy "cosmetic admin history" on public.cosmetic_admin_history for select to authenticated
  using (exists(select 1 from public.profiles where id=(select auth.uid()) and role='admin'));
drop policy if exists "cosmetic events public read" on public.cosmetic_events;
create policy "cosmetic events public read" on public.cosmetic_events for select using
 (enabled and status='published' and audience='everyone');
-- Public reward rows follow campaign visibility; private campaigns use the narrow RPC.
drop policy if exists "cosmetic rewards public read" on public.cosmetic_event_rewards;
create policy "cosmetic rewards public read" on public.cosmetic_event_rewards for select using
 (exists(select 1 from public.cosmetic_events e where e.slug=event_slug));
alter table public.cosmetic_event_rewards add column group_slug text;
alter table public.cosmetic_event_rewards add constraint cosmetic_group_fk foreign key(event_slug,group_slug)
  references public.cosmetic_reward_groups(event_slug,slug) on delete restrict;
insert into public.cosmetic_reward_groups(event_slug,slug,mode,sort_order)
 select distinct r.event_slug,case when r.selection_mode='included' then 'included' else i.kind end,
 case when r.selection_mode='included' then 'all' else 'one' end,
 case when r.selection_mode='included' then 3 when i.kind='avatar' then 1 else 2 end
 from public.cosmetic_event_rewards r join public.cosmetic_items i on i.id=r.cosmetic_id;
update public.cosmetic_event_rewards r set group_slug=case when r.selection_mode='included' then 'included' else i.kind end
 from public.cosmetic_items i where i.id=r.cosmetic_id;
alter table public.cosmetic_event_rewards alter column group_slug set not null;
alter table public.user_cosmetics alter column event_slug drop not null;
alter table public.user_cosmetics add column grant_id uuid references public.cosmetic_admin_history(id) on delete restrict;
alter table public.user_cosmetics add constraint cosmetic_inventory_source check (
 (event_slug is not null and grant_id is null) or (event_slug is null and grant_id is not null));

create function public.require_cosmetic_admin() returns uuid
language plpgsql stable security definer set search_path=public as $$
begin
 if not exists(select 1 from profiles where id=auth.uid() and role='admin') then
   raise exception 'ADMIN_REQUIRED' using errcode='42501';
 end if;
 return auth.uid();
end; $$;
revoke all on function public.require_cosmetic_admin() from public,anon,authenticated;

create function public.cosmetic_localized_valid(p_value jsonb,p_limit integer,p_required boolean) returns boolean
language sql immutable set search_path=public as $$
 select case when p_value is null or jsonb_typeof(p_value)<>'object' then false else
  not exists(select 1 from jsonb_each(p_value) e where e.key not in ('es','en','fr','pt')
    or jsonb_typeof(e.value)<>'string' or length(e.value#>>'{}')>p_limit)
  and (not p_required or length(trim(coalesce(p_value->>'es','')))>0) end;
$$;
revoke all on function public.cosmetic_localized_valid(jsonb,integer,boolean) from public,anon,authenticated;

create function public.cosmetic_catalog_json() returns jsonb
language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,
 'asset_path',i.asset_path,'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,
 'unlock_source',i.unlock_source,'threshold',i.threshold) order by i.kind,i.id),'[]') from cosmetic_items i;
$$;
revoke all on function public.cosmetic_catalog_json() from public;
grant execute on function public.cosmetic_catalog_json() to anon,authenticated;

create or replace function public.get_cosmetic_events() returns jsonb
language sql volatile security definer set search_path=public as $$
 with clock as materialized(select clock_timestamp() as server_now)
 select coalesce(jsonb_agg(jsonb_build_object('slug',e.slug,'title_key',e.title_key,'title_i18n',e.title_i18n,
 'description_i18n',e.description_i18n,'starts_at',e.starts_at,'ends_at',e.ends_at,'server_now',clock.server_now,
 'state',cosmetic_event_state(e.starts_at,e.ends_at,clock.server_now),'popup_mode',e.popup_mode,
 'claimed_at',c.claimed_at,'choices',coalesce(c.choices,'{}'),
 'groups',(select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'title_i18n',g.title_i18n,'mode',g.mode) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,
 'asset_path',i.asset_path,'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,'group_slug',r.group_slug,
 'selection_mode',case g.mode when 'all' then 'included' else 'choice' end,
 'owned',exists(select 1 from user_cosmetics u where u.user_id=auth.uid() and u.cosmetic_id=i.id)) order by g.sort_order,i.id),'[]')
 from cosmetic_event_rewards r join cosmetic_items i on i.id=r.cosmetic_id join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug where r.event_slug=e.slug)
 ) order by e.starts_at,e.slug),'[]') from cosmetic_events e cross join clock
 left join cosmetic_claims c on c.event_slug=e.slug and c.user_id=auth.uid()
 where (e.enabled and e.status='published' and (e.audience='everyone' or exists(select 1 from cosmetic_event_recipients a where a.event_slug=e.slug and a.user_id=auth.uid()))) or c.user_id is not null;
$$;

create or replace function public.claim_cosmetic_event(p_event_slug text,p_choices jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_event cosmetic_events;v_claim cosmetic_claims;v_now timestamptz;v_inserted boolean;
begin
 if v_user is null then raise exception 'NOT_AUTHENTICATED';end if;
 select * into v_event from cosmetic_events where slug=p_event_slug for share;
 if not found then raise exception 'COSMETIC_EVENT_NOT_FOUND';end if;
 select * into v_claim from cosmetic_claims where user_id=v_user and event_slug=p_event_slug;
 if found then return jsonb_build_object('event_slug',p_event_slug,'claimed_at',v_claim.claimed_at,'choices',v_claim.choices,'already_claimed',true);end if;
 v_now:=clock_timestamp();
 if not v_event.enabled or v_event.status<>'published' or cosmetic_event_state(v_event.starts_at,v_event.ends_at,v_now)<>'active'
  or (v_event.audience='selected' and not exists(select 1 from cosmetic_event_recipients where event_slug=p_event_slug and user_id=v_user)) then raise exception 'COSMETIC_EVENT_UNAVAILABLE';end if;
 if not exists(select 1 from cosmetic_event_rewards where event_slug=p_event_slug) then raise exception 'COSMETIC_EVENT_EMPTY';end if;
 if p_choices is null or jsonb_typeof(p_choices)<>'object' then raise exception 'COSMETIC_CHOICES_INVALID';end if;
 if exists(select 1 from jsonb_each(p_choices) c where jsonb_typeof(c.value)<>'string' or not exists(
  select 1 from cosmetic_event_rewards r join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug
  where r.event_slug=p_event_slug and g.mode='one' and g.slug=c.key and r.cosmetic_id=(c.value#>>'{}')))
  or exists(select 1 from cosmetic_reward_groups g where g.event_slug=p_event_slug and g.mode='one' and not(p_choices?g.slug)) then raise exception 'COSMETIC_CHOICES_INVALID';end if;
 insert into cosmetic_claims(user_id,event_slug,claimed_at,choices) values(v_user,p_event_slug,v_now,p_choices)
 on conflict(user_id,event_slug) do nothing returning * into v_claim;v_inserted:=found;
 if v_inserted then
  insert into user_cosmetics(user_id,cosmetic_id,event_slug,acquired_at)
  select v_user,r.cosmetic_id,p_event_slug,v_claim.claimed_at from cosmetic_event_rewards r
  join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug
  where r.event_slug=p_event_slug and (g.mode='all' or r.cosmetic_id=(p_choices->>g.slug)) on conflict(user_id,cosmetic_id) do nothing;
 else select * into v_claim from cosmetic_claims where user_id=v_user and event_slug=p_event_slug;end if;
 return jsonb_build_object('event_slug',p_event_slug,'claimed_at',v_claim.claimed_at,'choices',v_claim.choices,'already_claimed',not v_inserted);
end; $$;

create or replace function public.can_use_profile_cosmetic(p_user uuid,p_slug text,p_kind text,p_role public.user_role,p_best integer)
returns boolean language sql stable security definer set search_path=public as $$
 select coalesce((select p_role='admin' or (r.unlock_source='streak' and p_best>=r.threshold)
 or exists(select 1 from cosmetic_items i join user_cosmetics u on u.cosmetic_id=i.id where i.appearance_slug=r.slug and i.kind=p_kind and u.user_id=p_user)
 from exclusive_rewards r where r.slug=p_slug),false);
$$;
create or replace function public.get_my_cosmetics() returns jsonb
language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,'asset_path',i.asset_path,
 'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,'unlock_source',i.unlock_source,'threshold',i.threshold,'acquired_at',u.acquired_at,
 'owned',u.user_id is not null or (i.unlock_source='streak' and p.login_streak_best>=i.threshold),
 'eligible',p.role='admin' or u.user_id is not null or (i.unlock_source='streak' and p.login_streak_best>=i.threshold)) order by i.kind,i.id),'[]')
 from cosmetic_items i cross join profiles p left join user_cosmetics u on u.cosmetic_id=i.id and u.user_id=p.id where p.id=auth.uid();
$$;

create function public.admin_cosmetic_workspace() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 perform require_cosmetic_admin();
 return jsonb_build_object('items',cosmetic_catalog_json(),
 'events',(select coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('claim_count',(select count(*) from cosmetic_claims c where c.event_slug=e.slug),
 'recipient_users',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'username',p.username)),'[]') from cosmetic_event_recipients a join profiles p on p.id=a.user_id where a.event_slug=e.slug),
 'recipients',(select coalesce(jsonb_agg(a.user_id),'[]') from cosmetic_event_recipients a where a.event_slug=e.slug),
 'groups',(select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('items',(select coalesce(jsonb_agg(r.cosmetic_id order by r.cosmetic_id),'[]') from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug)) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug)) order by e.updated_at desc),'[]') from cosmetic_events e),
 'history',(select coalesce(jsonb_agg(row_to_json(h)),'[]') from(select a.*,p.username as target_username,q.username as actor_username from cosmetic_admin_history a left join profiles p on p.id=a.target_user_id left join profiles q on q.id=a.actor_id order by a.created_at desc limit 100)h));
end; $$;
revoke all on function public.admin_cosmetic_workspace() from public,anon;
grant execute on function public.admin_cosmetic_workspace() to authenticated;

create function public.admin_save_cosmetic_event(p_document jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_old cosmetic_events;v_slug text:=p_document->>'slug';v_group jsonb;v_index integer:=0;v_item text;
 v_old_rules jsonb;v_new_rules jsonb;v_start timestamptz;v_end timestamptz;v_exists boolean;
begin
 if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(p_document->'title',120,true)
 or not cosmetic_localized_valid(p_document->'description',2000,false) or coalesce(p_document->>'status','') not in ('draft','published','paused','archived')
 or coalesce(p_document->>'popup_mode','') not in ('auto','manual','none') or coalesce(p_document->>'audience','') not in ('everyone','selected') then raise exception 'COSMETIC_EVENT_INVALID';end if;
 v_start:=(p_document->>'starts_at')::timestamptz;v_end:=(p_document->>'ends_at')::timestamptz;
 if v_start is null or v_end is null or not isfinite(v_start) or not isfinite(v_end) or v_end<=v_start then raise exception 'COSMETIC_EVENT_INVALID';end if;
 if jsonb_typeof(p_document->'groups') is distinct from 'array' or jsonb_array_length(p_document->'groups')>12
 or (p_document->>'status'='published' and jsonb_array_length(p_document->'groups')=0) then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups') loop
  if coalesce(v_group->>'slug','')!~'^[a-z][a-z0-9_]{0,59}$' or coalesce(v_group->>'mode','') not in ('one','all') or not cosmetic_localized_valid(v_group->'title',120,true)
   or jsonb_typeof(v_group->'items') is distinct from 'array' or jsonb_array_length(v_group->'items') not between 1 and 100 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
  if exists(select 1 from jsonb_array_elements(v_group->'items') x where jsonb_typeof(x)<>'string' or not exists(select 1 from cosmetic_items where id=(x#>>'{}'))) then raise exception 'COSMETIC_ITEM_INVALID';end if;
 end loop;
 if (select count(*) from jsonb_array_elements(p_document->'groups')g)<>(select count(distinct g->>'slug')from jsonb_array_elements(p_document->'groups')g)
 or (select count(*) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)<>(select count(distinct i) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)
 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 if jsonb_typeof(p_document->'recipients') is distinct from 'array' or jsonb_array_length(p_document->'recipients')>500
 or (p_document->>'audience'='selected' and p_document->>'status'='published' and jsonb_array_length(p_document->'recipients')=0)
 then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 if exists(select 1 from jsonb_array_elements_text(p_document->'recipients')r where not exists(select 1 from profiles where id=r::uuid)) then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_event:'||v_slug,0));
 select * into v_old from cosmetic_events where slug=v_slug for update;v_exists:=found;
 if v_exists and v_old.revision<>coalesce((p_document->>'revision')::integer,0) then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 if not v_exists and coalesce((p_document->>'revision')::integer,0)<>0 then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'mode',g.mode,'items',(select jsonb_agg(r.cosmetic_id order by r.cosmetic_id)from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug))order by g.slug),'[]')into v_old_rules from cosmetic_reward_groups g where g.event_slug=v_slug;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g->>'slug','mode',g->>'mode','items',(select jsonb_agg(i order by i)from jsonb_array_elements_text(g->'items')i))order by g->>'slug'),'[]')into v_new_rules from jsonb_array_elements(p_document->'groups')g;
 if v_exists and v_old_rules<>v_new_rules and exists(select 1 from cosmetic_claims where event_slug=v_slug) then raise exception 'COSMETIC_EVENT_RULES_LOCKED';end if;
 insert into cosmetic_events(slug,title_key,title_i18n,description_i18n,starts_at,ends_at,status,popup_mode,audience,enabled)
 values(v_slug,'',p_document->'title',p_document->'description',v_start,v_end,p_document->>'status',p_document->>'popup_mode',p_document->>'audience',true)
 on conflict(slug)do update set title_i18n=excluded.title_i18n,description_i18n=excluded.description_i18n,starts_at=excluded.starts_at,ends_at=excluded.ends_at,status=excluded.status,popup_mode=excluded.popup_mode,audience=excluded.audience,enabled=true,revision=cosmetic_events.revision+1,updated_at=clock_timestamp();
 if v_old_rules is distinct from v_new_rules then
  delete from cosmetic_event_rewards where event_slug=v_slug;
  delete from cosmetic_reward_groups where event_slug=v_slug;
 end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups')loop
  insert into cosmetic_reward_groups(event_slug,slug,title_i18n,mode,sort_order)values(v_slug,v_group->>'slug',v_group->'title',v_group->>'mode',v_index)
  on conflict(event_slug,slug)do update set title_i18n=excluded.title_i18n,sort_order=excluded.sort_order;
  for v_item in select value from jsonb_array_elements_text(v_group->'items')loop
   insert into cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)values(v_slug,v_item,v_group->>'slug',case when v_group->>'mode'='all' then 'included' else 'choice' end)on conflict do nothing;
  end loop;v_index:=v_index+1;
 end loop;
 delete from cosmetic_event_recipients where event_slug=v_slug;
 insert into cosmetic_event_recipients(event_slug,user_id)select v_slug,value::uuid from jsonb_array_elements_text(p_document->'recipients')on conflict do nothing;
 insert into cosmetic_admin_history(actor_id,action,event_slug,details)values(v_actor,case when v_exists then 'event_updated' else 'event_created' end,v_slug,jsonb_build_object('before',to_jsonb(v_old),'after',p_document));
 return jsonb_build_object('slug',v_slug,'revision',(select revision from cosmetic_events where slug=v_slug));
end; $$;
revoke all on function public.admin_save_cosmetic_event(jsonb) from public,anon;
grant execute on function public.admin_save_cosmetic_event(jsonb) to authenticated;

create function public.admin_grant_cosmetic(p_user_id uuid,p_cosmetic_id text,p_note text)returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_id uuid;v_inserted boolean;
begin
 if p_note is null or length(trim(p_note)) not between 3 and 500 or not exists(select 1 from profiles where id=p_user_id)
 or not exists(select 1 from cosmetic_items where id=p_cosmetic_id)then raise exception 'COSMETIC_GRANT_INVALID';end if;
 insert into cosmetic_admin_history(actor_id,action,target_user_id,cosmetic_id,note)values(v_actor,'cosmetic_granted',p_user_id,p_cosmetic_id,trim(p_note))returning id into v_id;
 insert into user_cosmetics(user_id,cosmetic_id,grant_id)values(p_user_id,p_cosmetic_id,v_id)on conflict(user_id,cosmetic_id)do nothing;v_inserted:=found;
 return jsonb_build_object('already_owned',not v_inserted,'id',v_id);
end; $$;
revoke all on function public.admin_grant_cosmetic(uuid,text,text) from public,anon;
grant execute on function public.admin_grant_cosmetic(uuid,text,text) to authenticated;

create function public.admin_register_cosmetic(p_item jsonb)returns void
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_id text:=p_item->>'id';v_kind text:=p_item->>'kind';v_slug text:=p_item->>'appearance_slug';v_path text:=p_item->>'asset_path';
begin
 if v_id is null or v_id!~'^[a-z][a-z0-9_]{0,79}$' or coalesce(v_kind,'') not in ('avatar','banner','frame')
 or not cosmetic_localized_valid(p_item->'name',120,true)then raise exception 'COSMETIC_ITEM_INVALID';end if;
 if v_kind='frame' then
  if v_path is null or v_path!~'^/frames/v1/[a-z][a-z0-9-]*[.](svg|png|webp)$'or coalesce((p_item->>'frame_outset')::numeric,10)not between 0 and 25 then raise exception 'COSMETIC_ITEM_INVALID';end if;v_slug:=null;
 else
  if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or v_path is distinct from ('/'||case v_kind when 'avatar' then 'avatars' else 'banners' end||'/exclusive/v1/'||replace(v_slug,'_','-')||'.webp') then raise exception 'COSMETIC_ITEM_INVALID';end if;
  insert into exclusive_rewards(slug,threshold,unlock_source)values(v_slug,null,'event')on conflict do nothing;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_item:'||v_id,0));
 if exists(select 1 from cosmetic_items where id=v_id and (kind<>v_kind or asset_path<>v_path or appearance_slug is distinct from v_slug))then raise exception 'COSMETIC_ITEM_IDENTITY_LOCKED';end if;
 insert into cosmetic_items(id,kind,appearance_slug,asset_path,name_i18n,frame_outset)values(v_id,v_kind,v_slug,v_path,p_item->'name',coalesce((p_item->>'frame_outset')::numeric,10))
 on conflict(id)do update set name_i18n=excluded.name_i18n,frame_outset=excluded.frame_outset;
 insert into cosmetic_admin_history(actor_id,action,cosmetic_id,details)values(v_actor,'cosmetic_saved',v_id,p_item);
end; $$;
revoke all on function public.admin_register_cosmetic(jsonb)from public,anon;
grant execute on function public.admin_register_cosmetic(jsonb)to authenticated;

-- Translated launch data is populated below; future events are authored in admin.
-- Launch catalog translations
update public.cosmetic_events set title_i18n='{"es":"Navidad 2026","en":"Christmas 2026","fr":"Nowel 2026","pt":"Natal 2026"}'::jsonb,description_i18n='{"es":"Celebra la Navidad con Kerubim y Evangelyne: elige tu retrato y tu banner, y recibe el marco de acebo.","en":"Celebrate Christmas with Kerub and Evangelyne: choose your portrait and banner, and receive the holly frame.","fr":"Fêtez Noël avec Kerubim et Evangelyne : choisissez votre portrait et votre bannière, et recevez le cadre de houx.","pt":"Celebre o Natal com Kerubim e Evangelyne: escolha seu retrato e banner, e receba a moldura de azevinho."}'::jsonb,status='published' where slug='christmas_2026';
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'kerubim_avatar','avatar','kerubim','/avatars/exclusive/v1/kerubim.webp','streak',threshold,'{"es":"Kerubim Crepin","en":"Kerubim Crepin","fr":"Kerubim Crepin","pt":"Kerubim Crepin"}'::jsonb from public.exclusive_rewards where slug='kerubim' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'kerubim_banner','banner','kerubim','/banners/exclusive/v1/kerubim.webp','streak',threshold,'{"es":"Kerubim Crepin","en":"Kerubim Crepin","fr":"Kerubim Crepin","pt":"Kerubim Crepin"}'::jsonb from public.exclusive_rewards where slug='kerubim' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'joris_avatar','avatar','joris','/avatars/exclusive/v1/joris.webp','streak',threshold,'{"es":"Joris Jurgen","en":"Joris Jurgen","fr":"Joris Jurgen","pt":"Joris Jurgen"}'::jsonb from public.exclusive_rewards where slug='joris' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'joris_banner','banner','joris','/banners/exclusive/v1/joris.webp','streak',threshold,'{"es":"Joris Jurgen","en":"Joris Jurgen","fr":"Joris Jurgen","pt":"Joris Jurgen"}'::jsonb from public.exclusive_rewards where slug='joris' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'atcham_avatar','avatar','atcham','/avatars/exclusive/v1/atcham.webp','streak',threshold,'{"es":"Atcham Crepin","en":"Atcham Crepin","fr":"Atcham Crépin","pt":"Atcham Crepin"}'::jsonb from public.exclusive_rewards where slug='atcham' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'atcham_banner','banner','atcham','/banners/exclusive/v1/atcham.webp','streak',threshold,'{"es":"Atcham Crepin","en":"Atcham Crepin","fr":"Atcham Crépin","pt":"Atcham Crepin"}'::jsonb from public.exclusive_rewards where slug='atcham' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'julith_avatar','avatar','julith','/avatars/exclusive/v1/julith.webp','streak',threshold,'{"es":"Julith","en":"Julith","fr":"Julith","pt":"Julith"}'::jsonb from public.exclusive_rewards where slug='julith' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'julith_banner','banner','julith','/banners/exclusive/v1/julith.webp','streak',threshold,'{"es":"Julith","en":"Julith","fr":"Julith","pt":"Julith"}'::jsonb from public.exclusive_rewards where slug='julith' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_avatar','avatar','bakara','/avatars/exclusive/v1/bakara.webp','streak',threshold,'{"es":"Bakara Jurgen","en":"Bakara Jurgen","fr":"Bakara Jurgen","pt":"Bakara Jurgen"}'::jsonb from public.exclusive_rewards where slug='bakara' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_banner','banner','bakara','/banners/exclusive/v1/bakara.webp','streak',threshold,'{"es":"Bakara Jurgen","en":"Bakara Jurgen","fr":"Bakara Jurgen","pt":"Bakara Jurgen"}'::jsonb from public.exclusive_rewards where slug='bakara' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jahash_avatar','avatar','jahash','/avatars/exclusive/v1/jahash.webp','streak',threshold,'{"es":"Jahash Jurgen","en":"Jahash Jurgen","fr":"Jahash Jurgen","pt":"Jahash Jurgen"}'::jsonb from public.exclusive_rewards where slug='jahash' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jahash_banner','banner','jahash','/banners/exclusive/v1/jahash.webp','streak',threshold,'{"es":"Jahash Jurgen","en":"Jahash Jurgen","fr":"Jahash Jurgen","pt":"Jahash Jurgen"}'::jsonb from public.exclusive_rewards where slug='jahash' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'otomai_avatar','avatar','otomai','/avatars/exclusive/v1/otomai.webp','streak',threshold,'{"es":"Otomaï","en":"Otomaï","fr":"Otomaï","pt":"Otomaï"}'::jsonb from public.exclusive_rewards where slug='otomai' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'otomai_banner','banner','otomai','/banners/exclusive/v1/otomai.webp','streak',threshold,'{"es":"Otomaï","en":"Otomaï","fr":"Otomaï","pt":"Otomaï"}'::jsonb from public.exclusive_rewards where slug='otomai' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_tipsy_avatar','avatar','bakara_tipsy','/avatars/exclusive/v1/bakara-tipsy.webp','streak',threshold,'{"es":"Bakara borracha","en":"Tipsy Bakara","fr":"Bakara éméchée","pt":"Bakara bêbada"}'::jsonb from public.exclusive_rewards where slug='bakara_tipsy' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_tipsy_banner','banner','bakara_tipsy','/banners/exclusive/v1/bakara-tipsy.webp','streak',threshold,'{"es":"Bakara borracha","en":"Tipsy Bakara","fr":"Bakara éméchée","pt":"Bakara bêbada"}'::jsonb from public.exclusive_rewards where slug='bakara_tipsy' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'goultard_avatar','avatar','goultard','/avatars/exclusive/v1/goultard.webp','streak',threshold,'{"es":"Gúltar","en":"Goultard","fr":"Goultard","pt":"Goultard"}'::jsonb from public.exclusive_rewards where slug='goultard' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'goultard_banner','banner','goultard','/banners/exclusive/v1/goultard.webp','streak',threshold,'{"es":"Gúltar","en":"Goultard","fr":"Goultard","pt":"Goultard"}'::jsonb from public.exclusive_rewards where slug='goultard' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_book_avatar','avatar','bakara_drunk_book','/avatars/exclusive/v1/bakara-drunk-book.webp','streak',threshold,'{"es":"Bakara · El libro","en":"Bakara · The book","fr":"Bakara · Le livre","pt":"Bakara · O livro"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_book' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_book_banner','banner','bakara_drunk_book','/banners/exclusive/v1/bakara-drunk-book.webp','streak',threshold,'{"es":"Bakara · El libro","en":"Bakara · The book","fr":"Bakara · Le livre","pt":"Bakara · O livro"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_book' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'dathura_avatar','avatar','dathura','/avatars/exclusive/v1/dathura.webp','streak',threshold,'{"es":"Dathura","en":"Dathura","fr":"Dathura","pt":"Dathura"}'::jsonb from public.exclusive_rewards where slug='dathura' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'dathura_banner','banner','dathura','/banners/exclusive/v1/dathura.webp','streak',threshold,'{"es":"Dathura","en":"Dathura","fr":"Dathura","pt":"Dathura"}'::jsonb from public.exclusive_rewards where slug='dathura' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_lecture_avatar','avatar','bakara_drunk_lecture','/avatars/exclusive/v1/bakara-drunk-lecture.webp','streak',threshold,'{"es":"Bakara · El sermón","en":"Bakara · The lecture","fr":"Bakara · La leçon","pt":"Bakara · O sermão"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_lecture' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_lecture_banner','banner','bakara_drunk_lecture','/banners/exclusive/v1/bakara-drunk-lecture.webp','streak',threshold,'{"es":"Bakara · El sermón","en":"Bakara · The lecture","fr":"Bakara · La leçon","pt":"Bakara · O sermão"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_lecture' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'djaul_avatar','avatar','djaul','/avatars/exclusive/v1/djaul.webp','streak',threshold,'{"es":"Djaul","en":"Djaul","fr":"Djaul","pt":"Djaul"}'::jsonb from public.exclusive_rewards where slug='djaul' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'djaul_banner','banner','djaul','/banners/exclusive/v1/djaul.webp','streak',threshold,'{"es":"Djaul","en":"Djaul","fr":"Djaul","pt":"Djaul"}'::jsonb from public.exclusive_rewards where slug='djaul' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_toast_avatar','avatar','bakara_drunk_toast','/avatars/exclusive/v1/bakara-drunk-toast.webp','streak',threshold,'{"es":"Bakara · El brindis","en":"Bakara · The toast","fr":"Bakara · Le toast","pt":"Bakara · O brinde"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_toast' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_toast_banner','banner','bakara_drunk_toast','/banners/exclusive/v1/bakara-drunk-toast.webp','streak',threshold,'{"es":"Bakara · El brindis","en":"Bakara · The toast","fr":"Bakara · Le toast","pt":"Bakara · O brinde"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_toast' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jiva_avatar','avatar','jiva','/avatars/exclusive/v1/jiva.webp','streak',threshold,'{"es":"Jiva","en":"Jiva","fr":"Jiva","pt":"Jiva"}'::jsonb from public.exclusive_rewards where slug='jiva' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jiva_banner','banner','jiva','/banners/exclusive/v1/jiva.webp','streak',threshold,'{"es":"Jiva","en":"Jiva","fr":"Jiva","pt":"Jiva"}'::jsonb from public.exclusive_rewards where slug='jiva' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'ogrest_avatar','avatar','ogrest','/avatars/exclusive/v1/ogrest.webp','streak',threshold,'{"es":"Ogrest pequeño","en":"Young Ogrest","fr":"Petit Ogrest","pt":"Ogrest pequeno"}'::jsonb from public.exclusive_rewards where slug='ogrest' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'ogrest_banner','banner','ogrest','/banners/exclusive/v1/ogrest.webp','streak',threshold,'{"es":"Ogrest pequeño","en":"Young Ogrest","fr":"Petit Ogrest","pt":"Ogrest pequeno"}'::jsonb from public.exclusive_rewards where slug='ogrest' on conflict do nothing;
update public.cosmetic_items set name_i18n='{"es":"Kerubim · Navidad 2026","en":"Kerub · Christmas 2026","fr":"Kérubim · Nowel 2026","pt":"Kerubim · Natal 2026"}'::jsonb where appearance_slug='kerubim_nowel_2026';
update public.cosmetic_items set name_i18n='{"es":"Evangelyne · Navidad 2026","en":"Evangelyne · Christmas 2026","fr":"Evangelyne · Noël 2026","pt":"Evangelyne · Natal 2026"}'::jsonb where appearance_slug='evangelyne_nowel_2026';
update public.cosmetic_items set name_i18n='{"es":"Bronce","en":"Bronze","fr":"Bronze","pt":"Bronze"}'::jsonb where id='frame_bronze';
update public.cosmetic_items set name_i18n='{"es":"Plata","en":"Silver","fr":"Argent","pt":"Prata"}'::jsonb where id='frame_silver';
update public.cosmetic_items set name_i18n='{"es":"Oro","en":"Gold","fr":"Or","pt":"Ouro"}'::jsonb where id='frame_gold';
update public.cosmetic_items set name_i18n='{"es":"Ancestral","en":"Ancestral","fr":"Ancestral","pt":"Ancestral"}'::jsonb where id='frame_ancestral';
update public.cosmetic_items set name_i18n='{"es":"Acebo · Navidad 2026","en":"Holly · Christmas 2026","fr":"Houx · Nowel 2026","pt":"Azevinho · Natal 2026"}'::jsonb where id='frame_nowel_2026';
update public.cosmetic_reward_groups set title_i18n='{"es":"Elige un retrato","en":"Choose one portrait","fr":"Choisissez un portrait","pt":"Escolha um retrato"}'::jsonb where event_slug='christmas_2026'and slug='avatar';
update public.cosmetic_reward_groups set title_i18n='{"es":"Elige un banner","en":"Choose one banner","fr":"Choisissez une bannière","pt":"Escolha um banner"}'::jsonb where event_slug='christmas_2026'and slug='banner';
-- Default included group title
update public.cosmetic_reward_groups set title_i18n='{"es":"Incluidas","en":"Included","fr":"Incluses","pt":"Incluídas"}'::jsonb where event_slug='christmas_2026' and slug='included';
notify pgrst,'reload schema';
commit;

-- Register Bellaphone male/female portraits for heads 1 through 7.
-- Keep existing profiles and catalog permissions unchanged.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/bellaphone-m.webp'),
  ('/avatars/classes/v1/bellaphone-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-2-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-2-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-3-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-3-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-4-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-4-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-5-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-5-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-6-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-6-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-7-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-7-f.webp')
on conflict (path) do nothing;

commit;

-- New Year 2027: one portrait, one independent banner and a shared frame.
-- Seed a normal editable campaign without changing existing events or receipts.
begin;

insert into public.exclusive_rewards (slug, threshold, sort_order, unlock_source) values
  ('bakara_new_year_2027', null, 60, 'event'),
  ('tristepin_new_year_2027', null, 61, 'event')
on conflict (slug) do nothing;

insert into public.cosmetic_items (id, kind, appearance_slug, asset_path, unlock_source, threshold, name_i18n, frame_outset) values
  ('bakara_new_year_2027_avatar', 'avatar', 'bakara_new_year_2027', '/avatars/exclusive/v1/bakara-new-year-2027.webp', 'event', null, '{"es":"Bakara · Año Nuevo 2027","en":"Bakara · New Year 2027","fr":"Bakara · Nouvel An 2027","pt":"Bakara · Ano Novo 2027"}'::jsonb, 10),
  ('bakara_new_year_2027_banner', 'banner', 'bakara_new_year_2027', '/banners/exclusive/v1/bakara-new-year-2027.webp', 'event', null, '{"es":"Bakara · Año Nuevo 2027","en":"Bakara · New Year 2027","fr":"Bakara · Nouvel An 2027","pt":"Bakara · Ano Novo 2027"}'::jsonb, 10),
  ('tristepin_new_year_2027_avatar', 'avatar', 'tristepin_new_year_2027', '/avatars/exclusive/v1/tristepin-new-year-2027.webp', 'event', null, '{"es":"Tristepin · Año Nuevo 2027","en":"Percedal · New Year 2027","fr":"Tristepin · Nouvel An 2027","pt":"Tristepin · Ano Novo 2027"}'::jsonb, 10),
  ('tristepin_new_year_2027_banner', 'banner', 'tristepin_new_year_2027', '/banners/exclusive/v1/tristepin-new-year-2027.webp', 'event', null, '{"es":"Tristepin · Año Nuevo 2027","en":"Percedal · New Year 2027","fr":"Tristepin · Nouvel An 2027","pt":"Tristepin · Ano Novo 2027"}'::jsonb, 10),
  ('frame_new_year_2027', 'frame', null, '/frames/v1/frame-new-year-2027.svg', 'event', null, '{"es":"Medianoche · Año Nuevo 2027","en":"Midnight · New Year 2027","fr":"Minuit · Nouvel An 2027","pt":"Meia-noite · Ano Novo 2027"}'::jsonb, 10)
on conflict (id) do nothing;

-- Replaying the seed must also preserve later admin edits to groups or rewards.
do $seed$
declare v_created boolean;
begin
  insert into public.cosmetic_events (slug, title_key, title_i18n, description_i18n, starts_at, ends_at, status, popup_mode, audience, enabled)
  values ('new_year_2027', '', '{"es":"Año Nuevo 2027","en":"New Year 2027","fr":"Nouvel An 2027","pt":"Ano Novo 2027"}'::jsonb, '{"es":"Despide el año con Bakara y Tristepin. Elige un retrato y un banner por separado y recibe el marco Medianoche. Tus recompensas serán tuyas para siempre.","en":"Welcome the new year with Bakara and Percedal. Choose one portrait and one banner independently and receive the Midnight frame. Your rewards are yours to keep.","fr":"Fêtez la nouvelle année avec Bakara et Tristepin. Choisissez séparément un portrait et une bannière et recevez le cadre Minuit. Vos récompenses restent à vous.","pt":"Celebre o Ano Novo com Bakara e Tristepin. Escolha um retrato e um banner separadamente e receba a moldura Meia-noite. Suas recompensas ficam com você para sempre."}'::jsonb, '2026-12-31T00:00:00Z', '2027-01-02T00:00:00Z', 'published', 'auto', 'everyone', true)
  on conflict (slug) do nothing returning true into v_created;

  if v_created then
    insert into public.cosmetic_reward_groups (event_slug, slug, title_i18n, mode, sort_order) values
      ('new_year_2027', 'avatar', '{"es":"Elige un retrato","en":"Choose one portrait","fr":"Choisissez un portrait","pt":"Escolha um retrato"}'::jsonb, 'one', 0),
      ('new_year_2027', 'banner', '{"es":"Elige un banner","en":"Choose one banner","fr":"Choisissez une bannière","pt":"Escolha um banner"}'::jsonb, 'one', 1),
      ('new_year_2027', 'included', '{"es":"Incluido con tu elección","en":"Included with your choice","fr":"Inclus avec votre choix","pt":"Incluído com sua escolha"}'::jsonb, 'all', 2);

    insert into public.cosmetic_event_rewards (event_slug, cosmetic_id, group_slug, selection_mode) values
      ('new_year_2027', 'bakara_new_year_2027_avatar', 'avatar', 'choice'),
      ('new_year_2027', 'tristepin_new_year_2027_avatar', 'avatar', 'choice'),
      ('new_year_2027', 'bakara_new_year_2027_banner', 'banner', 'choice'),
      ('new_year_2027', 'tristepin_new_year_2027_banner', 'banner', 'choice'),
      ('new_year_2027', 'frame_new_year_2027', 'included', 'included');
  end if;
end;
$seed$;

notify pgrst, 'reload schema';
commit;

-- Register only the 40 completed eighth-head class portraits.
-- Preserve existing profiles, catalog entries and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-8-m.webp'),
  ('/avatars/classes/v1/cra-look-8-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-8-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-8-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-8-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-8-f.webp'),
  ('/avatars/classes/v1/enutrof-look-8-m.webp'),
  ('/avatars/classes/v1/enutrof-look-8-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-8-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-8-f.webp'),
  ('/avatars/classes/v1/feca-look-8-m.webp'),
  ('/avatars/classes/v1/feca-look-8-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-8-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-8-f.webp'),
  ('/avatars/classes/v1/forgelance-look-8-m.webp'),
  ('/avatars/classes/v1/forgelance-look-8-f.webp'),
  ('/avatars/classes/v1/huppermage-look-8-m.webp'),
  ('/avatars/classes/v1/huppermage-look-8-f.webp'),
  ('/avatars/classes/v1/iop-look-8-m.webp'),
  ('/avatars/classes/v1/iop-look-8-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-8-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-8-f.webp'),
  ('/avatars/classes/v1/osamodas-look-8-m.webp'),
  ('/avatars/classes/v1/osamodas-look-8-f.webp'),
  ('/avatars/classes/v1/ouginak-look-8-m.webp'),
  ('/avatars/classes/v1/ouginak-look-8-f.webp'),
  ('/avatars/classes/v1/pandawa-look-8-m.webp'),
  ('/avatars/classes/v1/pandawa-look-8-f.webp'),
  ('/avatars/classes/v1/rogue-look-8-m.webp'),
  ('/avatars/classes/v1/rogue-look-8-f.webp'),
  ('/avatars/classes/v1/sacrier-look-8-m.webp'),
  ('/avatars/classes/v1/sacrier-look-8-f.webp'),
  ('/avatars/classes/v1/sadida-look-8-m.webp'),
  ('/avatars/classes/v1/sadida-look-8-f.webp'),
  ('/avatars/classes/v1/sram-look-8-m.webp'),
  ('/avatars/classes/v1/sram-look-8-f.webp'),
  ('/avatars/classes/v1/xelor-look-8-m.webp'),
  ('/avatars/classes/v1/xelor-look-8-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-8-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-8-f.webp')
on conflict (path) do nothing;

commit;

-- Register only the 40 completed ninth-head class portraits.
-- Preserve existing profiles, catalog entries and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-9-m.webp'),
  ('/avatars/classes/v1/cra-look-9-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-9-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-9-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-9-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-9-f.webp'),
  ('/avatars/classes/v1/enutrof-look-9-m.webp'),
  ('/avatars/classes/v1/enutrof-look-9-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-9-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-9-f.webp'),
  ('/avatars/classes/v1/feca-look-9-m.webp'),
  ('/avatars/classes/v1/feca-look-9-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-9-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-9-f.webp'),
  ('/avatars/classes/v1/forgelance-look-9-m.webp'),
  ('/avatars/classes/v1/forgelance-look-9-f.webp'),
  ('/avatars/classes/v1/huppermage-look-9-m.webp'),
  ('/avatars/classes/v1/huppermage-look-9-f.webp'),
  ('/avatars/classes/v1/iop-look-9-m.webp'),
  ('/avatars/classes/v1/iop-look-9-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-9-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-9-f.webp'),
  ('/avatars/classes/v1/osamodas-look-9-m.webp'),
  ('/avatars/classes/v1/osamodas-look-9-f.webp'),
  ('/avatars/classes/v1/ouginak-look-9-m.webp'),
  ('/avatars/classes/v1/ouginak-look-9-f.webp'),
  ('/avatars/classes/v1/pandawa-look-9-m.webp'),
  ('/avatars/classes/v1/pandawa-look-9-f.webp'),
  ('/avatars/classes/v1/rogue-look-9-m.webp'),
  ('/avatars/classes/v1/rogue-look-9-f.webp'),
  ('/avatars/classes/v1/sacrier-look-9-m.webp'),
  ('/avatars/classes/v1/sacrier-look-9-f.webp'),
  ('/avatars/classes/v1/sadida-look-9-m.webp'),
  ('/avatars/classes/v1/sadida-look-9-f.webp'),
  ('/avatars/classes/v1/sram-look-9-m.webp'),
  ('/avatars/classes/v1/sram-look-9-f.webp'),
  ('/avatars/classes/v1/xelor-look-9-m.webp'),
  ('/avatars/classes/v1/xelor-look-9-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-9-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-9-f.webp')
on conflict (path) do nothing;

commit;

-- Register only the 40 completed tenth-head class portraits.
-- Preserve existing profiles, catalog entries and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-10-m.webp'),
  ('/avatars/classes/v1/cra-look-10-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-10-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-10-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-10-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-10-f.webp'),
  ('/avatars/classes/v1/enutrof-look-10-m.webp'),
  ('/avatars/classes/v1/enutrof-look-10-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-10-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-10-f.webp'),
  ('/avatars/classes/v1/feca-look-10-m.webp'),
  ('/avatars/classes/v1/feca-look-10-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-10-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-10-f.webp'),
  ('/avatars/classes/v1/forgelance-look-10-m.webp'),
  ('/avatars/classes/v1/forgelance-look-10-f.webp'),
  ('/avatars/classes/v1/huppermage-look-10-m.webp'),
  ('/avatars/classes/v1/huppermage-look-10-f.webp'),
  ('/avatars/classes/v1/iop-look-10-m.webp'),
  ('/avatars/classes/v1/iop-look-10-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-10-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-10-f.webp'),
  ('/avatars/classes/v1/osamodas-look-10-m.webp'),
  ('/avatars/classes/v1/osamodas-look-10-f.webp'),
  ('/avatars/classes/v1/ouginak-look-10-m.webp'),
  ('/avatars/classes/v1/ouginak-look-10-f.webp'),
  ('/avatars/classes/v1/pandawa-look-10-m.webp'),
  ('/avatars/classes/v1/pandawa-look-10-f.webp'),
  ('/avatars/classes/v1/rogue-look-10-m.webp'),
  ('/avatars/classes/v1/rogue-look-10-f.webp'),
  ('/avatars/classes/v1/sacrier-look-10-m.webp'),
  ('/avatars/classes/v1/sacrier-look-10-f.webp'),
  ('/avatars/classes/v1/sadida-look-10-m.webp'),
  ('/avatars/classes/v1/sadida-look-10-f.webp'),
  ('/avatars/classes/v1/sram-look-10-m.webp'),
  ('/avatars/classes/v1/sram-look-10-f.webp'),
  ('/avatars/classes/v1/xelor-look-10-m.webp'),
  ('/avatars/classes/v1/xelor-look-10-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-10-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-10-f.webp')
on conflict (path) do nothing;

commit;

begin;

alter table public.cosmetic_events alter column ends_at drop not null;
alter table public.cosmetic_events add column hide_after_claim boolean not null default false;

create or replace function public.cosmetic_event_state(p_start timestamptz,p_end timestamptz,p_now timestamptz)
returns text language sql immutable set search_path=public as $$
 select case when p_now<p_start then 'scheduled' when p_end is null or p_now<p_end then 'active' else 'ended' end;
$$;

create or replace function public.get_cosmetic_events() returns jsonb
language sql volatile security definer set search_path=public as $$
 with clock as materialized(select clock_timestamp() as server_now)
 select coalesce(jsonb_agg(jsonb_build_object('slug',e.slug,'title_key',e.title_key,'title_i18n',e.title_i18n,
 'description_i18n',e.description_i18n,'starts_at',e.starts_at,'ends_at',e.ends_at,'server_now',clock.server_now,
 'state',cosmetic_event_state(e.starts_at,e.ends_at,clock.server_now),'popup_mode',e.popup_mode,'hide_after_claim',e.hide_after_claim,
 'claimed_at',c.claimed_at,'choices',coalesce(c.choices,'{}'),
 'groups',(select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'title_i18n',g.title_i18n,'mode',g.mode) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,
 'asset_path',i.asset_path,'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,'group_slug',r.group_slug,
 'selection_mode',case g.mode when 'all' then 'included' else 'choice' end,
 'owned',exists(select 1 from user_cosmetics u where u.user_id=auth.uid() and u.cosmetic_id=i.id)) order by g.sort_order,i.id),'[]')
 from cosmetic_event_rewards r join cosmetic_items i on i.id=r.cosmetic_id join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug where r.event_slug=e.slug)
 ) order by e.starts_at,e.slug),'[]') from cosmetic_events e cross join clock
 left join cosmetic_claims c on c.event_slug=e.slug and c.user_id=auth.uid()
 where (e.enabled and e.status='published' and (e.audience='everyone' or exists(select 1 from cosmetic_event_recipients a where a.event_slug=e.slug and a.user_id=auth.uid()))) or c.user_id is not null;
$$;

create or replace function public.admin_save_cosmetic_event(p_document jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_old cosmetic_events;v_slug text:=p_document->>'slug';v_group jsonb;v_index integer:=0;v_item text;
 v_old_rules jsonb;v_new_rules jsonb;v_start timestamptz;v_end timestamptz;v_exists boolean;
begin
 if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(p_document->'title',120,true)
 or not cosmetic_localized_valid(p_document->'description',2000,false) or coalesce(p_document->>'status','') not in ('draft','published','paused','archived')
 or coalesce(p_document->>'popup_mode','') not in ('auto','manual','none') or coalesce(p_document->>'audience','') not in ('everyone','selected') then raise exception 'COSMETIC_EVENT_INVALID';end if;
 v_start:=(p_document->>'starts_at')::timestamptz;v_end:=(p_document->>'ends_at')::timestamptz;
 if v_start is null or not isfinite(v_start) or (v_end is not null and (not isfinite(v_end) or v_end<=v_start)) then raise exception 'COSMETIC_EVENT_INVALID';end if;
 if jsonb_typeof(p_document->'groups') is distinct from 'array' or jsonb_array_length(p_document->'groups')>12
 or (p_document->>'status'='published' and jsonb_array_length(p_document->'groups')=0) then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups') loop
  if coalesce(v_group->>'slug','')!~'^[a-z][a-z0-9_]{0,59}$' or coalesce(v_group->>'mode','') not in ('one','all') or not cosmetic_localized_valid(v_group->'title',120,true)
   or jsonb_typeof(v_group->'items') is distinct from 'array' or jsonb_array_length(v_group->'items') not between 1 and 100 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
  if exists(select 1 from jsonb_array_elements(v_group->'items') x where jsonb_typeof(x)<>'string' or not exists(select 1 from cosmetic_items where id=(x#>>'{}'))) then raise exception 'COSMETIC_ITEM_INVALID';end if;
 end loop;
 if (select count(*) from jsonb_array_elements(p_document->'groups')g)<>(select count(distinct g->>'slug')from jsonb_array_elements(p_document->'groups')g)
 or (select count(*) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)<>(select count(distinct i) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)
 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 if jsonb_typeof(p_document->'recipients') is distinct from 'array' or jsonb_array_length(p_document->'recipients')>500
 or (p_document->>'audience'='selected' and p_document->>'status'='published' and jsonb_array_length(p_document->'recipients')=0)
 then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 if exists(select 1 from jsonb_array_elements_text(p_document->'recipients')r where not exists(select 1 from profiles where id=r::uuid)) then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_event:'||v_slug,0));
 select * into v_old from cosmetic_events where slug=v_slug for update;v_exists:=found;
 if v_exists and v_old.revision<>coalesce((p_document->>'revision')::integer,0) then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 if not v_exists and coalesce((p_document->>'revision')::integer,0)<>0 then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'mode',g.mode,'items',(select jsonb_agg(r.cosmetic_id order by r.cosmetic_id)from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug))order by g.slug),'[]')into v_old_rules from cosmetic_reward_groups g where g.event_slug=v_slug;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g->>'slug','mode',g->>'mode','items',(select jsonb_agg(i order by i)from jsonb_array_elements_text(g->'items')i))order by g->>'slug'),'[]')into v_new_rules from jsonb_array_elements(p_document->'groups')g;
 if v_exists and v_old_rules<>v_new_rules and exists(select 1 from cosmetic_claims where event_slug=v_slug) then raise exception 'COSMETIC_EVENT_RULES_LOCKED';end if;
 insert into cosmetic_events(slug,title_key,title_i18n,description_i18n,starts_at,ends_at,status,popup_mode,audience,enabled,hide_after_claim)
 values(v_slug,'',p_document->'title',p_document->'description',v_start,v_end,p_document->>'status',p_document->>'popup_mode',p_document->>'audience',true,coalesce((p_document->>'hide_after_claim')::boolean,false))
 on conflict(slug)do update set title_i18n=excluded.title_i18n,description_i18n=excluded.description_i18n,starts_at=excluded.starts_at,ends_at=excluded.ends_at,hide_after_claim=excluded.hide_after_claim,status=excluded.status,popup_mode=excluded.popup_mode,audience=excluded.audience,enabled=true,revision=cosmetic_events.revision+1,updated_at=clock_timestamp();
 if v_old_rules is distinct from v_new_rules then
  delete from cosmetic_event_rewards where event_slug=v_slug;
  delete from cosmetic_reward_groups where event_slug=v_slug;
 end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups')loop
  insert into cosmetic_reward_groups(event_slug,slug,title_i18n,mode,sort_order)values(v_slug,v_group->>'slug',v_group->'title',v_group->>'mode',v_index)
  on conflict(event_slug,slug)do update set title_i18n=excluded.title_i18n,sort_order=excluded.sort_order;
  for v_item in select value from jsonb_array_elements_text(v_group->'items')loop
   insert into cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)values(v_slug,v_item,v_group->>'slug',case when v_group->>'mode'='all' then 'included' else 'choice' end)on conflict do nothing;
  end loop;v_index:=v_index+1;
 end loop;
 delete from cosmetic_event_recipients where event_slug=v_slug;
 insert into cosmetic_event_recipients(event_slug,user_id)select v_slug,value::uuid from jsonb_array_elements_text(p_document->'recipients')on conflict do nothing;
 insert into cosmetic_admin_history(actor_id,action,event_slug,details)values(v_actor,case when v_exists then 'event_updated' else 'event_created' end,v_slug,jsonb_build_object('before',to_jsonb(v_old),'after',p_document));
 return jsonb_build_object('slug',v_slug,'revision',(select revision from cosmetic_events where slug=v_slug));
end; $$;
revoke all on function public.admin_save_cosmetic_event(jsonb) from public,anon;
grant execute on function public.admin_save_cosmetic_event(jsonb) to authenticated;


notify pgrst,'reload schema';
commit;

begin;

alter table public.cosmetic_reward_groups drop constraint cosmetic_reward_groups_mode_check;
alter table public.cosmetic_reward_groups add constraint cosmetic_reward_groups_mode_check check(mode in ('one','all','bundle'));
alter table public.cosmetic_event_rewards add constraint cosmetic_event_rewards_group_item_unique unique(event_slug,group_slug,cosmetic_id);

create table public.cosmetic_reward_bundles (
 event_slug text not null,group_slug text not null,slug text not null check(slug ~ '^[a-z][a-z0-9_]{0,59}$'),
 title_i18n jsonb not null default '{}',description_i18n jsonb not null default '{}',available boolean not null default true,sort_order integer not null default 0,
 primary key(event_slug,group_slug,slug),
 foreign key(event_slug,group_slug) references public.cosmetic_reward_groups(event_slug,slug) on delete cascade
);
grant select on public.cosmetic_reward_bundles to anon,authenticated,service_role;
create table public.cosmetic_bundle_items (
 event_slug text not null,group_slug text not null,bundle_slug text not null,cosmetic_id text not null,
 primary key(event_slug,group_slug,bundle_slug,cosmetic_id),
 foreign key(event_slug,group_slug,bundle_slug) references public.cosmetic_reward_bundles(event_slug,group_slug,slug) on delete cascade,
 foreign key(event_slug,group_slug,cosmetic_id) references public.cosmetic_event_rewards(event_slug,group_slug,cosmetic_id) on delete cascade
);
grant select on public.cosmetic_bundle_items to anon,authenticated,service_role;
alter table public.cosmetic_reward_bundles enable row level security;
alter table public.cosmetic_bundle_items enable row level security;
revoke all on public.cosmetic_reward_bundles,public.cosmetic_bundle_items from public,anon,authenticated;
grant all on public.cosmetic_reward_bundles,public.cosmetic_bundle_items to service_role;
grant select on public.cosmetic_reward_bundles,public.cosmetic_bundle_items to anon,authenticated;
create or replace function public.cosmetic_bundle_visible(p_event text) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from cosmetic_events e where e.slug=p_event and e.enabled and e.status='published'
 and(e.audience='everyone' or exists(select 1 from cosmetic_event_recipients r where r.event_slug=e.slug and r.user_id=auth.uid())));
$$;
revoke all on function public.cosmetic_bundle_visible(text) from public;
grant execute on function public.cosmetic_bundle_visible(text) to anon,authenticated;
drop policy if exists "published bundle choices" on public.cosmetic_reward_bundles;
create policy "published bundle choices" on public.cosmetic_reward_bundles for select using(public.cosmetic_bundle_visible(event_slug));
drop policy if exists "published bundle members" on public.cosmetic_bundle_items;
create policy "published bundle members" on public.cosmetic_bundle_items for select using(exists(
 select 1 from public.cosmetic_reward_bundles b where b.event_slug=cosmetic_bundle_items.event_slug and b.group_slug=cosmetic_bundle_items.group_slug and b.slug=cosmetic_bundle_items.bundle_slug));
create function public.cosmetic_bundles_json(p_event text,p_group text) returns jsonb
language sql stable set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('slug',b.slug,'title_i18n',b.title_i18n,'description_i18n',b.description_i18n,'available',b.available,'items',
 coalesce((select jsonb_agg(i.cosmetic_id order by i.cosmetic_id)from cosmetic_bundle_items i where i.event_slug=b.event_slug and i.group_slug=b.group_slug and i.bundle_slug=b.slug),'[]')) order by b.sort_order,b.slug),'[]')
 from cosmetic_reward_bundles b where b.event_slug=p_event and b.group_slug=p_group;
$$;
revoke all on function public.cosmetic_bundles_json(text,text) from public,anon,authenticated;
create function public.cosmetic_bundle_rules(p_bundles jsonb) returns jsonb
language sql immutable set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('slug',b->>'slug','available',coalesce((b->>'available')::boolean,true),'items',(select jsonb_agg(i order by i) from jsonb_array_elements_text(b->'items')i))order by b->>'slug'),'[]')
 from jsonb_array_elements(coalesce(p_bundles,'[]'))b;
$$;
revoke all on function public.cosmetic_bundle_rules(jsonb) from public,anon,authenticated;

create or replace function public.get_cosmetic_events() returns jsonb
language sql volatile security definer set search_path=public as $$
 with clock as materialized(select clock_timestamp() as server_now)
 select coalesce(jsonb_agg(jsonb_build_object('slug',e.slug,'title_key',e.title_key,'title_i18n',e.title_i18n,
 'description_i18n',e.description_i18n,'starts_at',e.starts_at,'ends_at',e.ends_at,'server_now',clock.server_now,
 'state',cosmetic_event_state(e.starts_at,e.ends_at,clock.server_now),'popup_mode',e.popup_mode,'hide_after_claim',e.hide_after_claim,
 'claimed_at',c.claimed_at,'choices',coalesce(c.choices,'{}'),
 'groups',(select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'title_i18n',g.title_i18n,'mode',g.mode,'bundles',cosmetic_bundles_json(e.slug,g.slug)) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,
 'asset_path',i.asset_path,'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,'group_slug',r.group_slug,
 'selection_mode',case g.mode when 'all' then 'included' else 'choice' end,
 'owned',exists(select 1 from user_cosmetics u where u.user_id=auth.uid() and u.cosmetic_id=i.id)) order by g.sort_order,i.id),'[]')
 from cosmetic_event_rewards r join cosmetic_items i on i.id=r.cosmetic_id join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug where r.event_slug=e.slug)
 ) order by e.starts_at,e.slug),'[]') from cosmetic_events e cross join clock
 left join cosmetic_claims c on c.event_slug=e.slug and c.user_id=auth.uid()
 where (e.enabled and e.status='published' and (e.audience='everyone' or exists(select 1 from cosmetic_event_recipients a where a.event_slug=e.slug and a.user_id=auth.uid()))) or c.user_id is not null;
$$;

create or replace function public.claim_cosmetic_event(p_event_slug text,p_choices jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_event cosmetic_events;v_claim cosmetic_claims;v_now timestamptz;v_inserted boolean;
begin
 if v_user is null then raise exception 'NOT_AUTHENTICATED';end if;
 select * into v_event from cosmetic_events where slug=p_event_slug for share;
 if not found then raise exception 'COSMETIC_EVENT_NOT_FOUND';end if;
 select * into v_claim from cosmetic_claims where user_id=v_user and event_slug=p_event_slug;
 if found then return jsonb_build_object('event_slug',p_event_slug,'claimed_at',v_claim.claimed_at,'choices',v_claim.choices,'already_claimed',true);end if;
 v_now:=clock_timestamp();
 if not v_event.enabled or v_event.status<>'published' or cosmetic_event_state(v_event.starts_at,v_event.ends_at,v_now)<>'active'
  or (v_event.audience='selected' and not exists(select 1 from cosmetic_event_recipients where event_slug=p_event_slug and user_id=v_user)) then raise exception 'COSMETIC_EVENT_UNAVAILABLE';end if;
 if not exists(select 1 from cosmetic_event_rewards where event_slug=p_event_slug) then raise exception 'COSMETIC_EVENT_EMPTY';end if;
 if p_choices is null or jsonb_typeof(p_choices)<>'object' then raise exception 'COSMETIC_CHOICES_INVALID';end if;
 if exists(select 1 from jsonb_each(p_choices) c where jsonb_typeof(c.value)<>'string' or not exists(
  select 1 from cosmetic_event_rewards r join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug
  where r.event_slug=p_event_slug and g.slug=c.key and ((g.mode='one' and r.cosmetic_id=(c.value#>>'{}')) or (g.mode='bundle' and exists(select 1 from cosmetic_reward_bundles b where b.event_slug=g.event_slug and b.group_slug=g.slug and b.available and b.slug=(c.value#>>'{}'))))))
  or exists(select 1 from cosmetic_reward_groups g where g.event_slug=p_event_slug and g.mode in ('one','bundle') and not(p_choices?g.slug)) then raise exception 'COSMETIC_CHOICES_INVALID';end if;
 insert into cosmetic_claims(user_id,event_slug,claimed_at,choices) values(v_user,p_event_slug,v_now,p_choices)
 on conflict(user_id,event_slug) do nothing returning * into v_claim;v_inserted:=found;
 if v_inserted then
  insert into user_cosmetics(user_id,cosmetic_id,event_slug,acquired_at)
  select v_user,r.cosmetic_id,p_event_slug,v_claim.claimed_at from cosmetic_event_rewards r
  join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug
  where r.event_slug=p_event_slug and (g.mode='all' or (g.mode='one' and r.cosmetic_id=(p_choices->>g.slug)) or (g.mode='bundle' and exists(select 1 from cosmetic_bundle_items b where b.event_slug=r.event_slug and b.group_slug=r.group_slug and b.bundle_slug=(p_choices->>g.slug) and b.cosmetic_id=r.cosmetic_id))) on conflict(user_id,cosmetic_id) do nothing;
 else select * into v_claim from cosmetic_claims where user_id=v_user and event_slug=p_event_slug;end if;
 return jsonb_build_object('event_slug',p_event_slug,'claimed_at',v_claim.claimed_at,'choices',v_claim.choices,'already_claimed',not v_inserted);
end; $$;

create or replace function public.admin_cosmetic_workspace() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 perform require_cosmetic_admin();
 return jsonb_build_object('items',cosmetic_catalog_json(),
 'events',(select coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('claim_count',(select count(*) from cosmetic_claims c where c.event_slug=e.slug),
 'recipient_users',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'username',p.username)),'[]') from cosmetic_event_recipients a join profiles p on p.id=a.user_id where a.event_slug=e.slug),
 'recipients',(select coalesce(jsonb_agg(a.user_id),'[]') from cosmetic_event_recipients a where a.event_slug=e.slug),
 'groups',(select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('bundles',cosmetic_bundles_json(e.slug,g.slug),'items',(select coalesce(jsonb_agg(r.cosmetic_id order by r.cosmetic_id),'[]') from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug)) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug)) order by e.updated_at desc),'[]') from cosmetic_events e),
 'history',(select coalesce(jsonb_agg(row_to_json(h)),'[]') from(select a.*,p.username as target_username,q.username as actor_username from cosmetic_admin_history a left join profiles p on p.id=a.target_user_id left join profiles q on q.id=a.actor_id order by a.created_at desc limit 100)h));
end; $$;
revoke all on function public.admin_cosmetic_workspace() from public,anon;
grant execute on function public.admin_cosmetic_workspace() to authenticated;

create or replace function public.admin_save_cosmetic_event(p_document jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_old cosmetic_events;v_slug text:=p_document->>'slug';v_group jsonb;v_index integer:=0;v_item text;
 v_old_rules jsonb;v_new_rules jsonb;v_start timestamptz;v_end timestamptz;v_exists boolean;v_bundle jsonb;v_bundle_index integer;
begin
 if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(p_document->'title',120,true)
 or not cosmetic_localized_valid(p_document->'description',2000,false) or coalesce(p_document->>'status','') not in ('draft','published','paused','archived')
 or coalesce(p_document->>'popup_mode','') not in ('auto','manual','none') or coalesce(p_document->>'audience','') not in ('everyone','selected') then raise exception 'COSMETIC_EVENT_INVALID';end if;
 v_start:=(p_document->>'starts_at')::timestamptz;v_end:=(p_document->>'ends_at')::timestamptz;
 if v_start is null or not isfinite(v_start) or (v_end is not null and (not isfinite(v_end) or v_end<=v_start)) then raise exception 'COSMETIC_EVENT_INVALID';end if;
 if jsonb_typeof(p_document->'groups') is distinct from 'array' or jsonb_array_length(p_document->'groups')>12
 or (p_document->>'status'='published' and jsonb_array_length(p_document->'groups')=0) then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups') loop
  if coalesce(v_group->>'slug','')!~'^[a-z][a-z0-9_]{0,59}$' or coalesce(v_group->>'mode','') not in ('one','all','bundle') or not cosmetic_localized_valid(v_group->'title',120,true)
   or jsonb_typeof(v_group->'items') is distinct from 'array' or jsonb_array_length(v_group->'items') not between 1 and 100 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
  if exists(select 1 from jsonb_array_elements(v_group->'items') x where jsonb_typeof(x)<>'string' or not exists(select 1 from cosmetic_items where id=(x#>>'{}'))) then raise exception 'COSMETIC_ITEM_INVALID';end if;
 end loop;
 if (select count(*) from jsonb_array_elements(p_document->'groups')g)<>(select count(distinct g->>'slug')from jsonb_array_elements(p_document->'groups')g)
 or (select count(*) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)<>(select count(distinct i) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)
 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 if jsonb_typeof(p_document->'recipients') is distinct from 'array' or jsonb_array_length(p_document->'recipients')>500
 or (p_document->>'audience'='selected' and p_document->>'status'='published' and jsonb_array_length(p_document->'recipients')=0)
 then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 if exists(select 1 from jsonb_array_elements_text(p_document->'recipients')r where not exists(select 1 from profiles where id=r::uuid)) then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups') loop
  if v_group->>'mode'='bundle' then
   if jsonb_typeof(v_group->'bundles') is distinct from 'array' or jsonb_array_length(v_group->'bundles') not between 1 and 100 then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
   if (select count(*) from jsonb_array_elements(v_group->'bundles'))<>(select count(distinct b->>'slug') from jsonb_array_elements(v_group->'bundles')b) then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
   for v_bundle in select value from jsonb_array_elements(v_group->'bundles') loop
    if coalesce(v_bundle->>'slug','')!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(v_bundle->'title',120,true)
     or not cosmetic_localized_valid(coalesce(v_bundle->'description','{}'),500,false)
     or (v_bundle?'available' and jsonb_typeof(v_bundle->'available') is distinct from 'boolean')
     or jsonb_typeof(v_bundle->'items') is distinct from 'array' then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
    if (coalesce((v_bundle->>'available')::boolean,true) and jsonb_array_length(v_bundle->'items') not between 1 and 100)
     or (not coalesce((v_bundle->>'available')::boolean,true) and jsonb_array_length(v_bundle->'items')<>0)
     or exists(select 1 from jsonb_array_elements(v_bundle->'items')i where jsonb_typeof(i)<>'string' or not((v_group->'items')?(i#>>'{}')))
     or (select count(*)from jsonb_array_elements(v_bundle->'items'))<>(select count(distinct i)from jsonb_array_elements(v_bundle->'items')i)
     then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
   end loop;
   if not exists(select 1 from jsonb_array_elements(v_group->'bundles')b where coalesce((b->>'available')::boolean,true))
    or exists(select 1 from jsonb_array_elements_text(v_group->'items')i where not exists(select 1 from jsonb_array_elements(v_group->'bundles')b where coalesce((b->>'available')::boolean,true) and (b->'items')?i)) then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
  elsif jsonb_array_length(coalesce(v_group->'bundles','[]'))<>0 then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_event:'||v_slug,0));
 select * into v_old from cosmetic_events where slug=v_slug for update;v_exists:=found;
 if v_exists and v_old.revision<>coalesce((p_document->>'revision')::integer,0) then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 if not v_exists and coalesce((p_document->>'revision')::integer,0)<>0 then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'mode',g.mode,'bundles',cosmetic_bundle_rules(cosmetic_bundles_json(v_slug,g.slug)),'items',(select jsonb_agg(r.cosmetic_id order by r.cosmetic_id)from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug))order by g.slug),'[]')into v_old_rules from cosmetic_reward_groups g where g.event_slug=v_slug;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g->>'slug','mode',g->>'mode','bundles',cosmetic_bundle_rules(g->'bundles'),'items',(select jsonb_agg(i order by i)from jsonb_array_elements_text(g->'items')i))order by g->>'slug'),'[]')into v_new_rules from jsonb_array_elements(p_document->'groups')g;
 if v_exists and v_old_rules<>v_new_rules and exists(select 1 from cosmetic_claims where event_slug=v_slug) then raise exception 'COSMETIC_EVENT_RULES_LOCKED';end if;
 insert into cosmetic_events(slug,title_key,title_i18n,description_i18n,starts_at,ends_at,status,popup_mode,audience,enabled,hide_after_claim)
 values(v_slug,'',p_document->'title',p_document->'description',v_start,v_end,p_document->>'status',p_document->>'popup_mode',p_document->>'audience',true,coalesce((p_document->>'hide_after_claim')::boolean,false))
 on conflict(slug)do update set title_i18n=excluded.title_i18n,description_i18n=excluded.description_i18n,starts_at=excluded.starts_at,ends_at=excluded.ends_at,hide_after_claim=excluded.hide_after_claim,status=excluded.status,popup_mode=excluded.popup_mode,audience=excluded.audience,enabled=true,revision=cosmetic_events.revision+1,updated_at=clock_timestamp();
 if v_old_rules is distinct from v_new_rules then
  delete from cosmetic_event_rewards where event_slug=v_slug;
  delete from cosmetic_reward_groups where event_slug=v_slug;
 end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups')loop
  insert into cosmetic_reward_groups(event_slug,slug,title_i18n,mode,sort_order)values(v_slug,v_group->>'slug',v_group->'title',v_group->>'mode',v_index)
  on conflict(event_slug,slug)do update set title_i18n=excluded.title_i18n,sort_order=excluded.sort_order;
  for v_item in select value from jsonb_array_elements_text(v_group->'items')loop
   insert into cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)values(v_slug,v_item,v_group->>'slug',case when v_group->>'mode'='all' then 'included' else 'choice' end)on conflict do nothing;
  end loop;
  v_bundle_index:=0;
  for v_bundle in select value from jsonb_array_elements(coalesce(v_group->'bundles','[]'))loop
   insert into cosmetic_reward_bundles(event_slug,group_slug,slug,title_i18n,description_i18n,available,sort_order)values(v_slug,v_group->>'slug',v_bundle->>'slug',v_bundle->'title',coalesce(v_bundle->'description','{}'),coalesce((v_bundle->>'available')::boolean,true),v_bundle_index)
    on conflict(event_slug,group_slug,slug)do update set title_i18n=excluded.title_i18n,description_i18n=excluded.description_i18n,available=excluded.available,sort_order=excluded.sort_order;
   insert into cosmetic_bundle_items(event_slug,group_slug,bundle_slug,cosmetic_id)select v_slug,v_group->>'slug',v_bundle->>'slug',i from jsonb_array_elements_text(v_bundle->'items')i on conflict do nothing;
   v_bundle_index:=v_bundle_index+1;
  end loop;v_index:=v_index+1;
 end loop;
 delete from cosmetic_event_recipients where event_slug=v_slug;
 insert into cosmetic_event_recipients(event_slug,user_id)select v_slug,value::uuid from jsonb_array_elements_text(p_document->'recipients')on conflict do nothing;
 insert into cosmetic_admin_history(actor_id,action,event_slug,details)values(v_actor,case when v_exists then 'event_updated' else 'event_created' end,v_slug,jsonb_build_object('before',to_jsonb(v_old),'after',p_document));
 return jsonb_build_object('slug',v_slug,'revision',(select revision from cosmetic_events where slug=v_slug));
end; $$;
revoke all on function public.admin_save_cosmetic_event(jsonb) from public,anon;
grant execute on function public.admin_save_cosmetic_event(jsonb) to authenticated;



notify pgrst,'reload schema';
commit;

-- Permanent, collection-only main-class event. One server-defined complete set per account.
begin;

insert into public.exclusive_rewards(slug,threshold,sort_order,unlock_source) values
 ('main_cra',null,100,'event'),
 ('main_ecaflip',null,101,'event'),
 ('main_eniripsa',null,102,'event'),
 ('main_enutrof',null,103,'event'),
 ('main_eliotrope',null,104,'event'),
 ('main_feca',null,105,'event'),
 ('main_foggernaut',null,106,'event'),
 ('main_iop',null,107,'event'),
 ('main_masqueraider',null,108,'event'),
 ('main_osamodas',null,109,'event'),
 ('main_ouginak',null,110,'event'),
 ('main_pandawa',null,111,'event'),
 ('main_rogue',null,112,'event'),
 ('main_sacrier',null,113,'event'),
 ('main_sadida',null,114,'event'),
 ('main_sram',null,115,'event'),
 ('main_xelor',null,116,'event')
on conflict(slug)do nothing;

insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n,frame_outset)values
 ('main_cra_avatar','avatar','main_cra','/avatars/exclusive/v1/main-cra.webp','event',null,'{"es":"Ocra · Divinidad","en":"Cra · Divinity","fr":"Crâ · Divinité","pt":"Cra · Divindade"}'::jsonb,10),
 ('main_cra_banner','banner','main_cra','/banners/exclusive/v1/main-cra.webp','event',null,'{"es":"Ocra · Santuario","en":"Cra · Sanctuary","fr":"Crâ · Sanctuaire","pt":"Cra · Santuário"}'::jsonb,10),
 ('main_cra_frame','frame',null,'/frames/v1/frame-main-cra.svg','event',null,'{"es":"Ocra · Marco divino","en":"Cra · Divine frame","fr":"Crâ · Cadre divin","pt":"Cra · Moldura divina"}'::jsonb,10),
 ('main_ecaflip_avatar','avatar','main_ecaflip','/avatars/exclusive/v1/main-ecaflip.webp','event',null,'{"es":"Zurcarák · Divinidad","en":"Ecaflip · Divinity","fr":"Ecaflip · Divinité","pt":"Ecaflip · Divindade"}'::jsonb,10),
 ('main_ecaflip_banner','banner','main_ecaflip','/banners/exclusive/v1/main-ecaflip.webp','event',null,'{"es":"Zurcarák · Santuario","en":"Ecaflip · Sanctuary","fr":"Ecaflip · Sanctuaire","pt":"Ecaflip · Santuário"}'::jsonb,10),
 ('main_ecaflip_frame','frame',null,'/frames/v1/frame-main-ecaflip.svg','event',null,'{"es":"Zurcarák · Marco divino","en":"Ecaflip · Divine frame","fr":"Ecaflip · Cadre divin","pt":"Ecaflip · Moldura divina"}'::jsonb,10),
 ('main_eniripsa_avatar','avatar','main_eniripsa','/avatars/exclusive/v1/main-eniripsa.webp','event',null,'{"es":"Aniripsa · Divinidad","en":"Eniripsa · Divinity","fr":"Eniripsa · Divinité","pt":"Eniripsa · Divindade"}'::jsonb,10),
 ('main_eniripsa_banner','banner','main_eniripsa','/banners/exclusive/v1/main-eniripsa.webp','event',null,'{"es":"Aniripsa · Santuario","en":"Eniripsa · Sanctuary","fr":"Eniripsa · Sanctuaire","pt":"Eniripsa · Santuário"}'::jsonb,10),
 ('main_eniripsa_frame','frame',null,'/frames/v1/frame-main-eniripsa.svg','event',null,'{"es":"Aniripsa · Marco divino","en":"Eniripsa · Divine frame","fr":"Eniripsa · Cadre divin","pt":"Eniripsa · Moldura divina"}'::jsonb,10),
 ('main_enutrof_avatar','avatar','main_enutrof','/avatars/exclusive/v1/main-enutrof.webp','event',null,'{"es":"Anutrof · Divinidad","en":"Enutrof · Divinity","fr":"Enutrof · Divinité","pt":"Enutrof · Divindade"}'::jsonb,10),
 ('main_enutrof_banner','banner','main_enutrof','/banners/exclusive/v1/main-enutrof.webp','event',null,'{"es":"Anutrof · Santuario","en":"Enutrof · Sanctuary","fr":"Enutrof · Sanctuaire","pt":"Enutrof · Santuário"}'::jsonb,10),
 ('main_enutrof_frame','frame',null,'/frames/v1/frame-main-enutrof.svg','event',null,'{"es":"Anutrof · Marco divino","en":"Enutrof · Divine frame","fr":"Enutrof · Cadre divin","pt":"Enutrof · Moldura divina"}'::jsonb,10),
 ('main_eliotrope_avatar','avatar','main_eliotrope','/avatars/exclusive/v1/main-eliotrope.webp','event',null,'{"es":"Rey Dios · Divinidad","en":"God-King · Divinity","fr":"Roi-Dieu · Divinité","pt":"Rei-Deus · Divindade"}'::jsonb,10),
 ('main_eliotrope_banner','banner','main_eliotrope','/banners/exclusive/v1/main-eliotrope.webp','event',null,'{"es":"Rey Dios · Santuario","en":"God-King · Sanctuary","fr":"Roi-Dieu · Sanctuaire","pt":"Rei-Deus · Santuário"}'::jsonb,10),
 ('main_eliotrope_frame','frame',null,'/frames/v1/frame-main-eliotrope.svg','event',null,'{"es":"Rey Dios · Marco divino","en":"God-King · Divine frame","fr":"Roi-Dieu · Cadre divin","pt":"Rei-Deus · Moldura divina"}'::jsonb,10),
 ('main_feca_avatar','avatar','main_feca','/avatars/exclusive/v1/main-feca.webp','event',null,'{"es":"Feca · Divinidad","en":"Feca · Divinity","fr":"Féca · Divinité","pt":"Feca · Divindade"}'::jsonb,10),
 ('main_feca_banner','banner','main_feca','/banners/exclusive/v1/main-feca.webp','event',null,'{"es":"Feca · Santuario","en":"Feca · Sanctuary","fr":"Féca · Sanctuaire","pt":"Feca · Santuário"}'::jsonb,10),
 ('main_feca_frame','frame',null,'/frames/v1/frame-main-feca.svg','event',null,'{"es":"Feca · Marco divino","en":"Feca · Divine frame","fr":"Féca · Cadre divin","pt":"Feca · Moldura divina"}'::jsonb,10),
 ('main_foggernaut_avatar','avatar','main_foggernaut','/avatars/exclusive/v1/main-foggernaut.webp','event',null,'{"es":"Oktapodas · Divinidad","en":"Oktapodas · Divinity","fr":"Oktapodas · Divinité","pt":"Oktapodas · Divindade"}'::jsonb,10),
 ('main_foggernaut_banner','banner','main_foggernaut','/banners/exclusive/v1/main-foggernaut.webp','event',null,'{"es":"Oktapodas · Santuario","en":"Oktapodas · Sanctuary","fr":"Oktapodas · Sanctuaire","pt":"Oktapodas · Santuário"}'::jsonb,10),
 ('main_foggernaut_frame','frame',null,'/frames/v1/frame-main-foggernaut.svg','event',null,'{"es":"Oktapodas · Marco divino","en":"Oktapodas · Divine frame","fr":"Oktapodas · Cadre divin","pt":"Oktapodas · Moldura divina"}'::jsonb,10),
 ('main_iop_avatar','avatar','main_iop','/avatars/exclusive/v1/main-iop.webp','event',null,'{"es":"Yopuka · Divinidad","en":"Iop · Divinity","fr":"Iop · Divinité","pt":"Iop · Divindade"}'::jsonb,10),
 ('main_iop_banner','banner','main_iop','/banners/exclusive/v1/main-iop.webp','event',null,'{"es":"Yopuka · Santuario","en":"Iop · Sanctuary","fr":"Iop · Sanctuaire","pt":"Iop · Santuário"}'::jsonb,10),
 ('main_iop_frame','frame',null,'/frames/v1/frame-main-iop.svg','event',null,'{"es":"Yopuka · Marco divino","en":"Iop · Divine frame","fr":"Iop · Cadre divin","pt":"Iop · Moldura divina"}'::jsonb,10),
 ('main_masqueraider_avatar','avatar','main_masqueraider','/avatars/exclusive/v1/main-masqueraider.webp','event',null,'{"es":"Sadida · Máscaras · Divinidad","en":"Sadida · Masks · Divinity","fr":"Sadida · Masques · Divinité","pt":"Sadida · Máscaras · Divindade"}'::jsonb,10),
 ('main_masqueraider_banner','banner','main_masqueraider','/banners/exclusive/v1/main-masqueraider.webp','event',null,'{"es":"Sadida · Máscaras · Santuario","en":"Sadida · Masks · Sanctuary","fr":"Sadida · Masques · Sanctuaire","pt":"Sadida · Máscaras · Santuário"}'::jsonb,10),
 ('main_masqueraider_frame','frame',null,'/frames/v1/frame-main-masqueraider.svg','event',null,'{"es":"Sadida · Máscaras · Marco divino","en":"Sadida · Masks · Divine frame","fr":"Sadida · Masques · Cadre divin","pt":"Sadida · Máscaras · Moldura divina"}'::jsonb,10),
 ('main_osamodas_avatar','avatar','main_osamodas','/avatars/exclusive/v1/main-osamodas.webp','event',null,'{"es":"Osamodas · Divinidad","en":"Osamodas · Divinity","fr":"Osamodas · Divinité","pt":"Osamodas · Divindade"}'::jsonb,10),
 ('main_osamodas_banner','banner','main_osamodas','/banners/exclusive/v1/main-osamodas.webp','event',null,'{"es":"Osamodas · Santuario","en":"Osamodas · Sanctuary","fr":"Osamodas · Sanctuaire","pt":"Osamodas · Santuário"}'::jsonb,10),
 ('main_osamodas_frame','frame',null,'/frames/v1/frame-main-osamodas.svg','event',null,'{"es":"Osamodas · Marco divino","en":"Osamodas · Divine frame","fr":"Osamodas · Cadre divin","pt":"Osamodas · Moldura divina"}'::jsonb,10),
 ('main_ouginak_avatar','avatar','main_ouginak','/avatars/exclusive/v1/main-ouginak.webp','event',null,'{"es":"Uginak · Divinidad","en":"Ouginak · Divinity","fr":"Ouginak · Divinité","pt":"Kilorf · Divindade"}'::jsonb,10),
 ('main_ouginak_banner','banner','main_ouginak','/banners/exclusive/v1/main-ouginak.webp','event',null,'{"es":"Uginak · Santuario","en":"Ouginak · Sanctuary","fr":"Ouginak · Sanctuaire","pt":"Kilorf · Santuário"}'::jsonb,10),
 ('main_ouginak_frame','frame',null,'/frames/v1/frame-main-ouginak.svg','event',null,'{"es":"Uginak · Marco divino","en":"Ouginak · Divine frame","fr":"Ouginak · Cadre divin","pt":"Kilorf · Moldura divina"}'::jsonb,10),
 ('main_pandawa_avatar','avatar','main_pandawa','/avatars/exclusive/v1/main-pandawa.webp','event',null,'{"es":"Pandawa · Divinidad","en":"Pandawa · Divinity","fr":"Pandawa · Divinité","pt":"Pandawa · Divindade"}'::jsonb,10),
 ('main_pandawa_banner','banner','main_pandawa','/banners/exclusive/v1/main-pandawa.webp','event',null,'{"es":"Pandawa · Santuario","en":"Pandawa · Sanctuary","fr":"Pandawa · Sanctuaire","pt":"Pandawa · Santuário"}'::jsonb,10),
 ('main_pandawa_frame','frame',null,'/frames/v1/frame-main-pandawa.svg','event',null,'{"es":"Pandawa · Marco divino","en":"Pandawa · Divine frame","fr":"Pandawa · Cadre divin","pt":"Pandawa · Moldura divina"}'::jsonb,10),
 ('main_rogue_avatar','avatar','main_rogue','/avatars/exclusive/v1/main-rogue.webp','event',null,'{"es":"Dralbour · Divinidad","en":"Dralbour · Divinity","fr":"Dralbour · Divinité","pt":"Dralbour · Divindade"}'::jsonb,10),
 ('main_rogue_banner','banner','main_rogue','/banners/exclusive/v1/main-rogue.webp','event',null,'{"es":"Dralbour · Santuario","en":"Dralbour · Sanctuary","fr":"Dralbour · Sanctuaire","pt":"Dralbour · Santuário"}'::jsonb,10),
 ('main_rogue_frame','frame',null,'/frames/v1/frame-main-rogue.svg','event',null,'{"es":"Dralbour · Marco divino","en":"Dralbour · Divine frame","fr":"Dralbour · Cadre divin","pt":"Dralbour · Moldura divina"}'::jsonb,10),
 ('main_sacrier_avatar','avatar','main_sacrier','/avatars/exclusive/v1/main-sacrier.webp','event',null,'{"es":"Sacrógrito · Divinidad","en":"Sacrier · Divinity","fr":"Sacrieur · Divinité","pt":"Sacrier · Divindade"}'::jsonb,10),
 ('main_sacrier_banner','banner','main_sacrier','/banners/exclusive/v1/main-sacrier.webp','event',null,'{"es":"Sacrógrito · Santuario","en":"Sacrier · Sanctuary","fr":"Sacrieur · Sanctuaire","pt":"Sacrier · Santuário"}'::jsonb,10),
 ('main_sacrier_frame','frame',null,'/frames/v1/frame-main-sacrier.svg','event',null,'{"es":"Sacrógrito · Marco divino","en":"Sacrier · Divine frame","fr":"Sacrieur · Cadre divin","pt":"Sacrier · Moldura divina"}'::jsonb,10),
 ('main_sadida_avatar','avatar','main_sadida','/avatars/exclusive/v1/main-sadida.webp','event',null,'{"es":"Sadida · Divinidad","en":"Sadida · Divinity","fr":"Sadida · Divinité","pt":"Sadida · Divindade"}'::jsonb,10),
 ('main_sadida_banner','banner','main_sadida','/banners/exclusive/v1/main-sadida.webp','event',null,'{"es":"Sadida · Santuario","en":"Sadida · Sanctuary","fr":"Sadida · Sanctuaire","pt":"Sadida · Santuário"}'::jsonb,10),
 ('main_sadida_frame','frame',null,'/frames/v1/frame-main-sadida.svg','event',null,'{"es":"Sadida · Marco divino","en":"Sadida · Divine frame","fr":"Sadida · Cadre divin","pt":"Sadida · Moldura divina"}'::jsonb,10),
 ('main_sram_avatar','avatar','main_sram','/avatars/exclusive/v1/main-sram.webp','event',null,'{"es":"Sram · Divinidad","en":"Sram · Divinity","fr":"Sram · Divinité","pt":"Sram · Divindade"}'::jsonb,10),
 ('main_sram_banner','banner','main_sram','/banners/exclusive/v1/main-sram.webp','event',null,'{"es":"Sram · Santuario","en":"Sram · Sanctuary","fr":"Sram · Sanctuaire","pt":"Sram · Santuário"}'::jsonb,10),
 ('main_sram_frame','frame',null,'/frames/v1/frame-main-sram.svg','event',null,'{"es":"Sram · Marco divino","en":"Sram · Divine frame","fr":"Sram · Cadre divin","pt":"Sram · Moldura divina"}'::jsonb,10),
 ('main_xelor_avatar','avatar','main_xelor','/avatars/exclusive/v1/main-xelor.webp','event',null,'{"es":"Xelor · Divinidad","en":"Xelor · Divinity","fr":"Xélor · Divinité","pt":"Xelor · Divindade"}'::jsonb,10),
 ('main_xelor_banner','banner','main_xelor','/banners/exclusive/v1/main-xelor.webp','event',null,'{"es":"Xelor · Santuario","en":"Xelor · Sanctuary","fr":"Xélor · Sanctuaire","pt":"Xelor · Santuário"}'::jsonb,10),
 ('main_xelor_frame','frame',null,'/frames/v1/frame-main-xelor.svg','event',null,'{"es":"Xelor · Marco divino","en":"Xelor · Divine frame","fr":"Xélor · Cadre divin","pt":"Xelor · Moldura divina"}'::jsonb,10)
on conflict(id)do nothing;

do $seed$
declare v_created boolean;
begin
 insert into public.cosmetic_events(slug,title_key,title_i18n,description_i18n,starts_at,ends_at,hide_after_claim,status,popup_mode,audience,enabled)values
 ('choose_your_main','','{"es":"Escoge tu main","en":"Choose your main","fr":"Choisis ta classe de cœur","pt":"Escolha sua classe principal"}'::jsonb,'{"es":"Una clase, una devoción. Elige una sola vez un conjunto completo de retrato, banner y marco. Revisa tu elección: será definitiva para esta cuenta.","en":"One class, one devotion. Choose one complete portrait, banner and frame set, once. Review your choice: it is final for this account.","fr":"Une classe, une dévotion. Choisis une seule fois un ensemble complet : portrait, bannière et cadre. Vérifie ton choix : il sera définitif pour ce compte.","pt":"Uma classe, uma devoção. Escolha uma única vez um conjunto completo de retrato, banner e moldura. Confira sua escolha: ela será definitiva para esta conta."}'::jsonb,'2026-12-14T00:00:00Z',null,true,'published','none','everyone',true)
 on conflict(slug)do nothing returning true into v_created;
 if v_created then
 insert into public.cosmetic_reward_groups(event_slug,slug,title_i18n,mode,sort_order)values('choose_your_main','main','{"es":"Elige tu clase","en":"Choose your class","fr":"Choisis ta classe","pt":"Escolha sua classe"}'::jsonb,'bundle',0);
 insert into public.cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)values
 ('choose_your_main','main_cra_avatar','main','choice'),
 ('choose_your_main','main_cra_banner','main','choice'),
 ('choose_your_main','main_cra_frame','main','choice'),
 ('choose_your_main','main_ecaflip_avatar','main','choice'),
 ('choose_your_main','main_ecaflip_banner','main','choice'),
 ('choose_your_main','main_ecaflip_frame','main','choice'),
 ('choose_your_main','main_eniripsa_avatar','main','choice'),
 ('choose_your_main','main_eniripsa_banner','main','choice'),
 ('choose_your_main','main_eniripsa_frame','main','choice'),
 ('choose_your_main','main_enutrof_avatar','main','choice'),
 ('choose_your_main','main_enutrof_banner','main','choice'),
 ('choose_your_main','main_enutrof_frame','main','choice'),
 ('choose_your_main','main_eliotrope_avatar','main','choice'),
 ('choose_your_main','main_eliotrope_banner','main','choice'),
 ('choose_your_main','main_eliotrope_frame','main','choice'),
 ('choose_your_main','main_feca_avatar','main','choice'),
 ('choose_your_main','main_feca_banner','main','choice'),
 ('choose_your_main','main_feca_frame','main','choice'),
 ('choose_your_main','main_foggernaut_avatar','main','choice'),
 ('choose_your_main','main_foggernaut_banner','main','choice'),
 ('choose_your_main','main_foggernaut_frame','main','choice'),
 ('choose_your_main','main_iop_avatar','main','choice'),
 ('choose_your_main','main_iop_banner','main','choice'),
 ('choose_your_main','main_iop_frame','main','choice'),
 ('choose_your_main','main_masqueraider_avatar','main','choice'),
 ('choose_your_main','main_masqueraider_banner','main','choice'),
 ('choose_your_main','main_masqueraider_frame','main','choice'),
 ('choose_your_main','main_osamodas_avatar','main','choice'),
 ('choose_your_main','main_osamodas_banner','main','choice'),
 ('choose_your_main','main_osamodas_frame','main','choice'),
 ('choose_your_main','main_ouginak_avatar','main','choice'),
 ('choose_your_main','main_ouginak_banner','main','choice'),
 ('choose_your_main','main_ouginak_frame','main','choice'),
 ('choose_your_main','main_pandawa_avatar','main','choice'),
 ('choose_your_main','main_pandawa_banner','main','choice'),
 ('choose_your_main','main_pandawa_frame','main','choice'),
 ('choose_your_main','main_rogue_avatar','main','choice'),
 ('choose_your_main','main_rogue_banner','main','choice'),
 ('choose_your_main','main_rogue_frame','main','choice'),
 ('choose_your_main','main_sacrier_avatar','main','choice'),
 ('choose_your_main','main_sacrier_banner','main','choice'),
 ('choose_your_main','main_sacrier_frame','main','choice'),
 ('choose_your_main','main_sadida_avatar','main','choice'),
 ('choose_your_main','main_sadida_banner','main','choice'),
 ('choose_your_main','main_sadida_frame','main','choice'),
 ('choose_your_main','main_sram_avatar','main','choice'),
 ('choose_your_main','main_sram_banner','main','choice'),
 ('choose_your_main','main_sram_frame','main','choice'),
 ('choose_your_main','main_xelor_avatar','main','choice'),
 ('choose_your_main','main_xelor_banner','main','choice'),
 ('choose_your_main','main_xelor_frame','main','choice');
 insert into public.cosmetic_reward_bundles(event_slug,group_slug,slug,title_i18n,description_i18n,available,sort_order)values
 ('choose_your_main','main','cra','{"en":"Cra","es":"Ocra","fr":"Crâ","pt":"Cra"}'::jsonb,'{}'::jsonb,true,0),
 ('choose_your_main','main','ecaflip','{"en":"Ecaflip","es":"Zurcarák","fr":"Ecaflip","pt":"Ecaflip"}'::jsonb,'{}'::jsonb,true,1),
 ('choose_your_main','main','eniripsa','{"en":"Eniripsa","es":"Aniripsa","fr":"Eniripsa","pt":"Eniripsa"}'::jsonb,'{}'::jsonb,true,2),
 ('choose_your_main','main','enutrof','{"en":"Enutrof","es":"Anutrof","fr":"Enutrof","pt":"Enutrof"}'::jsonb,'{}'::jsonb,true,3),
 ('choose_your_main','main','eliotrope','{"en":"Eliotrope","es":"Selotrop","fr":"Eliotrope","pt":"Eliotrope"}'::jsonb,'{}'::jsonb,true,4),
 ('choose_your_main','main','feca','{"en":"Feca","es":"Feca","fr":"Féca","pt":"Feca"}'::jsonb,'{}'::jsonb,true,5),
 ('choose_your_main','main','foggernaut','{"en":"Foggernaut","es":"Steamer","fr":"Steamer","pt":"Steamer"}'::jsonb,'{}'::jsonb,true,6),
 ('choose_your_main','main','iop','{"en":"Iop","es":"Yopuka","fr":"Iop","pt":"Iop"}'::jsonb,'{}'::jsonb,true,7),
 ('choose_your_main','main','masqueraider','{"en":"Masqueraider","es":"Zobal","fr":"Zobal","pt":"Zobal"}'::jsonb,'{}'::jsonb,true,8),
 ('choose_your_main','main','osamodas','{"en":"Osamodas","es":"Osamodas","fr":"Osamodas","pt":"Osamodas"}'::jsonb,'{}'::jsonb,true,9),
 ('choose_your_main','main','ouginak','{"en":"Ouginak","es":"Uginak","fr":"Ouginak","pt":"Kilorf"}'::jsonb,'{}'::jsonb,true,10),
 ('choose_your_main','main','pandawa','{"en":"Pandawa","es":"Pandawa","fr":"Pandawa","pt":"Pandawa"}'::jsonb,'{}'::jsonb,true,11),
 ('choose_your_main','main','rogue','{"en":"Rogue","es":"Tymador","fr":"Roublard","pt":"Ladino"}'::jsonb,'{}'::jsonb,true,12),
 ('choose_your_main','main','sacrier','{"en":"Sacrier","es":"Sacrógrito","fr":"Sacrieur","pt":"Sacrier"}'::jsonb,'{}'::jsonb,true,13),
 ('choose_your_main','main','sadida','{"en":"Sadida","es":"Sadida","fr":"Sadida","pt":"Sadida"}'::jsonb,'{}'::jsonb,true,14),
 ('choose_your_main','main','sram','{"en":"Sram","es":"Sram","fr":"Sram","pt":"Sram"}'::jsonb,'{}'::jsonb,true,15),
 ('choose_your_main','main','xelor','{"en":"Xelor","es":"Xelor","fr":"Xélor","pt":"Xelor"}'::jsonb,'{}'::jsonb,true,16),
 ('choose_your_main','main','forgelance','{"en":"Forgelance","es":"Forjalanza","fr":"Forgelance","pt":"Forjalança"}'::jsonb,'{"es":"Sin dios propio. Su tradición sigue la Lanza Original; dejamos su conjunto en espera.","en":"No patron god of its own. Its tradition follows the Original Lance; its set stays on hold.","fr":"Sans dieu propre. Sa tradition suit la Lance Originelle ; son ensemble reste en attente.","pt":"Sem deus próprio. Sua tradição segue a Lança Original; o conjunto fica em espera."}'::jsonb,false,17),
 ('choose_your_main','main','huppermage','{"en":"Huppermage","es":"Hipermago","fr":"Huppermage","pt":"Huppermago"}'::jsonb,'{"es":"Su devoción es la Balanza Krósmica, una fuerza sin forma divina propia. Sin conjunto por ahora.","en":"Its devotion is the Krosmic Balance, a force without its own divine figure. No set for now.","fr":"Sa dévotion va à la Balance Krosmique, une force sans figure divine propre. Aucun ensemble pour le moment.","pt":"Sua devoção é a Balança Krosmica, uma força sem figura divina própria. Sem conjunto por enquanto."}'::jsonb,false,18),
 ('choose_your_main','main','bellaphone','{"en":"Bellaphone","es":"Belíade","fr":"Bellaphone","pt":"Beléfone"}'::jsonb,'{"es":"Su devoción está ligada a los dragones primordiales. Dejamos su conjunto en espera.","en":"Its devotion is tied to the Primordial Dragons. Its set stays on hold.","fr":"Sa dévotion est liée aux dragons primordiaux. Son ensemble reste en attente.","pt":"Sua devoção está ligada aos dragões primordiais. O conjunto fica em espera."}'::jsonb,false,19);
 insert into public.cosmetic_bundle_items(event_slug,group_slug,bundle_slug,cosmetic_id)values
 ('choose_your_main','main','cra','main_cra_avatar'),
 ('choose_your_main','main','cra','main_cra_banner'),
 ('choose_your_main','main','cra','main_cra_frame'),
 ('choose_your_main','main','ecaflip','main_ecaflip_avatar'),
 ('choose_your_main','main','ecaflip','main_ecaflip_banner'),
 ('choose_your_main','main','ecaflip','main_ecaflip_frame'),
 ('choose_your_main','main','eniripsa','main_eniripsa_avatar'),
 ('choose_your_main','main','eniripsa','main_eniripsa_banner'),
 ('choose_your_main','main','eniripsa','main_eniripsa_frame'),
 ('choose_your_main','main','enutrof','main_enutrof_avatar'),
 ('choose_your_main','main','enutrof','main_enutrof_banner'),
 ('choose_your_main','main','enutrof','main_enutrof_frame'),
 ('choose_your_main','main','eliotrope','main_eliotrope_avatar'),
 ('choose_your_main','main','eliotrope','main_eliotrope_banner'),
 ('choose_your_main','main','eliotrope','main_eliotrope_frame'),
 ('choose_your_main','main','feca','main_feca_avatar'),
 ('choose_your_main','main','feca','main_feca_banner'),
 ('choose_your_main','main','feca','main_feca_frame'),
 ('choose_your_main','main','foggernaut','main_foggernaut_avatar'),
 ('choose_your_main','main','foggernaut','main_foggernaut_banner'),
 ('choose_your_main','main','foggernaut','main_foggernaut_frame'),
 ('choose_your_main','main','iop','main_iop_avatar'),
 ('choose_your_main','main','iop','main_iop_banner'),
 ('choose_your_main','main','iop','main_iop_frame'),
 ('choose_your_main','main','masqueraider','main_masqueraider_avatar'),
 ('choose_your_main','main','masqueraider','main_masqueraider_banner'),
 ('choose_your_main','main','masqueraider','main_masqueraider_frame'),
 ('choose_your_main','main','osamodas','main_osamodas_avatar'),
 ('choose_your_main','main','osamodas','main_osamodas_banner'),
 ('choose_your_main','main','osamodas','main_osamodas_frame'),
 ('choose_your_main','main','ouginak','main_ouginak_avatar'),
 ('choose_your_main','main','ouginak','main_ouginak_banner'),
 ('choose_your_main','main','ouginak','main_ouginak_frame'),
 ('choose_your_main','main','pandawa','main_pandawa_avatar'),
 ('choose_your_main','main','pandawa','main_pandawa_banner'),
 ('choose_your_main','main','pandawa','main_pandawa_frame'),
 ('choose_your_main','main','rogue','main_rogue_avatar'),
 ('choose_your_main','main','rogue','main_rogue_banner'),
 ('choose_your_main','main','rogue','main_rogue_frame'),
 ('choose_your_main','main','sacrier','main_sacrier_avatar'),
 ('choose_your_main','main','sacrier','main_sacrier_banner'),
 ('choose_your_main','main','sacrier','main_sacrier_frame'),
 ('choose_your_main','main','sadida','main_sadida_avatar'),
 ('choose_your_main','main','sadida','main_sadida_banner'),
 ('choose_your_main','main','sadida','main_sadida_frame'),
 ('choose_your_main','main','sram','main_sram_avatar'),
 ('choose_your_main','main','sram','main_sram_banner'),
 ('choose_your_main','main','sram','main_sram_frame'),
 ('choose_your_main','main','xelor','main_xelor_avatar'),
 ('choose_your_main','main','xelor','main_xelor_banner'),
 ('choose_your_main','main','xelor','main_xelor_frame');
 end if;
end;
$seed$;
notify pgrst,'reload schema';
commit;

-- Complete the game-reference class sets without replacing any claim receipt.
begin;

insert into public.exclusive_rewards(slug,threshold,sort_order,unlock_source) values
 ('main_forgelance',null,117,'event'),
 ('main_huppermage',null,118,'event'),
 ('main_bellaphone',null,119,'event')
on conflict(slug) do nothing;

insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n,frame_outset) values
 ('main_forgelance_avatar','avatar','main_forgelance','/avatars/exclusive/v1/main-forgelance.webp','event',null,'{"es":"Forjalanza · Manifestación","en":"Forgelance · Manifestation","fr":"Forgelance · Manifestation","pt":"Forjalança · Manifestação"}'::jsonb,10),
 ('main_forgelance_banner','banner','main_forgelance','/banners/exclusive/v1/main-forgelance.webp','event',null,'{"es":"Forjalanza · Escenario","en":"Forgelance · Scenery","fr":"Forgelance · Décor","pt":"Forjalança · Cenário"}'::jsonb,10),
 ('main_forgelance_frame','frame',null,'/frames/v1/frame-main-forgelance.svg','event',null,'{"es":"Forjalanza · Marco de clase","en":"Forgelance · Class frame","fr":"Forgelance · Cadre de classe","pt":"Forjalança · Moldura de classe"}'::jsonb,10),
 ('main_huppermage_avatar','avatar','main_huppermage','/avatars/exclusive/v1/main-huppermage.webp','event',null,'{"es":"Hipermago · Manifestación","en":"Huppermage · Manifestation","fr":"Huppermage · Manifestation","pt":"Huppermago · Manifestação"}'::jsonb,10),
 ('main_huppermage_banner','banner','main_huppermage','/banners/exclusive/v1/main-huppermage.webp','event',null,'{"es":"Hipermago · Escenario","en":"Huppermage · Scenery","fr":"Huppermage · Décor","pt":"Huppermago · Cenário"}'::jsonb,10),
 ('main_huppermage_frame','frame',null,'/frames/v1/frame-main-huppermage.svg','event',null,'{"es":"Hipermago · Marco de clase","en":"Huppermage · Class frame","fr":"Huppermage · Cadre de classe","pt":"Huppermago · Moldura de classe"}'::jsonb,10),
 ('main_bellaphone_avatar','avatar','main_bellaphone','/avatars/exclusive/v1/main-bellaphone.webp','event',null,'{"es":"Belíade · Manifestación","en":"Bellaphone · Manifestation","fr":"Bellaphone · Manifestation","pt":"Beléfone · Manifestação"}'::jsonb,10),
 ('main_bellaphone_banner','banner','main_bellaphone','/banners/exclusive/v1/main-bellaphone.webp','event',null,'{"es":"Belíade · Escenario","en":"Bellaphone · Scenery","fr":"Bellaphone · Décor","pt":"Beléfone · Cenário"}'::jsonb,10),
 ('main_bellaphone_frame','frame',null,'/frames/v1/frame-main-bellaphone.svg','event',null,'{"es":"Belíade · Marco de clase","en":"Bellaphone · Class frame","fr":"Bellaphone · Cadre de classe","pt":"Beléfone · Moldura de classe"}'::jsonb,10)
on conflict(id) do nothing;

do $expand_main$
declare
 v_class text;
 v_before jsonb;
 v_titles jsonb := '{"forgelance":{"en":"Forgelance","es":"Forjalanza","fr":"Forgelance","pt":"Forjalança"},"huppermage":{"en":"Huppermage","es":"Hipermago","fr":"Huppermage","pt":"Huppermago"},"bellaphone":{"en":"Bellaphone","es":"Belíade","fr":"Bellaphone","pt":"Beléfone"}}'::jsonb;
 v_descriptions jsonb := '{"forgelance":{"es":"Inspirado en la lanza de la referencia del juego.","en":"Inspired by the lance in the game reference.","fr":"Inspiré de la lance de la référence du jeu.","pt":"Inspirado na lança da referência do jogo."},"huppermage":{"es":"Inspirado en el núcleo cósmico de la referencia del juego.","en":"Inspired by the cosmic core in the game reference.","fr":"Inspiré du noyau cosmique de la référence du jeu.","pt":"Inspirado no núcleo cósmico da referência do jogo."},"bellaphone":{"es":"Inspirado en el espíritu dracónico de la referencia del juego.","en":"Inspired by the draconic spirit in the game reference.","fr":"Inspiré de l’esprit draconique de la référence du jeu.","pt":"Inspirado no espírito dracônico da referência do jogo."}}'::jsonb;
 v_previous_descriptions jsonb := '{"forgelance":{"es":"Sin dios propio. Su tradición sigue la Lanza Original; dejamos su conjunto en espera.","en":"No patron god of its own. Its tradition follows the Original Lance; its set stays on hold.","fr":"Sans dieu propre. Sa tradition suit la Lance Originelle ; son ensemble reste en attente.","pt":"Sem deus próprio. Sua tradição segue a Lança Original; o conjunto fica em espera."},"huppermage":{"es":"Su devoción es la Balanza Krósmica, una fuerza sin forma divina propia. Sin conjunto por ahora.","en":"Its devotion is the Krosmic Balance, a force without its own divine figure. No set for now.","fr":"Sa dévotion va à la Balance Krosmique, une force sans figure divine propre. Aucun ensemble pour le moment.","pt":"Sua devoção é a Balança Krosmica, uma força sem figura divina própria. Sem conjunto por enquanto."},"bellaphone":{"es":"Su devoción está ligada a los dragones primordiales. Dejamos su conjunto en espera.","en":"Its devotion is tied to the Primordial Dragons. Its set stays on hold.","fr":"Sa dévotion est liée aux dragons primordiaux. Son ensemble reste en attente.","pt":"Sua devoção está ligada aos dragões primordiais. O conjunto fica em espera."}}'::jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_event:choose_your_main',0));
 perform 1 from public.cosmetic_events where slug='choose_your_main' for update;
 if not found then raise exception 'CHOOSE_YOUR_MAIN_REQUIRED';end if;
 v_before:=public.cosmetic_bundles_json('choose_your_main','main');
 foreach v_class in array array['forgelance','huppermage','bellaphone'] loop
  if exists(select 1 from public.cosmetic_bundle_items where event_slug='choose_your_main' and group_slug='main' and bundle_slug=v_class
   and cosmetic_id not in ('main_'||v_class||'_avatar','main_'||v_class||'_banner','main_'||v_class||'_frame')) then
   raise exception 'CHOOSE_YOUR_MAIN_SET_CONFLICT';
  end if;
  insert into public.cosmetic_reward_bundles(event_slug,group_slug,slug,title_i18n,description_i18n,available,sort_order)
  values('choose_your_main','main',v_class,v_titles->v_class,v_descriptions->v_class,true,
   case v_class when 'forgelance' then 17 when 'huppermage' then 18 else 19 end)
  on conflict(event_slug,group_slug,slug) do update set
   available=true,
   description_i18n=case when cosmetic_reward_bundles.description_i18n=v_previous_descriptions->v_class then v_descriptions->v_class else cosmetic_reward_bundles.description_i18n end
  where not cosmetic_reward_bundles.available and not exists(select 1 from public.cosmetic_bundle_items i
   where i.event_slug='choose_your_main' and i.group_slug='main' and i.bundle_slug=v_class);
  insert into public.cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)
  select 'choose_your_main','main_'||v_class||'_'||kind,'main','choice'
  from unnest(array['avatar','banner','frame'])kind on conflict do nothing;
  insert into public.cosmetic_bundle_items(event_slug,group_slug,bundle_slug,cosmetic_id)
  select 'choose_your_main','main',v_class,'main_'||v_class||'_'||kind
  from unnest(array['avatar','banner','frame'])kind on conflict do nothing;
 end loop;
 if v_before is distinct from public.cosmetic_bundles_json('choose_your_main','main') then
  update public.cosmetic_events set revision=revision+1,updated_at=clock_timestamp() where slug='choose_your_main';
 end if;
end;
$expand_main$;

-- Replace only prior shipped labels, preserving administrator-customized names.
update public.cosmetic_items set name_i18n='{"es":"Tymador · Divinidad","en":"Rogue · Divinity","fr":"Roublard · Divinité","pt":"Ladino · Divindade"}'::jsonb where id='main_rogue_avatar' and name_i18n in ('{"es":"Dralbour · Divinidad","en":"Dralbour · Divinity","fr":"Dralbour · Divinité","pt":"Dralbour · Divindade"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Tymador · Santuario","en":"Rogue · Sanctuary","fr":"Roublard · Sanctuaire","pt":"Ladino · Santuário"}'::jsonb where id='main_rogue_banner' and name_i18n in ('{"es":"Dralbour · Santuario","en":"Dralbour · Sanctuary","fr":"Dralbour · Sanctuaire","pt":"Dralbour · Santuário"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Tymador · Marco divino","en":"Rogue · Divine frame","fr":"Roublard · Cadre divin","pt":"Ladino · Moldura divina"}'::jsonb where id='main_rogue_frame' and name_i18n in ('{"es":"Dralbour · Marco divino","en":"Dralbour · Divine frame","fr":"Dralbour · Cadre divin","pt":"Dralbour · Moldura divina"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Zobal · Divinidad","en":"Masqueraider · Divinity","fr":"Zobal · Divinité","pt":"Zobal · Divindade"}'::jsonb where id='main_masqueraider_avatar' and name_i18n in ('{"es":"Sadida · Máscaras · Divinidad","en":"Sadida · Masks · Divinity","fr":"Sadida · Masques · Divinité","pt":"Sadida · Máscaras · Divindade"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Zobal · Santuario","en":"Masqueraider · Sanctuary","fr":"Zobal · Sanctuaire","pt":"Zobal · Santuário"}'::jsonb where id='main_masqueraider_banner' and name_i18n in ('{"es":"Sadida · Máscaras · Santuario","en":"Sadida · Masks · Sanctuary","fr":"Sadida · Masques · Sanctuaire","pt":"Sadida · Máscaras · Santuário"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Zobal · Marco divino","en":"Masqueraider · Divine frame","fr":"Zobal · Cadre divin","pt":"Zobal · Moldura divina"}'::jsonb where id='main_masqueraider_frame' and name_i18n in ('{"es":"Sadida · Máscaras · Marco divino","en":"Sadida · Masks · Divine frame","fr":"Sadida · Masques · Cadre divin","pt":"Sadida · Máscaras · Moldura divina"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Selotrop · Divinidad","en":"Eliotrope · Divinity","fr":"Eliotrope · Divinité","pt":"Eliotrope · Divindade"}'::jsonb where id='main_eliotrope_avatar' and name_i18n in ('{"es":"Rey Dios · Divinidad","en":"God-King · Divinity","fr":"Roi-Dieu · Divinité","pt":"Rei-Deus · Divindade"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Selotrop · Santuario","en":"Eliotrope · Sanctuary","fr":"Eliotrope · Sanctuaire","pt":"Eliotrope · Santuário"}'::jsonb where id='main_eliotrope_banner' and name_i18n in ('{"es":"Rey Dios · Santuario","en":"God-King · Sanctuary","fr":"Roi-Dieu · Sanctuaire","pt":"Rei-Deus · Santuário"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Selotrop · Marco divino","en":"Eliotrope · Divine frame","fr":"Eliotrope · Cadre divin","pt":"Eliotrope · Moldura divina"}'::jsonb where id='main_eliotrope_frame' and name_i18n in ('{"es":"Rey Dios · Marco divino","en":"God-King · Divine frame","fr":"Roi-Dieu · Cadre divin","pt":"Rei-Deus · Moldura divina"}'::jsonb,'{}'::jsonb);

notify pgrst,'reload schema';
commit;

-- Add eleventh heads with usual outfits and twenty client-based landscapes.
-- Insert exact bundled paths only; preserve existing profiles and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-11-m.webp'),
  ('/avatars/classes/v1/cra-look-11-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-11-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-11-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-11-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-11-f.webp'),
  ('/avatars/classes/v1/enutrof-look-11-m.webp'),
  ('/avatars/classes/v1/enutrof-look-11-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-11-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-11-f.webp'),
  ('/avatars/classes/v1/feca-look-11-m.webp'),
  ('/avatars/classes/v1/feca-look-11-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-11-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-11-f.webp'),
  ('/avatars/classes/v1/forgelance-look-11-m.webp'),
  ('/avatars/classes/v1/forgelance-look-11-f.webp'),
  ('/avatars/classes/v1/huppermage-look-11-m.webp'),
  ('/avatars/classes/v1/huppermage-look-11-f.webp'),
  ('/avatars/classes/v1/iop-look-11-m.webp'),
  ('/avatars/classes/v1/iop-look-11-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-11-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-11-f.webp'),
  ('/avatars/classes/v1/osamodas-look-11-m.webp'),
  ('/avatars/classes/v1/osamodas-look-11-f.webp'),
  ('/avatars/classes/v1/ouginak-look-11-m.webp'),
  ('/avatars/classes/v1/ouginak-look-11-f.webp'),
  ('/avatars/classes/v1/pandawa-look-11-m.webp'),
  ('/avatars/classes/v1/pandawa-look-11-f.webp'),
  ('/avatars/classes/v1/rogue-look-11-m.webp'),
  ('/avatars/classes/v1/rogue-look-11-f.webp'),
  ('/avatars/classes/v1/sacrier-look-11-m.webp'),
  ('/avatars/classes/v1/sacrier-look-11-f.webp'),
  ('/avatars/classes/v1/sadida-look-11-m.webp'),
  ('/avatars/classes/v1/sadida-look-11-f.webp'),
  ('/avatars/classes/v1/sram-look-11-m.webp'),
  ('/avatars/classes/v1/sram-look-11-f.webp'),
  ('/avatars/classes/v1/xelor-look-11-m.webp'),
  ('/avatars/classes/v1/xelor-look-11-f.webp')
on conflict (path) do nothing;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/royal-gobball-court.webp'),
  ('/banners/locations/v1/royal-tofu-house.webp'),
  ('/banners/locations/v1/sandcastle.webp'),
  ('/banners/locations/v1/soft-oak-clearing.webp'),
  ('/banners/locations/v1/silf-rasboul-gully.webp'),
  ('/banners/locations/v1/otomai-ark.webp'),
  ('/banners/locations/v1/skeunk-hideout.webp'),
  ('/banners/locations/v1/wreck-of-the-hesperus.webp'),
  ('/banners/locations/v1/royal-pingwin-excavation.webp'),
  ('/banners/locations/v1/snowfoux-den.webp'),
  ('/banners/locations/v1/korriander-lair.webp'),
  ('/banners/locations/v1/celestial-bearbarian-anteroom.webp'),
  ('/banners/locations/v1/count-harebourg-dungeon.webp'),
  ('/banners/locations/v1/missiz-freezz-forgefrost.webp'),
  ('/banners/locations/v1/nileza-laboratory.webp'),
  ('/banners/locations/v1/klime-private-suites.webp'),
  ('/banners/locations/v1/sylargh-carrier.webp'),
  ('/banners/locations/v1/king-nidas-palace.webp'),
  ('/banners/locations/v1/vortex-eye.webp'),
  ('/banners/locations/v1/shogun-tofugawa-tomb.webp')
on conflict (path) do nothing;

commit;

-- Twelfth heads with usual outfits; exact bundled paths only.
insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-12-m.webp'),
  ('/avatars/classes/v1/cra-look-12-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-12-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-12-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-12-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-12-f.webp'),
  ('/avatars/classes/v1/enutrof-look-12-m.webp'),
  ('/avatars/classes/v1/enutrof-look-12-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-12-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-12-f.webp'),
  ('/avatars/classes/v1/feca-look-12-m.webp'),
  ('/avatars/classes/v1/feca-look-12-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-12-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-12-f.webp'),
  ('/avatars/classes/v1/forgelance-look-12-m.webp'),
  ('/avatars/classes/v1/forgelance-look-12-f.webp'),
  ('/avatars/classes/v1/huppermage-look-12-m.webp'),
  ('/avatars/classes/v1/huppermage-look-12-f.webp'),
  ('/avatars/classes/v1/iop-look-12-m.webp'),
  ('/avatars/classes/v1/iop-look-12-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-12-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-12-f.webp'),
  ('/avatars/classes/v1/osamodas-look-12-m.webp'),
  ('/avatars/classes/v1/osamodas-look-12-f.webp'),
  ('/avatars/classes/v1/ouginak-look-12-m.webp'),
  ('/avatars/classes/v1/ouginak-look-12-f.webp'),
  ('/avatars/classes/v1/pandawa-look-12-m.webp'),
  ('/avatars/classes/v1/pandawa-look-12-f.webp'),
  ('/avatars/classes/v1/rogue-look-12-m.webp'),
  ('/avatars/classes/v1/rogue-look-12-f.webp'),
  ('/avatars/classes/v1/sacrier-look-12-m.webp'),
  ('/avatars/classes/v1/sacrier-look-12-f.webp'),
  ('/avatars/classes/v1/sadida-look-12-m.webp'),
  ('/avatars/classes/v1/sadida-look-12-f.webp'),
  ('/avatars/classes/v1/sram-look-12-m.webp'),
  ('/avatars/classes/v1/sram-look-12-f.webp'),
  ('/avatars/classes/v1/xelor-look-12-m.webp'),
  ('/avatars/classes/v1/xelor-look-12-f.webp')
on conflict (path) do nothing;

-- Thirteenth heads with usual outfits; exact bundled paths only.
insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-13-m.webp'),
  ('/avatars/classes/v1/cra-look-13-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-13-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-13-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-13-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-13-f.webp'),
  ('/avatars/classes/v1/enutrof-look-13-m.webp'),
  ('/avatars/classes/v1/enutrof-look-13-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-13-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-13-f.webp'),
  ('/avatars/classes/v1/feca-look-13-m.webp'),
  ('/avatars/classes/v1/feca-look-13-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-13-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-13-f.webp'),
  ('/avatars/classes/v1/forgelance-look-13-m.webp'),
  ('/avatars/classes/v1/forgelance-look-13-f.webp'),
  ('/avatars/classes/v1/huppermage-look-13-m.webp'),
  ('/avatars/classes/v1/huppermage-look-13-f.webp'),
  ('/avatars/classes/v1/iop-look-13-m.webp'),
  ('/avatars/classes/v1/iop-look-13-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-13-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-13-f.webp'),
  ('/avatars/classes/v1/osamodas-look-13-m.webp'),
  ('/avatars/classes/v1/osamodas-look-13-f.webp'),
  ('/avatars/classes/v1/ouginak-look-13-m.webp'),
  ('/avatars/classes/v1/ouginak-look-13-f.webp'),
  ('/avatars/classes/v1/pandawa-look-13-m.webp'),
  ('/avatars/classes/v1/pandawa-look-13-f.webp'),
  ('/avatars/classes/v1/rogue-look-13-m.webp'),
  ('/avatars/classes/v1/rogue-look-13-f.webp'),
  ('/avatars/classes/v1/sacrier-look-13-m.webp'),
  ('/avatars/classes/v1/sacrier-look-13-f.webp'),
  ('/avatars/classes/v1/sadida-look-13-m.webp'),
  ('/avatars/classes/v1/sadida-look-13-f.webp'),
  ('/avatars/classes/v1/sram-look-13-m.webp'),
  ('/avatars/classes/v1/sram-look-13-f.webp'),
  ('/avatars/classes/v1/xelor-look-13-m.webp'),
  ('/avatars/classes/v1/xelor-look-13-f.webp')
on conflict (path) do nothing;

-- Fourteenth heads with usual outfits; exact bundled paths only.
insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-14-m.webp'),
  ('/avatars/classes/v1/cra-look-14-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-14-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-14-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-14-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-14-f.webp'),
  ('/avatars/classes/v1/enutrof-look-14-m.webp'),
  ('/avatars/classes/v1/enutrof-look-14-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-14-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-14-f.webp'),
  ('/avatars/classes/v1/feca-look-14-m.webp'),
  ('/avatars/classes/v1/feca-look-14-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-14-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-14-f.webp'),
  ('/avatars/classes/v1/forgelance-look-14-m.webp'),
  ('/avatars/classes/v1/forgelance-look-14-f.webp'),
  ('/avatars/classes/v1/huppermage-look-14-m.webp'),
  ('/avatars/classes/v1/huppermage-look-14-f.webp'),
  ('/avatars/classes/v1/iop-look-14-m.webp'),
  ('/avatars/classes/v1/iop-look-14-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-14-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-14-f.webp'),
  ('/avatars/classes/v1/osamodas-look-14-m.webp'),
  ('/avatars/classes/v1/osamodas-look-14-f.webp'),
  ('/avatars/classes/v1/ouginak-look-14-m.webp'),
  ('/avatars/classes/v1/ouginak-look-14-f.webp'),
  ('/avatars/classes/v1/pandawa-look-14-m.webp'),
  ('/avatars/classes/v1/pandawa-look-14-f.webp'),
  ('/avatars/classes/v1/rogue-look-14-m.webp'),
  ('/avatars/classes/v1/rogue-look-14-f.webp'),
  ('/avatars/classes/v1/sacrier-look-14-m.webp'),
  ('/avatars/classes/v1/sacrier-look-14-f.webp'),
  ('/avatars/classes/v1/sadida-look-14-m.webp'),
  ('/avatars/classes/v1/sadida-look-14-f.webp'),
  ('/avatars/classes/v1/sram-look-14-m.webp'),
  ('/avatars/classes/v1/sram-look-14-f.webp'),
  ('/avatars/classes/v1/xelor-look-14-m.webp'),
  ('/avatars/classes/v1/xelor-look-14-f.webp')
on conflict (path) do nothing;

-- M196 — Community page: weekly creator and streak boards, player search.
--
-- Built to cost nothing as the site grows:
--   * Weekly views add 1 to ONE row per build and week (build_view_weeks),
--     never a row per view; weeks older than 8 are pruned.
--   * pg_cron precomputes both boards every 10 minutes into one cached row,
--     so a visit reads a single jsonb value (get_community_week). The Worker
--     then serves that answer from Cloudflare's edge cache for 5 minutes.
--   * The weekly scans only read this week's rows, through created_at indexes.
--   * Search walks the username index by prefix, 10 rows at most.
--
-- Points (also in src/features/community/rules.ts, shown on the page): a view
-- by someone else 1, a comment 2 (once per player and build), a like 3, a
-- remix 5, a rating 1 (whatever its stars, since 20261225020000), plus 1
-- per day active this week (at most 7) for players
-- who earned points. Only what OTHER players do counts, on public builds not
-- hidden by moderation. Admins are left out of both boards.

create table if not exists public.build_view_weeks (
  week_start date not null,
  build_id   uuid not null references public.builds(id) on delete cascade,
  views      int  not null default 0 check (views >= 0),
  primary key (week_start, build_id)
);
grant all on public.build_view_weeks to service_role;
alter table public.build_view_weeks enable row level security;
revoke all on public.build_view_weeks from anon, authenticated;

create table if not exists public.community_week_cache (
  id           boolean primary key default true check (id),
  payload      jsonb not null,
  refreshed_at timestamptz not null default now()
);
grant all on public.community_week_cache to service_role;
alter table public.community_week_cache enable row level security;
revoke all on public.community_week_cache from anon, authenticated;

create index if not exists idx_build_likes_created    on public.build_likes(created_at);
create index if not exists idx_build_ratings_created  on public.build_ratings(created_at);
create index if not exists idx_build_comments_created on public.build_comments(created_at) where deleted_at is null;
create index if not exists idx_builds_forks_created   on public.builds(created_at) where fork_of is not null;
create index if not exists idx_profiles_username_prefix on public.profiles(username text_pattern_ops);
create index if not exists idx_profiles_active_streak on public.profiles(login_streak_current desc) where login_streak_current > 0;

-- Same as the last version, plus the weekly counter for views by someone
-- other than the author.
create or replace function public.record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user    uuid := auth.uid();
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip      text;
  v_visitor text;
  v_owner   uuid;
begin
  select user_id into v_owner from builds
   where id = p_build_id and (visibility in ('public', 'unlisted') or user_id = v_user);
  if not found then
    return;
  end if;
  if v_user is null then
    v_ip := nullif(trim(coalesce(v_headers->>'cf-connecting-ip', v_headers->>'x-real-ip',
                                 split_part(v_headers->>'x-forwarded-for', ',', 1))), '');
    if v_ip is null then
      return;
    end if;
    v_visitor := md5(p_build_id::text || current_date::text || v_ip);
  end if;
  if not exists (
    select 1 from build_view_events
    where build_id = p_build_id
      and (user_id = v_user or ip_hash = v_visitor)
      and viewed_at > now() - interval '1 hour'
  ) then
    insert into build_view_events(build_id, user_id, ip_hash)
    values (p_build_id, v_user, v_visitor);
    update builds set view_count = view_count + 1 where id = p_build_id;
    delete from build_view_events where build_id = p_build_id and viewed_at <= now() - interval '1 hour';
    if v_user is distinct from v_owner then
      insert into build_view_weeks (week_start, build_id, views)
      values ((date_trunc('week', now() at time zone 'utc'))::date, p_build_id, 1)
      on conflict (week_start, build_id) do update set views = build_view_weeks.views + 1;
    end if;
  end if;
end; $$;
revoke all on function public.record_view(uuid, uuid, text) from public;
grant execute on function public.record_view(uuid, uuid, text) to anon, authenticated;

-- What the page shows of a player: never role, settings or last_active_date.
create or replace function public.community_member_json(p public.profiles)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'username', p.username,
    'avatar_url', p.avatar_url,
    'exclusive_avatar_slug', p.exclusive_avatar_slug,
    'frame_mode', p.frame_mode,
    'cosmetic_frame_id', p.cosmetic_frame_id,
    'best_streak', p.login_streak_best,
    'streak', case when p.last_active_date >= (now() at time zone 'utc')::date - 1 then p.login_streak_current else 0 end,
    'public_builds', (select count(*) from builds b where b.user_id = p.id and b.visibility = 'public' and not b.moderation_hidden)
  )
$$;
revoke all on function public.community_member_json(public.profiles) from public, anon, authenticated;

create or replace function public.community_week_payload()
returns jsonb language sql stable security definer set search_path = public as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'utc'))::date as week_start,
           date_trunc('week', now() at time zone 'utc') at time zone 'utc' as since,
           (now() at time zone 'utc')::date as today
  ),
  pub as (
    select b.id, b.user_id from builds b where b.visibility = 'public' and not b.moderation_hidden
  ),
  acts as (
    select p.user_id, 'view' as kind, w.views::numeric as pts
      from build_view_weeks w join pub p on p.id = w.build_id cross join bounds
     where w.week_start = bounds.week_start
    union all
    select p.user_id, 'like', 3
      from build_likes l join pub p on p.id = l.build_id cross join bounds
     where l.created_at >= bounds.since and l.user_id <> p.user_id
    union all
    select p.user_id, 'rating', greatest(r.rating * 2 - 5, 0)
      from build_ratings r join pub p on p.id = r.build_id cross join bounds
     where r.created_at >= bounds.since and r.user_id <> p.user_id
    union all
    select p.user_id, 'comment', 2
      from (select distinct c.build_id, c.user_id from build_comments c cross join bounds
             where c.created_at >= bounds.since and c.deleted_at is null) c
      join pub p on p.id = c.build_id
     where c.user_id <> p.user_id
    union all
    select p.user_id, 'remix', 5
      from (select distinct f.fork_of, f.user_id from builds f cross join bounds
             where f.fork_of is not null and f.created_at >= bounds.since) f
      join pub p on p.id = f.fork_of
     where f.user_id <> p.user_id
  ),
  sums as (
    select user_id,
           coalesce(sum(pts) filter (where kind = 'view'), 0)::int  as views,
           count(*) filter (where kind = 'like')                    as likes,
           count(*) filter (where kind = 'rating')                  as ratings,
           coalesce(sum(pts) filter (where kind = 'rating'), 0)::int as rating_points,
           count(*) filter (where kind = 'comment')                 as comments,
           count(*) filter (where kind = 'remix')                   as remixes,
           sum(pts)::int                                            as earned
      from acts group by user_id
  ),
  creators as (
    select pr, s.*,
           case when pr.last_active_date >= bounds.week_start
                then least(pr.login_streak_current, pr.last_active_date - bounds.week_start + 1, 7) else 0 end as active_days
      from sums s join profiles pr on pr.id = s.user_id cross join bounds
     where s.earned > 0 and pr.role <> 'admin'
  ),
  top_creators as (
    select c.*, c.earned + c.active_days as score from creators c
     order by c.earned + c.active_days desc, (c.pr).username limit 25
  ),
  top_streaks as (
    select pr from profiles pr cross join bounds
     where pr.login_streak_current > 0 and pr.last_active_date >= bounds.today - 1 and pr.role <> 'admin'
     order by pr.login_streak_current desc, pr.login_streak_best desc, pr.username limit 25
  )
  select jsonb_build_object(
    'week_start', (select week_start from bounds),
    'generated_at', now(),
    'creators', coalesce((select jsonb_agg(community_member_json(t.pr) || jsonb_build_object(
        'score', t.score, 'views', t.views, 'likes', t.likes, 'ratings', t.ratings,
        'rating_points', t.rating_points, 'comments', t.comments, 'remixes', t.remixes,
        'active_days', t.active_days) order by t.score desc, (t.pr).username) from top_creators t), '[]'::jsonb),
    'streaks', coalesce((select jsonb_agg(community_member_json(t.pr)
        order by (t.pr).login_streak_current desc, (t.pr).login_streak_best desc, (t.pr).username) from top_streaks t), '[]'::jsonb)
  )
$$;
revoke all on function public.community_week_payload() from public, anon, authenticated;

create or replace function public.refresh_community_week()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into community_week_cache (id, payload, refreshed_at) values (true, community_week_payload(), now())
    on conflict (id) do update set payload = excluded.payload, refreshed_at = excluded.refreshed_at;
  delete from build_view_weeks where week_start < (date_trunc('week', now() at time zone 'utc'))::date - 56;
end; $$;
revoke all on function public.refresh_community_week() from public, anon, authenticated;

-- Reads the cached row. If pg_cron stalled or the week just rolled over, it
-- computes the answer instead (still read-only, so PostgREST serves it on GET).
create or replace function public.get_community_week()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(
    (select c.payload from community_week_cache c
      where c.refreshed_at > now() - interval '30 minutes'
        and (c.payload->>'week_start')::date = (date_trunc('week', now() at time zone 'utc'))::date),
    community_week_payload())
$$;
revoke all on function public.get_community_week() from public;
grant execute on function public.get_community_week() to anon, authenticated;

-- Prefix search over the username index: usernames are [a-z0-9_-], so the
-- range [q, q || '~') is exactly "starts with q" with no LIKE escaping.
create or replace function public.search_community_profiles(p_query text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := left(regexp_replace(lower(coalesce(p_query, '')), '[^a-z0-9_-]', '', 'g'), 30);
begin
  if length(v_q) < 2 then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(community_member_json(m.pr) order by m.exact desc, (m.pr).username)
      from (select pr, pr.username = v_q as exact from profiles pr
             where pr.username ~>=~ v_q and pr.username ~<~ (v_q || '~')
             order by pr.username = v_q desc, pr.username limit 10) m
  ), '[]'::jsonb);
end; $$;
revoke all on function public.search_community_profiles(text) from public;
grant execute on function public.search_community_profiles(text) to anon, authenticated;

select public.refresh_community_week();

-- Same name replaces the existing job, so re-running this file is safe.
select cron.schedule('refresh-community-week', '*/10 * * * *', 'select public.refresh_community_week()');

notify pgrst, 'reload schema';

-- M196 follow-up (user decisions, 2026-12-25):
--   * A rating is worth 1 point, whatever its stars.
--     20261225010000_community_week.sql weighted it by the stars (5 stars = 5);
--     everything else in the board stays the same.
--   * Admins take part in both boards like everyone else: their streaks and
--     the interactions on their builds are just as real.
--   * Players directory: every player, 24 per page, sorted by public builds,
--     current streak, newest or name. One aggregate over public builds and
--     one page of profiles per call; no stored state.

create or replace function public.community_week_payload()
returns jsonb language sql stable security definer set search_path = public as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'utc'))::date as week_start,
           date_trunc('week', now() at time zone 'utc') at time zone 'utc' as since,
           (now() at time zone 'utc')::date as today
  ),
  pub as (
    select b.id, b.user_id from builds b where b.visibility = 'public' and not b.moderation_hidden
  ),
  acts as (
    select p.user_id, 'view' as kind, w.views::numeric as pts
      from build_view_weeks w join pub p on p.id = w.build_id cross join bounds
     where w.week_start = bounds.week_start
    union all
    select p.user_id, 'like', 3
      from build_likes l join pub p on p.id = l.build_id cross join bounds
     where l.created_at >= bounds.since and l.user_id <> p.user_id
    union all
    select p.user_id, 'rating', 1
      from build_ratings r join pub p on p.id = r.build_id cross join bounds
     where r.created_at >= bounds.since and r.user_id <> p.user_id
    union all
    select p.user_id, 'comment', 2
      from (select distinct c.build_id, c.user_id from build_comments c cross join bounds
             where c.created_at >= bounds.since and c.deleted_at is null) c
      join pub p on p.id = c.build_id
     where c.user_id <> p.user_id
    union all
    select p.user_id, 'remix', 5
      from (select distinct f.fork_of, f.user_id from builds f cross join bounds
             where f.fork_of is not null and f.created_at >= bounds.since) f
      join pub p on p.id = f.fork_of
     where f.user_id <> p.user_id
  ),
  sums as (
    select user_id,
           coalesce(sum(pts) filter (where kind = 'view'), 0)::int  as views,
           count(*) filter (where kind = 'like')                    as likes,
           count(*) filter (where kind = 'rating')                  as ratings,
           coalesce(sum(pts) filter (where kind = 'rating'), 0)::int as rating_points,
           count(*) filter (where kind = 'comment')                 as comments,
           count(*) filter (where kind = 'remix')                   as remixes,
           sum(pts)::int                                            as earned
      from acts group by user_id
  ),
  creators as (
    select pr, s.*,
           case when pr.last_active_date >= bounds.week_start
                then least(pr.login_streak_current, pr.last_active_date - bounds.week_start + 1, 7) else 0 end as active_days
      from sums s join profiles pr on pr.id = s.user_id cross join bounds
     where s.earned > 0
  ),
  top_creators as (
    select c.*, c.earned + c.active_days as score from creators c
     order by c.earned + c.active_days desc, (c.pr).username limit 25
  ),
  top_streaks as (
    select pr from profiles pr cross join bounds
     where pr.login_streak_current > 0 and pr.last_active_date >= bounds.today - 1
     order by pr.login_streak_current desc, pr.login_streak_best desc, pr.username limit 25
  )
  select jsonb_build_object(
    'week_start', (select week_start from bounds),
    'generated_at', now(),
    'creators', coalesce((select jsonb_agg(community_member_json(t.pr) || jsonb_build_object(
        'score', t.score, 'views', t.views, 'likes', t.likes, 'ratings', t.ratings,
        'rating_points', t.rating_points, 'comments', t.comments, 'remixes', t.remixes,
        'active_days', t.active_days) order by t.score desc, (t.pr).username) from top_creators t), '[]'::jsonb),
    'streaks', coalesce((select jsonb_agg(community_member_json(t.pr)
        order by (t.pr).login_streak_current desc, (t.pr).login_streak_best desc, (t.pr).username) from top_streaks t), '[]'::jsonb)
  )
$$;
revoke all on function public.community_week_payload() from public, anon, authenticated;

create index if not exists idx_profiles_created on public.profiles(created_at desc);

create or replace function public.list_community_profiles(p_sort text default 'builds', p_page int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  with stats as (
    select b.user_id, count(*) as builds, coalesce(sum(b.like_count), 0) as likes
      from builds b where b.visibility = 'public' and not b.moderation_hidden
     group by b.user_id
  ),
  rows as (
    select p, coalesce(s.builds, 0) as builds, coalesce(s.likes, 0) as likes,
           case when p.last_active_date >= (now() at time zone 'utc')::date - 1 then p.login_streak_current else 0 end as streak
      from profiles p left join stats s on s.user_id = p.id
  ),
  ranked as (
    select r.*, row_number() over (order by
       case when p_sort = 'streak' then r.streak end desc nulls last,
       case when p_sort = 'newest' then (r.p).created_at end desc nulls last,
       case when p_sort = 'name' then (r.p).username end asc,
       case when p_sort not in ('streak', 'newest', 'name') then r.builds end desc nulls last,
       r.likes desc, (r.p).username) as n
      from rows r
  ),
  page as (
    select * from ranked
     where n > greatest(least(coalesce(p_page, 0), 1000), 0) * 24
     order by n limit 24
  )
  select jsonb_build_object(
    'total', (select count(*) from profiles),
    'players', coalesce((select jsonb_agg(community_member_json(pg.p) || jsonb_build_object(
        'likes', pg.likes, 'joined', (pg.p).created_at) order by pg.n) from page pg), '[]'::jsonb)
  )
$$;
revoke all on function public.list_community_profiles(text, int) from public;
grant execute on function public.list_community_profiles(text, int) to anon, authenticated;

select public.refresh_community_week();

notify pgrst, 'reload schema';

-- Profile stats (0.4.66).
--
-- 1. get_public_profile_summary also returns view_count (views of the
--    account's public builds) and remix_count (distinct people who remixed one
--    of its public builds; one remix per person and build, own remixes do not
--    count, the same rule as the community week).
-- 2. get_my_build_breakdown(): the signed-in account's own builds by
--    visibility plus its build quota. Only the owner sees these counts: a
--    public profile never reveals how many private or unlisted builds exist.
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
    'view_count',    (select coalesce(sum(view_count), 0) from builds where user_id = p_user_id and visibility = 'public'),
    'remix_count',   (select count(*) from (
                        select distinct f.fork_of, f.user_id
                          from builds o join builds f on f.fork_of = o.id
                         where o.user_id = p_user_id and o.visibility = 'public'
                           and f.user_id <> p_user_id) r),
    'comment_count', (select count(*) from build_comments c join builds b on b.id = c.build_id
                      where c.user_id = p_user_id and c.deleted_at is null and b.visibility = 'public')
  )
$$;

create or replace function public.get_my_build_breakdown() returns jsonb
language sql volatile security definer set search_path = public as $$
  select case when auth.uid() is null then null else
    jsonb_build_object(
      'public',   count(*) filter (where b.visibility = 'public'),
      'unlisted', count(*) filter (where b.visibility = 'unlisted'),
      'private',  count(*) filter (where b.visibility = 'private'),
      'quota',    public.build_quota_for(auth.uid())
    ) end
    from public.builds b where b.user_id = auth.uid()
$$;
revoke all on function public.get_my_build_breakdown() from public, anon;
grant execute on function public.get_my_build_breakdown() to authenticated;

notify pgrst, 'reload schema';

-- Players directory: public custom ranks on each card (0.4.66).
--
-- list_community_profiles adds 'ranks' to each of the (at most 24) players
-- of a page: the same public, active, unexpired ranks a profile shows
-- (get_public_custom_ranks, indexed by user_id), in their display order.
-- Internal notes, assignment dates and hidden ranks are never included.
create or replace function public.list_community_profiles(p_sort text default 'builds', p_page int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  with stats as (
    select b.user_id, count(*) as builds, coalesce(sum(b.like_count), 0) as likes
      from builds b where b.visibility = 'public' and not b.moderation_hidden
     group by b.user_id
  ),
  rows as (
    select p, coalesce(s.builds, 0) as builds, coalesce(s.likes, 0) as likes,
           case when p.last_active_date >= (now() at time zone 'utc')::date - 1 then p.login_streak_current else 0 end as streak
      from profiles p left join stats s on s.user_id = p.id
  ),
  ranked as (
    select r.*, row_number() over (order by
       case when p_sort = 'streak' then r.streak end desc nulls last,
       case when p_sort = 'newest' then (r.p).created_at end desc nulls last,
       case when p_sort = 'name' then (r.p).username end asc,
       case when p_sort not in ('streak', 'newest', 'name') then r.builds end desc nulls last,
       r.likes desc, (r.p).username) as n
      from rows r
  ),
  page as (
    select * from ranked
     where n > greatest(least(coalesce(p_page, 0), 1000), 0) * 24
     order by n limit 24
  )
  select jsonb_build_object(
    'total', (select count(*) from profiles),
    'players', coalesce((select jsonb_agg(community_member_json(pg.p) || jsonb_build_object(
        'likes', pg.likes, 'joined', (pg.p).created_at,
        'ranks', coalesce((select jsonb_agg(to_jsonb(r)) from get_public_custom_ranks((pg.p).id) r), '[]'::jsonb))
        order by pg.n) from page pg), '[]'::jsonb)
  )
$$;
revoke all on function public.list_community_profiles(text, int) from public;
grant execute on function public.list_community_profiles(text, int) to anon, authenticated;

notify pgrst, 'reload schema';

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

-- Top rated: a build with one 5-star rating tied every other 5.0 build and
-- outranked builds rated 4.9 by dozens of players, with ties broken by id
-- (effectively random). rating_score is a Bayesian average: every rated build
-- starts as if it had 5 ratings of 3 stars, so the score only climbs towards
-- its own average as ratings come in. Unrated builds score 0 and sort last.
alter table public.builds
  add column if not exists rating_score numeric(5,4) generated always as (
    case when rating_count > 0
      then round((avg_rating * rating_count + 15) / (rating_count + 5), 4)
      else 0
    end
  ) stored;

drop index if exists public.idx_builds_explore_rating;
drop index if exists public.idx_builds_public_rating;
drop index if exists public.idx_builds_class_rating;

create index if not exists idx_builds_public_rating_score
  on public.builds(rating_score desc, rating_count desc, id) where visibility = 'public';
create index if not exists idx_builds_class_rating_score
  on public.builds(class_slug, rating_score desc, rating_count desc, id) where visibility = 'public';

notify pgrst, 'reload schema';

-- Builds analytics for admins.
--
-- admin_build_stats(page, query, sort) answers, as counts only:
--   totals:   every build and each visibility, accounts with at least one
--             build, builds created in the last 7 / 30 days (per visibility)
--             and the average per creator.
--   by_class: builds per class, split by visibility.
--   per_day:  builds created per UTC day over the last 30 days (gaps are 0).
--   creators: one page (50) of the accounts that have builds, with their
--             counts per visibility, latest build date and build quota;
--             sorted by total, private or recent, optionally filtered by a
--             username prefix; row_total counts that filtered list.
-- Privacy: the payload carries no build id, name, slug, description or
-- snapshot of any build, so an admin never sees what a private or unlisted
-- build is, only that it exists. Admins only (require_cosmetic_admin).

create or replace function public.admin_build_stats(
  p_page int default 0, p_query text default null, p_sort text default 'total')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_page int := greatest(least(coalesce(p_page, 0), 1000), 0);
  -- Usernames are [a-z0-9_-]: stripping the rest leaves no LIKE wildcard to
  -- escape, and the prefix match below is a range over the username index.
  v_query text := left(regexp_replace(lower(coalesce(p_query, '')), '[^a-z0-9_-]', '', 'g'), 30);
  v_sort text := case when p_sort in ('private', 'recent') then p_sort else 'total' end;
  v_today date := (now() at time zone 'utc')::date;
  v_result jsonb;
begin
  perform require_cosmetic_admin();

  with per_user as (
    select b.user_id,
      count(*) as n_total,
      count(*) filter (where b.visibility = 'public') as n_public,
      count(*) filter (where b.visibility = 'unlisted') as n_unlisted,
      count(*) filter (where b.visibility = 'private') as n_private,
      max(b.created_at) as last_created
    from builds b group by b.user_id
  ),
  matching as (
    select pu.*, p.username, p.display_name
      from per_user pu join profiles p on p.id = pu.user_id
     where v_query = '' or (p.username ~>=~ v_query and p.username ~<~ (v_query || '~'))
  ),
  page as (
    select m.* from matching m
     order by case v_sort when 'private' then m.n_private when 'total' then m.n_total end desc nulls last,
              case when v_sort = 'recent' then m.last_created end desc nulls last,
              m.n_total desc, m.username
     limit 50 offset v_page * 50
  ),
  totals as (
    select count(*) as n_total,
      count(*) filter (where visibility = 'public') as n_public,
      count(*) filter (where visibility = 'unlisted') as n_unlisted,
      count(*) filter (where visibility = 'private') as n_private,
      count(distinct user_id) as creators,
      count(*) filter (where created_at >= now() - interval '7 days') as d7_total,
      count(*) filter (where created_at >= now() - interval '7 days' and visibility = 'public') as d7_public,
      count(*) filter (where created_at >= now() - interval '7 days' and visibility = 'unlisted') as d7_unlisted,
      count(*) filter (where created_at >= now() - interval '7 days' and visibility = 'private') as d7_private,
      count(*) filter (where created_at >= now() - interval '30 days') as d30_total,
      count(*) filter (where created_at >= now() - interval '30 days' and visibility = 'public') as d30_public,
      count(*) filter (where created_at >= now() - interval '30 days' and visibility = 'unlisted') as d30_unlisted,
      count(*) filter (where created_at >= now() - interval '30 days' and visibility = 'private') as d30_private
    from builds
  )
  select jsonb_build_object(
    'generated_at', now(),
    'totals', (select jsonb_build_object(
        'builds', t.n_total, 'public', t.n_public, 'unlisted', t.n_unlisted, 'private', t.n_private,
        'creators', t.creators, 'accounts', (select count(*) from profiles),
        'avg_per_creator', case when t.creators > 0 then round(t.n_total::numeric / t.creators, 2) else 0 end,
        'last_7',  jsonb_build_object('total', t.d7_total, 'public', t.d7_public, 'unlisted', t.d7_unlisted, 'private', t.d7_private),
        'last_30', jsonb_build_object('total', t.d30_total, 'public', t.d30_public, 'unlisted', t.d30_unlisted, 'private', t.d30_private))
      from totals t),
    'by_class', (select coalesce(jsonb_agg(jsonb_build_object(
          'class_slug', x.class_slug, 'total', x.n_total, 'public', x.n_public, 'unlisted', x.n_unlisted, 'private', x.n_private)
          order by x.n_total desc, x.class_slug), '[]'::jsonb)
        from (select class_slug, count(*) as n_total,
                count(*) filter (where visibility = 'public') as n_public,
                count(*) filter (where visibility = 'unlisted') as n_unlisted,
                count(*) filter (where visibility = 'private') as n_private
                from builds group by class_slug) x),
    'per_day', (select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(c.n, 0)) order by d.day)
        from (select generate_series(v_today - 29, v_today, interval '1 day')::date as day) d
        left join (select (created_at at time zone 'utc')::date as day, count(*) as n from builds
                    where created_at >= (v_today - 29)::timestamp at time zone 'utc' group by 1) c on c.day = d.day),
    'sort', v_sort,
    'row_total', (select count(*) from matching),
    'creators', (select coalesce(jsonb_agg(jsonb_build_object(
          'username', pg.username, 'display_name', pg.display_name,
          'total', pg.n_total, 'public', pg.n_public, 'unlisted', pg.n_unlisted, 'private', pg.n_private,
          'last_created_at', pg.last_created,
          'quota_limit', q.quota -> 'limit',
          'quota_unlimited', q.quota is not null and jsonb_typeof(q.quota -> 'limit') = 'null')
          order by case v_sort when 'private' then pg.n_private when 'total' then pg.n_total end desc nulls last,
                   case when v_sort = 'recent' then pg.last_created end desc nulls last,
                   pg.n_total desc, pg.username), '[]'::jsonb)
        from page pg cross join lateral (select build_quota_for(pg.user_id) as quota) q)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_build_stats(int, text, text) from public, anon;
grant execute on function public.admin_build_stats(int, text, text) to authenticated;

notify pgrst, 'reload schema';

-- Site insights for admins.
--
-- admin_site_insights(days) answers, over the last 7, 30 or 90 UTC days
-- (anything else means 30) and the same span just before it:
--   totals:      sign-ups, builds (and public ones), forks, likes, ratings
--                (and their average), comments, follows, bookmarks, Forge
--                runs, reports and acting players, now and before.
--   per_day:     the same counts for each day of the range (gaps are 0).
--   seen:        accounts whose last signed-in visit was today, in the last
--                7 or 30 days (profiles.last_active_date, kept by the daily
--                streak), plus the active streaks and their lengths.
--   funnel:      accounts, with a build, with a public build, with a public
--                build that got feedback from someone else, for every
--                account and for those who signed up in the range.
--   cohorts:     the last 8 weekly sign-up cohorts (Monday, UTC), how many
--                acted again after their first day and in each later week.
--   top_*:       the 10 public builds with the most likes or views from
--                other players in the range, the 10 creators whose public
--                builds got the most feedback.
--   composition: builds per class, level band, game version and gender
--                (all time and created in the range), accounts per sign-in
--                provider.
--   forge:       Forge runs by outcome, intensity and duration.
--   moderation:  open and new reports, reasons, review time, hidden builds.
-- "Acting" means creating or editing a build, liking, rating, commenting,
-- bookmarking, following, running the Forge or claiming an event reward;
-- plain visits are only known through last_active_date. Views come from
-- build_view_weeks, kept for 8 weeks and without the owner's own views.
-- Privacy: counts only, except public builds (name, slug, id) and public
-- usernames; nothing of a private or unlisted build and no email.
-- Admins only (require_cosmetic_admin).

create index if not exists idx_builds_created           on public.builds(created_at);
create index if not exists idx_build_snapshots_created  on public.build_snapshots(created_at);
create index if not exists idx_build_bookmarks_created  on public.build_bookmarks(created_at);
create index if not exists idx_follows_created          on public.follows(created_at);
create index if not exists idx_build_reports_created    on public.build_reports(created_at);
create index if not exists idx_comment_reports_created  on public.comment_reports(created_at);
create index if not exists idx_profiles_last_active     on public.profiles(last_active_date) where last_active_date is not null;

-- jit = off: the row estimates of this one-shot report cross the JIT threshold,
-- and compiling it costs more than it saves.
create or replace function public.admin_site_insights(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public set jit = off as $$
declare
  v_days     int  := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_today    date := (now() at time zone 'utc')::date;
  v_start    date := v_today - (v_days - 1);
  v_prev     date := v_start - v_days;
  v_week     date := date_trunc('week', v_today::timestamp)::date;
  v_cohort   date := v_week - 49;
  v_lo       date := least(v_prev, v_cohort);
  v_start_ts timestamptz := v_start::timestamp at time zone 'utc';
  v_prev_ts  timestamptz := v_prev::timestamp at time zone 'utc';
  v_lo_ts    timestamptz := v_lo::timestamp at time zone 'utc';
  v_view_wk  date := date_trunc('week', v_start::timestamp)::date;
  v_result   jsonb;
begin
  perform require_cosmetic_admin();

  with
  ev as (
    select 'signups'::text as k, (created_at at time zone 'utc')::date as d from profiles where created_at >= v_prev_ts
    union all select 'builds', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts
    union all select 'public_builds', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts and visibility = 'public'
    union all select 'forks', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts and fork_of is not null
    union all select 'likes', (created_at at time zone 'utc')::date from build_likes where created_at >= v_prev_ts
    union all select 'ratings', (created_at at time zone 'utc')::date from build_ratings where created_at >= v_prev_ts
    union all select 'comments', (created_at at time zone 'utc')::date from build_comments where created_at >= v_prev_ts and deleted_at is null
    union all select 'follows', (created_at at time zone 'utc')::date from follows where created_at >= v_prev_ts
    union all select 'bookmarks', (created_at at time zone 'utc')::date from build_bookmarks where created_at >= v_prev_ts
    union all select 'forge_runs', (created_at at time zone 'utc')::date from forge_runs where created_at >= v_prev_ts
    union all select 'reports', (created_at at time zone 'utc')::date from build_reports where created_at >= v_prev_ts
    union all select 'reports', (created_at at time zone 'utc')::date from comment_reports where created_at >= v_prev_ts
  ),
  ev_day as (select k, d, count(*) as n from ev group by k, d),
  act as (
    select user_id, (created_at at time zone 'utc')::date as d from builds where created_at >= v_lo_ts
    union select b.user_id, (s.created_at at time zone 'utc')::date from build_snapshots s join builds b on b.id = s.build_id where s.created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_likes where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_ratings where created_at >= v_lo_ts
    union select user_id, (updated_at at time zone 'utc')::date from build_ratings where updated_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_comments where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_bookmarks where created_at >= v_lo_ts
    union select follower_id, (created_at at time zone 'utc')::date from follows where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from forge_runs where created_at >= v_lo_ts and user_id is not null
    union select user_id, (claimed_at at time zone 'utc')::date from cosmetic_claims where claimed_at >= v_lo_ts
  ),
  act_day as materialized (select d, count(distinct user_id) as n from act where d >= v_start group by d),
  feedback as (
    select b.id as build_id, b.user_id as owner_id, b.visibility, b.moderation_hidden, x.k, x.at
      from (
        select build_id, user_id, 'likes'::text as k, created_at as at from build_likes where created_at >= v_start_ts
        union all select build_id, user_id, 'ratings', created_at from build_ratings where created_at >= v_start_ts
        union all select build_id, user_id, 'comments', created_at from build_comments where created_at >= v_start_ts and deleted_at is null
      ) x join builds b on b.id = x.build_id
     where x.user_id <> b.user_id
  ),
  -- The stored counters only narrow the search; the exists checks leave out
  -- an owner's feedback on their own builds.
  fb_owner as (
    select distinct b.user_id as owner_id from builds b
     where b.visibility = 'public' and not b.moderation_hidden
       and ((b.like_count > 0 and exists (select 1 from build_likes l where l.build_id = b.id and l.user_id <> b.user_id))
        or (b.rating_count > 0 and exists (select 1 from build_ratings r where r.build_id = b.id and r.user_id <> b.user_id))
        or (b.comment_count > 0 and exists (select 1 from build_comments c where c.build_id = b.id and c.user_id <> b.user_id and c.deleted_at is null)))
  ),
  pub_owner as (select distinct user_id from builds where visibility = 'public' and not moderation_hidden),
  build_owner as (select distinct user_id from builds),
  cohort as (
    select p.id, date_trunc('week', p.created_at at time zone 'utc')::date as wk, (p.created_at at time zone 'utc')::date as joined,
           p.last_active_date
      from profiles p where p.created_at >= v_cohort::timestamp at time zone 'utc'
  ),
  cohort_act as (
    select c.id, c.wk, ((a.d - c.wk) / 7) as off, a.d > c.joined as later
      from cohort c join act a on a.user_id = c.id and a.d >= c.joined
  ),
  cohort_cell as (select wk, off, count(distinct id) as n from cohort_act group by wk, off),
  cohort_sum as (
    select c.wk, count(*) as size, count(*) filter (where c.last_active_date >= v_today - 6) as seen_7,
           (select count(distinct ca.id) from cohort_act ca where ca.wk = c.wk and ca.later) as returned
      from cohort c group by c.wk
  ),
  range_builds as (select * from builds where created_at >= v_start_ts),
  comp as materialized (
    select case when grouping(b.class_slug) = 0 then 'classes' when grouping(l.band) = 0 then 'levels'
                when grouping(b.game_version) = 0 then 'game_versions' else 'genders' end as dim,
           coalesce(b.class_slug, l.band, b.game_version, b.gender) as key,
           count(*) as n_all, count(*) filter (where b.created_at >= v_start_ts) as n_range
      from builds b
      cross join lateral (select case when b.level < 50 then '001_049' when b.level < 100 then '050_099'
                                      when b.level < 150 then '100_149' when b.level < 200 then '150_199' else '200' end as band) l
     group by grouping sets ((b.class_slug), (l.band), (b.game_version), (b.gender))
  ),
  runs as (select * from forge_runs where created_at >= v_start_ts),
  reports as (
    select 'build'::text as kind, reason, status, created_at, reviewed_at from build_reports
    union all select 'comment', reason, status, created_at, reviewed_at from comment_reports
  )
  select jsonb_build_object(
    'generated_at', now(),
    'days', v_days,
    'range', jsonb_build_object('start', v_start, 'end', v_today, 'previous_start', v_prev),
    'totals', (
      select jsonb_object_agg(k.k, jsonb_build_object(
               'current', coalesce((select sum(n) from ev_day e where e.k = k.k and e.d >= v_start), 0),
               'previous', coalesce((select sum(n) from ev_day e where e.k = k.k and e.d < v_start), 0)))
        from unnest(array['signups','builds','public_builds','forks','likes','ratings','comments','follows','bookmarks','forge_runs','reports']) k(k)
    ) || jsonb_build_object(
      'active', jsonb_build_object(
        'current', (select count(distinct user_id) from act where d >= v_start),
        'previous', (select count(distinct user_id) from act where d >= v_prev and d < v_start)),
      'avg_rating', jsonb_build_object(
        'current', (select round(avg(rating), 2) from build_ratings where created_at >= v_start_ts),
        'previous', (select round(avg(rating), 2) from build_ratings where created_at >= v_prev_ts and created_at < v_start_ts)),
      'views', jsonb_build_object(
        'current', (select coalesce(sum(views), 0) from build_view_weeks where week_start >= v_view_wk),
        'since', (select min(week_start) from build_view_weeks where week_start >= v_view_wk))
    ),
    'per_day', (
      select jsonb_agg(row_json order by day)
        from (select dd.d as day, jsonb_build_object(
                'day', dd.d,
                'signups', coalesce(sum(e.n) filter (where e.k = 'signups'), 0),
                'builds', coalesce(sum(e.n) filter (where e.k = 'builds'), 0),
                'public_builds', coalesce(sum(e.n) filter (where e.k = 'public_builds'), 0),
                'likes', coalesce(sum(e.n) filter (where e.k = 'likes'), 0),
                'ratings', coalesce(sum(e.n) filter (where e.k = 'ratings'), 0),
                'comments', coalesce(sum(e.n) filter (where e.k = 'comments'), 0),
                'forge_runs', coalesce(sum(e.n) filter (where e.k = 'forge_runs'), 0),
                'reports', coalesce(sum(e.n) filter (where e.k = 'reports'), 0),
                'active', coalesce((select n from act_day a where a.d = dd.d), 0)) as row_json
                from (select generate_series(v_start, v_today, interval '1 day')::date as d) dd
                left join ev_day e on e.d = dd.d
               group by dd.d) r
    ),
    'seen', (
      select jsonb_build_object(
        'accounts', count(*),
        'today', count(*) filter (where last_active_date >= v_today),
        'last_7', count(*) filter (where last_active_date >= v_today - 6),
        'last_30', count(*) filter (where last_active_date >= v_today - 29),
        'streaks_active', count(*) filter (where login_streak_current > 0 and last_active_date >= v_today - 1),
        'streak_avg', coalesce(round(avg(login_streak_current) filter (where login_streak_current > 0 and last_active_date >= v_today - 1), 1), 0),
        'streak_best', coalesce(max(login_streak_best), 0),
        'streak_bands', jsonb_build_object(
          '1_6', count(*) filter (where login_streak_current between 1 and 6 and last_active_date >= v_today - 1),
          '7_29', count(*) filter (where login_streak_current between 7 and 29 and last_active_date >= v_today - 1),
          '30_99', count(*) filter (where login_streak_current between 30 and 99 and last_active_date >= v_today - 1),
          '100', count(*) filter (where login_streak_current >= 100 and last_active_date >= v_today - 1)))
        from profiles
    ),
    'funnel', (
      select jsonb_build_object(
        'all', jsonb_build_object(
          'accounts', count(*),
          'with_build', count(bo.user_id),
          'with_public', count(po.user_id),
          'with_feedback', count(fo.owner_id)),
        'range', jsonb_build_object(
          'accounts', count(*) filter (where p.created_at >= v_start_ts),
          'with_build', count(bo.user_id) filter (where p.created_at >= v_start_ts),
          'with_public', count(po.user_id) filter (where p.created_at >= v_start_ts),
          'with_feedback', count(fo.owner_id) filter (where p.created_at >= v_start_ts)))
        from profiles p
        left join build_owner bo on bo.user_id = p.id
        left join pub_owner po on po.user_id = p.id
        left join fb_owner fo on fo.owner_id = p.id
    ),
    'cohorts', (
      select jsonb_agg(jsonb_build_object(
               'week', w.wk,
               'size', coalesce(cs.size, 0),
               'returned', coalesce(cs.returned, 0),
               'seen_7', coalesce(cs.seen_7, 0),
               'weeks', (select coalesce(jsonb_agg(coalesce(cc.n, 0) order by o), '[]'::jsonb)
                           from generate_series(1, (v_week - w.wk) / 7) o
                           left join cohort_cell cc on cc.wk = w.wk and cc.off = o)) order by w.wk)
        from (select generate_series(v_cohort, v_week, interval '7 days')::date as wk) w
        left join cohort_sum cs on cs.wk = w.wk
    ),
    'top_liked', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'slug', t.slug, 'class_slug', t.class_slug, 'username', t.username,
               'count', t.n, 'like_count', t.like_count, 'view_count', t.view_count,
               'avg_rating', t.avg_rating, 'rating_count', t.rating_count) order by t.n desc, t.like_count desc, t.id), '[]'::jsonb)
        from (select b.id, b.name, b.slug, b.class_slug, p.username, b.like_count, b.view_count, b.avg_rating, b.rating_count, count(*) as n
                from feedback f join builds b on b.id = f.build_id join profiles p on p.id = b.user_id
               where f.k = 'likes' and f.at >= v_start_ts and f.visibility = 'public' and not f.moderation_hidden
               group by b.id, p.username order by n desc, b.like_count desc, b.id limit 10) t
    ),
    'top_viewed', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'slug', t.slug, 'class_slug', t.class_slug, 'username', t.username,
               'count', t.n, 'like_count', t.like_count, 'view_count', t.view_count,
               'avg_rating', t.avg_rating, 'rating_count', t.rating_count) order by t.n desc, t.view_count desc, t.id), '[]'::jsonb)
        from (select b.id, b.name, b.slug, b.class_slug, p.username, b.like_count, b.view_count, b.avg_rating, b.rating_count, sum(w.views) as n
                from build_view_weeks w join builds b on b.id = w.build_id join profiles p on p.id = b.user_id
               where w.week_start >= v_view_wk and b.visibility = 'public' and not b.moderation_hidden
               group by b.id, p.username order by n desc, b.view_count desc, b.id limit 10) t
    ),
    'top_creators', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'username', t.username, 'display_name', t.display_name,
               'likes', t.likes, 'ratings', t.ratings, 'comments', t.comments,
               'builds', (select count(*) from range_builds rb where rb.user_id = t.owner_id))
               order by t.likes + t.ratings + t.comments desc, t.likes desc, t.username), '[]'::jsonb)
        from (select f.owner_id, p.username, p.display_name,
                     count(*) filter (where f.k = 'likes') as likes,
                     count(*) filter (where f.k = 'ratings') as ratings,
                     count(*) filter (where f.k = 'comments') as comments
                from feedback f join profiles p on p.id = f.owner_id
               where f.at >= v_start_ts and f.visibility = 'public' and not f.moderation_hidden
               group by f.owner_id, p.username, p.display_name
               order by count(*) desc, p.username limit 10) t
    ),
    'composition', jsonb_build_object(
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by n_all desc, key), '[]'::jsonb)
                     from comp where dim = 'classes'),
      'levels', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by key), '[]'::jsonb)
                    from comp where dim = 'levels'),
      'game_versions', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by n_all desc, key desc), '[]'::jsonb)
                           from (select * from comp where dim = 'game_versions' order by n_all desc, key desc limit 10) v),
      'genders', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by key), '[]'::jsonb)
                     from comp where dim = 'genders'),
      'providers', (
        select coalesce(jsonb_agg(jsonb_build_object('key', x.provider, 'all', x.n_all, 'range', x.n_range)
                 order by x.n_all desc, x.provider), '[]'::jsonb)
          from (select i.provider, count(distinct i.user_id) as n_all,
                       count(distinct i.user_id) filter (where p.created_at >= v_start_ts) as n_range
                  from auth.identities i join profiles p on p.id = i.user_id group by i.provider) x)
    ),
    'forge', (
      select jsonb_build_object(
        'runs', count(*),
        'signed_in', count(*) filter (where user_id is not null),
        'players', count(distinct user_id),
        'finished', count(*) filter (where finished),
        'all_met', count(*) filter (where finished and all_met),
        'transcendence', count(*) filter (where transcendence),
        'median_seconds', (select percentile_cont(0.5) within group (order by seconds) from runs where finished and seconds is not null),
        'intensities', (select coalesce(jsonb_object_agg(intensity, n), '{}'::jsonb)
                          from (select intensity, count(*) as n from runs group by intensity) i))
        from runs
    ),
    'moderation', (
      select jsonb_build_object(
        'open_builds', count(*) filter (where kind = 'build' and status = 'pending'),
        'open_comments', count(*) filter (where kind = 'comment' and status = 'pending'),
        'new', count(*) filter (where created_at >= v_start_ts),
        'reviewed', count(*) filter (where reviewed_at >= v_start_ts),
        'median_review_hours', (select round((percentile_cont(0.5) within group (
                                   order by extract(epoch from reviewed_at - created_at) / 3600))::numeric, 1)
                                  from reports where reviewed_at >= v_start_ts),
        'reasons', (select coalesce(jsonb_object_agg(reason, n), '{}'::jsonb)
                      from (select reason::text as reason, count(*) as n from reports where created_at >= v_start_ts group by 1) r),
        'hidden_builds', (select count(*) from builds where moderation_hidden))
        from reports
    )
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_site_insights(int) from public, anon;
grant execute on function public.admin_site_insights(int) to authenticated;

notify pgrst, 'reload schema';

-- Only public builds earn points (owner decision, 2026-12-27).
--
-- A public build is visibility = 'public' and not moderation_hidden. Private
-- and unlisted builds still take a build slot (build_quota_for and
-- check_build_limit are unchanged) but must never add to a score, a board or
-- a profile's public numbers.
--
-- Gaps closed here:
--   * The weekly creators board filtered on the build's CURRENT visibility,
--     so likes, ratings, comments, remixes and views a build collected while
--     it was unlisted (shared by link) or private started to count the moment
--     it was published, if that happened in the same week. builds.public_since
--     records when the build last became public; the board only counts
--     activity from then on. Views get their own counter (public_views) that
--     record_view only feeds while the build is public; build_view_weeks.views
--     keeps counting every view for the admin analytics.
--   * Visibility can change in any direction, any number of times. The board
--     follows the current state: a build that stops being public (private,
--     unlisted or hidden by moderation) stops counting at once, including
--     what it collected while public; when it becomes public again only what
--     happens from that new moment counts, so nothing is counted twice.
--   * get_public_profile_summary counted builds hidden by moderation if their
--     visibility still read 'public'.
--
-- Nothing already granted is taken back: streak frames and exclusive rewards
-- depend only on login_streak_best, and past weekly boards were never stored.
-- Existing public builds get public_since = created_at (the real publication
-- time was never recorded), and this week's views on builds that are public
-- now are carried into public_views once.

do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'builds' and column_name = 'public_since') then
    alter table public.builds add column public_since timestamptz;
    update public.builds set public_since = created_at
     where visibility = 'public' and not moderation_hidden;
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'build_view_weeks' and column_name = 'public_views') then
    alter table public.build_view_weeks add column public_views int not null default 0 check (public_views >= 0);
    update public.build_view_weeks w set public_views = w.views
      from public.builds b
     where b.id = w.build_id and b.visibility = 'public' and not b.moderation_hidden;
  end if;
end;
$$;

-- Entering the public state resets the build's public_views; the table's key
-- is (week_start, build_id), so without this the reset scans every row.
create index if not exists idx_build_view_weeks_build on public.build_view_weeks(build_id);

-- Clients never choose public_since: an insert takes it from the visibility
-- it is created with, an update only moves it when the build enters or leaves
-- the public state (visibility or moderation_hidden); edits that keep the
-- state keep the stamp. Every new public period starts from zero: entering
-- the public state stamps clock_timestamp() (so activity recorded earlier in
-- the same transaction stays before it) and clears the public views counted
-- during an earlier public period, the same way likes, ratings, comments and
-- remixes from before the new stamp stop counting. Security definer because
-- owners cannot write build_view_weeks themselves.
create or replace function public.track_build_public_since()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_public boolean := NEW.visibility = 'public' and not coalesce(NEW.moderation_hidden, false);
begin
  if TG_OP = 'INSERT' then
    NEW.public_since := case when v_public then now() end;
  elsif not v_public then
    NEW.public_since := null;
  elsif OLD.visibility = 'public' and not OLD.moderation_hidden then
    NEW.public_since := coalesce(OLD.public_since, OLD.created_at);
  else
    NEW.public_since := clock_timestamp();
    update build_view_weeks set public_views = 0 where build_id = NEW.id and public_views > 0;
  end if;
  return NEW;
end; $$;
revoke all on function public.track_build_public_since() from public, anon, authenticated;
drop trigger if exists track_build_public_since on public.builds;
create trigger track_build_public_since before insert or update on public.builds
  for each row execute procedure public.track_build_public_since();

-- Same as 20261225010000_community_week.sql, plus public_views: only views
-- by someone else while the build is public feed the creators board.
create or replace function public.record_view(p_build_id uuid, p_user_id uuid, p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user    uuid := auth.uid();
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip      text;
  v_visitor text;
  v_owner   uuid;
  v_public  boolean;
begin
  select user_id, visibility = 'public' and not moderation_hidden into v_owner, v_public from builds
   where id = p_build_id and (visibility in ('public', 'unlisted') or user_id = v_user);
  if not found then
    return;
  end if;
  if v_user is null then
    v_ip := nullif(trim(coalesce(v_headers->>'cf-connecting-ip', v_headers->>'x-real-ip',
                                 split_part(v_headers->>'x-forwarded-for', ',', 1))), '');
    if v_ip is null then
      return;
    end if;
    v_visitor := md5(p_build_id::text || current_date::text || v_ip);
  end if;
  if not exists (
    select 1 from build_view_events
    where build_id = p_build_id
      and (user_id = v_user or ip_hash = v_visitor)
      and viewed_at > now() - interval '1 hour'
  ) then
    insert into build_view_events(build_id, user_id, ip_hash)
    values (p_build_id, v_user, v_visitor);
    update builds set view_count = view_count + 1 where id = p_build_id;
    delete from build_view_events where build_id = p_build_id and viewed_at <= now() - interval '1 hour';
    if v_user is distinct from v_owner then
      insert into build_view_weeks (week_start, build_id, views, public_views)
      values ((date_trunc('week', now() at time zone 'utc'))::date, p_build_id, 1, case when v_public then 1 else 0 end)
      on conflict (week_start, build_id) do update
        set views = build_view_weeks.views + 1,
            public_views = build_view_weeks.public_views + excluded.public_views;
    end if;
  end if;
end; $$;
revoke all on function public.record_view(uuid, uuid, text) from public;
grant execute on function public.record_view(uuid, uuid, text) to anon, authenticated;

-- Same as 20261225020000_community_players.sql, except that each activity
-- only counts from the moment its build became public (public_since) and
-- views come from public_views.
create or replace function public.community_week_payload()
returns jsonb language sql stable security definer set search_path = public as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'utc'))::date as week_start,
           date_trunc('week', now() at time zone 'utc') at time zone 'utc' as since,
           (now() at time zone 'utc')::date as today
  ),
  pub as (
    select b.id, b.user_id, coalesce(b.public_since, b.created_at) as public_since
      from builds b where b.visibility = 'public' and not b.moderation_hidden
  ),
  acts as (
    select p.user_id, 'view' as kind, w.public_views::numeric as pts
      from build_view_weeks w join pub p on p.id = w.build_id cross join bounds
     where w.week_start = bounds.week_start and w.public_views > 0
    union all
    select p.user_id, 'like', 3
      from build_likes l join pub p on p.id = l.build_id cross join bounds
     where l.created_at >= bounds.since and l.created_at >= p.public_since and l.user_id <> p.user_id
    union all
    select p.user_id, 'rating', 1
      from build_ratings r join pub p on p.id = r.build_id cross join bounds
     where r.created_at >= bounds.since and r.created_at >= p.public_since and r.user_id <> p.user_id
    union all
    select c.owner_id, 'comment', 2
      from (select distinct p.user_id as owner_id, c.build_id, c.user_id
              from build_comments c join pub p on p.id = c.build_id cross join bounds
             where c.created_at >= bounds.since and c.created_at >= p.public_since
               and c.deleted_at is null and c.user_id <> p.user_id) c
    union all
    select f.owner_id, 'remix', 5
      from (select distinct p.user_id as owner_id, f.fork_of, f.user_id
              from builds f join pub p on p.id = f.fork_of cross join bounds
             where f.visibility = 'public' and not f.moderation_hidden
               and f.public_since >= bounds.since and f.public_since >= p.public_since
               and f.user_id <> p.user_id) f
  ),
  sums as (
    select user_id,
           coalesce(sum(pts) filter (where kind = 'view'), 0)::int  as views,
           count(*) filter (where kind = 'like')                    as likes,
           count(*) filter (where kind = 'rating')                  as ratings,
           coalesce(sum(pts) filter (where kind = 'rating'), 0)::int as rating_points,
           count(*) filter (where kind = 'comment')                 as comments,
           count(*) filter (where kind = 'remix')                   as remixes,
           sum(pts)::int                                            as earned
      from acts group by user_id
  ),
  creators as (
    select pr, s.*,
           case when pr.last_active_date >= bounds.week_start
                then least(pr.login_streak_current, pr.last_active_date - bounds.week_start + 1, 7) else 0 end as active_days
      from sums s join profiles pr on pr.id = s.user_id cross join bounds
     where s.earned > 0
  ),
  top_creators as (
    select c.*, c.earned + c.active_days as score from creators c
     order by c.earned + c.active_days desc, (c.pr).username limit 25
  ),
  top_streaks as (
    select pr from profiles pr cross join bounds
     where pr.login_streak_current > 0 and pr.last_active_date >= bounds.today - 1
     order by pr.login_streak_current desc, pr.login_streak_best desc, pr.username limit 25
  )
  select jsonb_build_object(
    'week_start', (select week_start from bounds),
    'generated_at', now(),
    'creators', coalesce((select jsonb_agg(community_member_json(t.pr) || jsonb_build_object(
        'score', t.score, 'views', t.views, 'likes', t.likes, 'ratings', t.ratings,
        'rating_points', t.rating_points, 'comments', t.comments, 'remixes', t.remixes,
        'active_days', t.active_days) order by t.score desc, (t.pr).username) from top_creators t), '[]'::jsonb),
    'streaks', coalesce((select jsonb_agg(community_member_json(t.pr)
        order by (t.pr).login_streak_current desc, (t.pr).login_streak_best desc, (t.pr).username) from top_streaks t), '[]'::jsonb)
  )
$$;
revoke all on function public.community_week_payload() from public, anon, authenticated;

-- Same as 20261225030000_profile_stats.sql, with builds hidden by moderation
-- left out of every count, like the community boards.
create or replace function public.get_public_profile_summary(p_user_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ranks',                coalesce((select jsonb_agg(to_jsonb(r)) from get_public_custom_ranks(p_user_id) r), '[]'::jsonb),
    'login_streak_best',     (select login_streak_best from profiles where id = p_user_id),
    'exclusive_avatar_slug', (select exclusive_avatar_slug from profiles where id = p_user_id),
    'exclusive_banner_slug', (select exclusive_banner_slug from profiles where id = p_user_id),
    'frame_mode', (select frame_mode from profiles where id = p_user_id),
    'cosmetic_frame_id', (select cosmetic_frame_id from profiles where id = p_user_id),
    'build_count',   (select count(*) from builds where user_id = p_user_id and visibility = 'public' and not moderation_hidden),
    'like_count',    (select coalesce(sum(like_count), 0) from builds where user_id = p_user_id and visibility = 'public' and not moderation_hidden),
    'view_count',    (select coalesce(sum(view_count), 0) from builds where user_id = p_user_id and visibility = 'public' and not moderation_hidden),
    'remix_count',   (select count(*) from (
                        select distinct f.fork_of, f.user_id
                          from builds o join builds f on f.fork_of = o.id
                         where o.user_id = p_user_id and o.visibility = 'public' and not o.moderation_hidden
                           and f.visibility = 'public' and not f.moderation_hidden
                           and f.user_id <> p_user_id) r),
    'comment_count', (select count(*) from build_comments c join builds b on b.id = c.build_id
                      where c.user_id = p_user_id and c.deleted_at is null
                        and b.visibility = 'public' and not b.moderation_hidden)
  )
$$;
revoke all on function public.get_public_profile_summary(uuid) from public;
grant execute on function public.get_public_profile_summary(uuid) to anon, authenticated;

select public.refresh_community_week();

notify pgrst, 'reload schema';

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
-- "People I follow" in Explore: the public builds of the creators the
-- signed-in player follows.
--
-- following_builds() returns setof builds, so PostgREST treats it like the
-- builds table: Explore keeps its column list (profile and tag embeds,
-- snapshot paths), filters, order, range and exact count on top of it, in one
-- request. Doing it client side would need the followed ids in the URL
-- (.in('user_id', ...)), which outgrows URL limits for players who follow
-- hundreds of creators.
--
-- Security invoker: the builds RLS still applies, and the function itself
-- keeps only public, not moderation-hidden builds (unlisted builds are
-- readable by link but never listed). auth.uid() is null for anonymous
-- callers, who are not granted execute anyway.

create or replace function public.following_builds()
returns setof public.builds
language sql
stable
security invoker
set search_path = public
as $$
  select b.*
    from public.builds b
   where b.visibility = 'public'
     and not b.moderation_hidden
     and b.user_id in (select f.following_id from public.follows f
                        where f.follower_id = (select auth.uid()));
$$;

revoke all on function public.following_builds() from public, anon;
grant execute on function public.following_builds() to authenticated;

-- The feed reads a handful of creators' public builds newest first:
-- (user_id, created_at) over public rows only, instead of every build each
-- followed creator owns.
create index if not exists idx_builds_public_user_created
  on public.builds(user_id, created_at desc, id) where visibility = 'public';



-- Short build links (dofusforge.com/b/<code>): every build gets an 8-character
-- base62 code, so a guide or a forum post can cite it the way French guides
-- cite DofusBook's d-bk.net links.
--
-- The existing slug does not fit: it is derived from the name (up to 50
-- characters), it changes when the build is renamed and it is not set on
-- every build. The code is generated by the server on insert and never
-- changes: clients cannot choose it (the insert trigger overwrites it) or
-- update it (it is outside the column-level UPDATE grant).
--
-- Eight characters (about 47.6 bits) because an unlisted build is meant to be
-- readable only by whoever has its link: the code must stay unguessable even
-- though the resolver below is reachable through the anon API.
--
-- resolve_build_short_code() is the only way from a code to a build: it
-- answers the id of a public or unlisted build and nothing for a private,
-- moderation-hidden or missing one. Reading the column itself keeps the
-- builds RLS (an unlisted build's code is visible only to its link holders).

alter table public.builds add column if not exists short_code text;

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.builds'::regclass and conname = 'builds_short_code_format') then
    alter table public.builds add constraint builds_short_code_format
      check (short_code ~ '^[0-9A-Za-z]{8}$');
  end if;
end;
$$;

create unique index if not exists idx_builds_short_code on public.builds(short_code);

-- gen_random_uuid() draws from the server's strong random source; the bytes
-- holding the uuid version and variant bits are skipped, and each kept byte
-- gives 6 bits, rejected above 61 so every character is equally likely.
create or replace function public.new_build_short_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  pool bytea;
  code text;
  b int;
begin
  loop
    pool := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
    code := '';
    for i in 0..31 loop
      continue when i in (6, 8, 22, 24);
      b := get_byte(pool, i) & 63;
      continue when b >= 62;
      code := code || substr(alphabet, b + 1, 1);
      exit when length(code) = 8;
    end loop;
    exit when length(code) = 8
      and not exists (select 1 from public.builds where short_code = code);
  end loop;
  return code;
end;
$$;
revoke all on function public.new_build_short_code() from public, anon, authenticated;

-- Security definer: the uniqueness check must see every build, private ones
-- included, and API roles cannot call the generator themselves.
create or replace function public.set_build_short_code()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    NEW.short_code := public.new_build_short_code();
  else
    NEW.short_code := coalesce(OLD.short_code, NEW.short_code);
  end if;
  return NEW;
end;
$$;
revoke all on function public.set_build_short_code() from public, anon, authenticated;

drop trigger if exists set_build_short_code on public.builds;
create trigger set_build_short_code before insert or update on public.builds
  for each row execute procedure public.set_build_short_code();

-- Backfill one row per statement, so each new code sees the ones before it.
-- track_build_public_since would stamp public_since on legacy public builds
-- that never had one; nothing else that fires on an update reads short_code
-- (updated_at only moves for content columns).
alter table public.builds disable trigger track_build_public_since;
do $$
declare r record;
begin
  for r in select id from public.builds where short_code is null loop
    update public.builds set short_code = public.new_build_short_code() where id = r.id;
  end loop;
end;
$$;
alter table public.builds enable trigger track_build_public_since;

alter table public.builds alter column short_code set not null;

create or replace function public.resolve_build_short_code(p_code text)
returns uuid language sql stable security definer set search_path = '' as $$
  select b.id from public.builds b
   where p_code ~ '^[0-9A-Za-z]{8}$'
     and b.short_code = p_code
     and b.visibility in ('public', 'unlisted')
     and not b.moderation_hidden;
$$;
revoke all on function public.resolve_build_short_code(text) from public;
grant execute on function public.resolve_build_short_code(text) to anon, authenticated;

notify pgrst, 'reload schema';

-- Forge run counters and activity retention (0.4.68).
--
-- forge_runs kept one row per Forger run forever, signed-out runs included:
-- the only table that grew with use rather than with content. The owner only
-- needs how many times the Forger was used (and finished), so:
--   * forge_run_days keeps one row per UTC day with the counts, kept up by
--     triggers on forge_runs (one upsert per start and per finish; a row per
--     day spreads the lock instead of every run updating one hot row);
--   * it is backfilled from every run already logged, so nothing is lost;
--   * the detailed log is kept 180 days: admin insights compare up to 90 days
--     with the 90 before, and start_forge_run/finish_forge_run only look at
--     the last day;
--   * community stats and admin insights read the all-time totals from the
--     daily counters, so purging the log does not lower them.
-- notifications are swept daily too: read ones go, unread ones after 30 days.


create table if not exists public.forge_run_days (
  day      date primary key,
  runs     integer not null default 0,
  finished integer not null default 0,
  all_met  integer not null default 0
);
grant select, insert, update, delete on public.forge_run_days to service_role;
alter table public.forge_run_days enable row level security;
revoke all on public.forge_run_days from public, anon, authenticated;

-- Backfill from the log as it stands (rerunnable: it recounts each logged day).
insert into public.forge_run_days (day, runs, finished, all_met)
select (created_at at time zone 'utc')::date, count(*),
       count(*) filter (where finished), count(*) filter (where finished and all_met)
  from public.forge_runs
 group by 1
on conflict (day) do update
   set runs = excluded.runs, finished = excluded.finished, all_met = excluded.all_met;

create or replace function public.count_forge_run()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if TG_OP = 'INSERT' then
    insert into forge_run_days (day, runs) values ((NEW.created_at at time zone 'utc')::date, 1)
      on conflict (day) do update set runs = forge_run_days.runs + 1;
  elsif NEW.finished and not OLD.finished then
    insert into forge_run_days (day, finished, all_met)
    values ((OLD.created_at at time zone 'utc')::date, 1, case when NEW.all_met then 1 else 0 end)
      on conflict (day) do update
        set finished = forge_run_days.finished + 1,
            all_met  = forge_run_days.all_met + case when NEW.all_met then 1 else 0 end;
  end if;
  return NEW;
end;
$$;
revoke all on function public.count_forge_run() from public, anon, authenticated;

drop trigger if exists count_forge_run on public.forge_runs;
create trigger count_forge_run
  after insert or update of finished on public.forge_runs
  for each row execute procedure public.count_forge_run();

create or replace function public.purge_old_activity()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from forge_runs where created_at < now() - interval '180 days';
  delete from notifications where read or created_at < now() - interval '30 days';
end;
$$;
revoke all on function public.purge_old_activity() from public, anon, authenticated;

select cron.schedule('purge-old-activity', '23 4 * * *', 'select public.purge_old_activity()');

-- All-time Forger counts from the daily counters (the log only keeps 180 days).
create or replace function public.get_community_stats()
returns table(
  users_count          bigint,
  builds_count         bigint,
  public_builds_count  bigint,
  likes_count          bigint,
  views_count          bigint,
  builds_this_week     bigint,
  forge_runs_count     bigint,
  forge_finished_count bigint
)
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  select c.stats into v from community_stats_cache c where c.refreshed_at > now() - interval '5 minutes';
  if v is null then
    select to_jsonb(s) into v from (
      select
        (select count(*) from profiles)                                            as users_count,
        (select count(*) from builds)                                              as builds_count,
        (select count(*) from builds where visibility = 'public')                  as public_builds_count,
        (select count(*) from build_likes)                                         as likes_count,
        (select coalesce(sum(view_count), 0) from builds)                          as views_count,
        (select count(*) from builds where created_at >= now() - interval '7 days') as builds_this_week,
        (select coalesce(sum(runs), 0) from forge_run_days)                        as forge_runs_count,
        (select coalesce(sum(finished), 0) from forge_run_days)                    as forge_finished_count
    ) s;
    insert into community_stats_cache (id, stats, refreshed_at) values (true, v, now())
      on conflict (id) do update set stats = excluded.stats, refreshed_at = excluded.refreshed_at;
  end if;
  return query select
    (v->>'users_count')::bigint, (v->>'builds_count')::bigint, (v->>'public_builds_count')::bigint,
    (v->>'likes_count')::bigint, (v->>'views_count')::bigint, (v->>'builds_this_week')::bigint,
    (v->>'forge_runs_count')::bigint, (v->>'forge_finished_count')::bigint;
end; $$;
grant execute on function public.get_community_stats() to anon, authenticated;

create or replace function public.admin_site_insights(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public set jit = off as $$
declare
  v_days     int  := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_today    date := (now() at time zone 'utc')::date;
  v_start    date := v_today - (v_days - 1);
  v_prev     date := v_start - v_days;
  v_week     date := date_trunc('week', v_today::timestamp)::date;
  v_cohort   date := v_week - 49;
  v_lo       date := least(v_prev, v_cohort);
  v_start_ts timestamptz := v_start::timestamp at time zone 'utc';
  v_prev_ts  timestamptz := v_prev::timestamp at time zone 'utc';
  v_lo_ts    timestamptz := v_lo::timestamp at time zone 'utc';
  v_view_wk  date := date_trunc('week', v_start::timestamp)::date;
  v_result   jsonb;
begin
  perform require_cosmetic_admin();

  with
  ev as (
    select 'signups'::text as k, (created_at at time zone 'utc')::date as d from profiles where created_at >= v_prev_ts
    union all select 'builds', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts
    union all select 'public_builds', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts and visibility = 'public'
    union all select 'forks', (created_at at time zone 'utc')::date from builds where created_at >= v_prev_ts and fork_of is not null
    union all select 'likes', (created_at at time zone 'utc')::date from build_likes where created_at >= v_prev_ts
    union all select 'ratings', (created_at at time zone 'utc')::date from build_ratings where created_at >= v_prev_ts
    union all select 'comments', (created_at at time zone 'utc')::date from build_comments where created_at >= v_prev_ts and deleted_at is null
    union all select 'follows', (created_at at time zone 'utc')::date from follows where created_at >= v_prev_ts
    union all select 'bookmarks', (created_at at time zone 'utc')::date from build_bookmarks where created_at >= v_prev_ts
    union all select 'forge_runs', (created_at at time zone 'utc')::date from forge_runs where created_at >= v_prev_ts
    union all select 'reports', (created_at at time zone 'utc')::date from build_reports where created_at >= v_prev_ts
    union all select 'reports', (created_at at time zone 'utc')::date from comment_reports where created_at >= v_prev_ts
  ),
  ev_day as (select k, d, count(*) as n from ev group by k, d),
  act as (
    select user_id, (created_at at time zone 'utc')::date as d from builds where created_at >= v_lo_ts
    union select b.user_id, (s.created_at at time zone 'utc')::date from build_snapshots s join builds b on b.id = s.build_id where s.created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_likes where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_ratings where created_at >= v_lo_ts
    union select user_id, (updated_at at time zone 'utc')::date from build_ratings where updated_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_comments where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from build_bookmarks where created_at >= v_lo_ts
    union select follower_id, (created_at at time zone 'utc')::date from follows where created_at >= v_lo_ts
    union select user_id, (created_at at time zone 'utc')::date from forge_runs where created_at >= v_lo_ts and user_id is not null
    union select user_id, (claimed_at at time zone 'utc')::date from cosmetic_claims where claimed_at >= v_lo_ts
  ),
  act_day as materialized (select d, count(distinct user_id) as n from act where d >= v_start group by d),
  feedback as (
    select b.id as build_id, b.user_id as owner_id, b.visibility, b.moderation_hidden, x.k, x.at
      from (
        select build_id, user_id, 'likes'::text as k, created_at as at from build_likes where created_at >= v_start_ts
        union all select build_id, user_id, 'ratings', created_at from build_ratings where created_at >= v_start_ts
        union all select build_id, user_id, 'comments', created_at from build_comments where created_at >= v_start_ts and deleted_at is null
      ) x join builds b on b.id = x.build_id
     where x.user_id <> b.user_id
  ),
  -- The stored counters only narrow the search; the exists checks leave out
  -- an owner's feedback on their own builds.
  fb_owner as (
    select distinct b.user_id as owner_id from builds b
     where b.visibility = 'public' and not b.moderation_hidden
       and ((b.like_count > 0 and exists (select 1 from build_likes l where l.build_id = b.id and l.user_id <> b.user_id))
        or (b.rating_count > 0 and exists (select 1 from build_ratings r where r.build_id = b.id and r.user_id <> b.user_id))
        or (b.comment_count > 0 and exists (select 1 from build_comments c where c.build_id = b.id and c.user_id <> b.user_id and c.deleted_at is null)))
  ),
  pub_owner as (select distinct user_id from builds where visibility = 'public' and not moderation_hidden),
  build_owner as (select distinct user_id from builds),
  cohort as (
    select p.id, date_trunc('week', p.created_at at time zone 'utc')::date as wk, (p.created_at at time zone 'utc')::date as joined,
           p.last_active_date
      from profiles p where p.created_at >= v_cohort::timestamp at time zone 'utc'
  ),
  cohort_act as (
    select c.id, c.wk, ((a.d - c.wk) / 7) as off, a.d > c.joined as later
      from cohort c join act a on a.user_id = c.id and a.d >= c.joined
  ),
  cohort_cell as (select wk, off, count(distinct id) as n from cohort_act group by wk, off),
  cohort_sum as (
    select c.wk, count(*) as size, count(*) filter (where c.last_active_date >= v_today - 6) as seen_7,
           (select count(distinct ca.id) from cohort_act ca where ca.wk = c.wk and ca.later) as returned
      from cohort c group by c.wk
  ),
  range_builds as (select * from builds where created_at >= v_start_ts),
  comp as materialized (
    select case when grouping(b.class_slug) = 0 then 'classes' when grouping(l.band) = 0 then 'levels'
                when grouping(b.game_version) = 0 then 'game_versions' else 'genders' end as dim,
           coalesce(b.class_slug, l.band, b.game_version, b.gender) as key,
           count(*) as n_all, count(*) filter (where b.created_at >= v_start_ts) as n_range
      from builds b
      cross join lateral (select case when b.level < 50 then '001_049' when b.level < 100 then '050_099'
                                      when b.level < 150 then '100_149' when b.level < 200 then '150_199' else '200' end as band) l
     group by grouping sets ((b.class_slug), (l.band), (b.game_version), (b.gender))
  ),
  runs as (select * from forge_runs where created_at >= v_start_ts),
  reports as (
    select 'build'::text as kind, reason, status, created_at, reviewed_at from build_reports
    union all select 'comment', reason, status, created_at, reviewed_at from comment_reports
  )
  select jsonb_build_object(
    'generated_at', now(),
    'days', v_days,
    'range', jsonb_build_object('start', v_start, 'end', v_today, 'previous_start', v_prev),
    'totals', (
      select jsonb_object_agg(k.k, jsonb_build_object(
               'current', coalesce((select sum(n) from ev_day e where e.k = k.k and e.d >= v_start), 0),
               'previous', coalesce((select sum(n) from ev_day e where e.k = k.k and e.d < v_start), 0)))
        from unnest(array['signups','builds','public_builds','forks','likes','ratings','comments','follows','bookmarks','forge_runs','reports']) k(k)
    ) || jsonb_build_object(
      'active', jsonb_build_object(
        'current', (select count(distinct user_id) from act where d >= v_start),
        'previous', (select count(distinct user_id) from act where d >= v_prev and d < v_start)),
      'avg_rating', jsonb_build_object(
        'current', (select round(avg(rating), 2) from build_ratings where created_at >= v_start_ts),
        'previous', (select round(avg(rating), 2) from build_ratings where created_at >= v_prev_ts and created_at < v_start_ts)),
      'views', jsonb_build_object(
        'current', (select coalesce(sum(views), 0) from build_view_weeks where week_start >= v_view_wk),
        'since', (select min(week_start) from build_view_weeks where week_start >= v_view_wk))
    ),
    'per_day', (
      select jsonb_agg(row_json order by day)
        from (select dd.d as day, jsonb_build_object(
                'day', dd.d,
                'signups', coalesce(sum(e.n) filter (where e.k = 'signups'), 0),
                'builds', coalesce(sum(e.n) filter (where e.k = 'builds'), 0),
                'public_builds', coalesce(sum(e.n) filter (where e.k = 'public_builds'), 0),
                'likes', coalesce(sum(e.n) filter (where e.k = 'likes'), 0),
                'ratings', coalesce(sum(e.n) filter (where e.k = 'ratings'), 0),
                'comments', coalesce(sum(e.n) filter (where e.k = 'comments'), 0),
                'forge_runs', coalesce(sum(e.n) filter (where e.k = 'forge_runs'), 0),
                'reports', coalesce(sum(e.n) filter (where e.k = 'reports'), 0),
                'active', coalesce((select n from act_day a where a.d = dd.d), 0)) as row_json
                from (select generate_series(v_start, v_today, interval '1 day')::date as d) dd
                left join ev_day e on e.d = dd.d
               group by dd.d) r
    ),
    'seen', (
      select jsonb_build_object(
        'accounts', count(*),
        'today', count(*) filter (where last_active_date >= v_today),
        'last_7', count(*) filter (where last_active_date >= v_today - 6),
        'last_30', count(*) filter (where last_active_date >= v_today - 29),
        'streaks_active', count(*) filter (where login_streak_current > 0 and last_active_date >= v_today - 1),
        'streak_avg', coalesce(round(avg(login_streak_current) filter (where login_streak_current > 0 and last_active_date >= v_today - 1), 1), 0),
        'streak_best', coalesce(max(login_streak_best), 0),
        'streak_bands', jsonb_build_object(
          '1_6', count(*) filter (where login_streak_current between 1 and 6 and last_active_date >= v_today - 1),
          '7_29', count(*) filter (where login_streak_current between 7 and 29 and last_active_date >= v_today - 1),
          '30_99', count(*) filter (where login_streak_current between 30 and 99 and last_active_date >= v_today - 1),
          '100', count(*) filter (where login_streak_current >= 100 and last_active_date >= v_today - 1)))
        from profiles
    ),
    'funnel', (
      select jsonb_build_object(
        'all', jsonb_build_object(
          'accounts', count(*),
          'with_build', count(bo.user_id),
          'with_public', count(po.user_id),
          'with_feedback', count(fo.owner_id)),
        'range', jsonb_build_object(
          'accounts', count(*) filter (where p.created_at >= v_start_ts),
          'with_build', count(bo.user_id) filter (where p.created_at >= v_start_ts),
          'with_public', count(po.user_id) filter (where p.created_at >= v_start_ts),
          'with_feedback', count(fo.owner_id) filter (where p.created_at >= v_start_ts)))
        from profiles p
        left join build_owner bo on bo.user_id = p.id
        left join pub_owner po on po.user_id = p.id
        left join fb_owner fo on fo.owner_id = p.id
    ),
    'cohorts', (
      select jsonb_agg(jsonb_build_object(
               'week', w.wk,
               'size', coalesce(cs.size, 0),
               'returned', coalesce(cs.returned, 0),
               'seen_7', coalesce(cs.seen_7, 0),
               'weeks', (select coalesce(jsonb_agg(coalesce(cc.n, 0) order by o), '[]'::jsonb)
                           from generate_series(1, (v_week - w.wk) / 7) o
                           left join cohort_cell cc on cc.wk = w.wk and cc.off = o)) order by w.wk)
        from (select generate_series(v_cohort, v_week, interval '7 days')::date as wk) w
        left join cohort_sum cs on cs.wk = w.wk
    ),
    'top_liked', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'slug', t.slug, 'class_slug', t.class_slug, 'username', t.username,
               'count', t.n, 'like_count', t.like_count, 'view_count', t.view_count,
               'avg_rating', t.avg_rating, 'rating_count', t.rating_count) order by t.n desc, t.like_count desc, t.id), '[]'::jsonb)
        from (select b.id, b.name, b.slug, b.class_slug, p.username, b.like_count, b.view_count, b.avg_rating, b.rating_count, count(*) as n
                from feedback f join builds b on b.id = f.build_id join profiles p on p.id = b.user_id
               where f.k = 'likes' and f.at >= v_start_ts and f.visibility = 'public' and not f.moderation_hidden
               group by b.id, p.username order by n desc, b.like_count desc, b.id limit 10) t
    ),
    'top_viewed', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'slug', t.slug, 'class_slug', t.class_slug, 'username', t.username,
               'count', t.n, 'like_count', t.like_count, 'view_count', t.view_count,
               'avg_rating', t.avg_rating, 'rating_count', t.rating_count) order by t.n desc, t.view_count desc, t.id), '[]'::jsonb)
        from (select b.id, b.name, b.slug, b.class_slug, p.username, b.like_count, b.view_count, b.avg_rating, b.rating_count, sum(w.views) as n
                from build_view_weeks w join builds b on b.id = w.build_id join profiles p on p.id = b.user_id
               where w.week_start >= v_view_wk and b.visibility = 'public' and not b.moderation_hidden
               group by b.id, p.username order by n desc, b.view_count desc, b.id limit 10) t
    ),
    'top_creators', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'username', t.username, 'display_name', t.display_name,
               'likes', t.likes, 'ratings', t.ratings, 'comments', t.comments,
               'builds', (select count(*) from range_builds rb where rb.user_id = t.owner_id))
               order by t.likes + t.ratings + t.comments desc, t.likes desc, t.username), '[]'::jsonb)
        from (select f.owner_id, p.username, p.display_name,
                     count(*) filter (where f.k = 'likes') as likes,
                     count(*) filter (where f.k = 'ratings') as ratings,
                     count(*) filter (where f.k = 'comments') as comments
                from feedback f join profiles p on p.id = f.owner_id
               where f.at >= v_start_ts and f.visibility = 'public' and not f.moderation_hidden
               group by f.owner_id, p.username, p.display_name
               order by count(*) desc, p.username limit 10) t
    ),
    'composition', jsonb_build_object(
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by n_all desc, key), '[]'::jsonb)
                     from comp where dim = 'classes'),
      'levels', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by key), '[]'::jsonb)
                    from comp where dim = 'levels'),
      'game_versions', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by n_all desc, key desc), '[]'::jsonb)
                           from (select * from comp where dim = 'game_versions' order by n_all desc, key desc limit 10) v),
      'genders', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'all', n_all, 'range', n_range) order by key), '[]'::jsonb)
                     from comp where dim = 'genders'),
      'providers', (
        select coalesce(jsonb_agg(jsonb_build_object('key', x.provider, 'all', x.n_all, 'range', x.n_range)
                 order by x.n_all desc, x.provider), '[]'::jsonb)
          from (select i.provider, count(distinct i.user_id) as n_all,
                       count(distinct i.user_id) filter (where p.created_at >= v_start_ts) as n_range
                  from auth.identities i join profiles p on p.id = i.user_id group by i.provider) x)
    ),
    'forge', (
      select jsonb_build_object(
        'runs', count(*),
        'signed_in', count(*) filter (where user_id is not null),
        'players', count(distinct user_id),
        'finished', count(*) filter (where finished),
        'all_met', count(*) filter (where finished and all_met),
        'transcendence', count(*) filter (where transcendence),
        'median_seconds', (select percentile_cont(0.5) within group (order by seconds) from runs where finished and seconds is not null),
        'intensities', (select coalesce(jsonb_object_agg(intensity, n), '{}'::jsonb)
                          from (select intensity, count(*) as n from runs group by intensity) i),
        -- Every run since the first, from the daily counters: the detailed
        -- log only keeps 180 days.
        'all_time_runs', (select coalesce(sum(d.runs), 0) from forge_run_days d),
        'all_time_finished', (select coalesce(sum(d.finished), 0) from forge_run_days d))
        from runs
    ),
    'moderation', (
      select jsonb_build_object(
        'open_builds', count(*) filter (where kind = 'build' and status = 'pending'),
        'open_comments', count(*) filter (where kind = 'comment' and status = 'pending'),
        'new', count(*) filter (where created_at >= v_start_ts),
        'reviewed', count(*) filter (where reviewed_at >= v_start_ts),
        'median_review_hours', (select round((percentile_cont(0.5) within group (
                                   order by extract(epoch from reviewed_at - created_at) / 3600))::numeric, 1)
                                  from reports where reviewed_at >= v_start_ts),
        'reasons', (select coalesce(jsonb_object_agg(reason, n), '{}'::jsonb)
                      from (select reason::text as reason, count(*) as n from reports where created_at >= v_start_ts group by 1) r),
        'hidden_builds', (select count(*) from builds where moderation_hidden))
        from reports
    )
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_site_insights(int) from public, anon;
grant execute on function public.admin_site_insights(int) to authenticated;

notify pgrst, 'reload schema';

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

-- "Days active this week" on the community board counted the current login
-- streak, so one missed day erased the earlier days of the week: Monday to
-- Friday plus Sunday scored 1 instead of 6. profiles now keeps the days the
-- player really signed in during the current UTC week.
--
-- Only bump_login_streak() moves the two columns, once per UTC day; direct
-- client writes are reverted like the streak ones.

alter table public.profiles add column if not exists active_week date;
alter table public.profiles add column if not exists active_week_days smallint not null default 0;

-- The days already signed in this week are only known through the streak: start
-- from what the board shows today, so nobody loses points when this is applied.
update public.profiles p
   set active_week = w.week_start,
       active_week_days = least(p.login_streak_current, p.last_active_date - w.week_start + 1, 7)
  from (select (date_trunc('week', now() at time zone 'utc'))::date as week_start) w
 where p.last_active_date >= w.week_start and p.active_week is distinct from w.week_start;

create or replace function public.protect_profile_system_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if pg_trigger_depth() <= 1 and current_user in ('anon', 'authenticated') then
    NEW.role                  := OLD.role;
    NEW.followers_count       := OLD.followers_count;
    NEW.following_count       := OLD.following_count;
    NEW.builds_count          := OLD.builds_count;
    NEW.login_streak_current  := OLD.login_streak_current;
    NEW.login_streak_best     := OLD.login_streak_best;
    NEW.last_active_date      := OLD.last_active_date;
    NEW.active_week           := OLD.active_week;
    NEW.active_week_days      := OLD.active_week_days;
  end if;
  return NEW;
end;
$$;

-- Same as 20261127000000_streak_and_activity_rewards.sql, plus the week's days.
create or replace function public.bump_login_streak() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid       uuid := auth.uid();
  v_last      date;
  v_current   int;
  v_best      int;
  v_week      date;
  v_week_days int;
  v_today     date := (now() at time zone 'utc')::date;
  v_this_week date := (date_trunc('week', now() at time zone 'utc'))::date;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select last_active_date, login_streak_current, login_streak_best, active_week, active_week_days
    into v_last, v_current, v_best, v_week, v_week_days
    from public.profiles where id = v_uid for update;

  if v_last is null or v_last < v_today - 1 then
    v_current := 1;
  elsif v_last = v_today - 1 then
    v_current := v_current + 1;
  end if; -- v_last = v_today: already bumped, v_current unchanged

  v_best := greatest(v_best, v_current);

  if v_week is distinct from v_this_week then
    v_week_days := 1;
  elsif v_last is distinct from v_today then
    v_week_days := least(v_week_days + 1, 7);
  end if;

  update public.profiles set
    last_active_date = v_today,
    login_streak_current = v_current,
    login_streak_best = v_best,
    active_week = v_this_week,
    active_week_days = v_week_days
  where id = v_uid;

  return jsonb_build_object('current', v_current, 'best', v_best);
end; $$;
revoke all on function public.bump_login_streak() from public, anon;
grant execute on function public.bump_login_streak() to authenticated;

-- Same as 20261227030000_public_builds_only_score.sql, with the real days.
create or replace function public.community_week_payload()
returns jsonb language sql stable security definer set search_path = public as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'utc'))::date as week_start,
           date_trunc('week', now() at time zone 'utc') at time zone 'utc' as since,
           (now() at time zone 'utc')::date as today
  ),
  pub as (
    select b.id, b.user_id, coalesce(b.public_since, b.created_at) as public_since
      from builds b where b.visibility = 'public' and not b.moderation_hidden
  ),
  acts as (
    select p.user_id, 'view' as kind, w.public_views::numeric as pts
      from build_view_weeks w join pub p on p.id = w.build_id cross join bounds
     where w.week_start = bounds.week_start and w.public_views > 0
    union all
    select p.user_id, 'like', 3
      from build_likes l join pub p on p.id = l.build_id cross join bounds
     where l.created_at >= bounds.since and l.created_at >= p.public_since and l.user_id <> p.user_id
    union all
    select p.user_id, 'rating', 1
      from build_ratings r join pub p on p.id = r.build_id cross join bounds
     where r.created_at >= bounds.since and r.created_at >= p.public_since and r.user_id <> p.user_id
    union all
    select c.owner_id, 'comment', 2
      from (select distinct p.user_id as owner_id, c.build_id, c.user_id
              from build_comments c join pub p on p.id = c.build_id cross join bounds
             where c.created_at >= bounds.since and c.created_at >= p.public_since
               and c.deleted_at is null and c.user_id <> p.user_id) c
    union all
    select f.owner_id, 'remix', 5
      from (select distinct p.user_id as owner_id, f.fork_of, f.user_id
              from builds f join pub p on p.id = f.fork_of cross join bounds
             where f.visibility = 'public' and not f.moderation_hidden
               and f.public_since >= bounds.since and f.public_since >= p.public_since
               and f.user_id <> p.user_id) f
  ),
  sums as (
    select user_id,
           coalesce(sum(pts) filter (where kind = 'view'), 0)::int  as views,
           count(*) filter (where kind = 'like')                    as likes,
           count(*) filter (where kind = 'rating')                  as ratings,
           coalesce(sum(pts) filter (where kind = 'rating'), 0)::int as rating_points,
           count(*) filter (where kind = 'comment')                 as comments,
           count(*) filter (where kind = 'remix')                   as remixes,
           sum(pts)::int                                            as earned
      from acts group by user_id
  ),
  creators as (
    select pr, s.*,
           case when pr.active_week = bounds.week_start then pr.active_week_days else 0 end as active_days
      from sums s join profiles pr on pr.id = s.user_id cross join bounds
     where s.earned > 0
  ),
  top_creators as (
    select c.*, c.earned + c.active_days as score from creators c
     order by c.earned + c.active_days desc, (c.pr).username limit 25
  ),
  top_streaks as (
    select pr from profiles pr cross join bounds
     where pr.login_streak_current > 0 and pr.last_active_date >= bounds.today - 1
     order by pr.login_streak_current desc, pr.login_streak_best desc, pr.username limit 25
  )
  select jsonb_build_object(
    'week_start', (select week_start from bounds),
    'generated_at', now(),
    'creators', coalesce((select jsonb_agg(community_member_json(t.pr) || jsonb_build_object(
        'score', t.score, 'views', t.views, 'likes', t.likes, 'ratings', t.ratings,
        'rating_points', t.rating_points, 'comments', t.comments, 'remixes', t.remixes,
        'active_days', t.active_days) order by t.score desc, (t.pr).username) from top_creators t), '[]'::jsonb),
    'streaks', coalesce((select jsonb_agg(community_member_json(t.pr)
        order by (t.pr).login_streak_current desc, (t.pr).login_streak_best desc, (t.pr).username) from top_streaks t), '[]'::jsonb)
  )
$$;
revoke all on function public.community_week_payload() from public, anon, authenticated;

select public.refresh_community_week();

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
