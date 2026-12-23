# 11 · Riesgos y dependencias

## Riesgos

| # | Riesgo | Prob. | Impacto | Mitigación | Señal temprana |
|---|---|---|---|---|---|
| R1 | **Arranque en frío**: funciones sociales sin gente (hoy hay 7 likes en total) | Alta | Alto | Pilotos sin código con umbrales; funciones que sirven con un solo usuario primero; ocultar las secciones vacías | Pilotos por debajo del umbral |
| R2 | **La Forjadora vuelve trivial la Arena**: todos llegan al mismo resultado | Alta | Alto | Categoría Libre con encargos difíciles para la Forjadora y su puntuación de referencia publicada; categoría Artesano; desempate declarado | Más del 50 % de las inscripciones empatadas en el primer puesto |
| R3 | **Puntuaciones discutibles** por diferencias entre motor y planificador o por reglas mal modeladas (O/Y, Ébano, condiciones con stats de combate) | Media | Alto | C2.1 antes de cualquier clasificación oficial; `flagged` cuando hay discrepancia; reglas no confirmadas en el juego excluidas de los desafíos | Inscripciones `flagged` |
| R4 | **Abuso**: cuentas múltiples, spam, inflar likes, automatizar inscripciones | Media | Medio | Cuenta confirmada de 24 h o más; límites por RPC; una inscripción por cuenta; los premios son cosméticos sin valor de intercambio; revisión manual del podio | Picos de altas en torno a un desafío |
| R5 | **Privacidad y RGPD** (Francia): la analítica nueva y los campos de perfil hoy públicos | Media | Alto | Mínimo dato, consentimiento existente, purga a 90 días, Política actualizada antes de desplegar, C1.6 | Quejas o solicitudes de acceso |
| R6 | **Plan gratuito**: 10 ms de CPU, 100.000 peticiones al día por cuenta, 20.000 archivos, 500 MB de base, 200 conexiones Realtime | Baja hoy | Alto si se crece | Cálculo en el navegador y en Actions; páginas estáticas; `usage-watch.yml`; agregados en lugar de filas en bruto | Avisos de `usage-watch` |
| R7 | **Carga de moderación y operación** con un solo mantenedor | Alta | Medio | Desafíos con calendario fijo; embajadores moderadores; herramientas de administración antes de abrir funciones con texto libre | Reportes sin revisar más de 72 h |
| R8 | **Términos de Ankama**: datos extraídos del cliente (dofusdude), arte del juego, precios | Baja-media | Alto | No automatizar el cliente; precios solo manuales; mención de no afiliación; no vender nada | Comunicación de Ankama |
| R9 | **Dependencia de dofusdude** para los datos (M162: beta pendiente) | Media | Alto | `public/data` versionado en git; diferencias antes de cambiar de fuente; Arena fijada a `data_commit` | Fallos de `update-data.yml` |
| R10 | **Varios agentes en paralelo** sobre `dev`, con las reglas de versión y archivos de otra sesión sin commitear | Media | Medio | Regla main + 1 (`docs/VERSIONING.md`); commits pequeños; nunca tocar trabajo ajeno sin commitear | Conflictos o versiones por encima de main + 1 |
| R11 | **Migraciones no aplicadas** en la base alojada que desalinean el código | Media | Medio | C0.3 primero; lecturas tolerantes a columnas ausentes; registrar las aplicadas en el ROADMAP | Errores 400/404 de PostgREST en producción |
| R12 | **Diseño con aspecto genérico** en las pantallas nuevas | Media | Medio | Solo componentes 0.4; lista «nada aislop»; revisión del usuario en vivo | Rechazo en la revisión |
| R13 | **Medición insuficiente** (poco volumen, consentimiento denegado): conclusiones falsas | Alta | Medio | Ventanas de 4 semanas; separar cuentas y anónimos; no concluir con un antes/después | Intervalos que se solapan |
| R14 | **Discord**: cambios de API o cuota compartida con el sitio | Baja | Bajo | Worker aparte; webhooks primero; `usage-watch` | Errores del bot |

## Dependencias

### Del usuario (bloqueantes)
1. Aprobar el plan y las decisiones del [README](README.md#decisiones-que-necesito).
2. Aplicar en la base alojada las migraciones pendientes (M158, origen de builds y `game_classes`) y después las nuevas.
3. Autorizar y realizar las publicaciones externas: JOL, Reddit, Discord y contacto con creadores.
4. Decidir el flujo móvil de primera visita (M151) y las páginas de objeto (M180 / M148 etapa 5).
5. Revisar el texto actualizado de la Política de privacidad.
6. Opcional: activar Cloudflare Web Analytics en el panel.

### Técnicas
- C1.1 → C1.2, C1.4 y C1.5 (los eventos y agregados alimentan el panel, la tendencia y el embudo).
- C1.3 → C2.4 (las diferencias de parche hacen falta para notificar).
- C2.1 → C2.2 → C2.3 (paridad → puntuación exportada → Arena).
- C1.7 (pilotos) → C2.3 y C2.6 (solo se construyen si superan el umbral).
- C1.4 (agregados) → C3.1 (estadísticas del creador).
- C2.3 + C1.3 → C3.3 (el bot necesita desafíos y parches de los que hablar).
- Secretos de CI ya existentes: `SUPABASE_DB_URL` (verificador y avisos de parche) y `DISCORD_WEBHOOK_URL` (anuncios).

### Con el trabajo en curso del ROADMAP
- **M193 / forge-next:** la paridad (C2.1) toca la misma zona que los arreglos de legalidad de M193. Hay que coordinarse para no duplicar ni chocar; los cambios del motor siguen en `forge-next` si alteran la búsqueda.
- **M175–M184 (SEO):** las páginas nuevas se integran en ese plan, no en uno paralelo.
- **M171/M172 (changelog en 4 idiomas y orientado al usuario):** convendría tenerlos antes del lanzamiento de 0.5.0.
- **M154 (auditoría de seguridad run-2):** cerrar P0–P1 antes de abrir funciones con texto libre (Requests).
