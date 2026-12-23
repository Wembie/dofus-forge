# Community Update 0.5.0: Fase 0 (auditoría y plan)

**Fecha:** 2026-12-22 · **Estado:** propuesta pendiente de aprobación. No se ha implementado nada ni se ha tocado la base de datos. Es el punto de partida del encargo «Product Growth & Community Update v0.5.0».

## Resumen

**Cifras verificadas hoy** (RPC pública de Explorar y lecturas anónimas):

| Indicador | Valor |
|---|---|
| Cuentas creadas | 74 |
| Cuentas con sesión en los últimos 7 días | 25 |
| Builds (públicas) | 125 (63) |
| Forjas iniciadas / completadas | 2.045 / 1.224 |
| Likes / comentarios / follows en toda la historia | 7 / 13 / 7 |
| Remixes entre las builds públicas | 4 |

Las altas crecen: 8 en octubre, 29 en noviembre y 36 en diciembre hasta el día 22.

**Conclusiones:**

1. **El cuello de botella es la adquisición y la vuelta, no la falta de funciones.** La capa social (likes, valoraciones, comentarios, follows, colecciones, notificaciones, rachas, eventos, rangos) ya existe y casi no se usa. Añadir más superficies sociales antes de tener gente produce salas vacías.
2. **Lo que funciona es la Forjadora**, con 16 forjas completadas por cada build creada, **y el tráfico orgánico**. El paso de forja a build guardada es la palanca de activación más directa, y hoy no se mide.
3. **No podemos medir.** No hay registro de eventos, el DAU y la retención no se pueden calcular, y GA4 está denegado por defecto en el EEE, donde está Francia, nuestro primer mercado. Medir es lo primero.
4. **Huecos reales en el ecosistema:**
   - ningún concurso recurrente de builds (el de JOL es de skins);
   - ningún bot de Discord para builds (KaellyBot está obsoleto);
   - nadie avisa cuando un parche afecta a tus builds;
   - la comunidad hispanohablante está desatendida.

   El espacio de «planner con comunidad» y el de «optimizador» ya los ocupan DofusRoom, Dofus Fashionista, Dofus Builds y Enklume.

## Cambios de dirección respecto al encargo

| Encargo | Propuesta | Evidencia |
|---|---|---|
| Arena con verificación con autoridad en Fase 2 | **Piloto sin código** (2–3 desafíos con encargo `f1.` y builds no listadas) en Fase 1. Arena v1 solo si supera un umbral, y tras la **paridad motor ↔ planificador** | Demanda no demostrada; M193 documenta diferencias Rust/TS y reglas O/Y abiertas; si la Forjadora está permitida, todos llegan al mismo resultado |
| Patch Intelligence en Fase 4 | **Sube a Fase 1** | `update-data.yml` y `class-patch.ts` ya existen; coste casi nulo; sirve con un solo usuario; ningún competidor lo ofrece |
| Requests como sistema completo | Propuestas = builds (remix); piloto con etiqueta primero | Un mercado necesita oferta y demanda; hoy 13 comentarios en total |
| Reputación con 6 niveles | **Aplazada** hasta 200 WAU útiles; se reconoce con premios concretos | Con 7 likes, 2–3 cuentas dominarían cualquier fórmula |
| Forge Market | Fuera de 0.5.0 salvo **«objetos que ya tengo»** | No hay fuente de precios autorizada; solo los manuales respetan los términos de Ankama; optimizar por presupuesto exige un modelo nuevo en Rust |
| Importar de otras plataformas | **Importador por texto** + JSON propio (M39) | Ningún formato externo verificado ni con permiso; DofusLab no tiene licencia |
| Comparaciones con otros optimizadores en marketing | Solo Forjadora frente a builds hechas a mano, reproducibles | Política del repo de no nombrar la referencia externa; afirmaciones sin protocolo |
| Bot de Discord | Webhooks primero; bot en un Worker aparte en Fase 3 | La cuota de Workers es por cuenta; el sitio no debe depender del bot |

## Matriz de priorización (RICE)

- **Alcance:** 1–10, relativo a la base de usuarios.
- **Impacto:** 0,5 / 1 / 2 / 3.
- **Confianza:** %.
- **Esfuerzo:** semanas-persona.
- **Puntuación** = A × I × C / E.

Son estimaciones del autor de este plan, no medidas. Se recalculan con el panel.

| Iniciativa | A | I | C | E | Puntuación | Fase |
|---|---:|---:|---:|---:|---:|---|
| Analítica propia + panel (C1.1–C1.2) | 10 | 2 | 90 % | 2 | **9,0** | 1 |
| Piloto de Arena sin código (C1.7) | 4 | 2 | 50 % | 0,5 | **8,0** | 1 |
| Patch Intelligence v1 (C1.3) | 7 | 2 | 70 % | 1,5 | **6,5** | 1 |
| Webhooks de Discord (C3.3, parte 1) | 3 | 1 | 50 % | 0,25 | **6,0** | 1–3 |
| Privacidad de perfiles + límites de frecuencia (C1.6) | 10 | 0,5 | 90 % | 1 | **4,5** | 1 |
| Activación forja → guardar (C1.5) | 8 | 2 | 50 % | 2 | **4,0** | 1 |
| Avisos de parche al autor (C2.4) | 4 | 2 | 60 % | 1,5 | **3,2** | 2 |
| Explorar v2 (C1.4) | 6 | 1 | 60 % | 1,5 | **2,4** | 1 |
| Importación por texto + JSON (C3.2) | 5 | 1 | 50 % | 1,5 | **1,7** | 3 |
| «Objetos que ya tengo» (C4.1) | 4 | 1 | 60 % | 1,5 | **1,6** | 4 |
| Creadores (C3.1) | 3 | 1 | 50 % | 1,5 | **1,0** | 3 |
| Arena v1 con paridad (C2.1–C2.3) | 4 | 3 | 40 % | 6 | **0,8** | 2, condicionada |
| Bot de Discord con comandos | 3 | 1 | 40 % | 2 | 0,6 | 3, condicionado |
| Requests v1 (C2.6) | 2 | 2 | 25 % | 3 | 0,3 | 2, condicionado |
| Personajes (C4.2) | 3 | 1 | 40 % | 4 | 0,3 | 4 |
| Precios manuales (C4.3) | 2 | 1 | 30 % | 2 | 0,3 | 4 |
| Optimización por presupuesto (C4.4) | 3 | 2 | 20 % | 8 | 0,15 | 4, solo estudio |
| Reputación (C4.5) | 2 | 0,5 | 30 % | 2 | 0,15 | 4, condicionada |
| Multicuenta (C4.6) | 2 | 1 | 20 % | 8 | 0,05 | estudio |

Arena v1 puntúa bajo porque hoy su confianza es baja. Si el piloto pasa el umbral, la confianza sube al 70 % (puntuación 1,4) y entra en la Fase 2 como motor de contenido recurrente. La paridad (C2.1) además corrige reglas de la Forjadora, así que tiene valor aunque no haya Arena.

## Documentos

1. [Auditoría del producto](01-auditoria.md): cifras verificadas, qué existe, qué falta, deuda técnica.
2. [Competidores](02-competidores.md): ecosistema, huecos, comunidades, marco legal.
3. [Estrategia de crecimiento y comunidad](03-estrategia-crecimiento-comunidad.md): evaluación de cada propuesta (qué existe, qué se reutiliza, qué falta, impacto, complejidad, riesgos, dependencias, métricas, MVP, ampliaciones).
4. [Roadmap priorizado](04-roadmap.md).
5. [Arquitectura](05-arquitectura.md): verificador de Arena, analítica, parches, Discord, coste en el plan gratuito.
6. [Modelo de datos y migraciones previstas](06-modelo-datos.md).
7. [UX/UI](07-ux-ui.md).
8. [Analítica](08-analitica.md): eventos, definiciones, panel.
9. [Marketing](09-marketing.md): mercados, pilares, guiones, calendario de 30/60/90 días, creadores, lanzamiento.
10. [Plan de pruebas](10-plan-pruebas.md).
11. [Riesgos y dependencias](11-riesgos-dependencias.md).
12. [Criterios de éxito y aceptación](12-criterios-exito.md).

## Decisiones que necesito

1. **Aprobar el reorden** de fases y los umbrales de los pilotos.
2. **Analítica propia en Supabase:** sin IP guardada ni cookies nuevas, detalle borrado a 90 días y anónimos sin consentimiento solo en agregados. Supone **actualizar la Política de privacidad**. Opcional: activar Cloudflare Web Analytics en el panel.
3. **Privacidad de perfiles:** hoy cualquiera puede leer `last_active_date` y `settings` de cualquier perfil. ¿Lo cierro en la Fase 1 (C1.6)?
4. **Base alojada:** aplicar las migraciones pendientes (purga M158, origen de builds, `game_classes`) antes de las nuevas. Solo lo puedes hacer tú.
5. **Pilotos:** ¿publicas tú los desafíos en tu Discord y en r/Dofus? Ningún agente publica nada.
6. **Pendientes que afectan al plan:** flujo móvil de primera visita (M151) y páginas de objeto (M180), por el límite de 20.000 archivos.
