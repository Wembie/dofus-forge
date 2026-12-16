# Escoge tu main

Colección permanente de **20 conjuntos: 20 retratos, 20 banners y 20 marcos**, en la entrega **0.4.52**, sobre `dev`.
Cada cuenta puede reclamar una sola clase completa. Las tres piezas se entregan juntas; la elección queda guardada en un recibo inmutable. Reclamar no cambia automáticamente el perfil. Se descubre en Eventos, sin popup inicial y sin fecha de cierre; después permanece en Mi colección.

## Selección aplicada el 15 de diciembre

Los retratos y marcos de la [tanda 2](alternatives-v2/README.md) ahora están en las rutas reales del evento: `public/avatars/exclusive/v1/main-<clase>.webp`, `public/banners/exclusive/v1/main-<clase>.webp` y `public/frames/v1/frame-main-<clase>.svg`. Las copias en `public/review/choose-your-main/` permiten comparar y ampliar desde el navegador.

Se conserva exactamente Selotrop, corrección dos, y Anutrof, primera alternativa de tres dedos. Se aplican las correcciones solicitadas de Zurcarák con gafas negras, Sram rehecho con dos brazos, Zobal con cinco dedos, Yopuka desde la referencia cálida y Xelor con mano cósmica. Las primeras imágenes y todos los intentos siguen guardados.

Forjalanza representa la vasija pétrea de la lanza; Hipermago, el núcleo geométrico; Belíade, el espíritu dracónico. Son las formas de las referencias del selector suministradas por el usuario, sin inventar dioses humanos. Sus tres conjuntos sustituyen las entradas anteriores en espera. Se añaden sus tres escenarios y se corrigen los motivos de los banners de Tymador y Zobal. Los otros quince banners se conservan.

[Manifiesto de las 60 piezas](manifest.json) · [Campaña y catálogo](event.json) · [Progreso](PROGRESS.md) · [Publicación anterior archivada](archive/before-v2-promotion/manifest.json).

![Retratos, banners y marcos actuales](collection-preview.webp)

## Revisión y conservación

Cada retrato conserva su prompt exacto, hash y revisión individual nativa y circular a 150/48 px. Los banners tienen revisión panorámica y móvil a 390×180. Los SVG se compararon con su referencia y su propio retrato: centro transparente `(60,60)`, `viewBox="0 0 120 120"`, radio `51.5` y `frame_outset=10`; 140 mediciones de tamaño y centrado.

Inspeccionar no equivale a aprobación visual global. Permanecen las observaciones de vestuario/tocado de Ocra, el punto adicional junto a la oreja de Aniripsa, los tres dedos largos visibles de Pandawa, la cuarta punta no confirmada en el guante de Yopuka y las formas inferiores ambiguas de Oktapodas. Hipermago muestra dos adornos grandes curvos en el banner, en vez de cuatro piezas angulares. No se regeneraron estas imágenes sin petición específica.

Los 17 retratos, 17 marcos y dos banners sustituidos están en `archive/before-v2-promotion/`. Su manifiesto incluye los metadatos y prompts de las 51 piezas anteriores. Los PNG nativos permanecen en `temp/main-deity-event-v2/masters/` y su carpeta de correcciones, fuera de Git; las imágenes WebP y todos los prompts se versionan.

![Marcos 1](frames-preview-1.webp)
![Marcos 2](frames-preview-2.webp)
![Marcos 3](frames-preview-3.webp)
![Marcos 4](frames-preview-4.webp)

## Integración y despliegue

Aplicar `supabase/migrations/20261215010000_choose_your_main_reference_sets.sql` después de las migraciones anteriores de la campaña. También está incluida en `supabase/schema.sql`. Activa únicamente los tres conjuntos de referencia y añade nueve cosméticos; conserva los recibos, posesiones, perfiles y textos administrativos personalizados. Reejecutarla no cambia la revisión ni las fechas del evento. La administración ordinaria mantiene bloqueadas las reglas después de la primera reclamación.

**No se ha ejecutado esta migración en la base alojada.** Las imágenes de las 17 opciones existentes cambian con el despliegue; las tres nuevas opciones necesitan además esa migración.

La validación actual de la promoción se registra en [promotion-validation.json](promotion-validation.json): 1.113 tests de frontend, 362 comprobaciones SQL en instalación nueva y actualización local, compilación y 60 ampliaciones en navegador. [Escritorio](selector-desktop-current.webp) · [Móvil](selector-mobile-current.webp) · [Marco ampliado](frame-zoom-current.webp) · [Administración](admin-editor-current.webp). El registro anterior [validation.json](validation.json) y sus capturas de 17 conjuntos corresponden a la implementación previa; no documentan las opciones nuevas.
