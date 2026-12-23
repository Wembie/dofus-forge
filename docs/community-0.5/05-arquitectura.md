# 05 · Arquitectura propuesta

## 1. Principios

1. **Encajar en lo que hay.** React Router 7 SSG, Zustand, Supabase con RLS, un Worker de solo lectura y GitHub Actions para el trabajo pesado. No se añaden servidores nuevos.
2. **Plan gratuito como restricción de diseño:**
   - Workers Free: 10 ms de CPU por petición, 100.000 peticiones diarias por cuenta y 20.000 archivos por versión.
   - Supabase Free: 500 MB de base, 5 GB de salida al mes y 200 conexiones Realtime.
   - Todo cálculo caro corre en el navegador o en GitHub Actions, que para un repo público tiene minutos sin límite.
3. **Nada que puntúe confía en el navegador.** Lo que el cliente envía se trata como propuesta; la puntuación oficial la calcula un proceso que el usuario no controla.
4. **Todo lo nuevo es aditivo**: tablas, columnas que admiten nulo, tipos de enum añadidos y RPC nuevas. Las lecturas actuales siguen funcionando aunque una migración no se haya aplicado.
5. **La Forjadora no se toca para funciones sociales**, salvo una función de solo lectura que exporta la puntuación (C2.2). Esa función se valida con golden y banco idénticos.

## 2. Mapa de componentes

```
Navegador (React + WASM)
  ├─ planner / Forjadora / Explorar / Arena / Parches
  ├─ log_events (lotes, solo eventos de una lista cerrada) ─────────┐
  └─ RPC Supabase (anon / autenticado, RLS) ───────────────────────┤
                                                                    ▼
Supabase Postgres ── tablas nuevas: product_events, product_metrics_daily,
  │                  build_daily_stats, arena_*, (build_requests), patch_*
  │                  pg_cron: agregados diarios, purgas, cierre de desafíos
  ▲
  │ SUPABASE_DB_URL (secreto ya existente en CI)
GitHub Actions
  ├─ update-data.yml (cada hora) → item-patch.ts → public/data/patches/*
  ├─ patch-impact.yml (tras datos nuevos) → builds afectadas → notificaciones
  ├─ arena-verify.yml (cada 30 min mientras haya desafíos abiertos) → puntuación oficial
  └─ deploy → prerender de páginas nuevas (parches, desafíos, colecciones)

Cloudflare Worker (sitio): sin cambios de rol; nuevas rutas prerenderizadas
Cloudflare Worker (Discord, aparte, Fase 3): interacciones HTTP → lectura anon
```

## 3. Arena: verificación con autoridad

**Problema.** El Worker no puede cargar el catálogo (varios MB de JSON) dentro de 10 ms de CPU, y Supabase no ejecuta nuestro motor. **Solución:** verificar por lotes en GitHub Actions, que ya ejecuta el motor WASM en Node para el banco (`bench/forge`).

1. **Crear el desafío** (admin). Las reglas son un encargo en el formato existente (`parseConfig` de `forgeShare.ts`) más restricciones de Arena. Al abrirse se fijan y se congelan:
   - `rules_hash` (sha256 de las reglas canónicas);
   - `game_version`;
   - `data_commit`: el SHA de git en el que `public/data` corresponde a esa versión;
   - `engine_version`: VERSION del repo más el hash del WASM.

   Un trigger impide modificar esos campos cuando el estado deja de ser `draft`.
2. **Inscribirse** (`submit_arena_entry`, SECURITY DEFINER). Comprueba:
   - que el desafío está abierto;
   - una cuenta con correo confirmado y al menos 24 h de antigüedad;
   - tamaño ≤ 24 kB;
   - como máximo 10 envíos al día por desafío.

   Guarda **una copia inmutable del snapshot** (no la build, que se puede editar) con su hash y `submitted_at = now()` del servidor. Una inscripción activa por cuenta y desafío; reenviar la sustituye y vuelve a `pending`.
3. **Verificar** (`arena-verify.yml`):
   - hace checkout de `data_commit` y del motor de `engine_version`;
   - por cada inscripción `pending` ejecuta:
     - **legalidad**: objetos existentes en esos datos, nivel, slots, condiciones, unicidad de anillos y Dofus, reglas de runas, exos y Dracorunas, y las restricciones de Arena;
     - **stats**: `computeStats` (TS) y `compute_stats` (Rust) deben coincidir, y si no, la inscripción queda `flagged` para revisión manual;
     - **puntuación**: `score_build(encargo, snapshot)`.
   - Escribe `verified | rejected | flagged`, la puntuación y el detalle con el rol de servicio. Los usuarios no tienen permiso de escritura sobre esas columnas.
4. **Clasificar.** Vista ordenada por puntuación desc., criterio secundario de las reglas y `submitted_at` asc. Al cerrarse, un trabajo congela `arena_results` (puesto, puntuación y snapshot) y concede los premios con `admin_grant_cosmetic`.
5. **Inmutabilidad frente a parches.** Como cada desafío fija sus datos y su motor, un parche posterior no cambia la clasificación de desafíos ya cerrados. Un parche durante un desafío abierto no le afecta. Si las reglas quedan sin sentido, el admin puede cancelarlo y debe explicarlo públicamente.

**Coste.** Unos segundos de Actions por inscripción y ninguna invocación del Worker. Si algún día hace falta una verificación más inmediata, la vía será un disparador `repository_dispatch` desde una RPC, sin servidor nuevo.

## 4. Analítica

- El cliente acumula eventos de la lista cerrada (ver [08](08-analitica.md)) y los envía en lotes cada 15 s y al ocultar la página. La llamada es `log_events(jsonb)` a Supabase, no al Worker, así que no consume su cuota.
- La RPC valida el nombre del evento contra la lista, limita propiedades (≤ 1 kB, claves permitidas) y cuenta la frecuencia por hash diario de IP, como ya hace `record_view` (máx. 120 eventos/min). Lo que sobra se descarta en silencio.
- Identidad:
  - `user_id` si hay sesión;
  - `session_id` aleatorio en `sessionStorage` **solo si se aceptó la analítica**, porque el sitio ya pide consentimiento;
  - sin consentimiento y sin sesión: evento sin identificador, que solo cuenta en los agregados.
- pg_cron agrega `product_metrics_daily` cada noche y borra el detalle a los 90 días.
- `/admin/metrics` lee los agregados con una RPC que solo funciona para administradores.

## 5. Patch Intelligence

1. `update-data.yml` ya detecta la versión nueva. Añade el paso `item-patch.ts`, que compara los datos anteriores (git) con los nuevos y escribe `public/data/patches/<from>__<to>.json`: objetos y sets cambiados con sus diferencias de efectos, condiciones y nivel, más los añadidos y retirados. También actualiza un índice `patches/index.json`.
2. **En el cliente:** al abrir una build cuya `game_version` es anterior, se cargan los parches intermedios del índice (archivos pequeños y estáticos) y se cruzan con los ids de la build para mostrar el aviso. Coste de servidor: cero.
3. **Página `/patches/:version`:** se prerenderiza a partir del mismo JSON junto con `class-patch.json`.
4. **Notificaciones (C2.4):**
   - `builds.item_ids int[]` se mantiene con un trigger desde el snapshot y tiene índice GIN;
   - `patch-impact.yml` consulta `where item_ids && $ids_cambiados`, de modo que es incremental y solo toca las builds afectadas;
   - inserta una notificación `patch_impact` por autor (agrupada, no una por build) si sus ajustes lo permiten.

## 6. Requests (si pasa el umbral)

Las propuestas **son builds** con `builds.answers_request_id`, así que reutilizan la página, los comentarios, los likes, el remix y la comparación. La solicitud guarda el encargo `f1.` opcional y la build inicial. `accept_request_proposal` comprueba que quien acepta es el autor de la solicitud y notifica al autor de la propuesta.

## 7. Discord (Fase 3)

Un Worker independiente (`discord-bot/`) verifica la firma Ed25519 de Discord (barato en CPU), lee Supabase con la clave anónima y responde con embeds que enlazan a las tarjetas OG ya existentes. Lleva su propio `wrangler.jsonc` y su propio despliegue, de modo que un fallo no afecta al sitio. Hay que tener en cuenta que comparte la cuota diaria de la cuenta Cloudflare; `usage-watch.yml` ya la vigila.

## 8. Seguridad (requisitos para todo lo nuevo)

- RLS en todas las tablas nuevas. Escrituras de usuario solo mediante RPC SECURITY DEFINER con `search_path` fijo.
- Columnas de sistema (puntuación, estado, contadores) protegidas con grants por columna o con triggers que las reinician, como en `builds`.
- Límites de frecuencia en cada RPC de escritura nueva y en las existentes que no los tienen (C1.6).
- Todo texto de usuario es texto plano en la interfaz. Los enlaces sociales se validan con una lista de dominios (https, youtube.com, twitch.tv, x.com, discord.gg, etc.).
- Datos personales mínimos y la Política actualizada antes de desplegar la analítica.
- Moderación: `moderation_hidden` en las entidades nuevas visibles y reportes reutilizando el patrón de `build_reports`.

## 9. Escalabilidad y coste

| Recurso | Uso previsto | Margen |
|---|---|---|
| Filas de `product_events` | ~100 usuarios/día × ~20 eventos = 2.000/día; 90 días ≈ 180.000 filas ≈ 40 MB | Alto. Revisar si se pasa de 2.000 usuarios/día |
| Peticiones al Worker | Sin cambios salvo las páginas nuevas, que son estáticas y no lo invocan | Alto |
| Archivos estáticos | Páginas de parche (pocas), desafíos (decenas) y colecciones (decenas) × 4 idiomas × 2 | Medio: vigilar los 20.000 si se aprueban las páginas de objeto |
| Minutos de Actions | Verificador y avisos de parche: minutos al día | Repo público |

## 10. Observabilidad

- Workers Logs ya está activo.
- Los workflows nuevos escriben un resumen (`$GITHUB_STEP_SUMMARY`) y fallan ruidosamente si hay errores.
- `/admin/metrics` muestra el estado del verificador (pendientes y antigüedad del más viejo) y de la ingesta (eventos descartados por límite).

## 11. Compatibilidad

- Los códigos `v1:` y `f1.` no cambian; el JSON propio (M39) lleva su propio número de versión.
- Las builds sin `item_ids` se rellenan con una migración de datos idempotente.
- Las notificaciones nuevas son valores añadidos al enum. Los clientes antiguos que no los conocen deben ignorarlos: hay que comprobar que `NotificationBell` no falla con un tipo desconocido antes de añadirlos.
