# Ola 1 · Detalle de los hallazgos

Numeración y orden de trabajo en el [plan](README.md). «Cómo se reproduce» está en inglés, como lo escribió el revisor. Si varios agentes encontraron lo mismo, se muestra la reproducción de uno.

## L0 · Antes de fusionar el PR #544 (0.4.69)

<a id="h1"></a>

### 1 · El perfil abierto por enlace muestra las builds del último deploy y no las refresca (regresión pendiente en 0.4.69)

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Al abrir o recargar /u/&lt;nombre> faltan las builds nuevas y siguen saliendo las que ya no deberían estar. El commit b08024e1 está en dev y no en main: conviene arreglarlo antes de fusionar el PR #544.
- **Arreglo:** Quitar el salto `if (seeded) return` en UserProfilePage.tsx:234 y pedir siempre la página 0 una vez tras montar, dejando las tarjetas mientras carga o si falla. Desactivar 'Cargar más' hasta que llegue y cambiar el test que hoy exige que no haya petición.
- **Dónde:** `src/pages/UserProfilePage.tsx:234`, `src/pages/UserProfilePage.tsx:232`
- **Cómo se reproduce:** Open /u/&lt;name&gt; directly after that player published a build since the last deploy: the new build is missing.

<a id="h106"></a>

### 106 · La lista de migraciones para la base alojada omite 20261228040000

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Si no se aplicó, el panel admin muestra 0 forjas desde el lanzamiento y la limpieza diaria no arranca. No se consultó la base real.
- **Arreglo:** Agregarla a ROADMAP.md:741, comprobar que exista public.forge_run_days y el job purge-old-activity, y aplicarla si falta. Aplicarla tarde no pierde datos.
- **Dónde:** `docs/ROADMAP.md:741`
- **Cómo se reproduce:** The owner follows the only checklist for the hosted database and applies 20261228010000, 20261228020000 and 20261228030000. 20261228040000_forge_run_days_retention.sql was committed the next day (3159cd56, 2026-12-28) and was never added to that line. The client that reads its new fields is already on origin/main, where VERSION is 0.4.68. An admin then opens the site insights panel.

## L1 · No perder el trabajo del jugador

<a id="h12"></a>

### 12 · Deshacer después de abrir otra build mezcla las dos y Actualizar puede sobrescribir la publicada equivocada

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Editas la build A, abres tu build publicada B y pulsas Ctrl+Z: vuelve A, pero enlazada a B. Actualizar escribe A encima de B; quedan solo 3 versiones de respaldo. Además, el primer cambio en una build abierta desde el sitio no se puede deshacer.
- **Arreglo:** En useBuildUrl, al aplicar una build distinta a la actual, vaciar el historial y guardar esa build como primera entrada, después de fijar linkedBuildId y forkOf. Hacer lo mismo al retomar un borrador.
- **Dónde:** `src/store/historyStore.ts:62`, `src/store/useHistory.ts:15`, `src/store/historyStore.ts:50`
- **Cómo se reproduce:** In one tab: edit build A in the planner, go to My Builds (no reload), open your published build B in the workshop, then press Undo or Ctrl+Z once, with or without editing B first.

<a id="h13"></a>

### 13 · Pulsar dos veces el logo o Reiniciar destruye la build sin guardar

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** El segundo reinicio borra la copia de seguridad. El botón Deshacer sigue en pantalla, pero no hace nada, y el borrador ya se eliminó. Una build sin publicar se pierde del todo.
- **Arreglo:** En historyStore.clearForReset, salir antes de clear() si no hay clase elegida. Agregar un test con dos reinicios seguidos y deshacer.
- **Dónde:** `src/store/historyStore.ts:140`
- **Cómo se reproduce:** In the planner with any unsaved build, double-click the Dofus Forge logo, or click it (or the 'Reset build' command) a second time before pressing Undo.

<a id="h14"></a>

### 14 · Abrir el enlace de otra persona y pulsar el logo borra tu borrador propio

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Tu build sin publicar desaparece sin aviso, y deshacer solo recupera la del amigo. El propio código promete que abrir un enlace no toca tu borrador.
- **Arreglo:** En buildDraft.ts:112, borrar el borrador al reiniciar solo si pertenece a la build que se vacía: escrito o retomado en esta sesión, o igual al que llegó en la dirección.
- **Dónde:** `src/features/share/buildDraft.ts:112`
- **Cómo se reproduce:** The player has an unpublished build saved as the local draft. They open a friend's ?b= link, change nothing, and click the site logo or run 'Reset build'.

<a id="h15"></a>

### 15 · Entrar con ?class= o tocar la pantalla mientras carga un enlace reemplaza tu borrador

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** El botón de una guía de clase cambia tu borrador por una build vacía en menos de un segundo, sin ofrecer retomarlo. Con enlaces ?b= de las guías pasa lo mismo si tocas la pantalla antes de que cargue el catálogo.
- **Arreglo:** Tomar como punto de partida el estado que deja la URL (?class= o ?b=) y no guardar hasta un cambio real, sin depender de si hubo un toque. Volver a ofrecer el borrador en visitas con ?class=.
- **Dónde:** `src/features/share/buildDraft.ts:100`, `src/features/share/buildDraft.ts:94`
- **Cómo se reproduce:** The player has an unpublished draft from an earlier visit, lands on a class guide (for example from a search) and follows its planner button, which links to ?class=&lt;id>.

<a id="h16"></a>

### 16 · Editar una build propia desde una colección pierde pasivas, transformación del arma, firmas y bono de mascota

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** La build se abre recortada pero enlazada a la publicada. Al pulsar Actualizar se guarda la versión incompleta; la completa solo queda en el historial de 3 versiones.
- **Arreglo:** En openInWorkshop, pedir siempre la build completa con fetchBuildById, también para el dueño. Si falla, ir a la página de la build y no abrir la versión ligera.
- **Dónde:** `src/features/library/LibraryParts.tsx:156`
- **Cómo se reproduce:** Signed in, open one of your collections that contains one of your own builds, and click Edit on its card. Then press Update in the planner.

<a id="h61"></a>

### 61 · Importar una orden con build y deshacer pierde el enlace a tu build publicada

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Al guardar se crea un duplicado que gasta un espacio, y un remix pierde su origen.
- **Arreglo:** En applyOrder, guardar linkedBuildId y forkOf y restaurarlos en el deshacer. Para Ctrl+Z, registrar los enlaces previos como hace el reinicio.
- **Dónde:** `src/features/optimizer/useForge.ts:924`
- **Cómo se reproduce:** While editing your own published build, import a shared Forge order that includes a build, then click the import's Undo or press Ctrl+Z.

<a id="h62"></a>

### 62 · Ctrl+Shift+Z no rehace y Ctrl+Z falla con Bloq Mayús

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El atajo anunciado en el botón y en la página de atajos no hace nada en Windows y Linux. Ctrl+Y sí funciona.
- **Arreglo:** Comparar e.key.toLowerCase() en useHistory.ts.
- **Dónde:** `src/store/useHistory.ts:23`
- **Cómo se reproduce:** On Windows or Linux, undo something and press Ctrl+Shift+Z, the shortcut shown in the Redo tooltip and on the Shortcuts page. Or press Ctrl+Z with Caps Lock on.

<a id="h63"></a>

### 63 · Con dos pestañas abiertas se borran favoritos

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** La segunda pestaña escribe su lista vieja encima, sin aviso.
- **Arreglo:** Releer localStorage dentro de toggle antes de aplicar el cambio y escuchar el evento 'storage'.
- **Dónde:** `src/store/useFavorites.ts:40`
- **Cómo se reproduce:** Open the planner in two tabs. Star items in tab A, then star any item in tab B without reloading it.

<a id="h64"></a>

### 64 · Escribir el nombre de la build agota el historial de deshacer

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Cada letra ocupa uno de los 40 pasos, y un nombre largo deja inalcanzables los cambios de equipo anteriores.
- **Arreglo:** Unir en una sola entrada los cambios seguidos que solo tocan nombre o firma.
- **Dónde:** `src/store/historyStore.ts:86`
- **Cómo se reproduce:** Change some gear, open Identity and type a build name of about 40 characters (60 are allowed), then try to undo the gear changes.

<a id="h65"></a>

### 65 · Refrescar con el catálogo caído y elegir clase borra la build

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** La pantalla parece vacía y no avisa que hay una build esperando. Si eliges clase y recargas, la URL y el borrador quedan sobrescritos.
- **Arreglo:** No escribir la URL ni el borrador mientras haya una build pendiente de aplicar, y ocultar el selector de clase. Alternativa: aplicarla sin esperar el catálogo, cuidando las Dracorunas.
- **Dónde:** `src/features/share/useBuildUrl.ts:110`
- **Cómo se reproduce:** 1. Have an unpublished build open (address has ?b=). 2. Refresh with a bad connection so the catalog fails or is slow. 3. The planner shows no class and the class picker, with nothing saying a build is waiting. 4. Pick a class. 5. Reload or close the tab before the catalog has loaded.

<a id="h66"></a>

### 66 · Publicar en una conexión lenta puede devolverte al planificador

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** La build sí se publicó, pero parece que no pasó nada. Ocurre si la página de la build tarda más de unos 0,4 s en cargar.
- **Arreglo:** En syncRouter (useBuildUrl.ts:101), no navegar mientras haya otra navegación pendiente y reintentar si termina en la misma página.
- **Dónde:** `src/features/share/useBuildUrl.ts:101`
- **Cómo se reproduce:** Publish a new build (or update one after changing its name) on a slow connection, so the build page's code takes more than about 400 ms to download.

<a id="h68"></a>

### 68 · La ventana Publicar queda bloqueada si la build enlazada ya no existe

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Tras borrar la build o usar el borrador de otra cuenta, todo queda desactivado con 'Cargando'. No hay error ni salida evidente. Con un fallo de red se destraba al reabrir.
- **Arreglo:** Si no hay datos ni error, limpiar linkedBuildId y publicar como nueva. Si hay error, mostrarlo con reintento. Limpiar también el enlace al borrar esa build.
- **Dónde:** `src/features/publish/PublishModal.tsx:170`
- **Cómo se reproduce:** Case a: publish or open your own build in the workshop, delete it from My builds, go back to the workshop and press Update. Case b: open the Update window while the connection drops for one request.

<a id="h69"></a>

### 69 · Abrir Actualizar sin sesión lista crea un duplicado marcado como remix de tu propia build

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** La original no se actualiza y se gasta un espacio. Pasa si la sesión venció y entras desde esa misma ventana.
- **Arreglo:** En el prellenado de PublishModal, no hacer nada sin usuario y cancelar respuestas de una sesión anterior.
- **Dónde:** `src/features/publish/PublishModal.tsx:173`
- **Cómo se reproduce:** Your own public build is open in the workshop with ?edit=&lt;id> (or resumed from the local draft) while you are signed out, for example after the session expired. Press Update, get the sign-in prompt, sign in, then publish. It also happens if Update is pressed after a reload while the session is still loading.

<a id="h70"></a>

### 70 · No se puede publicar un remix si borraron la original

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Cada intento falla con un error genérico y no hay forma visible de quitar el vínculo.
- **Arreglo:** En publishBuild, si falla con el código 23503 de fork_of, reintentar una vez sin fork_of.
- **Dónde:** `src/features/publish/PublishModal.tsx:245`
- **Cómo se reproduce:** Open someone's public build as a remix (?fork=&lt;id>, also kept in the local draft), and its author deletes the original before you press Publish.

<a id="h72"></a>

### 72 · Renombrar la build en el planificador se pierde al actualizar

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Se guarda con el nombre viejo y el planificador también vuelve a él. El único indicio es el campo de nombre de la ventana.
- **Arreglo:** Recordar el nombre con el que se cargó y usar el del servidor solo si el jugador no lo cambió.
- **Dónde:** `src/features/publish/PublishModal.tsx:179`
- **Cómo se reproduce:** Open your own published build in the workshop, change its name in the name and level window, press Update and confirm.

<a id="h76"></a>

### 76 · La ventana 'Restaurar versión' puede aplicar la versión de una build sobre otra

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Si vas atrás con la ventana abierta entre dos builds tuyas, confirmar sobrescribe la equivocada. Se recupera desde el historial.
- **Arreglo:** Cerrar restoreTarget y shareOpen al cambiar de build, y filtrar también por build_id en loadVersionSnapshot y en su caché.
- **Dónde:** `src/pages/BuildDetailPage.tsx:332`
- **Cómo se reproduce:** Own builds A and B. Go from B's page to A's page inside the app (for example through the remix link), click Restore on a version of A, then press browser Back with the dialog open. Confirm in the dialog that reappears on B.

<a id="h81"></a>

### 81 · Cambiar el usuario y fallar al guardar el resto borra la biografía escrita

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El mensaje dice que los cambios siguen ahí, pero los campos vuelven a los valores viejos.
- **Arreglo:** En AccountPage.tsx:113, separar en un efecto por campo con su propia dependencia.
- **Dónde:** `src/pages/AccountPage.tsx:115`
- **Cómo se reproduce:** On /account, change the username and also the bio or display name, then Save. The username update succeeds and the second request fails (network drop, timeout, server error).

<a id="h144"></a>

### 144 · Con el almacenamiento lleno o bloqueado fallan favoritos y ajustes

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La estrella, el modo 2D/3D, el sonido y el lado de la barra no responden y lanzan un error.
- **Arreglo:** Capturar el error de escritura, conservar el valor en memoria y avisar igual, como hace noticeSettings. Incluir el cambio de tema.
- **Dónde:** `src/store/useFavorites.ts:40`, `src/lib/motionSettings.ts:22`
- **Cómo se reproduce:** Browser storage is full or blocks writes, and the player clicks the star on an item.

<a id="h147"></a>

### 147 · Un fallo al guardar etiquetas se muestra como éxito y puede borrarlas

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La build queda sin etiquetas y desaparece de esos filtros, sin aviso.
- **Arreglo:** Comprobar el error de setBuildTags y avisar. Insertar las nuevas antes de borrar las viejas.
- **Dónde:** `src/features/publish/PublishModal.tsx:232`
- **Cómo se reproduce:** Publish, update or duplicate a build with tags when the tag request fails, for example because the connection drops right after the build itself is saved.

<a id="h149"></a>

### 149 · Cancelar mientras se publica no cancela y puede enlazar otra build

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La build se publica igual. Si abriste otra mientras tanto, queda enlazada a la publicada.
- **Arreglo:** Bloquear Cancelar mientras se guarda y enlazar solo si el planificador sigue con la build enviada.
- **Dónde:** `src/features/publish/PublishModal.tsx:257`
- **Cómo se reproduce:** Press Publish on a slow connection, press Cancel while it says it is publishing, then reset the workshop or open another build before the request finishes.

<a id="h151"></a>

### 151 · Tu build abierta desde Guardados se publica como remix de sí misma

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Crea una segunda build y gasta un espacio en vez de actualizar la original.
- **Arreglo:** En openInWorkshop, usar edit cuando la build pertenece al usuario.
- **Dónde:** `src/pages/MyBuildsPage.tsx:241`
- **Cómo se reproduce:** Bookmark one of your own public builds, open My builds > Bookmarks, click 'Open in workshop', change something and publish.

<a id="h198"></a>

### 198 · El 'Deshacer' de los avisos revierte otra acción

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Si ya empezaste otra build, quita tu último cambio en lugar de recuperar la anterior.
- **Arreglo:** Ligar el botón a su propia copia o quitar el aviso en cuanto haya otro cambio.
- **Dónde:** `src/features/workshop/resetBuild.ts:21`
- **Cómo se reproduce:** Reset the build, pick a class and equip an item within 8 seconds, then press 'Undo' on the 'Build reset' message that is still showing. The same applies after loading a recommended build and then changing one piece.

<a id="h199"></a>

### 199 · Ctrl+Z cambia la build detrás de ventanas abiertas

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Con la Forja, Compartir o Publicar abiertos, el planificador cambia sin que lo veas.
- **Arreglo:** Ignorar el atajo solo en esas ventanas, manteniéndolo en forjamagia y características.
- **Dónde:** `src/store/useHistory.ts:18`
- **Cómo se reproduce:** Open The Forger, Share or Publish with focus on any button (for example after clicking a tag in Publish), then press Ctrl+Z.

## L2 · Datos del juego, caché y publicación

<a id="h2"></a>

### 2 · version.json queda en caché un día: el JS nuevo usa el catálogo del parche anterior

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Tras cada parche, quien entró en las últimas 24 h carga código nuevo con ítems viejos: faltan ítems y una build puede publicarse con una versión de origen equivocada, que es inmutable. El aviso de recargar no lo arregla. La cabecera real de producción no se consultó.
- **Arreglo:** Agregar `! Cache-Control` bajo /data/version.json en public/_headers y pedir ese archivo con cache: 'no-cache' en loadVersion. Hacer que headers.test.ts combine todas las reglas y comprobarlo con un curl -I después del deploy.
- **Dónde:** `public/_headers:42`
- **Cómo se reproduce:** A player opens the site in Chrome or Edge, a game-data update deploys, and they come back or reload within 24 h of that earlier visit.

<a id="h17"></a>

### 17 · La actualización horaria puede publicar un catálogo vacío o sin stats y no corregirse sola

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Si el proveedor falla el día del parche, como ya pasó en 3.7.1.0, todo el sitio queda sin stats. Aunque el proveedor lo corrija, el job dice 'Up to date' hasta que alguien lo fuerce a mano.
- **Arreglo:** Quitar la condición `BETA &&` del control en fetch-data.ts:135 y validar todos los idiomas antes de escribir. Poner mínimos también en fetch-passives y fetch-legendary-pets.
- **Dónde:** `scripts/fetch-data.ts:135`
- **Cómo se reproduce:** A new game version appears while api.dofusdu.de returns items without `effects`, or an empty list, with HTTP 200. The provider did this at the 3.7.1.0 release (ROADMAP M70).

<a id="h30"></a>

### 30 · Los datos corregidos sin cambio de versión del juego no llegan a quienes ya visitaron el sitio

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** El JS nuevo lee el JSON viejo durante un día, y puede repetirlo una vez en la semana siguiente. Condiciona esta ola: los arreglos de hechizos y condiciones no llegarían a tiempo a los jugadores que vuelven.
- **Arreglo:** Calcular un hash de public/data al compilar y usarlo como ?v= en todos los archivos, incluidos hechizos y class-gear.json. Publicarlo antes o junto con los arreglos de datos.
- **Dónde:** `src/store/dataStore.ts:51`
- **Cómo se reproduce:** A release changes public/data/* while gameVersion stays the same (an ETL fix), and the player loaded the site before that release.

<a id="h31"></a>

### 31 · Tras una caída de red, es/fr/pt necesitan pulsar Reintentar hasta cuatro veces

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El botón vuelve a dar error aunque la red ya funcione. Está en dev y no en main, así que se puede arreglar antes de publicar 0.4.69.
- **Arreglo:** En prefetchLocalized (loaders.ts:175), descartar la entrada si la descarga falla o no es ok. Agregar un test con los tres archivos fallando y un solo reintento.
- **Dónde:** `src/data/loaders.ts:175`
- **Cómo se reproduce:** First load in Spanish, French or Portuguese while the connection drops, or while the localized files return 503. The connection then recovers and the player presses Retry.

<a id="h103"></a>

### 103 · El procedimiento documentado para restaurar el respaldo no funciona

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** 27 de 40 tablas se cargarían antes que sus dependencias, y las tablas con datos iniciales chocarían. El respaldo tiene los datos, pero seguir la guía falla. Es un análisis, no se restauró nada.
- **Arreglo:** Documentar y automatizar una restauración: primero auth, vaciar tablas sembradas y cargar con session_replication_role = replica. Probarla en un Supabase local y comparar cantidades.
- **Dónde:** `docs/DATABASE.md:2974`
- **Cómo se reproduce:** The database is lost. The owner creates a new Supabase project from schema.sql and runs the documented command on a dump from .github/workflows/db-backup.yml:72-74: `pg_restore --data-only --schema=public --disable-triggers --no-owner`.

<a id="h104"></a>

### 104 · El anuncio de Discord sale antes de que el sitio esté desplegado

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Pasa en cada versión, con 4 o 5 minutos de diferencia. En 0.4.68 el build falló y la versión anunciada tardó cerca de una hora en estar.
- **Arreglo:** En release.yml, esperar a que el check 'Workers Builds: dofus-forge' termine bien antes de publicar, como ya hace performance.yml.
- **Dónde:** `.github/workflows/release.yml:113`
- **Cómo se reproduce:** A dev -> main PR with a new VERSION is merged. release.yml starts on that push, while Cloudflare builds and deploys the same commit separately.

<a id="h105"></a>

### 105 · El bench de la Forja da verde aunque un cambio de TypeScript empeore las builds

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Ambos lados usan el TypeScript del PR, así que se comparan consigo mismos. Ese verde no prueba que ninguna orden bajó.
- **Arreglo:** Correr el lado base desde un checkout completo del commit base. Como paso menor, avisar en el comentario del PR que ese cambio no queda cubierto.
- **Dónde:** `.github/workflows/forge-bench.yml:269`
- **Cómo se reproduce:** A PR changes only the TypeScript that builds the engine's input, such as src/features/optimizer/dracoCatalog.ts, forgeConfig.ts or forgeDamage.ts, and makes the Forge find worse builds.

<a id="h191"></a>

### 191 · El límite de tiempo de la base no cubre una respuesta que se corta a mitad

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La carga puede quedar girando indefinidamente. Es poco frecuente.
- **Arreglo:** Leer el cuerpo dentro de timeoutFetch antes de cancelar el temporizador, cuidando 204, 205 y 304.
- **Dónde:** `src/lib/timeoutFetch.ts:16`
- **Cómo se reproduce:** A PostgREST response sends its headers and then stalls mid-body, e.g. a phone losing signal during a long build list.

<a id="h194"></a>

### 194 · El CI puede aceptar un motor WASM desactualizado

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Si el Rust cambia de nuevo en el mismo PR sin recompilar, saldría sin ese cambio. No ha pasado y el binario actual está al día.
- **Arreglo:** Guardar un hash del código Rust junto al WASM y compararlo en el CI.
- **Dónde:** `.github/workflows/optimizer-rust.yml:94`
- **Cómo se reproduce:** In one dev -> main PR, commit A changes rust-optimizer/src and rebuilds the WASM. Commit B changes rust-optimizer/src again without rebuilding, and the JS bindings stay the same.

<a id="h195"></a>

### 195 · Una descarga fallida deja las guías de es, fr y pt en el parche anterior

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El job solo revisa el archivo en inglés y no reintenta. Hoy los cuatro archivos están al día.
- **Arreglo:** Comprobar la versión de los cuatro archivos o escribirlos solo cuando todos se descargaron.
- **Dónde:** `scripts/fetch-class-guide.ts:77`
- **Cómo se reproduce:** During a new-version refresh, es.json, fr.json or pt.json fails to download once, after the English guide file has been written. The script has no retry.

<a id="h196"></a>

### 196 · Forzar la actualización de datos no rehace las guías ni las notas de parche

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Quedan builds de ejemplo calculadas con datos viejos hasta la siguiente versión.
- **Arreglo:** Pasar --force a class-patch y forge:guides en update-data.yml, y sumar un hash del equipo y los sets a la clave.
- **Dónde:** `.github/workflows/update-data.yml:141`
- **Cómo se reproduce:** The provider corrects item or spell data without changing the game version, and the owner runs Update Game Data with force = true.

<a id="h197"></a>

### 197 · Una pestaña abierta no se entera de los datos nuevos del juego

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Sigue con el catálogo viejo y puede mezclarlo con hechizos nuevos.
- **Arreglo:** Incluir la versión del juego o el hash de datos en /version.json y compararlo en UpdateBanner. Hacerlo junto con el arreglo de caché.
- **Dónde:** `src/components/UpdateBanner.tsx:49`
- **Cómo se reproduce:** A tab stays open across an automatic game-data deploy, and the player then opens a class whose spells were not loaded yet.

## L3 · Reglas del juego en la Forjadora y el planificador

<a id="h3"></a>

### 3 · Con Dracorunas apagadas, la Forja ignora los topes de PA/PM, los sets primordiales y las conversiones de piezas fijadas

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** La Forja dice que cumple mínimos que el planificador niega (por ejemplo 6 PM contra 4 a nivel 50) y a veces elige una build peor. También afecta a las 8 builds de nivel 20 y 50 de las guías. La opción viene encendida, así que hay que apagarla. El roadmap marca los topes como resueltos, pero ese arreglo solo está en forge-next.
- **Arreglo:** Con la puerta 3.8 abierta, pasar siempre por prepareDracoCatalog, con la lista de conversiones vacía si la opción está apagada, tanto en useForge y el worker como en bench/forge/prepare.ts. Medir la velocidad porque se desactiva la poda, y regenerar class-gear.json con --force. Antes, resolver en el juego si las stats del set primordial y su Dofus se suman: una guía de 3.8 dice que sí, contra la regla actual del planificador.
- **Dónde:** `src/features/optimizer/useForge.ts:768`, `rust-optimizer/src/forge.rs:933`, `rust-optimizer/src/forge.rs:929`, `bench/forge/guide.ts:69`, `src/features/optimizer/dracoCatalog.ts:184`
- **Cómo se reproduce:** Dofus 3.8 data (gate open today). In the Forge options, untick "Search Dracorune conversions" and forge. Any result, pin or locked slot that involves: (a) Zephyvern Wings, Hydragon Sandals, Salamandrake/Umbranima Finery or 2+ pieces of Cire Momore's Curse; (b) 2+ pieces of a primordial set with its linked Dofus (Eresh + Ebony, Guira + Crimson, Elil + Emerald, Ninma + Ochre, Tiama + Turquoise, Utu + Ivory); or (c) a locked slot whose piece already has a Dracorune applied.

<a id="h6"></a>

### 6 · La Forja y las guías recomiendan ítems que no se pueden equipar o combinar (Khardboard, Jiva Necklace, espadas de misión)

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Jiva Necklace (+4 PA, no equipable) sale en 12 de las 32 builds publicadas. Las piezas Khardboard mezcladas con otros sets salen en 20. En ambos casos la Forja dice que las condiciones se cumplen. dofusdude no entrega esas condiciones.
- **Arreglo:** Parche rápido: excluir en obtainable() el set 505, los ids no equipables (2154, 2155, 2156, 6713, 8575 y el resto de la lista) y los de misión activa o mapa (18853, 25235, 29135). Regenerar class-gear.json con --force. Después, importar los criterios de DofusDB, mostrarlos en la ficha y evaluar bien sus alternativas 'o'.
- **Dónde:** `scripts/lib/normalize.ts:205`, `rust-optimizer/src/forge.rs:287`
- **Cómo se reproduce:** Light the Forge for a character around level 50-180 (for example level 60, 9 AP, 150 Intelligence, 800 HP), or open the class guide or the planner's recommended build for any level from 50 to 170.

<a id="h7"></a>

### 7 · 37 ítems con condición 'A o B' se tratan como 'A y B'

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Muchos sombreros, capas, cinturones y botas de nivel 190-200 piden 'PA &lt; 12 o PM &lt; 6'. La Forja los rechaza en builds 12/5 y 11/6 legales, que son objetivos normales. Las fichas también los muestran como si todo fuera obligatorio. Resuelve la pregunta abierta de ROADMAP 'Condiciones O/Y'.
- **Arreglo:** Guardar las condiciones como grupos 'y' de alternativas 'o' en normalize.ts. Evaluarlas así en todos los puntos de forge.rs que las leen, apuntando solo a la alternativa más barata. Mostrar 'o' en ItemCard, ItemSheet, ItemCatalog y SetPage.
- **Dónde:** `scripts/lib/normalize.ts:77`, `scripts/lib/normalize.ts:71`
- **Cómo se reproduce:** Forge with one of the 32 items (Creaking Tree Hat, Wings of Chaos, Slobberpuss' Collar, Crocoring, The Dorado, Koutoulou Mask...) and ask for 12 AP or 6 MP. Or use Archon's Bow, Flinty Daggers, Ice Daggers, Kukri Kura or Sepulchral Sceptre.

<a id="h8"></a>

### 8 · Se permiten runas y exos en 201 ítems marcados como no forjamagueables

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** 26 de las 234 mejores builds del bench llevan runas o exos sobre estos ítems, y la Forja da por cumplidos mínimos imposibles. El planificador tampoco avisa. Para los sets de clase hay fuente escrita; para Khardboard y los sets bajos de 3.8 se deduce del campo `enhanceable`.
- **Arreglo:** Conservar `enhanceable: false` en fetch-data.ts, mandar forge_locked al motor en ambos caminos y bloquear RuneModal con el motivo. No necesita tocar Rust. Probar antes una pieza Khardboard en el juego y regrabar el bench.
- **Dónde:** `rust-optimizer/src/forge.rs:882`
- **Cómo se reproduce:** Any Forge order whose best build uses such an item: Khardboard set, class sets, 3.8 Tenian/Charcosaur/Zephyvern/Salamandrake/Hydragon/Prismancient/Umbranima low-level sets, Fiery Tongue Sword, Danaba's Blade, Spirit Bamboo Staff. In the planner: equip Khardboard Gelano and press R, then add AP +1.

<a id="h9"></a>

### 9 · Los exos de PA, PM y alcance se suman entre piezas, pero el juego cuenta uno de cada tipo

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Si conservas un anillo con exo de PA y pides 12 PA, la Forja pone otro exo de PA y dice que cumple; en el juego quedan 11. El jugador paga un exo inútil. Lo confirma el texto del cliente 3.8.4.9, así que no hace falta prueba.
- **Arreglo:** Una función común que deje un solo exo de PA, PM y alcance por personaje, aplicada antes de las Dracorunas en buildStats y en la tarjeta del Worker. Al preparar la orden, desactivar el tipo de exo que ya trae una pieza conservada. Avisar en RuneModal y en /runes.
- **Dónde:** `src/engine/runes.ts:64`
- **Cómo se reproduce:** Planner: add an AP rune to hat, cape and belt, none of which has a native AP line. Forge: keep a ring that already has your AP exo, leave the AP exo enabled (the default) and ask for one AP more than the build has.

<a id="h10"></a>

### 10 · Las pasivas de combate de PA, PM y alcance se recortan al tope 12/6/6

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Una build de 12 PA con Ocre muestra 12 en combate en vez de 13, y la misma pantalla dice que se puede pasar el tope. La Forja no les da valor en builds topadas. Los textos del juego dicen que el límite es solo del equipo.
- **Arreglo:** Aplicar el tope al equipo y sumar la pasiva encima, en passives.ts y en Rust (vector aparte, con las condiciones evaluadas sin pasivas). Ajustar dracoforgeGate.test.ts y correr el bench. Los topes rebajados de ítems (7 PA, 4 PM) esperan la prueba en el juego.
- **Dónde:** `src/engine/passives.ts:318`
- **Cómo se reproduce:** Any build with 12 AP, 6 MP or 6 Range from gear plus an active AP, MP or Range passive (Ochre, Abyssal, Prysipitate, Pryssure, Thousand-League, Ganymede, pet bonuses such as Leopena or Neye). Turn on 'In combat', or forge with passives counted.

<a id="h11"></a>

### 11 · Con objetivo de Daño general, la Forja pone runas sin nombre que se pierden y marca mínimos falsos

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** En órdenes con el stat Daño y las opciones por defecto, las piezas con Ébano pierden su runa al cargar. Con un mínimo exigente, todas las builds dicen que cumplen y ninguna llega (105 de 110). Las órdenes de daño elemental no lo sufren.
- **Arreglo:** Agregar `"damage" => "Damage"` en rune_stat_name() (forge.rs:170) y recompilar los dos WASM. Añadir un test de que ninguna runa posible quede sin nombre.
- **Dónde:** `rust-optimizer/src/forge.rs:170`, `rust-optimizer/src/forge.rs:3261`
- **Cómo se reproduce:** Any order that scores the general 'Damage' stat with the default options (transcendence on, Dracorunes on). Example: AP 11, MP 5, Damage 110, HP 3000, level 200.

<a id="h20"></a>

### 20 · Las builds de nivel 200 de las guías pierden 19 de sus 43 Dracorunas

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** 7 de las 8 builds rinden menos de lo que la Forja calculó, hasta 120 puntos de la característica principal. La página marca como convertidas piezas que no lo están. Es la causa de lo anotado en ROADMAP como 'Dracorunas en arma y escudo'.
- **Arreglo:** Guardar la variante completa en bench/forge/prepare.ts y devolver cada runa a su stat de origen en guide.ts, como hace normalizeDracoResult. Subir SCHEMA, regenerar class-gear.json y agregar un test de conversiones aceptadas.
- **Dónde:** `bench/forge/guide.ts:113`
- **Cómo se reproduce:** Open a class guide and load the level-200 fire, water or air build, or any level-200 PvP build, into the planner. Or use the planner's recommended-build offer at level 200.

<a id="h21"></a>

### 21 · Las líneas 'Air damage' en minúscula rompen Dracorunas de armas y el Ébano

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Convertir un arma desde Aire borra su daño elemental fijo en 92 armas (185 conversiones), aunque la vista previa lo muestre. Con Ébano, las runas de daño de Aire no suman en 374 ítems. La Forja tiene la misma pérdida.
- **Arreglo:** Normalizar el efecto 47 a 'Air Damage' al cargar los datos, cubriendo planificador, Worker, Forja y bench. Alternativa: devolver el nombre canónico en transformDracorune, dracoruneRole y dracoruneTouches, y unir las runas por clave de stat.
- **Dónde:** `src/engine/stats.ts:111`, `src/engine/dracorunes.ts:110`, `src/engine/dracorunes.ts:34`
- **Cómo se reproduce:** Equip a weapon with a passive "+X Air damage" line and apply an Earth, Fire or Water Dracorune from Air. Example: Mallard's Mallet (id 13894), Air to Earth.

<a id="h33"></a>

### 33 · El planificador no cuenta la pasiva de Dofus que otorga un set primordial

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Con 2 piezas de Guira, Ninma, Tiama o Eresh sin su Dofus, faltan +10% de daño o +1 PA en la vista de combate y no hay control para activarlo. La Forja sí lo cuenta, así que la build cargada muestra menos.
- **Arreglo:** Pasar los sets a passiveBonus en useCombatStats y PassivesPanel. Agregar los Dofus otorgados a los paneles, a useHasPassives y a passiveStateFor, también en la página de la build.
- **Dónde:** `src/store/useCombatStats.ts:18`
- **Cómo se reproduce:** Wear 2+ pieces of Ninma's Memories (grants the Ochre passive) or Eresh's Scars (grants the Ebony passive) without the Dofus. Forge with passives counted and Dracorunes on, load the result, and switch the planner to In combat.

<a id="h38"></a>

### 38 · Con daño elemental como objetivo, la Forja no valora runas de daño en piezas con Ébano

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Deja la pieza sin runa o con una peor, y puede perder la mejor build. Las builds entregadas son válidas, pero no óptimas.
- **Arreglo:** Sumar la runa de Daño general a los cinco totales elementales en stat_gain, la colocación y las runas forzadas. Publicar junto con el arreglo de runas sin nombre, o esas runas se perderían.
- **Dónde:** `rust-optimizer/src/forge.rs:2071`
- **Cómo se reproduce:** Forge an order with elemental damage goals (Earth/Fire/Water/Air Damage) and Dracorunes and transcendence on, where an Ebony piece ends up in the build.

<a id="h40"></a>

### 40 · Un nivel máximo de ítem bajo deja vacíos los nueve espacios de equipo

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Con un personaje de 180 o más y máximo de ítem menor a 60, la Forja entrega solo mascota y Dofus, sin explicar. El roadmap lo da por arreglado, pero se revirtió de dev.
- **Arreglo:** Calcular level_floor con max_level en vez del nivel del personaje (forge.rs:1082) y recompilar.
- **Dónde:** `rust-optimizer/src/forge.rs:1082`
- **Cómo se reproduce:** Level 200 character, max item level set to 50 (any value from 1 to 59).

<a id="h107"></a>

### 107 · La Dofusteuse no mueve las stats derivadas en el planificador

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Con +400 de Agilidad, la Forja muestra 40 más de placaje y huida que el planificador; también difieren iniciativa, prospección y pods. Afecta a un solo ítem.
- **Arreglo:** En withPassives, sumar la diferencia de las stats derivadas. Hacer antes la prueba en el juego para confirmar qué lado acierta.
- **Dónde:** `src/engine/passives.ts:302`, `src/engine/passives.ts:304`, `src/engine/passives.ts:303`, `src/engine/passives.ts:306`
- **Cómo se reproduce:** Equip Dofusteuse (id 958) and enable its +400 characteristic passive in the planner. Compare with a Forge result that counts passives.

<a id="h109"></a>

### 109 · El mismo anillo de set en los dos espacios se cuenta distinto según la pantalla

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Solo en builds o enlaces viejos. Los paneles y la Forja cuentan dos piezas y las stats una. Si se fijan ambos, la Forja devuelve una build casi vacía.
- **Arreglo:** Quitar el anillo repetido y sus runas al cargar un snapshot, y contar ids distintos en los paneles. Resuelve la duda del roadmap.
- **Dónde:** `rust-optimizer/src/stats.rs:145`, `src/features/equipment/SetBonusesPanel.tsx:28`
- **Cómo se reproduce:** Load an old saved build or share link with the same set ring in both ring slots (applySnapshot does not run releaseConflicts), lock both rings and forge.

<a id="h110"></a>

### 110 · Runas olvidadas en un espacio vacío cuentan si se fija ese espacio

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La Forja suma stats de un anillo que ya no llevas. Requiere una secuencia rara.
- **Arreglo:** Enviar solo runas de espacios con ítem y borrar las del espacio que vacía releaseConflicts.
- **Dónde:** `rust-optimizer/src/forge.rs:955`
- **Cómo se reproduce:** Put a set ring with runes in ring slot 1, then equip the same ring in slot 2. The planner empties slot 1 but keeps its runes. Lock the empty slot 1 and forge.

<a id="h113"></a>

### 113 · El Ébano da 1 de Potencia menos en valores exactos como 90

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Error de redondeo de un punto en 8 ítems, o más si llevan runas.
- **Arreglo:** Usar Math.floor(valor * 7 / 10) en dracorunes.ts:93.
- **Dónde:** `src/engine/dracorunes.ts:93`
- **Cómo se reproduce:** Equip Gates of Bonta (hat, best characteristic 90) and apply the Ebony Dracorune.

<a id="h114"></a>

### 114 · Las Botas de Mil Leguas ofrecen un '-1 PM' que el juego nunca aplica

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Quien elige esa opción pierde 1 PM que no corresponde.
- **Arreglo:** Dejar solo la opción +2 PM y convertir el valor guardado 2 en 0.
- **Dónde:** `src/engine/passives.ts:101`
- **Cómo se reproduce:** Equip Thousand-League Boots (20363) and open Combat passives.

<a id="h115"></a>

### 115 · El modo 'Al máximo' da a Rykke Errel's Bravery su peor caso

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La capa se puntúa con -10% de daño a distancia y la Forja la evita.
- **Arreglo:** En maxPassiveState, dejar en 0 los controles cuyo efecto por acumulación es solo negativo.
- **Dónde:** `src/features/optimizer/forgePassives.ts:35`
- **Cómo se reproduce:** Forge with 'Count item passives: At their best' and a goal of % Ranged Damage, with Rykke Errel's Bravery (20361) in the pool.

<a id="h129"></a>

### 129 · El bono de mascota no se revisa al final y puede fallar un mínimo alcanzable

**P3 · esfuerzo M · confirmado**

- **Qué pasa:** Con varios bonos candidatos puede quedar uno que no cumple aunque otro sí. Probado con ítems sintéticos; no se midió la frecuencia.
- **Arreglo:** En la pasada final, evaluar cada bono, y ninguno, junto con los exos.
- **Dónde:** `rust-optimizer/src/forge.rs:2102`
- **Cómo se reproduce:** Two or more pet legendary bonuses picked, where one feeds a characteristic goal that points alone would cover and another gives the AP or MP that is really missing. Also a single bonus that pushes a stat over a strict cap.

## L4 · Hechizos, armas y daño

<a id="h4"></a>

### 4 · El grado de los hechizos se elige con niveles inventados (50/100/125/150/200)

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Entre nivel 50 y 198 muchos hechizos muestran un grado que el personaje no tiene. A nivel 100 fallan los 480 hechizos de clase desbloqueados, siempre hacia arriba. También se ofrecen hechizos sin aprender. Afecta a la hoja, la arena y el modo daño; a nivel 199-200 está bien.
- **Arreglo:** Exportar minPlayerLevel por grado en fetch-spells.ts y elegir el grado por hechizo en SpellsPanel, PvpArena y forgeDamage. Marcar o excluir los no aprendidos y mostrar solo los grados que existen.
- **Dónde:** `src/features/spells/spellCalc.ts:8`, `scripts/fetch-spells.ts:473`
- **Cómo se reproduce:** Any build between level 50 and about 198 with a class selected. Example: level 100 Cra, Retreat Arrow.

<a id="h5"></a>

### 5 · Curas, retiros de característica o resistencia y daño por % de vida se importan como daño elemental

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Una cura total aparece como golpe de 700, Backlash sale unas tres veces más alto y Crobak Call vale el doble. El modo daño elige estos hechizos solo en órdenes de Fuerza, así que promedia golpes falsos. El daño por % de vida crece con Fuerza y no con la vida.
- **Arreglo:** En fetch-spells.ts, aceptar como daño solo las acciones 91-100, 1013 y 1016 (2822/2832 en su propio paso). Emitir las curas como tipo propio, el % de vida como tipo sin escalar y los retiros como efectos. Aplicarlo también a los críticos, regenerar y corregir los tests que suman robo y cura.
- **Dónde:** `scripts/fetch-spells.ts:261`, `src/features/spells/spellView.ts:298`, `scripts/fetch-spells.ts:264`
- **Cómo se reproduce:** Open the spell sheet, the PvP arena or the Forge damage mode with Feca, Eniripsa, Foggernaut, Enutrof, Eliotrope and others. Example: Feca Backlash with 600 Strength, or Eniripsa Word of Recovery.

<a id="h22"></a>

### 22 · Los hechizos de rango 0-N se calculan siempre como cuerpo a cuerpo

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Sword of Iop, Boomerang Arrow y más de cien hechizos ignoran el % de daño a distancia y ganan con el de cuerpo a cuerpo. La Forja busca entonces el equipo equivocado. Un revisor lo dejó dudoso por falta de fuente, pero otro halló la regla en los textos del cliente: decide la distancia al objetivo.
- **Arreglo:** En rangeKind, devolver 'ranged' siempre que el alcance máximo sea 2 o más. Idealmente, añadir un interruptor 'adyacente'.
- **Dónde:** `src/features/spells/spellCalc.ts:48`
- **Cómo se reproduce:** A build with % Ranged Damage and a spell of range 0-N. Example: Iop with 1000 Strength and +50% Ranged, Sword of Iop (0-8) cast from 6 cells.

<a id="h23"></a>

### 23 · El bono de alcance se suma también a hechizos de alcance fijo

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Con +6 de alcance, Iop's Wrath aparece con rango 1-7 en vez de 1. Unos 527 de 812 hechizos con rango muestran un alcance falso. Solo afecta al rango mostrado, no al daño.
- **Arreglo:** Escribir rangeModifiable con el bit 64 de m_flags en buildLevels, guardando también el false, y regenerar. Eso corrige además el error contrario en itemSpellModifiers.ts:87.
- **Dónde:** `scripts/fetch-spells.ts:476`, `src/features/spells/spellView.ts:365`
- **Cómo se reproduce:** Any build with bonus Range and a fixed-range spell. Example: Cra Destructive Bolts (range 1-3) with +6 Range.

<a id="h24"></a>

### 24 · Los hechizos de 'mejor elemento' se calculan siempre con Fuerza

**P1 · esfuerzo L · confirmado**

- **Qué pasa:** Con 1000 de Inteligencia, Intimidation muestra 8-10 en vez de 88-110. Los robos de mejor elemento (Vajra, Kyrja) no tienen fila de daño. Afecta a unos 24 hechizos en builds que no son de Fuerza.
- **Arreglo:** Marcar las líneas 2822, 2828 y 2832 como mejor o peor elemento al importar y resolverlas con bestElement() en hoja y arena. En la Forja hay que resolverlo por build candidata en Rust; como paso intermedio, usar el elemento jugado de la orden.
- **Dónde:** `scripts/fetch-spells.ts:180`, `src/features/spells/spellDamage.ts:12`, `scripts/fetch-spells.ts:282`
- **Cómo se reproduce:** A build whose best characteristic is not Strength, with a best-element spell. Example: Forgelance with 1000 Chance and 0 Strength, Heroic Charge or Vajra.

<a id="h25"></a>

### 25 · El total del hechizo suma golpes que no ocurren juntos

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Los nueve totales que muestra hoy la hoja están mal: Therapy da 46-50 por un golpe de 23-25 y Misfortune 72-78 por 41-45. Los cuatro de Eliotrope también valen doble en el modo daño y en las guías.
- **Arreglo:** Dejar fuera del total las líneas con display y mostrarlas aparte como 'después o con condición'. Tratar un robo y un daño iguales como alternativas en la hoja, forgeDamage y las guías, como ya hace la arena.
- **Dónde:** `src/features/spells/spellView.ts:281`
- **Cómo se reproduce:** Eliotrope Sinecure, Therapy, Affliction or Lazybeam; Ecaflip Misfortune, Nerve, Fate of Ecaflip or Peril; Cra Boomerang Arrow.

<a id="h26"></a>

### 26 · Hechizos que golpean dos veces se muestran y cuentan como un solo golpe

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Cataract, Ember, Telluric Lances, Celestial Wave y Boomerang Daggers aparecen con la mitad de su daño en hoja, arena, Forja y guías.
- **Arreglo:** En fetch-spells.ts, guardar un número de golpes cuando dos líneas son idénticas en máscara, zona, disparador y valores. Multiplicar por él en totales, Forja, arena y guías. Conviene ver antes el registro de combate.
- **Dónde:** `src/features/spells/spellCalc.ts:73`
- **Cómo se reproduce:** Huppermage Cataract, Ember, Telluric Lances or Celestial Wave, at any level.

<a id="h27"></a>

### 27 · Daño de trampas y Potencia (trampas) no cambian nada

**P1 · esfuerzo M · confirmado**

- **Qué pasa:** Una Sram de trampas ve el mismo daño con o sin esas stats, y la Forja no valora el equipo hecho para ella. Afecta a unos 13 hechizos.
- **Arreglo:** Marcar por línea el daño que viene de una trampa (acción 400) y sumar trapPower a la potencia y trapDamage al daño fijo en hoja, arena y motor. Revisar Sticky Bomb y Vendetta. Confirmar la fórmula en el juego.
- **Dónde:** `src/features/spells/spellDamage.ts:79`, `src/features/spells/spellDamage.ts:21`
- **Cómo se reproduce:** Sram with trap gear or runes. Example: 1000 Strength, +100 Trap Damage, +300 Trap Power, Lethal Trap.

<a id="h41"></a>

### 41 · La arena y la Forja ignoran los bonos de hechizo de los ítems

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Con Robbie Hoodie Cap, la hoja y el simulador dan números distintos para el mismo hechizo. También falla la probabilidad de crítico con Ukando Hat.
- **Arreglo:** Aplicar applyItemSpellModifiers en PvpArena con la misma lista de efectos que SpellsPanel. En la Forja, al menos en las cifras de la build y de cada resultado.
- **Dónde:** `src/features/pvp/PvpArena.tsx:85`, `src/features/pvp/PvpArena.tsx:77`
- **Cómo se reproduce:** Cra, level 200, Robbie Hoodie Cap (8636, "Slow-Down Arrow: +6 base damage") equipped. Compare Slow-Down Arrow in the spell panel, the arena and the Forge's damage list. Same with Cape Hulco and Paralysing Arrow, or Ukando Hat (+35% Critical on Lapping Up and Rough Tongue).

<a id="h42"></a>

### 42 · Los glifos de Feca no muestran daño

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Valley, Prairie, Dirt Floor, Scorched Dirt y Distrust aparecen sin daño, aunque su descripción dice que lo hacen.
- **Arreglo:** Resolver las acciones 401 y 402 igual que la 400 en fetch-spells.ts. Marcar esas líneas como daño de inicio o fin de turno para que no cuenten como golpe directo.
- **Dónde:** `scripts/fetch-spells.ts:450`
- **Cómo se reproduce:** Feca: open Valley, Prairie, Dirt Floor, Scorched Dirt or Distrust in the spells panel, or look for them in the Forge's damage spells.

<a id="h43"></a>

### 43 · El 'Total con colisión' suma el golpe sobrio y el ebrio de Pandawa

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Alcoholic Breath muestra 438-486 cuando lo correcto es 234-258 o 270-294. Solo afecta a dos hechizos.
- **Arreglo:** Agregar !hasTiers a showPushTotal en spellView.ts:299.
- **Dónde:** `src/features/spells/spellView.ts:299`
- **Cómo se reproduce:** Pandawa, spells Alcoholic Breath or Melancholy (both grades), with any build.

<a id="h44"></a>

### 44 · La Forja cuenta el golpe cargado de Devouring Arrow como si fuera seguro

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El hechizo de Cra queda sobrevalorado más de dos veces en órdenes de daño de Fuego, contra el propio texto de la Forja.
- **Arreglo:** En damageSpell, con el patrón de robo y descarga, contar el primer robo como hace simulate.ts y mostrar la descarga como nota.
- **Dónde:** `src/features/optimizer/forgeDamage.ts:106`
- **Cómo se reproduce:** Cra level 200, Forge damage mode, Devouring Arrow (32446) in the list or picked in the order.

<a id="h45"></a>

### 45 · Cerberus y Rekop emparejan críticos con la línea equivocada, y Cerberus pierde golpes por nivel de Rabia

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Cerberus muestra un crítico menor que el golpe normal y no enseña los golpes dobles o triples. En Rekop hay críticos de otro elemento. Solo falla la ficha del hechizo.
- **Arreglo:** Emparejar por condición, elemento, tipo, retraso y display, y poner un guion si es ambiguo. En la importación, colapsar solo estados distintos y guardar el número de golpes.
- **Dónde:** `src/features/spells/spellView.ts:254`
- **Cómo se reproduce:** Ouginak, Cerberus (13758) at its last grade, with 1000 Strength.

<a id="h46"></a>

### 46 · El daño de empuje por debajo de nivel 200 probablemente es bajo

**P2 · esfuerzo S · incierto**

- **Qué pasa:** La fórmula se calibró con un solo dato de nivel 200. Si la fórmula alternativa es la correcta, a nivel 50-100 el sitio muestra entre 20 y 45% menos. No se encontró fuente.
- **Arreglo:** Hacer la prueba en el juego antes de tocar nada. Si se confirma, usar floor((nivel/2 + empuje + 32) x casillas / 4) en spellView.ts:261.
- **Dónde:** `src/features/spells/spellView.ts:261`
- **Cómo se reproduce:** Any build below level 200 with a push spell, for example level 100 with 0 Pushback Damage.

<a id="h47"></a>

### 47 · Las armas de alcance 1-2 o más nunca usan el % de cuerpo a cuerpo

**P2 · esfuerzo S · incierto**

- **Qué pasa:** Son 126 armas, casi todas bastones y guadañas. Golpeando pegado, el daño mostrado podría ser incorrecto. El texto del cliente citado para los hechizos (decide la distancia) apoya el hallazgo, pero en armas falta probarlo.
- **Arreglo:** Si la prueba lo confirma, mostrar ambos valores o un interruptor adyacente/distancia para armas y hechizos que alcanzan las dos distancias.
- **Dónde:** `src/features/spells/spellCalc.ts:49`
- **Cómo se reproduce:** Equip any staff (all 94 have range 1-2) with % Melee Damage in the build and read the weapon panel or arena hit.

<a id="h48"></a>

### 48 · El panel del arma omite curas, retiro de PA y robo de PM

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** 71 armas muestran una lista que parece completa pero no lo es. Un arma de cura no enseña que cura.
- **Arreglo:** Agregar filas para los efectos 179, 233, 261 y 278 en weaponView. Mostrar la cura base hasta confirmar cómo escala y corregir los comentarios que llaman 'coste de PA' al 179.
- **Dónde:** `src/features/spells/spellView.ts:429`
- **Cómo se reproduce:** Equip Boogey Wand (7172), Brutatax Wand (15216), Kaiser (233) or Captain Chafer's Daggers (30855) and open Spells and weapon.

<a id="h49"></a>

### 49 · La transformación elemental del arma no aparece en la ficha ni en builds compartidas

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Quien ve la build no sabe que el arma fue transformada ni a qué elemento. Los totales no están mal.
- **Arreglo:** Pasar snapshot.wt.weapon a ItemHoverTooltip y weaponTransforms a ItemSheet e ItemFactsList, reutilizando la conversión de weaponRows.ts.
- **Dónde:** `src/features/equipment/ItemHoverTooltip.tsx:30`
- **Cómo se reproduce:** Transform a neutral weapon to fire at 85%, then click or tap the weapon slot to open its sheet, or save the build and hover the weapon on the build page.

<a id="h99"></a>

### 99 · Las curas de armas aparecen como 'Robo Fuego' o en inglés

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El jugador confunde una cura con un robo de vida. Afecta a 8 armas con cura de Fuego y a 15-23 con 'Neutral heals'.
- **Arreglo:** Crear claves propias para las curas de Fuego y Neutral en los 4 idiomas y apuntar STAT_META a ellas.
- **Dónde:** `src/features/equipment/statDisplay.ts:20`, `src/features/equipment/statDisplay.ts:44`
- **Cómo se reproduce:** Open Boogey Wand (7172) in any language, or Brutatax Wand (15216) in Spanish, French or Portuguese.

<a id="h116"></a>

### 116 · La probabilidad de crítico de los hechizos puede pasar de 100%

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Se lee '130 %' en la ficha. No cambia ningún cálculo.
- **Arreglo:** Limitar a 100 en spellView.ts:375.
- **Dónde:** `src/features/spells/spellView.ts:375`
- **Cómo se reproduce:** A build with 95% Critical and a 20% critical spell, such as Ecaflip Misfortune.

<a id="h117"></a>

### 117 · Las cargas de hechizos no respetan el máximo real

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Frozen Arrow muestra una carga imposible; Distillation y Toxines no enseñan las más altas. No entra en la puntuación de la Forja.
- **Arreglo:** Leer el límite del texto oficial 'stackable N times' y, si falta, usar maxStack solo cuando sea mayor que 1. No tocar Accumulation ni Clock hasta la prueba.
- **Dónde:** `src/features/spells/spellView.ts:237`
- **Cómo se reproduce:** Cra Frozen Arrow in the spell sheet.

<a id="h118"></a>

### 118 · 74 descripciones de hechizos muestran código crudo

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Se lee '{{spell,23876,1::...}}', sobre todo en Huppermage y Xelor, también en las guías.
- **Arreglo:** Aplicar cleanFormattedText a las descripciones en fetch-spells.ts y quitar también etiquetas sprite y b.
- **Dónde:** `scripts/fetch-spells.ts:857`
- **Cómo se reproduce:** Huppermage, Spells panel, Elemental Shield (any language).

<a id="h119"></a>

### 119 · El robo de PM no aparece en cinco hechizos

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Immobilising Arrow, Murmur, Periscope, Tally Ho y Aggressive Bramble no lo muestran.
- **Arreglo:** Agregar la acción 77 a MP_STEAL_IDS y regenerar.
- **Dónde:** `scripts/fetch-spells.ts:177`
- **Cómo se reproduce:** Cra Immobilising Arrow, Ouginak Tally Ho or Eniripsa Murmur in the spells panel.

<a id="h122"></a>

### 122 · Empujar, atraer y avanzar no se muestran en las armas

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** 19 armas ocultan ese efecto. Hay un texto preparado que nunca se ve.
- **Arreglo:** Dejar pasar los efectos 225, 255 y 258 en la ficha, sin sumarlos al motor.
- **Dónde:** `src/features/equipment/ItemCard.tsx:45`
- **Cómo se reproduce:** Open Croblade (2544, pushes back) or Oddnicall (31764, attracts) in the catalog, the hover card or the weapon panel.

<a id="h123"></a>

### 123 · El puño muestra 1 PA y cuesta 3

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Quien cuenta golpes por turno sin arma obtiene el triple. Tampoco muestra daño.
- **Arreglo:** Poner 3 PA y, si se quiere, la línea neutral 6-7 (crítico 9-10).
- **Dónde:** `src/features/spells/SpellsPanel.tsx:349`
- **Cómo se reproduce:** Open Spells and weapon with no weapon equipped.

## L5 · Pantalla de la Forjadora

<a id="h32"></a>

### 32 · Cargar un resultado de la Forja conserva el bono legendario de la mascota anterior

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** La mascota nueva, incluso una montura que no puede tenerlo, muestra stats de combate falsas que se guardan y comparten. Si el resultado trae bono propio, deshacer la carga pide dos pasos.
- **Arreglo:** En applyForgeResult, resolver legendaryBonus en la misma actualización: el del resultado, el actual si no cambia la mascota, o ninguno. Ignorarlo en useCombatStats y los paneles si el compañero no es legendaryEligible.
- **Dónde:** `src/store/buildStore.ts:353`, `src/features/optimizer/useForge.ts:897`, `src/features/optimizer/useForge.ts:896`, `src/store/buildStore.ts:373`
- **Cómo se reproduce:** The planner has a pet with a legendary bonus (for example Bworky + Leopena, +1 AP). Run the Forge with the companion slot free and no pet-bonus candidates (the default), then load a result that wears another companion.

<a id="h34"></a>

### 34 · Reabrir una forja reciente carga runas, piezas o nivel que no corresponden

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Si cambiaste la pieza fijada, vuelve la vieja con las runas de la nueva. Si cambiaste el nivel, quedan ítems imposibles y 995 puntos gastados de 595. La tarjeta mostraba otros números.
- **Arreglo:** Guardar en snapshotForge las runas, firma, transformación y Dracoruna de los espacios fijados y aplicarlas si la pieza cambió. Al cargar, poner el nivel de la forja en el mismo paso de deshacer y avisar.
- **Dónde:** `src/features/optimizer/useForge.ts:933`, `src/features/optimizer/useForge.ts:651`, `src/store/buildStore.ts:366`
- **Cómo se reproduce:** Forge at level 200, later lower the same class to level 120, then open 'Recent forges' and load a candidate. Or forge with a kept (locked) hat, later change the planner's hat and its runes, then reopen and load.

<a id="h35"></a>

### 35 · Las forjas recientes ocultan candidatos que solo difieren en la Dracoruna y marcan otro como cargado

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Al reabrir desaparecen candidatos guardados y la marca 'cargada' cae en otra build. Se halló en un cambio sin commit; revisé HEAD (944a6610) y la comparación sigue usando solo ids de ítem.
- **Arreglo:** No quitar duplicados en resultados restaurados, o comparar con ítem, exo, runa y Dracoruna (pieceKey). Usar la misma clave en CandidateRow y ResultCard.
- **Dónde:** `src/features/optimizer/useForge.ts:919`
- **Cómo se reproduce:** Forge with Dracorunes on (the default) and only a few slots open, so several candidates share the same items with different conversions. Load one of them, open the Forger again and reopen that recent forge.

<a id="h36"></a>

### 36 · Fijar un anillo o Dofus y pulsar Reforjar tira las builds ya encontradas

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Si la pieza estaba en otro espacio, el motor descarta la semilla y casi empieza de cero. El resultado puede empeorar, aunque el botón promete lo contrario. En corridas largas suele recuperarse.
- **Arreglo:** En genes_from (forge.rs:2730), mover la pieza fijada a su espacio intercambiándola con la que había. En Reforjar, conservar los resultados anteriores que aún encajan si la orden no cambió.
- **Dónde:** `rust-optimizer/src/forge.rs:2730`
- **Cómo se reproduce:** Forge a build. On the result card, click to pin a piece worn in Ring 2 or in Dofus slots 1-5, then press 'Reforge'. The same seed loss happens when that piece is pinned on the anvil during the search (the 600 ms relight).

<a id="h37"></a>

### 37 · Una stat con pureza y sin mínimo tiene un mínimo oculto de 0

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Si las mejores piezas dejan esa stat en negativo, la Forja descarta builds mejores (entre 0,5 y 3% en las pruebas) o dice 'no cumple' con todos los objetivos cumplidos.
- **Arreglo:** En forge.rs:2377, contar el faltante como déficit solo si hay mínimo, y restarlo de la calidad si no. Mantener separados los niveles 'cumple' y 'no cumple' para no desordenar el ranking. Recompilar y correr el bench.
- **Dónde:** `rust-optimizer/src/forge.rs:2377`
- **Cómo se reproduce:** Give a stat purity and leave its minimum empty (the Forge guide's own example does this with Strength). The best pieces leave that stat below 0. Range, dodge, lock, parries, initiative and critical resistance often go negative on level 150+ gear.

<a id="h39"></a>

### 39 · El botón 'Ninguno' del modo daño vuelve a marcar los hechizos sugeridos

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** No se puede empezar una selección vacía. Quien pulsa Ninguno y marca uno termina optimizando el promedio de ese hechizo más todos los sugeridos.
- **Arreglo:** En useForge.ts:410, sugerir solo al encender el modo, cambiar de clase o cargar una orden de otra clase, nunca cuando el jugador vacía la lista.
- **Dónde:** `src/features/optimizer/useForge.ts:409`, `src/features/optimizer/useForge.ts:410`
- **Cómo se reproduce:** Any character with some characteristic (points, gear, or a characteristic goal in the order). Open the Forge, turn on Damage, and press "None" in the Spells tab to start a selection from scratch. The same happens when unticking spells one by one and reaching the last.

<a id="h108"></a>

### 108 · Reforjar desde una forja reciente pierde las Dracorunas de partida

**P3 · esfuerzo M · confirmado**

- **Qué pasa:** La búsqueda empieza de builds más débiles y a veces acaba un poco peor (cerca del 1% en una prueba), contra lo que promete el botón.
- **Arreglo:** Mantener los candidatos reabiertos en keptRef y convertir cada pieza con Dracoruna a su variante cuando el catálogo esté listo.
- **Dónde:** `src/features/optimizer/OptimizerModal.tsx:2125`
- **Cómo se reproduce:** Finish a forge with Dracorunes on (the default) whose build uses conversions. Later open it from Recent forges and press 'Reforge'.

<a id="h126"></a>

### 126 · Si falla la condición de un ítem, la Forja aconseja bajar un mínimo

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Dice '2 de 2 mínimos' con una calidad absurda y no nombra el ítem incompatible.
- **Arreglo:** Mostrar un mensaje propio cuando conditionsOk es falso, con ítem y condición, y otro cuando se excede un tope estricto.
- **Dónde:** `src/features/optimizer/OptimizerModal.tsx:2148`
- **Cómo se reproduce:** Pin items that cannot be worn together, for example a trophy with 'Set bonus &lt; 2' plus two pieces of one set and two of another. Any pinned item whose condition cannot be reached, or a strict cap that cannot be respected, does the same.

<a id="h127"></a>

### 127 · Un mínimo con pureza 0 se muestra como objetivo aunque no cuenta

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Puede perderse la única build que cumple todo. La orden ya avisa que ese mínimo no cuenta. La tarea M197.7 del roadmap puede cerrarse: el orden actual ya es correcto.
- **Arreglo:** Elegir una regla: hacerlo obligatorio como en forge-next, o no contarlo en los resultados.
- **Dónde:** `rust-optimizer/src/forge.rs:2377`
- **Cómo se reproduce:** Stats mode, a minimum whose purity is 0, and ten or more builds that miss it but score higher on the other goals.

<a id="h128"></a>

### 128 · Un tope estricto menor que su mínimo se sube sin avisar

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Con mínimo 7 y tope 6, entrega 7 y dice que cumple. Solo pasa con órdenes contradictorias.
- **Arreglo:** Respetar el tope estricto en forge.rs:747 y recuperar el aviso de la fila, ya escrito en a422b243.
- **Dónde:** `rust-optimizer/src/forge.rs:747`
- **Cómo se reproduce:** AP minimum 7 with a strict cap of 6 (typed by mistake or received in a shared order).

<a id="h130"></a>

### 130 · Usar el modo daño con otra clase borra tu selección de hechizos

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Al volver a la primera clase aparecen los sugeridos en lugar de los elegidos a mano.
- **Arreglo:** Guardar la selección por clase.
- **Dónde:** `src/features/optimizer/useForge.ts:413`
- **Cómo se reproduce:** Damage mode on, spells picked by hand on a Cra. Switch the planner to an Iop build and open the Forge, then go back to the Cra.

<a id="h131"></a>

### 131 · Quitar el filtro de elemento en Hechizos repone los que habías desmarcado

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Se pierde la elección manual y cambia el promedio de la búsqueda.
- **Arreglo:** En pickElement, si el elemento ya estaba activo, solo limpiar el filtro.
- **Dónde:** `src/features/optimizer/OptimizerModal.tsx:407`
- **Cómo se reproduce:** In the Spells tab press Fire, untick some fire spells, then press Fire again to stop filtering and see every spell.

<a id="h132"></a>

### 132 · Un mínimo mayor a 10 000 baja a 10 000 al guardar o compartir la orden

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La primera búsqueda usa el número escrito y las siguientes no. Casi ninguna build llega a esos valores.
- **Arreglo:** Usar el mismo límite en el campo y en boundedReq.
- **Dónde:** `src/features/optimizer/forgeConfig.ts:207`
- **Cómo se reproduce:** Type a minimum above 10,000 (HP, pods or initiative). Close and reopen the Forger, share the order, or reopen a recent forge that used it.

<a id="h133"></a>

### 133 · Los campos numéricos de la orden muestran valores que no se aplicaron

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Un tope estricto de 0 parece aceptado, pero no se envía ninguno.
- **Arreglo:** Tras confirmar, reponer el valor guardado como hace LevelField. Decidir si el tope 0 se admite.
- **Dónde:** `src/features/optimizer/OptimizerModal.tsx:151`
- **Cómo se reproduce:** On a goal with no cap, type 0 in Cap and close the lock (meaning 'none of this stat'). Or type 250 in the max item level when it is already 200.

<a id="h134"></a>

### 134 · Con legendarios apagados y uno fijado, cada fijar o vetar vacía el yunque

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El registro dice que ninguna build sirve, aunque todas sirvan. El motor suele recuperarlas.
- **Arreglo:** No contar los espacios fijados al revisar los vetos en useForge.ts:795.
- **Dónde:** `src/features/optimizer/useForge.ts:795`
- **Cómo se reproduce:** Turn off 'legendary items' while a legendary piece is kept in a locked slot (or veto an item that is worn in a locked slot). Light the forge, then pin or veto any other piece on the anvil during the search.

<a id="h135"></a>

### 135 · Si el motor cae justo después de fijar o vetar, se pierden las builds del yunque

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El jugador vuelve a la orden sin resultados ni forja reciente. Es raro: tienen que fallar todos los hilos.
- **Arreglo:** Contar keptRef como resultado en loseWorker y en el vigilante de arranque.
- **Dónde:** `src/features/optimizer/useForge.ts:700`
- **Cómo se reproduce:** During a search with builds on the anvil, pin or veto a piece. The Workers are recreated, and all of them fail before their first report (for example no memory on a phone, or the engine file cannot be fetched).

<a id="h136"></a>

### 136 · Cargar durante una segunda búsqueda marca un candidato de la forja anterior

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Es solo una etiqueta equivocada en Forjas recientes; la build cargada es correcta.
- **Arreglo:** Llamar a setRunId(null) en lightForge.
- **Dónde:** `src/features/optimizer/useForge.ts:899`
- **Cómo se reproduce:** Finish a forge, press 'From scratch' or 'Reforge' in the same visit, and during the new search press 'Load this build' on the anvil card.

<a id="h137"></a>

### 137 · Cada fijar o vetar cuenta como un uso nuevo de la Forja

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Infla la cifra pública de usos y baja la tasa de finalización del panel admin.
- **Arreglo:** En un reencendido, conservar runRef y la hora de inicio sin llamar a startForgeRun.
- **Dónde:** `src/features/optimizer/useForge.ts:787`
- **Cómo se reproduce:** Pin or veto a piece on the anvil while the search runs.

## L6 · Planificador, catálogo y comparador

<a id="h50"></a>

### 50 · Se pueden equipar mascotas y anillos de Game Master

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Una mascota de nivel 20 da +3 PA, +2 PM y +600 a las características. En español, francés y portugués, el anillo no indica que es de GM. La Forja ya los excluye.
- **Arreglo:** Compartir la lista de ids no obtenibles en TypeScript y sacarla del catálogo, sin romper builds guardadas.
- **Dónde:** `src/features/equipment/ItemCatalog.tsx:83`
- **Cómo se reproduce:** Open the Companion slot catalog in the planner and pick "Ultra-powerful Combat Bow Meow (GM)" (6894) or "Small Combat Bow Meow (GM)" (6895). In a ring slot, "Gore Master's Ring (Gms Only)" (9031) and "Animagi (GM)" (7913) are also offered.

<a id="h51"></a>

### 51 · Bajar de nivel deja puntos de más y el panel dice 'Todo asignado'

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Una build de nivel 50 puede conservar 995 puntos de 245, con vida imposible y una marca verde. Se puede publicar así.
- **Arreglo:** Tratar pointsLeft &lt; 0 como estado propio en StatsOverview y WorkshopBar ('X puntos por encima'), con opción de recortar. Conservar los puntos al cambiar de nivel.
- **Dónde:** `src/features/stats-panel/StatsOverview.tsx:115`, `src/features/stats-panel/StatsOverview.tsx:120`
- **Cómo se reproduce:** At level 200 spend all 995 points (for example 300 Strength + 395 Vitality), then change the level to 50.

<a id="h52"></a>

### 52 · 'Equipar set' pisa otra pieza del mismo set

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** En 22 sets con dos anillos o varias armas o sombreros, el botón reemplaza una pieza del propio set, borra sus runas y promete un bono que no llega. Repetirlo solo alterna las piezas.
- **Arreglo:** En assignSetSlots, reservar los espacios que ya tienen una pieza del set y calcular el total con las piezas distintas que quedan puestas. Usar la misma elección al equipar una sola pieza.
- **Dónde:** `src/features/equipment/setSlots.ts:26`, `src/features/equipment/setSlots.ts:31`
- **Cómo se reproduce:** (a) A set with two rings: one set ring is in ring1 and any other ring is in ring2, then press 'Equip set' or arrive with ?set=. (b) A set with alternative pieces for one slot, such as Vagabond Dreggon, which has 4 weapons, while wearing one of them.

<a id="h53"></a>

### 53 · Marcar un favorito devuelve el catálogo al principio

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Tras cada estrella se pierden la posición y las páginas cargadas, aunque el filtro de favoritos esté apagado.
- **Arreglo:** Hacer que la lista dependa de los favoritos solo con ese filtro activo.
- **Dónde:** `src/features/equipment/ItemCatalog.tsx:112`
- **Cómo se reproduce:** Open any slot's catalog, scroll past the first page of 20 cards, and press the star on a card.

<a id="h54"></a>

### 54 · La vista previa del catálogo queda vieja al equipar desde la ventana del set

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Compara la build nueva con un 'después' de la anterior: mostró +150 de vida cuando el cambio real era +800.
- **Arreglo:** Agregar equipped y runes (o stats) a las dependencias del cálculo en ItemCatalog.tsx:125.
- **Dónde:** `src/features/equipment/ItemCatalog.tsx:125`
- **Cómo se reproduce:** In the hat catalog, inspect a hat that belongs to a set, open its set from the side panel, press Equip on a single other piece (that window stays open), then close it.

<a id="h55"></a>

### 55 · 'Continuar al siguiente espacio vacío' abre uno ocupado

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El siguiente clic reemplaza sin preguntar un Dofus que ya llevabas.
- **Arreglo:** Avanzar al primer espacio de Dofus posterior que esté vacío y cerrar el catálogo si no queda ninguno.
- **Dónde:** `src/features/equipment/EquipmentGrid.tsx:588`
- **Cómo se reproduce:** Wear Dofus in slots 2, 3 and 4 with slot 1 empty (or replace the Dofus in slot 1), and equip from the slot 1 catalog with 'Continue to the next empty slot' on, which is the default.

<a id="h56"></a>

### 56 · Un espacio al final de la búsqueda deja el catálogo sin resultados

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Los teclados de móvil agregan ese espacio al aceptar una sugerencia, así que un nombre correcto no encuentra nada. Pasa también en sets.
- **Arreglo:** Recortar y unificar espacios antes de comparar en ItemCatalog y SetsCatalog.
- **Dónde:** `src/features/equipment/ItemCatalog.tsx:100`
- **Cómo se reproduce:** Type or autocomplete a full item name followed by a space, for example 'dofus turquesa '. Phone keyboards commonly add that space when a suggestion is accepted.

<a id="h57"></a>

### 57 · En francés, 'oe' y 'ae' no encuentran nombres con ligadura

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** 31 ítems y 8 sets, varios de nivel 200 como Chalœil, no aparecen escribiendo con un teclado normal.
- **Arreglo:** En normalizeSearch, reemplazar œ por oe y æ por ae después de pasar a minúsculas. Reutilizar la función en forgePicks.
- **Dónde:** `src/ui/normalize.ts:6`
- **Cómo se reproduce:** In French, search 'chaloeil', 'coeur' or 'oeil' in the item or set search. The œ character is not on a standard French keyboard.

<a id="h58"></a>

### 58 · El filtro de stats del catálogo no funciona con teclado

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Enter y Espacio no seleccionan stats ni limpian el filtro. Quien usa teclado no puede filtrar.
- **Arreglo:** Usar onClick en vez de onMouseDown en StatFilter.tsx, sacar StatRow del componente para no perder el foco y agregar aria-pressed.
- **Dónde:** `src/ui/StatFilter.tsx:85`, `src/ui/StatFilter.tsx:80`
- **Cómo se reproduce:** Open the stat filter in the catalog, Tab to a stat and press Enter or Space. 'Clear all' in the same dropdown behaves the same way.

<a id="h67"></a>

### 67 · El comparador no entiende enlaces cortos ni enlaces propios con edit o fork

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Rechaza el enlace corto que da el propio sitio y, con edit o fork, carga la build original en vez de la que viene en el enlace, sin avisar.
- **Arreglo:** Leer primero el parámetro b, usar el UUID solo en /build/&lt;id> o suelto, y resolver /b/&lt;código> con resolve_build_short_code.
- **Dónde:** `src/features/compare/ComparePanel.tsx:105`
- **Cómo se reproduce:** In Compare, paste (a) a short link dofusforge.com/b/XXXXXXXX copied from the Share menu, (b) a planner address with ?b=...&fork=&lt;id>, or (c) one with ?b=...&edit=&lt;id of a private build>.

<a id="h111"></a>

### 111 · Condiciones de ítems en inglés en todos los idiomas

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** 73 trofeos muestran 'Set bonus &lt; 2' y un bastón muestra un '{0}' crudo.
- **Arreglo:** Un formateador común con claves traducidas, manteniendo el nombre en inglés como clave interna porque el motor lo usa. Dar texto propio a la condición de nivel.
- **Dónde:** `src/features/equipment/ItemCard.tsx:170`, `src/data/localizeItems.ts:34`, `src/data/localizeItems.ts:26`
- **Cómo se reproduce:** Use the site in Spanish, French or Portuguese and open any of the 73 trophies with the set bonus condition, or Apprentice Pilgrim Staff (9627) in any language.

<a id="h112"></a>

### 112 · La pestaña de trascendencia se contradice

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Dice que la runa va encima de las normales y enseguida la bloquea por tenerlas. El bloqueo es lo correcto.
- **Arreglo:** Reescribir runes_transcendence_note en los 4 idiomas.
- **Dónde:** `src/features/equipment/RuneModal.tsx:344`
- **Cómo se reproduce:** Add any normal rune to a piece in Magesmithy and open the Transcendence tab.

<a id="h120"></a>

### 120 · El detalle de los sets primordiales no dice qué pasiva otorgan

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Falta una de las razones principales para usar el set. Es solo texto.
- **Arreglo:** Guardar el texto de la pasiva por nivel en normalizeSet, traducirlo en localizeSets y mostrarlo.
- **Dónde:** `scripts/lib/normalize.ts:225`
- **Cómo se reproduce:** Open the set detail of Guira's Ashes, Elil's Relics, Ninma's Memories, Tiama's Artefacts, Utu's Treasures or Eresh's Scars.

<a id="h121"></a>

### 121 · Un escudo muestra '+0' en vez de '0 a -10'

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Solo afecta a Pandasiman Training Shield, en huida y placaje.
- **Arreglo:** Tratar el caso en fmtValue sin tocar los datos.
- **Dónde:** `src/features/equipment/statDisplay.ts:110`
- **Cómo se reproduce:** Open item 23501 (Pandasiman Training Shield, level 130).

<a id="h124"></a>

### 124 · Topes y avisos internos aparecen como stats desconocidas

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El panel y la imagen exportada muestran 'AP Max. +7' o 'Dracorune not possible: 0' en inglés. Además, no se explica por qué se pierden PA con un tope de 7.
- **Arreglo:** Sacar de unknownStats los topes y el aviso de Dracoruna, traducir o ignorar la línea de experiencia, y usar s.caps para el aviso de exceso.
- **Dónde:** `src/features/stats-panel/StatsOverview.tsx:19`, `src/features/share/ExportCard.tsx:99`
- **Cómo se reproduce:** Equip Salamandrake Finery or Umbranima Finery (AP Max. 7), Zephyvern Wings or Hydragon Sandals (MP Max. 4), or 2 or more pieces of Cire Momore's Curse, with more AP/MP than that cap from gear.

<a id="h125"></a>

### 125 · 'Stats del set completo' suma piezas que no se pueden llevar juntas

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** En 9 sets con varias armas, sombreros o anillos el total es imposible. También sale en la descripción para buscadores y la imagen.
- **Arreglo:** Sumar una combinación equipable, indicar cuál es y ajustar el texto en esos sets.
- **Dónde:** `src/data/setGuide.ts:98`
- **Cómo se reproduce:** Open the set page of Vagabond Dreggon, Armoured Dreggon, Evils of Ephedrya, Bitter-Hammer, Hesperus, Lonesome Pine, Rhoarim, Ripper or Gargandyas.

<a id="h138"></a>

### 138 · En móvil, equipar un Dofus desde la vista de detalle te deja en ese ítem

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El catálogo avanza de espacio, pero sigue mostrando el ítem ya equipado. Se sale con Atrás.
- **Arreglo:** Limpiar la selección al avanzar de espacio.
- **Dónde:** `src/features/equipment/ItemCatalog.tsx:146`
- **Cómo se reproduce:** On a screen up to 700 px wide, open Dofus slot 1, tap the inspect button on a card, then press the equip button with 'continue to the next slot' on (the default).

<a id="h139"></a>

### 139 · Fijar una Prysmaradita desde otro espacio bloquea el espacio equivocado

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La Forja conserva el Dofus viejo y puede cambiar la Prysmaradita que querías fijar.
- **Arreglo:** Calcular el espacio real (dofus1) una vez y usarlo en fijar, vista previa y mensajes.
- **Dónde:** `src/features/equipment/ItemCatalog.tsx:139`
- **Cómo se reproduce:** With Dofus slot 1 empty and a Dofus worn in slot 3, open slot 3 and use the pin button (or right-click) on a Prysmaradite.

<a id="h140"></a>

### 140 · El comparador cuenta como distintos los mismos Dofus o anillos en otro orden

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Dice 'N piezas distintas' en builds iguales. Las stats comparadas son correctas.
- **Arreglo:** Emparejar anillos y Dofus como grupos por id y listar solo lo que sobra.
- **Dónde:** `src/features/compare/ComparePanel.tsx:284`
- **Cómo se reproduce:** Compare two builds that wear the same Dofus (or the same two rings) placed in a different order. This is common when two people build separately.

<a id="h141"></a>

### 141 · El comparador dice 'idénticas' cuando cambian trampas u otras stats

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Daño y potencia de trampas, daño reflejado, pods y mejor elemento no se comparan.
- **Arreglo:** Agregar esas stats a COMPARE_STATS y decir 'idénticas' solo si no difiere nada.
- **Dónde:** `src/features/compare/ComparePanel.tsx:272`
- **Cómo se reproduce:** Pin the current build as reference, then add Trap Damage and Power (traps) runes to one item without changing pieces.

<a id="h142"></a>

### 142 · El comparador dice que no tienes builds cuando falló la carga

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Un error de red parece pérdida de datos.
- **Arreglo:** Leer el error de fetchMyBuilds y ofrecer reintento.
- **Dónde:** `src/features/compare/ComparePanel.tsx:88`
- **Cómo se reproduce:** Signed in, open the comparator while the builds request fails (network or server error).

<a id="h143"></a>

### 143 · El campo de puntos muestra un número que no se asignó

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Queda '900' en pantalla con 398 puntos reales. El total sí es correcto.
- **Arreglo:** Al salir del campo, reponer el valor guardado en el store.
- **Dónde:** `src/features/characteristics/CharacteristicsPanel.tsx:70`
- **Cómo se reproduce:** Level 200, no points spent: type 900 in Strength (it is limited to 398). Type 900 again and leave the field.

<a id="h145"></a>

### 145 · El enlace de comparación se pierde con el primer cambio

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Al recargar o copiar la dirección ya no está la build de referencia.
- **Arreglo:** Mantener c= en buildQuery mientras haya comparación cargada.
- **Dónde:** `src/features/share/useBuildUrl.ts:10`
- **Cómo se reproduce:** Open a comparison link (?b=...&c=...) or use 'Compare with my build', change anything in your build, then refresh or copy the address bar.

<a id="h146"></a>

### 146 · Enlaces del 5 al 8 de agosto de 2026 cargan los Dofus corridos

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Solo afecta a enlaces de unos tres días al inicio del proyecto. Puede que ya no exista ninguno.
- **Arreglo:** En sanitizeSnapshot, reubicar los espacios según haya 16 o 19 entradas.
- **Dónde:** `src/engine/snapshot.ts:54`
- **Cómo se reproduce:** Open a ?b= link, or pick a legacy device save in Compare, created between 2026-08-05 and 2026-08-08.

<a id="h200"></a>

### 200 · En móvil, la franja de PA y PM muestra valores de combate sin decirlo

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Puede leerse 9 PA en una build de 8, mientras el resto del sitio dice 8.
- **Arreglo:** Mostrar la etiqueta 'En combate' en StatsQuick cuando use esas stats.
- **Dónde:** `src/features/stats-panel/StatsOverview.tsx:272`
- **Cómo se reproduce:** On a phone, turn on the 'In combat' view in the Stats tab with an active passive (for example Ochre Dofus), then go back to the Equipment tab. The choice is remembered on later visits.

## L7 · Cuenta, comunidad y administración

<a id="h18"></a>

### 18 · No se puede borrar una cuenta que tenga builds o que haya revisado reportes

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** El procedimiento prometido en la política de privacidad falla con error de base de datos y los datos quedan. Es un análisis del esquema, no se ejecutó. Mientras tanto, borrar desde el SQL Editor debería servir para cuentas que nunca revisaron reportes.
- **Arreglo:** Migración que ponga sync_builds_count como SECURITY DEFINER con search_path = public y cambie las dos claves reviewed_by a ON DELETE SET NULL. Agregar un test pgTAP que borre un usuario con builds.
- **Dónde:** `supabase/schema.sql:681`, `supabase/schema.sql:300`
- **Cómo se reproduce:** Supabase Dashboard > Authentication > Users > Delete user (or the Auth admin API) on any account that has 1 or more builds. This is the deletion procedure written in ROADMAP M158 item (4) and promised in the Privacy Policy and Terms.

<a id="h28"></a>

### 28 · La racha diaria no se cuenta si la pestaña queda abierta al cambiar de día

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** Quien usa todo el día una pestaña ya abierta pierde ese día, y la racha vuelve a 1 sin recuperación. Baja también los espacios extra de builds. El sitio promete que una visita con sesión al día basta.
- **Arreglo:** En el retorno temprano de apply() para el mismo usuario (authStore.ts:265), llamar igual a bumpLoginStreak sin esperar la respuesta. El control por día ya evita repeticiones.
- **Dónde:** `src/store/authStore.ts:265`
- **Cómo se reproduce:** A signed-in player leaves the site open (background tab or installed app), returns the next UTC day, uses it without a full reload, and closes it. In-app navigation does not reload.

<a id="h71"></a>

### 71 · Explorar no encuentra nombres con barra, guion o apóstrofo

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Buscar 'Iop Strength 12/6/3' da cero resultados, y ese es el nombre que el propio sitio pone por defecto.
- **Arreglo:** Indexar el nombre con la puntuación cambiada por espacios y separar la búsqueda igual. Comprobar antes en un Postgres local cómo se guarda '12/6/3'.
- **Dónde:** `src/features/builds/publicBuilds.ts:167`
- **Cómo se reproduce:** In Explore, search for a build by its full name when the name contains punctuation inside a word, for example the default name "Iop Strength 12/6/3", or "Cra Chance-Agility 11/6/6", or "full-agi".

<a id="h73"></a>

### 73 · La ventana 'Guardar en colección' dice que no tienes colecciones cuando falló la carga

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Parece pérdida de datos e invita a crear duplicados. Si falla solo la segunda consulta, colecciones que ya tienen la build salen sin marcar.
- **Arreglo:** Devolver y leer el error en fetchUserCollections y fetchCollectionsWithBuild, y mostrar fallo con reintento.
- **Dónde:** `src/features/collections/Collections.tsx:28`
- **Cómo se reproduce:** Open "Save to collection" on a build while the collections request fails.

<a id="h74"></a>

### 74 · La cola de moderación dice 'sin reportes' cuando falló la carga

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Un moderador puede creer que no hay nada pendiente. Afecta solo a moderadores y administradores.
- **Arreglo:** Leer `error` de fetchReports en AdminReportsPage.tsx:47 y mostrar aviso con reintento en vez del texto vacío.
- **Dónde:** `src/pages/AdminReportsPage.tsx:47`
- **Cómo se reproduce:** A moderator or admin opens /admin/reports and the build_reports request fails (timeout, network, permission error).

<a id="h75"></a>

### 75 · En una colección, cambiar visibilidad o borrar una build no actualiza la tarjeta

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** La build ya es pública, pero sigue marcada como privada y no se puede revertir ahí. Las borradas siguen en la lista hasta recargar.
- **Arreglo:** Pasar onChanged y onDeleted desde CollectionPage y actualizar la lista y el contador.
- **Dónde:** `src/pages/CollectionPage.tsx:171`
- **Cómo se reproduce:** Open one of your collections (/c/:id). On a card of a build you own, open the ... menu, choose Visibility, switch Private to Public and save. Or choose Delete and confirm.

<a id="h77"></a>

### 77 · La página de una build privada no reacciona a entrar o cerrar sesión

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El dueño sigue viendo 'no existe' después de entrar con correo. Al cerrar sesión, la build privada queda en pantalla hasta recargar.
- **Arreglo:** Volver a cargar cuando cambie el id de usuario, solo si la página está en 'no encontrada' o la build no es pública.
- **Dónde:** `src/pages/BuildDetailPage.tsx:367`
- **Cómo se reproduce:** Signed out (new device, expired session), open the link of your own private build. The page says 'This build does not exist or is private'. Sign in with email and password from the header, which does not reload the page. Reverse case: sign out while viewing your private build.

<a id="h78"></a>

### 78 · Tus builds no listadas en una colección pública no se ven y nadie te avisa

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El dueño cree que las comparte, pero los visitantes ven menos builds. Bloquearlas es la regla documentada; falta la nota.
- **Arreglo:** Mantener los permisos. Mostrar la nota para toda build no pública, corregir lib_collection_privacy en los 4 idiomas y quitar la excepción en showsInCollection.
- **Dónde:** `src/pages/CollectionPage.tsx:174`
- **Cómo se reproduce:** Add one of your own unlisted builds to a public collection and share the collection link with someone who has not bookmarked or collected that build.

<a id="h79"></a>

### 79 · El historial promete 20 versiones y solo guarda 3

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Quien confía en el texto pierde versiones que creía guardadas. Está mal en los cuatro idiomas.
- **Arreglo:** Usar HISTORY_LIMIT en build_history_hint.
- **Dónde:** `public/locales/en/translation.json:1175`
- **Cómo se reproduce:** Any build page with a version history. The owner reads the hint, updates the build more than 3 times and looks for an earlier version.

<a id="h80"></a>

### 80 · Cerrar sesión cierra la cuenta en todos los dispositivos

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El texto dice 'en este navegador', pero el otro dispositivo también queda fuera al renovar la sesión.
- **Arreglo:** Usar supabase.auth.signOut({ scope: 'local' }).
- **Dónde:** `src/store/authStore.ts:365`
- **Cómo se reproduce:** A player signed in on PC and phone presses Sign out on one of them.

<a id="h82"></a>

### 82 · Un enlace de correo vencido o usado no muestra ningún mensaje

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El jugador llega sin sesión y no sabe que debe pedir otro enlace para cambiar la contraseña o confirmar la cuenta.
- **Arreglo:** Leer error_code antes de limpiar la dirección y mostrar un aviso traducido, con acceso a 'olvidé mi contraseña'.
- **Dónde:** `src/store/authStore.ts:293`
- **Cómo se reproduce:** Open an expired or already used password-reset or confirmation link. The return address carries #error=access_denied&error_code=otp_expired. A cancelled or failed OAuth attempt returns ?error=... in the same way.

<a id="h83"></a>

### 83 · Si Turnstile falla una vez, el acceso por correo queda bloqueado hasta recargar

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El botón queda desactivado sin explicación. Google y Discord siguen funcionando.
- **Arreglo:** Al fallar el script, limpiar scriptPromise y mostrar un mensaje con reintento.
- **Dónde:** `src/components/Turnstile.tsx:34`
- **Cómo se reproduce:** Open the sign-in window while challenges.cloudflare.com fails to load, because of a brief connection drop, a content blocker or a restrictive network.

<a id="h84"></a>

### 84 · Un reloj del dispositivo desfasado hace perder un día de racha

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Con el reloj mal, una visita cerca de medianoche UTC (19:00 en Colombia) puede no contarse y la racha vuelve a 1.
- **Arreglo:** Llamar a bump_login_streak una vez por carga de página, ya que repetirlo no suma. Coordinar con el arreglo de la pestaña abierta.
- **Dónde:** `src/store/authStore.ts:172`
- **Cómo se reproduce:** The device clock is 5 minutes fast and the player opens the site at 23:57 UTC (18:57 in Colombia). Next day they visit normally from the same browser. The mirror case is a clock 5 minutes slow when the only visit of the day is just after 00:00 UTC.

<a id="h85"></a>

### 85 · 'Días activos esta semana' cuenta la racha y no los días reales

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Quien entra de lunes a viernes, falta el sábado y vuelve el domingo recibe 1 punto en vez de 6. Puede cambiar el podio.
- **Arreglo:** Guardar en profiles la semana y sus días activos, actualizados por bump_login_streak y protegidos contra edición. Si querías solo días seguidos, cambiar el texto.
- **Dónde:** `supabase/migrations/20261227030000_public_builds_only_score.sql:186`
- **Cómo se reproduce:** A creator with points this week signs in Monday to Friday, misses Saturday, and signs in on Sunday.

<a id="h86"></a>

### 86 · Asignar un segundo rango quita el primero sin avisar

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El jugador pierde la insignia y el límite de builds anterior. M188 dice que se muestran varios rangos a la vez, pero solo se cambió la lectura.
- **Arreglo:** Hacer único el índice abierto por usuario y rango, y cerrar solo la asignación del mismo rango en admin_assign_custom_rank. Actualizar el aviso y CUSTOM_RANKS_DESIGN.md.
- **Dónde:** `supabase/schema.sql:1137`, `supabase/migrations/20261018_custom_ranks.sql:231`
- **Cómo se reproduce:** In /admin ranks, assign rank B (for example Youtuber) to a player who already holds rank A (for example Owner, or a rank with build_limit = unlimited), starting now.

<a id="h87"></a>

### 87 · Cancelar o reemplazar un rango programado deja al anterior con fecha de fin oculta

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El rango permanente termina en la fecha programada sin reemplazo, mientras el panel dice 'Sin vencimiento'.
- **Arreglo:** Al revocar una asignación que no empezó, reabrir la que había cerrado. Mostrar un revoked_at futuro como fecha de fin. Hacerlo junto con el cambio de varios rangos.
- **Dónde:** `supabase/migrations/20261027000000_security_audit_fixes.sql:80`, `supabase/migrations/20261018_custom_ranks.sql:231`
- **Cómo se reproduce:** A player has permanent rank A. An admin schedules rank B for January 5, then revokes B before that date.

<a id="h88"></a>

### 88 · El editor de eventos entra en un ciclo de conflicto y pierde lo escrito

**P2 · esfuerzo M · confirmado**

- **Qué pasa:** Seguir el consejo 'Actualiza la lista' borra los cambios y vuelve a fallar. Pulsar Actualizar también los borra sin que haya conflicto.
- **Arreglo:** No desmontar el editor al recargar, bloquear Actualizar mientras está abierto y, en un conflicto, traer la versión viva para reaplicar los cambios.
- **Dónde:** `src/pages/AdminCosmeticsPage.tsx:55`
- **Cómo se reproduce:** Admin 1 has an event open in the editor. Admin 2, or a second tab, saves the same event. Admin 1 saves and reads 'Someone else edited this event. Refresh the list before saving again.' Admin 1 clicks the Refresh button in the header and saves again.

<a id="h96"></a>

### 96 · Un 'Cargar más' fallido en el perfil salta una página de builds

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** No hay aviso y el segundo clic pide la página siguiente, así que quedan builds sin mostrar.
- **Arreglo:** Avanzar la página solo cuando la carga funciona y mostrar el error con reintento debajo de la lista.
- **Dónde:** `src/pages/UserProfilePage.tsx:428`
- **Cómo se reproduce:** A profile has more than 48 public builds. The visitor clicks 'Load more', the request fails (timeout or network drop), and they click it again.

<a id="h148"></a>

### 148 · Me gusta y guardar pueden quedar en estado equivocado

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El corazón sale apagado con el me gusta guardado, y no se puede quitar hasta recargar.
- **Arreglo:** No pisar un clic reciente con la respuesta inicial, distinguir error de 'no' y tratar el duplicado 23505 como éxito.
- **Dónde:** `src/pages/BuildDetailPage.tsx:379`
- **Cómo se reproduce:** Case a: the request for your like/bookmark state fails on a build you already liked. Case b: you press Like before that request has answered, on a slow connection.

<a id="h150"></a>

### 150 · 'Cargar más' repite builds y jugadores cuando la lista cambia

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** En Explorar, perfiles y el directorio puede salir una tarjeta doble y un contador por encima del total.
- **Arreglo:** Descartar ids ya mostrados al agregar, como hace FollowListModal, y calcular si hay más según las páginas cargadas.
- **Dónde:** `src/pages/ExplorePage.tsx:321`, `src/features/community/PlayerDirectory.tsx:25`
- **Cómo se reproduce:** Open Explore in the default newest-first order. Someone publishes a build, then you press Load more. Sorting by views, likes or rating has the same effect when a build changes position.

<a id="h152"></a>

### 152 · Quitar dos builds seguidas de una colección hace reaparecer la primera

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** En el servidor sí se quitó; la lista queda mal hasta recargar.
- **Arreglo:** Usar setCollection con el estado anterior y varios ids ocupados.
- **Dónde:** `src/pages/CollectionPage.tsx:70`
- **Cómo se reproduce:** In your collection, click 'Remove' on one build and then on another before the first request finishes (slow connection).

<a id="h153"></a>

### 153 · La pestaña Colecciones no muestra las creadas desde una tarjeta

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Parece que no se guardó hasta salir y volver a entrar.
- **Arreglo:** Avisar a MyBuildsPage cuando el selector cambie algo y volver a pedir la lista.
- **Dónde:** `src/pages/MyBuildsPage.tsx:81`
- **Cómo se reproduce:** Open My builds > Collections once, go to the My builds tab, use a card's folder button to create a collection or tick one, then return to Collections.

<a id="h154"></a>

### 154 · Una build fijada que pasó a privada y volvió a pública sigue diciendo 'fijada'

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El servidor ya quitó el fijado, así que el enlace /stuff va al perfil.
- **Arreglo:** Limpiar pinned_build_id en authStore al pasar esa build a privada.
- **Dónde:** `src/features/profile/PinnedBuildControls.tsx:28`
- **Cómo se reproduce:** Pin a build, set it to Private from My builds, then set it back to Public in the same session and open its page.

<a id="h155"></a>

### 155 · No aparece la confirmación de contraseña cambiada

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** La ventana se cierra sin decir que funcionó. El cambio sí se hizo.
- **Arreglo:** Mantener la ventana abierta mientras done sea verdadero.
- **Dónde:** `src/features/auth/ResetPasswordModal.tsx:44`
- **Cómo se reproduce:** Follow a password-reset link, type a valid new password twice and submit successfully.

<a id="h157"></a>

### 157 · La ventana de acceso se abre sola al cerrar sesión

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Pasa si la sesión llegó desde otra pestaña. Es solo molesto.
- **Arreglo:** Poner showAuth en falso cuando aparezca una sesión.
- **Dónde:** `src/features/auth/AuthButton.tsx:63`
- **Cómo se reproduce:** Sign up, leave the 'Check your email' window open and open the confirmation link in a new tab. The first tab becomes signed in through the cross-tab event. Later, sign out in that first tab without having changed page.

<a id="h163"></a>

### 163 · Una build guardada como privada y publicada después no sale como nueva

**P3 · esfuerzo M · confirmado**

- **Qué pasa:** Queda enterrada en Recientes y su página muestra como fecha de publicación la del borrador.
- **Arreglo:** Crear first_published_at, fijada una sola vez, para ordenar y mostrar. No usar public_since, que se reinicia al alternar visibilidad.
- **Dónde:** `supabase/schema.sql:5536`
- **Cómo se reproduce:** Save a build as private or unlisted, wait some weeks, then switch it to public from My Builds or the publish dialog.

<a id="h166"></a>

### 166 · El contador de notificaciones se borra si falla su consulta

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Parece que todo está leído hasta la siguiente reconexión. No se pierden notificaciones.
- **Arreglo:** Devolver null en error, conservar el número anterior y reintentar.
- **Dónde:** `src/features/builds/api.ts:309`
- **Cómo se reproduce:** A player has unread notifications. The connection drops and comes back (or a hidden tab becomes active again), the Realtime channel rejoins, and the single count request made on rejoin fails or times out.

<a id="h167"></a>

### 167 · Seguir a alguien no actualiza tus propios contadores

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Cuenta y Explorar muestran datos viejos hasta recargar.
- **Arreglo:** Ajustar following_count en authStore tras seguir o dejar de seguir.
- **Dónde:** `src/pages/UserProfilePage.tsx:207`
- **Cómo se reproduce:** A signed-in player follows someone from their profile, then navigates inside the app to /account or to Explore's 'People I follow'.

<a id="h168"></a>

### 168 · Si falla la comprobación, un jugador que ya sigues muestra 'Seguir'

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El botón no hace nada visible y no puedes dejar de seguirlo hasta repetir la carga.
- **Arreglo:** Mantener el estado desconocido y reintentar. Tratar el duplicado 23505 como éxito.
- **Dónde:** `src/features/builds/useIsFollowing.ts:18`
- **Cómo se reproduce:** A signed-in player opens the profile of someone they already follow and the follows lookup fails once.

<a id="h169"></a>

### 169 · Notificaciones de builds no listadas muestran comillas vacías

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Se lee 'X remezcló tu build: “”'. El enlace funciona si la build sigue disponible.
- **Arreglo:** Agregar textos sin nombre de build en los 4 idiomas.
- **Dónde:** `src/features/notifications/NotificationBell.tsx:176`
- **Cómo se reproduce:** Someone publishes an unlisted remix of your build, or likes your comment on another player's unlisted build that you have not saved.

<a id="h170"></a>

### 170 · Asignar rango no encuentra usuarios con guion bajo

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Pegar el nombre completo da 'sin resultados'. Buscar un fragmento sí funciona.
- **Arreglo:** Escapar el guion bajo en vez de borrarlo (AdminRanksPage.tsx:178) y ordenar por usuario.
- **Dónde:** `src/pages/AdminRanksPage.tsx:178`
- **Cómo se reproduce:** In the Assign dialog, type or paste a complete username that has an underscore, for example foo_bar, or a Google placeholder name such as player_1a2b3c4d5e.

<a id="h171"></a>

### 171 · 'Disponible para asignar' también quita el rango a quienes ya lo tienen

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Los portadores pierden insignia y espacios. Es el diseño del servidor, pero el panel no lo dice y los muestra como activos.
- **Arreglo:** Corregir el texto, pedir confirmación con el número de afectados y marcarlos como inactivos.
- **Dónde:** `src/pages/AdminRanksPage.tsx:663`
- **Cómo se reproduce:** To stop giving out a rank, an admin edits it, turns off 'Available for assignment' (hint: 'Archived ranks remain in history but cannot be assigned.') and saves.

<a id="h172"></a>

### 172 · Un límite de builds de rango menor a 50 no hace nada

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El panel muestra '30 builds', pero el jugador sigue con 50 o más.
- **Arreglo:** Exigir 51 o más, o explicar que la base siempre es 50.
- **Dónde:** `src/pages/AdminRanksPage.tsx:250`
- **Cómo se reproduce:** Create or edit a rank with 'Custom saved-build limit' set to any value from 1 to 49, for example 30, and assign it.

<a id="h173"></a>

### 173 · Si la creación de un rango falla a medias, reintentar dice que ya existe

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El rango queda creado sin límite ni acabado y no aparece hasta recargar.
- **Arreglo:** Pasar a modo edición en cuanto se guarda la definición, o guardar todo en una sola función SQL.
- **Dónde:** `src/pages/AdminRanksPage.tsx:270`
- **Cómo se reproduce:** Create a rank with a build limit while the connection drops after the first of the three requests: the definition insert succeeds and a benefit upsert fails. Then press Save again, as the error message suggests.

<a id="h174"></a>

### 174 · La tasa de reclamo de un evento puede superar 100%

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Ocurre si reduces el público después de que hubo reclamos.
- **Arreglo:** Contar como elegibles a quienes ya reclamaron.
- **Dónde:** `src/features/cosmetics/EventReport.tsx:79`
- **Cómo se reproduce:** An event for everyone has 40 claims, and the admin then changes its audience to 5 selected players. Removing a recipient who already claimed, or moving the end date before the sign-up of an account that claimed, has the same effect. Open Analytics.

<a id="h175"></a>

### 175 · 'Más vistas' de 7 días suma hasta 13

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El ranking del panel admin puede incluir picos de la semana anterior sin indicarlo.
- **Arreglo:** Mostrar la fecha real de inicio (views.since) debajo de la tabla.
- **Dónde:** `supabase/migrations/20261228040000_forge_run_days_retention.sql:307`
- **Cómo se reproduce:** Open /admin on a Saturday (UTC), choose 7 days and read the most viewed builds table.

<a id="h176"></a>

### 176 · Cinco guías de clase muestran un rol de '12/10'

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Aparece también en las preguntas frecuentes y en los datos para buscadores.
- **Arreglo:** Quitar '/10' y escalar la barra al valor más alto del archivo.
- **Dónde:** `src/pages/ClassGuidePage.tsx:179`
- **Cómo se reproduce:** Open /classes/iop, eniripsa, osamodas, pandawa or sacrier, section 'Roles according to Ankama', or the FAQ 'What role does ... play?'.

<a id="h177"></a>

### 177 · Si no cargan las etiquetas, ?tag= muestra todas las builds

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Parecen resultados de esa etiqueta y no lo son. Es raro.
- **Arreglo:** Con la lista vacía y ?tag=, mostrar el aviso de filtro no disponible.
- **Dónde:** `src/pages/ExplorePage.tsx:277`
- **Cómo se reproduce:** Arrive at /explore?tag=pvp by in-app navigation (no prerendered tags) while the tags request fails and the builds request works.

## L8 · Compartir, SEO e idiomas

<a id="h19"></a>

### 19 · Las tarjetas de compartir ignoran todas las Dracorunas y reglas de 3.8

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** La imagen y el texto del enlace muestran características y elemento principal equivocados en builds con Dracorunas. El Worker cree que la versión del juego es 0.0.0.0. No se comprobó producción, donde el panel de Cloudflare podría definirla.
- **Arreglo:** Importar public/data/version.json como respaldo en src/data/gameVersion.ts y subir VISUAL_REVISION para redibujar las tarjetas. Agregar un test sin el define de Vite.
- **Dónde:** `src/data/gameVersion.ts:14`
- **Cómo se reproduce:** Share a public build that has a Dracorune on any piece. The Worker renders its preview card and preview text (src/worker/buildImageData.ts:54-80).

<a id="h29"></a>

### 29 · Bellaphone no puede descargar la imagen de su build

**P1 · esfuerzo S · confirmado**

- **Qué pasa:** La descarga falla siempre para esa clase, en ambos géneros, y reintentar no sirve. Se pide un .webp que no existe. Las demás clases no tienen el problema.
- **Arreglo:** En ExportCard.tsx:61, tomar el retrato de CLASS_DATA. Pasar además onImageErrorHandler a toPng para que una imagen faltante no tumbe toda la exportación.
- **Dónde:** `src/features/share/ExportCard.tsx:61`
- **Cómo se reproduce:** Pick the Belíade class (either gender), open Share and press Download image.

<a id="h90"></a>

### 90 · Los 20 marcos de 'Elige tu main' faltan en la tarjeta del perfil

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** La página muestra el marco, pero la imagen compartida no.
- **Arreglo:** Leer asset_path de cosmetic_items en el Worker en vez de adivinar el archivo. Parche rápido: mapear main_&lt;clase>_frame a frame-main-&lt;clase>.svg.
- **Dónde:** `src/worker/ogProfile.ts:66`
- **Cómo se reproduce:** A player equips any class frame from the Choose your main event (cosmetic_frame_id = main_cra_frame, main_iop_frame, and so on) and shares their profile link.

<a id="h91"></a>

### 91 · Renombrar una build deja el nombre viejo en la vista previa del enlace

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Discord o WhatsApp muestran el título anterior sobre una imagen nueva, hasta el siguiente deploy.
- **Arreglo:** En withBuildSummary, escribir también los títulos y el texto alternativo con los datos recién leídos.
- **Dónde:** `src/worker/index.ts:396`
- **Cómo se reproduce:** A public build existed at the last deploy, so its page is prerendered. The owner renames it, or changes its class or level, and pastes the link in Discord or WhatsApp.

<a id="h93"></a>

### 93 · Las fechas rompen la hidratación fuera de UTC y pueden cambiar el tema claro a oscuro

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** En América, Explorar y muchas páginas de build se redibujan enteras al cargar (error 418 de React). En simulación también se perdió el tema claro.
- **Arreglo:** Usar useDateFormatter en BuildActivity y BuildDetailPage, y reaplicar el tema después de hidratar.
- **Dónde:** `src/features/builds/BuildActivity.tsx:29`
- **Cómo se reproduce:** A visitor outside UTC loads a prerendered page directly. On /explore and /u/&lt;name> it happens when any listed build was created on a different local day than its UTC day. On /build/&lt;id> it happens for every non-UTC visitor when the build has a comment (comment times include hours and minutes), or when the published date crosses midnight.

<a id="h94"></a>

### 94 · Al reiniciar filtros en Explorar o Sets con texto escrito, los filtros vuelven solos

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Hay que pulsar dos veces. Además, escribir y elegir un filtro rápido puede perder ese filtro.
- **Arreglo:** Usar en el temporizador la versión actual de los parámetros y cancelarlo al reiniciar o cambiar un filtro.
- **Dónde:** `src/pages/ExplorePage.tsx:260`
- **Cómo se reproduce:** A) /explore?q=gob&class=iop&level_min=100 or /sets?q=gob&element=fire&level=200-200, press Reset. B) On /explore type 'agi' and choose a class within 350 ms (300 ms on /sets with an element or level).

<a id="h95"></a>

### 95 · Pulsar Explorar o Sets en la cabecera con búsqueda activa deja el texto viejo

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Explorar se queda en 'Buscando…' y Sets sigue filtrando aunque la dirección esté limpia.
- **Arreglo:** Copiar q de la URL al campo cuando el cambio no vino del propio campo.
- **Dónde:** `src/pages/ExplorePage.tsx:257`
- **Cómo se reproduce:** On /explore?q=gob click 'Explore' in the site header (a plain link to /explore). Same on /sets?q=zzz with 'Sets'.

<a id="h97"></a>

### 97 · Francés y portugués usan nombres de stats que no son los del juego, y 'Dracoruna' lleva doble r

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Buscar 'tacle', 'fuite', 'poussée', 'fuga', 'potência' o 'empurrão' no da resultados. El nombre oficial en español y portugués es 'Dracorruna'.
- **Arreglo:** Cambiar los valores en los locales: Tacle, Fuite y Poussée en fr; Fuga, Potência y Empurrão en pt; Dracorruna en es y pt. Alinear los textos relacionados.
- **Dónde:** `public/locales/fr/translation.json:67`, `public/locales/pt/translation.json:68`, `public/locales/es/translation.json:628`
- **Cómo se reproduce:** In French, open the catalog's stat filter or the rune window and type 'tacle', 'fuite' or 'poussée'.

<a id="h98"></a>

### 98 · El tipo de ítem aparece en inglés en la ficha y la tarjeta

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** En es, fr y pt se lee 'Nivel 200 · Amulet' en cada ficha. El catálogo sí lo traduce.
- **Arreglo:** Usar item_type_* en ItemCard.tsx:86 e ItemSheet.tsx:82, y agregar la clave Sidekick en los 4 idiomas.
- **Dónde:** `src/features/equipment/ItemSheet.tsx:82`, `src/features/equipment/ItemCard.tsx:86`
- **Cómo se reproduce:** Use the site in Spanish, French or Portuguese and hover or open any equipped piece.

<a id="h100"></a>

### 100 · Abrir un enlace en otro idioma cambia tu idioma guardado

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Tras abrir un enlace /fr una vez, el sitio sigue en francés en cada visita y no ofrece volver. Resuelve la comprobación abierta en M181.
- **Arreglo:** Guardar aparte el idioma elegido a mano y usar solo ese para redirigir. Cambiar initI18n.test.ts.
- **Dónde:** `src/i18n/index.ts:40`
- **Cómo se reproduce:** A player who chose English opens a shared /fr/build/... link once. The same happens with a short link /b/&lt;code> when their browser is French, because the Worker picks the language only from Accept-Language (src/worker/index.ts:173). Later they open dofusforge.com or any unprefixed page.

<a id="h102"></a>

### 102 · Si un icono falla al exportar la imagen, fallan todos los intentos siguientes

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** El mensaje invita a reintentar, pero solo sirve recargar la página, porque la librería recuerda el fallo.
- **Arreglo:** Pasar onImageErrorHandler a toPng y descargar antes las imágenes comprobando la respuesta. cacheBust no lo resuelve.
- **Dónde:** `src/features/share/ExportCard.tsx:126`
- **Cómo se reproduce:** Press Download image while a single picture fails once. Examples: a short connection drop, or an item icon answered with 404 or 503 by /img/item (the Worker answers 404 no-store when the upstream image server times out). Then press it again once the connection is back.

<a id="h158"></a>

### 158 · La tarjeta de compartir se desborda con equipo completo o nombres largos

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Los últimos Dofus tapan el pie y un nombre muy largo cruza el logo. Se sigue leyendo.
- **Arreglo:** Compactar filas con más de 14 ítems, limitar el título a una línea y subir VISUAL_REVISION.
- **Dónde:** `src/worker/ogImage.ts:77`
- **Cómo se reproduce:** Case A: a build with all 17 slots filled, sidekick included. Case B: 16 items and a name long enough to wrap to two lines (names allow 60 characters).

<a id="h159"></a>

### 159 · Las tarjetas de compartir mezclan inglés en es, fr y pt

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Se lee 'Equipment', 'AP' o 'by' junto a textos traducidos.
- **Arreglo:** Usar las claves ya existentes en ogImage.ts y buildImageData.ts, cuidando el largo de 'PV (Vida)'. Subir VISUAL_REVISION.
- **Dónde:** `src/worker/ogImage.ts:78`
- **Cómo se reproduce:** Share any build from /es, /fr or /pt.

<a id="h160"></a>

### 160 · Los emojis del nombre salen como cuadros vacíos en la tarjeta

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Afea el texto más grande de la imagen.
- **Arreglo:** Limpiar el nombre con cardText, como en el perfil, y usar la clase si queda vacío.
- **Dónde:** `src/worker/buildImageData.ts:169`
- **Cómo se reproduce:** Publish a build with an emoji in its name, for example '🔥 Ocra aire 🏹', and share the link.

<a id="h178"></a>

### 178 · Cambiar de idioma desde /en lleva a una página inexistente

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Va a rutas como /es/en/explore. Casi nadie llega a /en.
- **Arreglo:** En languagePath, quitar cualquier prefijo de idioma antes de poner el nuevo.
- **Dónde:** `src/ui/LanguageSwitcher.tsx:18`
- **Cómo se reproduce:** Open /en, /en/explore or /en/sets/gobball-set, which are prerendered and supported routes, then choose Español, Français or Português in Settings, the footer or the language suggestion notice.

<a id="h179"></a>

### 179 · Los enlaces de idioma del pie pierden los filtros

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Explorar vuelve a la primera página sin filtros.
- **Arreglo:** Agregar la búsqueda actual tras hidratar o navegar con useLanguageChange.
- **Dónde:** `src/components/SiteFooter.tsx:112`
- **Cómo se reproduce:** Open /explore?class=cra&q=feu&page=3 and click 'Français' in the footer.

<a id="h180"></a>

### 180 · Algunos números usan el formato del navegador y no el del sitio

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El registro de la Forja y algunas valoraciones mezclan coma y punto.
- **Arreglo:** Pasar i18n.language a toLocaleString y cambiar toFixed(1) por Intl.NumberFormat.
- **Dónde:** `src/features/optimizer/useForge.ts:477`
- **Cómo se reproduce:** Use the French or Portuguese site in a browser whose language is English, and run the Forge.

<a id="h181"></a>

### 181 · /events se sirve con el título y la dirección canónica del inicio

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Los buscadores lo ven como duplicado y al compartirlo sale la tarjeta del inicio.
- **Arreglo:** Agregar 'events' a STATIC_PAGES, quitarlo de CLIENT_ONLY y ajustar el test del Worker.
- **Dónde:** `src/worker/index.ts:70`
- **Cómo se reproduce:** A crawler or a link-preview service requests /events, /es/events, /fr/events or /pt/events, which the site footer links from every page.

## L9 · Accesibilidad y personaje

<a id="h59"></a>

### 59 · Escape en la paleta de comandos también cierra la ventana de abajo

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Puede cortar una búsqueda en curso de la Forja o borrar lo escrito en Publicar. No se comprobó en un navegador real.
- **Arreglo:** Pasar el cierre a useFocusTrap, quitar el manejo de Escape propio de la paleta y dar tabIndex={-1} al panel. Verificar con Playwright.
- **Dónde:** `src/components/CommandPalette.tsx:34`
- **Cómo se reproduce:** Open The Forger (or the item catalog, Publish, etc.), press Ctrl/Cmd+K (the palette opens over it: z-60 against z-50), then press Escape to leave the palette.

<a id="h60"></a>

### 60 · Al cerrar ventanas con campo enfocado se pierde el foco del teclado

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Tras equipar cada ítem, quien usa teclado o lector de pantalla vuelve al inicio de la página.
- **Arreglo:** Guardar el elemento que abrió la ventana antes de que actúe autoFocus, o quitar autoFocus y dejar que useFocusTrap ponga el foco. Agregar el caso a Modal.test.tsx.
- **Dónde:** `src/ui/useFocusTrap.ts:35`
- **Cómo se reproduce:** With the keyboard, open an equipment slot's catalog, then close it with Escape or by equipping an item. Dialogs using the same Modal + autoFocus pattern: ItemCatalog.tsx:188, SetsCatalog.tsx:238, AuthModal.tsx:100, ResetPasswordModal.tsx:60, PublishModal.tsx:322 (when the field is not disabled), Collections.tsx:80, LibraryParts.tsx:362 and 526.

<a id="h101"></a>

### 101 · Si no carga el archivo del personaje 3D, toda la página se vuelve pantalla de error

**P2 · esfuerzo S · confirmado**

- **Qué pasa:** Un adorno que falla deja inservible el planificador o la página de la build, sobre todo sin conexión.
- **Arreglo:** Usar safeLazy con el retrato 2D como respaldo, y también en los otros cuatro lazy de EquipmentGrid. Arreglar antes el respaldo 2D sin WebGL.
- **Dónde:** `src/features/equipment/EquipmentGrid.tsx:29`
- **Cómo se reproduce:** The CharacterStage chunk fails while offline, or fails again within 5 minutes of the automatic recovery reload (deploy still propagating, cached 404). 3D is the default mode, so the chunk is requested on every workshop or build visit with a class.

<a id="h182"></a>

### 182 · En la paleta, Enter ejecuta un comando distinto al enfocado con Tab

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Puede sacarte del planificador. Con las flechas funciona bien.
- **Arreglo:** Actualizar la selección al recibir foco o quitar los botones del orden de Tab.
- **Dónde:** `src/components/CommandPalette.tsx:78`
- **Cómo se reproduce:** In the workshop press Ctrl+K, press Tab until 'The Forger' has the focus ring, then press Enter.

<a id="h183"></a>

### 183 · Atrás en el móvil sale de la página en vez de cerrar la ventana

**P3 · esfuerzo M · confirmado**

- **Qué pasa:** Se pierde lo escrito en Publicar o los filtros del catálogo. La build se conserva.
- **Arreglo:** Agregar una entrada de historial al abrir ventanas y cerrarlas con popstate. Empezar por las de pantalla completa en móvil.
- **Dónde:** `src/ui/Modal.tsx:71`
- **Cómo se reproduce:** On a phone, enter the workshop from another page or from a search result, open an item catalog (full screen at 700px and below) or Publish, and use the system Back gesture.

<a id="h184"></a>

### 184 · Escape con el filtro de stats abierto cierra todo el catálogo

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Se pierden búsqueda y filtros.
- **Arreglo:** Manejar Escape en StatFilter: cerrar el desplegable, detener el evento y devolver el foco.
- **Dónde:** `src/ui/StatFilter.tsx:175`
- **Cómo se reproduce:** In the item catalog set a search or some filters, open the stat dropdown (focus moves to its search box) and press Escape to close the dropdown.

<a id="h185"></a>

### 185 · El aviso de versión nueva tapa el botón de la Forja en móvil

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Un toque puede recargar la página en vez de encender la forja. Calculado desde el CSS.
- **Arreglo:** Poner los avisos por debajo de las ventanas o retenerlos mientras haya una abierta.
- **Dónde:** `src/ui/shell.css:491`
- **Cómo se reproduce:** On a 390x844 phone keep The Forger's order screen open across a deploy, switch apps and come back so the version check runs.

<a id="h186"></a>

### 186 · La selección con flechas en la paleta sale de la vista y no se anuncia

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** El jugador pulsa Enter sin ver qué ejecuta, y el lector de pantalla no dice nada.
- **Arreglo:** Desplazar la fila activa a la vista y usar los roles combobox, listbox y option.
- **Dónde:** `src/components/CommandPalette.tsx:76`
- **Cómo se reproduce:** In the workshop press Ctrl+K and hold ArrowDown past the visible rows, or use the arrows with a screen reader. The shortcuts page documents this as the way to move through results.

<a id="h187"></a>

### 187 · Sin WebGL, el respaldo 2D se cancela y queda un hueco vacío

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Pasa desde la segunda visita y siempre en el simulador. Es solo el dibujo.
- **Arreglo:** En useCharacterStage, guardar qué identidad falló en vez de reiniciar el estado en un efecto.
- **Dónde:** `src/components/useCharacterStage.ts:20`
- **Cómo se reproduce:** A device or browser with WebGL off or blocklisted. (a) Open the damage simulator (PvpArena), even the first time. (b) Open a build page or the workshop, leave, and come back in the same session.

<a id="h188"></a>

### 188 · Si el navegador pierde el contexto gráfico, el personaje queda en blanco

**P3 · esfuerzo M · confirmado**

- **Qué pasa:** Puede pasar al volver de segundo plano en un móvil. Se arregla al recargar; no se midió la frecuencia.
- **Arreglo:** Escuchar webglcontextlost y reconstruir, o pasar al retrato 2D (requiere el arreglo del respaldo).
- **Dónde:** `src/lib/character/renderer.ts:131`
- **Cómo se reproduce:** The browser drops the WebGL context while a stage is mounted, e.g. a phone tab sent to the background under memory pressure, a GPU driver reset, or a laptop resuming from sleep.

<a id="h189"></a>

### 189 · Un fallo de red al rotar deja el personaje en 2D

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Cambiar de 2D a 3D en Ajustes no lo recupera hasta cambiar de clase o recargar.
- **Arreglo:** Conservar la pose actual si falla la siguiente animación y limpiar el fallo al cambiar el ajuste.
- **Dónde:** `src/components/useCharacterStage.ts:19`
- **Cómo se reproduce:** Press rotate or the motion button during a brief network drop, so the new animation .bin fails. Once back online, set Settings > Character to 2D and then 3D.

<a id="h190"></a>

### 190 · Una miniatura dibujada con una pieza que falló queda incompleta toda la sesión

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Las tarjetas muestran al personaje sin sombrero, capa o mascota hasta recargar.
- **Arreglo:** Distinguir fallo de carga de 'sin aspecto conocido' y no guardar esa miniatura.
- **Dónde:** `src/features/builds/characterStill.ts:178`
- **Cómo se reproduce:** A gear skin or companion file fails once (brief network drop) while a card's still is being drawn in Explore, My Builds or a pinned build.

<a id="h192"></a>

### 192 · El Poutch puede parpadear un cuadro al golpearlo

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Desaparece un cuadro. No se midió cuántas veces pasa en un navegador real.
- **Arreglo:** Usar Math.max(0, now - hitAt.current) en CreatureStage.tsx:88.
- **Dónde:** `src/components/CreatureStage.tsx:88`
- **Cómo se reproduce:** Click an attack in the damage simulator when the next animation frame's timestamp is earlier than the click's performance.now(), which can happen when the main thread is busy.

<a id="h193"></a>

### 193 · Con movimiento reducido, cambiar el tamaño estira el personaje

**P3 · esfuerzo S · confirmado**

- **Qué pasa:** Solo en páginas de build, cerca de un 14% de deformación hasta el siguiente cambio.
- **Arreglo:** Incluir el tamaño del canvas y la densidad de píxeles en la clave de redibujo.
- **Dónde:** `src/components/CharacterStage.tsx:168`
- **Cómo se reproduce:** System 'reduce motion' is on, and the window is resized or a tablet rotated across the breakpoint with a character on screen (700 px on build pages, the desktop query in the workshop).

