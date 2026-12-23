# 01 · Auditoría del producto (2026-12-22)

Estado de Dofus Forge en `dev` = `main` = **0.4.64**, juego **3.8.4.9** (`public/data/version.json`). Todo lo que sigue sale del código, de la base alojada leída como visitante anónimo o de producción con `curl`. Lo que no se pudo comprobar está marcado.

## 1. Cifras verificadas

Leídas el 2026-12-22 con la RPC pública `get_community_stats` (la misma que pinta la barra de Explorar) y con lecturas REST anónimas, es decir, lo mismo que puede ver cualquier visitante.

| Indicador | Valor | Qué cuenta exactamente |
|---|---:|---|
| «Jugadores» | 74 | **Todas las cuentas creadas**, no usuarios activos (`schema.sql:1849`) |
| Builds | 125 | Todas las visibilidades |
| Builds públicas | 63 | `visibility = 'public'` |
| Builds en los últimos 7 días | 23 | Ventana móvil de 7 días |
| Visualizaciones | 2.391 | Suma de `builds.view_count` (deduplicado por usuario o IP/hora) |
| Forjas iniciadas | 2.045 | Filas de `forge_runs`, anónimas incluidas |
| Forjas completadas | 1.224 | `forge_runs.finished` (59,9 % de las iniciadas) |
| Likes | 7 | `build_likes` en total |
| Comentarios | 13 | `build_comments` visibles |
| Follows | 7 | `follows` |
| Colecciones públicas | 3 | `collections.is_public` |
| Valoraciones en builds públicas | 38 | `rating_count` sumado |
| Guardados (bookmarks) en builds públicas | 8 | `bookmark_count` sumado |
| Remixes entre las builds públicas | 4 | `fork_of` no nulo |

Altas por mes: sep 1 · oct 8 · nov 29 · dic 36 (hasta el 22). La mediana de vistas por build pública es 25; las diez más vistas tienen entre 55 y 111.

**Actividad de cuentas** (aproximación con `profiles.last_active_date`, que actualiza `bump_login_streak` al iniciar sesión): 11 cuentas activas en el último día, 25 en 7 días y 55 en 30 días. 20 de 74 volvieron 7 días o más después de registrarse. La mejor racha es de 27 días; la segunda, de 6. Esto mide sesiones iniciadas, no uso real, y no dice nada de los visitantes anónimos, que son la mayoría.

**Search Console** (exportación del 2026-11-22, ver ROADMAP §SEO): 720 clics y 19.995 impresiones en 47 días, CTR 3,6 %, posición media ~7,5. Francia es el primer mercado. No hay exportación posterior en el repo.

**Lectura de las cifras.** La Forjadora es lo que la gente usa: hay 16 veces más forjas completadas que builds creadas. La capa social está construida y casi vacía: 7 likes y 13 comentarios en toda la historia. Las altas crecen mes a mes, pero desde una base muy pequeña.

## 2. Funcionalidades existentes

### Planificación y motor
- Planificador con personaje animado, catálogo, sets, runas, exos, forjamagia, Dracorunas (3.8), transformación de armas y hoja de características.
- La Forjadora: motor memético en Rust/WASM con varios workers, encargos compartibles (`f1.` + base64url, máx. 24.000 caracteres, `src/features/optimizer/forgeShare.ts:11-75`), fijar/vetar piezas, modo daño (fase 1), pasivas, legendarios y Dracorunas. Banco determinista en CI (`forge-bench.yml`) y regla «nunca baja».
- Simulador de daño por hechizo, normal y crítico, con la fórmula visible.
- Comparación de builds (`src/features/compare/`), que acepta códigos pegados.
- Exportación como enlace (`v1:` + base64, `src/features/share/codec.ts`) e imagen/hoja (`ExportCard.tsx`).

### Comunidad (`supabase/schema.sql`, 49 migraciones)
- Builds `private | unlisted | public`, slug, remix (`fork_of`), destacadas (`is_featured`), historial de 3 versiones (`build_snapshots`), `game_version` y `created_game_version` inmutable por trigger.
- Likes, valoraciones de media estrella, guardados, comentarios con hilos y likes, follows, perfiles con avatar/banner/marco.
- Colecciones públicas o privadas con orden (`collections`, `collection_builds`; UI en `CollectionPage.tsx`).
- Notificaciones en tiempo real con 7 tipos (liked, commented, rated, forked, comment_liked, comment_replied, new_follower).
- Reportes de builds y comentarios, moderación (`moderate_content`), roles `user | moderator | admin`.
- Rachas diarias con recompensas exclusivas, eventos cosméticos con paquetes, «Escoge tu main» y rangos personalizados con historial, caducidad y límite de builds.
- Etiquetas: 20 iniciales en 3 categorías, creadas solo por moderadores.

### Contenido y SEO
- React Router 7 en modo framework, `ssr: false` + prerender. Hay 23 rutas × 5 prefijos de idioma. Las builds públicas y perfiles se prerenderizan en cada deploy y el Worker comprueba la visibilidad en vivo.
- Producción: sitemap con 2.580 URLs (534 sets × 4 idiomas, 63 builds, 17 perfiles, 20 clases, 11 páginas). Canonical, hreflang con x-default, JSON-LD (Organization, WebSite, WebApplication, FAQPage, TechArticle, BreadcrumbList, ItemList).
- Guías de clase con diferencias de hechizos entre parches (`public/data/class-patch.json`), `/runes`, `/damage-guide`, `/forge-guide` y `/how-to-use`.
- Tarjetas OG en R2, pregeneradas para sets y clases y bajo demanda para builds y perfiles.
- Planes en curso: M175–M184 en el ROADMAP, `docs/seo/keyword-map.md` y `docs/seo/outreach-2026-12.md` (borradores de difusión sin enviar).

### Datos y operación
- `update-data.yml` cada hora: detecta versión nueva del juego y regenera datos, diferencias de hechizos, guías e imágenes.
- CI: tipos, build, presupuestos de bundle, eslint, vitest (~143 archivos), 15 tests SQL de RLS, Playwright (2 specs: a11y y Forjadora), Lighthouse, k6, CodeQL, banco de la Forjadora, Rust clippy/test.
- Copia diaria de la base (`db-backup.yml`) y vigilancia de cuotas (`usage-watch.yml`).

## 3. Lo que falta para el alcance 0.5.0

| Área | Falta |
|---|---|
| Medición | Log de eventos por usuario o sesión. No se pueden calcular DAU/WAU, retención ni embudos. GA4 recibe solo 5 eventos y Consent Mode lo deniega por defecto en el EEE, donde está Francia. No hay panel de métricas: `/admin` solo enlaza herramientas. |
| Explorar | Orden por tendencia o con decaimiento temporal (solo hay `rating`, `likes`, `recent` y `views`). Filtros por nivel, versión del juego y modo. Secciones de descubrimiento. |
| Competición | Nada: ni desafíos, ni inscripciones, ni clasificación, ni verificación en servidor. |
| Solicitudes | No existe una entidad de solicitud ni una respuesta aceptada. |
| Creadores | No hay marca de verificación (lo más cercano son los rangos personalizados), ni enlaces sociales en el perfil, ni analítica para el autor. Las colecciones (`/c/:id`) son solo SPA: no se indexan. |
| Importación | No hay importador de otros planners. `otherTools.ts` solo enlaza 14 herramientas. M39 (JSON) sigue pendiente. |
| Parches | Solo hay diferencias de hechizos por clase. Faltan las de objetos y sets, la detección de builds afectadas y el aviso al autor. |
| Mercado / progreso | No hay precios, inventario de objetos poseídos ni personajes. |
| Discord | Solo un enlace en el pie y el anuncio de versiones de `release.yml`. |

## 4. Deuda técnica relevante para 0.5.0

1. **Nada se valida en el servidor.** `builds.snapshot` es jsonb sin comprobaciones; la limpieza (`sanitizeSnapshot`) y toda puntuación ocurren en el navegador. Esto bloquea cualquier clasificación oficial.
2. **Paridad motor ↔ planificador sin test.** ROADMAP M193 documenta diferencias concretas: piezas de set (`stats.ts:80-89` frente a `stats.rs:141-147`), la línea 278 y el respaldo por nombre de robo. También hay problemas de legalidad pendientes: condiciones O/Y leídas como Y (`normalize.ts:71-78`, 76 objetos) y stats de combate que desbloquean condiciones.
3. **Las vistas se borran cada hora** (`purge_visitor_identifiers`), así que no se puede calcular tendencia con ellas. Hace falta un agregado diario.
4. **No hay límites de frecuencia** en comentarios, follows, likes ni colecciones (sí los hay en forjas, vistas, notificaciones, reportes y cuota de builds).
5. **Privacidad:** `profiles` se lee completo en público, incluidos `settings` y `last_active_date`. Cualquiera puede saber qué día estuvo activa una cuenta (comprobado en esta auditoría). Hay que revisarlo.
6. **Migraciones sin aplicar en la base alojada**, según `docs/DATABASE.md` y el ROADMAP: purga de privacidad (M158), origen de builds (0.4.38) y `game_classes`. Las migraciones nuevas deben partir del estado real.
7. **Contenido nuevo invisible para buscadores hasta el siguiente deploy.** Las builds y perfiles nuevos se sirven con el fallback SPA hasta entonces. Las colecciones nunca se prerenderizan.
8. **Búsqueda de texto** con configuración `simple`, sin `unaccent` ni trigramas: «crâ» y «cra» no coinciden.
9. El tipo de notificación `comment_replied` existe en el enum, pero no se encontró el trigger que lo crea. Hay que comprobar si las respuestas notifican.
10. El apartado de roadmap de `docs/DATABASE.md` (líneas 1525-1541) está desactualizado: lista como pendientes M47–M56, que ya están hechos.
11. La CSP está en modo Report-Only en producción.
12. Hay cambios sin commitear de otra sesión en `rust-optimizer/src/forge.rs` y `tests/forge_bench.rs`. Esta auditoría no los toca.

## 5. Oportunidades de crecimiento (detalle en 03)

- **Patch Intelligence:** la infraestructura ya está (actualización horaria, diferencias de hechizos). Coste bajo; da un motivo para volver tras cada parche y genera páginas útiles para buscadores.
- **Un desafío recurrente de builds:** no existe ninguno en el ecosistema (el Challenge de Jolia es de skins) y la Forjadora es nuestro diferencial.
- **Español y portugués:** comunidades desatendidas por las herramientas francesas; el sitio ya está en los cuatro idiomas.
- **Activación:** de 2.045 forjas salen 125 builds guardadas en total. El paso «resultado de la forja → guardar → publicar» es la palanca más directa, y hoy no se mide.
- **SEO:** sigue el plan M175–M184. Los parches y desafíos producen contenido nuevo con intención real.

## 6. Riesgos, dependencias y prioridades

Ver [11-riesgos-dependencias.md](11-riesgos-dependencias.md) y la matriz del [README](README.md).

## 7. Qué no se pudo verificar

- Tráfico actual, fuentes y países: no hay acceso a GA4, Search Console ni Cloudflare desde esta sesión.
- Estado real de las migraciones en la base alojada: no hay conexión administrativa.
- Opinión de usuarios en Reddit: el sitio bloquea la lectura automática.
- El estado actual de Dofusbook (su web responde 403 a lectores automáticos).
