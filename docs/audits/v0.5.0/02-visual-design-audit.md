# 02 · Lectura visual e identidad

## La pieza, el personaje y la cuenta

En el taller de 1440 px el equipo empieza en x=17, y=225 y ocupa 659 px. La ficha empieza en x=697, y=224 y ocupa 727 px. El ojo encuentra primero el personaje o la silueta de la pieza, luego los valores grandes de PV/PA/PM y por último la tabla por elemento. La alineación de las dos columnas explica mejor el producto que cualquier eslogan. El equipo a los lados del personaje, la orientación de la figura y el encuadre fijo son decisiones de marca. La preferencia de colocar la ficha al otro lado también merece conservarse. [Taller](evidence/taller-1440.jpg) · [Dirección de arte documentada](../../design-v0.4/README.md)

En 1280×720 el panel de estadísticas comienza a 224 px y admite desplazamiento propio. Es razonable mantener a la vista los totales y consultar grupos secundarios. Un veterano de PvP necesita comparar las cinco resistencias y sus límites. Reducir la tabla a cinco iconos ganaría altura al precio de perder la diferencia entre resistencia fija y porcentual. En pantallas de 3840 px, en cambio, el panel estadístico alcanza 1984 px para mostrar las mismas columnas. Un ancho máximo para **la pareja completa de paneles**, centrada, mantendría el vínculo entre nombre y valor. Validar primero en 1920 y 2560. [DF-14](09-prioritized-findings.md#df-14)

En móvil hay cuatro anclas que aportan valor: el nivel junto al nombre, el resumen de cuatro cifras, las ranuras visibles y la barra inferior. Entre el título y el equipo hay dos filas de acciones. Martillo, comparar y publicar vuelven a aparecer abajo. Con 844×390 el equipo comienza a y=338. Se dedica casi toda la altura disponible a llegar a la tarea. El ahorro mayor está en esa duplicación. [Taller móvil de producción](evidence/taller-movil-listo.jpg) · [DF-04](09-prioritized-findings.md#df-04)

## Tipografía, color y superficies

| Recurso | Dónde funciona | Ajuste con justificación |
|---|---|---|
| Alegreya en encabezados | «Equipo», nombre de build y «Qué quieres mejorar» separan lectura editorial y trabajo. | Reservar el tamaño de título para la entidad o decisión, también en las vistas de acceso. |
| Source Sans 3 en controles | Vocabulario largo, nombres de piezas y frases de ayuda caben mejor que con una condensada. | En la inspección, adelantar los cambios de PA/PV a la descripción. Agrandar toda la tarjeta agravaría el recorrido. |
| IBM Plex Mono y alineación de valores | Comparación de rangos, puntos y límites. La cifra actual y el delta sobreviven a cambios de signo. | Mantener alineados resultado/objetivo. Una cifra de score sin unidad ni explicación tiene poca utilidad aunque esté bien alineada. |
| Barlow Condensed en la marca | La identifica incluso dentro de una cabecera estrecha. | Mantener esta tipografía fuera de tablas y textos continuos. |
| Tinta y Mineral | Superficies mates, bordes finos, cobre en la acción primaria. Color y pictogramas del juego conectan paneles. | Comprobar texto, foco y selección en ambos temas en cada componente que cambie. Mantener signos y etiquetas además del color. |
| Sombra, radio y movimiento | La discreta profundidad separa un diálogo. El destello de una ranura confirma qué cambió. | Evitar aplicar sombra, brillo o animación a todas las piezas de una lista. Preservar el ajuste de movimiento reducido. |

## Señales genéricas que sí aparecen

- En Acceso, «Your ideas deserve a home» comparte protagonismo con la información específica de esta sesión, «Iop · 200 / Your build stays open». La segunda frase resuelve una duda real ante el registro. Merece ocupar el primer lugar. [DF-15](09-prioritized-findings.md#df-15)
- Una tarjeta de resultado válida puede ocupar solo la columna izquierda de La Forjadora. La derecha queda reservada aun con una sola candidata. La invitación a crear cuenta usa otro botón de cobre debajo de «Cargar». La composición debe responder al número real de candidatas y dejar la acción de aplicar como desenlace. [Resultado real](evidence/resultado-final.jpg) · [DF-07](09-prioritized-findings.md#df-07) · [DF-16](09-prioritized-findings.md#df-16)
- En Explorar a 390 px, la primera tarjeta empieza aproximadamente a y=598. Se alcanza a ver autor, clase y parte del personaje. El nombre de la build compite con la presentación de la comunidad al buscar una alternativa rápida. Integrar el nombre en la cabecera de la tarjeta conservaría su composición compartible. [Captura](evidence/movil-explore.jpg) · [DF-20](09-prioritized-findings.md#df-20)
- Los símbolos de llama y martillo del registro de búsqueda acompañan texto. No hay evidencia de que los usuarios los confundan. Variar su tratamiento tendría prioridad inferior a explicar los objetivos satisfechos. El paisaje semanal de Comunidad y las ilustraciones de eventos sí identifican un lugar o una recompensa concreta. [Comunidad](evidence/movil-community.jpg)

## Elementos que conservaría exactamente en su función

1. Personaje central, equipo alrededor y seis Dofus en un grupo con contador. La mejora a 320 px afecta la distribución horizontal del grupo.
2. Resumen móvil de PV, PA, PM y alcance. Permite confirmar el resultado inmediato incluso con la ficha cerrada.
3. Armonía Tinta/Mineral, cobre de acción, arte de las piezas y jerarquía de las cuatro familias tipográficas.
4. Deltas con signo, valor previo y nuevo, resistencias fijas y %, etiquetas de los límites, datos de equipo y de combate diferenciados.
5. Ficha del objeto con sus condiciones y modificaciones, inspección antes de equipar, historial y salida por enlace. Las acciones significativas son reversibles.
6. Orden → búsqueda → resultados, escena de la forja, puntuación histórica explorable y salida voluntaria de la búsqueda. Las propuestas mantienen las reglas de cálculo.
7. Densidad compacta en la biblioteca, tratamiento propio de los perfiles y arte de recompensas. Cambiar el encuadre de retratos o generar recursos nuevos no responde a los defectos observados.
