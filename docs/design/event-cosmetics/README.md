# Eventos y marcos — revisión local

Entrega **0.4.40**, organizada en seis commits por tema en `release/0.4.40-event-cosmetics`. Los registros siguientes describen verificaciones realizadas antes de crear esos commits. No se sincronizó ni se hizo push a `dev`, ni se aplicaron migraciones alojadas. Las cinco mejoras adicionales de UI/UX quedan pendientes en el roadmap.

Capturas de los componentes reales con fixtures locales del servidor. El calendario activo simulado es el 24 de diciembre; no se modificó producción ni la hora del equipo. Reclamaciones y permisos reales se probaron por separado en PostgreSQL.

![Drop de Navidad](drop-desktop.png)

[Modal móvil](drop-mobile.png) · [Galería y marcos](frames-desktop.png) · [Marcos en móvil](frames-mobile.png)

[Alineación de los cinco marcos](frame-alignment.png). Las 66 mediciones comparan centros del retrato y marco (36/48/66/80/100/150 px, imagen e inicial; más cabecera y perfil público): máximo0,01px tras corregir límite global de ancho y margen interno del perfil. [Datos](frame-alignment-review.json).

[Revisión en cuatro idiomas](browser-review.json): sin errores de página ni incidencias Axe. Elección independiente, recibo inmutable, conservación de cambios del perfil, disponibilidad por tipo y selección de marcos cubiertas por pruebas de componentes y SQL.

## Campañas desde el panel de administración

![Eventos administrables](admin-events.png)

[Editor de grupos](admin-editor.png) · [Editor móvil](admin-editor-mobile.png) · [Vista previa](admin-event-preview.png) · [Recibo del usuario](admin-event-receipt.png) · [Historial privado](admin-history.png).

Las capturas usan los componentes reales y un puente de RPC contra PostgreSQL 17 aislado en localhost; no se simularon los resultados de crear, publicar, reclamar o entregar. Se creó una campaña nueva, se publicaron grupos de elección e inclusión, un miembro reclamó y recibió exactamente un banner y un marco, y el admin entregó otro marco con motivo privado. Se revisó el editor en ES/EN/FR/PT, 1440/390/320 px, claro/oscuro, sin errores de página ni incidencias Axe tras permitir foco en listas bloqueadas. [Resultados](admin-browser-review.json).

[254 comprobaciones SQL](database-review.json), incluyendo permisos de miembro/admin, audiencias privadas, recepción por grupos, entregas independientes, repetición, conservación y edición concurrente. TypeScript y lint del cambio comprobados.

## Recorrido público y apariencia

![Anuncio global sobre una build](global-popup.png)

[Eventos](events-desktop.png) · [Eventos móvil](events-fr-320.png) · [Identidad](identity-desktop.png) · [Apariencia](appearance-desktop.png) · [Retrato ampliado](portrait-zoom.png) · [Banner ampliado](banner-zoom.png).

El anuncio automático se comprobó sobre una ruta de build con una campaña de prueba activa en PostgreSQL local. Navidad sigue programada para el 24 UTC, sin botón de reclamación anticipada. Eventos es una página pública y Apariencia tiene su propia pestaña y guardado; la identidad ya no queda interrumpida por la colección.

Las opciones de retrato muestran el cuadrado completo; solo la muestra del marco y el avatar equipado usan el círculo. El arte se amplía sin lupa fija y sin cambiar elecciones. Volver y Escape conservan la selección y devuelven el foco. [Resultados ES/EN/FR/PT, 1440/390/320 px, claro/oscuro](player-browser-review.json).

La pareja navideña de Kerubim se rehízo por petición del usuario para distinguirla de la recompensa de racha. [Arte actual y originales archivados](../../brand/event-cosmetics/README.md). Las capturas del admin y de alineación anteriores documentan las pruebas de aquellas funciones; las del recorrido público muestran el arte actual.

Verificación final del 4 de diciembre: **904 pruebas unitarias en 117 archivos aprobadas**, compilación completa con TypeScript y prerender aprobada, seis presupuestos de peso aprobados. Lint: cero errores y 23 avisos existentes fuera de este cambio. El recorrido público no registró errores de página ni incidencias Axe en sus doce comprobaciones. Los hashes de las cuatro piezas seleccionadas, dos archivadas, referencias y seis PNG nativos coinciden con el manifiesto. Todo permanece local, sin commit ni migraciones alojadas.

## Corrección de las rutas reales

El usuario detectó pantallas vacías en `/es/events` y `/es/admin/cosmetics`. La consola del servidor de desarrollo confirmó `Matched leaf route ... does not have an element or Component`: faltaba la exportación `default` de ambas páginas. Las pruebas anteriores importaban los componentes por nombre y el harness no pasaba por el router del framework, por lo que no detectaban ese defecto de integración.

Ambas páginas ahora exportan su componente para React Router. Sus siete pruebas de componentes montan esa misma exportación. Una regresión de navegador en `e2e/a11y.spec.ts` abre la URL pública real y comprueba contenido, filtros y accesibilidad. Se reprodujo y verificó en el servidor real de desarrollo de `localhost:5173`, sin sustituir el router.

[Eventos en la URL real](events-real-route.png) carga Navidad desde el servicio configurado, sin simular sus respuestas. [Editor en la ruta real de administración](admin-real-route.png) usa una identidad y un workspace de lectura simulados únicamente dentro del navegador de prueba, sin obtener credenciales, crear sesiones reales ni escribir datos. La ruta pública y la ruta administrativa corregidas no registraron errores de página ni avisos de ruta sin componente; sin sesión, la administrativa redirige al taller como corresponde.

Se añadieron ambas rutas a las páginas del Worker que responden con el documento de la aplicación y HTTP 200. Pruebas para los cinco prefijos de idioma y conservación del 404 en rutas desconocidas: **51 comprobaciones relacionadas aprobadas**, además de la compilación completa y los seis presupuestos de peso. La comprobación aislada `tsc -p src/worker/tsconfig.json` sigue fallando por tipos globales del navegador/Vite, alias y pruebas Node incluidos en ese proyecto; no se modificó esa configuración ajena a la corrección de rutas.

La regresión de navegador también pasó contra el Worker local con los archivos compilados: `/es/events` respondió 200, mostró encabezado y filtros y no presentó incidencias de accesibilidad bloqueantes. Lint de los archivos modificados sin errores ni avisos. No se hizo commit ni se aplicó SQL adicional.

## Textos de campaña desde la BD

Por petición del usuario se retiraron las cinco claves específicas de Navidad de los cuatro JSON de traducciones y su catálogo de respaldo en TypeScript. El título, descripción, grupos y nombres de regalos usan los campos traducidos de la BD; el marco se resuelve mediante su catálogo registrado. Los botones y mensajes generales, así como los hitos históricos de racha, conservan sus traducciones de interfaz.

84 pruebas relacionadas aprobadas, incluidas las cuatro variantes de idioma de un título de campaña modificado en los datos, los nombres propios del modal y la elección/renderizado de marcos del catálogo. TypeScript y lint sin errores. [Revisión real de lectura en ES/EN/FR/PT](database-copy-review.json): título y descripción del evento, los cinco nombres de cosméticos y el SVG del marco coinciden con las respuestas del servicio configurado; sin errores de página. No se crearon sesiones ni se escribieron datos del servicio. [Captura de la campaña](database-copy-es.png).

Compilación completa y los seis presupuestos de peso aprobados tras la limpieza. No se añadieron migraciones ni se hizo commit.

## Verificación general tras la limpieza

El usuario pidió completar la validación más allá de las 84 pruebas relacionadas. [Resultado completo del 4 de diciembre](full-verification.json): **919 pruebas unitarias aprobadas**, 254 aserciones SQL en un esquema local nuevo, carreras reales de creación/reclamación aprobadas y **8 pruebas de navegador aprobadas contra el Worker y cliente compilado**, incluidas accesibilidad y ejecución del optimizador WASM. Compilación, seis presupuestos de peso, empaquetado local del Worker sin despliegue y catálogo de las 19 clases aprobados. Lint: cero errores y los 23 avisos existentes. La comprobación de contenido real en los cuatro idiomas permanece documentada arriba. No se hizo commit ni se escribió en la BD alojada.

## Entrega organizada 0.4.40

[Comprobación de la rama aislada](release-0.4.40-verification.json): 919 pruebas unitarias y las ocho pruebas de navegador volvieron a aprobarse sobre el cliente compilado con versión 0.4.40. Compilación y seis presupuestos de peso aprobados; lint sin errores y con los 23 avisos anteriores. Las notas de 0.4.39 y versiones previas se conservaron completas. Datos, arte, perfil, administración, eventos y documentación se guardaron en commits separados. El usuario autorizó publicar la rama y crear el PR hacia main; no autorizó sincronizar dev, hacer push directo a main ni fusionar el PR.

## Integración en dev

Por indicación posterior del usuario, los seis commits de la entrega se integraron en dev conservando los arreglos del pipeline. Las notas de ambos trabajos se unificaron bajo 0.4.40 y se retiraron los duplicados de cosméticos que habían quedado en 0.4.39. El PR válido es dev → main; el PR de la rama aislada queda sustituido. Los registros anteriores conservan el contexto y los límites de las verificaciones previas. No se hace push directo ni fusión automática a main.
