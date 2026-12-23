# 06 · Modelo de datos y migraciones previstas

Es un borrador de diseño: **no se ha creado ningún archivo de migración**. Cada bloque se convertirá en una migración aditiva en `supabase/migrations/` con su test SQL en `supabase/tests/database/`, en la fase que le corresponda. Antes hay que confirmar el estado real de la base alojada (C0.3).

## Fase 1

### `20270101000000_product_analytics.sql` (C1.1, C1.2)

```sql
create table public.product_events (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  user_id     uuid references public.profiles(id) on delete cascade,
  session_id  uuid,                       -- solo con consentimiento de analítica
  event       text not null check (event in (<lista cerrada de 08-analitica>)),
  lang        text check (lang in ('en','es','fr','pt')),
  source      text check (char_length(source) <= 40),   -- ref/utm normalizado
  props       jsonb not null default '{}' check (pg_column_size(props) <= 1024)
);
create index on public.product_events (occurred_at);
create index on public.product_events (user_id, occurred_at) where user_id is not null;
alter table public.product_events enable row level security;   -- sin políticas: solo RPC

create table public.product_metrics_daily (
  day date not null, metric text not null, dim text not null default '',
  value bigint not null, primary key (day, metric, dim)
);
alter table public.product_metrics_daily enable row level security;
```

- `log_events(p_events jsonb)` (SECURITY DEFINER, anon y autenticado). Valida cada evento y cuenta la frecuencia por hash diario de IP con una tabla `event_rate (bucket, minute, n)` que se purga cada hora.
- `admin_product_metrics(p_from date, p_to date)` solo funciona si `is_admin()`.
- pg_cron: `rollup_product_metrics()` cada día a las 03:00 UTC, y `purge_product_events()` borra lo que tenga más de 90 días.

### `20270101010000_build_daily_stats.sql` (C1.4)

```sql
create table public.build_daily_stats (
  build_id uuid references public.builds(id) on delete cascade,
  day date not null,
  views int not null default 0, likes int not null default 0,
  bookmarks int not null default 0, forks int not null default 0,
  comments int not null default 0,
  primary key (build_id, day)
);
```

- Se rellena con upserts dentro de `record_view` y de los triggers `sync_*` que ya existen.
- `explore_trending(p_limit, p_offset, p_class, p_game_version)` calcula Σ (peso × evento) × 0,85^días_transcurridos sobre 14 días, solo para builds públicas no ocultas, con desempate por id.
- Columna `builds.level smallint`, mantenida por trigger desde el snapshot, para el filtro de nivel.

### `20270101020000_profile_privacy.sql` (C1.6)

- Sustituye la lectura pública completa de `profiles` por una vista `public_profiles` que no incluye `settings` ni `last_active_date`, o por grants por columna.
- **Antes hay que revisar** qué componentes leen esas columnas de otros usuarios (la racha visible en el perfil, por ejemplo) y moverlas a `get_public_profile_summary`.
- Límites de frecuencia en comentarios, follows, likes y colecciones mediante triggers `before insert` que cuentan filas recientes del mismo usuario (p. ej., 30 comentarios/h, 100 follows/día).

## Fase 2

### `…_build_item_index.sql` (C2.4)

- `builds.item_ids int[]` con índice GIN, mantenido por trigger desde `snapshot`, más el relleno de las filas existentes.
- Enum `notification_type`: añadir el valor `patch_impact`.
- `profiles.settings.notify_patch` (booleano, activo por defecto solo para avisos dentro del sitio). No hace falta columna nueva.

### `…_forge_arena.sql` (C2.3)

```sql
create type arena_status as enum ('draft','open','closed','finalized','cancelled');
create type arena_category as enum ('open','restricted');
create type arena_entry_status as enum ('pending','verified','rejected','flagged');

create table public.arena_challenges (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  i18n jsonb not null,                 -- título y descripción por idioma
  category arena_category not null,
  class_slug text references public.game_classes(slug),
  mode text check (mode in ('pvm','pvp')),
  rules jsonb not null,                -- encargo canónico + restricciones de Arena
  rules_hash text not null,
  tie_break jsonb not null,            -- criterio secundario declarado
  game_version text not null,
  data_commit text not null,
  engine_version text not null,
  reference_score numeric,             -- puntuación de la Forjadora publicada
  opens_at timestamptz not null, closes_at timestamptz not null,
  status arena_status not null default 'draft',
  reward_event_id uuid references public.cosmetic_events(id),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);

create table public.arena_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.arena_challenges(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  build_id uuid references public.builds(id) on delete set null,  -- origen, informativo
  snapshot jsonb not null check (pg_column_size(snapshot) <= 24576),
  snapshot_hash text not null,
  submitted_at timestamptz not null default now(),
  status arena_entry_status not null default 'pending',
  score numeric, score_detail jsonb, verifier_version text,
  verified_at timestamptz, reject_reason text,
  moderation_hidden boolean not null default false,
  unique (challenge_id, user_id)
);
create index on public.arena_entries (challenge_id, status, score desc, submitted_at);

create table public.arena_results (       -- congelado al finalizar
  challenge_id uuid references public.arena_challenges(id),
  user_id uuid references public.profiles(id),
  rank int not null, score numeric not null, snapshot jsonb not null,
  primary key (challenge_id, user_id)
);
```

- **Triggers:**
  - `protect_arena_rules` impide cambiar `rules`, `rules_hash`, `game_version`, `data_commit`, `engine_version` y `tie_break` cuando el estado no es `draft`;
  - `protect_arena_entry_system` pone `status`, `score`, etc. a sus valores por defecto en cualquier escritura que no venga del rol de servicio.
- **RPC:**
  - `submit_arena_entry(p_challenge, p_snapshot, p_build)` aplica los controles descritos en [05](05-arquitectura.md#3-arena-verificación-con-autoridad);
  - `withdraw_arena_entry`;
  - `get_arena_leaderboard(p_challenge, p_limit, p_offset)` solo devuelve inscripciones verificadas y no ocultas;
  - `admin_save_arena_challenge` y `admin_finalize_arena_challenge`.
- **RLS:**
  - lectura pública de desafíos no `draft`;
  - cada usuario lee sus inscripciones en cualquier estado;
  - el público lee las verificadas mediante la RPC.
- **Enum de notificaciones:** `arena_verified`, `arena_rejected`, `arena_result`.

### `…_build_requests.sql` (C2.6, condicionado)

```sql
create type request_status as enum ('open','solved','closed','archived');
create table public.build_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  class_slug text references public.game_classes(slug),
  level smallint check (level between 1 and 200),
  mode text check (mode in ('pvm','pvp','both')),
  element text, server text check (char_length(server) <= 40),
  budget_kamas bigint check (budget_kamas >= 0),   -- null = sin presupuesto
  description text not null check (char_length(description) between 20 and 2000),
  base_build_id uuid references public.builds(id) on delete set null,
  forge_order text check (char_length(forge_order) <= 24000),
  status request_status not null default 'open',
  accepted_build_id uuid references public.builds(id) on delete set null,
  moderation_hidden boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.builds add column answers_request_id uuid references public.build_requests(id) on delete set null;
```

Además: RPC `accept_request_proposal`, `request_reports`, límite de 3 solicitudes abiertas por usuario y notificaciones `request_proposal` y `request_accepted`.

## Fase 3

### `…_creators.sql` (C3.1)

- `profiles.links jsonb` con `check` de esquema y lista de dominios validada además en la RPC de guardado.
- El creador verificado **no necesita tabla**: es una fila en `custom_rank_definitions` («Creador verificado») asignada con `admin_assign_custom_rank`, que ya guarda historial y caducidad.
- `get_my_build_stats(p_from, p_to)` (solo para el propio autor) lee `build_daily_stats`.

## Fase 4 (borrador)

- `user_owned_items (user_id, item_id, qty, updated_at)` para «objetos que ya tengo».
- `characters` como una colección con `kind = 'character'` y metadatos (clase, nivel, servidor, objetivo); posiblemente una columna `collections.meta jsonb` en vez de una tabla nueva.
- `item_prices (user_id, server, item_id, price, observed_at, source)`: precios **personales**. Los precios comunitarios necesitan antes un diseño de calidad y confianza.

## Reglas para todas las migraciones

1. Solo cambios aditivos: tablas nuevas, columnas que admiten nulo o con valor por defecto, valores de enum añadidos. Nada se borra ni se renombra.
2. Idempotentes (`if not exists`, `create or replace`) y reproducibles en local con `supabase db reset`.
3. Cada una con su test SQL (RLS positivo y negativo, triggers de protección, límites).
4. Documentadas en `docs/DATABASE.md` en la misma entrega, aprovechando para corregir su tabla de roadmap desactualizada.
5. **Ninguna se aplica a producción desde una sesión de agente.** El usuario las aplica y el ROADMAP lo registra.
