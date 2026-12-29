# 08 · Propuestas visuales conceptuales

Orden de valor propuesto: entender la decisión sobre una pieza, explicar el resultado de una búsqueda, recuperar el espacio del taller móvil, comparar alternativas y, después, explorar diferencias históricas. Los siguientes wireframes son esquemas de lectura. Las cifras de la primera y segunda propuesta proceden de recorridos reales. Las celdas simbólicas de alternativas describen un diseño pendiente.

## 1 · Una pieza en el contexto de mi build · DF-03/12

**Antes.** En móvil, el sombrero muestra sus líneas y su texto narrativo antes de «En tu equipo». La decisión requiere comparar el efecto neto del objeto con lo que reemplaza, y puede depender de condiciones, runas o un umbral de set.

**Después.** En escritorio mantener resultados a la izquierda, inspección a la derecha y equipar al pie. En la inspección, agrupar primero lo que cambia. En móvil, conservar la vuelta a resultados y encabezar la misma secuencia con nombre y nivel. La ficha completa permanece alcanzable. Una cifra explicable abre una sola explicación; cerrar devuelve al valor.

```text
‹ Resultados                         Cerrar
[imagen] Sombrero Soifam            Nv. 200
En tu equipo        Actual   Con pieza   Cambio
PV                   1.050       1.450     +400
PA                       7           8       +1
Condiciones para equipar                  Abrir
Líneas del objeto                         Abrir
Descripción                               Abrir
───────────────────────────────────────────────
                    [ Equipar en sombrero ]
```

**Componentes.** ItemCatalog, ItemFactsList, ItemSheet, StatsOverview y DamageHover. Reutilizar la previsualización existente, con acceso a todas las filas sin delta. La ficha propia del objeto y el efecto sobre la build tienen encabezados distintos. **Prueba de valor:** con un objeto de varias líneas, identificar si mantiene el umbral de PA y señalar una desventaja antes de equipar. [Inspección actual](evidence/inspeccion-tactil.jpg)

## 2 · Una respuesta legible al encargo · DF-07/16

**Antes.** «Masterpiece», «Meets every minimum», calidad 0, fila de piezas, objetivo y botón de aplicar. La vista exitosa depende de que el jugador sepa interpretar el cero. Con una candidata hay una columna vacía y una llamada de cuenta destacada.

**Después.** Centrar una única composición de lectura. En la primera fila, describir cumplimiento. En la segunda, objetivo y valor conseguido. La puntuación conserva su valor exacto y un control «Cómo se calcula». Distinguir modo daño con su propia métrica. Las acciones de cuenta se subordinan a aplicar. Si un mínimo queda corto, mostrar el valor conseguido, objetivo y déficit con signado o texto. No prometer que continuar conseguirá el objetivo.

```text
Resultados                                     Ajustar encargo
Objetivo cumplido                                  1 de 1
PA                                                12 / 12
Calidad del encargo                                 0   ⓘ
Piezas de esta build                               13   ▾
                                    [ Cargar en el taller ]
Guardar en mi cuenta
```

**Durante la búsqueda.** Mantener preparación de datos, búsqueda y templado con sus nombres, escena, registro y acciones existentes. Piezas probadas y tiempo miden actividad. El calor y la evolución del mejor score expresan estados diferentes. Una línea textual debe seguir permitiendo leer el último mínimo cumplido con movimiento reducido. [Búsqueda](evidence/busqueda.jpg) · [Candidata parcial](evidence/resultados.jpg) · [Final actual](evidence/resultado-final.jpg)

## 3 · Herramientas al alcance en móvil · DF-04/09/14

**Antes.** En 390 px las acciones de cabecera repiten martillo, comparar y publicar del pie. En paisaje el equipo arranca a y=338 dentro de 390 de altura. En el extremo opuesto, a 3840 px los nombres y números de la ficha se separan al expandirse las columnas.

```text
Móvil vertical                      Escritorio ancho
[marca]       [cuenta] [menú]       [cabecera del sitio                ]
Yopuka · nivel 200     ↶ ↷ Enlace   [identidad        acciones del build]
Herramientas de la build  ›              ╭─ equipo ─╮  ╭─ ficha ─────╮
PV       PA       PM       AL            │  [figura]│  │ PV PA PM AL │
[ranura]  personaje  [ranura]            │   Dofus  │  │ resistencias│
[grupo de seis Dofus]                    ╰──────────╯  ╰─────────────╯
Forjar  Equipo  Stats  Comparar  Publicar
```

**Después.** Mantener el resumen de cifras por encima de las ranuras; compactar primero acciones duplicadas. En 320 probar reparto del espacio horizontal y en último término 3×2 para Dofus, con blancos identificables. En desktop ensayar el límite de lectura conjunto manteniendo la preferencia de lado y la ficha con scroll. **Componentes:** WorkshopBar, WorkshopMobileNav, EquipmentGrid y StatsQuick. **Resultado verificable:** confirmar PA al cambiar una pieza y poder llegar a la sexta ranura en vertical u horizontal.

## 4 · Diferencias entre candidatas · DF-16

**Antes.** Cada tarjeta tiene mínimos, equipo y acción propia. Si el jugador busca una pieza más fácil de conseguir debe pasar de una a otra y recordar la anterior.

**Después en escritorio.** Seleccionar una alternativa coloca a la derecha una tabla con «Objetivo / mejor / seleccionada». Debajo aparecen las piezas que realmente cambian, incluidas modificaciones. Con una sola candidata la tabla desaparece. En móvil seleccionar por nombre/rango y leer un bloque por objetivo. Mantener «Ver todas las piezas» y un único aplicar que nombre a cuál corresponde.

```text
                Mejor       Candidata elegida
[objetivo A]    [valor]     [valor, delta con signo]
[objetivo B]    [valor]     [valor, delta con signo]
Piezas que cambian
[ranura]        [pieza A]   [pieza B y modificación]
```

No hacen falta precios ni cálculo adicional del optimizador para esta comparación. Predecir coste en kamas, disponibilidad por servidor o probabilidad de mejora requeriría otras fuentes y un proyecto de producto separado.

## 5 · Una historia compartible de la build · DF-18, futura

El jugador que publica variantes puede querer explicar una modificación entre fechas. La ficha ya tiene historial y capacidad de compartir. Antes de diseñar exportaciones nuevas, probar con creadores si pueden responder «qué cambió y por qué» usando la ficha actual. Después, si la necesidad se confirma, investigar snapshots consultables y versiones de datos. Un comparativo histórico requeriría reglas explícitas para runas, pasivos, privacidad y actualizaciones de juego. Es una oportunidad de producto posterior a 0.5.0.

La composición compartible actual ya tiene suficiente identidad: personaje, objetos y datos concretos. El avance sería hacer legible la decisión que motivó el cambio. No hay justificación en esta muestra para añadir ilustraciones, animaciones o insignias de puntuación.
