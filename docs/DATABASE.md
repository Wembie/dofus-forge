# Dofus Forge — Database Schema

> **Motor:** PostgreSQL (Supabase)  
> **Última revisión:** 2026-10-18 — incluye los rangos personalizados y sus cuotas
> **Estado:** Esquema actual; las migraciones incrementales están indicadas por función
> **Repo:** público — este archivo no contiene credenciales, URLs de conexión ni API keys

### Cuentas, rangos, días activos y Explorar · 0.4.70

Cinco migraciones aditivas e idempotentes, incluidas en `schema.sql`. Se aplican en este orden, antes o después del despliegue: el sitio anterior funciona con la base nueva y el sitio nuevo con la anterior. **Aplicadas en la base alojada el 2027-01-01** (el dueño comprobó que las cinco están puestas).

1. `20261230010000_account_deletion.sql`: borrar una cuenta con builds o con reportes revisados ya no falla. `sync_builds_count` pasa a `security definer` con `search_path` fijo y `reviewed_by` queda en NULL al borrar a quien revisó. Los remixes de otras personas siguen públicos, sin su original.
2. `20261230020000_week_active_days.sql`: `profiles.active_week` y `active_week_days` guardan los días que la persona entró en la semana UTC. Solo los mueve `bump_login_streak()`; el tablero semanal los usa en lugar de la racha.
3. `20261230030000_custom_ranks_together.sql`: varios rangos por persona y cancelación limpia de los programados. Reglas en [CUSTOM_RANKS_DESIGN.md](CUSTOM_RANKS_DESIGN.md).
4. `20261230040000_first_published_at.sql`: `builds.first_published_at`, la primera vez que la build fue pública. No cambia al ocultarla y volver a publicarla. Ordena «Recientes» y es la fecha que muestra la página de la build. Los índices de `created_at` se conservan mientras haya sitios desplegados que ordenen por esa columna.
5. `20261230050000_build_name_search.sql`: `builds.search_vector` separa las palabras en la puntuación, así que «Iop Strength 12/6/3» se encuentra por su nombre. Reescribe la tabla `builds` una vez (bloqueo breve).

### Escoge tu main: veinte conjuntos · 0.4.52

La migración `20261215010000_choose_your_main_reference_sets.sql` amplía la campaña existente de 17 a 20 conjuntos y de 51 a 60 piezas. Activa Forjalanza, Hipermago y Belíade con las formas de referencia autorizadas; preserva recibos, posesiones, perfiles y textos personalizados. Usa el bloqueo del evento, incrementa su revisión solo al cambiar los conjuntos y es idempotente. No modifica permisos ni permite al cliente introducir URLs. Incluida en `schema.sql`; probada en PostgreSQL 17 local tanto como actualización con reclamaciones previas como instalación nueva. **Pendiente de aplicar en la base alojada.**

### Catálogo de clases oficiales — M170 (2026-12-03)

Preparada `supabase/migrations/20261203000000_game_classes_catalog.sql`; **no aplicada a producción durante esta revisión**. Sustituye la lista fija de clases de `builds.class_slug` por una referencia al catálogo `game_classes`, de lectura pública y escritura reservada al proceso autorizado. Conserva las identidades actuales y permite registrar las siguientes con una actualización de datos. Aplicar una vez antes de habilitar la sincronización del workflow. [Circuito y comprobaciones](CLASS_CATALOG.md).

### Versión de creación de las builds · 0.4.38

Aplicar primero `supabase/migrations/20261203010000_build_game_origin.sql` y después `supabase/migrations/20261203020000_backfill_build_game_origin.sql` en la base alojada antes de publicar la entrega 0.4.38. La migración es aditiva e idempotente y está incluida en `schema.sql`. Esta sesión no dispone de conexión administrativa a Supabase; no se da por aplicada en producción.

`builds.created_game_version` conserva la versión de datos de la primera publicación guardada en cuenta, incluida una build privada. El trigger `protect_build_game_origin` toma el valor de `game_version` al insertar y conserva el origen anterior en todas las actualizaciones, también en restauraciones. Un remix es una nueva publicación. Los clientes no reciben permiso de UPDATE sobre la columna nueva y no pueden elegir un origen distinto al de su inserción. El dato describe el catálogo usado al guardar; no certifica pruebas dentro del juego ni registra el inicio del borrador local.

**Regla corregida por el usuario (2026-12-03):** las builds existentes sin origen reciben **Dofus 3.7.12.12**, la versión actual del catálogo, como punto de partida. La segunda migración rellena valores NULL o vacíos de cualquier visibilidad y conserva los orígenes ya registrados. Es una asignación inicial solicitada, no una reconstrucción histórica. La versión queda fijada para esta migración y no cambia al refrescar los datos del juego. Se conserva el último guardado original en `game_version`, además de fechas, equipo, contadores, permisos e historial. La protección del origen se suspende únicamente dentro de un bloque SQL atómico que bloquea escrituras concurrentes y la reactiva antes de terminar; repetir el SQL no cambia valores ya asignados.

La prueba `build_game_origin_backfill.test.sql` ejecuta la migración real dos veces y comprueba también que los demás campos no cambien. El workflow de base de datos copia el SQL a `supabase/tests/fixtures/build_game_origin_backfill.inc`: el contenedor de pruebas solo monta `supabase/tests`, y la extensión `.inc` evita ejecutar ese archivo como una prueba TAP independiente. Para ejecutar la suite localmente, preparar el mismo include antes de `supabase test db`.

El cliente consulta ambos valores sin peticiones adicionales por tarjeta. Si PostgREST todavía informa de que falta la columna nueva (`42703` o `PGRST204`), reintenta la misma lectura sin ella y muestra el origen como desconocido. Funciona en Explorar, detalle, remixes, biblioteca, guardadas y colecciones; los errores de permisos o red no activan esa alternativa. La migración solicita recargar el esquema de PostgREST. Sin aplicar las migraciones, los nuevos guardados todavía no podrán conservar su origen y las builds anteriores seguirán sin la inicialización solicitada.

Pruebas de PostgreSQL: `supabase/tests/database/build_game_origin.test.sql`, con publicación, edición, restauración, remix, origen antiguo desconocido, permisos y privacidad. [CI aprobado](https://github.com/Wembie/dofus-forge/actions/runs/47197937417): 154 pruebas en ocho archivos, incluidas las 19 nuevas de esta función. La interfaz mantiene los temas Tinta/Mineral de 0.4.0 y los cuatro idiomas. [Diseño y comprobaciones](design-v0.4/ROADMAP.md#versión-de-dofus-en-las-builds).

### Racha activa, cupo de builds y administradores — 0.4.29

Aplicar `supabase/migrations/20261127030000_streak_build_capacity_and_admin_art.sql`
después del catálogo emblemático. El esquema acumulado incluye ambas migraciones.

- `get_my_build_quota()` devuelve solo el cupo de la cuenta autenticada:
  `used`, `active_streak`, `streak_bonus`, `base_limit` y `limit`.
- La base es el mayor de 50 y el cupo de rango vigente. Se suman
  `floor(active_streak / 5)` plazas. `null` representa un rango ilimitado.
- `active_streak` vale cero si `last_active_date` no es hoy o ayer en UTC,
  aunque el contador almacenado todavía no haya pasado por el siguiente login.
  No se usa `login_streak_best` para este beneficio temporal.
- El cálculo interno `build_quota_for(uuid)` no tiene permiso de ejecución
  para clientes. El trigger bloquea la fila del perfil y cuenta builds reales:
  el contador cacheado se actualiza en triggers AFTER y permitiría saltarse
  el límite con un INSERT de varias filas si se usara como única validación.
- Perder el bono o caducar un rango no borra builds ni impide editarlas.
  Crear o copiar una build requiere estar por debajo del cupo actual.
- `check_exclusive_reward_claim()` permite todas las imágenes del catálogo
  cuando **OLD.role** es `admin`. La RPC de desbloqueos refleja esta excepción.
  Moderadores y usuarios siguen usando su récord. Falsificar `NEW.role` no
  concede derechos, los slugs siguen sujetos a FK y no se admiten URLs externas.

### Recompensas emblemáticas — 0.4.28 (2026-11-27)

`exclusive_rewards` contiene 16 filas públicas de catálogo (`slug`, `threshold`,
`sort_order`), con escritura reservada al servidor. Aplicar la migración aditiva
`supabase/migrations/20261127020000_expand_emblematic_streak_rewards.sql` antes
de desplegar el cliente ampliado; repetirla no reemplaza los cuatro registros
previos ni elecciones guardadas. `supabase/schema.sql` incluye las 16 filas
para bases nuevas. [Tabla completa de hitos](brand/emblematic-rewards/README.md).

Hay dos filas distintas con umbral 90: `otomai` y `bakara_tipsy`. No debe existir
una restricción única sobre `threshold`. `get_my_exclusive_unlocks()` devuelve
ambas usando el récord histórico; `check_exclusive_reward_claim()` valida las
elecciones contra `OLD.login_streak_best`, incluso ante un PATCH que intente
elevar el récord y reclamar en el mismo request. La protección de columnas
del sistema sigue activa; la migración no amplía permisos ni modifica RPC.

Los slugs con `_` son identificadores de la DB. El cliente permite únicamente
los slugs registrados y resuelve `_` a `-` para archivos locales, por ejemplo
`bakara_drunk_book` → `/avatars/exclusive/v1/bakara-drunk-book.webp` y su banner
equivalente. Las imágenes exclusivas no entran en los catálogos públicos
de retratos de clases ni escenarios. Los marcos mantienen 7/30/100/365 días.

`supabase/tests/database/exclusive_rewards.test.sql` comprueba las 16 filas,
derechos anteriores, ambos premios del día 90, reinicio sin pérdida, elección
independiente de retrato/escenario, aislamiento entre cuentas y rechazo de
escrituras forjadas mediante los roles reales `anon` y `authenticated`.

### Cambios de la revisión 2026-09-30

El diseño original (2026-09-01) no se validó contra el código real del builder. 5 desalineaciones encontradas y corregidas en este archivo:

| # | Problema | Antes | Ahora |
|---|---|---|---|
| 1 | `selectedClass` es un **slug** (`'sram'`, `'cra'`...), no un breed id numérico — ver `engine/types.ts` `DOFUS_CLASSES` | `class_id smallint` | `class_slug text` con CHECK de los 19 slugs válidos |
| 2 | `BuildState.gender` (`'male'`\|`'female'`, portrait de clase) no existía en ningún lado del schema | — | `builds.gender text` |
| 3 | `SlotId` real (`buildStore.ts`) es `hat,cape,amulet,ring1,ring2,belt,boots,weapon,shield,companion,sidekick,dofus1-6` — el CHECK tenía `offhand`/`mount` (no existen) y le faltaba `shield` y `sidekick` | `'offhand','mount'`, sin `shield`/`sidekick` | lista exacta de `ALL_SLOTS` |
| 4 | `WeaponTransform = {element, ratio}` — el schema solo guardaba `element`, perdiendo el `ratio` (85/68/50%) | solo `weapon_transform text` | + `weapon_transform_ratio smallint` |
| 5 | `to_tsvector('spanish', ...)` en una app ES/EN/FR/PT hace stemming incorrecto sobre nombres/descripciones en inglés, francés o portugués | `'spanish'` | `'simple'` (sin stemming, agnóstico de idioma) |
| 6 | Sección 6 (RLS) tenía un comentario `-- mismo patrón para build_characteristics, build_runes, build_snapshots, build_tags` en vez del SQL real — esas 4 tablas quedaban con RLS activado y **cero políticas** (nadie, ni el dueño, puede leer/escribir sin una policy) | comentario, sin SQL | 8 policies reales (read+write × 4 tablas) |

**`supabase/schema.sql`** incluye el esquema completo y los rangos personalizados para bases nuevas. En una base existente, ejecuta las migraciones pendientes en orden: `20261018_custom_ranks.sql`, `20261018130000_custom_rank_customization.sql`, `20261018140000_expand_custom_rank_catalog.sql` y `20261018150000_add_custom_rank_premium_finishes.sql`.

---

---

## Tabla de contenidos

1. [Decisiones de arquitectura](#1-decisiones-de-arquitectura)
2. [Diagrama de entidades](#2-diagrama-de-entidades)
3. [Descripción de cada tabla](#3-descripción-de-cada-tabla)
4. [SQL completo](#4-sql-completo)
   - [4b. Storage: bucket de avatares](#4b-storage-bucket-de-avatares)
5. [Índices y por qué](#5-índices-y-por-qué)
6. [Row Level Security](#6-row-level-security)
   - [6b. Grants](#6b-grants)
7. [Funciones y triggers](#7-funciones-y-triggers)
8. [Casos de uso — queries clave](#8-casos-de-uso--queries-clave)
9. [Casos de borde validados](#9-casos-de-borde-validados)
10. [Tags semilla](#10-tags-semilla)
11. [Roadmap de la DB](#11-roadmap-de-la-db)
12. [Notas de seguridad](#12-notas-de-seguridad)
13. [Custom ranks](#13-custom-ranks)

---

## 1. Decisiones de arquitectura

### Hosting: Cloudflare Pages (no GitHub Pages)

GitHub Pages no soporta SPA rewrites. Cloudflare Pages (gratis, mismo deploy desde GitHub) permite:

- URLs limpias `/builds/mi-panda-pvp` sin `#`
- OG meta dinámico por Worker (preview en WhatsApp/Discord)
- CDN real en edge
- `_redirects` file: `/* /index.html 200`

Migración = cero código, solo conectar Cloudflare Pages al repo.

### Builds anónimos vs guardados

```
/builder?b=BASE64      ← sin cuenta (backward compatible con links viejos)
/builds/mi-panda-pvp   ← guardado en DB, cuenta requerida
```

### Visibilidad: 3 estados (no boolean)

| Valor | Quién lo ve | Aparece en Explore |
|---|---|---|
| `private` | Solo el dueño | No |
| `unlisted` | Cualquiera con el link | No |
| `public` | Todos | Sí |

`unlisted` es crítico para "compartir sin publicar". Un `is_public boolean` no lo permite.

### Snapshot JSONB

- `builds.snapshot` (JSONB) → carga completa de un build en 1 query sin JOINs; es la única fuente del build (ítems, características, runas, transformaciones)
- "¿Qué builds usan el Gelano?" se resuelve con una consulta de contención sobre el JSONB (`snapshot->'e' @> '[id]'`), sin tablas aparte

Las antiguas tablas normalizadas `build_items` / `build_characteristics` / `build_runes` nunca se llegaron a sincronizar desde la app y se eliminaron (0.3.110, ver la migración "comunidad").

### Contadores desnormalizados

`like_count`, `bookmark_count`, `comment_count`, `avg_rating`, `rating_count`, `followers_count`, `following_count`, `builds_count` — todos mantenidos por triggers. `rating_score` es una columna generada (promedio bayesiano `(avg_rating × rating_count + 15) / (rating_count + 5)`, 0 sin votos) que ordena «Mejor valoradas».

**Por qué:** `ORDER BY like_count DESC` en Explore sobre 10K builds es O(log n) con índice. Un `COUNT(*)` con JOIN sería O(n) en cada request.

**Trade-off:** riesgo de drift si un trigger falla. Aceptable en este escala; se puede reconciliar con un cron si fuera necesario.

### View count con deduplicación

Incrementar `view_count` en cada request genera write contention en builds populares. Solución: RPC `record_view()` que verifica si el mismo user/IP ya vio el build en la última hora antes de incrementar.

### Slug + redirects

- `slug` = URL amigable auto-generada desde el nombre (`wembie-panda-pvp-200`)
- `slug_redirects` = tabla de slugs históricos → si el user renombra, links viejos hacen redirect 301
- Slug garantiza unicidad contra `builds.slug` Y `slug_redirects.old_slug` para evitar colisiones

---

## 2. Diagrama de entidades

### Núcleo — builds y estructura

```mermaid
erDiagram
    profiles {
        uuid id PK
        text username UK
        text display_name
        user_role role
        uuid pinned_build_id FK
        int followers_count
        int following_count
        int builds_count
        jsonb settings
    }

    builds {
        uuid id PK
        uuid user_id FK
        text name
        text slug UK
        text game_version
        text class_slug
        text gender
        smallint level
        build_visibility visibility
        boolean is_featured
        jsonb snapshot
        int like_count
        int bookmark_count
        int comment_count
        int view_count
        numeric avg_rating
        int rating_count
        uuid fork_of FK
        tsvector search_vector
    }

    build_snapshots {
        uuid id PK
        uuid build_id FK
        jsonb snapshot
        text label
        timestamptz created_at
    }

    slug_redirects {
        text old_slug PK
        uuid build_id FK
        timestamptz created_at
    }

    tags {
        int id PK
        text name UK
        text category
    }

    build_tags {
        uuid build_id PK-FK
        int tag_id PK-FK
    }

    profiles ||--o{ builds : "crea"
    profiles }o--o| builds : "pinea"
    builds   }o--o| builds : "fork de"
    builds ||--o{ build_snapshots : ""
    builds ||--o{ slug_redirects : ""
    builds ||--o{ build_tags : ""
    tags   ||--o{ build_tags : ""
```

### Social — interacciones y comunidad

```mermaid
erDiagram
    profiles {
        uuid id PK
        text username UK
        user_role role
    }

    builds {
        uuid id PK
        text slug UK
        build_visibility visibility
    }

    build_likes {
        uuid user_id PK-FK
        uuid build_id PK-FK
        timestamptz created_at
    }

    build_ratings {
        uuid user_id PK-FK
        uuid build_id PK-FK
        smallint rating
    }

    build_bookmarks {
        uuid user_id PK-FK
        uuid build_id PK-FK
        timestamptz created_at
    }

    build_view_events {
        uuid build_id FK
        uuid user_id
        text ip_hash
        timestamptz viewed_at
    }

    build_comments {
        uuid id PK
        uuid build_id FK
        uuid user_id FK
        uuid parent_id FK
        text content
        int like_count
        timestamptz deleted_at
    }

    comment_likes {
        uuid user_id PK-FK
        uuid comment_id PK-FK
    }

    follows {
        uuid follower_id PK-FK
        uuid following_id PK-FK
        timestamptz created_at
    }

    notifications {
        uuid id PK
        uuid user_id FK
        notification_type type
        uuid actor_id FK
        uuid build_id FK
        uuid comment_id FK
        boolean read
    }

    collections {
        uuid id PK
        uuid user_id FK
        text name
        boolean is_public
    }

    collection_builds {
        uuid collection_id PK-FK
        uuid build_id PK-FK
        smallint position
    }

    build_reports {
        uuid id PK
        uuid reporter_id FK
        uuid build_id FK
        report_reason reason
        text detail
        report_status status
        uuid reviewed_by FK
    }

    profiles ||--o{ build_likes     : "da ❤️"
    profiles ||--o{ build_ratings   : "califica ⭐"
    profiles ||--o{ build_bookmarks : "guarda 🔖"
    profiles ||--o{ build_comments  : "escribe 💬"
    profiles ||--o{ build_reports   : "reporta 🚩"
    profiles ||--o{ follows         : "sigue →"
    profiles ||--o{ follows         : "← seguido por"
    profiles ||--o{ notifications   : "recibe 🔔"
    profiles ||--o{ collections     : "crea 📁"

    builds ||--o{ build_likes       : ""
    builds ||--o{ build_ratings     : ""
    builds ||--o{ build_bookmarks   : ""
    builds ||--o{ build_view_events : ""
    builds ||--o{ build_comments    : ""
    builds ||--o{ build_reports     : ""
    builds ||--o{ collection_builds : ""
    builds ||--o{ notifications     : ""

    build_comments ||--o{ comment_likes  : ""
    build_comments ||--o{ build_comments : "reply"
    build_comments ||--o{ notifications  : ""

    collections ||--o{ collection_builds : ""
```

### Vista rápida — árbol de relaciones

```
auth.users (Supabase Auth)
  └─► profiles ──────────────────────────────────────────────────┐
        │                                                         │
        ├──► follows (follower ↔ following)          pinned_build │
        ├──► notifications                                        │
        ├──► collections ──► collection_builds ──────────────► builds
        │                                                         │
        └──► builds ◄─────────────────────── fork_of (self-ref) ─┘
               │
               ├── build_tags ──────► tags (seeded)
               ├── build_snapshots     historial con label
               ├── slug_redirects      redirect 301 al renombrar
               │
               ├── build_likes         ❤️  trigger → like_count
               ├── build_ratings       ⭐  trigger → avg_rating / rating_count
               ├── build_bookmarks     🔖  trigger → bookmark_count
               ├── build_view_events   👁  RPC deduplicado 1h
               │
               ├── build_comments ──► comment_likes
               │     soft-delete · parent_id (1 nivel) · trigger → comment_count
               │
               └── build_reports       🚩  reason enum · status workflow
```

---

## 3. Descripción de cada tabla

### `profiles`
Extiende `auth.users` de Supabase. Se crea automáticamente al registrarse (trigger).

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | = auth.users.id |
| `username` | text UNIQUE | Regex `^[a-z0-9_-]{3,30}$` |
| `display_name` | text | Nombre visible (puede tener mayúsculas/espacios) |
| `bio` | text | Descripción del perfil |
| `avatar_url` | text | URL de imagen de perfil |
| `banner_url` | text | URL del banner del perfil |
| `role` | enum | `user` / `moderator` / `admin` |
| `pinned_build_id` | uuid FK | FK circular, añadida post-creación |
| `followers_count` | int | Trigger-sync desde `follows` |
| `following_count` | int | Trigger-sync desde `follows` |
| `builds_count` | int | Trigger-sync desde `builds` |
| `active_week` / `active_week_days` | date / smallint | Semana UTC (lunes) y días que entró en ella; solo `bump_login_streak()` |
| `settings` | jsonb | Preferencias: notificaciones, UI, idioma |

---

### `builds`
Entidad principal. Contiene metadatos + snapshot completo.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | Identificador estable, nunca cambia |
| `user_id` | uuid FK | → profiles |
| `name` | text | Nombre del build |
| `description` | text | Descripción libre |
| `slug` | text UNIQUE | URL amigable auto-generada |
| `game_version` | text | Ej: `'3.6.11.15'` — de `public/data/version.json`, sin default (siempre explícito al guardar) |
| `class_slug` | text | Slug de `DOFUS_CLASSES` (`engine/types.ts`), no un breed id — ej. `'sram'`, `'cra'` |
| `gender` | text | `'male'` / `'female'` — portrait de clase (`BuildState.gender`) |
| `level` | smallint | 1-200 CHECK |
| `visibility` | enum | `private` / `unlisted` / `public` |
| `is_featured` | boolean | Destacado por admin |
| `snapshot` | jsonb | Estado completo serializado |
| `like_count` | int | Trigger-sync |
| `bookmark_count` | int | Trigger-sync |
| `comment_count` | int | Trigger-sync |
| `view_count` | int | RPC `record_view()` |
| `avg_rating` | numeric(3,2) | Trigger-sync |
| `rating_count` | int | Trigger-sync |
| `fork_of` | uuid FK self | Build origen si es fork |
| `search_vector` | tsvector GENERATED | Full-text sobre name+description, con la puntuación ASCII como espacios |
| `first_published_at` | timestamptz | Primera vez que fue pública; NULL si nunca lo fue. La fija el trigger, no cambia |

**Formato de `snapshot`** (espejo de `BuildSnapshot` en `codec.ts` — ver esa fuente para el formato compacto real que viaja en la URL; esta es la forma expandida que conviene guardar en JSONB):
```json
{
  "gender":           "male",
  "equipped":         { "hat": 12345, "ring1": 67890 },
  "characteristics":  { "vitality": 300, "strength": 100 },
  "scrolls":          { "vitality": true, "strength": false },
  "runes":            { "hat": { "Vitality": 100 } },
  "forjamagoNames":   { "hat": "Sombrero épico" },
  "weaponTransforms": { "weapon": { "element": "fire", "ratio": 85 } }
}
```

---

### `build_comments`
Comentarios con un nivel de replies. Soft-delete para preservar contexto.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `build_id` | uuid FK | |
| `user_id` | uuid FK | |
| `parent_id` | uuid FK self | NULL = top-level, NOT NULL = reply |
| `content` | text | CHECK 1-2000 chars |
| `like_count` | int | Trigger-sync |
| `deleted_at` | timestamptz | NULL = activo; NOT NULL = soft-deleted |

**Nota:** Solo 1 nivel de anidado (comentario → reply). No hay reply-de-reply. Suficiente para el caso de uso sin complejidad de `ltree`.

---

### `build_reports`
Denuncias con workflow de moderación.

| Columna | Tipo | Notas |
|---|---|---|
| `reason` | enum | `spam / incorrect_data / inappropriate / other` |
| `status` | enum | `pending → reviewed → actioned / dismissed` |
| `reviewed_by` | uuid FK | Moderador que lo revisó |
| `reviewed_at` | timestamptz | Cuándo fue revisado |

---

### `notifications`
Feed de notificaciones por usuario.

| `type` | Cuándo se dispara |
|---|---|
| `build_liked` | Alguien da like al build |
| `build_commented` | Alguien comenta |
| `build_rated` | Alguien califica |
| `build_forked` | Alguien hace fork |
| `comment_liked` | Alguien da like al comentario |
| `comment_replied` | Alguien responde comentario |
| `new_follower` | Alguien empieza a seguir |

**Nota:** Las notificaciones NO se crean automáticamente con triggers SQL — se crean desde la app o Supabase Edge Functions para evitar exceso de complejidad en la DB.

---

## 4. SQL completo

```sql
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

create table build_tags (
  build_id  uuid references builds(id) on delete cascade,
  tag_id    int  references tags(id)   on delete cascade,
  primary key (build_id, tag_id)
);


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


-- ═══════════════════════════════════════════════════════════════
-- SLUG REDIRECTS
-- ═══════════════════════════════════════════════════════════════

create table slug_redirects (
  old_slug   text primary key,
  build_id   uuid not null references builds(id) on delete cascade,
  created_at timestamptz default now()
);


-- ═══════════════════════════════════════════════════════════════
-- SOCIAL: LIKES, RATINGS, BOOKMARKS
-- ═══════════════════════════════════════════════════════════════

create table build_likes (
  user_id    uuid references profiles(id) on delete cascade,
  build_id   uuid references builds(id)  on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, build_id)
);

create table build_ratings (
  user_id    uuid references profiles(id) on delete cascade,
  build_id   uuid references builds(id)  on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  primary key (user_id, build_id)
);

create table build_bookmarks (
  user_id    uuid references profiles(id) on delete cascade,
  build_id   uuid references builds(id)  on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, build_id)
);


-- ═══════════════════════════════════════════════════════════════
-- VIEWS
-- ═══════════════════════════════════════════════════════════════

create table build_view_events (
  build_id   uuid references builds(id) on delete cascade,
  user_id    uuid,
  ip_hash    text,
  viewed_at  timestamptz default now()
);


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

create table comment_likes (
  user_id    uuid references profiles(id) on delete cascade,
  comment_id uuid references build_comments(id) on delete cascade,
  primary key (user_id, comment_id)
);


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

create table collection_builds (
  collection_id  uuid references collections(id) on delete cascade,
  build_id       uuid references builds(id)      on delete cascade,
  position       smallint not null default 0,
  added_at       timestamptz default now(),
  primary key (collection_id, build_id)
);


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
```

---

## 4b. Storage: bucket de avatares

`profiles.avatar_url` se llena solo con URLs de este bucket — el front nunca
deja pegar una URL externa arbitraria (evita que alguien meta un tracking
pixel o cualquier dominio ajeno como su avatar). Un archivo, tipo/tamaño
validados client-side (`image/png|jpeg|webp`, ≤2MB, sin SVG — un SVG puede
llevar `<script>`/handlers embebidos).

Ruta de cada archivo: `{user_id}/avatar.{ext}` — el primer segmento del path
es el uid, así las políticas de `storage.objects` solo dejan a cada quien
tocar su propio archivo.

```sql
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
```

---

## 5. Índices y por qué

```sql
-- ── Explore (queries de listado con filtros + ordenamiento) ──────────
-- Filtrar por clase + ordenar por cada métrica de popularidad
create index idx_builds_explore_rating   on builds(class_slug, avg_rating desc)  where visibility = 'public';
create index idx_builds_explore_likes    on builds(class_slug, like_count desc)  where visibility = 'public';
create index idx_builds_explore_recent   on builds(class_slug, created_at desc)  where visibility = 'public';
create index idx_builds_explore_views    on builds(class_slug, view_count desc)  where visibility = 'public';
-- Filtrar por nivel (builds nivel 200, builds leveling, etc.)
create index idx_builds_level            on builds(level) where visibility = 'public';
-- Builds destacados por admin
create index idx_builds_featured         on builds(is_featured, avg_rating desc) where visibility = 'public';
-- Búsqueda full-text sobre nombre + descripción
create index idx_builds_search           on builds using gin(search_vector) where visibility = 'public';
-- Builds del usuario (Mi perfil)
create index idx_builds_user             on builds(user_id, updated_at desc);
-- Lookup por slug (URL → build)
create index idx_builds_slug             on builds(slug) where slug is not null;
-- Forks de un build
create index idx_builds_fork             on builds(fork_of) where fork_of is not null;

-- ── Items ───────────────────────────────────────────────────────────
-- "¿Qué builds usan el Gelano?" → rápido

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
```

---

## 6. Row Level Security

```sql
-- Habilitar en todas las tablas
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
-- SEGURIDAD: el usuario solo puede editar sus campos editables.
-- role, followers_count, following_count, builds_count son solo para
-- service role (admins vía backend) o triggers. Un trigger BEFORE UPDATE
-- los protege contra escritura directa del cliente.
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
-- SEGURIDAD: with check evita que el usuario se auto-feature (is_featured solo
-- lo puede cambiar service role / admin desde backend).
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
```

---

## 6b. Grants

RLS solo decide qué **filas** puede tocar un rol — antes de eso, Postgres
exige un GRANT plano para que el rol pueda siquiera intentar la operación
sobre la tabla. Supabase normalmente configura esto solo al crear el
proyecto; si falta, cualquier query devuelve `403 permission denied for
table X` (código `42501`) sin importar que las policies estén bien.

Amplio a propósito — RLS sigue siendo la barrera real (ej: `authenticated`
recibe UPDATE de toda la tabla `build_reports`, pero la policy "reports
admin update" igual bloquea el update de alguien que no sea admin).

```sql
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;
revoke all on table public.game_classes from anon, authenticated;
grant select on table public.game_classes to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;
```

---

## 7. Funciones y triggers

```sql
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
create function handle_new_user()
returns trigger language plpgsql security definer as $$
declare
  base_username text;
  candidate     text;
  suffix        int := 0;
begin
  -- Limpiar parte local del email a formato válido
  base_username := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-z0-9_-]', '_', 'gi'));
  base_username := left(base_username, 25);
  -- Resolver colisiones (ej: dos usuarios con mismo email prefix)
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
-- Evita que un cliente autenticado eleve su propio role o
-- manipule contadores desnormalizados directamente.
-- Los admins usan service role key (bypass RLS) para cambiar roles.
create function protect_profile_system_fields()
returns trigger language plpgsql security definer as $$
begin
  -- Solo service role (role = 'service_role' en JWT) puede cambiar estos campos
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
-- security definer on every sync_* below (except sync_builds_count, which
-- only ever updates the actor's own profile) — these UPDATE builds/profiles/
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
create function sync_builds_count() returns trigger language plpgsql as $
begin
  if TG_OP = 'INSERT' then
    update profiles set builds_count = builds_count + 1 where id = NEW.user_id;
  else
    update profiles set builds_count = builds_count - 1 where id = OLD.user_id;
  end if;
  return null;
end; $;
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
```

---

## 8. Casos de uso — queries clave

```sql
-- Explore: builds públicos de una clase, ordenados por rating
select b.*, p.username, p.avatar_url
from builds b
join profiles p on p.id = b.user_id
where b.visibility = 'public'
  and b.class_slug = 'pandawa'
  and b.level between 180 and 200
order by b.avg_rating desc, b.rating_count desc
limit 20 offset 0;

-- Búsqueda full-text
select * from builds
where visibility = 'public'
  and search_vector @@ plainto_tsquery('simple', 'panda critico pvp')
order by ts_rank(search_vector, plainto_tsquery('simple', 'panda critico pvp')) desc;

-- ¿Qué builds usan el Gelano (item_id=8023)? snapshot.e = ids por slot
select b.id, b.name, b.slug, b.class_slug, b.avg_rating
from builds b
where b.snapshot->'e' @> '[8023]'::jsonb and b.visibility = 'public'
order by b.avg_rating desc;

-- Perfil de usuario: sus builds públicos
select * from builds
where user_id = $1 and visibility = 'public'
order by updated_at desc;

-- Build por slug (con redirect si cambió)
select * from builds where slug = $1
union all
select b.* from builds b
join slug_redirects sr on sr.build_id = b.id
where sr.old_slug = $1;

-- Notificaciones no leídas del usuario
select n.*, p.username as actor_username, p.avatar_url as actor_avatar
from notifications n
left join profiles p on p.id = n.actor_id
where n.user_id = $1 and n.read = false
order by n.created_at desc
limit 20;

-- Comentarios de un build (con replies)
select c.*, p.username, p.avatar_url
from build_comments c
join profiles p on p.id = c.user_id
where c.build_id = $1 and c.parent_id is null and c.deleted_at is null
order by c.created_at asc;

-- ¿El usuario actual dio like/rating/bookmark a este build?
select
  exists(select 1 from build_likes     where user_id=$1 and build_id=$2) as liked,
  exists(select 1 from build_bookmarks where user_id=$1 and build_id=$2) as bookmarked,
  (select rating from build_ratings    where user_id=$1 and build_id=$2) as my_rating;
```

---

## 9. Casos de borde validados

| Caso | Cómo se maneja |
|---|---|
| User borra su cuenta | `on delete cascade` en profiles → borra builds, likes, etc. |
| Build borrado con likes/comments | Cascade borra todo. `notifications` también (cascade en build_id) |
| User se deslogea y vuelve con otro email | Supabase crea nuevo `auth.users` → nuevo profile. Builds del email viejo se pierden (esperado) |
| Slug colisión al renombrar | `generate_slug()` itera sufijos hasta encontrar libre, comprueba también en `slug_redirects` |
| Slug del nuevo build = slug viejo del mismo build | `on conflict (old_slug) do nothing` en insert de redirects |
| Profile pinea un build que luego borra | `on delete set null` en `pinned_build_id` |
| Alguien intenta hacer follow a sí mismo | `check (follower_id != following_id)` en `follows` |
| Rating fuera de rango | `check (rating between 1 and 5)` |
| Characteristic negativa | `check (vitality >= 0)` etc. |
| weapon_transform valor inválido | `check (weapon_transform in ('earth','fire','water','air'))` |
| weapon_transform sin su ratio (o viceversa) | `constraint weapon_transform_pair check ((weapon_transform is null) = (weapon_transform_ratio is null))` |
| class_slug inválido | `check (class_slug in (...19 slugs de DOFUS_CLASSES...))` |
| Username con caracteres raros | `check (username ~ '^[a-z0-9_-]{3,30}$')` |
| Vista duplicada por el mismo user | `record_view()` verifica ventana de 1 hora antes de incrementar |
| Contador drift si trigger falla | Tolerable a esta escala. Query de reconciliación: `update builds set like_count = (select count(*) from build_likes where build_id = id)` |
| Build unlisted aparece en Explore | Explore siempre filtra `visibility = 'public'` en app. RLS permite SELECT de unlisted (para quien tiene el link) pero la query de Explore no los devuelve |
| Moderador necesita ver reports | `role = 'moderator'` o `'admin'` en profiles; UI admin filtra `build_reports where status = 'pending'` |
| Build con slug que es un redirect viejo de otro build | `generate_slug()` comprueba `slug_redirects` también → nunca asigna ese slug |
| Parche de Dofus cambia stats de ítems | `game_version` en build indica para qué parche fue hecho. App puede mostrar warning si `game_version != current_version` |
| Nivel máximo sube de 200 | `check (level between 1 and 200)` requiere migración. Aceptable — es un cambio de juego que requiere revisión de lógica igual |

---

## 10. Tags semilla

```sql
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
```

---

## 11. Roadmap de la DB

| M# | Feature | Estado |
|---|---|---|
| — | Schema diseñado y documentado | ✅ Hecho |
| M47 | Auth — registro/login/perfil | ⬜ Pendiente |
| M48 | Cloud builds — guardar/cargar desde Supabase | ⬜ Pendiente |
| M49 | Landing page | ⬜ Pendiente |
| M50 | Explore — galería pública con filtros | ⬜ Pendiente |
| M51 | Build page pública — likes, rating, bookmarks | ⬜ Pendiente |
| M52 | Comments — hilo por build | ⬜ Pendiente |
| M53 | Perfiles públicos | ⬜ Pendiente |
| M54 | Collections | ⬜ Pendiente |
| M55 | Follows + Notifications | ⬜ Pendiente |
| M56 | Panel de moderación | ⬜ Pendiente |

---

---

## 12. Notas de seguridad

> Este archivo es público. **Nunca** poner aquí: API keys, JWT secrets,
> database passwords, connection strings, ni ninguna credencial.
> Las credenciales van en `.env` local y en los secrets de GitHub/Cloudflare.

### Vulnerabilidades auditadas y estado

| # | Vulnerabilidad | Severidad | Estado |
|---|---|---|---|
| 1 | Usuario eleva su `role` a admin vía UPDATE directo | 🔴 Crítico | ✅ Corregido — trigger `protect_profile_system_fields` + service role check |
| 2 | Usuario se auto-featuera (`is_featured = true`) | 🔴 Crítico | ✅ Corregido — `with check (is_featured = OLD.is_featured)` en policy de builds |
| 3 | `handle_new_user()` falla si username ya existe | 🔴 Crítico | ✅ Corregido — loop con sufijos numéricos hasta encontrar username libre |
| 4 | Admins no pueden leer `build_reports` | 🟡 Importante | ✅ Corregido — policy `reports admin read` con check de role |
| 5 | `tags` sin política write para moderadores | 🟡 Importante | ✅ Corregido — policy `tags admin write` |
| 6 | `build_reports.detail` sin límite de longitud | 🟠 Menor | ✅ Corregido — CHECK <= 500 chars |
| 7 | `record_view()` acepta `ip_hash` del cliente | 🟠 Menor | ⚠️ Aceptado — view inflation posible; deduplicación 1h es best-effort. view_count es métrica de engagement, no crítica |
| 8 | `build_view_events` crece sin límite | 🟠 Menor | ⚠️ Aceptado para MVP — limpiar eventos > 30 días con Edge Function scheduled |

### Qué NO va en la DB pública

- API keys de Supabase (`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- JWT secret
- Connection strings de Postgres (`postgresql://...`)
- Credenciales de OAuth providers (GitHub, Google client secret)

### Roles y permisos por actor

| Actor | Clave usada | Puede hacer |
|---|---|---|
| Cliente anónimo | `anon key` | Leer builds públicos/unlisted, leer perfiles, registrarse |
| Cliente autenticado | `anon key` + JWT | Todo lo anterior + CRUD de sus builds, likes, ratings, bookmarks, comments |
| Moderador | `anon key` + JWT (role=moderator) | Todo lo anterior + leer/actualizar reports, gestionar tags |
| Admin | `anon key` + JWT (role=admin) | Todo lo anterior + cambiar roles, feature builds |
| Backend/Edge Function | `service_role key` | Bypass RLS completo — SOLO en servidor, nunca exponer al cliente |

### Cambio de role (admin → user, user → moderator)

**Nunca desde el cliente.** Solo desde Supabase Dashboard o una Edge Function con `service_role key`:

```sql
-- Ejecutar en Supabase SQL Editor o desde Edge Function con service role
update profiles set role = 'moderator' where username = 'wembie';
```

El trigger `protect_profile_system_fields` verifica que la sesión sea `service_role` antes de permitir el cambio.

*Generado: 2026-09-01, validado y corregido: 2026-09-30 — No editar manualmente sin actualizar el SQL en Supabase*

### Migración manual — registro de usos de La Forjadora (2026-10-15)

Correr en el SQL Editor de Supabase (la base ya existente no se recrea
desde `schema.sql`). Es idempotente y sirve tanto si nunca se corrió la
versión anterior (solo forjas terminadas, `record_forge_run`) como si sí:
las filas viejas quedan como forjas terminadas.

```sql
begin;
-- ── La Forjadora: registro de usos ──────────────────────────────────
-- Una fila por cada vez que se enciende la forja (start_forge_run). Si llega
-- a "Piezas forjadas", la misma fila se marca terminada (finish_forge_run);
-- las apagadas a mitad quedan con finished = false. Sin IP ni datos del
-- encargo: solo el usuario si tenía sesión y un resumen para estadísticas
-- (intensidad, runas, cuántos mínimos, si se cumplieron, duración). RLS sin
-- políticas: nadie lee ni escribe la tabla directo, solo a través de las
-- funciones security definer de abajo.
create table if not exists forge_runs (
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
-- Tabla de la versión anterior: sus filas eran forjas terminadas.
alter table forge_runs add column if not exists finished boolean not null default true;
alter table forge_runs alter column finished set default false;
alter table forge_runs alter column all_met drop not null;
alter table forge_runs alter column seconds drop not null;
alter table forge_runs enable row level security;
create index if not exists forge_runs_created_at_idx on forge_runs (created_at);
create index if not exists forge_runs_user_idx on forge_runs (user_id, created_at);

drop function if exists record_forge_run(text, boolean, int, boolean, int);
create or replace function start_forge_run(p_intensity text, p_transcendence boolean, p_requirements int)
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

create or replace function finish_forge_run(p_id bigint, p_all_met boolean, p_seconds int)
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

-- Cambia el tipo de retorno (columna nueva): "or replace" no alcanza, hay que recrearla.
drop function if exists get_community_stats();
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
commit;
```


## 13. Custom ranks

Custom ranks are separate from `profiles.role`. Apply `20261018_custom_ranks.sql` if the database does not have custom ranks yet, then apply `20261018130000_custom_rank_customization.sql`, `20261018140000_expand_custom_rank_catalog.sql`, and `20261018150000_add_custom_rank_premium_finishes.sql`. The migrations add free-form hex colors, 140 rank icons, 76 badge finishes, and an unlimited saved-build benefit enforced by the database trigger.

For an existing database that already has custom ranks, apply any missing migrations in order, ending with `supabase/migrations/20261018150000_add_custom_rank_premium_finishes.sql`. For a fresh database, `supabase/schema.sql` already contains the current catalog. Migration files: `supabase/migrations/20261018_custom_ranks.sql`, `supabase/migrations/20261018130000_custom_rank_customization.sql`, `supabase/migrations/20261018140000_expand_custom_rank_catalog.sql`, and `supabase/migrations/20261018150000_add_custom_rank_premium_finishes.sql`.

### SQL de implementación

```sql
create table if not exists public.custom_rank_definitions (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  name         text not null check (char_length(btrim(name)) between 1 and 40),
  description  text not null default '' check (char_length(description) <= 180),
  icon         text not null check (icon in (
    'anvil', 'award', 'axe', 'badge_check', 'badge_plus', 'bird', 'book_open',
    'bug', 'castle', 'cat', 'circle_star', 'clover', 'code', 'compass', 'crown',
    'dna', 'feather', 'flame', 'flame_kindling', 'flower', 'gamepad', 'gem',
    'globe', 'hammer', 'handshake', 'headphones', 'heart', 'heart_handshake',
    'heart_pulse', 'landmark', 'leaf', 'medal', 'moon', 'mountain', 'music',
    'orbit', 'palette', 'piggy_bank', 'rabbit', 'rocket', 'scroll', 'shield',
    'shield_check', 'sparkles', 'star', 'sun', 'sword', 'swords', 'target',
    'trophy', 'users', 'wand', 'wrench', 'zap'
  )),
  color        text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_public    boolean not null default true,
  is_active    boolean not null default true,
  sort_order   smallint not null default 100 check (sort_order between 0 and 999),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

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
as $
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
$;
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
```

### Migración manual — comunidad: colecciones, notificaciones y reportes (0.3.110)

Correr una vez en el SQL Editor de Supabase. Es idempotente: se puede correr
más de una vez. Hasta que se corra: agregar builds a una colección falla con
un aviso, los comentarios no se pueden reportar, las acciones de moderación no
aplican y la campanita no recibe avisos. El resto de la app funciona igual.

```sql
begin;

-- M56: el dueño de una colección puede agregar/quitar builds
drop policy if exists "col_builds write" on collection_builds;
create policy "col_builds write" on collection_builds for all
  using (exists (select 1 from collections where id = collection_id and auth.uid() = user_id))
  with check (exists (select 1 from collections where id = collection_id and auth.uid() = user_id));

-- M58: reportes de comentarios + acciones de moderación
create table if not exists comment_reports (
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
alter table comment_reports enable row level security;
create index if not exists idx_comment_reports_pending on comment_reports(status) where status = 'pending';
grant select, insert, update on comment_reports to authenticated;

drop policy if exists "creports insert" on comment_reports;
create policy "creports insert" on comment_reports for insert
  with check (auth.uid() = reporter_id);
drop policy if exists "creports mod read" on comment_reports;
create policy "creports mod read" on comment_reports for select
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));
drop policy if exists "creports mod update" on comment_reports;
create policy "creports mod update" on comment_reports for update
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));

-- Ocultar / borrar contenido reportado. security definer: el moderador no es
-- dueño del build/comentario, así que las políticas normales no lo dejarían.
create or replace function moderate_content(p_kind text, p_target uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')) then
    raise exception 'not_allowed';
  end if;
  if p_kind = 'build' then
    if p_action = 'hide' then
      update builds set visibility = 'private' where id = p_target;
    elsif p_action = 'delete' then
      delete from builds where id = p_target;
    end if;
  elsif p_kind = 'comment' and p_action in ('hide', 'delete') then
    update build_comments set deleted_at = now() where id = p_target and deleted_at is null;
  end if;
end; $$;
revoke all on function moderate_content(text, uuid, text) from public;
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
revoke all on function push_notification(uuid, notification_type, uuid, uuid, uuid) from public;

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

-- Chore: tablas legacy sin uso (build_items / build_characteristics /
-- build_runes). Todo el build vive en builds.snapshot (jsonb) desde hace
-- mucho; nada en la app, el Worker ni las funciones SQL las lee o escribe.
-- IRREVERSIBLE: borra las tablas y cualquier fila que tuvieran (al revisarlas
-- estaban vacías). Si se quiere conservar algo, hacer un backup antes.
drop table if exists build_runes;
drop table if exists build_characteristics;
drop table if exists build_items;

commit;
```

### Migración manual — correcciones de seguridad y moderación (0.3.112)

También en `supabase/migrations/20261019200000_social_security_fixes.sql`. Correr
una vez en el SQL Editor (idempotente), después de la migración "comunidad":

- `push_notification` deja de poder llamarse desde la API (solo la usan los triggers).
- "Ocultar" de moderación marca `builds.moderation_hidden`: el dueño no puede
  volver a hacerlo público y los moderadores lo siguen viendo.
- Ocultar un comentario descuenta `builds.comment_count`.

```sql
begin;

-- push_notification is only meant to be called from the notification
-- triggers. Supabase grants EXECUTE on new functions to anon/authenticated
-- directly, so revoking from public alone would let any signed-in user
-- create notifications for anyone, impersonating any actor.
revoke all on function push_notification(uuid, notification_type, uuid, uuid, uuid) from public, anon, authenticated;

-- Moderation "hide" must stick: the owner can't make a hidden build public
-- again, and moderators can still read it (to review further reports).
alter table builds add column if not exists moderation_hidden boolean not null default false;

drop policy if exists "builds mod read" on builds;
create policy "builds mod read" on builds for select
  using (exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin')));

drop policy if exists "builds update" on builds;
create policy "builds update" on builds for update
  using (auth.uid() = user_id)
  -- Aliased subqueries on purpose (see schema.sql): the owner can't change
  -- is_featured or moderation_hidden, nor un-private a hidden build.
  with check (
    auth.uid() = user_id
    and is_featured = (select b.is_featured from builds b where b.id = builds.id)
    and moderation_hidden = (select b.moderation_hidden from builds b where b.id = builds.id)
    and (not moderation_hidden or visibility = 'private')
  );

-- Hide sets the flag; hiding a comment also lowers the build's comment_count
-- (sync_comment_count only reacts to INSERT/DELETE, not to a soft delete).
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

commit;
```

### Migración manual — notificaciones en vivo (0.3.112)

También en `supabase/migrations/20261019210000_notifications_realtime.sql`.
Publica `notifications` en Supabase Realtime para que la campanita reciba
los avisos al instante (sin esto, igual llegan, pero por consulta cada 2 min).
Idempotente.

```sql
-- 0.3.112 — deliver notifications live: publish the notifications table to
-- Supabase Realtime. The bell subscribes to INSERTs filtered by user_id;
-- Realtime still applies the table's RLS ("notif own"), so each user only
-- receives their own rows. Idempotent.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
```

### Migración manual — notificaciones por Broadcast (0.3.123)

También en `supabase/migrations/20261022000000_notifications_broadcast.sql`.
Reemplaza la de 0.3.112: la campanita deja de usar Postgres Changes (que hace
que Realtime consulte `realtime.list_changes()` en bucle, ~68% del tiempo de la
DB en el plan Free) y pasa a un canal Broadcast privado `notifications:<uid>`
alimentado por un trigger. Quita `notifications` de la publicación
`supabase_realtime`. Idempotente.

Opcional en el dashboard: Realtime → Settings → desactivar "Allow public access"
(la app solo usa canales privados).

```sql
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

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime drop table public.notifications;
  end if;
end $$;
```

### Migración manual — rendimiento: updated_at, índices y RLS (0.3.123)

También en `supabase/migrations/20261022010000_perf_indexes_rls.sql`.
`builds.updated_at` solo cambia con el contenido (antes cada vista/like/valoración
lo movía y rompía la caché de la imagen OG), índices para Explorar sin filtro de
clase, historial, valoraciones y llaves foráneas, se borran 2 índices duplicados,
y todas las políticas de `public` pasan a evaluar `auth.uid()` /
`is_moderator()` / `requested_build_id()` una vez por consulta (se reescriben
tal como están en la base, así que respeta cambios posteriores). Idempotente.

```sql
-- 0.3.123 — performance pass (M140): content-only builds.updated_at, the
-- indexes the app's queries and FK cascades were missing, and RLS that
-- evaluates auth.uid() / is_moderator() / requested_build_id() once per
-- query instead of once per row. Idempotent.

-- 1. builds.updated_at moved on every view, like, rating and comment (the
--    counter triggers UPDATE builds), and the Worker uses it as the OG
--    image ?v= — so each view re-rendered the preview image and busted
--    Discord/WhatsApp caches. Only content changes count now.
create or replace function public.touch_build_updated_at() returns trigger
language plpgsql set search_path = '' as $
begin
  if (NEW.name, NEW.description, NEW.slug, NEW.game_version, NEW.class_slug, NEW.gender, NEW.level, NEW.visibility, NEW.snapshot)
     is distinct from
     (OLD.name, OLD.description, OLD.slug, OLD.game_version, OLD.class_slug, OLD.gender, OLD.level, OLD.visibility, OLD.snapshot) then
    NEW.updated_at = now();
  end if;
  return NEW;
end; $;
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
do $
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
end $;
```

### Migración manual — rendimiento: trabajo del cliente al servidor (0.3.123)

También en `supabase/migrations/20261022020000_perf_server_side.sql`.
**Correrla antes de desplegar 0.3.123**: el cliente nuevo ya no archiva versiones
por su cuenta (el viejo sigue funcionando encima: ve la versión ya archivada y no
duplica). Historial de versiones por trigger (1 request por guardado en vez de
5–6), vistas anónimas deduplicadas por un hash diario de IP + user agent (nunca
se guarda ninguno de los dos) con poda de eventos de más de 1 h, estadísticas de
la comunidad cacheadas 5 min, y dos RPC que juntan las consultas del usuario en
el detalle de un build y las del perfil público. Idempotente.

```sql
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
language plpgsql security definer set search_path = public as $
begin
  begin
    if not exists (
      select 1 from (
        select snapshot from build_snapshots where build_id = OLD.id order by created_at desc, id limit 1
      ) newest where newest.snapshot = OLD.snapshot
    ) then
      insert into build_snapshots (build_id, snapshot, label) values (OLD.id, OLD.snapshot, OLD.name);
      delete from build_snapshots where id in (
        select id from build_snapshots where build_id = OLD.id order by created_at desc, id offset 20
      );
    end if;
  exception when others then
    -- History is best effort: never fail the save because of it.
    null;
  end;
  return null;
end; $;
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
returns void language plpgsql security definer set search_path = public as $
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
end; $;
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
language plpgsql security definer set search_path = public as $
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
end; $;
grant execute on function public.get_community_stats() to anon, authenticated;

-- 4. Build detail: the signed-in viewer's like, bookmark, rating and liked
--    comments in one round trip instead of four. Security invoker: the
--    same RLS as the four separate queries applies.
create or replace function public.get_build_viewer_state(p_build_id uuid)
returns jsonb language sql stable set search_path = public as $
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
$;
revoke all on function public.get_build_viewer_state(uuid) from public, anon;
grant execute on function public.get_build_viewer_state(uuid) to authenticated;

-- 5. Public profile: builds count + likes received, public comment count,
--    and custom rank in one round trip instead of four. Security invoker:
--    the same RLS as the separate queries applies.
create or replace function public.get_public_profile_summary(p_user_id uuid)
returns jsonb language sql stable set search_path = public as $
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
$;
revoke all on function public.get_public_profile_summary(uuid) from public;
grant execute on function public.get_public_profile_summary(uuid) to anon, authenticated;
```

### Migración manual — integridad y permisos (0.3.113)

También en `supabase/migrations/20261020000000_integrity_fixes.sql`. Correr una vez
en el SQL Editor (idempotente):

- Destraba los contadores de seguidores / seguidos / builds del perfil (estaban
  congelados) y los resincroniza.
- Los dueños ya no pueden escribir los contadores de sus builds (likes, rating,
  vistas…); solo las columnas editables.
- Likes, guardados, follows y likes de comentarios no se pueden "mover" con un
  UPDATE; una calificación solo puede cambiar su valor.
- Comentarios: el autor no puede des-ocultar uno moderado; los ocultos y los de
  builds privados ya no se leen por la API.
- `generate_slug` ve todos los slugs (sin choques con builds privados);
  `record_view` usa el usuario real y solo builds visibles.
- `search_path` fijo en todas las funciones security definer.

```sql
-- 0.3.113 — data-integrity and permission fixes found in a review.
-- Idempotent: safe to run more than once.
begin;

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

commit;
```

### Migración manual — actualizar builds (0.3.114)

También en `supabase/migrations/20261020120000_builds_update_recursion.sql`. Correr una vez
en el SQL Editor (idempotente):

- Arregla el error 42P17 "infinite recursion detected in policy for relation builds"
  al actualizar un build (fallaba desde la 0.3.112): la policy de UPDATE ya no
  lee `builds`, y la de lectura de moderadores usa `is_moderator()` en vez de una
  subconsulta.
- `auth.uid()` e `is_moderator()` van envueltos en `(select …)` en las policies de
  `builds`: se evalúan una vez por consulta y no una vez por fila.
- Borra las versiones duplicadas que dejó en el historial cada intento fallido de
  actualizar (la app guardaba la versión antes de actualizar; ya corregido).

```sql
-- 0.3.114 — updating a build failed with 42P17 "infinite recursion detected
-- in policy for relation builds" (every owner update since 0.3.112).
-- Idempotent: safe to run more than once.
begin;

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

commit;
```

### Migración manual — valorar builds (0.3.114)

También en `supabase/migrations/20261020130000_ratings_upsert.sql`. Correr una vez
en el SQL Editor (idempotente):

- Arregla "permission denied for table build_ratings" al valorar un build (desde la
  0.3.113): el upsert necesita UPDATE en `build_id`, `user_id` y `rating`; un trigger
  impide cambiar las dos primeras, así una valoración no se puede mover.

```sql
-- 0.3.114 — rating a build failed with "permission denied for table
-- build_ratings" since 0.3.113.
-- Idempotent: safe to run more than once.
begin;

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

commit;
```

### Migración manual — no listados por link y moderación (0.3.115)

También en `supabase/migrations/20261021000000_unlisted_links_moderation.sql`. Correr una vez
en el SQL Editor (idempotente):

- Un build no listado solo se lee si la petición lo nombra (la app manda su id en la
  cabecera `x-build-id` al abrir el link) o si está en tus guardados / colecciones; la
  API ya no puede listarlos todos. Likes y valoraciones solo los lee su autor, y una
  colección pública solo lista builds que el visitante puede leer.
- Moderación: acción `restore` (build vuelve a no estar oculto, sigue privado; comentario
  visible otra vez) y `set_build_featured()` solo para admins (solo builds públicos).
- Un remix creado privado y publicado después también notifica al autor original.

```sql
-- 0.3.115 — unlisted builds by link only, moderation restore / feature,
-- remix notifications when a remix goes public.
-- Idempotent: safe to run more than once.
begin;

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

commit;
```

### Permisos de la Data API en tablas nuevas (desde 2026-10-30)

Supabase deja de dar automáticamente acceso por la API (supabase-js / PostgREST) a las
tablas nuevas de `public`. Las tablas que ya existen en producción no cambian.

- Toda migración que cree una tabla debe dar sus permisos en el mismo archivo, p. ej.:

  ```sql
  grant select, insert, update, delete on public.mi_tabla to anon, authenticated, service_role;
  ```

  (o más restringido si la tabla lo pide; las políticas RLS siguen decidiendo las filas).
- `supabase/schema.sql` ya lleva el permiso explícito tras cada `create table` (el mismo
  acceso que daba el default, más estrecho en membresías y rangos personalizados) y los
  permisos de secuencias, así que recrear la base desde ese archivo sigue funcionando.
- `src/test/schema.test.ts` falla si una tabla del schema o de una migración no tiene permisos.

### Migración manual — bajar el historial de versiones de 20 a 3 (0.3.142)

También en `supabase/migrations/20261106000000_lower_build_history_limit.sql`.
Parte de la auditoría de consumo/free-tier (`docs/performance/free-tier-capacity-analysis.md`):
`build_snapshots` cuenta contra el límite de 500 MB de la base en el free tier
de Supabase, y la mayoría de builds nunca miran más allá de sus últimos
guardados. El trigger `archive_build_version` ahora poda a 3 versiones por
build en vez de 20 — automático en cada guardado, el usuario nunca tiene que
borrar una versión a mano para que quepa la siguiente. La migración también
purga de una vez las versiones >3 que ya existan (retroactivo, no solo hacia
adelante). `HISTORY_LIMIT` en `src/features/builds/api.ts` baja a 3 junto con
el trigger. Correr una vez.

## Backups

El plan Free de Supabase no deja backups descargables. `.github/workflows/db-backup.yml`
hace cada noche (06:30 UTC, o a mano desde Actions → Database Backup → Run workflow)
un `pg_dump` en formato custom de los esquemas `public`, `auth` y `storage`, comprueba
que el archivo se pueda leer (`pg_restore --list`) y lo sube a `db/db-<fecha>.dump` en el
bucket **privado** de R2 `dofus-forge-backups`. El dump trae emails de las cuentas: nunca
va al repo ni a un artifact de GitHub, que son públicos.

Configuración (una vez):

```sh
npx wrangler r2 bucket create dofus-forge-backups
npx wrangler r2 bucket lifecycle add dofus-forge-backups expire-30d db/ --expire-days 30
```

Secret de GitHub `SUPABASE_DB_URL`: la URI del **Session pooler** (Supabase → Connect →
Session pooler, con la contraseña de la base), porque la conexión directa solo tiene IPv6 y
los runners de GitHub no. `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` son los mismos
que ya usa la sincronización de iconos. Sin `SUPABASE_DB_URL` el workflow no falla:
avisa y no hace nada.

### Restaurar todo en un proyecto nuevo

Siempre en un proyecto de Supabase **nuevo y sin cuentas**, nunca encima del actual. Hace
falta `psql` y `pg_restore` de la misma versión mayor que la base o más nueva, y Node 24.

```sh
npx wrangler r2 object get dofus-forge-backups/db/<archivo>.dump --file backup.dump --remote
pg_restore --list backup.dump | head            # revisar qué trae
export DB_URL='postgresql://...'                # Session pooler del proyecto NUEVO
# schema.sql del commit que estaba en producción el día del backup:
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f supabase/schema.sql
node scripts/restore-backup.ts backup.dump
```

El script carga primero las cuentas (`auth.users` y `auth.identities`) y después todo
`public`, en una sola transacción: si algo falla, o si una tabla no termina con las mismas
filas que el dump, no queda nada a medias. Antes vacía las tablas de `public`, porque
`schema.sql` ya deja filas en los catálogos (clases, etiquetas, cosméticos), y pone
`session_replication_role = replica`, porque el dump no viene ordenado por claves foráneas y
los triggers crearían perfiles vacíos y pondrían en cero los contadores. Se niega a correr si
el proyecto ya tiene cuentas. `pg_restore --disable-triggers` no sirve acá: pide un superusuario
y el rol `postgres` de Supabase no lo es.

Lo que no vuelve con esto:

- Las sesiones abiertas: cada jugador inicia sesión otra vez.
- Las fotos subidas al bucket `avatars`: el dump solo trae sus metadatos, no los archivos, y
  `profiles.avatar_url` sigue apuntando al proyecto viejo.
- La configuración del proyecto (proveedores de login, plantillas de correo, claves): se
  carga a mano, y el sitio necesita la URL y la clave anónima nuevas.

Ensayo: Actions → Database → Run workflow hace un dump de una base local de prueba con las
mismas opciones que el backup, lo restaura con este script en otra vacía y comprueba el
resultado. No toca producción ni usa secrets. **Falta correrlo por primera vez** (2026-12-30):
hasta que pase, tomá este procedimiento como no probado.

### Recuperar una sola tabla

Con `pg_restore --data-only --schema=public --table=<tabla> --file=tabla.sql backup.dump` se
saca el SQL de esa tabla para revisarlo. Cargarlo encima de una tabla que ya tiene filas choca
con las claves existentes: cargalo en una tabla aparte y copiá de ahí lo que falte.


### Migración de versión de creación · 2026-12-03

```sql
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
```


### Inicialización de versiones existentes · 2026-12-03

```sql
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
```


## Cosméticos por evento y marcos seleccionables (revisión local)

Migración aditiva: `20261203030000_cosmetic_event_drops.sql`. No aplicada al servicio alojado durante esta tarea. Aplicar antes de publicar este frontend. Conserva los hitos de racha y las elecciones existentes; `frame_mode` empieza en `auto`.

- `cosmetic_events`: calendario UTC y activación. `cosmetic_items`: catálogo de retratos, banners y marcos con rutas locales permitidas. `cosmetic_event_rewards`: alternativas por tipo (`choice`) o inclusión fija (`included`).
- `cosmetic_claims`: recibo único por cuenta/evento con elecciones JSON y hora del servidor. `user_cosmetics`: inventario permanente por cuenta/artículo. Clientes solo leen su propio recibo/inventario; no pueden escribirlos.
- `claim_cosmetic_event(text,jsonb)`: un artículo por cada tipo con alternativas y todas las inclusiones. Valida IDs/tipos y ventana semiabierta con `clock_timestamp()`; administra carreras con recibo único. Reintentos devuelven el primer recibo incluso tras terminar el evento. No equipa ni modifica el perfil.
- Navidad: 24/12/2026 00:00 UTC inclusive a 25/12/2026 00:00 UTC exclusive. Un retrato entre Kerubim/Evangelyne, un banner entre ambos por separado, marco de acebo común. Un evento distinto puede volver a ofrecer las alternativas.
- `get_cosmetic_events()`: calendario, hora/estado del servidor y elecciones propias. `get_my_cosmetics()`: posesión y elegibilidad; admins pueden usar arte registrado, sin inventar posesión ni reclamar fuera de horario.
- `exclusive_rewards.unlock_source` diferencia racha/evento; solo eventos admiten umbral nulo. `get_my_exclusive_unlocks()` añade elegibilidad independiente de retrato/banner. El trigger usa el rol y récord anteriores al PATCH.
- Perfil: `frame_mode` auto/none/custom y `cosmetic_frame_id` permitido solo en custom, referenciado a un artículo de tipo frame desbloqueado. Resumen público incluye ambos campos.

Arte/prompts/referencias se versionan en [el manifiesto](brand/event-cosmetics/christmas-2026-manifest.json), no en filas de inventario. Las pruebas SQL cubren fronteras UTC, permisos reales, elecciones, idempotencia, conservación, mezcla de personajes y marcos.


### Administración genérica de eventos y entregas

Segunda migración: `20261203040000_admin_cosmetic_events.sql`, después de `20261203030000_cosmetic_event_drops.sql`. Ambas siguen pendientes de aplicación alojada. El calendario y las reglas de Navidad se conservan y pasan a ser datos editables del primer evento.

- `cosmetic_events` añade textos JSON por idioma (es obligatorio; en/fr/pt opcionales), estado draft/published/paused/archived, anuncio auto/manual/none, audiencia everyone/selected y revisión. Solo campañas publicadas y sus destinatarios llegan al RPC público; un recibo previo conserva el acceso a su edición archivada.
- Jerarquía: evento → `cosmetic_reward_groups` → artículos. Cada grupo tiene ID, nombre traducible, orden y modo one/all. Las elecciones JSON usan IDs de grupo, permitiendo varios grupos del mismo tipo o grupos mezclados. Los artículos no se repiten en diferentes grupos de una campaña.
- `cosmetic_event_recipients` guarda audiencias privadas. Las tablas de grupos y destinatarios no admiten lecturas ni escrituras del cliente; la vista pública se construye por RPC. Las filas públicas de recompensas siguen la visibilidad del evento.
- `cosmetic_admin_history` es privado para admins y guarda actor, acción, campaña/destinatario/cosmético, motivo y datos anteriores/nuevos. El inventario acepta una fuente de reclamación o una entrega administrativa (`grant_id`), exactamente una. Las entregas no crean recibos de evento, no consumen elecciones y no publican cambios del perfil.
- `admin_cosmetic_workspace()`: campañas con grupos, nombres de destinatarios, contador de reclamaciones, catálogo y últimas 100 acciones. Solo administradores; moderadores y miembros no heredan acceso.
- `admin_save_cosmetic_event(jsonb)`: valida textos, fechas, destinatarios y recursos registrados; guarda el documento atómicamente y exige revisión coincidente. Bloqueos por campaña serializan creaciones concurrentes. Las reglas/artículos quedan congelados tras el primer recibo; aún se pueden corregir textos, programar, pausar o archivar. Duplicar crea una edición independiente.
- `admin_register_cosmetic(jsonb)`: registra o renombra arte local de retrato/banner/marco y la extensión del marco; identidad, tipo y ruta no se reemplazan bajo un ID existente. No acepta URLs externas ni rutas arbitrarias. Los archivos deben estar publicados en los directorios de recursos de Forge.
- `admin_grant_cosmetic(uuid,text,text)`: entrega permanente con motivo de 3–500 caracteres; idempotencia del inventario por usuario/artículo, con cada actuación auditada. La posesión permite equipar el cosmético aun sin cumplir su hito de racha.
- `cosmetic_catalog_json()` alimenta el renderizador y la galería de forma dinámica, incluidos marcos nuevos. Textos y campañas nuevas no requieren entradas en TypeScript ni despliegue de UI. Los recursos gráficos nuevos sí deben estar publicados antes de registrarlos; este panel no incorpora un cargador de archivos. Desde 0.4.67 cada build guarda ese catálogo en `cosmetics-catalog.json` y el navegador lee ese archivo: aplicá las migraciones de cosméticos antes de desplegar. Un id que no está en el archivo se busca una vez en la base; un nombre editado en el panel llega a los jugadores con el siguiente despliegue.

Validado reconstruyendo PostgreSQL 17 local desde el esquema completo: 254 comprobaciones SQL, incluyendo 43 de administración y 45 de reclamaciones. Carreras reales en dos conexiones: una creación gana y la otra recibe conflicto; dos reclamaciones conservan un solo recibo y tres cosméticos. Sin aplicación a producción.

### Año Nuevo 2027 · 0.4.51

`20261213230000_new_year_2027_cosmetic_event.sql` incorpora una campaña normal del gestor, sin funciones o permisos nuevos: `new_year_2027`, publicada para todos con anuncio automático, desde `2026-12-31T00:00:00Z` hasta `2027-01-02T00:00:00Z` (fin exclusivo). Registra las apariencias `bakara_new_year_2027` y `tristepin_new_year_2027`, dos retratos, dos banners y `frame_new_year_2027`, con extensión del 10 % y placa 2027 grabada en SVG. Los tres grupos entregan un retrato a elegir, un banner independiente y el marco incluido.

Títulos, descripciones y nombres proceden de sus campos JSON en cuatro idiomas. El seed solo crea grupos/opciones cuando la campaña se inserta por primera vez; repetirlo conserva cambios posteriores del admin y no vuelve a introducir una alternativa retirada. No cambia Navidad ni reescribe recibos, inventarios o perfiles. La elección sigue siendo única e inmutable; el inventario es permanente y equipar requiere una acción explícita. Admins usan el arte registrado sin esperar, pero respetan las fechas de reclamación. [Arte, documento de campaña y comprobaciones](brand/event-cosmetics/new-year-2027/README.md). Migración preparada y probada en PostgreSQL 17 local; sin aplicación alojada.
