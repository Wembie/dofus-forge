# 04 · Roadmap priorizado

Las fases del encargo se reordenan según la auditoría. Cada entrega es independiente y desplegable. Sigue la regla de versiones del repo (`docs/VERSIONING.md`): mientras tanto, cada entrega sale como el parche pendiente main + 1. La **0.5.0** se reserva para cuando el alcance de la Fase 3 esté en producción y medido ([12](12-criterios-exito.md)).

Identificadores: `C0.x` … `C5.x`. Se registrarán en `docs/ROADMAP.md` bajo M194 a medida que se aprueben.

## Fase 0 — Auditoría y plan (este paquete)
- [x] C0.1 Auditoría, competidores, estrategia, arquitectura, datos, UX, analítica, marketing, pruebas, riesgos y criterios.
- [ ] C0.2 **Aprobación del usuario** de las decisiones listadas en el [README](README.md#decisiones-que-necesito).
- [ ] C0.3 **Aplicar en la base alojada** las migraciones pendientes (purga de privacidad M158, origen de builds y `game_classes`) y confirmar el estado real antes de escribir migraciones nuevas. Requiere al usuario, porque no hay acceso administrativo desde las sesiones.

## Fase 1 — Medir, activar y mantener al día (0.4.x)

Objetivo: saber qué pasa y dar motivos para volver que funcionen con poca gente.

| Id | Entrega | Talla | Depende de |
|---|---|---|---|
| C1.1 | **Analítica propia**: `product_events` + `log_events` (lista cerrada, sin IP guardada, sin identificador persistente para anónimos sin consentimiento), agregado diario y purga de datos en bruto a 90 días | M | C0.3, texto de la Política |
| C1.2 | **Panel `/admin/metrics`**: WAU útil, DAU/MAU, retención D1/D7/D30 por cohorte de alta, embudo, idioma y origen (`ref`/`utm`). Cambiar la etiqueta «Jugadores» de Explorar por «Cuentas» | M | C1.1 |
| C1.3 | **Patch Intelligence v1**: `scripts/item-patch.ts` (objetos y sets, solo cambios con efecto), aviso en la build con las diferencias, página pública `/patches/:version` prerenderizada y en el sitemap | M | — |
| C1.4 | **Explorar v2**: agregado diario `build_daily_stats`, orden «En tendencia» con decaimiento, filtro por versión del juego, «Nuevas de la semana» (una por autor), secciones solo con contenido | M | C1.1 (agregado) |
| C1.5 | **Activación**: «Guardar esta build» al terminar la forja, eventos del embudo, primera visita en móvil (M151) según la decisión del usuario | M | C1.1 |
| C1.6 | **Privacidad y abuso**: dejar de exponer `last_active_date` y `settings` en la lectura pública de `profiles` (vista o RPC con columnas públicas) y añadir límites de frecuencia a comentarios, follows, likes y colecciones | S-M | — |
| C1.7 | **Piloto de Arena sin código** (2–3 desafíos) y **piloto «Busco ayuda»** con etiqueta. Se mide contra los umbrales de [03](03-estrategia-crecimiento-comunidad.md) | S (operación) | autorización para publicar |
| C1.8 | SEO continuo: M175–M184 tal como están en el ROADMAP, sin duplicarlos | — | — |

Criterio de salida: el panel lleva **al menos 3 semanas** de datos y los pilotos tienen resultado.

## Fase 2 — Núcleo de comunidad

Objetivo: una competición confiable y avisos que hagan volver.

| Id | Entrega | Talla | Depende de |
|---|---|---|---|
| C2.1 | **Paridad motor ↔ planificador**: test que pasa las mismas builds por `compute_stats` (Rust) y `computeStats` (TS), corrige las diferencias de M193 y resuelve las condiciones O/Y. Banco y golden sin cambios en la búsqueda | M | — |
| C2.2 | **Puntuación exportada del motor**: función WASM de solo lectura `score_build(encargo, snapshot)` sin tocar la búsqueda. Golden idéntico y banco igual | S-M | C2.1 |
| C2.3 | **Arena v1** (solo si el piloto pasó el umbral): tablas, RPC de inscripción, verificador por lotes en GitHub Actions, clasificación, salón de la fama, páginas públicas, premios con cosméticos existentes, notificaciones nuevas | L | C2.1, C2.2, C1.7 |
| C2.4 | **Avisos de parche al autor**: columna `builds.item_ids` con índice GIN, trabajo incremental tras `update-data.yml`, notificación `patch_impact` y preferencia en ajustes | M | C1.3 |
| C2.5 | **Moderación**: reportes también para inscripciones (y solicitudes si se construyen), acciones en `/admin/reports` y registro de auditoría | S-M | C2.3 |
| C2.6 | **Requests v1** (solo si el piloto pasó el umbral): solicitud + propuestas como builds + aceptar + listado y filtros | M-L | C1.7 |

## Fase 3 — Expansión (cierra la 0.5.0)

| Id | Entrega | Talla | Depende de |
|---|---|---|---|
| C3.1 | **Creadores**: rango «Creador verificado» con criterios publicados, enlaces sociales validados, colecciones prerenderizadas con OG y sitemap, estadísticas del autor | M | C1.4 (agregados) |
| C3.2 | **Importación por texto** + **JSON propio (M39)** con informe de diferencias y «Reforjar» | M | — |
| C3.3 | **Discord v1**: webhook del desafío y del parche; después un Worker aparte con `/build`, `/buscar`, `/desafio`, `/ranking`, `/patch` | M | C2.3, C1.3 |
| C3.4 | **Programa de embajadores** (operación, ver [09](09-marketing.md)) | operación | C3.1 |
| C3.5 | **Lanzamiento 0.5.0**: ver Fase 5 | — | — |

## Fase 4 — Ecosistema del jugador (después de 0.5.0)

| Id | Entrega | Talla |
|---|---|---|
| C4.1 | «Objetos que ya tengo» como inventario personal usable por el encargo (permitidos, preferidos o fijados) | M |
| C4.2 | Personajes: colección de tipo personaje con build actual y objetivo, comparación y lista de faltantes | L |
| C4.3 | Precios manuales por build (coste total y restante, fecha, servidor, procedencia, confianza) | M |
| C4.4 | Estudio formal de optimización por presupuesto (modelo, prototipo fuera del motor, banco). Sin cambios en Rust hasta validarlo | L (estudio) |
| C4.5 | Reputación por contribuciones verificadas, si hay al menos 200 WAU útiles | M |
| C4.6 | Multicuenta: solo estudio de viabilidad | — |

## Fase 5 — Lanzamiento 0.5.0

QA funcional, seguridad (nueva pasada del skill de auditoría sobre las tablas nuevas), rendimiento (Lighthouse y k6), SEO (sitemap, hreflang, prerender de las páginas nuevas), accesibilidad (axe), responsive en ambos temas, revisión de los cuatro idiomas, prueba de carga del verificador, documentación, changelog en los dos archivos, material de difusión y plan de lanzamiento ([09](09-marketing.md#lanzamiento-050)). El usuario hace el PR `dev` → `main`.

## Por qué este orden

- **La analítica va primero** porque cada decisión posterior depende de ella, y hoy no existe ni siquiera el DAU.
- **Patch Intelligence sube** porque reutiliza infraestructura existente, sirve aunque haya un solo usuario y cada parche le da motivo para volver.
- **Arena va detrás de un piloto y de la paridad**: una clasificación con puntuaciones discutibles destruye confianza, y la demanda no está demostrada.
- **Requests y la reputación esperan** porque necesitan una masa crítica que hoy no hay.
- **Market y Progress salen de 0.5.0** porque no hay datos de precios fiables y su valor depende de usuarios recurrentes que todavía no tenemos.
