# 07 · Propuesta UX/UI

## Reglas que no cambian

- Sistema de diseño 0.4: temas Tinta y Mineral, tipografía Cinzel en versalitas para títulos, superficies planas, recursos reales del juego y componentes existentes (`src/ui/`, `features/library/LibraryParts.tsx`).
- **Nada con aspecto generado:**
  - sin rayas de acento, cajas tintadas, iconos enmarcados, brillos ni degradados;
  - sin efectos decorativos ni etiquetas de orientación como «01 /».
  - Por defecto, texto plano con la imagen real del juego.
- La figura central del Taller y la Forjadora siguen siendo protagonistas. Explorar conserva el acceso directo al Taller.
- Las tarjetas de build muestran todo el equipo alrededor del personaje, con imagen estática (nunca un canvas animado por tarjeta).
- En español de producción se dice «set», no «panoplia».
- Selectores segmentados para valores cortos; no selects nativos.
- No se rediseña nada globalmente. Las pantallas nuevas se componen con piezas existentes.

## Pantallas nuevas o cambiadas

### Explorar v2 (C1.4)
- Cabecera actual + orden «En tendencia» como primera opción cuando haya datos suficientes, y «Recientes» mientras no los haya.
- Dos filas de descubrimiento sobre la cuadrícula, que **solo se muestran si tienen al menos 4 builds**: «Nuevas de la semana» (una por autor) y «Al día con 3.8» (versión actual del juego).
- Si hay un desafío abierto, una línea de texto con enlace («Desafío de la semana: Sram PvP · cierra el domingo»), sin tarjeta destacada ni banner.
- Filtros nuevos dentro del `FilterDialog` existente: versión del juego, tramo de nivel y modo.
- Barra de estadísticas: «Cuentas» en lugar de «Jugadores».

### Aviso de parche en una build (C1.3)
- Una línea bajo el título: «3 objetos cambiaron desde la 3.8.4 · Ver cambios». Al abrirse, una lista por objeto con su imagen real y las líneas antes → después, usando las mismas filas de stats de la ficha.
- Acciones: «Abrir en el planner» y «Reforjar con la Forjadora».
- Sin color de alerta salvo que la build haya dejado de cumplir una condición, y en ese caso el texto lo dice.

### Página de parche `/patches/:version`
- Página de lectura con la plantilla de `features/reading`: resumen con cifras, objetos cambiados agrupados por slot, sets y cambios de hechizos por clase (de `class-patch.json`), y enlaces a las fichas de set y a las guías de clase.

### Arena (C2.3)
- **`/arena`**: desafío abierto arriba en texto. Se muestran el encargo con los mínimos y pesos que usa la Forjadora, la puntuación de referencia de la Forjadora, la cuenta atrás y la acción «Participar». Debajo, desafíos anteriores y el salón de la fama.
- **`/arena/:slug`**:
  - reglas, incluidas versión del juego y motor;
  - clasificación paginada: puesto, perfil, puntuación y build abrible en modo lectura;
  - «Comparar con la mía» usa `ComparePanel`;
  - el estado de mi inscripción (pendiente, verificada o rechazada, con el motivo).
- **Participar** desde el Taller: «Inscribir esta build en el desafío» hace una comprobación local inmediata con las mismas reglas, para dar feedback antes de esperar al verificador. Aun así se informa de que la puntuación oficial llega tras la verificación.
- Premios: se muestran con el arte real del cosmético. No hay medallas genéricas.

### Requests (C2.6, condicionado)
- **`/requests`**: lista con filtros de clase, modo, nivel y estado. Cada fila: clase (icono real), nivel, objetivo en una línea, número de propuestas y antigüedad.
- **Detalle de solicitud:** descripción, build inicial, encargo con «Abrir en la Forjadora», propuestas como tarjetas de build con «Comparar» y, para el autor, «Aceptar».

### Perfil de creador (C3.1)
- Insignia del rango ya existente junto al nombre.
- Enlaces sociales como texto con el nombre de la red; sin logotipos de marcas en botones de color.
- La pestaña de colecciones ya existe; se añade «Destacadas del autor».
- Estadísticas solo para el propio autor: vistas, guardados y remixes por semana, con un gráfico de línea sencillo que siga el skill `dataviz`.

### Importación (C3.2)
- Diálogo con un área de texto y el resultado en tres grupos (reconocidos, para elegir, no reconocidos). Cada objeto muestra su imagen real. Acción final: «Abrir en el planner».

### Panel de métricas (C1.2, solo admin)
- Tabla y gráficos de línea simples, sin decoración. Cada métrica lleva una línea con su definición exacta.

## Estados vacíos útiles

| Lugar | En lugar de vacío |
|---|---|
| Explorar, filtro sin resultados | Quitar filtros + «Crear esta build en el Taller» con la clase y el nivel del filtro ya aplicados |
| Arena sin desafío abierto | Fecha del próximo + salón de la fama + «Practica con el último encargo» |
| Requests sin solicitudes | «Pide ayuda» + la Forjadora como alternativa inmediata |
| Build sin cambios de parche | Nada (no se muestra el aviso) |

## Móvil

- En la Arena y en Requests el contenido va en una columna, la acción principal queda fija abajo y los filtros abren en hoja inferior (el patrón ya usado en Explorar).
- Clasificación en filas compactas: puesto, avatar, nombre y puntuación. La build se abre al tocar.
- La primera visita al planner en móvil (M151) es la mejora de activación más grande, pero **necesita la decisión del usuario** sobre el flujo (elegir clase, equipar, stats compactas siempre visibles).

## Validación de cada pantalla

- Capturas en `docs/design-v0.4/captures/` generadas por script, nunca a mano. Por la preferencia del usuario, en ajustes pequeños se omiten y él revisa en vivo.
- Escritorio 1366×900 y móvil 390×844, temas Tinta y Mineral, en los 4 idiomas (textos largos en francés y portugués).
- axe sin violaciones, foco visible, navegación completa con teclado y `aria-live` para cambios de estado (verificación pendiente → verificada).
