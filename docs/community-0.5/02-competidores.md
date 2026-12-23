# 02 · Análisis de competidores (2026-12-22)

Investigación web hecha el 2026-12-22. Reddit, dofusbook.net, dofus.com y ankama.com bloquean a los lectores automáticos. Los datos de esas fuentes son secundarios y llevan la marca *(sin verificar)*.

**Política del repositorio:** no se nombra aquí el optimizador web externo que sirvió de referencia histórica a la Forjadora. En esta búsqueda tampoco apareció activo.

Este documento sirve para decidir qué construir. No es material para copiar: no se reutilizan interfaces, textos, identidad ni código de nadie. DofusLab no tiene licencia, así que todos sus derechos están reservados.

## 1. Mapa del ecosistema

| Herramienta | Idiomas | Qué ofrece | Actividad | Modelo |
|---|---|---|---|---|
| **DofusRoom** (dofusroom.com) | FR/EN/ES | Planner con forjamagia; builds públicas con «Top» y «Coups de cœur»; vistas, valoración, corazones; perfiles; Craftroom; línea de visión; **Comboroom** (daño por turno y combos, beta); enciclopedia, Almanax | DofusRoom 3.0 desde 12/2024; último cambio 21/10/2026 | Publicidad |
| **Dofus Fashionista** (revival, dofusfashionista.gg) | EN/PT/FR/ES/DE | Optimizador matemático, intercambios manuales, daño de hechizos, comparación, personajes guardados; builds de la comunidad con etiquetas, comentarios, votos y follows; inventario; **importación por enlace, texto o captura (OCR en el navegador)**; forjamagia; guías. Cubre D3, Touch, Retro y D2 | Datos al día con 3.8.4.9; repo activo el 22/12/2026 | Gratis, donaciones; código abierto (LGPL-3.0) |
| **Dofusbook** (dofusbook.net) | *(sin verificar)* | Planner, biblioteca, Atelier de crafteo, Skinator; los creadores mantienen allí sus «bibliotecas» por clase | Actualizado en 11/2024 según su moderación; estado 3.8 sin verificar | *(sin verificar)* |
| **Dofus Builds** (dofusbuilds.com) | EN/FR/PT/ES/DE | Builder; **modo equipo de 8 personajes**; Auto-Builder; builds públicas; daño de hechizos; editor de exos; enlaces cortos; espejo de la beta | Nuevo (2025-2026) | Gratis, cuenta opcional |
| **Enklume** (enklume.dev) | FR/EN | Optimizador con presupuesto de tiempo; fijar/prohibir; historial; resultado marcado como «óptimo / imposible / aproximado / máximo probado»; **exporta a Dofusbook** | Nuevo | Gratis, sin anuncios, Ko-fi |
| **DoPoutch** (dopoutch.fr) | FR/EN | Combate por turnos contra el poutch con animaciones del juego; **importa de Dofusbook** | Nuevo | Gratis |
| **DofusTeam** (dofusteam.fr) | FR | Builder, 137 stuffs de la comunidad, Skin Builder, aportes de precios del HDV | Activo | *(sin verificar)* |
| **DofusLab** (dofuslab.io) | 6 idiomas | Planner con hechizos, buffs y etiquetas; cuenta | Repo activo 20/10/2026, 102 issues abiertas | Donaciones; **sin licencia** |
| **Dofus Creator** | PT/EN/FR/ES | Proyectos con likes y perfiles | Última nota 12/2023 (2.70): **sin Dofus 3** | — |
| **Huzounet** (huzounet.fr) | FR | Equipo, monstruos, mercado, guías, «1.946 stuffs PvM y PvP»; también es un streamer FR grande | Activo | *(sin verificar)* |
| **DofusDB** (dofusdb.fr) | FR (API en 5 idiomas) | Enciclopedia, mapas, búsquedas del tesoro, oficios; API JSON abierta sin documentar y sin términos publicados | Activo | — |
| **Dofus pour les Noobs** | FR | Misiones, mazmorras, ayudas para búsquedas del tesoro; dice tener ~19.000 visitantes únicos y 150.000 páginas al día | Activo (3.8) | — |

## 2. Qué está resuelto y qué no

**Resuelto por varios:**
- Planner con forjamagia y daño.
- Builds públicas con votos y perfiles: DofusRoom, Fashionista, Dofus Builds.
- Optimización automática: Fashionista, Enklume, Dofus Builds y nosotros.
- Multilingüe: Fashionista y Dofus Builds tienen 5 idiomas.

**Resuelto por uno, como diferencial suyo:**
- Importar desde captura de pantalla (Fashionista).
- Modo equipo de 8 personajes (Dofus Builds).
- Combate por turnos con animaciones (DoPoutch).
- Etiquetar la calidad del resultado del optimizador como «óptimo / aproximado» (Enklume).

**Sin resolver en ningún sitio:**
1. **Competiciones recurrentes de builds.** El Challenge de Jolia (JOL) es de skins, cada dos semanas, con jurado de JOL y premios cosméticos de Ankama. No se encontró ningún concurso de optimización.
2. **Bot de Discord para buscar builds.** KaellyBot (13.000+ servidores) está obsoleto y en reescritura, sin builds. Los demás bots son de gremio o Almanax.
3. **Avisos cuando un parche afecta tus builds.** Nadie lo ofrece.
4. **Comunidad hispanohablante de herramientas:** no se encontró ningún creador ES de Dofus 3 verificado. Dofus HISPANIA (Discord, 3.094 miembros) se presenta como comunidad hispana de D3.
5. **Precios fiables:** no hay fuente autorizada. Las opciones legítimas son manuales (Kamaradar, «no lee el HDV», 14 servidores) o el registro propio del jugador. Otras herramientas usan OCR de pantalla, interceptación de paquetes o bots, que van contra las condiciones de uso.

## 3. Dónde está la comunidad

| Canal | Tamaño | Fuente |
|---|---|---|
| r/Dofus | 40.863 suscriptores | mmo-population, 22/12/2026 |
| Discord «Dofus» (FR/EN, fans) | 28.243 | página pública de Discord |
| Discord Dofusbook | 14.452 | ídem |
| Discord «Dofus 3» (FR) | ~10.000 | ídem |
| Discord Dofus HISPANIA (ES) | 3.094 | ídem |
| Twitch: emisiones por idioma | **FR 84 %**, ES 7 %, PT 6 %, EN 3 % | Krozmotion, 02/2025 |
| Streamers FR principales | Humility, Huzounet, ProTeam, BARBE___DOUCE | Krozmotion |

Desde la fusión de servidores, Tal Kasha es el servidor internacional (antiguos ES/PT). No hay cifras oficiales de jugadores por idioma; el reparto de Twitch es la mejor aproximación.

## 4. Marco legal observado (no es asesoría jurídica)

Según una copia de los CGU de Ankama hecha por fans *(sin verificar contra el texto oficial)*:
- Prohíben la ingeniería inversa del cliente (5.2.1), los bots y la automatización (5.2.5) y la interceptación de paquetes (5.2.6).
- El contenido es propiedad de Ankama (5.2.12).

Ankama no ofrece una API pública oficial. Los datos de la comunidad (dofusdude, DofusDB) salen de extraer los archivos del cliente, una zona gris que ya usamos y está documentada. El uso de recursos del juego en sitios de fans se tolera con una mención «no afiliado / © Ankama», que Dofus Forge ya incluye.

**Consecuencias para el plan:**
- Precios solo por aporte manual.
- Ninguna automatización del cliente.
- No se leen el tráfico ni la memoria del juego.

## 5. Posicionamiento propuesto

El espacio de «planner con comunidad» ya está ocupado, y competir copiando funciones no da una razón para cambiarse. Proponemos diferenciarnos en tres cosas:

1. **La Forjadora como punto de encuentro social**, no solo como herramienta individual. Desafíos del tipo «¿le ganas a la Forjadora?», encargos compartidos y resultados que se pueden comparar.
2. **Mantener las builds al día con el juego.** Patch Intelligence avisa qué cambió, a qué builds afecta y cómo reforjarlas en un clic. Ningún competidor lo hace.
3. **Cuatro idiomas de verdad, con el español y el portugués bien atendidos**, sin dejar de priorizar el francés, que es la mayor parte de la demanda.

Interoperabilidad: Dofusbook funciona como formato de intercambio de hecho (Enklume exporta a él y DoPoutch importa de él), pero su formato de enlace no está documentado ni hay permiso verificado. Ver la propuesta de importación en [03](03-estrategia-crecimiento-comunidad.md#forge-import).
