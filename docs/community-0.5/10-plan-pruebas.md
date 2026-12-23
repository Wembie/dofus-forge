# 10 · Plan de pruebas

Se apoya en lo que ya corre en CI: `pr-checks.yml`, `database.yml`, `performance.yml`, `optimizer-rust.yml`, `forge-bench.yml` y `codeql.yml`. No se añade otra herramienta de pruebas.

## 1. Por tipo

| Tipo | Herramienta existente | Qué se añade |
|---|---|---|
| Unitarias | Vitest (~143 archivos) | Normalización de eventos; decaimiento de tendencia; diferencias de parche; emparejamiento del importador por texto; reglas de Arena en el cliente |
| Integración | Vitest + Worker local | Prerender de `/patches/:version`, `/arena/:slug` y `/c/:id`; sitemap con las URLs nuevas y sin las privadas |
| Base de datos y RLS | `supabase/tests/database` (15 tests) + `database.yml` | Un archivo por migración: lectura y escritura permitidas y denegadas por rol (anon, autenticado, dueño, moderador, admin, servicio); triggers de protección; límites de frecuencia; inmutabilidad de las reglas |
| E2E | Playwright (2 specs) | Forja → guardar → publicar; aviso de parche → reforjar; inscripción en la Arena con estado pendiente; importación por texto |
| Accesibilidad | `e2e/a11y.spec.ts` (axe) | Las páginas nuevas añadidas a la lista |
| Rendimiento | Lighthouse 13 con presupuestos + `check-budget.mjs` + k6 | Las páginas nuevas en los presupuestos. El JS de Arena y Requests en chunks separados, sin coste en la entrada del planner |
| Responsive | Capturas por script | 390×844 y 1366×900, Tinta y Mineral |
| i18n | Auditoría de claves | Script que falla si una clave usada en `src/` falta en alguno de los 4 `translation.json` (hoy es un procedimiento manual) |
| Seguridad | CodeQL, zizmor, `pnpm audit`, skill de auditoría | Nueva pasada de auditoría sobre las tablas y RPC nuevas antes de 0.5.0 (run-3, M154) |
| Motor | `cargo test`, golden, banco A/B | C2.1 y C2.2: golden y banco **idénticos** (la búsqueda no cambia) |

## 2. Casos críticos por función

### Analítica
- Un evento fuera de la lista se rechaza; propiedades de más de 1 kB se rechazan.
- Pasado el límite de frecuencia se descarta y se cuenta como descartado.
- Sin consentimiento no se crea `session_id` (se comprueba en `sessionStorage`).
- La purga a 90 días borra el detalle y conserva los agregados.
- `admin_product_metrics` da error a cualquiera que no sea admin.

### Patch Intelligence
- Un objeto cuyo cambio es solo de texto no genera aviso.
- Un objeto retirado se muestra como retirado y la build lo marca.
- Una build saltada de 3.8.3 a 3.8.5 acumula los cambios de los dos parches.
- La consulta de builds afectadas usa el índice GIN (`explain`) y no recorre la tabla entera.
- Con el aviso desactivado en ajustes no se inserta notificación; se agrupa una por autor y parche.

### Arena
- **Reproducible:** el mismo snapshot da la misma puntuación en dos ejecuciones y en dos máquinas.
- **Inmutable:** cambiar `rules` en un desafío abierto falla; la puntuación de un desafío cerrado no cambia tras un parche (se verifica con `data_commit`).
- **Adversarial:**
  - enviar `score` o `status` desde el cliente no tiene efecto;
  - objeto inexistente, nivel superior, dos Dofus iguales, exos por encima del tope, condición incumplida, Dracoruna ilegal, snapshot de 25 kB;
  - 11 envíos en un día;
  - cuenta de menos de 24 h;
  - inscripción después del cierre.
- **Paridad:** una build en la que TS y Rust difieren queda `flagged`, nunca `verified`.
- **Desempate:** dos puntuaciones iguales se ordenan por el criterio secundario y después por `submitted_at`.
- **Premios:** se conceden una sola vez aunque el cierre se ejecute dos veces (idempotencia).

### Explorar
- Sin datos de tendencia, el orden por defecto cae en «Recientes».
- Las secciones con menos de 4 builds no se muestran.
- Las builds ocultas por moderación o privadas no aparecen en ninguna sección.

### Importación
- Nombres con y sin acentos y en los 5 idiomas; nombres ambiguos ofrecen opciones.
- Texto con HTML o scripts se muestra como texto plano. Entradas de más de 20 kB se rechazan.

### Privacidad (C1.6)
- Un anónimo ya no puede leer `last_active_date` ni `settings` de otro perfil.
- El perfil público sigue mostrando lo que mostraba (racha, etc.) a través de la RPC.

## 3. Compatibilidad con datos existentes

- Las 125 builds rellenan `item_ids` y `level` con la migración de datos; se comprueba que el recuento coincide.
- Los códigos `v1:` y `f1.` antiguos siguen abriendo igual (tests de `codec` y `forgeShare` sin cambios).
- Los clientes en caché con una versión anterior no fallan al recibir tipos de notificación nuevos.

## 4. Puertas por entrega

Las reglas de `CLAUDE.md`: `pnpm build` sin errores de TypeScript ni avisos de Vite, ESLint limpio, `pnpm test` y la suite SQL en verde, claves en los 4 idiomas y `git diff --cached --check` limpio. Si la entrega toca `rust-optimizer/`: `cargo test`, golden y banco A/B sin ningún encargo peor.
