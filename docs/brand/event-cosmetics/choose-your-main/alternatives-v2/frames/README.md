# Marcos para las 20 referencias de la tanda 2

> **Actualización 2026-12-15:** la selección actual ya está aplicada a las rutas principales del evento en `dev`, 0.4.52: 20 conjuntos y 60 piezas. Hay cinco banners nuevos o corregidos, incluido Hipermago. Los estados «pendiente» y «sin publicar» de las notas anteriores son históricos; las observaciones visuales siguen registradas. [Estado e integración actuales](../../README.md).

Cada marco se comparó con su referencia del juego y con el retrato propuesto de esa misma clase. Son SVG nativos dibujados mediante trazados, con tinta plana, centro transparente y motivos legibles; no son imágenes generadas ni auras CSS. Conservan el centro `(60,60)`, radio del aro `51.5`, `viewBox="0 0 120 120"` y `frame_outset=10`.

Se revisaron los 20 montajes ampliados y en avatares de 48 y 32 px. Las 140 mediciones de geometría cubren tamaños de avatar 24/32/40/48/64/96/150, usando el mismo margen del 10 % y tamaño del 120 % que los componentes del perfil. No hay tinta en el centro del retrato ni adornos cortados por el límite del SVG. El redondeo de píxeles en las pruebas pequeñas queda en 0,5 px o menos. [Registro completo de identidad, hashes y medidas](audit.json).

## Láminas de revisión

Cada bloque muestra el retrato con su marco, dos tamaños pequeños y una miniatura de la referencia original.

![Ocra, Zurcarák, Aniripsa, Anutrof, Selotrop y Feca](review-1.webp)

![Steamer, Forjalanza, Hipermago, Yopuka, Zobal y Osamodas](review-2.webp)

![Uginak, Pandawa, Tymador, Sacrógrito, Sadida y Sram](review-3.webp)

![Xelor y Bellaphone](review-4.webp)

## Cambios de identidad

| Clase | Motivo del marco |
|---|---|
| Feca | Escudos dorados; se retiraron los rombos que confundían su referencia con Hipermago. |
| Osamodas | Cuernos dorados, melena marfil y azul de la bestia; se retiró el grupo de ojos. |
| Pandawa | Sello de panda, calabaza dorada y bambú; se sustituyó el centro de loto. |
| Sram | Cresta de hueso/pluma, calavera y una pareja de dagas; corresponde a la forma de dos brazos. |
| Xelor | Engranajes, esfera clara y metal azul verdoso de la nueva referencia. |
| Tymador | Calavera y dos pistolas; se retiraron las seis dagas heredadas de Dralbour/Sram. |
| Zobal | Máscara de madera con cuernos rojos y marfil, tela azul y muñeco cosido; se retiraron las hojas de Sadida. |
| Yopuka | Cara angular carmesí, armadura ciruela y cruz roja. |
| Selotrop | Aletas altas de la capucha y óvalos del guante; acompaña exactamente el intento dos elegido por el usuario. |
| Hipermago | Marco nuevo: doble pirámide y adornos angulares dorados. |
| Forjalanza | Marco nuevo: borde de piedra, lanza/fisura dorada y pátina turquesa. |
| Bellaphone | Marco nuevo: alas azules, cresta dracónica y ojos claros. |

Ocra, Zurcarák, Aniripsa, Anutrof, Uginak, Sacrógrito, Sadida y Steamer conservan sus motivos, porque corresponden a las referencias. Se dio un pequeño margen interior a los adornos de todos los marcos para evitar que el SVG los recorte. El aro conserva su tamaño y centro.

## Conservación y publicación

Los 17 SVG anteriores están copiados sin cambios en [archive](archive/), con sus hashes registrados. Los SVG de esta carpeta son las propuestas para la colección alternativa: cada uno usa el nombre de su clase y se monta sobre su propio retrato. Las piezas publicadas y los recibos del evento conservan su estado mientras el usuario elige las imágenes. No se ejecutó SQL ni se activaron conjuntos nuevos automáticamente.

La revisión no elimina las observaciones anatómicas pendientes de los retratos. Forjalanza conserva la lanza que continúa por el borde superior; Bellaphone recorta puntas de alas/cresta en círculo. Yopuka conserva la observación del cuarto dedo largo de la mano adelantada, sin certificarlo como visible.
