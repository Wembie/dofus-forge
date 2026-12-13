# Cosméticos de eventos

## Año Nuevo 2027 · 0.4.51

Bakara y Tristepin, dos retratos, dos escenarios propios y el marco Medianoche con **2027 grabado**. Una elección independiente de retrato y banner más marco común, durante todo el 31 de diciembre y el 1 de enero en UTC. Campaña publicada y programada mediante el mismo gestor; el popup se abre cuando empieza el evento. [Arte, ventana y migración](new-year-2027/README.md).

## Navidad 2026 · 0.4.40

Entrega **0.4.40** con seis commits por tema, integrados en `dev` por indicación del usuario. El PR de entrega va de `dev` a `main`; no se hace push directo ni fusión automática a `main`. Esta tarea no aplicó SQL al servicio alojado.

![Selección actual de Kerubim y Evangelyne](christmas-2026-preview.webp)

Cada cuenta elige **un retrato entre los dos y un banner entre los dos, independientemente**, y recibe el mismo marco de acebo. Puede combinar personajes. El recibo fija ambas elecciones para este evento; repetir la solicitud no entrega las alternativas. Otro evento futuro podrá ofrecerlas de nuevo. Gracias a **Isa** por la idea de elección de recompensas.

La reclamación abre el **24 de diciembre de 2026 a las 00:00 UTC** y cierra el **25 a las 00:00 UTC**, según el reloj del servidor. Los administradores pueden previsualizar/equipar arte registrado, pero tampoco pueden crear recibos fuera de horario. Reclamar añade al inventario; equipar y guardar la apariencia sigue siendo una acción explícita en el perfil.

## Arte y conservación

Kerubim sale a repartir regalos, riéndose con una mochila de paquetes y capa de invierno; su banner muestra el patio nevado exterior de la tienda, con trineo y faroles. Evangelyne conserva el cabello corto rubio, orejas largas, ojos verdes y prendas reconocibles de su diseño animado de WAKFU; el escenario es un refugio de arquera nevado. Vestuario y lugares navideños son interpretaciones originales de Forge, no mapas ni atuendos oficiales anunciados por Ankama.

Misma tinta, acuarela mate y encuadre de busto de la colección. El usuario rechazó la primera pareja navideña de Kerubim por repetir la composición de la racha y terminar el retrato en una silueta circular. Ambas piezas se conservan en [el archivo](archive/) y en el manifiesto, con sus prompts y PNG originales. La nueva composición usa el primer resultado de cada solicitud, sin reintentos automáticos. Evangelyne permanece sin cambios.

Cada retrato se inspeccionó a tamaño nativo y con recortes circulares de 150 y 48 px; los banners también en móvil. Manos fuera del encuadre de forma natural; se revisaron hombros, continuidad de brazos, torso y legibilidad de las siluetas. El retrato nuevo de Kerubim continúa hasta los bordes del cuadrado. Las opciones del evento muestran la ilustración cuadrada completa; el recorte circular y el marco se reservan para la apariencia equipada o la muestra del marco. La revisión del usuario sigue pendiente.

El [manifiesto](christmas-2026-manifest.json) guarda prompts exactos, función y hashes de las referencias, fuentes de identidad, exportaciones y observaciones. PNG nativos inmutables conservados localmente en `temp/christmas-2026/masters/` y `temp/christmas-2026/kerubim-r2/masters/`; los WebP de producción están en `public/avatars/exclusive/v1/` y `public/banners/exclusive/v1/`. Se utilizó la herramienta integrada image_gen. Los prompts pertenecen al registro de arte del repositorio; la base almacena catálogo, permisos e inventario.

## Galería y marcos

Tres pestañas: retratos, banners y marcos. Filtro de origen **Todos / Racha / Eventos exclusivos**, búsqueda y **Solo disponibles**; los controles de clase, género y rostro se ocultan en las colecciones de recompensas. Retrato y banner validan permisos por separado.

Los marcos pueden ser **automático**, **sin marco** o un diseño desbloqueado. El automático conserva los hitos anteriores y el récord histórico. Diseños transparentes SVG en `public/frames/v1/`, sin halos ni estilos CSS por marco; el renderizador admite también PNG/WebP. Se previsualizan sobre el retrato actual antes de aplicar y guardar. Se muestran en cuenta, cabecera y perfil público.

## Añadir futuras ediciones

1. Verificar personaje y referencias; conservar primer resultado, prompt, hashes y revisión individual.
2. Publicar los archivos locales y registrarlos en la biblioteca del admin con nombres traducidos y geometría del marco. No hace falta ampliar los catálogos TypeScript para nuevas ediciones.
3. Crear la campaña y sus grupos desde el admin. Reutilizar el mismo ID de artículo para una reedición; usar otra campaña para un nuevo recibo. No cambiar las alternativas de una campaña ya reclamada.
4. Revisar fechas, audiencia, grupos y vista previa. El popup, inventario, filtros y renderizador son compartidos: no requieren un componente, CSS o migración nuevos por edición.

Migraciones iniciales: `supabase/migrations/20261203030000_cosmetic_event_drops.sql` y `20261203040000_admin_cosmetic_events.sql`. Las pruebas locales usan PostgreSQL 17, con scaffolding de servicios Supabase y pgTAP; no se conectan al proyecto alojado.

## Validación local

254 comprobaciones SQL aprobadas, incluidas las 88 de eventos y administración, junto con pruebas de componentes, TypeScript y lint. Dos conexiones concurrentes con elecciones opuestas conservaron un solo recibo y tres artículos; una creación concurrente conservó una sola campaña y comunicó el conflicto. Revisión del modal y galería en cuatro idiomas, temas claro/oscuro y anchos de 1440, 390 y 320 px. Comprobados estados antes/durante/después, visitante, cierre y reapertura. [Resultados y capturas](../../design/event-cosmetics/README.md).

Se corrigió el desplazamiento de marcos por `max-width: 100%` global en imágenes y el margen interno de 4 px del retrato público. Medición real en navegador de 66 combinaciones de los cinco marcos, seis tamaños, foto/inicial, cabecera y perfil público: diferencia máxima de centros de 0,01 px; escala de 1,2 conservada. [Capturas y mediciones](../../design/event-cosmetics/README.md).

## Gestor reutilizable desde el admin

Admin → **Eventos y cosméticos** (`/admin/cosmetics`, también en los cuatro idiomas) permite crear, duplicar, editar, publicar, pausar y archivar campañas. Sus títulos y descripciones vienen de la BD, con traducciones opcionales, sin componentes específicos por evento. Navidad conserva sus dos elecciones independientes y marco común como documento inicial.

La jerarquía es **evento → grupos de recompensas → cosméticos**. Cada grupo entrega todos sus artículos o permite una elección. Puede mezclar retratos/banners/marcos o tener varios grupos del mismo tipo. Ejemplos: un retrato + un banner a elegir + marco incluido; un regalo a elegir entre cualquier tipo; una colección completa. Los recibos siguen siendo únicos e inmutables y no se reescriben al editar textos.

El editor ofrece fechas UTC, estado, anuncio automático/manual/solo colección, audiencia completa o personas buscadas por usuario y vista previa del modal real. Los eventos con reclamaciones conservan sus reglas; para cambiarlas se duplica la edición. Las entregas individuales se gestionan sin campaña ni fecha límite y registran administrador, persona, artículo y motivo privado. No cambian la apariencia publicada.

La biblioteca registra los archivos ya publicados de Forge y sus nombres traducidos. Retratos/banners usan rutas derivadas de un identificador; marcos SVG/PNG/WebP usan una ruta local y extensión porcentual. No se aceptan enlaces externos. Registrar metadatos es dinámico; para una ilustración nueva hay que publicar primero su archivo.

No hace falta modificar código para una campaña nueva. El catálogo de la BD incorpora recursos registrados al selector, permisos y marcos, conservando el catálogo histórico de rachas. [Recorrido y capturas del admin](../../design/event-cosmetics/README.md).

Los títulos y descripciones de las campañas, nombres de grupos y nombres de cosméticos de evento se leen de sus campos traducidos en la BD. Se retiraron las cinco claves específicas de Navidad de los cuatro archivos de traducciones y el catálogo de respaldo de esa campaña en TypeScript; también su marco se obtiene del catálogo publicado. Los textos generales de interfaz y el respaldo histórico de las recompensas de racha permanecen. El idioma solicitado usa inglés y después español si falta una traducción. No se necesita una migración adicional: las traducciones iniciales ya están incluidas en la migración del gestor.

## Ubicación, anuncio y ampliación del arte

**Eventos** es un destino público independiente en la navegación, menú móvil, pie y buscador de acciones. Reúne campañas disponibles, próximas, reclamadas y finalizadas. Los cosméticos ganados se equipan desde **Mi cuenta → Apariencia**, con guardado y descarte independientes de los datos de identidad.

El anuncio global abre el popup al entrar en cualquier ruta cuando la campaña está activa y sin reclamar. Las campañas futuras no interrumpen la navegación. El cierre se recuerda durante esa sesión de pestaña; se puede volver desde Eventos o el acceso de regalo, y se espera a que otro diálogo termine antes de abrir. El administrador configura anuncio automático, manual o solo colección.

Las ilustraciones son botones con cursor de ampliación, sin lupa fija. Abren la pieza completa dentro del mismo diálogo; regresar conserva selección, desplazamiento y foco. Mirar una imagen no la selecciona ni reclama. La opción de elegir desde la imagen grande modifica solo la selección pendiente.
