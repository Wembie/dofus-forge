# Taller beta local

Entorno de trabajo para preparar las novedades de Dofus antes de incorporarlas al producto. Se ejecuta en un servidor propio, limitado a `127.0.0.1`. No añade `/beta` a las rutas del sitio desplegado ni modifica el catálogo oficial.

Esta revisión local no incrementa la versión pública de la aplicación ni su changelog, por decisión del usuario del 3 de diciembre de 2026. Su trazabilidad queda en los commits del taller, este documento y las versiones de los datos y del cliente.

## Arrancar

Desde la raíz del repositorio:

```sh
pnpm fetch-beta
pnpm dev:beta
```

Abrir **http://127.0.0.1:5188/beta**. Los datos ya están descargados en esta máquina; basta con el segundo comando para volver a trabajar.

`pnpm fetch-beta --force` vuelve a descargar todos los datos aunque el número de versión no cambie. Reiniciar el servidor después de actualizar: la versión mostrada se fija al arrancar Vite.

`dev:beta` compila automáticamente el optimizador local con `wasm-pack` desde `tools/beta/rust-optimizer` si falta o si cambiaron sus fuentes Rust o sus módulos estables compartidos; requiere las herramientas Rust/WASM habituales del proyecto. `pnpm build:beta` hace esa comprobación por separado. El binario queda en `tools/beta/data/wasm/`: el WASM público no se reemplaza.

## Separación

- `tools/beta/data/` contiene los snapshots beta, está ignorado por Git y queda fuera de `public/` y del build de producción. Los scripts habituales conservan su destino y canal oficial; solo `--beta` escribe aquí.
- El servidor local sirve esos snapshots desde `/data/`. Reutiliza arte estático, CSS, componentes de catálogo y primitivas de cálculo estables, sin modificarlos para añadir reglas beta.
- La Forjadora experimental tiene fuentes propias: `forge/useForge.ts`, `forge/OptimizerModal.tsx` y `rust-optimizer/src/{forge,optimizer_types}.rs` dentro de este directorio. El store base está en `baseBuildStore.ts` y el panel de hechizos en `SpellsPanel.tsx`. Las fuentes equivalentes de `src/` y del crate raíz `rust-optimizer/` se restauraron al contenido anterior a la beta (`d53da0bf`); no contienen los hooks ni las reglas experimentales.
- El crate beta compila de forma independiente, con su propio manifiesto, lockfile y directorio de artefactos. Solo lee los módulos estables `characteristics`, `stat_map`, `stats` y `types` del crate oficial. Sus extensiones de catálogo y búsqueda no forman parte del motor que compila producción.
- Los alias beta pertenecen exclusivamente a `tools/beta/vite.config.ts`; el Vite habitual no importa este directorio. Los tests de aislamiento revisan las dependencias de `src/`, la configuración y la separación de los motores.
- El taller tiene una instancia propia del store de la build. Las conversiones viven en `tools/beta/`; no se añaden a los snapshots públicos.
- La configuración no expone variables `VITE_*`. Supabase se sustituye por un adaptador que rechaza las operaciones, y la política del navegador permite conexiones de datos únicamente al servidor local. Las imágenes de objetos y runas se leen del CDN beta.
- No monta autenticación, publicaciones, perfiles, analítica ni rutas de comunidad. El borrador y el historial son locales al origen `http://127.0.0.1:5188`, con la clave `dofus-forge:beta-lab:v1`.
- Exportar/importar genera archivos JSON con formato `dofus-forge-beta`, la versión de los datos, la build y las Dracorunas. No son enlaces de builds públicas.
- Una sincronización fallida deja `.sync-in-progress`: el servidor rechaza esos datos hasta completar `pnpm fetch-beta`. También comprueba que catálogo, hechizos, pasivos e informe correspondan a la misma versión.

## Disponible

- Catálogo completo de equipo, sets, consumibles y monturas del canal beta. Constructor, condiciones y bonus de sets sobre la implementación local y las primitivas estables compartidas.
- Nombres, descripciones, hechizos e iconos de las 20 clases de los datos actuales, incluidos los 44 hechizos de Bellaphone, llamada Belíade en español, y sus seis definitivos de linaje para pruebas manuales. Sus retratos oficiales se extraen del archivo de cabezas beta.
- Las clases se descubren con el mismo generador que el canal oficial, con catálogo e imágenes propios en `data/`; no hay que añadir Bellaphone manualmente al selector ni repetir listas de IDs. `pnpm check:classes --beta` comprueba nombres, hechizos, retratos y versión. [Arquitectura y límites de la automatización](../../docs/CLASS_CATALOG.md).
- Escenarios de Belaura: linaje, tamaño (1–4), enemigos presentes, posición del objetivo, estados y daño al lanzar o al final del turno. El elemento se elige expresamente para las acciones de «mejor elemento». Se filtran los criterios reales de tamaño y cantidad de enemigos; las ramas de daño y crítico no se suman entre sí. Los daños basados en porcentajes de vida y las curas quedan fuera de esta vista calculada. Los bonus propios directos de aura se pueden aplicar a la vista de hechizos; no se incluyen en la búsqueda de la Forjadora. Escenario guardado en borrador, historial y JSON.
- Pasivos regenerados desde el release beta. Se aprovechan los controles del motor existente; esto no convierte automáticamente todos los efectos nuevos en mecánicas implementadas.
- Forjamagia habitual, características, hechizos y Forjadora sobre el catálogo beta. La búsqueda permite elegir las familias de Dracorunas autorizadas, muestra las conversiones elegidas y las carga junto con su forjamagia de origen. Ébano se habilita expresamente por sus reglas todavía provisionales. Las piezas conservadas incluyen su conversión y sus runas previas una sola vez.
- El motor busca variantes de catálogo manteniendo la identidad original para vetos, objetos fijados y restricciones de anillos de set. Los bonus y pasivos conservan esa identidad. Las runas de trascendencia y los exos pro se prueban antes de convertir; la conversión no concede forjamagias que el objeto original no aceptaba.
- Límites de PA, PM, Alcance e Invocaciones por equipo y por el bonus activo de set: se toma el menor máximo, sin sumar los límites. Se aplican a la ficha, los pasivos y la puntuación y resultados de la Forjadora; se conservan los totales brutos. Este comportamiento se activa solo en el taller.
- Laboratorio de las seis Dracorunas: vista de antes/después con la forjamagia previa, aplicación por espacio, totales y daño de hechizos recalculados, bloqueo de nuevas forjamagias, retirada reversible y dos anillos independientes. Se conservan los bonus de sets y los ataques base del arma.
- Deshacer, rehacer, borrador automático, exportación e importación de pruebas, y los cuatro idiomas.
- Informe de objetos/sets añadidos, modificados y ausentes, además de nuevos efectos sin mapear. La referencia es el snapshot oficial **guardado en el repositorio**, que puede ir por detrás del API oficial actual. Los cosméticos y objetos de pruebas también aparecen en el informe y no se presentan como equipables por ese hecho.

En la primera sincronización, el proveedor entregaba beta `3.8.2.3`; el catálogo oficial del repositorio era `3.7.12.12`: 4.147 objetos, 959 sets, 52 objetos añadidos, 222 modificados y 19 sets añadidos. Son diferencias entre esos snapshots, no una lista oficial del parche 3.8. El taller sigue la versión disponible del API y no fija el `3.8.2.8` que se había mencionado inicialmente.

## Mantenimiento del aislamiento

Las reglas nuevas se desarrollan en este directorio. Las copias locales de la Forjadora, el store y el panel de hechizos siguen aisladas; su unificación por canal queda pendiente de una entrega posterior con regresiones de producción. La promoción de una regla beta requiere revisión y un PR: fusionar las herramientas no la habilita en el producto. El motor oficial no incorpora estas reglas. El único ajuste compartido de presentación permite pasar fuentes adicionales al selector de pasivos; sin ese parámetro conserva su comportamiento anterior.

## Cómo probar las Dracorunas

1. En **Equipo**, elige una clase y equipa una pieza. Termina su forjamagia normal, exótica o de trascendencia antes de convertirla.
2. Abre la **Forjamagia** de esa pieza desde su ficha o enfocándola y pulsando **R**. Dentro del editor están las pestañas **Normales · Trascendencia · Dracorunas**. Los dos anillos se gestionan por separado. Las seis runas se muestran con sus iconos oficiales, guardados localmente durante la sincronización.
3. Escoge la runa. Las cuatro elementales fijan el destino; elige el origen. Marfil permite elegir origen y destino, incluyendo neutro, y convierte juntas las resistencias fijas y porcentuales. Ébano calcula Potencia y Daños por separado.
4. Revisa las líneas modificadas en **Antes / Después**. El desplegable inferior conserva visibles las líneas que no cambian. La vista previa incluye las runas anteriores y no convierte los bonus de set ni los golpes del arma.
5. Pulsa **Aplicar**. La ficha y los hechizos se recalculan, aparece el nombre de la runa aplicada y quedan bloqueadas las nuevas modificaciones de estadísticas. No se puede sustituir directamente por otra Dracoruna.
6. Al aplicar, las pestañas Normales y Trascendencia quedan bloqueadas y el editor abre directamente en Dracorunas. Puedes **retirar** la conversión para recuperar la pieza y sus runas anteriores, o cerrar el editor y usar **Deshacer / Rehacer**. Esta reversibilidad pertenece al simulador; no afirma que se pueda retirar una Dracoruna en el juego. Los controles de conversión del golpe neutro siguen disponibles en la pestaña Dracorunas del arma.

La interfaz explica si falta una línea de origen, si el destino ya está presente —también como malus— o si el juego marca **Dracoruna imposible**. Un destino añadido únicamente por forjamagia continúa bloqueado de forma conservadora y se identifica como caso pendiente de prueba en el juego.

**Excepción del arma:** abre su ficha o editor de runas después de aplicar una Dracoruna. Todavía puedes convertir el elemento de sus golpes neutros y elegir 85/68/50 %. Las estadísticas del objeto siguen bloqueadas.

**Forjadora:** marca las familias de Dracorunas autorizadas antes de buscar. Ébano requiere activación expresa. Al cargar un resultado se conserva la identidad original del objeto y su forjamagia anterior a la conversión. Exportar genera un JSON de pruebas beta; no publica una build.

## Contraste con el cliente instalado — 2026-12-03

```sh
python tools/beta/audit-client.py
# Otra instalación:
python tools/beta/audit-client.py --client "RUTA/AL/Dofus-beta"
```

Requiere Python con UnityPy, que ya está disponible en el PC de trabajo. El script lee los bundles Unity sin ejecutar ni modificar el juego y escribe `data/client-audit.json`, ignorado por Git. Registra versión, hashes SHA-256, efectos de las seis runas, sets primordiales y Dofus de la Fuente. No guarda rutas personales en el informe.

La instalación leída es **3.8.5.9** (compilación del 30 de noviembre); el snapshot API sincronizado el 3 de diciembre es **3.8.7.16**. La API cambió durante la revisión y se volvió a sincronizar el conjunto completo. No se presenta el cliente anterior como validación de la versión nueva.

| Caso | Evidencia y estado |
| --- | --- |
| Cuatro conversiones ofensivas | Acciones 4081 con destinos tierra/fuego/agua/aire en el cliente; ejemplos, malus y bloqueo cubiertos por pruebas locales. |
| Marfil | Acción 4082; resistencias fijas y % se convierten juntas. Casos neutros y malus cubiertos por pruebas. |
| Ébano | Acción 4083 con valor 70 en el cliente y ejemplos aportados del devblog: mayor línea positiva y penalizaciones conservadas. Los casos límite indicados abajo siguen abiertos. |
| Bloqueo de forjamagia | Acción 4180 y descripciones de las seis runas. Store, UI e importaciones comprueban la conversión. La excepción del golpe neutro sigue disponible. |
| Dracoruna imposible | Restricción presente en 11 objetos del snapshot API nuevo; bloqueada en la vista previa, al aplicar y en las variantes de la Forjadora. No aparecía en la pieza Boreal del cliente anterior. |
| Sets primordiales | Dos piezas conceden las estadísticas y pasivos del Dofus asociado sin acumularlos con ese Dofus. Tiama pasa de duplicar 10 → 20 % crítico a conservar 10 % (corregido 2026-12-03: el dato real del snapshot es 10 %, no el 30 % citado antes). Se mantiene el PA adicional de tres piezas. Regresiones JS, Rust y navegador. |
| Turquesa | El rango interno 1 registra el disparador y el rango 2 contiene el efecto acumulable hasta diez veces. El generador beta prioriza ese segundo efecto; el generador oficial conserva su selección. |
| Pirólisis | Los datos nuevos corrigen la contradicción del rango 1 y cambian sus daños. Se conservan los valores publicados; el aviso solo aparece si existe una contradicción en los datos cargados. |

Estas comprobaciones distinguen datos del cliente, reglas descritas por Ankama y resultados de nuestro simulador. No sustituyen una prueba dentro del juego para los comportamientos ejecutados por el servidor.

### Casos preparados para comprobar dentro del juego

Registrar el número de versión del cliente, el ID y el jet real de la pieza, la forjamagia previa, la Dracoruna elegida y una captura del resultado. Estos casos están preparados, pero **no ejecutados en el juego** durante esta revisión:

| Prueba | Resultado actual del taller / dato que falta observar |
| --- | --- |
| Ébano con 81 Fuerza y 13 daños tierra | 56 Potencia y 9 Daños. Comprobar el redondeo por separado para características y daños. |
| Ébano con 100 Fuerza, 50 Suerte y 20 Potencia previa | 90 Potencia. Comprobar la suma con la línea preexistente. |
| Ébano con 13 daños tierra, 30 daños neutros y 5 Daños previos | 12 Daños y 30 daños neutros conservados. Comprobar el tratamiento del neutro y de Daños preexistentes. |
| Conversión tierra → aire de una pieza con 100 Fuerza y un exo de 10 Agilidad | El taller lo bloquea y muestra el motivo pendiente. Observar si el juego permite el destino añadido únicamente por forjamagia y cómo combina los valores. |
| Conversión elemental de una pieza con malus y una runa de trascendencia previa | El taller convierte las líneas de origen con su signo y la forjamagia previa una sola vez. Contrastar el jet real de la pieza. |
| Arma con Dracoruna y golpes neutros | El taller permite convertir los golpes al 85/68/50 % y mantiene bloqueadas las estadísticas. Contrastar la excepción y el daño del golpe en el juego. |

El texto completo del anuncio de Ankama aportado por el usuario respalda las reglas generales y sus ejemplos; no resuelve por sí solo todos estos casos límite.

## Trabajo que sigue abierto

- Probar dentro del juego los casos límite de las Dracorunas: el cliente instalado y sus datos no permiten demostrar toda la lógica ejecutada por el servidor. Actualizar primero el cliente a la versión del snapshot que se vaya a contrastar.
- Ébano funciona como hipótesis visible: 70 % de la mayor línea positiva, redondeado hacia abajo, para Potencia y Daños; conserva penalizaciones y daño neutro, y suma sobre Potencia/Daños existentes. Redondeo, tratamiento del neutro y coexistencia con esas líneas requieren comprobación. Sus tests fijan la hipótesis del laboratorio, no demuestran que sea la regla final del juego.
- Completar Belíade: curas, escudos, desbloqueos de definitivos, transiciones de tamaño, costes dinámicos de PA y daño reactivo o de invocaciones no se simulan. Las etiquetas de curas son valores base; los definitivos muestran solo el ataque inicial. El selector de rango del definitivo es una prueba manual, no una validación del desbloqueo.
- Pirólisis se proyecta a partir de su hechizo activado 33319, con condiciones de tamaño explícitas. El aviso antiguo queda condicionado a la presencia de una contradicción real. Fuego Negro calcula cada evento de robo por separado; no es una simulación automática de sus turnos.
- Revisar los demás efectos nuevos detectados; los metadatos de presentación no representan por sí solos mecánicas pendientes.
- El Dofus de la Fuente (34577, todavía marcado `[!]` por el proveedor) ofrece mediante el motor compartido un control manual de +30 % de resistencias a los cinco elementos, desactivado por defecto y sujeto al límite de 50 %. Verificado contra los datos beta y en navegador. La condición de bajar del 50 % de vida, los dos turnos de duración y el uso único por combate se describen en el objeto; no hay un motor de turnos que los active automáticamente. Completar los demás efectos condicionales que no estén cubiertos por los controles disponibles.

El taller permite ir implementando y comprobando estas reglas sin habilitarlas en producción. El alcance completo de Dofus 3.8 sigue abierto hasta cerrar esas validaciones.

## Verificación

```sh
pnpm check:beta
cargo test --locked --manifest-path rust-optimizer/Cargo.toml --lib
cargo test --locked --manifest-path rust-optimizer/Cargo.toml --test forge_golden
cargo test --locked --manifest-path tools/beta/rust-optimizer/Cargo.toml --lib
pnpm test -- tools/beta src/store/__tests__/buildStore.test.ts src/store/__tests__/dataStore.test.ts scripts/__tests__/fetch-passives.test.ts
node tools/beta/check.mjs
node tools/beta/check-forge.mjs
node tools/beta/check-bellaphone.mjs
node tools/beta/check-dracorunes.mjs
```

Los cuatro últimos comandos necesitan el servidor beta arrancado. Cubren conversiones, deshacer/rehacer, recarga, exportación, hechizos de Belíade, cuatro idiomas, los cuatro paneles en móvil y ausencia de conexiones de datos externas; el segundo ejecuta el WASM real, busca una conversión sobre un objeto fijado, comprueba que cargarla reproduce los totales y la runa anterior, y confirma que el diálogo carga los módulos de Forjadora locales. El tercero contrasta ramas normales y críticas, veneno, seis definitivos, bonus propios y escenarios guardados sobre los datos beta reales. El cuarto abre la Forjamagia de cada pieza y prueba la pestaña Dracorunas, el bloqueo de las pestañas habituales y las seis Dracorunas con objetos del catálogo, aplicación/retirada, restricciones, controles de pasivos de Tiama/Turquesa, teclado, anchos de 320/390 px y axe WCAG A/AA sobre el diálogo completo; genera capturas en `temp/beta-dracorunes-*.png`. Los tests nativos conservan los golden del optimizador oficial. `pnpm build` verifica que el producto siga compilando por su circuito habitual.

## Fuentes

- [API DofusDude: canal beta del juego](https://api.dofusdu.de/dofus3beta/v1/meta/version).
- [Documentación del proveedor](https://github.com/dofusdude/api-docs/blob/main/openapi-3.0.yaml): `dofus3` y `dofus3beta` son canales del juego. Esto es independiente del beta del software doduapi mencionado en M162.
- [Releases de los datos beta](https://github.com/dofusdude/dofus3-beta/releases): hechizos, pasivos, localización y retratos.
- [Devblog de Ankama: equipos y Dracorunas](https://www.dofus.com/fr/mmorpg/actualites/devblog/billets/1772495-maj-3-8-equipements-dracorunes). El sitio bloqueó la lectura automática con HTTP 403 durante esta sesión; no se considera una verificación directa de los casos límite. Las seis descripciones localizadas del juego quedan descargadas en `data/{idioma}/dracorunes.json`.
