# Correcciones solicitadas — 15 de diciembre de 2026

Se conserva cada primera alternativa, PNG original, intento y prompt. Estas imágenes siguen siendo propuestas de revisión; no cambian el catálogo publicado ni las recompensas reclamables.

## Propuestas actuales

| Personaje | Imagen | Decisión y revisión |
|---|---|---|
| Zurcarák | [Gafas negras](ecaflip-glasses-fix.webp) | Lentes negros; conserva sus cuatro brazos. |
| Selotrop | [Intento dos](eliotrope-hand-fix-attempt-2.webp) | **Elección explícita del usuario.** No se vuelve a editar. Se distinguen cuatro contornos curvos; no se certifica una quinta raíz visible. |
| Anutrof | [Primera alternativa](../enutrof-first.webp) | **Elección explícita del usuario:** conservar el diseño original de tres dedos. La variante de cinco queda archivada. |
| Sram | [Retrato rehecho](sram-remake-attempt-2.webp) | Dibujo nuevo desde la referencia oficial, con dos brazos relajados y un solo torso. Las manos continúan bajo el encuadre; no se evalúan sus dedos. |
| Zobal | [Cinco dedos](zobal-hand-fix-attempt-2.webp) | Cuatro dedos largos y un pulgar; raíces y contacto con el muñeco revisados ampliados. El intento anterior de cuatro dedos totales fue rechazado. |
| Yopuka | [Retrato desde la referencia exacta](iop-remake-attempt-2.webp) | Única imagen de entrada: la última referencia oficial enviada. Conserva su postura de tres cuartos, perfil y mano adelantada. La revisión individual queda en el manifiesto. |

Las puntas de los tocados de Sram y Zobal se recortan parcialmente al mostrarse en círculo. Las ilustraciones originales son cuadradas. La revisión técnica no sustituye la elección final del usuario.

Yopuka conserva el gesto de la referencia, pero en la mano adelantada solo se trazan con independencia tres dedos largos y un pulgar; no se da por confirmado un cuarto dedo largo. Su cara de perfil queda pequeña y desplazada en el recorte circular. Estas observaciones quedan pendientes de la elección del usuario; se conserva la primera generación de esta composición. [Detalle de la mano](iop-remake-attempt-2-forward-hand.png).

## Historial conservado

**Xelor — corrección posterior pendiente:** el usuario señaló que falta la mano cósmica del lado izquierdo de la imagen. La mano mecánica y el bastón del lado derecho se conservan. El [prompt de la mano estrellada](xelor-cosmic-hand-attempt-2-prompt.txt), sus referencias y hashes están guardados en `jobs.json`. Dos llamadas a la herramienta integrada fallaron por conexión antes de devolver una imagen. No existe un resultado nuevo ni se ha sustituido el retrato. Este pedido es distinto del antiguo prompt de dedos mecánicos cuya continuación se canceló.

- Selotrop: intento uno rechazado; intento dos elegido; intento tres conservado sin seleccionar.
- Anutrof: corrección de cinco dedos archivada; se recuperó la primera alternativa de tres.
- Osamodas: corrección generada y archivada, retirada del alcance posterior.
- Pandawa, Sadida y Xelor: prompts preparados pero sin nueva imagen terminada; su continuación fue cancelada al limitar el alcance. No se presentan como correcciones completadas.
- Sram: primera alternativa y arreglo localizado rechazados; el retrato actual se dibujó de nuevo sin utilizarlos como base compositiva.
- Zobal: primera alternativa e intento de cuatro dedos totales conservados; la indicación vigente exige cinco en total.
- Yopuka: primera alternativa y primer remake conservados. El usuario rechazó la reinterpretación y pidió seguir directamente la última referencia, incluida su postura. El segundo remake utiliza exclusivamente esa imagen como entrada visual.

## Archivos

[Llamadas y prompts exactos](jobs.json). El [manifiesto](../manifest.json) registra hashes, referencias, selección para la comparativa y observaciones. Cada resultado tiene un detalle ampliado y una prueba con recortes de 150 y 48 px, identificados mediante los sufijos `-detail.png` y `-review.png`.

Los PNG completos se guardan en `temp/main-deity-event-v2/corrections-2026-12-15/masters/` del workspace principal. Los WebP de esta carpeta son las copias de revisión de 512 px. Se utilizó la herramienta integrada `image_gen`.
