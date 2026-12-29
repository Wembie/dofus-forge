# 05 · Responsive, accesibilidad e idiomas

## Matriz del taller con personaje elegido

Medición local con Yopuka/Iop nivel 200, sin piezas, tras esperar la primera ranura. Cuatro idiomas, catorce geometrías por idioma. Las dimensiones de panel son del caso ES. Se midieron `getBoundingClientRect` y `documentElement.scrollWidth`. La navegación horizontal **interna** de herramientas se separó del desborde del documento.

| Viewport CSS | Composición y posición medida | Qué permite o dificulta |
|---|---|---|
| 320×568 | Equipo x17, y338, ancho 286. Documento 323 en ES/EN/FR/PT. | El último botón de la fila de Dofus acaba en x323. Evitar ocultarlo con overflow global. DF-09. |
| 360×640 | Equipo 326 de ancho, y338. Documento 360. | La barra de herramientas tiene desplazamiento propio. El usuario ve pocos controles del personaje antes de bajar. |
| 375×667 | Equipo 341 de ancho, y338. | La barra rápida conserva los cuatro valores. Hay que desplazarse para los Dofus. |
| 390×844 | Equipo 356 de ancho, y338. | Ya es utilizable con una mano mediante pestañas. La inspección muestra CTA al pie, pero narrativa antes del delta. DF-12. |
| 414×896 | Equipo 380 de ancho, y338. | Más espacio vertical para la escena sin cambiar el modelo de interacción. Conservar la barra inferior. |
| 768×1024 | Equipo 734 de ancho. Una vista activa y barra rápida. | En tableta vertical alternar Equipo/Estadísticas es coherente. Comparar el uso en tableta con teclado antes de adelantar el corte de dos columnas. |
| 1024×768 | Equipo 461 y ficha 509 de ancho. Y de entrada 225/224. | Caben ambos paneles. El rail de herramientas todavía necesita desplazamiento en ES. Probar que el foco revela el botón activo. |
| 1280×720 | Equipo 583 y ficha 643. Altura de ficha 632. | PA/PM/alcance simultáneos. Resistencias y bloques inferiores pueden exigir scroll del panel o documento. |
| 1440×900 | Equipo 659 y ficha 727. | Proporción eficaz para leer el cuadro elemental mientras se edita el personaje. Conservar. |
| 1920×1080 | Equipo 888 y ficha 978. | Se gana superficie en blanco entre el centro y las ranuras. Ensayar una cota de ancho común. |
| 2560×1440 | Equipo 1192 y ficha 1314. | La longitud de seguimiento visual crece sin añadir categorías de información. DF-14. |
| 3840×2160 | Equipo 1802 y ficha 1984. | La ficha casi triplica su ancho de 1440. Una captura 4K no equivale a un monitor con escalado real. |
| 844×390 y 667×375 | Una columna, y338 en ambas. | Quedan 52/37 px de viewport bajo el inicio del equipo, antes de descontar superposición de la barra inferior. Prioridad a ganar altura de trabajo. DF-04. |

La Forjadora se midió a 320×568, 390×844, 768×1024, 1024×768, 1440×900 y 844×390 en cada idioma. En ES la caja ocupó respectivamente 320×568, 390×844, 736×992, 992×736, 1320×868 y 812×358. En 320 el documento de fondo midió 323, pero el diálogo midió 320. El pie anclado garantiza el acceso a Cancelar/Encender, a costa de altura para la primera fila de objetivos. [Encargo 320](evidence/encargo-320.jpg) · [Encargo escritorio](evidence/encargo-1440.jpg)

El barrido adicional en 18 destinos públicos o de entrada anónima produjo 252 mediciones en ES. Ninguno de esos documentos superó el ancho del viewport. La tabla de runas sí tuvo scroll interno. El resultado distingue dos problemas con soluciones distintas. [Matriz de destinos](evidence/README.md#barrido-adicional-por-destino)

**Teclado virtual.** En catálogo ES, escribir «sombrero» y reducir la altura de 844 a 440 mantuvo el campo de búsqueda enfocado a y=83, altura 42, dentro del diálogo de 440 px. Es una prueba de altura reducida. Queda por comprobar apertura/cierre del IME nativo, desplazamiento de Safari y área segura con el teclado real.

## Accesibilidad

- **Teclado y lector.** Ajustes devuelve el foco al botón que lo abrió. La paleta responde a Ctrl+K. El modal común usa nombre y pila para contener Tab y cerrar con Esc. La tabla elemental tiene encabezados y caption. La historia de score admite flechas. Las afirmaciones proceden de interacciones, árbol accesible y código. Una sesión de lectura continua con NVDA/VoiceOver sigue pendiente. La región `aria-live` del panel estadístico merece una prueba con cambios rápidos antes de añadirle más anuncios.
- **Dos barreras automáticas reproducibles.** En ES/Tinta a 390, axe señaló la tabla de transcendencia: cliente 358, contenido 371, tabindex −1, cero descendientes enfocables. En FR/Mineral a 1280, el enlace «X» del pie en Sets medía 6,67×24 y axe calculó 18 px de espacio seguro. Los 16 estados y selectores se detallan en el [cuaderno](evidence/README.md). DF-08, DF-10.
- **Puntero, foco y semántica.** DamageHover monta la explicación con mouseenter/mouseleave sobre un span. StatsOverview usa Tooltip sobre cifras con potencia. Un jugador que tabula no dispone ahí de la misma explicación. La vista de catálogo sí ofrece inspección accionable en táctil. Adoptar ese precedente. DF-03.
- **Contraste y color.** En los estados muestreados axe no reportó infracciones de contraste. Signos, icono y texto diferencian deltas y mínimos cumplidos. Esto no certifica gráficos sobre fondos ilustrados, todos los tonos elementales, foco sobre imágenes, alto contraste de sistema ni estados de error autenticados.
- **Tamaño y prevención de errores.** La esquina de quitar una pieza usa 18×18 en el CSS del taller, pero la ficha ofrece una acción equivalente. Revisar equivalencia y separación antes de calificar una infracción. En móvil priorizar blancos de 44 px para operaciones frecuentes. El mínimo AA de 24 px contempla excepciones, entre ellas espaciado y control equivalente. [W3C, criterio 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- **Movimiento.** Se recorrieron las páginas con reducción de movimiento. La animación de equipar tiene reglas explícitas para eliminar el efecto. El gráfico de búsqueda y el texto deben seguir dando estado aunque la escena esté quieta. Evaluar mareo y orden de lectura con usuarios queda pendiente.

### Contraste de pares de tokens

Cálculo de luminancia relativa sRGB con los valores opacos de `html:root` y `html:root.light` en design-v04.css. Son pares base, no una medida de cada píxel compuesto sobre una imagen. La columna de acción usa la tinta de su texto sobre el fondo de acento.

| Tema | Texto sobre panel | Texto secundario sobre panel | Texto de acción sobre acento |
|---|---:|---:|---:|
| Tinta | 13,73∶1 | 7,05∶1 | 8,76∶1 |
| Mineral | 13,74∶1 | 5,72∶1 | 6,55∶1 |

## Internacionalización

| Idioma | Evidencia | Criterio editorial |
|---|---|---|
| ES | Yopuka, Ocra, «AL» en la barra, «Alcance» en la ficha y «1.050» en el resumen. El catálogo tiene «Sets», «items» o «stats» según superficie. | Acordar un glosario regional de set/panoplia y abreviatura de alcance con jugadores; conservar búsquedas y nombres oficiales localizados. Tratar la variación de registro como revisión editorial. |
| EN | Iop, Range y 1,050. En la inspección apareció literalmente «right-click to pin for {{forge}}». | Pasar nombre localizado y probar la instrucción en ratón y táctil. DF-05. |
| FR | Misma geometría crítica a 320. «La Forgeuse» ocupa más que «Forger». La muestra Mineral permitió detectar el enlace del pie. | Aceptar envoltura de instrucciones. Mantener icono y texto completos en el menú accesible. Probar encabezados largos de armas y sets. |
| PT | El catálogo también requiere el parámetro forge. Las pantallas y el encargo completaron la matriz con etiquetas PT. | Probar concordancia de singular/plural, valores negativos, mínimos y nombres extensos tras cambiar de idioma en una build equipada. |

En la lectura de los diccionarios se contaron 3467 claves de primer nivel en cada idioma y ninguna clave ES ausente en las otras tres copias. Esa paridad no detecta una variable que el componente omite. DF-05 requiere validar el texto renderizado. El overlay del catálogo mantiene identificadores de estadísticas EN para el motor y localiza nombres/efectos visibles. La mejora de rendimiento debe preservar esa distinción. [DF-11](09-prioritized-findings.md#df-11)
