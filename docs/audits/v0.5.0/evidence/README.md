# Cuaderno de pruebas · 27 de diciembre de 2026

## Entorno y alcance reproducible

- Revisión inicial `8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea`, misma versión declarada por VERSION, dist/client/version.json y [producción](https://dofusforge.com/version.json). El grafo histórico se generó en `24b45aec`; se contrastó con router y componentes de la revisión. La base no incluye las ediciones simultáneas posteriores en este checkout.
- Worker local de Wrangler sobre el artefacto existente a 127.0.0.1:4173, sin compilación del producto. Producción para confirmar entrega HTTP, assets, el viaje público y rendimiento. Chromium headless 156.0.8078.4, DPR 1, vistas en píxeles CSS. En recorridos se usó reducción de movimiento y se bloquearon publicidad, analítica y escrituras; se permitieron lecturas públicas. En Lighthouse se usó su navegación predeterminada en producción.
- Para repetir la auditoría, servir el build de la revisión con el comando de preview del proyecto. Abrir un perfil de navegador limpio por idioma. Esperar `html[data-hydrated]`, la clase elegida y, para medir geometría, la primera `.workshop-slot` visible. Volver al inicio del scroll después de cada resize. Para el catálogo esperar `.catalog-card .catalog-result-open`; el encabezado prerenderizado por sí solo no es condición de éxito.
- La comparación de referencia y la aplicación de candidatos se hicieron solo sobre borradores efímeros. La navegación real por una build y su autor se comprobó en producción. Las rutas privadas se registran tal como las ve un visitante.

## Capturas por recorrido

| Evidencia | Qué comprobar |
|---|---|
| [Entrada pública de escritorio](taller-publico.jpg), [1440 local](taller-1440.jpg), [1920 local](taller-1920.jpg), [Mineral](mineral.jpg) | Clase antes de empezar, doble panel y diferencia de tema. Usar el caso público o la siguiente captura móvil para juzgar arte servido por CDN. |
| [320 local](taller-320.jpg), [390 local](taller-390.jpg), [390 listo en producción](taller-movil-listo.jpg), [estadísticas móvil](estadisticas-movil.jpg) | Acciones repetidas entre cabecera y pie, cuatro cifras rápidas y cambio de pestaña. El sexto Dofus a 320 cae bajo el pliegue; su extremo se comprobó por geometría DOM. |
| [Catálogo EN](catalogo.jpg), [catálogo público ES](catalogo-publico.jpg), [inspección táctil](inspeccion-tactil.jpg) | Llaves visibles en la instrucción, foco de búsqueda, líneas, delta y CTA. |
| [Encargo amplio](encargo-1440.jpg), [encargo estrecho](encargo-320.jpg) | Objetivos frente a reglas, altura que ocupa el encabezado y pie persistente. |
| [Búsqueda](busqueda.jpg), [candidata durante el templado](resultados.jpg), [resultado final](resultado-final.jpg), [equipo aplicado](taller-aplicado.jpg) | Son instantes de ejecuciones reales. Distinguir la candidata parcial de la pantalla final. El encargo de un mínimo puede resolverse con equipos distintos. |
| [Explorar](movil-explore.jpg), [Comunidad](movil-community.jpg), [Eventos](movil-events.jpg) | Posición de la primera tarjeta, composición del podio y estados de filtrado. El 404 del documento de Comunidad se verificó en la respuesta HTTP. |
| [Sets](movil-sets.jpg), [Runas](movil-runes.jpg) | Jerarquía editorial móvil. La medición de la tabla corresponde a la sección de transcendencia, más abajo en la página. |

## Geometría del taller

Orden de idiomas en la segunda columna: ES / EN / FR / PT. Las dos últimas columnas registran x, y y ancho en ES. Con 56 estados del taller ya cargado y 24 del encargo se obtuvieron 80 observaciones comparables. Se descartó como medida del equipo una primera serie de transiciones que aún mostraba la carga.

| Viewport | Ancho del documento | Equipo | Ficha de estadísticas |
|---|---|---|---|
| 320×568 | 323 / 323 / 323 / 323 | 17, 338, 286 | pestaña |
| 360×640 | 360 / 360 / 360 / 360 | 17, 338, 326 | pestaña |
| 375×667 | 375 / 375 / 375 / 375 | 17, 338, 341 | pestaña |
| 390×844 | 390 / 390 / 390 / 390 | 17, 338, 356 | pestaña |
| 414×896 | 414 / 414 / 414 / 414 | 17, 338, 380 | pestaña |
| 768×1024 | 768 / 768 / 768 / 768 | 17, 338, 734 | pestaña |
| 1024×768 | 1024 / 1024 / 1024 / 1024 | 17, 225, 461 | 499, 224, 509 |
| 1280×720 | 1280 / 1280 / 1280 / 1280 | 17, 225, 583 | 621, 224, 643 |
| 1440×900 | 1440 / 1440 / 1440 / 1440 | 17, 225, 659 | 697, 224, 727 |
| 1920×1080 | 1920 / 1920 / 1920 / 1920 | 17, 225, 888 | 926, 224, 978 |
| 2560×1440 | 2560 / 2560 / 2560 / 2560 | 17, 225, 1192 | 1230, 224, 1314 |
| 3840×2160 | 3840 / 3840 / 3840 / 3840 | 17, 225, 1802 | 1840, 224, 1984 |
| 844×390 | 844 / 844 / 844 / 844 | 17, 338, 810 | pestaña |
| 667×375 | 667 / 667 / 667 / 667 | 17, 338, 633 | pestaña |

En el encargo ES los rectángulos x, y, ancho, alto fueron 320 px → (0, 0, 320, 568) · 390 px → (0, 0, 390, 844) · 768 px → (16, 16, 736, 992) · 1024 px → (16, 16, 992, 736) · 1440 px → (60, 16, 1320, 868) · 844 px → (16, 16, 812, 358). Para distinguir reflujo de contenido oculto se inspeccionaron rectángulos de elementos y el área de scroll propia. El enlace de salto fuera de pantalla antes del foco y las herramientas desplazables lateralmente no se contabilizaron como botones perdidos.

## Barrido de entradas

Un GET y navegación a cada estado local ES de la tabla. El estado HTTP inicial y el cuerpo después de hidratar pueden diferir. El enlace al perfil existente se siguió además en producción.

| Ruta de prueba | HTTP local | Primer encabezado observado |
|---|---:|---|
| /es/ | 200 | Planificador de builds de Dofus 3 |
| /es/explore | 200 | Explorar builds |
| /es/community | 404 | La comunidad de la Forja |
| /es/events | 200 | Eventos |
| /es/my-builds | 200 | Mis Builds |
| /es/account | 200 | Mi perfil |
| /es/sets | 200 | Sets de Dofus 3 |
| /es/sets/lwo-set | 200 | Buhoset |
| /es/classes/cra | 200 | Guía de Ocra · Agilidad |
| /es/runes | 200 | Peso de las runas, runas de transcendencia y Dracorunas en Dofus 3.8 |
| /es/forge-guide | 200 | La Forjadora |
| /es/damage-guide | 200 | El daño en Dofus: fórmula y calculadora |
| /es/how-to-use | 200 | Cómo usar Dofus Forge |
| /es/shortcuts | 200 | Atajos y controles |
| /es/about | 200 | Acerca de Dofus Forge |
| /es/privacy | 200 | Política de Privacidad |
| /es/terms | 200 | Términos de Servicio |
| /es/build/466b28e3-5418-4c38-b69b-904d9277d309 | 200 | Eniripsa Intelligence-Agility 12/6/4 |
| /es/u/audit-unavailable | 200 | Perfil no encontrado |
| /es/c/00000000-0000-4000-8000-000000000000 | 200 | Colección no encontrada (puede ser privada o haber sido borrada). |
| /es/admin | 200 | Planificador de builds de Dofus 3 |
| /es/admin/ranks | 200 | Planificador de builds de Dofus 3 |
| /es/admin/reports | 200 | Planificador de builds de Dofus 3 |
| /es/admin/cosmetics | 200 | Planificador de builds de Dofus 3 |
| /es/pagina-inexistente | 404 | Planificador de builds de Dofus 3 |

Para DF-01 se repitió GET en producción y se obtuvo 404. El Worker de la revisión envía el shell al cliente incluso en 404. En la rama compartida aparecieron posteriormente cambios en prerender, rutas y NotFoundPage. Deben verificarse sobre su propio artefacto antes de cerrar DF-01/19.

## Matriz automática de accesibilidad

axe-core vía @axe-core/playwright, etiquetas wcag2a, wcag2aa, wcag21a, wcag21aa y wcag22aa. ES en Tinta 390×844 táctil. FR en Mineral 1280×720. Ocho estados por combinación. Cero significa que el motor no devolvió violaciones bajo esas etiquetas en ese estado.

| Estado | Violaciones por regla y número de nodos |
|---|---|
| es-dark-inicio | 0 |
| es-dark-explore | 0 |
| es-dark-community | 0 |
| es-dark-sets | 0 |
| es-dark-runes | scrollable-region-focusable (serious, 1) |
| es-dark-events | 0 |
| es-catalog | 0 |
| es-forge | 0 |
| fr-light-inicio | 0 |
| fr-light-explore | 0 |
| fr-light-community | 0 |
| fr-light-sets | target-size (serious, 1) |
| fr-light-runes | 0 |
| fr-light-events | 0 |
| fr-catalog | 0 |
| fr-forge | 0 |

La tabla de runas midió 358 px de cliente y 371 de contenido. El enlace X en la muestra FR de Sets midió 6,67×24 px. Se mantuvo el foco en búsqueda al simular una reducción de viewport de 390×844 a 390×440. Se verificó regreso del foco al botón Ajustes por Esc. Esto no sustituye lector de pantalla/IME nativos.

## Rendimiento · datos por pasada

Producción /es, caché de navegador desactivada, series alternadas por perfil. D=1440×900, 20 Mbit/s, 30 ms, CPU 1×. M=390×844, 4 Mbit/s, 120 ms, CPU 4×. FCP/LCP en segundos, CLS sin unidad. La columna «primer bloque» corresponde a una **segunda navegación independiente** con igual perfil y número de pasada: esperar fin de la respuesta equipment ES, pulsar primera ranura visible y esperar primer selector de objeto visible. Se verificó el número de tarjetas presentes.

| Pasada | FCP s | LCP s | CLS | Primer bloque s | Objetos |
|---|---:|---:|---:|---:|---:|
| D1 | 1,536 | 1,536 | 0,007 | 2,905 | 20 |
| M1 | 4,496 | 4,496 | 0,046 | 19,446 | 20 |
| D2 | 0,68 | 0,68 | 0,015 | 2,651 | 20 |
| M2 | 4,144 | 4,144 | 0,033 | 16,54 | 20 |
| D3 | 0,588 | 0,588 | 0,011 | 2,356 | 20 |
| M3 | 2,944 | 3,168 | 0,03 | 11,426 | 20 |

La serie de pinturas observó entradas buffered de paint, largest-contentful-paint y layout-shift. CLS se calculó como máximo por ventana (separación <1 s, duración <5 s, sin interacción reciente). La observación acabó entre 2,7 y 3,4 s de navegación en escritorio y entre 12,7 y 15,5 s en móvil. Algunas respuestas de datos seguían en vuelo al finalizar la primera serie. Por eso no se comparan sumas de red parciales de escritorio y móvil.

**Lighthouse independiente.** CLI 13.9.1, Chrome 156, URL final https://dofusforge.com/es, solo categoría performance, formFactor mobile, throttlingMethod simulate, RTT 150 ms, throughput configurado 1638,4 Kbit/s, ralentización CPU 4×. Navegación sin interacción. FCP/LCP 1150,404 ms; TBT 1424,5 ms; CLS 0,000459; score 0,73. El total transferido fue 2 731 533 B. No se dispone de p75 de campo; PSI público contestó HTTP 429.

## Reproducciones cortas

1. **DF-02.** Bloquear la carga de /data/en/equipment.json en un contexto limpio. Abrir inicio, leer el estado de datos y buscar el reintento. Restaurar red y recargar como control.
2. **DF-03/05/12.** Iop nivel 200 → sombrero vacío → inspeccionar Creaking Tree Hat/Sombrero Soifam, leer condiciones → equipar → Deshacer/Rehacer. Repetir con teclado y a 390 px. Abrir hechizos y tratar de activar desde teclado el dato cuyo texto invita a pasar el ratón.
3. **DF-06.** Con la clase elegida abrir Comparar, leer el vacío antes de fijar la referencia. Fijar A, cambiar el sombrero y comprobar los deltas de PA/PV y la pieza que difiere. Abrir Compartir y verificar que el enlace reabre el equipo.
4. **DF-07/16.** Abrir La Forjadora sin cuenta, elegir Iop, intensidad rápida y mínimo de PA. Encender, observar candidata y templado, desplegar las piezas, aplicar. Repetir con «wand»/Enter en la búsqueda para fijar arma. El resultado incluyó «Weapon · level 200 · pinned». Otra pasada apagada durante búsqueda devolvió al encargo con PA. La configuración y la semilla influyen en el resultado.
5. **Estados de cuenta y catálogo.** Se recorrieron registro y recuperación sin enviar formularios; al entrar en recuperación se observaron campo de email, acción deshabilitada y vuelta al acceso. Una búsqueda deliberadamente vacía de resultados mostró 0 items, explicación y «Reset filters». Se verificaron controles de runa en la ficha del sombrero. No se alteró una cuenta real.

## Barrido adicional por destino

Chromium local, ES, puntero táctil y catorce geometrías por destino, las mismas de la matriz del taller. En esta serie se comprobó el ancho del documento, que no detecta por sí solo controles truncados dentro de un scroll interno. Se verificó que cada ruta mostrara el encabezado esperado antes de redimensionar.

| Destino | Geometrías | Casos con ancho de documento mayor que el viewport |
|---|---:|---:|
| /es/explore | 14 | 0 |
| /es/community | 14 | 0 |
| /es/events | 14 | 0 |
| /es/sets | 14 | 0 |
| /es/sets/lwo-set | 14 | 0 |
| /es/classes/cra | 14 | 0 |
| /es/runes | 14 | 0 |
| /es/damage-guide | 14 | 0 |
| /es/forge-guide | 14 | 0 |
| /es/how-to-use | 14 | 0 |
| /es/about | 14 | 0 |
| /es/shortcuts | 14 | 0 |
| /es/privacy | 14 | 0 |
| /es/terms | 14 | 0 |
| /es/account | 14 | 0 |
| /es/my-builds | 14 | 0 |
| /es/build/466b28e3-5418-4c38-b69b-904d9277d309 | 14 | 0 |
| /es/u/breakerv | 14 | 0 |

Total: 252 geometrías en 18 destinos. Los perfiles y fichas públicos se identifican aquí con los mismos datos visibles para el visitante.

<a id="contraprueba-de-0467"></a>

## Contraprueba de 0.4.67

Al cierre, el endpoint público de versión seguía dando **0.4.66** y el GET público de Comunidad devolvía **404**. El checkout de dev recibió cambios de otros trabajos. Se cotejó el código hasta `22434e7e` con el artefacto compilado ya disponible, que declara **0.4.67**. Se sirvió con un Worker local independiente. El sello del artefacto es anterior al último commit inspeccionado: solo se atribuye al artefacto lo que se observó en navegador. Estas pruebas evitan reabrir trabajo ya hecho sin alterar la línea base pública.

| Caso de 0.4.66 | Observación independiente en el candidato | Estado para 0.5.0 |
|---|---|---|
| DF-01 · Comunidad | GET y HEAD 200 en /community, /en/community, /es/community, /fr/community y /pt/community. Cambio de routing `4796a2ad`. | Verificar estos enlaces tras desplegar. |
| DF-02 · reintento | Fallo inducido en equipment EN → «Retry» → restablecer recurso → clic → catálogo con 20 tarjetas y 387 resultados. `456da4c4`. | Reintento principal verificado. Completar cambio de idioma en vuelo y borrador ya equipado. |
| DF-05 · texto del catálogo | Se inspeccionó la instrucción en ocho combinaciones, cuatro idiomas por ratón/táctil. Cada una usó el nombre traducido. Las táctiles describieron el botón de fijar y las de escritorio el clic derecho. `9ec67e54`. | Caso de interpolación verificado; repetir al desplegar. |
| DF-06 · referencia ausente | Con Iop 200 sin B se leyó «The reference build is missing», el nombre de A y las dos salidas pertinentes. `9ec67e54`. | Estado que motivó el hallazgo corregido. |
| DF-07 · calidad cero | Un nuevo encargo rápido de 12 PA mostró «Goal met · 1/1», «Right on target» y 12/12. Calidad tiene control desplegable y crear cuenta usa acción secundaria. La búsqueda devolvió 14 piezas en esta pasada. `963ad4b8`. | Caso exacto corregido. Completar validación de déficit y modo daño con jugadores. [Captura 0.4.67](dev-forjadora.jpg) |
| DF-08 · tabla de runas | En 390×844 el contenedor identificado «Runas de transcendencia por rango» tuvo tabindex 0. Flecha derecha recorrió los 13 px restantes. Axe ES/Tinta no reportó violaciones en la página. `9ec67e54`. | Reproducción original resuelta. |
| DF-10 · enlace X | FR/Mineral, 1280×720, blanco medido de 44×44 px. Axe no reportó violaciones en Sets. `9ec67e54`. | Reproducción original resuelta. |
| DF-19 · URL desconocida | /es/pagina-inexistente dio 404 y H1 «Esta página no existe», con salidas a planificador, Explorar y Comunidad. `4796a2ad`. | Caso ES resuelto; verificar enlaces compartidos al desplegar. |
| DF-20 · nombre de la build | A 390 px el primer hijo de la tarjeta en Explorar es H2 con el nombre completo, de y=598 a y=676. La sugerencia de idioma del navegador apareció debajo en la primera visita. `596490bf`, `7dbc984d`. | El nombre ya se lee antes que la ilustración. Validar también en biblioteca y con los cuatro idiomas. [Captura 0.4.67](dev-explorar.jpg) |

**Qué sigue abierto.** DF-04 conserva el mismo origen del equipo (x=17, y=338 a 390 px) y DF-09 conserva 323 px de documento a 320. DF-03 sigue respaldado por los disparadores de ratón del componente. Para DF-11 se inspeccionó el cambio de arranque `8e17b383`; la secuencia EN → idioma del catálogo sigue presente. Los tiempos de laboratorio son de 0.4.66. DF-16 sigue siendo una propuesta: la captura nueva mejora la explicación individual, pero aún deja media composición vacía con una candidata. El código también incorpora veto táctil por pulsación larga (`9d8b949c`). En /es/streaks se comprobó 200 y «Cómo funcionan las rachas». Los flujos privados nuevos de administración se registraron solo por código.

