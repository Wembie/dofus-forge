# Retratos de perfil de Forge

Colección original de fan art de las 20clases de Dofus, basada en los modelos reales del cliente. Las 19clases con rostro 14 tienen catorce variantes masculinas y femeninas; Belíade conserva sus diez: **552 retratos** con traje habitual, poses propias y el mismo acabado de tinta y acuarela.

- [Progreso por clase, sexo y modelo](PROGRESS.md): lista completa con casillas de los rostros hechos y pendientes; los trajes alternativos van al final.
- [Inventario del juego](game-looks.json): 658 rostros/peinados y 116 cuerpos de creación, incluidos los 40 trajes habituales y los 76 alternativos reservados para después.
- [Prompts y procedencia de cada imagen](manifest.json): prompt exacto, pose, referencias, hash y `gameLook` con posición, id y textura de cabeza/cuerpo.
- [Plantilla para continuar](prompt-template.json): conservar la técnica artística y los rasgos del modelo, inventando un gesto y expresión distintos para cada retrato.

## Rostro 14 — Forge 0.4.63 — 2026-12-22

**38 retratos nuevos** de 19 clases, hombre y mujer, con el decimocuarto rostro/peinado real y traje habitual del cliente instalado **DOFUS 3.8.4.9**. Dos extracciones independientes verifican los 658 rostros y 116 cuerpos históricos; render y prompts usan `heads[13]` para el rostro 14. Cada identidad se contrastó con dos ángulos, modelo completo y sus trece poses anteriores. Belíade ya completó sus diez rostros. Total: **552/658 producidos, 106 pendientes; 0/76 trajes alternativos**. Los 514 retratos y los 88 banners anteriores permanecen intactos.

![Rostro 14, hombre y mujer](look-14-preview.webp)

![Rostro 14 en recorte circular](look-14-circular-preview.webp)

Se conserva **cada primera generación**, su PNG cuadrado opaco y el prompt exacto usado por la herramienta integrada `image_gen`. Los originales están en `temp/profile-avatars/masters/v1/*-look-14-*.png`; la web usa WebP de 512 px y aplica el círculo mediante CSS. La inspección individual nativa, de manos ampliadas y círculos de 150/48 px registra observaciones y **no equivale a aprobación anatómica o estética**. No se regenera ni reencuadra automáticamente: el usuario elige qué correcciones solicita.

Las observaciones concretas, incluidas dudas de dedos, lateralidad, márgenes y fidelidad, se conservan por retrato en [la revisión individual](look-14-review.json). Una mano expuesta con un dedo ausente no se certifica como una oclusión por perspectiva; los pulgares tapados por un objeto sólido se distinguen de los que no se pueden establecer.

Detalles principales pendientes de la elección del usuario, conservando las primeras imágenes:

| Retrato 14 | Observación de la inspección ampliada |
| --- | --- |
| Sram hombre | El guante abierto tiene cinco dedos largos y un pulgar: seis en total. |
| Sram mujer | El cuarto dedo largo y el pulgar no se pueden trazar por separado bajo la barbilla. |
| Steamer mujer | Dos dedos libres tienen puntas y raíces muy superpuestas junto al engranaje. |
| Pandawa mujer | Solo se distinguen dos dedos libres además de índice/pulgar en el adorno del pelo; el tercero no queda establecido. |
| Ocra mujer | Hay superposiciones en los guantes que impiden certificar todas las raíces por separado. |
| Tymador hombre | Los dedos del guante lejano quedan muy superpuestos en los brazos cruzados. |
| Anutrof hombre | Añadió gafas que el rostro 14 del juego no tiene. |
| Selotrop mujer | El arco azul de la boca tiene distinta orientación respecto al modelo. |
| Osamodas mujer | Añadió un tofu y una marca negra bajo el ojo que no estaban pedidos ni pertenecen al rostro. |
| Tymador mujer | Añadió dos estrellas en la oreja cercana en lugar de una. |

Varias puntas de pelo, orejas o cascos tienen menos margen superior del pedido. Se conserva el encuadre de cada primera generación; las observaciones no activan retoques automáticos ni equivalen a aprobar toda la anatomía.

[Plan](look-14-plan.json) · [Revisión individual](look-14-review.json) · [Prompts y procedencia](manifest.json) · [Verificación de fuentes](look-14-source-audit.json).

Novedades destaca estos 38; elegir Belíade restablece el filtro de rostro 14 y mantiene sus diez modelos. Aplicar [la migración aditiva](../../../supabase/migrations/20261221010000_profile_fourteenth_heads.sql) antes de desplegar: añade solo las 38 rutas exactas con repetición segura, sin cambiar perfiles, banners ni permisos. SQL alojado no ejecutado.

Validación local: 1.159 pruebas en 142 archivos, TypeScript/ESLint, build de producción, presupuestos de tamaño y simulación del Worker; 363 aserciones SQL en quince suites y migración repetida desde 514 retratos preservando perfiles, catálogos, permisos y RLS. En navegador se cargaron y ampliaron los 38 retratos, se comprobó la selección explícita y los filtros, y se inspeccionaron galería/zoom a 320 y 390 px sin desbordamiento ni errores. El build aislado omite el prerender de builds/perfiles de comunidad al no cargar credenciales de Supabase. Estas comprobaciones funcionales no convierten las observaciones visuales anteriores en aprobaciones.

### Correcciones solicitadas del rostro 14 — 0.4.63

El usuario aprobó únicamente **Hipermaga mujer** y rechazó el brazo de Ocra y las manos de Anutrof/Uginak de la primera revisión. La evaluación anterior no detectó correctamente la torsión y la rigidez. Las versiones rechazadas y sus notas previas permanecen archivadas con ese estado explícito; no se consideran aprobadas por haber pasado pruebas de código.

![Versiones rechazadas y nuevas propuestas](look-14-natural-retry-preview.webp)

| Retrato | Revisión actual |
| --- | --- |
| Ocra hombre | El índice apunta hacia delante, a la derecha de la imagen. El antebrazo, brazal y muñeca siguen esa dirección en lugar de volver hacia su bíceps. El pulgar se superpone a los dedos recogidos en la vista dorsal y no se certifican todas sus raíces por separado. |
| Anutrof mujer | Mano derecha reconstruida descansando sobre el abrigo, con palma hacia la tela, cuatro dedos largos relajados y un pulgar corto. Se eliminó el pellizco rígido del cierre. |
| Hipermaga mujer | **Aprobada por el usuario y conservada exactamente**, tanto el archivo como sus metadatos individuales. |
| Uginak mujer | Palma menos abultada y cuatro dedos largos en una curva escalonada, con anular/meñique más recogidos, pulgar opuesto y garras cortas. El intento 3 volvió a omitir un dedo y queda descartado; la nueva propuesta usa el intento 4. |

Se revisaron cada PNG nativo, el brazo/mano completos ampliados y los círculos de 150/48 px. Las tres propuestas nuevas quedan para la elección estética del usuario; la inspección documentada no garantiza que le gusten. Los 549 retratos restantes, incluida Hipermaga, y los 88 banners mantienen sus hashes. Las rutas y el catálogo son los mismos, por lo que estos reemplazos no requieren otra migración.

Los primeros PNG y todas las correcciones anteriores permanecen inmutables. El manifiesto conserva `originalGeneration`, cada prompt exacto, referencias y hashes, las correcciones rechazadas por el usuario y los intentos descartados. Los WebP históricos están en [el archivo](archive/). Se usó la herramienta integrada `image_gen`. La [comparativa de la primera revisión](look-14-requested-corrections-preview.webp) es histórica: sus versiones de Ocra, Anutrof y Uginak fueron rechazadas. Continúan las demás observaciones de esta tanda.

Validación de esta revisión: seis pruebas de archivos/catálogo, auditoría SHA de los 552 retratos y 88 banners, TypeScript/ESLint, build de producción, presupuestos y simulación del Worker. En navegador se cargaron, ampliaron y seleccionaron las tres propuestas y la Hipermaga conservada; el detalle de Ocra se inspeccionó a 320/390 px sin errores ni desbordamiento. Estas comprobaciones verifican la integración y conservación de archivos, no la aceptación estética de las nuevas propuestas.

## Rostro 13 — Forge 0.4.61 — 2026-12-20

**38 retratos nuevos** de 19 clases, hombre y mujer, con el decimotercer rostro/peinado real y traje habitual del cliente instalado **DOFUS 3.8.4.9**. Dos extracciones independientes verifican los 658 rostros y 116 cuerpos históricos; tanto el render como los prompts usan `heads[12]` para el rostro 13. Cada imagen se contrastó con dos ángulos, modelo completo y sus doce poses anteriores. Belíade ya completó sus diez rostros. Total: **514/658 producidos, 144 pendientes; 0/76 trajes alternativos**. Los 476 retratos y los 88 banners anteriores permanecen intactos.

![Rostro 13, hombre y mujer](look-13-preview.webp)

![Rostro 13 en recorte circular](look-13-circular-preview.webp)

Se conserva **cada primera generación**, su PNG cuadrado opaco y el prompt exacto. La web usa WebP de 512 px y aplica el círculo mediante CSS. La inspección individual nativa, de manos ampliadas y círculos de 150/48 px registra observaciones y **no equivale a aprobación anatómica o estética**. No se regenera ni reencuadra automáticamente: el usuario elige qué correcciones solicita. Los márgenes de algunos peinados son más estrechos de lo pedido; las dudas concretas de dedos, contacto, ropa y fidelidad están en la revisión individual y se mantienen visibles para decidir.

[Plan](look-13-plan.json) · [Revisión individual y observaciones](look-13-review.json) · [Prompts y procedencia](manifest.json) · [Verificación de fuentes](look-13-source-audit.json).

Detalles concretos que quedan para elección del usuario, conservando la primera imagen:

| Retrato | Observación ampliada |
| --- | --- |
| Zurcarák mujer | Tres dedos largos distinguibles en el agarre de la taza; el cuarto no se puede establecer. |
| Aniripsa mujer | Tres cadenas de dedos largos en el gesto del beso; el cuarto no queda legible. |
| Yopuka mujer | El agarre del mechón deja dos dedos largos curvados adicionales distinguibles; no se certifica el cuarto. |
| Sram mujer | La superposición inferior entre dedos y pulgar no permite trazar el cuarto dedo largo por separado. |
| Xelor mujer | Revisar superposición de los dedos inferiores y contacto sobre la lente, en lugar de solo el puente. |
| Zobal hombre | Añadió una máscara de repuesto en un bastón detrás del hombro, que no estaba pedida. |

Los márgenes estrechos de pelo, orejas o sombreros y las oclusiones naturales de pulgares se detallan en cada registro; no se confunden con dedos faltantes confirmados. Ninguna de estas observaciones dispara un retoque automático.

Novedades destaca estos 38; elegir Belíade restablece el filtro de rostro 13 y mantiene sus diez modelos. Aplicar [la migración aditiva](../../../supabase/migrations/20261220010000_profile_thirteenth_heads.sql) antes de desplegar: añade solo las 38 rutas exactas con repetición segura, sin cambiar perfiles, banners ni permisos. SQL alojado no ejecutado.

Validación local: 1.154 pruebas en 142 archivos, TypeScript/ESLint, build de producción, presupuestos de tamaño y simulación del Worker; 363 aserciones SQL en quince suites y migración repetida desde 476 retratos preservando perfiles, catálogos, permisos y RLS. En navegador se cargaron y ampliaron los 38 retratos, se comprobó la selección explícita y los filtros, y se inspeccionaron galería/zoom a 320 y 390 px sin desbordamiento ni errores. El build aislado omite el prerender de builds/perfiles de comunidad al no cargar credenciales de Supabase. Estas comprobaciones funcionales no convierten las observaciones visuales anteriores en aprobaciones.

### Correcciones solicitadas del rostro 13 — 0.4.61

Se sustituyeron únicamente las cinco manos señaladas por el usuario después de inspeccionar cada resultado nativo, el detalle de la mano y los círculos de 150/48 px:

![Cinco manos: antes y corregidas](look-13-hand-corrections-preview.webp)

| Retrato | Corrección seleccionada |
| --- | --- |
| Pandawa hombre | Índice, tres dedos largos curvados y un pulgar en el pañuelo. El primer retoque añadió seis dedos y se conserva descartado; se seleccionó el segundo. |
| Uginak mujer | Índice/pulgar en el tallo y tres dedos curvados separados, con pelo y garras propios de la clase. |
| Forjalanza hombre | Cuatro dedos largos sobre el brazal opuesto, con pulgar natural al otro lado del borde opaco. |
| Feca mujer | Tres dedos curvados independientes además del índice y el pulgar del pellizco del tirante. |
| Ocra hombre | Agarre de brújula con cuatro dedos largos y un pulgar corto opuesto, continuo con la palma del mismo guante izquierdo. |

Los primeros PNG, prompts y referencias permanecen inmutables; los WebP anteriores y el intento descartado están en [el archivo](archive/), enlazados por `originalGeneration` y `unusedCorrectionHistory` del manifiesto. Cada `correctionHistory` contiene el prompt exacto realmente usado y hashes de entrada/salida. El resto de los 509 retratos y los 88 banners permanece idéntico. No cambian rutas, catálogo SQL ni elecciones guardadas, por lo que estos retoques no requieren otra migración. Continúan las demás observaciones de primeras generaciones; no se retocaron automáticamente. Uginak conserva la mano izquierda de su composición y Pandawa conserva el lado original de su nudo del pañuelo.

## Rostro 12 — Forge 0.4.57 — 2026-12-19

**38 retratos nuevos** de 19 clases, hombre y mujer, con el duodécimo rostro/peinado y traje habitual del cliente instalado **DOFUS 3.8.4.9**. Cada uno se contrastó con dos ángulos de cabeza, cuerpo completo y sus once poses anteriores. Belíade ya completó sus diez rostros y no recibe una variante inventada. Total: **476/658 rostros producidos, 182 pendientes; 0/76 trajes alternativos**. Los 438 retratos y los 88 banners anteriores permanecen intactos.

![Rostro 12, hombre y mujer](look-12-preview.webp)

![Rostro 12 en recorte circular](look-12-circular-preview.webp)

Se conservan las primeras generaciones y los prompts exactos. Por la última instrucción del usuario, **las observaciones se registran sin regenerar automáticamente**; únicamente se edita cuando pida una corrección concreta. La primera Aniripsa mujer vuelve a ser la seleccionada; el segundo dibujo permanece como alternativa archivada sin seleccionar. Las dos correcciones de Ocra y Zurcarák anteriores a esa instrucción se conservan con sus primeros originales. La revisión nativa, de detalles ampliados y círculos de 150/48 px documenta observaciones; no equivale a aprobación estética ni certifica toda la anatomía.

Observaciones conservadas para tu elección; los detalles completos están en la revisión individual:

| Retrato | Detalle pendiente de tu revisión |
| --- | --- |
| Aniripsa mujer | Se mantiene la primera, elegida expresamente; un dedo recogido no queda independiente. La corrección se archiva sin seleccionar. |
| Osamodas hombre y Uginak mujer | No se distinguen por separado todos los dedos largos esperados en la mano visible. |
| Yopuka mujer | Contornos centrales superpuestos en la mano que lanza el beso. |
| Hipermaga mujer | La V muestra el lado plegado de la mano en lugar del dorso solicitado. |
| Selotrop mujer y Sadida mujer | Elemento flotante y rama florida, respectivamente, añadidos sin solicitar. |
| Zobal mujer y Xelor mujer | Aberturas de ojos más estrechas y marcas rectangulares en las mejillas, respectivamente, respecto a la referencia. |

Varias puntas de pelo, orejas o cascos tienen poco margen dentro del cuadrado; no se cambia automáticamente la distancia del retrato. Una raíz tapada por ropa o un objeto no se certifica como visible, y una observación no equivale a aprobar la anatomía. No se retocarán estas primeras imágenes sin una petición concreta.

**Cinco correcciones solicitadas por el usuario (19–20 de diciembre):**

| Retrato femenino 12 | Cambio revisado |
| --- | --- |
| Steamer | Cuatro dedos largos separados sobre el cuello naranja; pulgar oculto detrás de esa pieza, muñeca y guante conservados. |
| Osamodas | Mano compacta que pinza la pluma; los otros tres dedos se recogen hacia la palma. El usuario rechazó el primer retoque por dedos largos y rígidos; queda archivado sin seleccionar. Se usa el segundo. |
| Pandawa | Separación de tinta más clara entre los cuatro dedos existentes de la mano cercana, conservando las palmas juntas y el pelaje. |
| Sacrógrito | Pinza del lazo con pulgar e índice y otros tres dedos recogidos, cinco cadenas legibles y muñeca alineada. Primer retoque archivado sin usar porque el anular seguía ambiguo. |
| Xelor | Agarre de la llave con pulgar e índice y tres dedos recogidos, conservando vendas, muñequera y material gris. |

Cada reemplazo se inspeccionó individualmente a tamaño nativo, en el detalle marcado y en círculos de 150/48 px. Los primeros PNG/WebP, los retoques descartados y todos los prompts/referencias con hashes se conservan. `originalGeneration` conserva la revisión anterior; `correctionHistory` identifica el retoque activo y `unusedCorrectionHistory` los no seleccionados. `selectedProofs` apunta a los detalles de las correcciones; las imágenes de inspección usadas como entradas de edición permanecen inmutables. Se mantiene la primera Aniripsa elegida por el usuario y las demás observaciones de fidelidad no solicitadas.

[Plan](look-12-plan.json) · [Revisión individual](look-12-review.json) · [Prompts y procedencia](manifest.json) · [Verificación de fuentes](look-12-source-audit.json). Los renders usan el rostro 12 real. Se corrigió un desplazamiento de ids en los metadatos de los primeros trabajos, preservando los prompts realmente usados y sin regenerar las ilustraciones.

Los originales son PNG cuadrados y opacos; la web usa WebP de 512 px y aplica el círculo mediante CSS. Novedades destaca estos 38; elegir Belíade restablece el filtro de rostro 12 y mantiene disponibles sus diez rostros. Aplicar [la migración aditiva](../../../supabase/migrations/20261218010000_profile_twelfth_heads.sql) antes de desplegar: añade solo las 38 rutas exactas, con repetición segura y sin modificar perfiles, banners ni permisos. SQL alojado no ejecutado.

Validación de la entrega del rostro 12: **47 pruebas existentes** de catálogo, selector y cuenta correctas; TypeScript y ESLint sin errores. Compilación de producción aislada sin avisos de Vite, presupuestos de las seis rutas y empaquetado del Worker en modo `--dry-run` correctos. Navegador: carga y zoom de los 38 retratos actualizados, aplicación explícita, filtros, retorno a Belíade y móvil de 320/390 px sin desbordamiento ni errores de página; veinte banners anteriores comprobados como regresión. **363 aserciones SQL locales** y actualización/repetición de migración verificadas durante la integración, conservando perfiles, catálogo anterior, permisos y RLS. La auditoría final confirma los cinco retoques, sus primeros originales e intentos descartados, la primera Aniripsa y los 438 retratos/88 banners históricos intactos. La compilación aislada no dispone de credenciales Supabase y omite el prerender de perfiles/builds de la comunidad; la migración alojada sigue pendiente. Las pruebas de código no certifican la anatomía ni sustituyen la elección visual del usuario.

## Rostro 11 — Forge 0.4.54 — 2026-12-17

**38 retratos nuevos**, hombre y mujer de 19 clases, con el undécimo rostro/peinado real y traje habitual. Belíade ya tiene todos sus diez rostros por género y no recibe una variante inventada. Cada dibujo parte de dos ángulos de cabeza y el cuerpo completo del cliente instalado **DOFUS 3.8.4.9**, comparados con las diez poses anteriores.

![Rostro 11, hombre y mujer](look-11-preview.webp)

![Rostro 11 en recorte circular](look-11-circular-preview.webp)

Se archiva la **primera generación** de cada imagen, junto con su prompt exacto. Un defecto confirmado se corrige y vuelve a inspeccionar antes de mantener el retrato en el catálogo activo; conservar el original no significa publicar el fallo. Los originales son cuadrados y opacos; el círculo se aplica en la interfaz. [Plan y seguimiento](look-11-plan.json), [procedencia e historial de edición](manifest.json) y [revisión individual](look-11-review.json). Herramienta integrada `image_gen`; PNG iniciales inmutables en `temp/profile-avatars/masters/v1/`, correcciones en `temp/profile-avatars/look-11/corrections/` y WebP activos de 512 px en `public/avatars/classes/v1/`.

**Correcciones del 18 de diciembre, dentro de 0.4.54:**

| Retrato del rostro 11 | Cambio inspeccionado |
| --- | --- |
| Selotrop hombre | Cuatro dedos largos en cada mano cruzada; pulgares detrás de los brazos. |
| Uginak hombre | Cuatro dedos largos con cuatro garras por mano cruzada, conservando el pelaje. |
| Forjalanza mujer | Cuatro dedos largos sobre la taza; eliminado el extremo superior, con el pulgar oculto detrás por la perspectiva. |
| Selotrop mujer | Pelo posterior corto acorde al modelo y retirada del objeto flotante no solicitado; gesto de silencio conservado. |
| Steamer mujer | Pelo posterior acortado hasta la nuca; rizos delanteros, gafas y agarre conservados. |
| Yopuka hombre | Interiores de ambos ojos blancos sin pupilas; marcas faciales y expresión conservadas. |
| Anutrof hombre | Pinza natural por fuera de la anilla abierta, sin tramo de dedo quebrado o piel atravesando el hueco. |
| Steamer hombre | Cuatro dedos largos legibles en CADA guante sobre la cintura, manteniendo la pose. |
| Sacrógrito hombre | V con el DORSO hacia fuera, palma hacia el pecho y continuidad natural entre antebrazo, muñeca y mano; dedos plegados sin bloques. |

Cada corrección se comprobó en tamaño nativo, en el detalle exacto ampliado y en círculos de 150/48 px. Las versiones originales y las sustituidas están en [archive](archive/); `originalGeneration`, `correctionHistory` y `reviewHistory` guardan originales, prompts exactos, intentos y notas anteriores. Los retoques fallidos del ojo del Yopuka también se archivan, sin seleccionarlos.

La segunda inspección distingue cuatro dedos largos de un pulgar naturalmente oculto: no fuerza cinco siluetas visibles en el dorso de una mano. Se aclararon las manos plegadas del Zurcarák, Hipermaga, Pandawa y Sram, y las del Hipermago y Uginak mujer. Las raíces ocultas no se certifican como visibles. Quedan observaciones de encuadre: algunas puntas de pelo, orejas o sombreros tienen poco margen y el círculo recorta extremos; no se cambia automáticamente la distancia del retrato. La punta del pelo de la Ocra sí conserva margen dentro del cuadrado, corrigiendo la nota anterior. El Steamer hombre se corrigió después de la señalización del usuario: ambas manos muestran ahora sus cuatro dedos largos dentro del cuadrado, sin cambiar el encuadre. Estas notas no equivalen a un defecto confirmado de tres dedos.

Esta revisión cubre el rostro 11 y las observaciones registradas de esa tanda; no certifica de nuevo los 400 retratos históricos. Las observaciones anteriores de los rostros 9 y 10 siguen documentadas en sus secciones.

El cliente actual añade 38 rostros posteriores y 38 trajes alternativos al inventario, conservando todos los ids y el orden histórico. Total: **438/658 rostros producidos, 220 pendientes; 0/76 trajes alternativos**. Los 400 archivos y registros anteriores permanecen idénticos.

Novedades muestra los 38 del rostro 11. Al elegir Belíade se oculta el rostro inexistente y se restablece el filtro si estaba en 11; los diez anteriores siguen disponibles. Aplicar [la migración aditiva](../../../supabase/migrations/20261217010000_profile_eleventh_heads_and_locations.sql) antes del despliegue; añade solo 38 rutas de retrato y veinte de banner, con repetición segura y sin cambiar perfiles ni permisos. SQL alojado no ejecutado.

Validación de la entrega: **1.121 pruebas** correctas, TypeScript y ESLint sin errores; compilación de producción en copia aislada sin avisos de Vite. **363 aserciones SQL** locales correctas, más actualización desde 400/68 y repetición de la migración conservando perfiles, filas históricas, políticas y permisos. Navegador: carga y zoom de los 38 retratos y veinte banners, filtros, retorno a Belíade, aplicación explícita y anchos de 320/390 px sin desbordamiento ni errores de página. Auditoría de hashes y registros históricos correcta. Estas comprobaciones no sustituyen la elección visual del usuario.

Validación de la primera revisión de seis retratos (2026-12-18): **59 pruebas** del catálogo, selector y cuenta correctas; compilación aislada de **0.4.54** correcta y sin avisos de Vite. Repetidas carga y ampliación de los 38 retratos y veinte banners, filtros y móvil. En esa primera revisión cambiaron seis WebP activos y los otros 432 conservaron sus hashes. Los cuatro retoques posteriores se verifican abajo; entre ambas revisiones hay nueve retratos distintos corregidos. Los tests de código no certifican anatomía: cada corrección tiene además inspección manual nativa, del detalle exacto y circular.

**Seguimiento de los cuatro detalles señalados por el usuario:** Anutrof, ambas manos del Steamer, pulgar oculto de Forjalanza y dedos plegados de Sacrógrito corregidos individualmente. Se conservan las notas anteriores como historial; la revisión previa no había resuelto estos fallos. El primer retoque del Sacrógrito también queda archivado sin seleccionar: sus dedos seguían pareciendo bloques; se reconstruyó la mano en una V natural con la palma ligeramente visible. Pasan **18 pruebas existentes** del catálogo y selector. Verificados los cuatro WebP públicos y sus hashes, PNG nativos, referencias, originales, historial y ampliación desde el selector a 320 px. La inspección visual cubre el detalle marcado y círculos de 150/48 px. No cambian las rutas del catálogo ni hace falta otra migración para estos retoques.

**Última orientación solicitada para el Sacrógrito:** el usuario rechaza también la palma hacia fuera porque la muñeca se ve torcida y pide la orientación contraria. La versión activa muestra ahora el DORSO hacia el observador y la palma hacia su propio pecho, siguiendo el eje del antebrazo. Se conservan la V, el brazo, rostro y encuadre; las uñas de los dos dedos extendidos corresponden al dorso, y los demás dedos se recogen con articulaciones naturales. Las versiones anteriores de palma visible y sus prompts quedan archivadas como descartadas por el usuario. La inspección comprueba el gesto completo desde el codo a la muñeca, además del detalle ampliado y círculos de 150/48 px.

**Dirección artística futura:** el usuario elige conservar las mujeres actuales y usar la Zobal 11 como referencia de actitud pícara, segura y coqueta para nuevos retratos femeninos adultos. Cada personaje conserva su rostro y traje real, técnica de tinta y acuarela, encuadre y pose propia. No se regenera la colección femenina por esta preferencia.

## Rostro 10 — Forge 0.4.52 — 2026-12-14

40 retratos del décimo rostro/peinado de las **20 clases**, hombre y mujer, con traje habitual y poses propias. Cada modelo se contrastó con dos ángulos de cabeza y el cuerpo completo del cliente **DOFUS 3.8.4.8**, y con sus nueve retratos anteriores. La galería llega a **400/620 rostros producidos; 220 pendientes**, con **0/38 trajes alternativos**. Belíade completa los diez rostros disponibles para cada género; las demás clases continúan desde el 11.

![Décimo rostro de las 20 clases](look-10-preview.webp)

![Décimo rostro en recortes circulares](look-10-circular-preview.webp)

[Revisión individual de las 40 imágenes](look-10-review.json): tamaño nativo y círculos de 150/48 px inspeccionados antes de pasar a la siguiente imagen. Las manos ambiguas y ambas manos cruzadas se ampliaron para comprobar sus raíces por separado. Se conserva la **primera generación** para revisión del usuario, sin regeneraciones automáticas. Esta inspección técnica no equivale a su aprobación visual.

**Corrección solicitada:** la primera Steamer mujer tenía solo tres dedos largos en su mano derecha (extremo izquierdo de la imagen). La edición localizada muestra ahora cuatro dedos largos en CADA mano cruzada, con los pulgares detrás de los brazos. Se conserva rostro, corona trenzada, traje, pose y encuadre. Se guardan el PNG inicial, [WebP original](archive/foggernaut-look-10-f-before-crossed-hand-fix.webp), prompt exacto de edición, hashes y revisión original en originalGeneration/correctionHistory del manifiesto.

**Observaciones pendientes del usuario:** en el yopuka hombre no se puede seguir de forma independiente la raíz del pulgar en el gesto de espaldas; no se da por validada su anatomía completa. En la Osamodas las manos entran en el borde inferior, con parte del dedo más bajo fuera del cuadrado. Varias puntas del peinado/corona quedan muy próximas al borde superior, o lo tocan (zurcarák mujer, anutrof hombre, yopuka mujer, zobal hombre, sadida hombre y Belíade mujer). Las notas exactas están por imagen. No se recortan ni se sustituyen esas primeras versiones sin una petición específica.

Los 360 archivos y registros anteriores permanecen idénticos, incluidas sus correcciones y observaciones pendientes. Originales PNG opacos cuadrados en temp/profile-avatars/masters/v1/; WebP de 512 × 512 px en public/avatars/classes/v1/. Prompts exactos, poses, referencias con hashes e historial en [manifest.json](manifest.json). Herramienta integrada image_gen. El círculo pertenece a la interfaz, no al dibujo.

Novedades muestra el rostro 10; los anteriores siguen disponibles mediante los filtros normales. Aplicar [la migración aditiva del décimo rostro](../../../supabase/migrations/20261214030000_profile_tenth_heads.sql), después de las anteriores, antes del despliegue. Inserta únicamente las 40 rutas exactas y conserva perfiles, catálogos y permisos. No se ejecutó SQL alojado.

Validación: auditoría de los 360 archivos/registros anteriores y de los 40 nuevos PNG/WebP/prompts/referencias; 400 poses distintas y filas históricas del inventario intactas. Suite de 1.098 pruebas: 1.096 correctas inicialmente y dos esperas de modal agotadas bajo carga; repetidos esos archivos junto con los del selector/catálogo/cuenta con un trabajador, las 55 pruebas pasaron. Compilación de producción correcta, sin errores TypeScript ni avisos de Vite. 505 comprobaciones SQL locales en PGlite correctas, con las 400 rutas seleccionables, repetición de migración, conservación de perfiles/permisos y rechazo de URLs inyectadas. Navegador: carga y zoom de las 40 imágenes, filtros combinados, aplicación explícita y anchos de 320/390 px sin desbordamiento ni errores de página.

## Rostro 9 — Forge 0.4.52 — 2026-12-14

40 retratos nuevos: noveno rostro/peinado de las **20 clases**, hombre y mujer, con traje habitual y poses propias, contrastados con dos ángulos de cabeza y el cuerpo completo del cliente **DOFUS 3.8.4.8**. Comparte entrega con el rostro 8: **80 retratos nuevos en 0.4.52**. Novedades incluye ambas tandas; el filtro de rostro permite separarlas.

![Noveno rostro de las 20 clases](look-9-preview.webp)

![Noveno rostro en recortes circulares](look-9-circular-preview.webp)

[Registro individual de revisión](look-9-review.json). Cada ilustración se inspeccionó en tamaño nativo y círculos de 150/48 px. Las manos ambiguas se ampliaron por separado. Se conserva la primera generación, excepto las correcciones expresamente solicitadas: la pata del zurcarák hombre, y las cuatro manos indicadas abajo. Originales PNG, WebP anteriores, prompts de edición y hashes quedan archivados en el manifiesto.

**Correcciones de manos solicitadas el 14 de diciembre:** el sadida hombre muestra cuatro dedos largos y un pulgar bajo la hoja; la uginak mujer tiene cuatro dedos largos con garras en CADA mano cruzada, con pulgares detrás de los brazos; el zobal hombre conserva índice/pulgar en el dominó y ahora tiene los otros tres dedos plegados; el feca hombre conserva cuatro dedos delante del pergamino y un único pulgar al lado opuesto, sin la protuberancia que parecía un sexto dedo. Se revisaron las cuatro imágenes en tamaño nativo, el detalle señalado ampliado y los recortes circulares de 150/48 px. Las versiones previas quedan en [archive](archive/) y sus referencias exactas en correctionHistory del manifiesto.

**Pendientes de revisión del usuario, sin aprobación anatómica automática:** la ocra mujer muestra tres dedos largos y un pulgar en el guante de la pluma; la tymadora mujer tiene tres dedos largos y pulgar en la palma abierta. La xelor mujer conserva la primera generación, con una punta del casco tocando el borde superior. Estas imágenes permanecen sin cambios hasta indicación del usuario.

Validación de las cuatro correcciones: **21 pruebas existentes** de catálogo/selector correctas y compilación de producción sin errores TypeScript ni avisos de Vite. Verificados los cuatro WebP de 512 px, PNG corregidos, originales archivados y hashes de prompts/referencias. Los otros **356 retratos y registros permanecen idénticos**. Estas pruebas no sustituyen la revisión visual individual ni cierran las observaciones que siguen pendientes.

La colección llega a **360/620 rostros producidos; 260 pendientes**, con **0/38 trajes alternativos**, reservados para después. El progreso marca producción verificada por archivo/hash/modelo, no aprobación visual del usuario. Los 320 archivos y registros anteriores permanecen idénticos. Originales PNG opacos cuadrados en temp/profile-avatars/masters/v1/; WebP de 512 × 512 px en public/avatars/classes/v1/. Prompts exactos, poses, referencias con hashes e historial de correcciones en [manifest.json](manifest.json). Generación mediante la herramienta integrada image_gen.

Aplicar [la migración aditiva del noveno rostro](../../../supabase/migrations/20261214020000_profile_ninth_heads.sql) después de la del octavo antes del despliegue. Añade únicamente las 40 rutas exactas; conserva perfiles, catálogos, permisos e imágenes anteriores. No se ejecutó SQL alojado.

Validación del rostro 9: **1.094 pruebas** correctas, compilación de producción sin errores TypeScript ni avisos de Vite, **465 comprobaciones SQL** locales y revisión de navegador de las 40 imágenes/zoom, filtros combinados, aplicación explícita y anchos de 320/390 px sin desbordamiento ni errores de página. Auditoría: los 320 archivos y registros previos, las 40 filas del inventario histórico y sus modelos permanecen idénticos; los 40 nuevos PNG/WebP, prompts y referencias coinciden con sus hashes. Estas comprobaciones técnicas no cierran las observaciones visuales pendientes indicadas arriba.

## Rostro 8 — Forge 0.4.52 — 2026-12-13

40 retratos nuevos: octavo rostro/peinado de las **20 clases**, hombre y mujer, con traje habitual. Se contrastaron ambos ángulos y el cuerpo completo del cliente oficial **DOFUS 3.8.4.8**, conservando los identificadores del inventario histórico. Cada composición tiene prompt exacto, referencias con hashes, PNG original y revisión individual ampliada y circular de 150/48 px. Se conserva la primera generación para elección del usuario.

![Octavo rostro de las 20 clases](look-8-preview.webp)

![Octavo rostro en recortes circulares](look-8-circular-preview.webp)

[Registro individual de revisión](look-8-review.json). La inspección registra dudas y diferencias respecto al modelo; no constituye aprobación del usuario ni una auditoría nueva de los 280 retratos anteriores. Entre las observaciones: dedos superpuestos en las manos juntas del hipermago, banda de madera demasiado baja en el brazo levantado de la sadida y márgenes superiores justos en algunos peinados/gorros. No se regeneran automáticamente esas primeras versiones.

**Correcciones expresamente solicitadas durante la tanda:** la hipermaga conserva rostro/pose y ahora tiene cuatro dedos largos visibles en CADA mano cruzada y mangas/guanteletes con un recorrido más claro. La primera edición había dejado tres dedos en la mano del extremo derecho; se corrigió también tras el recordatorio del usuario, conservando ambas versiones anteriores. La uginak conserva rostro/pose/vaso y ahora muestra cuatro dedos largos con garras rodeando el vaso, con el pulgar al lado opuesto. Las revisiones iniciales no detectaron bien esos defectos: quedan conservadas en originalGeneration y correctionHistory, junto a los PNG iniciales, [WebP de la hipermaga](archive/huppermage-look-8-f-before-hands-sleeves-fix.webp), [WebP de la uginak](archive/ouginak-look-8-f-before-cup-hand-fix.webp), prompts exactos de edición y hashes.

La colección llega a **320/620 rostros terminados, 300 pendientes**. Los **38 trajes alternativos** siguen reservados para después. PNG nativos opacos en temp/profile-avatars/masters/v1/<clase>-look-8-<m|f>.png; WebP de 512 × 512 px en public/avatars/classes/v1/. Herramienta integrada image_gen. El original es cuadrado; el círculo se aplica en la interfaz.

Aplicar [la migración aditiva del octavo rostro](../../../supabase/migrations/20261214010000_profile_eighth_heads.sql) antes de desplegar. Agrega únicamente las 40 rutas exactas; no cambia perfiles, permisos, banners ni las imágenes anteriores. No se ejecutó SQL alojado. La galería permite filtrar el rostro 8, inspeccionar y aplicar explícitamente cada retrato; Novedades identifica esta tanda. El rostro 9 comparte esta misma versión.

Validación del rostro 8: **1.087 pruebas** de Vitest correctas; compilación de producción sin errores de TypeScript ni avisos de Vite; **425 comprobaciones SQL** locales (PGlite) de catálogo, selección, repetición de migración, conservación de perfiles/permisos y rechazo de URLs inyectadas. Navegador: las 40 imágenes cargan y se amplían, filtros combinados de clase/rostro/género/Novedades, aplicación explícita y anchos de 320/390 px sin desbordamiento. Los 280 archivos y registros anteriores conservan exactamente sus hashes y datos.

## Belíade / Bellaphone — Forge 0.4.51 — 2026-12-13

14 primeras generaciones nuevas: hombre y mujer de los rostros **1–7**, con traje habitual y los modelos exactos del cliente oficial **DOFUS 3.8.4.8**, raza **21**. Cada imagen tiene prompt, pose, referencias con hashes, IDs de cabeza/cuerpo y observación individual ampliada y en círculos de 150/48 px. Se conserva la primera generación para revisión del usuario, sin retoques automáticos. [Registro de revisión](bellaphone-review.json).

![Belíade: siete rostros masculinos y femeninos](bellaphone-preview.webp)

**Corrección solicitada del rostro 6 femenino (0.4.51):** se eliminó el volumen y la costura curva del vestido que parecían un pecho en la espalda. La tela sigue ahora un único dorso y cintura, conservando la cara, el sexto peinado, la pose y el encuadre. Se contrastaron también las vistas traseras 5/6 del traje real y se revisaron la zona marcada ampliada y los círculos de 150/48 px. La revisión original no detectó el defecto; queda conservada junto al PNG inicial, [el WebP anterior](archive/bellaphone-look-6-f-before-back-fix.webp), el prompt exacto de edición y los hashes en `correctionHistory` del manifiesto. Los otros 279 retratos mantienen sus archivos. La corrección usa la misma ruta autorizada y no requiere otra migración.

![Belíade mujer 6: espalda antes y después](bellaphone-look-6-f-back-review.webp)

**Observaciones pendientes de elección del usuario:** los hombres de los rostros 2 y 3 presentan formas doradas que pueden sugerir un tercer cuerno. En el hombre del rostro 7, la mano queda parcialmente recortada y no permite comprobar todos los dedos. Las demás observaciones de encuadre y oclusión de manos están registradas por imagen; la revisión no equivale a una aprobación del usuario. Los 266 retratos anteriores conservan sus archivos y registros.

La colección queda en **280/620 rostros terminados, 340 pendientes**. Belíade tiene diez rostros por género en este cliente: quedan el **8, 9 y 10**, con ambos sexos, para las próximas tandas. Solo tiene el traje habitual disponible en los datos de creación; los 38 trajes alternativos históricos siguen mapeados para después. No se regeneran los inventarios antiguos con el cliente nuevo.

PNG nativos inmutables: `temp/profile-avatars/masters/v1/bellaphone[-look-<n>]-<m|f>.png`. WebP de 512 × 512 px: `public/avatars/classes/v1/`. El original es cuadrado y el círculo se aplica en la interfaz. Las rutas del primer rostro no llevan `look-1`.

Aplicar [la migración aditiva de Belíade](../../../supabase/migrations/20261213220000_profile_bellaphone_heads.sql) antes del despliegue. Inserta solo estas 14 rutas autorizadas; no cambia perfiles, permisos ni banners. No se ejecutó SQL alojado.

Para continuar únicamente esta clase, usar `python scripts/extract-avatar-looks.py --class bellaphone --export-head <n>`; la extracción usa el catálogo generado y conserva los registros de las otras clases.

Validación: **1.085 pruebas** de Vitest y `pnpm build` correctos, sin avisos de Vite; catálogo oficial de 20 clases verificado. **385 comprobaciones SQL** en PostgreSQL local desechable (PGlite): repetición de la migración, rutas seleccionables, conservación de perfiles/permisos y rechazo de URLs externas. Navegador: carga y zoom de las 14 imágenes, filtros de rostro/género/Novedades, aplicación explícita y anchos de 320/390 px sin desbordamiento. La extracción dirigida conserva intactos los 38 registros históricos del inventario. Los resultados visuales siguen pendientes de elección del usuario.

## Rostro 7 — Forge 0.4.26 — 2026-11-26

38 retratos del séptimo rostro/peinado: hombre y mujer de las 19 clases, con traje habitual y referencias exactas del cliente **DOFUS 3.7.14.18**. La galería llega a **266 retratos: 266/600 rostros terminados, 334 pendientes**. Los 38 trajes alternativos siguen inventariados para después.

![Séptimo rostro de las 19 clases](look-7-preview.webp)

![Séptimo rostro en círculos de 150 y 48 px](look-7-circular-preview.webp)

[Observaciones de esta tanda](look-7-review.json): cada imagen se inspeccionó ampliada y en círculos de 150/48 px; las manos visibles tienen ampliaciones locales. Esto no constituye una nueva auditoría de los 228 retratos anteriores. El aniripsa hombre conserva la pose con ambas manos corregidas a petición del usuario. La xelor mujer usa **exactamente su primera generación**, restaurada por elección expresa. Los zurcaráks se ajustaron al encuadre de busto de la colección, tras descartar los acercamientos excesivos.

**Preferencia de producción desde el 26 de noviembre:** conservar la primera generación de cada imagen futura, terminar la tanda para revisión del usuario y editar solo las imágenes que solicite. La inspección registra observaciones; no autoriza regenerar automáticamente. No cambiar la distancia habitual de los retratos.

PNG nativos opacos: `temp/profile-avatars/masters/v1/<clase>-look-7-<m|f>.png`. WebP de 512 × 512 px: `public/avatars/classes/v1/`. Herramienta integrada `image_gen`; prompts exactos, referencias, hashes e intentos descartados conservados en [manifest.json](manifest.json). El círculo se aplica al mostrar el avatar; el original sigue cuadrado.

Aplicar [la migración aditiva de esta tanda](../../../supabase/migrations/20261126040000_profile_art_seventh_heads_and_locations.sql) antes de desplegar. Agrega 38 rutas de retratos y ocho de banners, sin cambiar perfiles ni permisos. Los 228 retratos y 60 banners anteriores conservan sus archivos y registros. No se ejecutó SQL alojado.

## Rostro 6 — Forge 0.4.25 — 2026-11-26

38 retratos nuevos del sexto rostro/peinado, hombre y mujer de las 19 clases, con traje habitual y poses propias. Referencias exactas del cliente instalado DOFUS 3.7.14.18. **228/600 rostros terminados, 372 pendientes**; los 38 trajes alternativos quedan para después. Se incorporan a la misma 0.4.25 junto con la nueva galería.

![Sexto rostro de cada clase](look-6-preview.webp)

![Sexto rostro en círculos de 150 y 48 px](look-6-circular-preview.webp)

[Revisión individual de esta tanda](look-6-review.json): imagen ampliada, referencias y círculos de 150/48 px. Una segunda pasada revisó ampliaciones de las manos visibles; se corrigieron específicamente los cinco dedos del agarre de la hoja de la pandawa mujer y del aro del uginak hombre tras las observaciones del usuario. La revisión adicional separó también los dos dedos recogidos en el saludo de la hipermaga. Los intentos anteriores, prompts, referencias y hashes quedan en el manifiesto. Se ajustaron también el encuadre del ocra hombre, las manos del zurcarák hombre y los encuadres de la selotrop mujer y del sram hombre. Los **190 retratos anteriores conservan sus archivos y registros**; esta tanda no sustituye la auditoría histórica.

PNG nativos opacos en `temp/profile-avatars/masters/v1/<clase>-look-6-<m|f>.png`; WebP de 512 × 512 px en `public/avatars/classes/v1/`. Herramienta integrada `image_gen`; prompts exactos en [manifest.json](manifest.json). Las imágenes siguen siendo cuadradas para ampliarlas; el círculo solo se aplica al mostrarlas como avatar.

Aplicar `supabase/migrations/20261126020000_profile_art_sixth_heads_and_locations.sql` antes del despliegue. Agrega únicamente 38 rutas de retratos y ocho de banners, sin cambiar perfiles ni permisos. No se ejecutó SQL alojado.

## Rostro 5 — 2026-11-26

38 fan arts nuevos: quinto rostro/peinado de las 19 clases, hombre y mujer, con traje habitual y poses propias, basados en los modelos exactos del cliente DOFUS 3.7.14.18. **190/600 rostros terminados, 410 pendientes**. Los 38 trajes alternativos siguen mapeados para después.

![Quinto rostro de cada clase](look-5-preview.webp)

![Quinto rostro en círculos de 150 y 48 px](look-5-circular-preview.webp)

El [registro de esta tanda](look-5-review.json) recoge la revisión individual ampliada y en círculo; el [manifiesto](manifest.json) conserva prompts exactos, referencias con hashes, modelos e intentos descartados. Los 152 retratos previos mantienen sus archivos y registros. Esta revisión cubre solo los 38 nuevos, sin sustituir la auditoría histórica de abajo.

Se restauró intacta la primera xelor mujer por preferencia del usuario. Se ajustaron el agarre de la taza del zurcarák hombre, ambas manos del sram hombre y la mano del pandawa hombre, incluido el último dedo señalado: pulgar recogido de forma natural y parcialmente oculto, sin el extremo grueso junto a la muñeca. Los descartes conservan sus prompts y hashes. La oclusión natural de los dedos se distingue de una mano completamente expuesta.

PNG nativos opacos en `temp/profile-avatars/masters/v1/<clase>-look-5-<m|f>.png`; WebP de 512 × 512 px en `public/avatars/classes/v1/`. Generados y editados con la herramienta integrada `image_gen`. El recorte circular es de presentación; se conserva la ilustración cuadrada para ampliar.

Aplicar `supabase/migrations/20261126010000_profile_art_fifth_heads_and_locations.sql` antes del despliegue: agrega únicamente las 38 rutas de retratos y ocho de banners. Conserva perfiles y permisos y admite repetición. No se ejecutó contra la base de datos alojada.

## Revisión visual de la colección — 2026-11-24

Se inspeccionaron individualmente los **152 PNG maestros** ampliados y los WebP públicos en recortes circulares de 150 y 48 px. La primera pasada dejó 139 sin anomalías evidentes y 13 hallazgos o dudas. **Los 13 retratos se corrigieron y volvieron a revisar individualmente**, ampliados y en ambos recortes. El [registro por imagen](visual-audit.json) vincula el resultado a los hashes finales y conserva el hallazgo anterior en `previousReview`. Los banners quedan fuera del alcance de esta revisión.

![Los 13 retratos corregidos y revisados](audit-corrections-preview.webp)

| Retrato | Corrección revisada | Estado |
| --- | --- | --- |
| [Ocra hombre · 1](../../../public/avatars/classes/v1/cra-m.webp) | Las dos ramas de la cuerda llegan al extremo posterior de la flecha, detrás de las plumas. | Corregido y revisado |
| [Zobal hombre · 1](../../../public/avatars/classes/v1/masqueraider-m.webp) | Cuatro dedos largos y un pulgar en la palma abierta en escorzo. | Corregido y revisado |
| [Osamodas mujer · 2](../../../public/avatars/classes/v1/osamodas-look-2-f.webp) | Mano izquierda con pulgar en el lado correcto; índice bajo el pío y tres dedos recogidos. | Corregido y revisado |
| [Osamodas mujer · 3](../../../public/avatars/classes/v1/osamodas-look-3-f.webp) | Cuatro dedos largos y un solo pulgar en la mano horizontal. | Corregido y revisado |
| [Zurcarák hombre · 3](../../../public/avatars/classes/v1/ecaflip-look-3-m.webp) | Mano y muñeca con pelaje crema, cinco dedos y pequeñas garras; eliminado el guante marrón inventado tras contrastar dos vistas completas del modelo. | Corregido y revisado |
| [Aniripsa mujer · 1](../../../public/avatars/classes/v1/eniripsa-f.webp) | Palma izquierda con cuatro dedos largos separados y un pulgar. | Corregido y revisado |
| [Aniripsa hombre · 2](../../../public/avatars/classes/v1/eniripsa-look-2-m.webp) | Cinco dedos distinguibles en la palma bajo el soplo. | Corregido y revisado |
| [Selotrop mujer · 2](../../../public/avatars/classes/v1/eliotrope-look-2-f.webp) | Cinco dedos visibles en la palma bajo el portal. | Corregido y revisado |
| [Selotrop mujer · 3](../../../public/avatars/classes/v1/eliotrope-look-3-f.webp) | Cinco dedos por mano, lateralidad y dos muñecas continuas alrededor del portal. | Corregido y revisado |
| [Osamodas mujer · 4](../../../public/avatars/classes/v1/osamodas-look-4-f.webp) | Palma izquierda con cinco dedos separados bajo la pluma. | Corregido y revisado |
| [Tymador hombre · 3](../../../public/avatars/classes/v1/rogue-look-3-m.webp) | Mano levantada con cuatro dedos flexionados y un pulgar, conservando el guante. | Corregido y revisado |
| [Sadida mujer · 2](../../../public/avatars/classes/v1/sadida-look-2-f.webp) | Cinco dedos con siluetas separadas en el guante abierto. | Corregido y revisado |
| [Sram mujer · 1](../../../public/avatars/classes/v1/sram-f.webp) | Eliminados la franja de piel y el puño adicional detrás del hombro que sugerían un tercer brazo. Se conserva la mano elegida por el usuario: índice y medio extendidos, anular y meñique plegados y un pulgar. | Corregido y revisado |

La aclaración del usuario ubicó el defecto de la sram en el hombro/espalda, no en su mano. En 0.4.27 se usó la versión que eligió como referencia y se corrigió esa silueta, descartando la variante de palma abierta. Se revisaron la imagen completa, el detalle del hombro y los recortes circulares. La ilustración anterior y ambos prompts quedan en el historial.

![Sram: detalle del hombro antes y después](sram-shoulder-review.webp)

**El zurcarák hombre del rostro 4 se conserva sin cambios:** el usuario aclaró que estaba bien. Los otros 139 PNG y WebP mantienen sus hashes anteriores. Se conservan los rostros, trajes, expresiones y composición de los retratos editados. No cambian las rutas autorizadas ni los perfiles guardados; estas sustituciones no requieren una nueva migración.

Los PNG finales están en `temp/profile-avatars/masters/v1/` y los WebP públicos en `public/avatars/classes/v1/`. En el [manifiesto](manifest.json), `correctionHistory` conserva los prompts exactos de edición, referencias, hashes y notas de revisión; `originalGeneration` conserva la generación anterior. Los intentos descartados del zurcarák, la aniripsa y la sram también guardan prompt, hash y motivo. Se usó la herramienta integrada `image_gen`.

Esta revisión visual no garantiza una anatomía perfecta ni sustituye una comparación exhaustiva de las manos de los 152 modelos del juego. Cada futura edición debe revisar primero el retrato y sus referencias, y después su resultado ampliado y en círculo antes de aprobarlo o pasar al siguiente.

## Rostro 4

38 retratos nuevos para las 19 clases, masculino y femenino, con el cuarto rostro/peinado y el traje habitual del cliente DOFUS 3.7.14.18. Cada ilustración conserva el modelo exacto y tiene una pose propia. Los rostros anteriores siguen disponibles. El progreso actual es de 152/600 rostros terminados y 448 pendientes; los 38 trajes alternativos siguen reservados para después.

![Cuarto rostro de cada clase](look-4-preview.webp)

![Cuarto rostro en recortes circulares de 150 y 48 px](look-4-circular-preview.webp)

PNG originales en `temp/profile-avatars/masters/v1/<clase>-look-4-<m|f>.png`; la web usa `public/avatars/classes/v1/<clase>-look-4-<m|f>.webp` a 512 × 512 px. Cada entrada guarda el prompt exacto, pose, ids de cabeza/cuerpo, versión del cliente y hashes de las referencias y archivos finales. Dos renders del cuarto modelo establecen la identidad y el retrato aprobado aporta la técnica.

Aplicar `supabase/migrations/20261123050000_profile_art_fourth_heads_and_locations.sql` antes del despliegue. Agrega 38 retratos y ocho escenarios a los catálogos existentes, conserva perfiles y permisos, y puede repetirse. No se ha ejecutado contra la base de datos alojada desde este trabajo.

Las seis correcciones de anatomía de esta tanda conservan el prompt y PNG anteriores en `originalGeneration`, además del prompt exacto de edición y sus referencias. Se revisaron manos, lateralidad, continuidad de los dos brazos y un solo torso antes de actualizar los PNG y WebP.

![Seis retratos con anatomía corregida](anatomy-corrections-preview.webp)

## Rostro 3

38 retratos nuevos para las 19 clases, masculino y femenino, con el tercer rostro/peinado y el traje habitual del cliente DOFUS 3.7.14.18. Cada dibujo conserva su modelo exacto y tiene una pose y expresión propias. Los rostros 1 y 2 siguen disponibles. Esa tanda completó 114/600 rostros; los 38 trajes alternativos siguen reservados para después.

![Tercer rostro de cada clase](look-3-preview.webp)

![Tercer rostro en recortes circulares de 150 y 48 px](look-3-circular-preview.webp)

PNG originales: `temp/profile-avatars/masters/v1/<clase>-look-3-<m|f>.png`. La web usa `public/avatars/classes/v1/<clase>-look-3-<m|f>.webp` a 512 × 512 px. El manifiesto guarda el prompt exacto, pose, ids y texturas del modelo, versión del cliente, hashes de las referencias y hashes del PNG y WebP. La técnica se mantiene con el retrato aprobado; la identidad viene de dos renders del tercer modelo.

Antes del despliegue, aplicar `supabase/migrations/20261123040000_profile_art_third_heads_and_locations.sql`. Solo agrega 38 retratos y ocho escenarios a los catálogos existentes; conserva las fotos, portadas y permisos actuales. No se ha ejecutado en la base de datos alojada desde este trabajo.

## Rostro 2

El número identifica el rostro/peinado del juego, no una técnica artística diferente. Se usa el traje habitual; los trajes alternativos se producirán después de los rostros. La posición empieza en 1 y sigue `order` e `id` del cliente. Las etiquetas internas no siempre son consecutivas: usar los ids guardados para reproducir el modelo exacto.

![Rostro 2: las 19 clases, masculino y femenino](look-2-preview.webp)

![Recortes circulares de 150 y 48 px](look-2-circular-preview.webp)

Los originales PNG están en `temp/profile-avatars/masters/v1/`. La web usa WebP opaco de 512 × 512 px con el fondo de acuarela incluido. Los primeros retratos conservan `<clase>-<m|f>.webp`; los nuevos usan `<clase>-look-2-<m|f>.webp`. El recorte circular se aplica al mostrar el perfil, conservando la ilustración cuadrada completa para ampliarla.

## Continuar otra tanda

1. Ejecutar `python scripts/extract-avatar-looks.py --export-head <posición>` con el cliente del juego instalado. Exporta referencias locales y actualiza el inventario sin cambiar los modelos usados por el planificador.
2. Renderizar el rostro seleccionado desde dos ángulos con el renderer existente; observar sus diferencias. Algunos rostros cambian la máscara o eliminan la capucha/sombrero.
3. Revisar las poses existentes, elegir una nueva y generar una ilustración por sexo usando el retrato aprobado como referencia de técnica y los renders como referencia de identidad.
4. Inspeccionar individualmente el PNG nativo, cada mano ampliada y el recorte circular pequeño. Archivar siempre el primer original y su prompt. Por la última instrucción del usuario, conservar cada primera generación y registrar las observaciones concretas sin regenerar ni reencuadrar automáticamente. Corregir solo cuando el usuario solicite ese cambio y reinspeccionar el resultado; conservar todos los intentos y prompts exactos. No confundir una oclusión natural con un dedo ausente ni certificar como correcta una anatomía dudosa.
5. Ejecutar `node scripts/sync-avatar-progress.mjs`. Solo tacha retratos con archivo, hash y prompt verificados. Los demás quedan pendientes.
6. Registrar únicamente los retratos terminados en el selector y en una migración aditiva de `profile_avatar_catalog`, reflejada en `schema.sql`. Los prompts y el progreso viven en el repositorio; la base de datos solo autoriza rutas públicas exactas.

## Publicación del rostro 2

Aplicar `supabase/migrations/20261123020000_profile_avatar_second_heads.sql` en Supabase **antes de publicar el selector ampliado**. El despliegue del frontend no ejecuta migraciones SQL. Esta migración solo agrega las 38 rutas nuevas; conserva las fotos guardadas, las rutas anteriores y los permisos del catálogo. Puede repetirse sin duplicar entradas. No se ha ejecutado contra producción desde este trabajo.
