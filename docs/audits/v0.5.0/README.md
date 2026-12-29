# Dofus Forge · Auditoría de producto para 0.5.0

**27 de diciembre de 2026 · Base evaluada: Forge 0.4.66, juego 3.8.4.9, revisión `8bd0a21e`.** 0.5.0 identifica el horizonte de diseño. La propuesta está pendiente de aprobación.

El taller ya permite decidir si una pieza sirve, comparar el resultado y volver atrás. Las prioridades son que esa decisión sea igual de legible con teclado y teléfono, que se pueda recuperar una carga fallida y que La Forjadora explique un resultado que cumple el encargo aunque su puntuación sea cero.

| Lectura | Contenido |
|---|---|
| [01 · Resumen y scorecard](01-executive-summary.md) | Decisión de producto, 15 dimensiones y confianza |
| [02 · Diseño visual](02-visual-design-audit.md) | Jerarquía, tipografía, densidad e identidad que conviene conservar |
| [03 · Experiencia de uso](03-user-experience-audit.md) | Diez perfiles, recorridos y comparación con otras herramientas |
| [04 · Sistema de diseño](04-design-system-audit.md) | Tokens, componentes, estados y coste de evolución |
| [05 · Responsive, accesibilidad e idiomas](05-responsive-accessibility-audit.md) | Matriz de tamaños, teclado, axe, Tinta/Mineral y cuatro idiomas |
| [06 · Rendimiento](06-performance-ux-audit.md) | Producción, Lighthouse, laboratorio de interacción y límites de campo |
| [07 · Inventario por vista](07-view-by-view-audit.md) | Las 24 plantillas del router, paneles del taller, estados y acceso |
| [08 · Propuestas y wireframes](08-innovation-opportunities.md) | Antes y después, prioridades y oportunidades futuras |
| [09 · Registro de hallazgos](09-prioritized-findings.md) | Evidencia, alcance, coste, dependencias y aceptación individual |
| [10 · Roadmap de decisión](10-implementation-roadmap.md) | Entregas independientes para 0.5.0 y posteriores |
| [Cuaderno de pruebas](evidence/README.md) | Capturas, medidas, condiciones y pasos para reproducir |

## Qué decidir hoy

**La línea base pública y la versión pendiente ya difieren.** La comprobación de cierre encontró nueve hallazgos cuyo caso principal ya tiene corrección en 0.4.67, disponible en el artefacto local. Producción seguía en 0.4.66. Para trabajo nuevo antes de 0.5.0 destacan tres P1: **DF-03**, explicar daños y potencia con teclado/toque; **DF-04**, recuperar altura útil en móvil; y **DF-11**, acortar y volver a medir el tiempo hasta el primer objeto localizado. Los nueve casos corregidos pasan a verificación de despliegue. [Contraprueba de 0.4.67](evidence/README.md#contraprueba-de-0467) · [Decisiones por fase](10-implementation-roadmap.md)

## Cómo leer la evidencia

- **Observado** significa que se reprodujo la interacción, respuesta HTTP, geometría o texto. **Código** significa que se inspeccionó el comportamiento, sin garantizar su ejecución en todas las combinaciones. Las propuestas indican por separado si son riesgos, hipótesis, preferencias u oportunidades futuras.
- Chromium 156.0.8078.4 en Windows, Playwright, Worker local con el `dist/client` existente que declara 0.4.66 y comprobaciones independientes contra producción. Contextos limpios, DPR 1 para geometría, datos públicos y borradores temporales. La matriz mide píxeles CSS. Los recorridos controlados filtran analítica, publicidad y escrituras de cuenta. Lighthouse se ejecutó aparte.
- Las capturas de producción muestran el arte servido por el CDN. En capturas locales algunas imágenes entraron tarde. La calidad del arte se juzga con los recursos visibles. El portal de error y los datos de ejemplo de documentación histórica no sustituyen estados reales.
- Se inspeccionaron los módulos privados y sus entradas anónimas. Autenticación real, acciones de propietario, entrega de correos, privilegios administrativos, lectores de pantalla físicos, Safari/iOS, teclado virtual real y percentiles de usuarios quedan sin validar. Los diez perfiles son escenarios de análisis, sin entrevistas ni tasas de abandono inferidas.
- El checkout compartido recibió trabajo paralelo durante la auditoría. Las referencias corresponden al punto de partida y al producto servido. Esta carpeta contiene la documentación y sus pruebas. Los precedentes de diseño se pueden consultar en [el estudio 0.4](../../design-v0.4/README.md) y [el diagnóstico de comunidad](../../community-0.5/01-auditoria.md).
