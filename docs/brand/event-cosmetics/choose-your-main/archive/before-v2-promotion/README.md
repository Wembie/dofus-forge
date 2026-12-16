# Escoge tu main

Colección permanente de **17 conjuntos: 17 retratos, 17 banners y 17 marcos**.
Cada cuenta, nueva o existente, puede reclamar **una sola clase completa**.
La elección entrega las tres piezas juntas y queda guardada en un recibo inmutable.
No se mezclan clases. Reclamar no cambia automáticamente la apariencia publicada.

Se descubre en Eventos, sin popup inicial ni icono global de regalo. No tiene
fecha de cierre. Al reclamar desaparece de los eventos disponibles y continúa
en Mi colección; las piezas se equipan individualmente desde el perfil.

## Referencias y alcance

La prioridad es la identidad de la divinidad oficial, no el aspecto del discípulo
jugable. Doce identidades se contrastaron con los PNJ extraídos del cliente local
DOFUS **3.8.4.8**. Sus IDs, huesos, referencias y hashes están en el manifiesto.
Yopuka utiliza el diseño oficial de Krosmaga; Oktapodas, la ilustración atribuida
a Ankama/Pumoleforge; el Rey Dios, Yugo de *WAKFU: Livre III, Mont Dragons* (2014).
Se conserva el medio propio de Forge: tinta, tramas selectivas y acuarela mate.

Fuentes de las excepciones y vínculos compartidos:

- [Yopuka, presentación y arte oficial de Krosmaga](https://www.jeuxvideo.com/wikis-soluce-astuces/623668/dieu-iop-presentation-et-deck-low-cost.htm).
- [Oktapodas, ilustración de Julien Druant](https://juliendruant.artstation.com/projects/66g5n) y [vínculo con Osamodas](https://dofus.jeuxonline.info/actualite/35637/dossier-savons-nous-steamers).
- [Dralbour, culto de los tymadores](https://www.dofuspourlesnoobs.com/devotion-a-dralbour.html).
- [Sadida, culto de los zobals](https://www.dofuspourlesnoobs.com/devotion-a-sadida-zobal.html).
- [Rey Dios, culto de los selotrops](https://www.dofuspourlesnoobs.com/devotion-au-roi-dieu.html) y [presentación oficial de los selotrops](https://www.youtube.com/watch?v=hTOI_54RaYM).

**Última decisión del usuario, 2026-12-14:** las clases sin dios propio
representable quedan en espera. Forjalanza, Hipermago y Belíade tienen una
pestaña informativa sin arte, cosméticos ni selección. No se generaron sus
reliquias o fuerzas como sustitutos. Esto reemplaza la autorización anterior
para representar la Lanza Original, la Balanza Krósmica y los dragones primordiales.
No hay una fecha prometida para esos conjuntos.

Los banners son escenas originales inspiradas en las divinidades. Sus títulos
de Forge no afirman que sean mapas oficiales del juego. Cada conjunto tiene
composición propia; las clases con dios compartido también tienen ilustraciones
y marcos distintos.

## Arte y revisión

![Colección de retratos y escenarios](collection-preview.webp)

[Seguimiento por clase](PROGRESS.md) · [Prompts exactos, hashes y observaciones](manifest.json)
· [Documento genérico de campaña y cosméticos](event.json).

Cada imagen se inspeccionó individualmente en nativo y en recorte circular
(150/48 px), o en panorámica y recorte móvil (390×180). Esto **no equivale a
aprobación visual del usuario**. Se mantienen las primeras generaciones; solo
las correcciones concretas solicitadas de Ocra y Yopuka sustituyen su selección.

Observaciones que siguen pendientes:

- Zurcarák: la pata alzada muestra tres dedos largos y pulgar; falta un dedo largo.
- Aniripsa: se leen cuatro contornos en la mano sobre el pecho; no se confirma
  un quinto dedo o pulgar independiente.
- Dralbour: algunas uniones de sus seis brazos quedan ambiguas detrás del tocado.
  Su banner tiene cuatro pares de dagas decorativas en lugar de los tres solicitados.
- Oktapodas: las raíces de los tentáculos inferiores se superponen; no se certifica
  el trazado independiente de todas ellas.
- Ocra: el corte horizontal bajo el busto no queda claramente reproducido en la
  última variante; no se declara fidelidad exacta del traje.
- Algunos tocados, hojas o puntas tienen márgenes estrechos o se recortan al equipar
  el avatar circular. Cada caso está anotado en su registro.

Sram conserva sus **seis brazos canónicos**. Enutrof y Osamodas mantienen su
anatomía animal; no se les impone el esquema de manos humanas.

### Variantes conservadas

Ocra: [primera](archive/main-cra-first.webp), [segunda](main-cra-canon-preview.webp),
[tiras](main-cra-straps-preview.webp) y [detalle canónico seleccionado](main-cra-canonical-detail-preview.webp).
Yopuka: [primera](archive/main-iop-first.webp), [primer ajuste de ojos](main-iop-eye-fix-preview.webp)
y [cara completa seleccionada](main-iop-canonical-face-preview.webp).

La primera versión de Yopuka interpretó erróneamente los ojos superiores como
adornos y añadió ojos humanos inferiores. La segunda conservaba un mentón humano.
La corrección final usa los dos ojos superiores y toda la cara roja angular,
sin una cara humana debajo. No se presenta como máscara sobre un rostro humano.

Los PNG originales y las ediciones permanecen en
`temp/main-deity-event/masters/` del workspace principal, fuera de Git.
Los WebP seleccionados y las variantes anteriores están versionados en este directorio
y en `public/`. Los prompts y hashes de las referencias permiten continuar la colección.

### Marcos

SVG nativos transparentes, con motivos de cada dios y contorno de tinta, sin auras.
Todos usan `viewBox="0 0 120 120"`, centro `(60,60)` y `frame_outset=10`.
La previsualización ampliada muestra el marco sobre su propio retrato.

![Marcos 1](frames-preview-1.webp)
![Marcos 2](frames-preview-2.webp)
![Marcos 3](frames-preview-3.webp)

## Integración

Tres migraciones aditivas preparan eventos sin cierre, grupos de conjuntos
completos y la campaña. Los metadatos y traducciones de la campaña viven en BD;
las traducciones de controles genéricos están en los cuatro idiomas del frontend.
Administración permite editar títulos, descripciones, opciones completas y
entradas en espera. Las reglas de recompensas quedan bloqueadas tras la primera
reclamación; los textos siguen editables. Una opción en espera no admite piezas.

El servidor resuelve el conjunto desde su clave y concede sus piezas en una
transacción; no confía en URLs, IDs de piezas, hora o permisos enviados por el cliente.
La carrera de dos solicitudes contrarias devuelve el mismo recibo y tres piezas.
Reejecutar la semilla conserva cambios administrativos y reclamaciones existentes.
**No se ejecutó SQL en una base de datos alojada.**

Las pruebas incluyen instalación de las tres migraciones sobre una copia local,
pgTAP para reglas y permisos, regresiones de los eventos anteriores, selección y
confirmación en React, y navegador con 51 ampliaciones, cuatro idiomas, anchos
320/390 px y 102 mediciones de marcos en seis tamaños.

Validación de **0.4.52**: 1.113 tests de frontend, 351 comprobaciones SQL,
compilación sin errores TypeScript ni advertencias Vite. [Registro](validation.json).
El test de rechazo de rostros sin terminar ahora utiliza el rostro 11: el 8 ya
estaba publicado y no era un ejemplo válido de imagen bloqueada.

[Selector de escritorio](selector-desktop.webp) · [Móvil](selector-mobile.webp)
· [En espera](standby.webp) · [Marco ampliado](frame-zoom.webp)
· [Editor administrativo](admin-editor.webp).

## Nuevas alternativas pendientes de elección

[Tanda 2: 20 alternativas, comparativas y prompts](alternatives-v2/README.md). El usuario autorizó también las referencias del juego de Forjalanza y Bellaphone: ya tienen retrato, banner y propuesta de marco. Hipermago conserva su núcleo geométrico. Los [20 marcos se revisaron contra sus propias referencias](alternatives-v2/frames/README.md), con originales archivados y 140 mediciones de tamaño/centrado. Las alternativas esperan la elección del usuario; el catálogo publicado de 17 conjuntos y sus recibos permanecen intactos. Sram tiene dos brazos en la nueva referencia, distinta del PNJ anterior de seis brazos.
