# 09 · Registro individual de hallazgos

20 decisiones trazables al producto 0.4.66. Los problemas de servidor, carga y foco se incluyen por su efecto directo sobre quien intenta usar la interfaz. P0 se reserva para un impedimento crítico verificado. En esta muestra no se identificó ninguno. La confianza describe la evidencia del diagnóstico. La mejora esperada debe comprobarse después de su aprobación.

**Estado de entrega.** Los casos principales de DF-01/02/05/06/07/08/10/19/20 ya tienen corrección en el artefacto local 0.4.67. Las fichas conservan la evidencia de 0.4.66 y la aceptación completa, que abarca más casos que la contraprueba. La tarjeta individual de DF-16 hereda la explicación mejorada. La comparación entre alternativas sigue abierta. [Contraprueba de 0.4.67](evidence/README.md#contraprueba-de-0467)

| Prioridad | Decisiones |
|---|---|
| P1 | [DF-01](#df-01) · [DF-02](#df-02) · [DF-03](#df-03) · [DF-04](#df-04) · [DF-07](#df-07) · [DF-08](#df-08) · [DF-11](#df-11) |
| P2 | [DF-05](#df-05) · [DF-06](#df-06) · [DF-09](#df-09) · [DF-10](#df-10) · [DF-12](#df-12) · [DF-16](#df-16) · [DF-17](#df-17) · [DF-19](#df-19) · [DF-20](#df-20) |
| P3 | [DF-13](#df-13) · [DF-14](#df-14) · [DF-15](#df-15) |
| P4 | [DF-18](#df-18) |

[Cuaderno de evidencias](evidence/README.md) · [Secuencia de entrega](10-implementation-roadmap.md)

<a id="df-01"></a>

### DF-01 · Comunidad llega con HTTP 404

**P1 · Confirmado · navegación pública.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | /community · src/routes.ts, react-router.config.ts, src/worker/index.ts. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/worker/index.ts#L56) |
| Evidencia y estado actual | Entrada directa a /es/community en Chromium local y producción. GET 404, H1 «La comunidad de la Forja». La base omite community de STATIC_PAGES y CLIENT_ONLY. |
| Problema y justificación | La pantalla se hidrata y el podio es utilizable, pero el documento comunica recurso inexistente a clientes de enlaces. Un jugador que comparte la comunidad depende de que el receptor pueda abrir correctamente su destino. |
| Cambio y resultado visual esperado | Servir el documento correcto y conservar el encabezado y el podio actuales. Si falla la consulta semanal, mantener visible el destino y su reintento. |
| Beneficio | Una entrada estable al abrir, recargar o compartir. |
| Rendimiento, bundle, memoria y red | Baja. Reutilizar el documento de la ruta. Comprobar tamaño/tiempo de prerender y frescura del podio. |
| Accesibilidad y responsive | El H1 y el orden de lectura deben ser los mismos por navegación directa e interna. Sin cambios de geometría. |
| Complejidad estimada, dependencias y riesgos | Baja-media · enrutado de documentos y política de caché. Riesgo de devolver 200 a URLs realmente inválidas. Hay trabajo paralelo sobre esta ruta: verificarlo antes de programar otra corrección. |
| Aceptación | GET y HEAD 200 en raíz y cuatro prefijos, navegación interna y recarga conducen a la misma vista. Un slug desconocido sigue devolviendo 404. |

<a id="df-02"></a>

### DF-02 · Recuperar el catálogo sin abandonar la build

**P1 · Confirmado · error y recuperación.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | Taller · src/store/dataStore.ts, features/workshop/WorkshopBar.tsx, equipment/EquipmentGrid.tsx. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/store/dataStore.ts#L91) |
| Evidencia y estado actual | Al abortar /data/en/equipment.json, el breadcrumb mostró «Error loading data», la grilla siguió visible y el conjunto de botones de reintento estaba vacío. Al restablecer red y recargar se recuperó. |
| Problema y justificación | La ranura conserva apariencia interactiva mientras falta su fuente de datos. Obliga a deducir que el siguiente paso es recargar. |
| Cambio y resultado visual esperado | Añadir un aviso breve y «Reintentar» sobre la grilla o al abrir la primera ranura. Mantener clase, nivel, equipo y filtros; un solo estado pendiente por idioma. |
| Beneficio | Retomar la compra simulada sin perder el contexto ni confundir un fallo con cero objetos. |
| Rendimiento, bundle, memoria y red | Una petición de recuperación por acción, con deduplicación y reutilización de caché; sin sondeo. |
| Accesibilidad y responsive | Anuncio de error y de recuperación, foco estable; en móvil el aviso cabe sobre la primera ranura. |
| Complejidad estimada, dependencias y riesgos | Media · dataStore.load y recuperación del catálogo. Vigilar respuestas viejas después de cambiar idioma y duplicación de avisos. |
| Aceptación | Fallar EN y luego ES, restaurar red y reintentar sin recargar. Aparecen objetos en el idioma elegido, borrador intacto y un único anuncio de éxito. |

<a id="df-03"></a>

### DF-03 · Explicaciones de daños y potencia accesibles sin ratón

**P1 · Confirmado · interacción y accesibilidad.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | Hechizos y estadísticas · features/spells/DamageHover.tsx, stats-panel/StatsOverview.tsx, ui/Tooltip.tsx. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/spells/DamageHover.tsx#L36) |
| Evidencia y estado actual | El árbol de hechizos pide pasar el ratón. DamageHover conecta mouseenter/mouseleave a un span. StatsOverview envuelve el total con potencia en un tooltip de group-hover. |
| Problema y justificación | El jugador puede leer el total con teclado o toque pero no invocar regularmente la explicación local de sus factores. El dato que justifica una inversión queda condicionado al dispositivo. |
| Cambio y resultado visual esperado | Hacer que el valor con desglose abra el mismo detalle por Enter/toque; Esc y volver cierran. En móvil presentar una ficha compacta junto al dato o desde abajo. Mantener hover rápido de escritorio. |
| Beneficio | Rastrear daño base, potencia y bonificaciones con los mismos números en cualquier modo. |
| Rendimiento, bundle, memoria y red | Reusar damageBreakdown y montar una sola ficha activa. Sin consultas; comprobar coste al abrir listas extensas. |
| Accesibilidad y responsive | Nombre que incluya hechizo y tipo de daño, retorno de foco y cierre accesible. Limitar altura del detalle en paisaje. |
| Complejidad estimada, dependencias y riesgos | Media · valores explicables, control de foco y posicionamiento. Evitar cientos de tabulaciones repetidas y foco atrapado dentro de otro modal. |
| Aceptación | Abrir un normal, un crítico y una característica potenciada mediante teclado, toque y ratón. Mismos valores, cierre con Esc/volver y siguiente elemento alcanzable en 320×568. |

<a id="df-04"></a>

### DF-04 · Recuperar altura de trabajo en el taller móvil

**P1 · Confirmado en geometría · hipótesis de distribución.** Confianza alta para duplicación, media para solución.

| Campo | Registro |
|---|---|
| Vista y componente | Taller móvil · WorkshopBar, WorkshopMobileNav y StatsQuick. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/workshop/WorkshopBar.tsx#L183) |
| Evidencia y estado actual | En ES 390×844 equipo a y=338. En 844×390 también y=338. Forjar, comparar y publicar están en la cabecera y en el pie. |
| Problema y justificación | Acciones repetidas consumen altura antes del objeto que se quiere cambiar. En paisaje quedan 52 px bajo el comienzo del equipo antes de la superposición inferior. |
| Cambio y resultado visual esperado | Concentrar esos tres destinos en la barra inferior. Dejar nombre/nivel y acciones de edición/compartir en la cabecera. Conservar los cuatro valores rápidos y acceso a herramientas. |
| Beneficio | Más equipo visible y un blanco estable por acción frecuente. |
| Rendimiento, bundle, memoria y red | Solución CSS/composición con los mismos handlers. Sin red ni segundo montaje de escena. |
| Accesibilidad y responsive | Mantener etiquetas de la barra, orden de tabulación único, estado seleccionado y safe-area. Comprobar altura reducida. |
| Complejidad estimada, dependencias y riesgos | Media · navegación de taller y densidad de cabecera. Riesgo de ocultar Deshacer o compartir al compactar. |
| Aceptación | En 390 y en 844×390 el equipo comienza al menos 40 px antes que en la base. Cada acción sigue disponible con una activación desde su ubicación principal, sin tapar el foco. |

<a id="df-05"></a>

### DF-05 · Interpolar la ayuda de fijación del catálogo

**P2 · Confirmado · internacionalización.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | Catálogo · equipment/ItemCatalog.tsx, catalog_items_hint en los cuatro locales. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/equipment/ItemCatalog.tsx#L232) |
| Evidencia y estado actual | La captura EN muestra «pin for {{forge}}». El componente invoca t sin el parámetro y las cuatro plantillas lo requieren. |
| Problema y justificación | Aparece sintaxis interna dentro de una instrucción de juego. Además, la frase de clic derecho describe mal la vía táctil existente. |
| Cambio y resultado visual esperado | Resolver el nombre localizado de la Forjadora en esa línea. Para táctil describir el botón de fijar/inspeccionar. Mantener la instrucción sobre los resultados. |
| Beneficio | La instrucción coincide con lo que el jugador puede hacer. |
| Rendimiento, bundle, memoria y red | Cambio de texto/selección de ayuda; sin peticiones adicionales. |
| Accesibilidad y responsive | Conservar el nombre accesible del botón de fijación, permitir salto de línea en FR/PT. |
| Complejidad estimada, dependencias y riesgos | Baja · claves ya presentes y capacidad de inspección existente. Riesgo de traducir literalmente el nombre propio en cada módulo. |
| Aceptación | Ver los cuatro catálogos con ratón y toque: cero llaves visibles, nombre localizado y gesto realizable. |

<a id="df-06"></a>

### DF-06 · Identificar qué lado falta en el comparador

**P2 · Confirmado · estado vacío.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | Taller → Comparar · features/compare/ComparePanel.tsx. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/compare/ComparePanel.tsx#L219) |
| Evidencia y estado actual | Con Iop elegido aparece «Pick a class in the workshop» y en el mismo panel «Set my current build as the reference». La misma rama maneja la ausencia de A y la de B. |
| Problema y justificación | La instrucción hace volver a una tarea terminada; lo que falta en ese estado es B. |
| Cambio y resultado visual esperado | Si hay A, mostrar su nombre/nivel arriba y pedir fijar o pegar B. Si falta A, orientar a elegir clase. Dejar la acción primaria debajo del hueco correspondiente. |
| Beneficio | Poder comparar una primera compra sin interpretar qué ocurrió con la clase. |
| Rendimiento, bundle, memoria y red | Una rama de presentación y texto; mismos snapshots y cálculo. |
| Accesibilidad y responsive | Título y acción legibles sin color. En móvil A y B en secuencia de lectura. |
| Complejidad estimada, dependencias y riesgos | Baja · selector de build y cuatro locales. Riesgo de confundir «fijar referencia» con fijar pieza para La Forjadora. |
| Aceptación | Verificar sin clase, con A sola, con A/B e importación inválida. Fijar A, equipar el sombrero y obtener +1 PA, +400 PV en la muestra. |

<a id="df-07"></a>

### DF-07 · Explicar un encargo cumplido con calidad cero

**P1 · Confirmado en presentación · interpretación por validar.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | La Forjadora → resultados · ResultCard en OptimizerModal.tsx y optimizer_quality_hint. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/optimizer/OptimizerModal.tsx#L1572) |
| Evidencia y estado actual | Resultado real: Masterpiece, Meets every minimum, Quality 0 y AP 12/12. La ayuda del score vive en title y describe negativo y positivo; el cero queda sin explicación. |
| Problema y justificación | La tarjeta da dos señales difíciles de conciliar. El texto de cuenta y el CTA secundario compiten con cargar la candidata. |
| Cambio y resultado visual esperado | Primera línea «Objetivos cumplidos», debajo 12/12 PA. Añadir la interpretación exacta del score según encargo y modo, accesible por activación. Dar máxima jerarquía a cargar, con guardar en cuenta debajo. |
| Beneficio | Aceptar una solución sabiendo qué condición satisface y qué expresa la cifra de calidad. |
| Rendimiento, bundle, memoria y red | Usar requirementsMet, requirementsTotal, score y modo ya calculados. Sin worker adicional, sin contador animado. |
| Accesibilidad y responsive | Cumplimiento con texto e icono. En 320 el objetivo y aplicar deben preceder a la invitación de cuenta. |
| Complejidad estimada, dependencias y riesgos | Media · confirmar semántica del cero con los responsables del motor para stats y daño. Evitar llamar óptimo a una primera solución válida. |
| Aceptación | Revisar un caso exacto, uno incompleto, uno con excedente y modo daño. Cada tarjeta explica cumplimiento y métrica sin depender de hover ni prometer optimalidad. |

<a id="df-08"></a>

### DF-08 · Hacer operable la tabla horizontal de transcendencia

**P1 · Confirmado · accesibilidad.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | /runes · RuneWeightsPage, #transcendence > .rd-table-scroll. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/pages/RuneWeightsPage.tsx#L157) |
| Evidencia y estado actual | 390×844 ES/Tinta: axe scrollable-region-focusable, impacto serious. Ancho cliente 358, contenido 371, tabindex −1 y cero descendientes enfocables. |
| Problema y justificación | El teclado no tiene una entrada explícita para controlar el scroll horizontal donde termina la tabla. |
| Cambio y resultado visual esperado | Dar al contenedor desbordado un punto de foco con nombre, indicador visible y desplazamiento por teclado. Mantener la tabla y sus encabezados. |
| Beneficio | Consultar la última columna sin depender del gesto lateral. |
| Rendimiento, bundle, memoria y red | Marcado y CSS pequeños, sin duplicar tabla ni datos. |
| Accesibilidad y responsive | Verificar foco, flechas y salida por Tab, zoom y ambos temas. Evitar una parada extra cuando cabe entera. |
| Complejidad estimada, dependencias y riesgos | Baja · patrón rd-table-scroll. Riesgo de múltiples regiones sin nombre en guías largas. |
| Aceptación | A 320/390 y zoom equivalente, entrar, leer la última columna y salir con teclado; axe no marca la regla. Repetir en FR/Mineral. |

<a id="df-09"></a>

### DF-09 · Encajar el sexto Dofus a 320 px

**P2 · Confirmado · reflujo.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | Taller · EquipmentGrid, .workshop-dofus-row. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/equipment/EquipmentGrid.tsx#L504) |
| Evidencia y estado actual | Documento de 323 px en viewport de 320 en los cuatro idiomas después de cargar equipo. El botón de la fila alcanza x323. El móvil fija las seis ranuras a 44 px. |
| Problema y justificación | El extremo de la fila sobresale de la superficie útil. Tapar el overflow ocultaría una parte alcanzable de la ranura. |
| Cambio y resultado visual esperado | Reducir primero el espacio lateral y el gap locales; usar dos filas de tres si ya no caben seis blancos cómodos. Conservar orden y regla de primera ranura. |
| Beneficio | Ver y seleccionar cada Dofus, incluido el último. |
| Rendimiento, bundle, memoria y red | Solo distribución del grupo. Sin red, memoria de imágenes ni nuevo cálculo. |
| Accesibilidad y responsive | Blancos táctiles y secuencia DOM 1–6 estables. Comprobar también el documento bajo un modal abierto. |
| Complejidad estimada, dependencias y riesgos | Baja · CSS y tamaños por ranura. Riesgo de romper arrastre o la distinción de la primera ranura. |
| Aceptación | Documento 320 en ES/EN/FR/PT con seis blancos visibles y operables en vacío y ocupado. Sin recortar el foco ni añadir desborde a 360. |

<a id="df-10"></a>

### DF-10 · Aumentar el área del enlace X del pie

**P2 · Confirmado · tamaño de objetivo.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | /sets y shell compartido · SiteFooter. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/components/SiteFooter.tsx#L90) |
| Evidencia y estado actual | FR/Mineral, 1280×720: <a> con nombre accesible y texto X medía 6,67×24. axe target-size informó diámetro libre 18 px. |
| Problema y justificación | Un destino real queda demasiado cerca de sus vecinos para una pulsación fiable. |
| Cambio y resultado visual esperado | Ampliar el área de enlace en el propio pie mediante padding o ancho mínimo y espacio entre destinos. Conservar el rótulo y nombre. |
| Beneficio | Abrir el canal deseado sin seleccionar el adyacente. |
| Rendimiento, bundle, memoria y red | Solo CSS. |
| Accesibilidad y responsive | 24×24 o espaciado equivalente como mínimo comprobado; centrar el foco en el blanco completo. No forzar dos columnas en móvil. |
| Complejidad estimada, dependencias y riesgos | Baja · shell.css. Riesgo de partir la línea de redes en FR/PT. |
| Aceptación | Repetir caso FR a 1280 y 390; la regla target-size pasa y cada enlace conserva su caja de foco. |

<a id="df-11"></a>

### DF-11 · Acortar el tiempo hasta el primer objeto localizado

**P1 · Confirmado · rendimiento vinculado a tarea.** Confianza alta para la secuencia, media para el ahorro.

| Campo | Registro |
|---|---|
| Vista y componente | Taller · store/dataStore.ts, data/loaders.ts, data/localizeItems.ts. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/store/dataStore.ts#L71) |
| Evidencia y estado actual | En /es el segundo grupo de datos comienza después del inglés. Dos equipment sumaron 9,82 MB decodificados. Primera página de 20 objetos en móvil limitado: 11,43–19,45 s, tres pruebas de producción. |
| Problema y justificación | El contenido visible anticipa la capacidad de equipar. La tarea espera transferencia, lectura y render posteriores. Las cifras de pantalla inicial no representan esa espera. |
| Cambio y resultado visual esperado | Ensayar la carga concurrente tras conocer versión o dar prioridad al recurso de la ranura. Mantener estado local de «cargando objetos», idioma correcto y apertura sin salto. Evaluar payload diferencial solo si la prueba lo justifica. |
| Beneficio | Elegir una pieza antes con red/CPU limitadas y entender qué sigue cargando. |
| Rendimiento, bundle, memoria y red | La concurrencia puede subir pico de memoria y competir con LCP. Medir bytes, parseo y momento de disponibilidad; no añadir precarga indiscriminada. |
| Accesibilidad y responsive | Anuncio breve de carga sin bloquear navegación general. En móvil el cuadro de la pieza conserva tamaño. |
| Complejidad estimada, dependencias y riesgos | Media-alta · versión de juego, caché, localización y recomputación de stats. Riesgo de asociar efectos EN con objeto equivocado o mostrar datos antiguos. |
| Aceptación | Medir diez pares antes/después por perfil; meta inicial −20 % en la mediana móvil. Verificar EN y segundo idioma, cambio en vuelo, caché caliente, mismo cálculo y peso recibido documentado. |

<a id="df-12"></a>

### DF-12 · Subir el cambio de estadísticas en la inspección táctil

**P2 · Hipótesis sustentada en composición.** Confianza alta para el orden, media para preferencia.

| Campo | Registro |
|---|---|
| Vista y componente | Catálogo móvil · ItemCatalog e ItemFactsList. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/equipment/ItemCatalog.tsx#L353) |
| Evidencia y estado actual | Captura a 390: título, todas las líneas del sombrero y descripción narrativa preceden a «En tu equipo». El primer delta de PV aparece hacia y=660. El CTA de equipar ya es accesible al pie. |
| Problema y justificación | Se tienen que recorrer atributos sin contexto antes de saber si esa compra resuelve el objetivo del personaje. |
| Cambio y resultado visual esperado | Tras nombre y nivel colocar «En tu equipo», con cambios relevantes y condiciones bloqueantes. Después todas las líneas y descripción plegable. Conservar volver y el CTA estable. |
| Beneficio | Comparar +400 PV/+1 PA de inmediato sin perder la ficha para inspección profunda. |
| Rendimiento, bundle, memoria y red | Reordenar la misma estructura de datos. Evitar calcular dos veces deltas para móvil y escritorio. |
| Accesibilidad y responsive | Orden DOM y visual deben coincidir, signos más texto. Mostrar primera diferencia útil en 390 y mantener acceso a condiciones con teclado. |
| Complejidad estimada, dependencias y riesgos | Baja-media · composición del catálogo y foco al volver. Riesgo de confundir delta de equipo con efectos intrínsecos de la pieza. |
| Aceptación | En la muestra, nombre, al menos PV y PA, y el botón de equipar son accesibles antes del relato; al volver se conserva búsqueda y posición. |

<a id="df-13"></a>

### DF-13 · Definir qué capa decide los tamaños y estados compartidos

**P3 · Riesgo · escalabilidad del sistema.** Confianza alta para la coexistencia, media para su impacto.

| Campo | Registro |
|---|---|
| Vista y componente | Sistema · src/index.css, ui/design-v04.css, ui/Modal.tsx, ui/shell.css. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/ui/design-v04.css#L35) |
| Evidencia y estado actual | Hay valores de paleta históricos y activos, mínimos globales de icono por rol de diálogo, estilos en línea de transición y controles de módulo con medidas propias. |
| Problema y justificación | Un cambio aparentemente local puede variar todos los botones con aria-label o dejar una variante Mineral con valor anterior. |
| Cambio y resultado visual esperado | Documentar la propiedad de seis decisiones al tocar un componente: superficie, texto, foco, mínimo táctil, capa y duración. Reutilizar variantes solo entre dos consumidores equivalentes. |
| Beneficio | Un mismo gesto sigue siendo reconocible en Catálogo, Ajustes y Forjadora al crecer el producto. |
| Rendimiento, bundle, memoria y red | Sin runtime nuevo. Migración oportunista de selectores repetidos, con diferencia de CSS medida. |
| Accesibilidad y responsive | Comprobar ambos temas, foco, reducción de movimiento y botones largos en 320/700/1024. |
| Complejidad estimada, dependencias y riesgos | Baja por componente · depende del cambio que lo toque. Riesgo de alterar jerarquía de varias capas con un único selector. |
| Aceptación | Comparar antes/después de dos consumidores en ambos temas y documentar el dueño de cada valor. Ningún efecto colateral en un tercer modal de control. |

<a id="df-14"></a>

### DF-14 · Limitar la distancia entre atributo y cifra en ultrapanorámico

**P3 · Preferencia ergonómica · hipótesis.** Confianza media.

| Campo | Registro |
|---|---|
| Vista y componente | Taller de escritorio · grilla de BuilderPage y StatsOverview. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/pages/BuilderPage.tsx#L404) |
| Evidencia y estado actual | En 1440 el panel derecho mide 727 px; en 3840 alcanza 1984. Siguen siendo las mismas columnas de datos. |
| Problema y justificación | Seguir una fila larga de izquierda a derecha exige más recorrido ocular. No se midieron tiempos de lectura de personas. |
| Cambio y resultado visual esperado | Ensayar ancho máximo compartido de la pareja de paneles, centrada. Probar inicialmente 1600–1800 px y conservar lado preferido de la ficha. |
| Beneficio | Comparar resistencias y piezas sin perder la fila ni cambiar el encuadre del personaje. |
| Rendimiento, bundle, memoria y red | Una regla de contención. Sin elementos, red o memoria adicionales. |
| Accesibilidad y responsive | Mantener zoom/reflujo y el orden elegido por el usuario. Comparar 1920, 2560 y 3840. |
| Complejidad estimada, dependencias y riesgos | Baja · layout principal. Riesgo de desperdiciar espacio útil para usuarios con escalado o aumentar scroll vertical. |
| Aceptación | Prototipo futuro evaluado con tarea de cinco resistencias, ficha a ambos lados, y ninguna pérdida de datos respecto a 1440. |

<a id="df-15"></a>

### DF-15 · Dar prioridad a la continuidad del borrador en Acceso

**P3 · Preferencia editorial · identidad y claridad.** Confianza media.

| Campo | Registro |
|---|---|
| Vista y componente | AuthModal / AccessParts · acceso desde taller y publicación. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/auth/AccessParts.tsx#L23) |
| Evidencia y estado actual | El diálogo EN incluye «Your ideas deserve a home», «Your build stays open», Iop · 200 y un retorno explícito. En una sesión separada se compartió por enlace sin cuenta. |
| Problema y justificación | La frase genérica ocupa más atención que la respuesta concreta a «¿qué pasa con mi equipo?». Guardar en nube y compartir una instantánea pueden parecer la misma operación. |
| Cambio y resultado visual esperado | Poner nombre/nivel y continuidad encima del formulario; especificar publicar o guardar en la cuenta en el punto pertinente. Mantener volver y acceso federado. |
| Beneficio | Distinguir dónde queda la build y poder continuar como visitante. |
| Rendimiento, bundle, memoria y red | Solo jerarquía de contenido y traducciones. |
| Accesibilidad y responsive | Descripción asociada al formulario, retorno al disparador y menor altura de lectura en móvil. |
| Complejidad estimada, dependencias y riesgos | Baja · revisar terminología en cuatro idiomas. Riesgo de prometer sincronización o recuperación que el flujo no haga. |
| Aceptación | Desde taller y desde publicar se entiende qué se conserva y qué requiere cuenta. Volver devuelve al mismo equipo sin enviar credenciales. |

<a id="df-16"></a>

### DF-16 · Comparar candidatas por objetivos y piezas que difieren

**P2 · Hipótesis de mejora visual.** Confianza media.

| Campo | Registro |
|---|---|
| Vista y componente | La Forjadora · Forged y ResultCard en OptimizerModal.tsx. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/optimizer/OptimizerModal.tsx#L1865) |
| Evidencia y estado actual | Forged presenta la mejor y hasta cuatro alternativas separadas. En la prueba de un mínimo solo hubo una candidata y media composición quedó disponible. No se midió una decisión real entre cinco. |
| Problema y justificación | Con varias tarjetas el jugador debe memorizar filas y piezas para reconocer un intercambio. Con una, la misma grilla deja espacio sin función. |
| Cambio y resultado visual esperado | Una candidata usa una columna de lectura centrada. Con alternativas, al seleccionar una, alinear objetivo, mejor y elegida; mostrar solo las piezas distintas y conservar acceso a todas. |
| Beneficio | Saber por qué elegir otra candidata y cuál se aplicará. |
| Rendimiento, bundle, memoria y red | Derivar de los resultados ya recibidos al seleccionar. Máximo cinco, ninguna nueva simulación, RPC o gráfico. |
| Accesibilidad y responsive | En móvil filas apiladas y botón de detalle por candidata. Encabezados explícitos y estado de selección accesible. |
| Complejidad estimada, dependencias y riesgos | Media · resultados existentes, identidad de pieza y tratamiento de exos/Dracorunas. Riesgo de agrupar objetos iguales con modificaciones diferentes. |
| Aceptación | Verificar una, dos y cinco candidatas, empate, modificaciones en la misma pieza y resultado incompleto. El CTA aplica la candidata identificada. |

<a id="df-17"></a>

### DF-17 · Señalar la espera al abrir herramientas bajo demanda

**P2 · Confirmado en una apertura · riesgo bajo latencia.** Confianza media.

| Campo | Registro |
|---|---|
| Vista y componente | BuilderPage · Suspense en Hechizos, PvP, Compartir y diálogos diferidos. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/pages/BuilderPage.tsx#L344) |
| Evidencia y estado actual | En una lectura temprana Compartir solo tenía título/cerrar; con el módulo disponible mostró enlace, copiar y descargar. BuilderPage monta varios fallback nulos. |
| Problema y justificación | El usuario puede interpretar un panel vacío como un clic perdido. La duración depende de caché y red. |
| Cambio y resultado visual esperado | Reservar una línea de estado en el cuerpo del diálogo mientras llega el contenido; para el primer montaje sin marco, dar feedback en el disparador. Mantener cerrar disponible. |
| Beneficio | Saber que la acción fue recibida sin repetirla. |
| Rendimiento, bundle, memoria y red | Texto o placeholder estable, sin animación continua ni carga anticipada masiva. |
| Accesibilidad y responsive | role=status cuando corresponda, sin robar foco al completar. No duplicar anuncios en aperturas calientes. |
| Complejidad estimada, dependencias y riesgos | Baja-media · límites de Suspense; distinguir carga de módulo y de datos. Riesgo de parpadeo en respuesta instantánea. |
| Aceptación | Con retraso controlado de un chunk hay feedback, se puede cancelar y el foco regresa. Con caché caliente no hay flash ni doble solicitud. |

<a id="df-18"></a>

### DF-18 · Leer qué cambió entre dos versiones publicadas

**P4 · Oportunidad futura · producto/datos.** Confianza baja-media.

| Campo | Registro |
|---|---|
| Vista y componente | BuildDetailPage · historial/restauración y snapshot · ComparePanel. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/pages/BuildDetailPage.tsx#L236) |
| Evidencia y estado actual | El código distingue historial y comparación de referencias. El visitante puede abrir ficha y consultar el equipo, pero la prueba no incluyó restauración de versiones privadas. |
| Problema y justificación | A un creador o comprador puede costarle reconstruir qué alteró un parche de su build. La demanda no está validada. |
| Cambio y resultado visual esperado | Tras seleccionar dos versiones elegibles, mostrar fecha, piezas y objetivos que cambiaron. Definir primero qué versiones/snapshots son visibles y si se pueden leer sin ampliar permisos. |
| Beneficio | Explicar por qué cambió una recomendación y compartir evidencia legible. |
| Rendimiento, bundle, memoria y red | Calcular solo al solicitarlo. Si faltan snapshots o campos, estimar endpoint, transferencia y caché antes de diseño detallado. |
| Accesibilidad y responsive | Tabla semántica, signos y fechas localizadas; móvil por pieza, sin exigir radar. |
| Complejidad estimada, dependencias y riesgos | Alta/indeterminada · permisos, retención y compatibilidad de snapshots y versiones de juego. Riesgo de atribuir al jugador cambios por actualización del catálogo. |
| Aceptación | Entrevistar a creadores y comprobar acceso autorizado, antes/después reproducible y distinción de cambio de equipo frente a cambio de datos. Sin compromiso de implementación. |

<a id="df-19"></a>

### DF-19 · Explicar el destino inexistente en el idioma del enlace

**P2 · Confirmado · orientación y recuperación.** Confianza alta.

| Campo | Registro |
|---|---|
| Vista y componente | Fallback localizado de src/routes.ts y CatchAllRoute en la base. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/routes.ts#L45) |
| Evidencia y estado actual | /es/pagina-inexistente respondió 404 y mostró «Planificador de builds de Dofus 3». El comodín de idioma montaba BuilderPage. |
| Problema y justificación | Un enlace mal copiado parece una entrada normal al taller. El usuario pierde la pista de lo que buscaba. |
| Cambio y resultado visual esperado | Presentar una página breve con título localizado, explicación y salidas Taller/Explorar. Mantener el código HTTP y evitar exponer datos de entidades privadas. |
| Beneficio | Recuperarse de un enlace roto sin confundirlo con un borrador vacío. |
| Rendimiento, bundle, memoria y red | Fallback reutiliza shell y recursos existentes. |
| Accesibilidad y responsive | H1 informativo, foco inicial legible y dos destinos completos en móvil. |
| Complejidad estimada, dependencias y riesgos | Baja-media · router, Worker y prerender. Existe trabajo paralelo en NotFoundPage; verificarlo directamente. |
| Aceptación | Probar ruta mal escrita con y sin idioma, build privada y slug válido. Respuesta correcta y diferenciación de navegación sin filtrar existencia privada. |

<a id="df-20"></a>

### DF-20 · Identificar la build antes de recorrer su ilustración

**P2 · Hipótesis · exploración y jerarquía.** Confianza media.

| Campo | Registro |
|---|---|
| Vista y componente | ExplorePage · features/builds/BuildCard y BuildEquipmentPreview. [Fuente en 0.4.66](https://github.com/Wembie/dofus-forge/blob/8bd0a21ea2ad2dc5da4557f1673f36f1baf751ea/src/features/builds/BuildCard.tsx#L43) |
| Evidencia y estado actual | En la captura ES 390×844 la primera tarjeta empieza cerca de y598, y autor/clase/nivel preceden a la composición. El nombre de la build no se ve aún. |
| Problema y justificación | Quien evalúa varias alternativas depende de un identificador legible para volver a reconocerlas. |
| Cambio y resultado visual esperado | Colocar el nombre en el encabezado de la tarjeta sobre autor/clase/nivel. Conservar la ilustración y la actividad debajo. Evitar calcular stats ausentes en el listado. |
| Beneficio | Reconocer una variante y decidir si entrar antes de desplazarse por todo el equipo. |
| Rendimiento, bundle, memoria y red | Reordenar los datos ya cargados. Sin pedir detalles por tarjeta ni añadir una segunda imagen. |
| Accesibilidad y responsive | Enlaces diferenciados a build y autor, título largo a dos líneas con acceso al nombre completo. |
| Complejidad estimada, dependencias y riesgos | Baja-media · tarjeta compartida con perfil y biblioteca. Riesgo de degradar la densidad compacta o el orden de tabulación. |
| Aceptación | Ver nombre, clase y nivel de la primera tarjeta a 390 con filtros cerrados. Probar nombres largos en FR y la variante compacta. |
