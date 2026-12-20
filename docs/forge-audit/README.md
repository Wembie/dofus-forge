# Auditoría del motor de La Forjadora (2026-12-20)

Auditoría técnica del motor evolutivo de La Forjadora: React → Workers → Rust/WASM. Incluye línea base reproducible, perfilado, evaluación de técnicas y un plan por fases.

**Este documento no cambia el comportamiento del motor.** La instrumentación (`rust-optimizer/src/probe.rs`) solo existe con la feature `profile`, que ninguna build publicada activa. El motor instrumentado da los mismos resultados que el original (12/12 semillas idénticas, build por build). Todas las cifras salen de ejecuciones reales en este equipo. Lo que no se midió se indica.

## Resumen

- **El motor es correcto y estable.** Bench determinista completo (79 órdenes × 3 semillas, motor `3cadaa08`): 0 órdenes rotas, 0 peores contra la base guardada, 2 mejores. Lo que falla en estas órdenes es la rapidez y la constancia, no la legalidad.
- **Hasta la primera build válida, casi todo es preparación.** En un PC de escritorio con 4 workers, el motor está listo a **1,48 s** (p50: parse del catálogo 0,37 s + construcción 0,96 s por worker, en paralelo). La primera build que cumple todos los mínimos llega **0,3 s** después (p50 1,76 s; p95 5,1 s). Antes va además la expansión de Dracorunas: 1,35 s p50 medida en Node, no incluida en estos tiempos.
- **Ser competitivo tarda bastante más.** Estar a ≤1 % de la mejor build conocida toma **8,3 s** p50 y **23,6 s** p95. A los 30 s lo está el 59 % de las semillas, y tras el templado final el 69 %. En las 15 órdenes difíciles, pasar de 30 s a 60 s sube solo de 42 % a 49 %: la búsqueda se estanca, no le falta tiempo (coincide con M193).
- **El tiempo se va en evaluar.** Evaluar ocupa el 81 % de cada generación. Solo el bucle de colocación de runas se lleva el 39 %, y repartir los puntos de característica (dos veces por evaluación) otro 26,5 %. La caché sirve poco durante las generaciones (2,1 % de aciertos), mucho en el templado (36 %), y se vacía entera al llenarse.
- **La variación es casi ciega.** Solo el 3,3 % de los hijos mejora a su padre. La mutación puntual sortea uniforme entre ~17 500 objetos por ranura. El 70 % de las evaluaciones cae en builds que no cumplen algún mínimo, pero los operadores dirigidos al déficit solo existen en el templado. En 45 de 79 órdenes, la mejor build de la generación 0 no cumple los mínimos.
- **Mejoras que dan exactamente los mismos resultados:**
  - Caché del informe: `report()` cuesta ~17 % de una generación y el 61 % de eso es clonar `set_data`.
  - SIMD128: resultados idénticos en 10/10 órdenes, 1,7–13,7 % más rápido (mediana 4,1 %).
  - Construcción de objetos: 51 % de `Forge::new`.
  - Bucle de runas.
- **Regla del proyecto: mejorar en todo y no bajar nunca ninguna orden ni semilla.** El plan solo publica lo que no puede bajar por construcción (mismos resultados, o pulido que solo acepta mejoras) o lo que demuestra en el bench que no baja nada.
- **Un cambio de conducción muy prometedor: el martillo temprano** (pulidos extra en las generaciones 1, 2, 4, 8 y 16). En las 15 órdenes difíciles, a los 3 s el 87 % de las semillas cumple todos los mínimos, contra 69 % hoy. En pares misma orden y semilla gana 39 de 45 a los 3 s y 18 contra 5 al final; el ruido entre dos corridas iguales es 9 contra 5. Cambia la trayectoria, así que debe pasar el bench determinista y la regla «nunca baja» antes de publicarse. **Tal como se probó no la cumple** (peor a los 2 s y 5 pares peores al final): se rediseña para que no pueda bajar (§6.1).
- **El plan (§11):** primero lo que no cambia ningún resultado, luego el pulido final (no puede bajar nada por construcción), luego la conducción y por último los operadores de búsqueda, uno por uno y con ablación. Los métodos exactos quedan como referencia fuera de línea.

## 1. Método

**Equipo.** i9-14900KF (8 núcleos P + 16 núcleos E, 32 hilos), 64 GB, Windows 11, Node 22.19 (V8, el mismo motor JS/WASM que Chrome). Avisos:

- Windows reparte hilos entre núcleos P y E. Con tres órdenes a la vez (12 workers) parte del trabajo cae en núcleos E: los tiempos absolutos son conservadores respecto de un PC con una sola forja.
- Las mediciones nativas del perfilador corrieron 4 a la vez y en dos pasadas con distinta carga: los tiempos absolutos variaron 2,8×. Por eso se citan **proporciones** (estables entre pasadas: el informe fue 16 % y 17 % de una generación) y no milisegundos nativos.
- El procesador registra errores de paridad WHEA (ya anotados en el roadmap). Un bench completo murió sin pánico en `pvm-earth-mono`, que sola corre bien. Se repitió con el runner fijado y terminó limpio.

**Escenarios.** Las 79 órdenes de `bench/forge/scenarios/` con datos fijados (`pin.json`, juego 3.8.2.5, ~21 186 objetos con Dracorunas). No se crearon órdenes nuevas para no ajustar el motor a ellas. El grupo «difícil» (15 órdenes: `QUICK` en `campaign.sh`) mezcla PvM, PvP, daño, opciones, nivel bajo, una imposible, la del jugador y una explorada.

**Instrumentos:**

| Herramienta | Pregunta | Reloj |
|---|---|---|
| `bench/forge` (existente) | ¿Qué calidad alcanza cada orden por generación? 79 × 3 semillas, 300 generaciones + templado 3 s | Simulado (determinista) |
| `bench/forge-audit/anytime-wasm.mjs` | ¿Qué calidad hay a los X segundos del clic? WASM real en workers de Node que imitan al sitio: `reserve_memory`, paso de 150 ms, martillo cada 30 gen., migración por el hilo principal, templado final | Real |
| `tests/forge_profile.rs` + `src/probe.rs` | ¿Dónde se va el tiempo? Etapas, contadores, pico de memoria | Real (nativo) |
| `wasm-equivalence.mjs` | ¿Dos builds WASM buscan igual? Misma semilla y generaciones, informe completo comparado | Real |
| `analyze.mjs`, `compare.mjs`, `charts.mjs` | Agregados, comparación por pares (orden + semilla), curvas | — |

**Definiciones.**

- *Cumple*: la build respeta las condiciones de los objetos y los topes estrictos, y alcanza todos los mínimos (`meetsRequired`).
- *Mejor conocida*: la mejor de todas las corridas de esta auditoría para esa orden (bench, anytime 30 s y 60 s, escalado), ordenando primero por cumplir, luego por mínimos cumplidos y luego por puntuación.
- *Competitiva*: mismo nivel que la mejor conocida (cumple o el mismo número de mínimos) y puntuación a ≤1 % de ella.
- *Distancia*: (mejor conocida − puntuación) / |mejor conocida|. Se calcula solo entre builds del mismo nivel.
- *TTFF*: segundos desde el clic hasta la primera build que cumple. En el arnés no incluye la expansión de Dracorunas (§5.1).

## 2. Arquitectura actual

```
OptimizerModal ─ useForge (src/features/optimizer/useForge.ts)
   │  forgeConfig.toWireConfig → config para Rust
   │  prepara catálogo (+ Dracorunas en el worker 0, se comparte como JSON)
   ▼
N workers (src/workers/optimizer.worker.ts). Standard: min(HW, 8, max(4, HW/2))
   │  WasmForge::new(config, items, sets, base, seed)   ← serde_wasm_bindgen
   │  bucle: step(150 ms) → report() → postMessage
   │         cada 30 gen.: temper(250 ms)  («martillo»)
   │         cada 41 gen.: emigrants() → hilo principal → inject() del siguiente
   │  fin (estancado 30 s / tope 120 s): finish(3000 ms) = temper + tidy
   ▼
Forge (rust-optimizer/src/forge.rs): 24 islas × 512 por worker (96 en total)
```

| Pieza | Dónde | Qué hace |
|---|---|---|
| Presets | `useForge.ts:85` | Hilos, estancamiento, tope y templado por intensidad |
| Islas por worker | `useForge.ts:63` | `ISLANDS_PER_WORKER = 24`, mínimo 96 en total |
| Informe y migración | `useForge.ts:410` (`onReport`) | Guarda el informe y reenvía los emigrantes al siguiente worker (anillo) |
| Bucle del worker | `optimizer.worker.ts:94` | `step` → martillo (`HAMMER_EVERY = 30`, 250 ms) → emigrantes |
| Puente JS↔WASM | `lib.rs:38` (`to_js`), `:53` (`new`), `:63` (`step`), `:83` (`finish`) | `serde_wasm_bindgen` en los dos sentidos |
| Construcción | `forge.rs:705` (`Forge::new`) | Objetos, pools por ranura, poda, pools cortos, ranking de sets, población, aleaciones |
| Genoma | `forge.rs:28` | 17 índices de objeto, uno por ranura. Puntos, exos y runas no están en el genoma: se redeciden en cada evaluación |
| Evaluación | `forge.rs:1980` (`evaluate_worn_as`) | Sets/mascota → exos (`:2044`) → puntos (`allocate`, `:1658`) → runas codiciosas (`:2113`) → reasignación → condiciones → objetivos |
| Puntuación por niveles | `forge.rs:212-215`, `:2297` | Ilegal −2e9. Condición: −1e9 − violación. Déficit: −Σ ley × lo que falta. Cumple: sobrante o daño |
| Caché | `forge.rs:1543` (`make_from`), `:249` | 400 000 entradas por motor, clave de genes sensible al orden. Se vacía entera al llenarse (`:1571`) |
| Generación | `forge.rs:2602` (`run_generation`) | `evolve_island` en cada isla; migración en anillo cada 41 gen.; salón |
| Isla | `forge.rs:2429` (`evolve_island`) | Élite 18 %, inmigrantes 1 %, torneo K = 9, mutación de set 40 % (segundo set 20 %) o mutación puntual, deduplicación, reinicio |
| Operadores | `forge.rs:2338` (torneo), `:2352` (`inject_set`), `:2414` (`point_mutation`) | Set: 2–4 piezas de un set, sesgo al ranking. Puntual: uniforme sobre el pool de la ranura, 3 intentos y si no vacía la ranura |
| Reinicio | `forge.rs:2517` | 50 gen. sin mejora, o 12 si la isla está en el mejor global: mitad aleatorios, mitad aleaciones mutadas |
| Migración | `forge.rs:2550` | El 3 % superior pasa a la isla siguiente, en lugar de los peores |
| Salón | `forge.rs:2567`, `:2584` | 10 builds con hash **y** puntuación distintos |
| Templado | `forge.rs:2759` | Ascenso por ranura (`ascend`, `:2716`; pool completo para las 2 primeras del salón), multiarranque de aleaciones, sets enteros (`set_placements`, `:1222`), patadas con `targeted_kick` (`:1455`) |
| Desempate final | `forge.rs:2852` (`tidy`) | Tras el templado final: cambia piezas con malus por otras limpias si la puntuación no baja |
| Resultado | `forge.rs:2921` (`report`), `:2975` (`to_result`), `:3084` (`verify`) | Prueba todas las combinaciones de exos, calcula stats con `compute_stats` y verifica legalidad |

**En una frase:** algoritmo genético de islas **sin cruce**, con mutación puntual y por sets. Las decisiones internas de cada build (puntos, exos, runas) son heurísticas codiciosas que se repiten en cada evaluación. Un pulido local periódico (martillo) y otro final (templado) suben las mejores builds a su óptimo local por ranura.

## 3. Línea base determinista (bench, 300 generaciones)

Motor `3cadaa08`, 79 × 3 semillas, 300 generaciones + templado 3 s, runner fijado. Informe completo en `bench/forge/.work/audit/baseline-full-report.md` (local, no versionado).

| Medida | Valor |
|---|---|
| Contra la base guardada | 2 mejores (`pvp-full-res` +1,04 %, `pvp-tank-hp` +6,57 %), 76 iguales, 0 peores, 0 rotas, 1 nueva |
| Primera generación que cumple | p50 5, p90 15, p95 20 |
| Semillas que nunca cumplen | 23 / 237: `pvm-crit-extreme`, `pvm-pushback`, `opt-no-dofus`, `edge-impossible`, `edge-ap-over-cap`, `player-str-crit-res`, `player-cra-str-crit-res` (las 3 semillas) y `pvp-extreme` (2 de 3) |
| Evaluaciones por semilla | ~25,7 M |

Semillas a ≤1 % de la mejor semilla de su orden:

| Generación | 10 | 50 | 150 | 300 | 300 + templado |
|---|---|---|---|---|---|
| Semillas | 4 % | 40 % | 65 % | 72 % | **82 %** (194/237) |

En 30 de las 72 órdenes que cumplen, las tres semillas no acaban en la misma puntuación. Las mayores diferencias: `pvp-extreme` 108 %, `pvp-crit-res` 11,3 %, `pvp-water-xelor` 6,8 % y `pvp-anti-hupper` 5 %. El templado final sube más de 1 % a 31 semillas: buena parte de la calidad final la pone el pulido, no la evolución.

## 4. Línea base en tiempo real (WASM, 4 workers, 30 s)

79 órdenes × 3 semillas, arnés `anytime-wasm.mjs`, WASM `3cadaa08`, 4 workers × 24 islas, templado final 3 s (como Standard).

| Medida | p50 | p95 | Nota |
|---|---|---|---|
| Motor listo | 1,48 s | 1,93 s | parse JSON 0,37 s + construcción 0,96 s por worker (p95 1,35 s), en paralelo |
| Primera build que cumple (TTFF) | 1,76 s | 5,12 s | 24 semillas nunca (las 8 órdenes imposibles) |
| Competitiva (≤1 %) | 8,27 s | 23,6 s | 95/237 no llegan en 30 s |
| Competitiva al final (tras templado) | 69 % | | bench a 300 gen.: 82 % |
| Evaluaciones/s (4 workers) | 361 000 | | 7,75 gen./s por worker |
| Duración de un paso (presupuesto 150 ms) | 219 ms | 236 ms | máx. 343 ms |
| Martillo (presupuesto 250 ms) | 262 ms | 288 ms | |
| Memoria WASM por worker | 82 MB | máx. 112 MB | 4 workers ≈ 330 MB |
| Uso del hilo del worker (ELU) | 0,97 | | el worker siempre está ocupado |

| Tiempo desde el clic | 1 s | 2 s | 3 s | 5 s | 10 s | 20 s | 30 s |
|---|---|---|---|---|---|---|---|
| Semillas que cumplen | 4 % | 61 % | 73 % | 85 % | 90 % | 90 % | 90 % |
| Semillas competitivas | 1 % | 4 % | 7 % | 15 % | 36 % | 52 % | 59 % |
| Distancia mediana* | — | 28,8 % | 21,2 % | 12,1 % | 2,2 % | 0,7 % | 0,2 % |

\* Solo entre semillas del mismo nivel que la mejor conocida.

![Semillas que cumplen](img/base-valid.svg)
![Semillas competitivas](img/base-competitive.svg)
![Distancia mediana](img/base-gap.svg)

Por grupo (p50):

| Grupo | Objetos | Catálogo JSON | Listo | TTFF | Evaluaciones/s |
|---|---|---|---|---|---|
| levels | 13 686 | 12 MB | 0,89 s | 1,11 s | 455 000 |
| constraints | 21 186 | 23 MB | 1,44 s | 1,74 s | 431 000 |
| pvm-meta | 21 186 | 23 MB | 1,48 s | 1,76 s | 383 000 |
| damage | 21 179 | 20 MB | 1,33 s | 1,58 s | 343 000 |
| pvp-meta | 21 186 | 26 MB | 1,70 s | **3,93 s** | 315 000 |
| player | 21 187 | 41 MB | **2,48 s** | nunca | 263 000 |

El tamaño del catálogo manda en el arranque: la orden del jugador (41 MB de JSON) tarda 2,5 s solo en estar lista. PvP es el grupo que más tarda en cumplir.

### Ruido de las corridas en tiempo real

Un paso es un presupuesto de tiempo, así que dos corridas iguales no hacen las mismas generaciones en el mismo momento y no son deterministas. Para medir ese ruido se repitió la configuración actual (`control`) sobre las 15 órdenes difíciles. Al final, `control` contra `base` queda 9 mejores, 31 iguales y 5 peores, sin cambiar nada. Cualquier comparación en tiempo real tiene que superar claramente ese ruido, y nada se decide solo con ella: el juez es el bench determinista (§10).

## 5. Perfilado

### 5.1 Arranque

| Etapa | Coste | Dónde |
|---|---|---|
| Expansión de Dracorunas (`prepareScenario`, Node) | p50 1,35 s, p95 4,8 s, máx. 5,6 s (`pvm-heals`) | `dracoCatalog.ts` (worker 0 en el sitio) |
| `JSON.stringify` del catálogo preparado | p50 210 ms, p95 684 ms | |
| Compilar e instanciar el WASM | ~4 ms (en caché de Node) | |
| `JSON.parse` en cada worker | p50 371 ms | arnés |
| `Forge::new` en WASM | p50 964 ms, p95 1 348 ms | `forge.rs:705` |

Reparto de `Forge::new` (nativo, 79 órdenes):

| Parte | Cuota |
|---|---|
| Objetos (`new_items`) | **50,8 %** |
| Población inicial (12 288 builds aleatorias por worker) | 27,8 % |
| Pools cortos | 9,2 % |
| Aleaciones | 6,8 % |
| Pools | 3,1 % |
| Ranking de sets | 0,1 % |
| Poda | 0,0 % (no quita ningún objeto: 17 532 → 17 532) |

La expansión de Dracorunas se midió con tres órdenes a la vez en el equipo, así que es conservadora. La parte que hace el sitio y no el arnés (descarga, caché, mensajes) no se midió.

### 5.2 Una generación (24 islas, nativo)

| Etapa | Cuota del tiempo de la generación |
|---|---|
| Crear hijos (`evolve_make`) | 88,2 % |
| ↳ evaluar (fallo de caché) | **80,6 %** |
| ↳↳ colocar runas | **38,9 %** |
| ↳↳ repartir puntos | 13,6 % |
| ↳↳ repartir puntos otra vez, tras las runas | 12,9 % |
| ↳↳ sets y mascota | 3,9 % |
| ↳↳ cerrar (condiciones, objetivos) | 2,7 % |
| ↳↳ exos | 2,6 % |
| ↳ sumar objetos, hash, caché | ~7,6 % |
| Selección y mutación | 5,2 % |
| Deduplicación | 2,4 % |
| Inmigrantes | 1,9 % |
| Ordenar | 0,8 % |
| Reinicios | 0,2 % |
| Migración, salón | < 0,1 % |

Contadores (79 órdenes × 60 generaciones):

| Medida | Valor |
|---|---|
| Iteraciones del bucle de runas por evaluación | 8,03 |
| Aciertos de caché | generaciones 2,08 % · martillos 12,5 % · templado final 35,8 % (115 vaciados enteros en templados finales) |
| Hijos mejores que su padre | 3,33 % (iguales 4,08 %; mismos genes 0,97 %) |
| Mutación puntual | 65,3 % de los hijos, mejora el 4,46 % |
| Mutación de set | 34,7 % de los hijos, mejora el 1,22 % |
| Reemplazados por duplicado | 1,04 % |
| Inmigrantes | 1,41 % |
| Nivel de las builds evaluadas | ilegal 0 % · condición 8,4 % · déficit **70,2 %** · cumple 21,4 % |
| Pools | catálogo 21 186 · pool 17 532 por ranura · pool corto 1 936 · sets en ranking 366 · aleaciones 256 |
| Mejor build de la generación 0 sin cumplir | **45 / 79** órdenes |
| Pico de memoria (montón nativo) | p50 79 MB, máx. 118 MB; el motor ≈ 38 MB |

En WASM, un paso de 150 ms dura de verdad 219 ms (p50): siempre corre al menos una generación completa (~100–130 ms en WASM) y comprueba el reloj solo entre generaciones.

### 5.3 El informe (`report()`)

`report()` (`forge.rs:2921`) recalcula los 10 resultados del salón en cada paso: todas las combinaciones de exos, `compute_stats` y el clon de los sets. En nativo cuesta **≈ 17 % de una generación**, y el **61 %** de eso es `self.set_data.clone()` (`forge.rs:3020`), que copia todos los sets por cada resultado. Como un paso corre ~1,7 generaciones, el informe ronda el 10 % del tiempo de búsqueda. El salón casi nunca cambia de un paso al siguiente, así que la mayor parte de ese trabajo se repite sin necesidad. Copiar el informe al hilo principal (`structuredClone`) cuesta 0,5 ms, despreciable.

### 5.4 Rust/WASM

| Medida | Valor |
|---|---|
| Perfil release | `opt-level = 3`, `lto = true`, `codegen-units = 1`, `panic = "abort"`: ya es el adecuado |
| Tamaño del WASM | 426 KB (437 KB en `public/wasm` con las líneas de pánico actuales) |
| SIMD128 (`-C target-feature=+simd128`) | informe **idéntico** en 10/10 órdenes; 30 gen. entre 1,7 % y 13,7 % más rápido (mediana 4,1 %); construcción 0–9 %; +13 KB |
| Vectores de stats | `Vec60` = 60 × `i64` (480 B) por build sumada; `add_into` recorre 60 posiciones |
| `unsafe` | ninguno en el motor; ninguna mejora propuesta lo necesita |

SIMD128 funciona en Chrome 91+, Firefox 89+ y Safari 16.4+. Para no romper iOS antiguos hay que servir dos binarios y elegir con `WebAssembly.validate`.

### 5.5 Escalado por workers (WASM, 6 órdenes × 2 semillas, 20 s, uno a la vez)

| Workers | Islas por worker | Evaluaciones/s | vs 1 | Gen./s por worker | Listo p50 | TTFF p50 | Memoria |
|---|---|---|---|---|---|---|---|
| 1 | 96 | 87 600 | 1,0× | 2,06 | 2,05 s | 3,22 s | 87 MB |
| 2 | 48 | 166 900 | 1,9× | 3,87 | 1,74 s | 2,00 s | 2 × 87 MB |
| 4 | 24 | 338 900 | 3,9× | 7,61 | 1,60 s | 1,66 s | 4 × 83 MB |
| 8 | 24 | 667 400 | 7,6× | 7,48 | 1,91 s | 2,08 s | 8 × 83 MB |
| 16 | 24 | 1 246 900 | 14,2× | 6,92 | 2,84 s | 3,10 s | 16 × 83 MB |

El rendimiento crece casi lineal hasta 16 workers en este equipo, pero el arranque empeora a partir de 8: 16 workers parseando y construyendo a la vez saturan la memoria. Con 12 corridas por punto no se puede decir si la calidad a 20 s mejora más allá de 4 workers. Un worker solo queda claramente peor (distancia mediana 22 % a los 20 s, contra 2,5 % con 4 o 16).

![Distancia mediana por número de workers](img/scaling-gap.svg)

## 6. Experimentos medidos (sin cambiar el motor publicado)

### 6.1 Martillo temprano (conducción)

Hipótesis: el primer martillo llega en la generación 30, unos 4–7 s después del clic. Pulir antes adelantaría las builds que cumplen y las competitivas.

Método: `--early-hammers 1,2,4,8,16` en el arnés (pulidos extra de 250 ms en esas generaciones; el resto igual), sobre las 15 órdenes difíciles × 3 semillas, comparado por pares.

| Tiempo | Cumplen (actual → temprano) | Pares mejor / igual / peor contra actual |
|---|---|---|
| 2 s | 53 % → 33 % | 15 / 3 / 27 |
| 3 s | 69 % → **87 %** | **39 / 0 / 6** |
| 5 s | 82 % → 87 % | 39 / 2 / 4 |
| 10 s | 87 % → 87 % | 17 / 15 / 13 |
| 30 s | 87 % → 87 % | 16 / 24 / 5 |
| Final | | **18 / 22 / 5** (ruido entre corridas iguales: 9 / 31 / 5) |

TTFF p95: 5,66 s → **2,64 s**. A los 2 s pierde porque los dos primeros pulidos retrasan el primer informe ~0,5 s. Al final, 18 contra 5 queda claramente por encima del ruido (prueba de signos bilateral: p ≈ 0,011, contra p ≈ 0,42 entre corridas iguales). Pero cambia la trayectoria: el templado consume el RNG de la búsqueda y devuelve builds pulidas a la población. Antes de publicarlo debe pasar el bench determinista con el mismo calendario (hay que añadirlo a `bench/forge/run.ts`) y la regla «nunca baja» con 17–20 semillas.

**Tal como se probó, no cumple la regla «nunca baja»:** a los 2 s va peor (33 % contra 53 %) y al final hay 5 pares peores. Rediseño para que no pueda bajar:

- El pulido temprano trabaja sobre **copias** que van solo al salón, sin volver a la población, y con un **RNG propio**. La búsqueda queda idéntica generación por generación y el salón solo puede ganar builds.
- El primer informe se envía **antes** del primer pulido, para que los primeros segundos no empeoren.
- Se vuelve a medir: la ganancia puede ser menor que la de esta prueba, porque parte venía de devolver las builds pulidas a la población.

![Competitivas: actual 30 s, martillo temprano, actual 60 s](img/quick-competitive.svg)
![Distancia mediana en las 15 órdenes difíciles](img/quick-gap.svg)
![Cumplen en las 15 órdenes difíciles](img/quick-valid.svg)

### 6.2 Más tiempo (30 s → 60 s)

En las 15 órdenes difíciles, las semillas competitivas pasan de 42 % a 49 %, y la distancia mediana de 1,4 % a 0,3 %. Los pares al final quedan 13 mejores contra 7 peores, apenas por encima del ruido. Doblar el tiempo aporta poco: el límite está en cómo explora la búsqueda, no en cuánto tiempo tiene.

### 6.3 SIMD128

Ver §5.4: resultados idénticos y 4,1 % más rápido en la mediana. Es el único cambio de compilación con evidencia.

## 7. Hallazgos

| # | Hallazgo | Evidencia | Dónde |
|---|---|---|---|
| H1 | El TTFF lo domina la preparación: catálogo, parse y construcción. La búsqueda encuentra una build que cumple ~0,3 s después de estar lista | §4, §5.1 | `useForge.ts`, `forge.rs:705` |
| H2 | La mitad de `Forge::new` es crear objetos | 50,8 % | `forge.rs:705-960` |
| H3 | Evaluar es el 81 % de la generación; colocar runas, el 39 %; repartir puntos dos veces, el 26,5 % | §5.2 | `forge.rs:2113-2232`, `:1658` |
| H4 | La caché casi no acierta en las generaciones (2,1 %) y se vacía entera al llenarse | §5.2 | `forge.rs:1543-1575` |
| H5 | `report()` ≈ 17 % de una generación, el 61 % por clonar `set_data`, en cada paso | §5.3 | `forge.rs:2921`, `:3020` |
| H6 | Los pasos duran 219 ms con presupuesto de 150 ms; los informes y la parada llegan tarde | §4 | `lib.rs:63`, `optimizer.worker.ts:94` |
| H7 | Variación casi ciega: 3,3 % de hijos mejores; mutación puntual uniforme sobre ~17 500 objetos; el 70 % de las evaluaciones con déficit, sin operadores dirigidos al déficit en las generaciones | §5.2 | `forge.rs:2414`, `:1455` (solo templado) |
| H8 | La población inicial es aleatoria salvo las aleaciones: en 45/79 órdenes la mejor build de la generación 0 no cumple | §5.2 | `forge.rs:1519`, `:1290` |
| H9 | La poda por dominancia no quita nada en la práctica; no conviene insistir (la poda de copias de Dracorunas ya falló, M192) | §5.1 | `forge.rs:1337` |
| H10 | El primer pulido llega tarde: adelantarlo sube mucho la calidad a 3–5 s | §6.1 | `optimizer.worker.ts:64` |
| H11 | Más tiempo aporta poco: la búsqueda se estanca (8 órdenes nunca cumplen; 60 s ≈ 30 s) | §6.2, §3 | M193 |
| H12 | Mucha variación entre semillas en PvP (hasta 108 %) | §3 | — |
| H13 | El salón exige puntuaciones distintas: descarta alternativas empatadas que el pulido final podría aprovechar | código | `forge.rs:2584-2600` |
| H14 | Las decisiones internas (exos, runas) se toman en una sola pasada codiciosa; las combinaciones de exos solo se prueban en la build entregada | código | `forge.rs:2044-2232`, `:2952` |
| H15 | Escala casi lineal hasta 16 workers, a 83 MB por worker; el arranque empeora a partir de 8 | §5.5 | `useForge.ts:85` |
| H16 | No hay cruce. Hoy los sets se mueven solo mediante `inject_set` | código | `forge.rs:2429` |

## 8. Técnicas evaluadas

Clave: **idéntico** = mismos resultados con la misma semilla. **Pulido** = solo en el pulido final, no puede bajar ninguna orden. **Trayectoria** = cambia la búsqueda y necesita la regla «nunca baja».

| § | Técnica | Estado hoy | Veredicto | Tipo |
|---|---|---|---|---|
| 5.1 | Inicialización inteligente: GRASP o haz | Aleatoria + aleaciones de los 30 sets principales | **Probar**: sembrar parte de cada isla con construcciones GRASP guiadas por el déficit (H8). Riesgo: menos diversidad; mantener mitad aleatoria | Trayectoria |
| 5.2 | Pool de candidatos | Pools completos; pools cortos (60 + 15 por stat) solo en el templado | **Sesgar, no recortar**: elegir por rango con cola larga (M193). Recortar ya falló (M192) | Trayectoria |
| 5.3 | Mutación dirigida por restricciones | `targeted_kick` solo en el templado | **Probar primero**: con probabilidad baja y adaptativa, usar la máscara `unmet` y `STAT_POOL` también en las generaciones (H7) | Trayectoria |
| 5.4 | Reparación | Las condiciones penalizan; no se repara | Probar después de 5.3: reparar solo el hijo con violación de condición (8,4 % de las evaluaciones) hacia el pool de stat | Trayectoria |
| 5.5 | Cruce consciente de sets | No hay cruce | **Baja prioridad**: sin evidencia. Experimento aislado: cruce por bloques de set entre islas tras la migración | Trayectoria |
| 5.6 | Manejo de restricciones en la puntuación | Niveles (ilegal > condición > déficit > cumple) | Añadir el orden por **mínimos cumplidos** antes del déficit ponderado (M193 §2); afecta sobre todo a las 8 imposibles | Trayectoria |
| 5.7 | Evaluación incremental con pruebas diferenciales | Solo en `ascend` (`make_from` con `rest`) | Pequeño en generaciones (sumar objetos ≤ 7,6 %). Lo grande es **acelerar runas y puntos** con las mismas decisiones, verificado con `wasm-equivalence` | Idéntico |
| 5.8 | Caché y deduplicación | Caché con clave sensible al orden; vaciado total; dedup con hash insensible al orden | Saltar la caché para los hijos de las generaciones; reemplazo parcial en lugar de vaciado total; clave insensible al orden de anillos y Dofus. Ganancia pequeña, riesgo bajo | Idéntico (verificar) |
| 5.9 | Búsqueda local, meméticos | Martillo cada 30 gen. + templado final | **Martillo temprano** (§6.1); **movimientos de dos piezas** y **recolocar runas y exos** en el pulido final (M193 §4) | Conducción / pulido |
| 5.10 | B&B, CP-SAT, MILP, DP, MitM, NSGA-II, ALNS | — | Ver abajo | — |

**5.10 en detalle:**

- **Ramificación y acotación, MILP y programación por restricciones (CP-SAT).** Con 17 ranuras de ~1 000–17 500 candidatos, bonos de set, topes, condiciones y la asignación interna de puntos, runas y exos, el modelo exacto es grande y las cotas son débiles. No caben en segundos dentro del navegador: OR-Tools no es práctico en WASM por tamaño y hilos. **Uso propuesto: referencia exacta fuera de línea** en un subconjunto de órdenes (sin Dracorunas o con pools reducidos), para conocer la distancia real al óptimo. No se publica.
- **Programación dinámica por ranuras.** Los bonos de set y los topes rompen la descomposición. Solo serviría como subproblema (p. ej. elegir runas y exos de una build fija).
- **Encuentro a mitad de camino.** Dos mitades de 8–9 ranuras siguen siendo productos enormes. Descartado.
- **NSGA-II.** No mejora el mejor resultado único, pero un frente déficit ↔ puntuación serviría para las órdenes imposibles (M193 §2, «relajar este»). Valor de producto, no de motor.
- **ALNS (destruir y reparar adaptativo).** Encaja con las patadas del templado: destruir un grupo de ranuras (un set, los anillos, las piezas con déficit) y reconstruir con GRASP, con pesos que aprenden qué funciona. **Candidato** para sustituir las patadas aleatorias del templado (tipo pulido si se limita al templado final).

**§6 Rust/WASM.**

- SIMD128: **sí**, idéntico y medido, con dos binarios.
- Estructura de arrays, i32 y vectores dispersos para los objetos: menos memoria y caché más eficaz. Probable mejora del bucle de sumas, idéntica si no hay desbordes. Medir antes.
- Bitsets: los conjuntos de ranuras ya son máscaras `u32`/`u64` en lo caliente.
- LTO y unidades de código: ya están al máximo.
- Tamaño binario: 426 KB, no es un problema.
- `unsafe`: no hace falta para nada de lo propuesto.
- Móvil: no medido (§13). Lo que más pesa en móvil es la memoria (82 MB por worker) y el arranque. M193 §5 ya trata workers según la memoria.

## 9. Arquitectura propuesta: evolución, no reescritura

El núcleo funciona (0 órdenes rotas, determinista y medible). Se propone una búsqueda híbrida por capas sobre lo que ya existe:

```
1. Arranque         catálogo + Forge::new más rápidos (H1, H2)            [idéntico]
2. Siembra          aleaciones + GRASP guiado por déficit por isla (H8)   [trayectoria]
3. Evolución        islas actuales + operadores dirigidos:                [trayectoria]
                    déficit → STAT_POOL, puntual sesgada por rango,
                    set; tasas adaptativas por isla con mínimos fijos
4. Memética         martillo temprano denso, luego cada 30 (H10)         [conducción]
5. Pulido final     templado + dos piezas + recolocar runas/exos          [pulido]
                    + ALNS limitado al templado final + tidy
6. Evaluación       runas/puntos más rápidos, SIMD, informe en caché      [idéntico]
7. Referencia       modelo exacto fuera de línea para medir la distancia  [fuera del producto]
```

Dos reglas transversales:

- **RNG separado para el templado.** Hoy el pulido consume el mismo flujo aleatorio que la búsqueda, así que cualquier cambio en el pulido mueve también la trayectoria. Separarlo cambia la línea base una sola vez, y después cada mejora del pulido se evalúa sin efecto mariposa.
- **Una cosa a la vez.** Cada capa se activa con un interruptor (como `set_set_rank_bias` o `set_stagnation_reset`), para poder hacer ablación en el bench sin ramas paralelas del motor.

## 10. Validación de cada cambio

**Regla: mejorar en todo y no bajar nunca.** Un cambio sale solo si ninguna orden ni semilla del bench queda peor. Una sola bajada confirmada lo descarta, aunque suba en las demás.

| Tipo | Puerta |
|---|---|
| Idéntico | `wasm-equivalence.mjs` sobre ≥ 10 órdenes (informe completo igual) + bench completo con 79 iguales + `cargo test`. Después, el arnés en tiempo real para cuantificar la ganancia |
| Pulido final | Bench completo: ninguna orden peor (lo garantiza la construcción; se comprueba igual) |
| Conducción y trayectoria | Bench completo 79 × 3; cada bajada se confirma con 17–20 semillas **reservadas** (101–120, nunca usadas para ajustar); rescore; A/B en la nube (M190); arnés 30 s por pares con más ventaja que el ruido medido (9/5) |

Contra el sobreajuste: los parámetros se ajustan solo con las 15 órdenes difíciles y las semillas 1–3, y se validan con las otras 64 órdenes y las semillas reservadas.

Cada experimento lleva su hipótesis, su ablación y un commit reversible.

## 11. Plan por fases

| ID | Cambio | Tipo | Impacto esperado | Complejidad | Riesgo | Evidencia | Prioridad |
|---|---|---|---|---|---|---|---|
| F0.1 | Informe en caché por hash del salón; no clonar `set_data` entero | Idéntico | ~10 % más búsqueda por paso | Baja | Bajo | §5.3 | **P0** |
| F0.2 | SIMD128 con dos binarios y `WebAssembly.validate` | Idéntico | +4 % mediana (1,7–13,7 %) | Media | Bajo (cargador) | §5.4 | **P0** |
| F0.3 | Crear objetos en `Forge::new` sin repetir búsquedas por fila | Idéntico | hasta ~0,4 s menos de arranque por worker | Media | Bajo | §5.1 | **P0** |
| F0.4 | Bucle de runas: ganancias por objeto precalculadas y menos `exo_assign` | Idéntico | hasta ~15–25 % de la evaluación | Media-alta | Medio (empates) | §5.2 | P1 |
| F0.5 | Pasos que respetan el presupuesto (cortar entre islas, no entre generaciones) | Idéntico por generación | informes y parada a tiempo | Media | Bajo | §4 | P1 |
| F0.6 | Caché: saltarla para los hijos de las generaciones; no vaciarla entera | Idéntico (verificar) | pequeño | Baja | Bajo | §5.2 | P2 |
| F1.1 | Martillo temprano (1, 2, 4, 8, 16) sobre copias al salón, RNG propio, primer informe antes; soporte en `bench/forge/run.ts` | Conducción sin tocar la búsqueda | a medir; la prueba sin estas garantías dio 3 s: 69 % → 87 % cumplen | Baja | Bajo | §6.1 | **P0** tras el bench |
| F1.2 | RNG propio del templado | Trayectoria (una vez) | habilita F2 sin efecto mariposa | Baja | Medio | §9 | P1 |
| F2.1 | Movimientos de dos piezas en el templado final | Pulido | sube órdenes atascadas (M193 §4) | Media | Bajo | H14 | P1 |
| F2.2 | Recolocar runas y exos en la build entregada | Pulido | mejor build final | Media | Bajo | H14 | P1 |
| F2.3 | Salón con empates para el pulido final | Pulido | más puntos de partida | Baja | Bajo | H13 | P2 |
| F2.4 | ALNS en el templado final | Pulido | escapar de óptimos locales | Media-alta | Bajo | §8 | P2 |
| F3.1 | Mutación dirigida por déficit en las generaciones | Trayectoria | menos evaluaciones con déficit; cumplir antes | Media | **Alto** (trofeos vs multiset) | H7 | P1 |
| F3.2 | Mutación puntual sesgada por rango (sin quitar candidatos) | Trayectoria | más hijos útiles | Baja | Alto | H7 | P1 |
| F3.3 | Siembra GRASP por isla | Trayectoria | generación 0 que cumple | Media | Medio | H8 | P2 |
| F3.4 | Orden lexicográfico por mínimos cumplidos | Trayectoria | órdenes imposibles | Baja | Medio | M193 | P2 |
| F3.5 | Tasas de operadores adaptativas por isla | Trayectoria | menos mutaciones de set inútiles | Media | Medio | H7 | P3 |
| F3.6 | Cruce por bloques de set | Trayectoria | desconocido | Media | Medio | ninguna | P3 |
| F4 | Referencia exacta fuera de línea (MILP/CP) | Fuera del producto | conocer la distancia real al óptimo | Alta | Nulo | — | P3 |

**Orden recomendado:**

Primero va todo lo que no puede bajar por construcción (F0, F1.1 rediseñado, F2); lo que mueve la búsqueda (F1.2, F3) va después y uno por uno, y solo se publica si nada baja.

1. F0.1, F0.2 y F0.3: rápidas, idénticas, se notan en el navegador.
2. F1.1 con su soporte en el bench.
3. F1.2, que deja un nuevo punto de partida estable.
4. F2.1 y F2.2.
5. F3.1, F3.2 y el resto de F3, de uno en uno.
6. F0.4 y F0.5 en paralelo cuando haya tiempo, porque son idénticas.

Encaja con la rama `forge-next` (M189.1/M191): todo lo de tipo trayectoria se publica solo si no baja ninguna orden.

## 12. Comparación con un optimizador externo

No hay documentación técnica pública de ese otro optimizador (búsqueda web, 2026-12-20). Esta auditoría no supone qué técnica usa ni toca su código, sus datos ni sus protecciones. Por eso la comparación no se automatizó. Protocolo manual para hacerla en condiciones equivalentes:

1. Elegir 10–15 órdenes que los dos puedan expresar igual: nivel, clase, mínimos, topes, exos y runas permitidos. Sin Dracorunas si el otro no las admite.
2. Mismo equipo, mismo navegador, una pestaña, nada más abierto. Cinco repeticiones por herramienta.
3. Anotar el tiempo hasta el primer resultado, y el resultado a los 10, 30 y 60 s. Captura de pantalla con hora.
4. Introducir cada build del otro en DofusForge (mismos objetos, exos y runas) y puntuarla con el mismo evaluador y `verify()`. Así las dos se comparan con la misma puntuación y las mismas reglas de legalidad.
5. Tabla por orden: legal sí/no, mínimos cumplidos, puntuación con nuestro evaluador, tiempo. Sin conclusiones con menos de 5 repeticiones.

Solo uso manual normal de la interfaz pública: nada de scraping, llamadas a sus servidores ni ingeniería inversa.

## 13. Límites y regresiones

- **Regresiones:** ninguna. La instrumentación compila fuera de las builds publicadas, y el motor instrumentado da resultados idénticos (12/12 semillas; `wasm-equivalence` en 5 órdenes).
- **Navegador real:** no se midió en navegador ni en móvil. El arnés usa los mismos WASM y V8 que Chrome, pero no Safari ni Firefox, ni la descarga, ni la caché de Dracorunas, ni los mensajes del sitio.
- **Carga:** tres órdenes a la vez y núcleos P/E mezclados. Los tiempos absolutos son conservadores, y los nativos variaron 2,8× entre pasadas. Las conclusiones usan proporciones o pares medidos a la vez.
- **Ruido:** las corridas en tiempo real no son deterministas (9 contra 5 pares entre corridas iguales). El juez de cualquier cambio es el bench determinista.
- **Escalado:** 12 corridas por punto, suficiente para el rendimiento pero no para la calidad.
- **Uso de CPU:** el ELU del worker (0,97) mide ocupación, no el uso por núcleo del sistema.
- **Óptimo real:** «mejor conocida» es la mejor que encontró alguna corrida, no el óptimo. F4 lo mediría.
- **Optimizador externo:** no se ejecutó (§12).

## 14. Reproducir

```bash
# Herramientas (Rust 1.8x, wasm-pack, Node 22)
CARGO_TARGET_DIR=rust-optimizer/target-audit cargo test --manifest-path rust-optimizer/Cargo.toml \
  --release --features profile --test forge_profile --no-run
# Entradas preparadas (79 órdenes, ~1,7 GB en bench/forge/.work/audit/inputs)
npx tsx --tsconfig tsconfig.bench.json bench/forge-audit/prepare-inputs.ts
# WASM base a comparar (sin la feature), en bench/forge/.work/audit/wasm-base
# Campaña: profile | anytime | long | scaling | early-hammer | prepare (sin otra carga)
bash bench/forge-audit/campaign.sh anytime
# Agregar
node bench/forge-audit/profile-summary.mjs bench/forge/.work/audit/profile/*.jsonl
node bench/forge-audit/analyze.mjs --runs <runs/*/…jsonl> --bench bench/forge/.work/audit/baseline-full-latest.json --json out.json
node bench/forge-audit/compare.mjs --a control --b early-hammer bench/forge/.work/audit/runs/{control,early-hammer}/*.jsonl
node bench/forge-audit/charts.mjs --in out.json --out docs/forge-audit/img --prefix base --labels base
node bench/forge-audit/wasm-equivalence.mjs --a <wasm A> --b <wasm B> --gens 30 <inputs…>
# Bench determinista de la línea base
pnpm bench:forge --tier full --runner bench/forge/.work/audit/runner-base.exe --engine 3cadaa08
```
