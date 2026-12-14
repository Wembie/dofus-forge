# Catálogo de clases del juego

Parte de M170, revisada el 3 de diciembre de 2026. La clase se descubre en los datos del canal oficial; no se deduce de la lista del selector ni se añade a mano a varios archivos.

## Fuente y actualización

`scripts/fetch-spells.ts` lee `breeds.json`, las listas de hechizos y las traducciones del mismo release de DofusDude que usa el snapshot del juego. Genera `src/data/classes.generated.ts`, los nombres localizados y los ficheros de hechizos de cada clase. Una clase nueva deja de descartarse por no aparecer en un mapa de nombres ingleses.

El ID numérico de Ankama es la identidad estable. Una clase conocida conserva su slug y su orden aunque cambie su nombre; para una nueva se genera un slug seguro a partir de su nombre inglés. Si desaparece una clase conocida, faltan nombres/hechizos o aparecen identidades duplicadas, la actualización falla para revisión. No se sustituye silenciosamente un catálogo completo por otro incompleto.

`DOFUS_CLASSES`, el tipo `DofusClass`, la validación de snapshots/enlaces y `CLASS_DATA` usan el catálogo generado. Los consumidores del selector, filtros, vistas de builds y guías reutilizan esa lista. Las rutas de guías y el sitemap ya se generan desde los nombres localizados producidos por el mismo proceso.

```sh
pnpm fetch-data
pnpm fetch-spells
pnpm fetch-images
pnpm check:classes
```

La tarea horaria ejecuta ese circuito, comprueba nombres y hechizos en los cuatro idiomas, los retratos masculino/femenino y la coherencia de versiones, y guarda también el catálogo generado. Tras el despliegue de esos datos/código, la siguiente carga del sitio conoce la clase nueva. No modifica instantáneamente una pestaña que sigue ejecutando el bundle anterior.

## Presentación y capacidades

- Las clases actuales conservan sus retratos WebP, colores y orden. Los ajustes de `classData.ts` son presentación curada; una clase sin ajuste sigue apareciendo.
- `fetch-images` calcula los dos IDs de cabeza a partir del ID de raza y extrae los PNG oficiales. Una clase nueva usa esos PNG y presentación multielemental hasta contar con una decisión editorial propia.
- La disponibilidad de avatares se registra por separado de los retratos del selector: Belíade (raza 21) incorpora 14 fan arts revisados de los rostros 1–7 y conserva sus PNG oficiales en el selector. Las clases futuras solo se habilitan cuando hay arte y rutas autorizadas.
- No se fabrican siete retratos de perfil para una clase nueva: la colección de avatares y sus permisos solo incluyen arte realmente incorporado. Sus pruebas verifican la existencia de cada archivo y la lista del servidor.
- El render animado ya cae al retrato 2D si no encuentra el modelo de una raza. Los recursos animados nuevos siguen requiriendo extracción y revisión.
- Los hechizos entran por el analizador existente. Detectar una clase no equivale a implementar automáticamente sus estados, invocaciones, turnos o mecánicas nuevas. M170 continúa abierto para efectos/stats y para esa fidelidad del simulador.

## Publicación y migración inicial

Antes de habilitar la nueva automatización en producción, aplicar **una vez**:

`supabase/migrations/20261203000000_game_classes_catalog.sql`

La migración crea `game_classes`, conserva las 19 identidades históricas y reemplaza el `CHECK` fijo de `builds.class_slug` por una clave foránea. Los visitantes pueden leer el catálogo, pero no escribirlo. Los usuarios autenticados tampoco pueden añadir clases ni cambiar IDs. El esquema acumulado y `docs/DATABASE.md` incluyen el mismo cambio.

El generador del SQL es aditivo: inserta clases oficiales nuevas y conserva entradas antiguas; no borra clases usadas por builds históricas. El nombre y el ID de raza se validan antes de construir el SQL. El sincronizador rechaza el canal beta.

```sh
# Revisar el SQL; no abre conexión ni escribe en la base de datos.
pnpm sync-game-classes

# Uso de la automatización, con psql y DB_URL configurados.
pnpm sync-game-classes --apply
```

`update-data.yml` utiliza el secreto existente `SUPABASE_DB_URL` solo en el paso de sincronización y actualiza la lista de publicación antes de guardar la nueva entrega de datos. Si la migración inicial falta o la base de datos no responde, ese paso falla; no presenta una clase como lista para publicar mientras el servidor la rechaza. No ejecutar el workflow actualizado en producción antes de aplicar la migración inicial.

Esta revisión solo preparó la migración y la probó en PostgreSQL local desechable. No la aplicó a Supabase alojado.

## Beta y comprobaciones

La beta local genera `tools/beta/data/classes.generated.ts` y sus propias imágenes. Reutiliza el mismo descubrimiento y la misma presentación genérica; no escribe el catálogo oficial ni la lista de publicación. La clase beta ya no se añade manualmente a `tools/beta/classData.ts`.

```sh
pnpm check:classes --beta
pnpm test -- scripts/__tests__/classes.test.ts src/features/class-picker/classCatalog.test.tsx src/features/account/classAvatars.test.ts src/test/schema.test.ts
```

Pruebas incluidas: raza desconocida, nombre cambiado sin romper slugs, datos incompletos, colisiones, clase nueva en el selector, snapshot/enlace/restauración, rechazo de clases inventadas, retratos oficiales sin avatares ficticios y permisos del catálogo en `supabase/tests/database/game_classes.test.sql`. También se contrastaron los 19 registros oficiales con `breeds.json`/`en.json` del release `3.7.12.12`, y los 20 de beta con el release `3.8.7.16`, sin actualizar por ello el catálogo oficial a otra versión.
