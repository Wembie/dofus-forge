# 08 · Estrategia de analítica

## 1. Situación actual

| Fuente | Qué da | Límite |
|---|---|---|
| GA4 por GTM (`src/lib/analytics.ts`) | 5 eventos: `equip_item`, `forge_run`, `publish_build`, `share_link`, `export_sheet` | En el EEE, Reino Unido y Suiza Consent Mode deniega por defecto, y Francia es el mayor mercado. No hay eventos de registro, guardado, vista, comentario ni forja completada |
| `forge_runs` | Forjas iniciadas y completadas, intensidad, `all_met`, duración | El visitante anónimo pierde su hash al día siguiente |
| `record_view` | Vistas deduplicadas por build | El detalle se purga cada hora |
| `profiles.last_active_date` | Último día con sesión | Solo guarda el último día, no el historial |
| `get_community_stats` | Totales acumulados | No son métricas de actividad («Jugadores» = cuentas) |
| Search Console | Consultas, clics, posición | Exportaciones manuales; la última del repo es del 22/11 |

**No se puede calcular hoy:** DAU/WAU/MAU, retención, embudo, conversión por idioma ni por fuente.

## 2. Principios

- **Mínimo dato:**
  - no se guarda la IP (solo el hash diario para limitar la frecuencia, como ya hace `record_view`);
  - nada de huellas digitales del navegador ni terceros nuevos;
  - el detalle se borra a los 90 días y los agregados se conservan.
- **Respetar el consentimiento existente:**
  - sin consentimiento y sin sesión, el evento llega sin identificador y solo suma en los agregados;
  - con sesión iniciada se usa el `user_id`, que ya tratamos para dar el servicio;
  - el `session_id` en `sessionStorage` solo se crea con consentimiento.

  Hay que **actualizar la Política de privacidad** antes de desplegar.
- **Lista cerrada de eventos.** Añadir uno exige cambiar la migración y este documento.
- **Reutilizar.** GA4 se mantiene para tráfico y adquisición; lo propio cubre producto y retención. Cloudflare Web Analytics (sin cookies) es opcional para fuentes y países si el usuario lo activa en el panel.

## 3. Eventos

| Evento | Cuándo | Propiedades permitidas | Acción útil |
|---|---|---|---|
| `page_view` | Cambio de ruta | `route` (plantilla, no URL), `lang` | No |
| `class_select` | Clase elegida en el planner | `class` | Sí |
| `item_equip` | Objeto equipado | `slot` | Sí |
| `forge_start` | Forja iniciada | `intensity`, `has_draco` | Sí |
| `forge_finish` | Resultado entregado | `all_met`, `seconds` | Sí |
| `forge_result_save` | Resultado guardado como build | — | Sí |
| `build_save` | Guardada en local o en la nube | `where` (`local`/`cloud`) | Sí |
| `signup` | Cuenta creada | `method` | Sí |
| `build_publish` | Publicada o actualizada | `visibility` | Sí |
| `build_open` | Build de otro abierta | `from` (`explore`/`profile`/`external`/`arena`) | Sí |
| `share` | Enlace, imagen o encargo compartido | `kind` | Sí |
| `import` | Importación (C3.2) | `kind`, `match_rate` (redondeado) | Sí |
| `social` | Like, comentario, follow, guardado, remix | `kind` | Sí |
| `patch_notice_open` | Aviso de parche abierto | — | Sí |
| `arena_enter` | Inscripción enviada | — | Sí |
| `request_create` / `proposal_create` | Requests (si existe) | — | Sí |

`source` se rellena solo en la primera página de la sesión a partir de `utm_source` o `ref`, normalizado a una lista corta (`reddit`, `discord`, `youtube`, `twitch`, `x`, `google`, `direct`, `other`).

## 4. Definiciones

- **Usuario activo (DAU/WAU/MAU):** cuenta o sesión con **al menos una acción útil** en el periodo. Una visita sola o un inicio de sesión solo no cuentan.
- **WAU útil (métrica estrella, [03](03-estrategia-crecimiento-comunidad.md)):** activos en 2 semanas distintas de los últimos 28 días. Se calcula para cuentas; para anónimos con consentimiento solo dentro de una sesión.
- **Retención D1/D7/D30:** para cuentas, por cohorte de día de alta: % con una acción útil el día 1, en los días 6–8 y en los días 28–32. Para anónimos no es medible sin un identificador persistente, y eso se acepta como límite.
- **Embudo (por sesión con consentimiento, o por cuenta):**

  `page_view` → primera acción útil → `build_save` → `signup` → `build_publish` → `social` → vuelve (acción útil en otra semana)

- **Conversión de la Forjadora:** `forge_result_save` / `forge_finish`.
- **Activación:** % de cuentas nuevas con `build_save` en la nube o `build_publish` en sus primeras 48 h.
- **Comunidad:**
  - interacciones sociales entre cuentas distintas (sin contar las propias);
  - remixes;
  - solicitudes resueltas;
  - inscripciones válidas en la Arena y cuentas que repiten.
- **Adquisición:** primeras visitas por `lang` y `source`, y altas por `lang` y `source`.

Los eventos repetidos se deduplican en el agregado: `item_equip` cuenta como «una sesión que equipó», no como 40 equipamientos.

## 5. Panel `/admin/metrics`

1. WAU útil y su tendencia a 12 semanas.
2. DAU/WAU/MAU de acciones útiles, separando cuentas y sesiones anónimas.
3. Cohortes semanales de alta con D1/D7/D30.
4. Embudo de la última semana completa, por idioma.
5. Conversión de la Forjadora y activación.
6. Comunidad: interacciones, remixes, Arena y Requests.
7. Salud de la ingesta: eventos por día y descartados por el límite de frecuencia.

Cada cifra muestra su definición. Los periodos se comparan completos y de igual duración.

## 6. Ritual de revisión

- **Semanal (15 min):** panel + Search Console. Se anotan en `docs/community-0.5/metrics-log.md` las decisiones, no las cifras sueltas.
- **Por entrega:** se registran hipótesis, métrica esperada, fecha de despliegue y lectura a 2 y 4 semanas.
- Con poco volumen no se concluye nada antes de 4 semanas. Un antes/después no demuestra causalidad.

## 7. Qué no haremos

- Grabación de sesiones, mapas de calor de terceros, píxeles publicitarios nuevos o huellas de navegador.
- Medir anónimos entre días sin consentimiento.
- Dar por buena una función porque «tiene visitas»: se juzga por acciones útiles y por regresos.
