# Año Nuevo 2027

Entrega **0.4.51**, junto a los retratos de Belíade. Dos retratos y dos banners originales de **Bakara** y **Tristepin / Percedal**, más el marco compartido **Medianoche**, con **2027 grabado** en una placa inferior.

![Retratos, banners y marco de Año Nuevo 2027](preview.webp)

## Reclamación

Desde el **31 de diciembre de 2026, 00:00 UTC**, hasta el **2 de enero de 2027, 00:00 UTC**, con fin exclusivo. Incluye todo el 31 de diciembre y el 1 de enero. Cada cuenta elige **un retrato entre los dos y un banner entre los dos, independientemente**: se pueden mezclar personajes. El marco es común y se entrega siempre con la reclamación. Se conserva la idea de elección de Isa.

Un solo recibo fija ambas elecciones. Repetir la solicitud devuelve el mismo resultado y no entrega las alternativas. Las recompensas quedan en el inventario permanentemente; equiparlas sigue siendo una acción explícita. Un evento futuro independiente podrá volver a ofrecer las alternativas. Los administradores pueden previsualizar/equipar los cinco cosméticos sin esperar, pero tampoco reclaman recibos fuera de la ventana.

## Arte y referencias

- **Bakara:** diseño normal de *DOFUS, Book I: Julith* (2016), capa marfil, diadema/collar verde azulado, cabello rubio y ojos celestes. Nueva pose mirando hacia arriba y sosteniendo una estrella de papel. Su banner es un canal inspirado en Bonta a medianoche, con faroles de papel y fuegos pintados; cambia la escena y cámara frente a sus anteriores estudio y taberna.
- **Tristepin:** diseño temprano de *WAKFU*, temporada 1, túnica blanca con bordes y cruz roja, cabello naranja y ambos brazos humanos. Su retrato celebra con un puño levantado; el banner muestra un campamento de viaje al primer amanecer, con equipo de entrenamiento de madera. No mezcla su vestuario ni brazo de etapas posteriores.
- **Medianoche:** SVG nativo de metal azul oscuro y oro mate, marcas horarias, reloj a las doce, pequeños destellos laterales y placa inferior **2027**. Los números son trazos vectoriales; no dependen de una fuente ni de letras generadas. Centro del recurso en (60, 60), viewBox 120 y extensión de 10 %, usando el renderizador compartido.

Las escenas festivas son interpretaciones originales de Forge, sin atribuirles mapas o trajes oficiales. Misma tinta y acuarela mate de la colección; originales de retrato cuadrados, con el torso continuando hasta el borde. El círculo y el marco se aplican al mostrar la apariencia. Las cuatro piezas conservan su **primera generación**, sin retoques automáticos. Se inspeccionaron individualmente en tamaño nativo, detalle de manos y círculos de 150/48 px o recortes de banner para escritorio/móvil.

Observaciones registradas: el círculo recorta parte del mechón más alto de Tristepin; en su banner la bandera del extremo derecho queda fuera del recorte móvil centrado, mientras el campamento y el amanecer siguen visibles. La inspección técnica no sustituye la revisión del usuario.

[Prompts exactos, referencias con hashes, fuentes y observaciones por imagen](manifest.json). PNG nativos inmutables: `temp/new-year-2027/masters/`. WebP de producción: 512 × 512 y 1920 × 640, en `public/avatars/exclusive/v1/` y `public/banners/exclusive/v1/`. Marco: [frame-new-year-2027.svg](../../../../public/frames/v1/frame-new-year-2027.svg). Las ilustraciones se generaron con image_gen integrado; el marco se dibujó en SVG.

## Campaña y publicación

[Documento de campaña y cinco cosméticos](event.json): títulos, descripciones y nombres en español, inglés, francés y portugués. Es la fuente del seed; el sitio usa esos metadatos desde la BD mediante el sistema existente de eventos y administración. El popup global, la página Eventos, el zoom y la galería de Apariencia son compartidos. La campaña se puede editar, pausar, archivar o duplicar desde Admin.

Aplicar [la migración aditiva](../../../../supabase/migrations/20261213230000_new_year_2027_cosmetic_event.sql) antes del despliegue, después de las migraciones del gestor genérico. Registra dos apariencias, cinco artículos y tres grupos. Su repetición conserva cambios posteriores del admin en títulos, estado, catálogo y opciones; no vuelve a introducir alternativas retiradas ni cambia Navidad, perfiles o recibos. **No se ejecutó SQL alojado.** Publicar los archivos y aplicar el seed son pasos separados del registro local.

## Validación

- **1.087 pruebas** de Vitest aprobadas y build de producción correcto, sin avisos de Vite. Pruebas de colección reutilizables verifican archivos, hashes, prompts y compatibilidad con los catálogos genéricos.
- **296 comprobaciones pgTAP** en las 13 suites de base de datos, sobre PostgreSQL 17 local desechable: 36 del evento nuevo y regresiones de Navidad, gestor, rachas, retratos, builds, permisos y acceso con Google. Ventana UTC, ambos grupos, frame común, rechazos de inyección, permisos, elección inmutable e inventario después del cierre. Replay del SQL probado en una copia local, preservando las ediciones del admin.
- Navegador con componentes reales: popup en una ruta de build, zoom de las cuatro ilustraciones sin seleccionar, reclamación mixta, campaña programada en cuatro idiomas, 320/390 px y editor del admin con tres grupos y fechas UTC.
- Marco: **20 combinaciones** de tamaño/foto/inicial y perfil público, centros con diferencia máxima **0.00 px**, escala exterior 1,2. Inspección también sobre superficies claras y oscuras. Capturas y mediciones locales en `temp/new-year-2027/review/`.
