# 01 · Resumen ejecutivo

**Recomendaría Forge para preparar equipo de PvM o PvP en escritorio. Para 0.5.0 priorizaría completar la misma decisión en móvil y con teclado.** La razón se ve al probar un sombrero. Con la build de prueba, la inspección anticipó +400 PV y +1 PA, el taller aplicó el cambio y Deshacer recuperó la ranura vacía. En móvil, la descripción narrativa ocupa espacio antes de esa comparación. En hechizos, la explicación numérica depende del ratón.

La madurez es desigual en puntos concretos. La ficha, el historial, las condiciones de equipo, las panoplias y el cálculo local ya sostienen sesiones de trabajo largas. La Forjadora encontró 12/12 PA, explicó el cumplimiento y transfirió sus piezas al taller. En esa misma tarjeta mostró «Quality 0» y una invitación a crear cuenta con un peso visual parecido al de aplicar. Entender ese cero es más importante que añadir otra animación de forja.

En la ruta pública de Comunidad se ve otra diferencia entre pantalla y experiencia. El usuario llega a ver el podio tras la hidratación, pero el documento de entrada responde 404 tanto en local como en producción. Un enlace compartido debe ser útil también para clientes que procesan la respuesta inicial. El taller, por su parte, presenta las ranuras aun cuando falla la carga del catálogo y carece de un reintento en el aviso. **No encontré un bloqueo P0 generalizado.** Los P1 tienen una reproducción o una decisión comprobable antes del lanzamiento. [Registro individual](09-prioritized-findings.md)

## Scorecard

Escala editorial. 5 indica que se puede terminar una tarea con fricción frecuente, 7 que el flujo principal funciona con excepciones importantes y 9 que también funcionan los casos secundarios observados. Confianza alta corresponde a interacción y fuente concordantes, media a una muestra o juicio visual, baja a extrapolación. Las notas carecen de ponderación estadística.

| Dimensión | /10 | Confianza | Juicio y evidencia determinante |
|---|---:|---|---|
| Identidad visual | 9 | Alta | El arco del personaje, las seis ranuras inferiores y la composición del yunque identifican Forge sin la marca. |
| Jerarquía | 7 | Alta | Los números mandan en escritorio. En 390 px el equipo empieza en y=338 y tres acciones se repiten. |
| Tipografía | 8 | Media | Alegreya orienta, Source Sans sostiene lectura larga y la mono alinea medidas. Algunas instrucciones esenciales comparten el tamaño de metadatos. |
| Consistencia | 7 | Alta | La misma pieza conserva icono y signos. El desglose disponible al pasar el ratón cambia de contrato entre módulos. |
| Sistema de diseño | 7 | Alta | Hay temas y primitivas reales. Reglas globales de diálogos, estilos locales y aliases antiguos comparten autoridad. |
| Navegación | 7 | Alta | Taller, Explorar y biblioteca tienen destinos claros. La entrada directa a Comunidad y el retorno de URL inexistente requieren atención. |
| Usabilidad | 8 | Media | Equipar, deshacer, fijar una referencia y compartir funcionaron. El vacío del comparador dio una indicación equivocada con clase elegida. |
| Responsive | 7 | Alta | La barra rápida y las vistas móviles son deliberadas. Hubo 3 px de desborde a 320, repetición de acciones y distancia excesiva a 4K. |
| Accesibilidad | 6 | Media | El foco volvió a Ajustes y existe tabla semántica. Hay una tabla horizontal sin entrada de foco y explicaciones dependientes del puntero. |
| Rendimiento percibido | 6 | Media | Pintar la portada y disponer del primer objeto son hitos distintos. El taller puede parecer disponible antes de terminar la segunda carga de idioma. |
| Rendimiento real medido | 6 | Media | En laboratorio de producción el móvil fue sensible al perfil de red/CPU. Lighthouse móvil midió 1.425 ms de TBT. Campo p75: N/A. |
| Visualización de estadísticas | 8 | Alta | PA, PM, alcance, resistencia fija y porcentual tienen jerarquías distintas. Conviene acercar la explicación al valor. |
| Constructor | 8 | Alta | Previsualización con deltas, condiciones, deshacer y enlace reproducible. El punto débil aparece al fallar los datos y al reducir la altura. |
| La Forjadora | 8 | Alta | Encargo, búsqueda y aplicación reales. El significado del score y la comparación de varios candidatos merecen el siguiente esfuerzo. |
| Experiencia general | 8 | Media | Producto especializado con identidad y salidas reversibles. La prueba anónima cubre el núcleo. Propiedad, sesiones y dispositivos físicos limitan la extrapolación. |

## Decisión para 0.5.0

**Actualización de cierre.** El scorecard califica el producto público 0.4.66. En el artefacto local de 0.4.67 se comprobó el avance sobre DF-01/02/05/06/07/08/10/19/20. El equipo puede verificar el despliegue de estas nueve correcciones y concentrar el trabajo nuevo prioritario en DF-03/04/11. [Contraprueba de 0.4.67](evidence/README.md#contraprueba-de-0467)

1. Resolver entrada pública, recuperación de catálogo y acceso al detalle con teclado. Son condiciones para confiar en una herramienta que se consulta antes de gastar kamas.
2. Dar una ubicación móvil inequívoca a cada acción frecuente y mostrar el cumplimiento del encargo en palabras y cifras. Preservar tanto la densidad del taller como la posibilidad de ajustar la búsqueda.
3. Poner presupuesto de carga a la primera selección de equipo. Separar mejoras de presentación con datos disponibles y proyectos que requieren persistencia o telemetría.

Se puede competir por trazabilidad de la decisión: de una exigencia de PA a la pieza que la cumple y al hechizo cuyo daño cambia. El benchmark documental permite identificar esa expectativa. La superioridad comparativa y la preferencia de jugadores reales requieren un estudio con tareas equivalentes. [Recorridos y benchmark](03-user-experience-audit.md)
