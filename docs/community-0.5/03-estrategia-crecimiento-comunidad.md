# 03 · Estrategia de crecimiento y comunidad

## 1. Diagnóstico

Con 74 cuentas, 25 activas por semana y 7 likes en toda la historia, Dofus Forge todavía no tiene una comunidad que sostenga funciones sociales. Lo que sí tiene es un uso individual fuerte de la Forjadora (2.045 forjas) y un tráfico orgánico que crece (las altas pasaron de 8 a 36 al mes).

Las funciones que dependen de que haya otros (solicitudes, reputación, ranking de contribuciones) fracasan si llegan antes que la gente: el visitante encuentra una sala vacía y no vuelve. Por eso esta estrategia sigue tres principios:

1. **Primero medir.** Sin un registro de eventos no podemos saber si algo funciona. Ver [08](08-analitica.md).
2. **Funciones que sirvan con poca gente.** Valen las que aportan a una sola persona y mejoran con más: un desafío asíncrono contra la Forjadora, avisos de parche o colecciones de un creador. Las que necesitan oferta y demanda simultáneas, como un mercado de solicitudes, esperan.
3. **Probar sin código cuando se pueda.** Un desafío o una solicitud de ayuda se puede ensayar con herramientas que ya existen: encargo `f1.`, builds no listadas, etiquetas, comentarios y Discord. Construimos la infraestructura solo si el piloto supera un umbral fijado de antemano.

**Métrica estrella:** *jugadores que hacen al menos una acción útil en dos semanas distintas dentro de 28 días* (usuarios recurrentes con acción útil). Una visita o un inicio de sesión no cuentan. Las acciones útiles son: equipar, forjar, guardar, publicar, comentar, remixar, inscribirse en un desafío o proponer una solución.

## 2. Evaluación por propuesta

Escala: **impacto** y **confianza** alto / medio / bajo. **Complejidad** en tallas: S ≈ 1–3 días, M ≈ 1–2 semanas, L ≈ 3–5 semanas, XL > 5 semanas de un desarrollador con revisión.

### Analítica de producto (§16 del encargo)
- **Ya existe:** GA4 por GTM con 5 eventos; `forge_runs`; `record_view`; `last_active_date`; `get_community_stats`.
- **Se reutiliza:** el consentimiento (`ConsentGate`, Consent Mode), el hash diario de IP y la purga horaria de `record_view`, y el patrón de caché de `community_stats_cache`.
- **Falta de verdad:** un registro propio de eventos con lista cerrada, agregados diarios, panel de administración y definiciones de «activo».
- **Impacto:** alto (habilita todo lo demás). **Complejidad:** M. **Confianza:** alta.
- **Riesgos:** privacidad (RGPD/ePrivacy en Francia), abuso del endpoint de escritura, volumen en el plan gratuito.
- **Dependencias:** actualizar la Política de privacidad.
- **Métrica:** el panel muestra WAU útil, retención D1/D7/D30 por cohorte y el embudo, con definiciones documentadas.
- **MVP:** `log_events` + `product_events` + agregado diario + `/admin/metrics`.
- **Después:** fuentes de tráfico vía Cloudflare Web Analytics y experimentos A/B.

### Forge Patch Intelligence (§10) — **sube a Fase 1**
- **Ya existe:** `update-data.yml` horario, `scripts/class-patch.ts` (diferencias de hechizos), `builds.game_version` y `created_game_version`, `BuildGameVersion.tsx` y las notificaciones en tiempo real.
- **Se reutiliza:** el pipeline de datos, el patrón de `class-patch.json`, las notificaciones, la Forjadora y el planner.
- **Falta de verdad:**
  - un script de diferencias de objetos y sets;
  - un aviso en la build («3 objetos de esta build cambiaron desde 3.8.4»);
  - una página pública por parche;
  - la detección incremental de builds afectadas mediante un índice de ids de objeto;
  - una notificación opcional al autor.
- **Impacto:** alto, porque cada parche da un motivo para volver y genera contenido nuevo indexable. **Complejidad:** M. **Confianza:** alta.
- **Riesgos:** falsos positivos (cambios de texto sin efecto); que el parche llegue de madrugada y se acumulen avisos.
- **Métrica:** proporción de autores notificados que abren la build en los 7 días siguientes; clics orgánicos a las páginas de parche.
- **MVP:** diferencias de objetos y sets + aviso en la build + página de parche estática.
- **Después:** notificación al autor, «reforjar con el mismo encargo» y resumen en Discord.

### Explorar (§11)
- **Ya existe:** 4 órdenes, búsqueda, filtro de clase y etiqueta, destacadas, buenos estados vacíos, barra de estadísticas.
- **Se reutiliza:** `BuildCard`, `is_featured`, etiquetas, `game_version`.
- **Falta de verdad:**
  - orden «En tendencia» con decaimiento temporal (necesita agregados diarios, porque las vistas se purgan cada hora);
  - filtros por versión de juego, nivel y modo;
  - secciones que solo aparecen si tienen contenido;
  - «Nuevas de la semana» con una build por autor, para dar visibilidad a creadores nuevos;
  - cambiar la etiqueta «Jugadores» por «Cuentas».
- **Impacto:** medio. **Complejidad:** M. **Confianza:** media.
- **Riesgo:** con 63 builds públicas, demasiadas secciones repiten las mismas builds. Las secciones se activan por umbral.
- **Métrica:** CTR de las tarjetas de Explorar; builds abiertas por sesión que llega a Explorar.
- **MVP:** tendencia + filtro de versión + «Nuevas de la semana».

### Activación y conversión (Fase 1 del encargo)
- **Ya existe:** planner sin registro, Forjadora sin registro, publicación, compartir.
- **Falta de verdad:**
  - medir el paso resultado → guardar → publicar;
  - acción clara de «Guardar esta build» al terminar la forja;
  - la experiencia móvil de primera visita (M151, pendiente de decisión del usuario).
- **Impacto:** alto. **Complejidad:** M. **Confianza:** media (hay que medir antes de rediseñar).
- **Métrica:** % de forjas completadas que acaban en una build guardada (hoy, como mucho 125 / 1.224 ≈ 10 %, una cota superior porque no todas las builds vienen de forjas).

### Forge Arena (§4)
- **Ya existe:** el formato de encargo `f1.` (reglas, mínimos, pesos, fijados y vetados), los eventos cosméticos con `admin_grant_cosmetic`, la Forjadora y las builds no listadas.
- **Se reutiliza:** encargo, `sanitizeSnapshot`, puntuación del motor, cosméticos, notificaciones y páginas de build.
- **Falta de verdad:**
  - tablas de desafíos e inscripciones con reglas inmutables y versión de datos fijada;
  - un **verificador fuera del navegador**;
  - clasificación, salón de la fama y páginas públicas;
  - medidas contra el abuso.
- **El problema de diseño que hay que resolver primero:** si la Forjadora está permitida y es determinista, cualquiera que la deje correr llega al mismo resultado y el desafío se convierte en «quién deja la forja más tiempo». Proponemos dos categorías:
  - **Libre:** cualquier método. Se usan encargos donde la Forjadora no alcanza de forma estable el óptimo: el banco tiene 7 encargos imposibles y una varianza del 3–11 % entre semillas en PvP y resistencias. El gancho público es «¿le ganas a la Forjadora?», con la puntuación de referencia de la Forjadora publicada.
  - **Artesano:** restricciones que hoy no se expresan en un encargo (máximo de exos, sin Dofus, una pieza obligatoria, sets prohibidos, nivel de objetos). La creatividad humana pesa más.
  - **Desempate reproducible:** (1) puntuación; (2) criterio secundario declarado en las reglas, por ejemplo menos exos o más Vitalidad; (3) primera hora de inscripción verificada en el servidor.
- **Requisito previo:** test de paridad entre el motor Rust y el planificador TS, y resolver los problemas de legalidad de M193 (condiciones O/Y), antes de publicar clasificaciones oficiales.
- **Impacto:** alto si engancha (contenido semanal para redes, motivo para volver, hueco libre en el ecosistema). **Confianza:** media-baja (falta demostrar demanda). **Complejidad:** L.
- **Riesgos:** pocos participantes; cuentas múltiples; un parche a mitad de desafío; carga de moderación.
- **Métrica:** inscripciones válidas por desafío; cuentas distintas; % de participantes que vuelven al siguiente desafío.
- **Piloto sin código (Fase 1):**
  - 2–3 desafíos publicados como encargo `f1.` en Discord y Reddit;
  - inscripción con enlace de build no listada;
  - verificación con un script local y resultados publicados a mano;
  - premio: un cosmético concedido con la herramienta de administración existente.
- **Umbral para construir v1:** al menos 15 inscripciones válidas de al menos 10 cuentas distintas en 2 de los 3 pilotos.
- **Después:** temporadas, desafíos por clase y elemento, equipos y desafíos de presupuesto (cuando haya precios).

### Forge Requests (§5)
- **Ya existe:** remix (`fork_of`) con notificación `forked`, comentarios con hilos, encargo `f1.`, etiquetas, build inicial.
- **Se reutiliza:** **una propuesta es una build** (página, comentarios, likes y comparación ya existen); la solicitud enlaza la build inicial y su encargo.
- **Falta de verdad:** la entidad solicitud (estados, filtros), el vínculo propuesta → solicitud, «aceptar solución», la página de listado y la moderación.
- **Ventaja propia:** cada solicitud nace con un botón «Abrir el encargo en la Forjadora», así que nunca queda sin respuesta, aunque nadie más la conteste.
- **Impacto:** medio. **Confianza:** baja con la base actual (un mercado necesita oferta y demanda). **Complejidad:** M-L.
- **Riesgos:** solicitudes sin respuesta que transmiten abandono; spam.
- **Piloto sin código:** etiqueta «Busco ayuda» (las crea un moderador) + comentarios + remix. **Umbral para construir:** 10 solicitudes orgánicas en un mes con al menos el 50 % respondidas por otra persona.
- **Métrica:** % de solicitudes con una propuesta de otra persona en 72 h; % aceptadas.

### Forge Creators (§6)
- **Ya existe:** perfiles, colecciones públicas ordenadas, rangos personalizados (insignia, historial, caducidad), `is_featured`, contadores de vistas, guardados y remixes, tarjetas OG.
- **Se reutiliza:** **«Creador verificado» será un rango personalizado** asignado a mano con criterios publicados. No hace falta un sistema nuevo.
- **Falta de verdad:**
  - enlaces sociales validados en el perfil;
  - colecciones prerenderizadas, en el sitemap y con tarjeta OG;
  - panel de estadísticas para el autor (vistas, guardados y remixes por día);
  - vídeo incrustado con consentimiento (YouTube nocookie).
- **Impacto:** medio (cada creador trae su audiencia). **Confianza:** media. **Complejidad:** M.
- **Riesgo:** construirlo sin creadores comprometidos. El programa de embajadores ([09](09-marketing.md)) va en paralelo y condiciona la prioridad.
- **Métrica:** creadores activos con colección pública; visitas que llegan desde sus enlaces (parámetro `ref` sin datos personales).

### Forge Import (§8) {#forge-import}
- **Ya existe:** códigos `v1:` y `f1.`, pegado en la comparación, `sanitizeSnapshot`, nombres de objetos en 5 idiomas.
- **Falta de verdad:** importar desde fuera.
- **Propuesta:** en lugar de atarnos al formato no documentado de una plataforma concreta, un **importador por texto**. El usuario pega una lista de objetos (copiada de cualquier planner, de una guía o escrita a mano). La comparamos con el catálogo en los 5 idiomas, sin acentos, y mostramos un informe: reconocidos, ambiguos (para elegir), no reconocidos y slots en conflicto. Después, «Abrir en el planner» o «Reforjar».
- Se completa con M39: exportar e importar el JSON propio, versionado.
- Una plataforma concreta solo se anuncia como compatible tras verificar su formato y, si hace falta leer su web, con su permiso.
- **Impacto:** medio (menos fricción para quien viene de otra herramienta). **Confianza:** media. **Complejidad:** M.
- **Riesgos:** nombres ambiguos entre versiones; contenido externo malicioso. Se acota el tamaño (≤ 20 kB, ≤ 40 líneas útiles) y se trata como texto plano.
- **Métrica:** importaciones con ≥ 90 % de objetos reconocidos; % de importaciones que acaban guardadas.

### Reputación (§12) — **se aplaza**
- **Ya existe:** rangos, rachas, cosméticos, `get_public_profile_summary`.
- **Por qué esperar:** con 7 likes y 13 comentarios, cualquier fórmula la dominarían 2–3 cuentas e invitaría a inflar interacciones. Los reconocimientos llegarán como premios concretos (resultado en desafío, solución aceptada), concedidos con los cosméticos y rangos existentes.
- Se revisa cuando haya al menos 200 WAU útiles.
- **Complejidad** cuando toque: M. **Riesgo:** abuso con cuentas múltiples.

### Integración con Discord (§13)
- **Ya existe:** anuncio de versiones con embed (`release.yml`) y tarjetas OG que Discord ya muestra al pegar un enlace.
- **Falta de verdad:** comandos (`/build`, `/buscar`, `/desafio`, `/ranking`, `/patch`) y avisos de desafíos.
- **Arquitectura:** un Worker **separado** que recibe las interacciones HTTP de Discord y solo lee Supabase con la clave anónima. Si se cae, el sitio sigue. Ojo: la cuota de 100.000 peticiones diarias del plan gratuito es por cuenta, no por Worker.
- **Impacto:** medio (hay un hueco tras KaellyBot). **Confianza:** media. **Complejidad:** M.
- **Primer paso barato:** un webhook en nuestro propio servidor de Discord para el desafío semanal y el resumen de cada parche.

### Forge Market (§7) — **fuera de 0.5.0, salvo «objetos que ya tengo»**
- **No existe una fuente de precios autorizada.** Las que hay son manuales, por OCR, por paquetes o por bots; solo la manual es aceptable.
- **Qué sí entra:** «Objetos que ya tengo» como lista personal que el encargo puede usar como permitidos, preferidos o fijados. Lo pidió un usuario en Reddit (ROADMAP, línea 394), sirve sin precios y casi no toca el motor (`required` y `banned` ya existen en el encargo).
- **Qué no entra:** optimizar por presupuesto. Exige un modelo de optimización nuevo en Rust (restricción de mochila sobre la búsqueda memética) que hay que diseñar y validar con el banco antes de escribir código. Precios manuales por build (coste total, coste restante) en una fase posterior, mostrando fecha, servidor, procedencia y confianza, y distinguiendo «desconocido» de 0.

### Forge Progress (§9) — **Fase 4, empezando pequeño**
- **Ya existe:** colecciones (pueden agrupar las builds de un personaje), comparación, `game_version`.
- **MVP:** una colección de tipo «personaje» con clase, nivel, servidor y objetivo; build actual y objetivo; comparación entre las dos; lista de objetos que faltan (las diferencias), y la integración con «objetos que ya tengo».
- **Después:** progresión por tramos de nivel (relacionado con la propuesta de Reddit sobre niveles, ROADMAP línea 393) y planificador multicuenta. Dofus Builds ya tiene un modo de 8 personajes: el multicuenta solo justifica el esfuerzo si se apoya en la Forjadora (forjar un equipo con iniciativa y roles), y eso es XL.

### SEO y adquisición (§14)
- **Ya existe:** plan M175–M184, mapa de palabras clave, guías, `/runes`, títulos con parche.
- **Lo que añade 0.5.0:**
  - páginas de parche (Patch Intelligence);
  - páginas públicas de desafío y salón de la fama;
  - colecciones de creadores indexables;
  - JSON-LD de las builds (con el tipo que corresponda, sin `Product` ni reseñas inventadas).
- **Qué no hacer:** páginas por clase y elemento o por tramo de nivel vacías, generadas en masa (ver `docs/seo/keyword-map.md`, «Qué no hacer»).
- **Decisión pendiente del usuario:** páginas de objeto (M180). El límite de 20.000 archivos del plan gratuito obliga a hacer un piloto o a elegir un subconjunto.

## 3. El recorrido que queremos mover

```
Búsqueda / red social / Discord
  → página útil (guía, parche, desafío, build)            [adquisición]
  → primera acción útil (equipar, forjar, abrir build)    [activación]
  → build guardada  → cuenta creada  → build publicada    [conversión]
  → interacción (comentario, remix, inscripción)          [comunidad]
  → vuelve: parche, desafío nuevo, respuesta              [retención]
```

Cada fase del [roadmap](04-roadmap.md) apunta a un tramo concreto, y su criterio de éxito ([12](12-criterios-exito.md)) se mide en ese tramo.
