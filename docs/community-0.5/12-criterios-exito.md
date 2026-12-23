# 12 · Criterios de éxito y aceptación

## 1. Línea base

Hoy solo tenemos los totales del 2026-12-22 ([01](01-auditoria.md#1-cifras-verificadas)). Las metas en número absoluto (WAU útil, retención) **se fijan cuando el panel tenga 3 semanas de datos** (salida de la Fase 1). Antes de eso, estas cifras inventadas no tendrían base. Lo que sí se fija ahora son los umbrales de los pilotos y los criterios de aceptación técnicos.

## 2. Umbrales de decisión (fijados antes de medir)

| Decisión | Umbral para seguir | Si no se alcanza |
|---|---|---|
| Construir Arena v1 (C2.3) | ≥ 15 inscripciones válidas de ≥ 10 cuentas distintas en 2 de los 3 pilotos | Revisar el formato (premio, dificultad, canal) y repetir un piloto. Si tampoco lo alcanza, se aparca |
| Construir Requests v1 (C2.6) | ≥ 10 solicitudes orgánicas en un mes y ≥ 50 % con respuesta de otra persona en 72 h | Se queda en etiqueta + comentarios |
| Reputación (C4.5) | ≥ 200 WAU útiles sostenidos 4 semanas | Solo premios puntuales |
| Bot de Discord con comandos (C3.3, parte 2) | Los webhooks del desafío y del parche llevan tráfico medible (`source=discord`) | Solo webhooks |
| Páginas de parche como SEO | Impresiones en Search Console a las 6 semanas del primer parche publicado | Se mantienen para los usuarios y no se amplían |

## 3. Qué se considera éxito de 0.5.0 (a las 8 semanas del lanzamiento, frente a la línea base de la Fase 1)

Son hipótesis que se confirmarán o ajustarán con la línea base:

- **WAU útil** en crecimiento sostenido 4 semanas seguidas, separado por idioma.
- **Conversión de la Forjadora** (`forge_result_save` / `forge_finish`) por encima de la línea base.
- **Retención D7** de las cuentas nuevas por encima de la línea base.
- **Interacciones entre cuentas distintas** por semana claramente por encima del ritmo histórico (7 likes y 13 comentarios en 4 meses).
- Al menos un canal de adquisición nuevo con tráfico medible y no de marca (Discord, Reddit o creadores).

No cuentan como éxito: más pantallas, más versiones, una puntuación de Lighthouse, ni visitas sin acción útil.

## 4. Criterios de aceptación por entrega (todas)

Una entrega solo está **completada** si:

1. Está conectada al backend real en producción. No vale si solo existe la interfaz o si usa datos simulados.
2. `pnpm build` sin errores de TypeScript ni avisos de Vite; ESLint sin errores.
3. Tests relevantes en verde: unitarios, SQL/RLS de sus migraciones, e2e de su flujo y axe de sus páginas.
4. Sin regresiones: suite completa, presupuestos de bundle y Lighthouse. Si toca el motor: golden y banco sin ningún encargo peor.
5. Los 4 idiomas completos, sin claves crudas ni texto fijo en el código.
6. Validada en 390×844 y 1366×900, en Tinta y Mineral.
7. Sin pérdida de datos: migraciones aditivas, rellenos idempotentes y recuentos comprobados.
8. Sin hallazgos de seguridad nuevos conocidos: RLS probada en positivo y negativo, límites de frecuencia, entradas acotadas.
9. Documentación actualizada: `docs/DATABASE.md` si hay migración, ROADMAP, los dos changelogs (`feat`/`fix`) y este paquete si cambia el diseño.
10. Su evento de medición existe y aparece en el panel. Una función que no se puede medir no está terminada.

## 5. Criterios por fase

| Fase | Sale cuando… |
|---|---|
| 1 | El panel funciona con 3 semanas de datos; los pilotos tienen resultado documentado; el aviso de parche se ha visto en producción con un parche real; las métricas base están fijadas en este documento |
| 2 | Paridad sin diferencias en el conjunto de prueba; al menos un desafío de Arena v1 cerrado con clasificación verificada y premios entregados (si pasó el umbral); avisos de parche enviados en un parche real |
| 3 | Al menos un creador verificado con colección pública indexada; importación por texto con ≥ 90 % de reconocimiento en el conjunto de prueba; anuncios de Discord en marcha |
| 5 (0.5.0) | Todo lo anterior + la auditoría integral de la Fase 5 sin bloqueantes + el usuario aprueba y hace el PR a `main` |
