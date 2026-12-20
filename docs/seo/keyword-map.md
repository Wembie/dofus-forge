# Mapa de búsquedas → páginas (2026-12-18)

Estudio de lo que la gente busca sobre builds de Dofus 3 y de qué página de
Dofus Forge debe responder cada búsqueda. Sirve para decidir qué cambiar y qué
crear sin rellenar páginas con listas de palabras clave.

## Método

- **Autocompletado de Google** en fr/es/en/pt: 276 búsquedas base. Para cada
  idioma, temas genéricos y las 20 clases con su nombre oficial en ese idioma,
  sacado de `public/data/class-names.json`. Resultado: **1.824 búsquedas
  únicas**. El autocompletado ordena por frecuencia real, pero no da volúmenes.
- **Clasificación por intención** con `keyword-research/classify.py`, guardada en
  `keyword-research/buckets-2026-12-18.json`.
- **Revisión de quién sale arriba** en 11 búsquedas clave.
- Los datos en bruto y los scripts están en `keyword-research/`. Para repetir el
  estudio: `python -I suggest.py suggest-AAAA-MM-DD.json` y después
  `python -I classify.py suggest-AAAA-MM-DD.json`.

Pendiente de completar: **Search Console** (posición actual de cada página) y,
si algún día hay presupuesto, volúmenes de Keyword Planner o DataForSEO.

## Resultado por intención

| Intención | fr | es | en | pt | Ejemplos |
|---|---:|---:|---:|---:|---|
| Otra versión del juego o tema ajeno | 163 | 134 | 51 | 122 | stuff dofus touch, build cra retro, temporis, unity, 1.29 |
| Clase: información general | 185 | 91 | 27 | 84 | cra dofus 3, **quel élément**, sorts, leveling, guide iop dofus 3 |
| Clase: build/stuff | 153 | 79 | 132 | 110 | build iop dofus 3, dofus sram build 2026, best feca build |
| Clase + elemento | 68 | 4 | 26 | 8 | stuff iop terre, stuff sadida terre, xelor feu, eni eau |
| Clase + nivel/modo | 68 | – | 4 | 2 | stuff iop 200, roublard 199, stuff zobal songe, sadida 200 pvm |
| Equipo por nivel/elemento (sin clase) | 54 | – | 4 | – | stuff dofus 150, stuff feu 100 dofus 3, stuff do crit 200 |
| Herramienta (builder/planner/simulador) | 21 | 10 | 24 | 17 | dofus builder, dofus set creator, simulateur stuff, calculateur stuff |
| Forjamagia / runas | 17 | 12 | 21 | 11 | poids rune, peso runas dofus 3, runes trans, exo pa, over max |
| Sets / panoplias | 25 | 13 | 23 | 9 | panoplie dofus 3.8, dofus set guide, leveling sets, gear progression |
| Daño | 2 | – | 1 | – | calcul dégâts dofus, dofus damage calculator, formule dégâts |

Conclusiones:

1. **Entre un 15 % y un 40 % de las búsquedas son de Dofus Touch, Retro,
   Temporis o Wakfu.** No hay que apuntar a ellas: traerían visitas de otro
   juego que se van enseguida.
2. **El grueso está en las clases.** Son unas 900 búsquedas entre los cuatro
   idiomas, repartidas en cinco formas:
   - nombre de la clase + "dofus 3"
   - "build"/"stuff" + clase
   - clase + elemento
   - clase + nivel
   - "quel élément" (qué elemento jugar)

   Ya existe `/classes/:id`, así que es la página que más rinde mejorar.
3. **Se busca con el número de parche** ("stuff dofus 3.8", "build cra dofus
   3.6", "panoplie dofus 3.8") y con el año ("build osamodas 2026"). Los títulos
   hoy dicen "Dofus 3" sin parche.
4. **En es y pt se usan mucho los nombres franceses o ingleses de las clases.**
   Se busca "build sacrogrito", "build ocra" y "build yopuka", pero también
   "build iop", "build feca" o "build steamer". Algunos nombres en español no
   tienen búsquedas: "build tymador", "uginak" y "beliade" salen vacíos.
5. **Herramienta:** en los cuatro idiomas se busca en inglés: dofus builder,
   build planner, set builder/creator/maker/generator, gear planner, stuff
   planner y equipment builder. En francés también "simulateur de stuff" y
   "calculateur de stuff".
6. **Runas: nadie tiene una tabla de pesos de Dofus 3.** Lo que sale arriba son
   guías de Dofus 2 (JOL, Millenium, Gamosaurus) que avisan de que los valores
   pueden haber cambiado. Nosotros ya tenemos la tabla de Dofus 3 en código:
   `TRANSCENDENCE` en `src/features/equipment/transcendence.ts` (41 stats, peso
   por punto y los tres rangos de transcendencia), más los iconos en
   `public/data/runes/`.
7. **Calculadora de daño:** tampoco sale arriba nada específico de Dofus 3. Hay
   una crate de Rust, DofusCalc (antiguo) y hojas de cálculo.
8. **Competencia en clases:** las guías editoriales francesas (Breakflip,
   Millenium, Next-Stage, Gamosaurus, Guidactik) copan "stuff iop terre" y "build
   cra dofus 3". Son artículos escritos a mano y actualizados por parche. Ahí
   competimos con **datos siempre al día** (parche actual, sets reales, builds de
   la comunidad), no con más texto.
9. **Marca:** "dofusforge.com" no devuelve nada propio en el buscador de pruebas.
   Faltan menciones y enlaces externos. La página "Les bons liens" de JOL
   (dofus.jeuxonline.info/article/49) lista herramientas de fans y es un objetivo
   natural para pedir que nos incluyan.

## Mapa: búsqueda → página

| Grupo de búsquedas (ejemplos reales) | Página | Estado | Acción |
|---|---|---|---|
| dofus builder, build planner, set builder/creator, gear planner, stuffeur, simulateur de stuff, calculateur de stuff | `/` (home) | Existe | Ajustar títulos: el inglés no dice "Builder" y el francés no dice "simulateur" |
| build/stuff {clase} dofus 3, {clase} dofus 3.8, guide {clase} dofus 3, meilleur build {clase} | `/classes/:id` | Existe | Título con parche (3.8) y "guide" en fr. Nombre alternativo de la clase en es/pt |
| quel élément {clase}, {clase} dofus 3 élément | `/classes/:id` | Existe (sección de elementos) | Añadir una pregunta visible "¿Qué elemento jugar?" respondida con datos: elemento principal y número de builds de la comunidad por elemento |
| stuff {clase} {elemento}, {clase} feu build | `/classes/:id#elemento` | Existe como sección | Encabezados por elemento con el término del juego (Fuerza/Tierra…). Páginas propias por clase+elemento solo cuando haya builds de la comunidad suficientes |
| stuff {clase} 200 / 199 / lvl 60, songe, pvm | `/classes/:id` | Parcial | Más adelante: builds de la comunidad agrupadas por tramo de nivel |
| panoplie dofus 3.8, dofus set guide, leveling sets, gear progression, stuff dofus 50/100/150/200, stuff feu 100 | `/sets` | Existe (filtros `?level=`) | Título con parche. H2 visibles por tramo de nivel. Valorar páginas por tramo (`/sets/level/101-150`) |
| panoplie {nombre}, set {nombre} | `/sets/:slug` | Existe | Nada nuevo |
| poids rune dofus 3, peso runas, dofus runes, runes de transcendance, rune trans, exo pa/pm/po/invo, over max | **`/runes`** | **No existe** | **Crear: tabla de pesos y transcendencia de Dofus 3.8 con los datos que ya tenemos** |
| forgemagie, forjamagia dofus 3, guía forjamagia | `/runes` (sección) | No existe | Explicar el sistema en la misma página y enlazar al editor de runas del planner. No llamarlo "simulador de forjamagia": no calculamos probabilidades |
| calcul dégâts dofus, formule dégâts, damage calculator | `/damage-guide` | Hecho (0.4.58) | Título y H1 con "calcul/calculator"; la guía enlaza al cálculo real de hechizos del planner (`?spells=1`) |
| dracorune, dofus dracorunes | `/forge-guide` (sección Dracorunas) | Parcial | Revisar que el término exacto aparezca en encabezados |
| {objeto} dofus 3 | `/items/:slug` | No existe | Fase posterior: objetos fuera de sets, unos 6.800 archivos (cabe en el límite de 20.000) |
| touch, retro, temporis, wakfu, unity, 1.29 | — | — | No apuntar |

## Plan de implementación (próxima versión)

Orden por impacto/esfuerzo:

1. **Página `/runes`: pesos de runas y transcendencia de Dofus 3.8** (fr: poids
   des runes, es/pt: peso de runas, en: rune weights).
   - Tabla con datos reales: stat, peso por punto, rangos de transcendencia
     I/II/III e icono de la runa.
   - Explicación breve del sistema (pozo, over, exo) y enlace al editor de runas.
   - Parche en el título, sale de `gameVersion`. Breadcrumbs, TechArticle y
     enlace desde la home, el footer y la guía de la Forjadora.
   - Es el hueco más claro: no hay competencia de Dofus 3.
2. **Títulos y descripciones con parche automático** (`3.8`, derivado de
   `DOFUS_GAME_VERSION`) en clases, `/sets` y `/runes`. Se actualizan solos con
   cada parche.
3. **Páginas de clase:**
   - Título "guide/stuff" en fr.
   - Nombre alternativo en es/pt, en el texto y no en el título (p. ej.
     "Yopuka, Iop en la versión francesa").
   - Bloque visible "¿Qué elemento jugar con {clase} en Dofus 3?" respondido con
     datos, más FAQPage si el contenido es una pregunta real con respuesta.
4. **Home:**
   - Título en inglés con "Builder".
   - Título en francés con "simulateur de stuff".
   - El texto plegado ya cubre planner, builder y stuffeur. Se añade "set
     builder/creator" solo si cabe de forma natural.
5. **`/sets`:** encabezados H2 visibles por tramo de nivel (1–50 … 200) y el
   parche en el título.
6. **Fuera del sitio:** pedir la inclusión en "Les bons liens" de JOL y publicar
   en Reddit y Discord las páginas de runas y de clases.

Medir 4–6 semanas después en Search Console: impresiones y posición por página
para "rune", "stuff {clase}" y "builder".

## Qué no hacer

- Listas de palabras clave en texto oculto o plegado.
- Páginas de clase+elemento o de tramo de nivel sin contenido propio (páginas
  vacías generadas en masa).
- Apuntar a Touch, Retro o Temporis.
- Prometer un "simulador de forjamagia" o una "calculadora" que la herramienta
  no es.
