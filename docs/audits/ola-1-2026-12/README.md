# Ola 1 · Verdad del juego y cacería de bugs

**29 de diciembre de 2026 · revisión `4aa15c63` (la segunda revisión de los P1, sobre `65625f8d` o posterior) · Forge 0.4.69 pendiente, juego 3.8.4.9.** Auditoría de solo lectura. Lo marcado con `[x]` está arreglado (todo en la 0.4.70).

88 agentes: 40 revisores, 40 refutadores que intentaron tumbar cada hallazgo, una búsqueda de huecos, 6 segundas revisiones de los P1 y una consolidación. De 298 hallazgos, 3 se refutaron y los otros 295 quedaron en **200 problemas distintos**. Aquí están 193; 7 de privacidad o abuso se guardan aparte, fuera del repositorio, hasta corregirlos.

| Prioridad | En este documento | Qué significa |
|---|---|---|
| P0 | 0 | Pérdida masiva de datos, agujero de seguridad o números mal en todo el sitio |
| P1 | 29 | Resultado equivocado o recorrido roto en uso normal |
| P2 | 74 | Caso límite con efecto real |
| P3 | 90 | Menor |

El detalle de cada número (cómo reproducirlo, archivo, línea y arreglo) está en [hallazgos.md](hallazgos.md).

## Cuánto confiar en esto

- **Confirmado** significa que un segundo agente lo reprodujo o siguió el código de punta a punta. Solo cayeron 3 de 298, una proporción baja: antes de arreglar, escribir primero el test que falla.
- No se usó navegador, producción ni la base alojada. Casi todo lo de base de datos y CI se leyó, no se ejecutó.
- El motor se juzgó por su código Rust y, en algunas áreas, con el WASM compilado; no se recompiló.
- Las líneas corresponden a la revisión auditada. `useForge.ts`, `OptimizerModal.tsx`, `ForgeParts.tsx`, `recentForges.ts`, `loaders.ts` y `dataStore.ts` cambiaron después.

## Orden recomendado

| Lote | Tema | P1 | P2 | P3 |
|---|---|---|---|---|
| [L0](#l0) | Antes de fusionar el PR #544 (0.4.69) | 1 | 0 | 1 |
| [L1](#l1) | No perder el trabajo del jugador | 5 | 12 | 6 |
| [L2](#l2) | Datos del juego, caché y publicación | 2 | 5 | 5 |
| [L3](#l3) | Reglas del juego en la Forjadora y el planificador | 9 | 3 | 7 |
| [L4](#l4) | Hechizos, armas y daño | 8 | 10 | 6 |
| [L5](#l5) | Pantalla de la Forjadora | 0 | 6 | 12 |
| [L6](#l6) | Planificador, catálogo y comparador | 0 | 10 | 15 |
| [L7](#l7) | Cuenta, comunidad y administración | 2 | 16 | 20 |
| [L8](#l8) | Compartir, SEO e idiomas | 2 | 9 | 7 |
| [L9](#l9) | Accesibilidad y personaje | 0 | 3 | 11 |

Los lotes van en ese orden, pero L5 a L9 no dependen entre sí. Dentro de cada lote, primero P1 y esfuerzo S. Cada arreglo lleva su test de regresión. Los de privacidad van junto con L7 y L8.

<a id="l0"></a>

## L0 · Antes de fusionar el PR #544 (0.4.69)

La 1 entró en `main` con la 0.4.69 y se corrige en la 0.4.70. La 106 es comprobar una migración en la base alojada.

- [x] **[1](hallazgos.md#h1)** · P1 · S · El perfil abierto por enlace muestra las builds del último deploy y no las refresca (regresión pendiente en 0.4.69)
- [ ] **[106](hallazgos.md#h106)** · P3 · S · La lista de migraciones para la base alojada omite 20261228040000

<a id="l1"></a>

## L1 · No perder el trabajo del jugador

Casi todo es esfuerzo S. Tocan los mismos archivos (historial, borrador, enlace con la build publicada): hacerlo en serie, no en paralelo.

- [x] **[12](hallazgos.md#h12)** · P1 · S · Deshacer después de abrir otra build mezcla las dos y Actualizar puede sobrescribir la publicada equivocada
- [x] **[13](hallazgos.md#h13)** · P1 · S · Pulsar dos veces el logo o Reiniciar destruye la build sin guardar
- [x] **[14](hallazgos.md#h14)** · P1 · S · Abrir el enlace de otra persona y pulsar el logo borra tu borrador propio
- [x] **[15](hallazgos.md#h15)** · P1 · S · Entrar con ?class= o tocar la pantalla mientras carga un enlace reemplaza tu borrador
- [x] **[16](hallazgos.md#h16)** · P1 · S · Editar una build propia desde una colección pierde pasivas, transformación del arma, firmas y bono de mascota
- [x] **[61](hallazgos.md#h61)** · P2 · S · Importar una orden con build y deshacer pierde el enlace a tu build publicada
- [x] **[62](hallazgos.md#h62)** · P2 · S · Ctrl+Shift+Z no rehace y Ctrl+Z falla con Bloq Mayús
- [x] **[63](hallazgos.md#h63)** · P2 · S · Con dos pestañas abiertas se borran favoritos
- [x] **[64](hallazgos.md#h64)** · P2 · S · Escribir el nombre de la build agota el historial de deshacer
- [x] **[65](hallazgos.md#h65)** · P2 · S · Refrescar con el catálogo caído y elegir clase borra la build
- [x] **[66](hallazgos.md#h66)** · P2 · S · Publicar en una conexión lenta puede devolverte al planificador
- [x] **[68](hallazgos.md#h68)** · P2 · S · La ventana Publicar queda bloqueada si la build enlazada ya no existe
- [x] **[69](hallazgos.md#h69)** · P2 · S · Abrir Actualizar sin sesión lista crea un duplicado marcado como remix de tu propia build
- [x] **[70](hallazgos.md#h70)** · P2 · S · No se puede publicar un remix si borraron la original
- [x] **[72](hallazgos.md#h72)** · P2 · S · Renombrar la build en el planificador se pierde al actualizar
- [x] **[76](hallazgos.md#h76)** · P2 · S · La ventana 'Restaurar versión' puede aplicar la versión de una build sobre otra
- [x] **[81](hallazgos.md#h81)** · P2 · S · Cambiar el usuario y fallar al guardar el resto borra la biografía escrita
- [x] **[144](hallazgos.md#h144)** · P3 · S · Con el almacenamiento lleno o bloqueado fallan favoritos y ajustes
- [x] **[147](hallazgos.md#h147)** · P3 · S · Un fallo al guardar etiquetas se muestra como éxito y puede borrarlas
- [x] **[149](hallazgos.md#h149)** · P3 · S · Cancelar mientras se publica no cancela y puede enlazar otra build
- [x] **[151](hallazgos.md#h151)** · P3 · S · Tu build abierta desde Guardados se publica como remix de sí misma
- [x] **[198](hallazgos.md#h198)** · P3 · S · El 'Deshacer' de los avisos revierte otra acción
- [x] **[199](hallazgos.md#h199)** · P3 · S · Ctrl+Z cambia la build detrás de ventanas abiertas

<a id="l2"></a>

## L2 · Datos del juego, caché y publicación

La 2 primero: sin ella, cualquier dato corregido en L3 y L4 tarda en llegar. La 30 cubre los datos corregidos sin cambio de versión del juego.

- [x] **[2](hallazgos.md#h2)** · P1 · S · version.json queda en caché un día: el JS nuevo usa el catálogo del parche anterior
- [x] **[17](hallazgos.md#h17)** · P1 · S · La actualización horaria puede publicar un catálogo vacío o sin stats y no corregirse sola
- [x] **[30](hallazgos.md#h30)** · P2 · M · Los datos corregidos sin cambio de versión del juego no llegan a quienes ya visitaron el sitio
- [x] **[31](hallazgos.md#h31)** · P2 · S · Tras una caída de red, es/fr/pt necesitan pulsar Reintentar hasta cuatro veces
- [x] **[103](hallazgos.md#h103)** · P2 · M · El procedimiento documentado para restaurar el respaldo no funciona. El script nuevo está sin probar: ejecutar una vez Actions > Database > Run workflow antes de confiar en él.
- [x] **[104](hallazgos.md#h104)** · P2 · S · El anuncio de Discord sale antes de que el sitio esté desplegado
- [ ] **[105](hallazgos.md#h105)** · P2 · M · El bench de la Forja da verde aunque un cambio de TypeScript empeore las builds. A medias: el bench avisa de que no puede ver cambios de TypeScript. Detectarlos exige correr la base desde un checkout completo.
- [x] **[191](hallazgos.md#h191)** · P3 · S · El límite de tiempo de la base no cubre una respuesta que se corta a mitad
- [x] **[194](hallazgos.md#h194)** · P3 · S · El CI puede aceptar un motor WASM desactualizado
- [x] **[195](hallazgos.md#h195)** · P3 · S · Una descarga fallida deja las guías de es, fr y pt en el parche anterior
- [x] **[196](hallazgos.md#h196)** · P3 · S · Forzar la actualización de datos no rehace las guías ni las notas de parche
- [x] **[197](hallazgos.md#h197)** · P3 · S · Una pestaña abierta no se entera de los datos nuevos del juego

<a id="l3"></a>

## L3 · Reglas del juego en la Forjadora y el planificador

Exige bench. Grabar antes una línea base nueva: quitar piezas y runas ilegales bajará puntuaciones con razón, y la regla «nunca baja» lo marcaría como fallo. La 105 (L2) va antes, porque hoy el bench no detecta cambios de TypeScript. Al final, regenerar `class-gear.json` una sola vez. La prueba 1 decide parte de la 3.

- [ ] **[3](hallazgos.md#h3)** · P1 · M · Con Dracorunas apagadas, la Forja ignora los topes de PA/PM, los sets primordiales y las conversiones de piezas fijadas
- [ ] **[6](hallazgos.md#h6)** · P1 · M · La Forja y las guías recomiendan ítems que no se pueden equipar o combinar (Khardboard, Jiva Necklace, espadas de misión)
- [ ] **[7](hallazgos.md#h7)** · P1 · M · 37 ítems con condición 'A o B' se tratan como 'A y B'
- [ ] **[8](hallazgos.md#h8)** · P1 · M · Se permiten runas y exos en 201 ítems marcados como no forjamagueables
- [ ] **[9](hallazgos.md#h9)** · P1 · M · Los exos de PA, PM y alcance se suman entre piezas, pero el juego cuenta uno de cada tipo
- [ ] **[10](hallazgos.md#h10)** · P1 · M · Las pasivas de combate de PA, PM y alcance se recortan al tope 12/6/6
- [ ] **[11](hallazgos.md#h11)** · P1 · S · Con objetivo de Daño general, la Forja pone runas sin nombre que se pierden y marca mínimos falsos
- [ ] **[20](hallazgos.md#h20)** · P1 · S · Las builds de nivel 200 de las guías pierden 19 de sus 43 Dracorunas
- [ ] **[21](hallazgos.md#h21)** · P1 · S · Las líneas 'Air damage' en minúscula rompen Dracorunas de armas y el Ébano
- [ ] **[33](hallazgos.md#h33)** · P2 · S · El planificador no cuenta la pasiva de Dofus que otorga un set primordial
- [ ] **[38](hallazgos.md#h38)** · P2 · M · Con daño elemental como objetivo, la Forja no valora runas de daño en piezas con Ébano
- [ ] **[40](hallazgos.md#h40)** · P2 · S · Un nivel máximo de ítem bajo deja vacíos los nueve espacios de equipo
- [ ] **[107](hallazgos.md#h107)** · P3 · S · La Dofusteuse no mueve las stats derivadas en el planificador
- [ ] **[109](hallazgos.md#h109)** · P3 · S · El mismo anillo de set en los dos espacios se cuenta distinto según la pantalla
- [ ] **[110](hallazgos.md#h110)** · P3 · S · Runas olvidadas en un espacio vacío cuentan si se fija ese espacio
- [ ] **[113](hallazgos.md#h113)** · P3 · S · El Ébano da 1 de Potencia menos en valores exactos como 90
- [ ] **[114](hallazgos.md#h114)** · P3 · S · Las Botas de Mil Leguas ofrecen un '-1 PM' que el juego nunca aplica
- [ ] **[115](hallazgos.md#h115)** · P3 · S · El modo 'Al máximo' da a Rykke Errel's Bravery su peor caso
- [ ] **[129](hallazgos.md#h129)** · P3 · M · El bono de mascota no se revisa al final y puede fallar un mínimo alcanzable
- [ ] **201** · P3 · S · Los límites de las runas de trascendencia son 60/40/20 y la regla da 61/41/21 (101 menos la densidad de la runa). 48 ítems rechazan un rango que el juego permite, por ejemplo Gates of Bonta con Esquiva PM. Lo encontró un refutador y no pasó por un segundo control.
- [ ] **202** · conocido · «Bonus de set < 2» cuenta sets activos, no piezas. `dev` y `main` comparan el máximo de piezas; `forge-next` ya lo tiene bien. Traer ese arreglo.

<a id="l4"></a>

## L4 · Hechizos, armas y daño

4, 5, 23 y 26 cambian `fetch-spells.ts`: juntarlas para regenerar los hechizos una vez. Las que tocan el modo daño también pasan por el bench. 46 y 47 esperan prueba en el juego; no tocar antes.

- [x] **[4](hallazgos.md#h4)** · P1 · M · El grado de los hechizos se elige con niveles inventados (50/100/125/150/200)
- [x] **[5](hallazgos.md#h5)** · P1 · M · Curas, retiros de característica o resistencia y daño por % de vida se importan como daño elemental
- [x] **[22](hallazgos.md#h22)** · P1 · S · Los hechizos de rango 0-N se calculan siempre como cuerpo a cuerpo
- [x] **[23](hallazgos.md#h23)** · P1 · S · El bono de alcance se suma también a hechizos de alcance fijo
- [x] **[24](hallazgos.md#h24)** · P1 · L · Los hechizos de 'mejor elemento' se calculan siempre con Fuerza
- [x] **[25](hallazgos.md#h25)** · P1 · S · El total del hechizo suma golpes que no ocurren juntos
- [x] **[26](hallazgos.md#h26)** · P1 · M · Hechizos que golpean dos veces se muestran y cuentan como un solo golpe
- [ ] **[27](hallazgos.md#h27)** · P1 · M · Daño de trampas y Potencia (trampas) no cambian nada
- [x] **[41](hallazgos.md#h41)** · P2 · S · La arena y la Forja ignoran los bonos de hechizo de los ítems
- [x] **[42](hallazgos.md#h42)** · P2 · S · Los glifos de Feca no muestran daño
- [x] **[43](hallazgos.md#h43)** · P2 · S · El 'Total con colisión' suma el golpe sobrio y el ebrio de Pandawa
- [x] **[44](hallazgos.md#h44)** · P2 · S · La Forja cuenta el golpe cargado de Devouring Arrow como si fuera seguro
- [x] **[45](hallazgos.md#h45)** · P2 · M · Cerberus y Rekop emparejan críticos con la línea equivocada, y Cerberus pierde golpes por nivel de Rabia
- [ ] **[46](hallazgos.md#h46)** · P2 · S · incierto · El daño de empuje por debajo de nivel 200 probablemente es bajo
- [ ] **[47](hallazgos.md#h47)** · P2 · S · incierto · Las armas de alcance 1-2 o más nunca usan el % de cuerpo a cuerpo
- [x] **[48](hallazgos.md#h48)** · P2 · S · El panel del arma omite curas, retiro de PA y robo de PM
- [x] **[49](hallazgos.md#h49)** · P2 · S · La transformación elemental del arma no aparece en la ficha ni en builds compartidas
- [x] **[99](hallazgos.md#h99)** · P2 · S · Las curas de armas aparecen como 'Robo Fuego' o en inglés
- [x] **[116](hallazgos.md#h116)** · P3 · S · La probabilidad de crítico de los hechizos puede pasar de 100%
- [x] **[117](hallazgos.md#h117)** · P3 · S · Las cargas de hechizos no respetan el máximo real
- [x] **[118](hallazgos.md#h118)** · P3 · S · 74 descripciones de hechizos muestran código crudo
- [x] **[119](hallazgos.md#h119)** · P3 · S · El robo de PM no aparece en cinco hechizos
- [x] **[122](hallazgos.md#h122)** · P3 · S · Empujar, atraer y avanzar no se muestran en las armas
- [x] **[123](hallazgos.md#h123)** · P3 · S · El puño muestra 1 PA y cuesta 3

<a id="l5"></a>

## L5 · Pantalla de la Forjadora

Encargo, forjas recientes, fijar y vetar. Tras el commit 944a6610 hay que releer las líneas de `useForge.ts` y `OptimizerModal.tsx`.

- [x] **[32](hallazgos.md#h32)** · P2 · S · Cargar un resultado de la Forja conserva el bono legendario de la mascota anterior
- [x] **[34](hallazgos.md#h34)** · P2 · M · Reabrir una forja reciente carga runas, piezas o nivel que no corresponden
- [x] **[35](hallazgos.md#h35)** · P2 · S · Las forjas recientes ocultan candidatos que solo difieren en la Dracoruna y marcan otro como cargado
- [x] **[36](hallazgos.md#h36)** · P2 · M · Fijar un anillo o Dofus y pulsar Reforjar tira las builds ya encontradas
- [ ] **[37](hallazgos.md#h37)** · P2 · M · Una stat con pureza y sin mínimo tiene un mínimo oculto de 0. Sigue pendiente: es Rust y va con L3.
- [x] **[39](hallazgos.md#h39)** · P2 · S · El botón 'Ninguno' del modo daño vuelve a marcar los hechizos sugeridos
- [x] **[108](hallazgos.md#h108)** · P3 · M · Reforjar desde una forja reciente pierde las Dracorunas de partida
- [x] **[126](hallazgos.md#h126)** · P3 · S · Si falla la condición de un ítem, la Forja aconseja bajar un mínimo
- [ ] **[127](hallazgos.md#h127)** · P3 · S · Un mínimo con pureza 0 se muestra como objetivo aunque no cuenta. Decisión pendiente: que el mínimo de pureza 0 obligue (hecho en `forge-next`, a422b243) o que deje de contar como objetivo.
- [x] **[128](hallazgos.md#h128)** · P3 · S · Un tope estricto menor que su mínimo se sube sin avisar. Falta la mitad del motor, que está en `forge-next`.
- [x] **[130](hallazgos.md#h130)** · P3 · S · Usar el modo daño con otra clase borra tu selección de hechizos
- [x] **[131](hallazgos.md#h131)** · P3 · S · Quitar el filtro de elemento en Hechizos repone los que habías desmarcado
- [x] **[132](hallazgos.md#h132)** · P3 · S · Un mínimo mayor a 10 000 baja a 10 000 al guardar o compartir la orden
- [x] **[133](hallazgos.md#h133)** · P3 · S · Los campos numéricos de la orden muestran valores que no se aplicaron
- [x] **[134](hallazgos.md#h134)** · P3 · S · Con legendarios apagados y uno fijado, cada fijar o vetar vacía el yunque
- [x] **[135](hallazgos.md#h135)** · P3 · S · Si el motor cae justo después de fijar o vetar, se pierden las builds del yunque
- [x] **[136](hallazgos.md#h136)** · P3 · S · Cargar durante una segunda búsqueda marca un candidato de la forja anterior
- [x] **[137](hallazgos.md#h137)** · P3 · S · Cada fijar o vetar cuenta como un uso nuevo de la Forja

<a id="l6"></a>

## L6 · Planificador, catálogo y comparador

Independientes entre sí en su mayoría; se pueden repartir por archivo.

- [x] **[50](hallazgos.md#h50)** · P2 · S · Se pueden equipar mascotas y anillos de Game Master
- [x] **[51](hallazgos.md#h51)** · P2 · S · Bajar de nivel deja puntos de más y el panel dice 'Todo asignado'
- [x] **[52](hallazgos.md#h52)** · P2 · S · 'Equipar set' pisa otra pieza del mismo set
- [x] **[53](hallazgos.md#h53)** · P2 · S · Marcar un favorito devuelve el catálogo al principio
- [x] **[54](hallazgos.md#h54)** · P2 · S · La vista previa del catálogo queda vieja al equipar desde la ventana del set
- [x] **[55](hallazgos.md#h55)** · P2 · S · 'Continuar al siguiente espacio vacío' abre uno ocupado
- [x] **[56](hallazgos.md#h56)** · P2 · S · Un espacio al final de la búsqueda deja el catálogo sin resultados
- [x] **[57](hallazgos.md#h57)** · P2 · S · En francés, 'oe' y 'ae' no encuentran nombres con ligadura
- [x] **[58](hallazgos.md#h58)** · P2 · S · El filtro de stats del catálogo no funciona con teclado
- [x] **[67](hallazgos.md#h67)** · P2 · S · El comparador no entiende enlaces cortos ni enlaces propios con edit o fork
- [x] **[111](hallazgos.md#h111)** · P3 · S · Condiciones de ítems en inglés en todos los idiomas
- [x] **[112](hallazgos.md#h112)** · P3 · S · La pestaña de trascendencia se contradice
- [x] **[120](hallazgos.md#h120)** · P3 · S · El detalle de los sets primordiales no dice qué pasiva otorgan
- [x] **[121](hallazgos.md#h121)** · P3 · S · Un escudo muestra '+0' en vez de '0 a -10'
- [x] **[124](hallazgos.md#h124)** · P3 · S · Topes y avisos internos aparecen como stats desconocidas
- [x] **[125](hallazgos.md#h125)** · P3 · S · 'Stats del set completo' suma piezas que no se pueden llevar juntas
- [x] **[138](hallazgos.md#h138)** · P3 · S · En móvil, equipar un Dofus desde la vista de detalle te deja en ese ítem
- [x] **[139](hallazgos.md#h139)** · P3 · S · Fijar una Prysmaradita desde otro espacio bloquea el espacio equivocado
- [x] **[140](hallazgos.md#h140)** · P3 · S · El comparador cuenta como distintos los mismos Dofus o anillos en otro orden
- [x] **[141](hallazgos.md#h141)** · P3 · S · El comparador dice 'idénticas' cuando cambian trampas u otras stats
- [x] **[142](hallazgos.md#h142)** · P3 · S · El comparador dice que no tienes builds cuando falló la carga
- [x] **[143](hallazgos.md#h143)** · P3 · S · El campo de puntos muestra un número que no se asignó
- [x] **[145](hallazgos.md#h145)** · P3 · S · El enlace de comparación se pierde con el primer cambio
- [x] **[146](hallazgos.md#h146)** · P3 · S · Enlaces del 5 al 8 de agosto de 2026 cargan los Dofus corridos
- [x] **[200](hallazgos.md#h200)** · P3 · S · En móvil, la franja de PA y PM muestra valores de combate sin decirlo

<a id="l7"></a>

## L7 · Cuenta, comunidad y administración

La 18 bloquea el pendiente de «borrar cuenta» de M195. Las que llevan migración necesitan pgTAP y aplicarse en la base alojada.

- [ ] **[18](hallazgos.md#h18)** · P1 · S · No se puede borrar una cuenta que tenga builds o que haya revisado reportes
- [x] **[28](hallazgos.md#h28)** · P1 · S · La racha diaria no se cuenta si la pestaña queda abierta al cambiar de día
- [ ] **[71](hallazgos.md#h71)** · P2 · M · Explorar no encuentra nombres con barra, guion o apóstrofo
- [x] **[73](hallazgos.md#h73)** · P2 · S · La ventana 'Guardar en colección' dice que no tienes colecciones cuando falló la carga
- [x] **[74](hallazgos.md#h74)** · P2 · S · La cola de moderación dice 'sin reportes' cuando falló la carga
- [x] **[75](hallazgos.md#h75)** · P2 · S · En una colección, cambiar visibilidad o borrar una build no actualiza la tarjeta
- [x] **[77](hallazgos.md#h77)** · P2 · S · La página de una build privada no reacciona a entrar o cerrar sesión
- [x] **[78](hallazgos.md#h78)** · P2 · S · Tus builds no listadas en una colección pública no se ven y nadie te avisa
- [x] **[79](hallazgos.md#h79)** · P2 · S · El historial promete 20 versiones y solo guarda 3
- [x] **[80](hallazgos.md#h80)** · P2 · S · Cerrar sesión cierra la cuenta en todos los dispositivos
- [x] **[82](hallazgos.md#h82)** · P2 · S · Un enlace de correo vencido o usado no muestra ningún mensaje
- [x] **[83](hallazgos.md#h83)** · P2 · S · Si Turnstile falla una vez, el acceso por correo queda bloqueado hasta recargar
- [x] **[84](hallazgos.md#h84)** · P2 · S · Un reloj del dispositivo desfasado hace perder un día de racha
- [ ] **[85](hallazgos.md#h85)** · P2 · M · 'Días activos esta semana' cuenta la racha y no los días reales
- [ ] **[86](hallazgos.md#h86)** · P2 · S · Asignar un segundo rango quita el primero sin avisar
- [ ] **[87](hallazgos.md#h87)** · P2 · S · Cancelar o reemplazar un rango programado deja al anterior con fecha de fin oculta. A medias: el panel ya muestra la fecha de fin. Cancelar un rango programado sigue sin reabrir el anterior (necesita migración).
- [x] **[88](hallazgos.md#h88)** · P2 · M · El editor de eventos entra en un ciclo de conflicto y pierde lo escrito
- [x] **[96](hallazgos.md#h96)** · P2 · S · Un 'Cargar más' fallido en el perfil salta una página de builds
- [x] **[148](hallazgos.md#h148)** · P3 · S · Me gusta y guardar pueden quedar en estado equivocado
- [x] **[150](hallazgos.md#h150)** · P3 · S · 'Cargar más' repite builds y jugadores cuando la lista cambia
- [x] **[152](hallazgos.md#h152)** · P3 · S · Quitar dos builds seguidas de una colección hace reaparecer la primera
- [x] **[153](hallazgos.md#h153)** · P3 · S · La pestaña Colecciones no muestra las creadas desde una tarjeta
- [x] **[154](hallazgos.md#h154)** · P3 · S · Una build fijada que pasó a privada y volvió a pública sigue diciendo 'fijada'
- [x] **[155](hallazgos.md#h155)** · P3 · S · No aparece la confirmación de contraseña cambiada
- [x] **[157](hallazgos.md#h157)** · P3 · S · La ventana de acceso se abre sola al cerrar sesión
- [ ] **[163](hallazgos.md#h163)** · P3 · M · Una build guardada como privada y publicada después no sale como nueva
- [x] **[166](hallazgos.md#h166)** · P3 · S · El contador de notificaciones se borra si falla su consulta
- [x] **[167](hallazgos.md#h167)** · P3 · S · Seguir a alguien no actualiza tus propios contadores
- [x] **[168](hallazgos.md#h168)** · P3 · S · Si falla la comprobación, un jugador que ya sigues muestra 'Seguir'
- [x] **[169](hallazgos.md#h169)** · P3 · S · Notificaciones de builds no listadas muestran comillas vacías
- [x] **[170](hallazgos.md#h170)** · P3 · S · Asignar rango no encuentra usuarios con guion bajo
- [x] **[171](hallazgos.md#h171)** · P3 · S · 'Disponible para asignar' también quita el rango a quienes ya lo tienen
- [x] **[172](hallazgos.md#h172)** · P3 · S · Un límite de builds de rango menor a 50 no hace nada
- [x] **[173](hallazgos.md#h173)** · P3 · S · Si la creación de un rango falla a medias, reintentar dice que ya existe
- [x] **[174](hallazgos.md#h174)** · P3 · S · La tasa de reclamo de un evento puede superar 100%
- [x] **[175](hallazgos.md#h175)** · P3 · S · 'Más vistas' de 7 días suma hasta 13
- [x] **[176](hallazgos.md#h176)** · P3 · S · Cinco guías de clase muestran un rol de '12/10'
- [x] **[177](hallazgos.md#h177)** · P3 · S · Si no cargan las etiquetas, ?tag= muestra todas las builds

<a id="l8"></a>

## L8 · Compartir, SEO e idiomas

La 19 afecta a cada enlace compartido de una build con Dracorunas.

- [x] **[19](hallazgos.md#h19)** · P1 · S · Las tarjetas de compartir ignoran todas las Dracorunas y reglas de 3.8
- [x] **[29](hallazgos.md#h29)** · P1 · S · Bellaphone no puede descargar la imagen de su build
- [x] **[90](hallazgos.md#h90)** · P2 · S · Los 20 marcos de 'Elige tu main' faltan en la tarjeta del perfil
- [x] **[91](hallazgos.md#h91)** · P2 · S · Renombrar una build deja el nombre viejo en la vista previa del enlace
- [x] **[93](hallazgos.md#h93)** · P2 · S · Las fechas rompen la hidratación fuera de UTC y pueden cambiar el tema claro a oscuro
- [x] **[94](hallazgos.md#h94)** · P2 · S · Al reiniciar filtros en Explorar o Sets con texto escrito, los filtros vuelven solos
- [x] **[95](hallazgos.md#h95)** · P2 · S · Pulsar Explorar o Sets en la cabecera con búsqueda activa deja el texto viejo
- [x] **[97](hallazgos.md#h97)** · P2 · S · Francés y portugués usan nombres de stats que no son los del juego, y 'Dracoruna' lleva doble r
- [x] **[98](hallazgos.md#h98)** · P2 · S · El tipo de ítem aparece en inglés en la ficha y la tarjeta
- [x] **[100](hallazgos.md#h100)** · P2 · S · Abrir un enlace en otro idioma cambia tu idioma guardado
- [x] **[102](hallazgos.md#h102)** · P2 · S · Si un icono falla al exportar la imagen, fallan todos los intentos siguientes
- [x] **[158](hallazgos.md#h158)** · P3 · S · La tarjeta de compartir se desborda con equipo completo o nombres largos
- [x] **[159](hallazgos.md#h159)** · P3 · S · Las tarjetas de compartir mezclan inglés en es, fr y pt
- [x] **[160](hallazgos.md#h160)** · P3 · S · Los emojis del nombre salen como cuadros vacíos en la tarjeta
- [x] **[178](hallazgos.md#h178)** · P3 · S · Cambiar de idioma desde /en lleva a una página inexistente
- [x] **[179](hallazgos.md#h179)** · P3 · S · Los enlaces de idioma del pie pierden los filtros
- [x] **[180](hallazgos.md#h180)** · P3 · S · Algunos números usan el formato del navegador y no el del sitio
- [x] **[181](hallazgos.md#h181)** · P3 · S · /events se sirve con el título y la dirección canónica del inicio

<a id="l9"></a>

## L9 · Accesibilidad y personaje

Probar con teclado, móvil y un navegador sin WebGL.

- [x] **[59](hallazgos.md#h59)** · P2 · S · Escape en la paleta de comandos también cierra la ventana de abajo
- [x] **[60](hallazgos.md#h60)** · P2 · S · Al cerrar ventanas con campo enfocado se pierde el foco del teclado
- [x] **[101](hallazgos.md#h101)** · P2 · S · Si no carga el archivo del personaje 3D, toda la página se vuelve pantalla de error
- [x] **[182](hallazgos.md#h182)** · P3 · S · En la paleta, Enter ejecuta un comando distinto al enfocado con Tab
- [x] **[183](hallazgos.md#h183)** · P3 · M · Atrás en el móvil sale de la página en vez de cerrar la ventana
- [x] **[184](hallazgos.md#h184)** · P3 · S · Escape con el filtro de stats abierto cierra todo el catálogo
- [x] **[185](hallazgos.md#h185)** · P3 · S · El aviso de versión nueva tapa el botón de la Forja en móvil
- [x] **[186](hallazgos.md#h186)** · P3 · S · La selección con flechas en la paleta sale de la vista y no se anuncia
- [x] **[187](hallazgos.md#h187)** · P3 · S · Sin WebGL, el respaldo 2D se cancela y queda un hueco vacío
- [x] **[188](hallazgos.md#h188)** · P3 · M · Si el navegador pierde el contexto gráfico, el personaje queda en blanco
- [x] **[189](hallazgos.md#h189)** · P3 · S · Un fallo de red al rotar deja el personaje en 2D
- [x] **[190](hallazgos.md#h190)** · P3 · S · Una miniatura dibujada con una pieza que falló queda incompleta toda la sesión
- [x] **[192](hallazgos.md#h192)** · P3 · S · El Poutch puede parpadear un cuadro al golpearlo
- [x] **[193](hallazgos.md#h193)** · P3 · S · Con movimiento reducido, cambiar el tamaño estira el personaje

## Pruebas dentro de Dofus

Solo se pueden resolver jugando. Las 1, 8 y 9 deciden si se toca código; las demás confirman o ajustan un arreglo.

1. Set primordial y su Dofus (decide el arreglo de la Forja con Dracorunas apagadas): lleva 2 piezas de Guira's Ashes sin el martillo, anota la Potencia y equipa el Dofus Crimson. Si sube 80, las stats se suman y el planificador está mal; si sube 0, el planificador está bien.
2. Pasiva otorgada por un set primordial: lleva 2 piezas de Ninma's Memories sin el Dofus Ocre, empieza un combate y no recibas daño durante un turno completo. Mira si al turno siguiente aparece +1 PA. Si aparece, la Forja acierta y el planificador debe sumarlo.
3. Topes rebajados y pasivas: equipa Salamandrake Finery (PA máx. 7) y el Dofus Ocre con al menos 7 PA de equipo. Pasa un turno sin recibir daño y lee los PA al empezar el siguiente: 8 significa que la pasiva supera el tope, 7 que no. El tope normal de 12/6/6 ya lo resuelve el texto del juego.
4. Dofusteuse: anota iniciativa, placaje, huida, prospección y pods. En combate, vuelve a abrir la ficha en el turno que da +400 de Agilidad. Si placaje y huida suben 40, la Forja acierta. Repite en el turno de Suerte para prospección (+40).
5. Ítems no forjamagueables: intenta poner una runa a una pieza Khardboard (por ejemplo Khardboard Bowisse's Shield) y a una pieza de set de clase (por ejemplo Cloak Orporal) en su taller. Se espera que el juego las rechace. Usa una capa normal como control.
6. Alcance de la condición Khardboard: lleva 2 piezas del set e intenta agregar un trofeo, un Dofus y una mascota. Sirve para saber si 'solo ítems del set' también cubre esos espacios.
7. Fórmula de trampas: con una Sram, activa una misma trampa varias veces sobre un Poutch con 0 resistencias y anota el rango. Agrega solo Daño de trampas (por ejemplo +20) y repite; después solo Potencia (trampas) y repite. Se espera +20 fijo en el primer caso y tirada base x potencia / 100 en el segundo.
8. Daño de empuje: con un personaje de nivel 100 y 0 de Daño de empuje, empuja un Poutch contra un obstáculo de modo que queden bloqueadas exactamente 1, 2 y 3 casillas. El sitio predice 16/32/48; la otra fórmula, 20/41/61.
9. Cuerpo a cuerpo o distancia con armas: con un bastón (alcance 1-2), % de daño cuerpo a cuerpo claro y 0% a distancia, golpea un Poutch 10 veces pegado y 10 veces a 2 casillas, contando solo golpes no críticos. Si pegado sube por ese %, la app está mal.
10. Confirmación opcional en hechizos de rango 0-N: con una Cra y Boomerang Arrow, lanza a 5 casillas y pegado, primero sin bonos, luego solo con +10% a distancia y luego solo con +10% cuerpo a cuerpo. El texto del cliente ya dice que decide la distancia al objetivo.
11. Hechizos de doble golpe: lanza una vez Cataract (Huppermage) o Boomerang Daggers (Rogue) sobre un Poutch centrado en el área y cuenta las líneas de daño del registro. Se esperan dos.
12. Cargas de Accumulation y Clock: con un Iop de nivel 200, lanza Accumulation tres veces en dos turnos y lee el daño base en la descripción tras cada lanzamiento. Si se queda en +24, las cargas 2 y 3 de la app no existen. Repite con Xelor's Clock sobre un objetivo en Telefrag.
13. Daño por % de vida: con un Sacrier a vida completa, lanza Punishment sobre un objetivo con 0 de resistencia neutral y anota vida máxima y daño. Quita equipo de Fuerza sin cambiar la vida y repite. Debe seguir el 15% de la vida y no la Fuerza; anota también si influyen los bonos de daño.
14. Redondeo del Ébano: aplica una Dracoruna de Ébano a una pieza cuya mejor característica sea exactamente 90, como Gates of Bonta, y mira si da 63 de Potencia. Prueba también un valor cuyo 70% no sea entero para saber cómo redondea.
15. Escala de curas de armas: golpea con un arma de cura (por ejemplo Brutatax Wand, 26-30) con dos valores distintos de Inteligencia y compara lo curado. Hace falta antes de calcular esas filas; mientras tanto se puede mostrar el rango base.

## Refutado: no volver a investigarlo

- **«Bonus de set < 2» suma piezas menos una.** Falso en Dofus 3: los 73 trofeos usan `pk<2`, número de sets equipados menor que 2. Ver 202.
- **Los rangos de trascendencia superan el límite de 101.** Falso: la runa tiene densidad propia, distinta de la de la característica. El error real es el contrario, ver 201.
- **Reabrir una forja reciente pierde lo fijado y vetado.** Es una decisión documentada en el commit `46883586`.

## Sin cubrir

- Navegadores reales, Safari/iOS, lectores de pantalla, GPU y pérdida real de contexto gráfico.
- Base alojada: qué migraciones están aplicadas, permisos y respaldos recientes.
- Cabeceras y caché reales de producción, reglas de Cloudflare y de R2.
- Búsqueda completa de la Forjadora con varios Workers y el modo turbo en navegador.
- Daño de invocaciones, bombas, auras y subhechizos; grados 1 y 2 de media lista de clases.
- Calidad de traducción de los textos largos.

## Olas siguientes

- [ ] **Ola 2 · Jugadores simulados y rendimiento.** Recorridos en navegador (móvil, teclado, red lenta, francés) y mediciones en serie. Conviene después de L1.
- [ ] **Ola 3 · Seguridad, tests e idiomas.** Base de datos local con pgTAP, errores introducidos a propósito para ver qué tests no los detectan, y revisión de los cuatro idiomas.
- [ ] **Ola 4 · Producto nuevo.** Diseños en competencia para lista de crafteo, buscador Ctrl+K, daño contra jefes y ruta de subida de nivel. Conviene después de L3 y L4, porque todas dependen de que los números sean correctos.
