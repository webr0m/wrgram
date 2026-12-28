# WRGram beta52 · anuncios de Google AdMob con consentimiento y revocación

Versión `1.0.0-beta52`, código Android **80**, paquete `cc.webrom.wrgram`.
PWA, Worker, API Node y contenedor Windows se versionan conjuntamente.
Fecha del lote: **25 de diciembre de 2026**.

## Cambios

- **Banner, intersticial y recompensado de Google AdMob** sobre la interfaz del
  `WebView`, siempre detrás del formulario de consentimiento del UMP. `MobileAds.initialize`
  no se llama ni una vez hasta que `canRequestAds()` lo autoriza, y el flujo va taggeado
  `setTagForUnderAgeOfConsent(true)`: los anuncios salen **sin personalizar**.
- **Vínculo de revocación dentro de la app.** `AdsSurface.privacy` llama a
  `UserMessagingPlatform.showPrivacyOptionsForm` —el formulario publicado, no una página— y al
  cerrarse vuelve a consultar `canRequestAds`, así que negar después de haber concedido quita el
  banner en el mismo gesto. Ajustes → «Anuncios de WRGram» lo ofrece con
  «Revocar o cambiar el consentimiento».
- **Puente:** cuarto verbo `ads.privacy`, declarado en `BridgePolicy`, despachado en
  `NativeBridge` con su respuesta pendiente fuera del `switch` y limpiada en `destroy()`,
  declarado en `HOST_ONLY_METHODS` (Android únicamente: la web no carga el SDK) y con plazo
  `USER_DRIVEN` en la interfaz compartida. Prueba de fuente: `apps/mobile-ui/src/rondaIK.test.ts`.
- **`app-ads.txt`** del publicador en `apps/web/public/app-ads.txt`: una línea,
  `google.com, pub-8258058186888619, DIRECT, f08c47fec0942fa0`, con el mismo identificador del
  que salen las cuatro unidades de `apps/mobile/android/app/build.gradle`.
- **Política pública** `apps/web/public/android/privacy/index.html`: apartado nuevo
  «Anuncios de Google AdMob» con los tres formatos, la ruta de revocación, los datos que declara
  Google, `tagForUnderAgeOfConsent` y los enlaces de sus políticas; re-ancleada a
  `1.0.0-beta52 (código 80)` con fecha 25-dic-2026 y sustituida la frase que negaba el uso de
  ID publicitario.
- **Notas de la app:** clave `80` en `apps/mobile-ui/src/releaseNotes.ts`.
- **TDLib re-anclada dentro del mismo código 80.** Se fusionó el PR en borrador #33 —merge local
  `3ae3f08` de la rama `automation/tdlib-2b4f90ae6181`, head `7ba8271`—, que sube el build TGX de
  `5bf7455f88c4` a **`2b4f90ae6181`** y la fuente tdlib/td de `13dc0eb1222c` a **`ba53e6aefe05`**.
  El `TdApi.java` nuevo tiene las mismas **169.706** líneas que el anterior y solo **3** renglones
  distintos: el `GIT_COMMIT_HASH` de la línea 16 y la documentación de `UserFullInfo.communityId` en
  `:109255` y `:109391`. Cero altas y cero bajas de tipos, así que **el portón de paridad no se
  mueve** y ninguna de las treinta y nueve pruebas que leen el archivo quedó huérfana. OpenSSL
  3.5.10, el NDK r30 y `libcryptox.so`/`libsslx.so` conservan su hash; lo único que cambia de bytes
  son los cuatro `libtdjni.so`. El registro cronológico de la ronda, con las mediciones del merge,
  del despliegue y del portón, está en [validación](validation.md).

## Alta en AdMob · 25 de diciembre de 2026

- WRGram registrado **como app aún no en tienda**; App ID
  `ca-app-pub-8258058186888619~6414987536`. Unidades de producción: banner
  `…3856272805`, intersticial `…5426852267`, recompensado `…4486314849`.
- Mensaje de consentimiento **publicado**: `WRGram · privacidad europea · ES EN DE`, con
  `https://wrgram.webrom.cc/android/privacy/` como política, «No consentir» como respuesta por
  defecto y las 34 regiones del EEE, Reino Unido y Suiza. El panel lo muestra en la fila
  «25 dic 2026 · Publicado».
- Cero `ConsentDebugSettings` en el árbol: ningún identificador de dispositivo de prueba viaja
  en el paquete, así que el release ejercita el mismo formulario que verá la tienda.

## Estado

- **Desplegada el 25 de diciembre de 2026** tras integrar las trece ramas de Dependabot (ronda IL).
  `wrangler deploy` sube el Worker y los **51** archivos del build público; `Version ID`
  `0ac21738-993b-405a-b725-32e374c97742`, con el dominio personalizado `wrgram.webrom.cc`.
  Medido al otro lado: `/app/version.json` dice `1.0.0-beta52`, `/api/health`
  `{"service":"wrgram-edge","version":"1.0.0-beta52","methods":363}` y el `app-ads.txt` servido
  pesa lo mismo que el del árbol —SHA-256 `ed13df6c419635093520aeeecb8b4016dc07008ed52d844d1a9d823082f1f0d9`,
  los mismos **59** bytes —corregido el 27 de diciembre: esta hoja escribía 51, y el archivo medido
  en el árbol y en la URL pesa 59 con ese SHA—, así que la consola ya cita una URL pública real. La política se volvió a
  leer de `https://wrgram.webrom.cc/android/privacy/`: **49.225** bytes y SHA-256
  `22f7d181541d30f6af2da6cca85aec9a84fa14d81223685b0f529ca8ed536576`, idénticos a los del archivo,
  con el ancla `1.0.0-beta52 (código 80)` dos veces y el apartado de anuncios presente.
- **Gateway del miniPC al día.** Salen **114** archivos de `apps/api` y `packages` con el patrón de
  la GE —cotejo de hashes antes del `tar`, respaldo en `.deploy-il-<commit>\backup`, copiado,
  comprobación de hash renglón a renglón, reinicio de la tarea `wrgram-web-api` con el dueño del
  `8788` verificado y rollback si algo falla—: `aplicado=215883d archivos=114 health=200`. El
  gateway se levanta en `127.0.0.1:8788/health` diciendo
  `{"status":"ok","service":"wrgram-api","version":"1.0.0-beta52"}` y el túnel sigue vivo: una
  ruta inexistente devuelve el 404 de Fastify con el prefijo `/api` ya quitado, o sea que el borde
  sigue pasando al gateway después del reinicio. El reinicio corta las sesiones activas, que es el
  precio conocido del método. El instrumento queda en `.tools/il-deploy.mjs`, con la lista de rutas
  en `.tools/il-api.txt` y el cotejo completo en `.tools/minipc-cotejo.mjs` —los tres locales, sin
  versionar, igual que el `.tools/ge-deploy.mjs` de la ronda GE—.
- **Paquete compilado, firmado, subido a Play y PUBLICADO en la alpha.** El trío vigente se recompiló **dos** veces:
  primero después de las trece fusiones de Dependabot y otra vez después de fusionar el #33, así que
  el AAB que subiría a la consola lleva dentro `firebase-messaging` 26.0.3, `work-runtime` 2.12.0,
  `androidx.fragment` 1.9.2, `org.json` 20261213, el wrapper Gradle 9.9.4 y la TDLib
  `2b4f90ae6181`. Los dos paquetes anteriores quedan junto a él como `*.pre-deps` y `*.pre-tdlib`.
  Play Console no se tocó en este lote y Google Play sigue en **beta50/código78**, Prueba cerrada -
  Alpha. No se modifica Producción, países ni verificadores. **Corregido al cerrar la ronda IP, el
  25 de diciembre de 2026:** las dos frases se quedaron cortas. El AAB de la tabla **sí** entró en la
  consola y el **envío 69** de las 5:43 p.m. quedó **En revisión**, y el punto de partida no era el 78:
  la alpha tenía el **79/beta51** publicado desde el 13 dic 11:23 a.m. (envío **67**). Lo que sigue
  siendo cierto es el límite: Producción, países y verificadores no se tocaron. El registro, abajo.
  **Actualizado el mismo 25 de diciembre al cerrar la ronda IQ:** el **envío 69** salió de revisión y
  figura **Publicado**; la pista dice «Activo Versión más reciente: 80 (1.0.0-beta52) · 178 países o
  regiones», «Disponible para verificadores específicos», fecha de lanzamiento 25 dic 5:52 p.m.. El
  código 80 ya es lo que se instala desde la alpha.
- **[Prerelease GitHub beta52 publicada](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta52)**
  por autorización explícita del titular, sobre `main` en `1193aea`, con la etiqueta
  `v1.0.0-beta52` y marcada como pre-release, igual que beta42/beta43/beta44/beta51. Tres assets: el
  AAB (**95.872.801** bytes), el APK (**212.657.911**) y el manifiesto `SHA256SUMS-beta52.txt`
  (**180** bytes, SHA-256 `8d888706350183485b35ec93f25a7c8639a495d852a8a1bd99b2c0c6a5c01c29`). El cotejo
  se hizo por el lado de GitHub, no por el del disco: los `digest` que el propio release devuelve son
  `sha256:b94830570f407b5b53d18feb0c447d4bf64edebb83337f7f00e8e26bff0d8787` y
  `sha256:f23c913aac160539869cbe4979faaecaa0ff21e6d4f8cb17d882e98ceb2a89cc`, o sea los dos de la tabla
  de abajo sin volver a calcular nada. Y se probó del lado público, sin credenciales: el manifiesto
  desciende con sus **180** bytes y SHA-256 `8d888706…` —el `digest` que GitHub anuncia para el asset—,
  y los dos binarios responden `206` con `content-range` **95.872.801** y **212.657.911**.
  El repositorio es público, así que las dos descargas lo son
  desde este momento; el mapa R8 y el ZIP de Windows no se adjuntan y ningún release anterior
  (beta49/beta50/beta51) se sobrescribe. **Seguir sin nada en Play no cambia**: lo publicado es una
  etiqueta de Git con dos binarios firmados, no una subida a la consola. **Superado el mismo 25 de
  diciembre por la ronda IP:** la subida llegó después de esta frase y el **envío 69** está **En
  revisión**; lo que no cambió es que el release de GitHub sea solo Android, sin mapa R8 ni ZIP.
- **Empujado**: `cf0e7cb` sale a `origin/main` con las trece ramas de Dependabot cerradas como
  **Merged** en GitHub (`29`→`42`, salvo la `33`, que es el PR en borrador de TDLib), y la ronda IL
  sigue subiendo hasta `59edabc`, que es la cabeza desplegada; encima entran `51acde4` y `815ddaa`.
  El #33 se fusionó **en local** (`3ae3f08`, con `7ba8271` como único cambio material), así que
  GitHub lo cierra como **Merged** en cuanto `7ba8271` llega a `main` como ancestro del merge, y
  `f18bc51` trae los tres documentos re-anclados. El merge no toca nada de `apps/api` ni de
  `packages`: lo desplegado en el Worker y en el miniPC sigue siendo byte a byte lo que hay en `main`.
- **CI verde sobre esa cabeza**: el workflow `Validation` queda `success` en `59edabc`
  ([run 51817477884](https://github.com/webr0m/wrgram/actions/runs/51817477884)) y también en `815ddaa`
  ([run 51820747994](https://github.com/webr0m/wrgram/actions/runs/51820747994)), este último ya con
  el lock `2b4f90ae6181` dentro: `pnpm install --frozen-lockfile` sobre el lock reconciliado, el escaneo
  de secretos, el cotejo de TDLib y las nativas ancladas —`node scripts/prepare-tdlib.mjs`, que es el
  paso entero—, la cascada de typechecks, el vitest raíz, el build, las pruebas JVM de Android con
  `lint` y `assembleDebug`, y los dos pasos de Windows —shell y política—.
  Los dos runs anteriores (`0b27ad0` y `215883d`) terminan `cancelled`: GitHub corta el run en curso
  cuando entra un push nuevo por encima, no porque fallaran. De los empujes de solo documento, `7dc563d`
  y `a99e6ba` corren la misma suerte y `df675d1` termina **rojo** por las once agujas de `## Ejecutado`
  que se describen abajo; con ellas re-ancleadas, `3ebc1be` vuelve a `success`
  ([run 51825923405](https://github.com/webr0m/wrgram/actions/runs/51825923405)) con la TDLib
  `2b4f90ae6181` y el lock anclado en la cabeza. El push siguiente, `ab8fab1`, cae rojo por un
  **`503`** de `raw.githubusercontent.com` en el paso `Verify pinned TDLib and native libraries` —el
  script todavía no reintentaba— y su run re-ejecutado queda **`success`** a las 18:20:43Z del 25 de diciembre,
  con el mismo lock y el mismo commit que habían pasado en `3ebc1be`. El registro de la ronda, `5cb9032`,
  pasa `success` entero en el run 51828774749, y el run 51830056784 del `db59cd6` —rojo por la ventana
  larga de `503` que las cuatro ventadas del reintento no cubrieron— queda **`success`** al re-ejecutarse
  sobre el mismo commit. Después de las dos rondas de Play, `3875546` (ronda IO) y `d9d3ebf` (ronda IP)
  pasan cada uno a la primera, con el run 51839973128 y con el run
  [51847169098](https://github.com/webr0m/wrgram/actions/runs/51847169098) respectivamente: las
  veintiséis agujas re-ancleadas de la IP verdean sin re-ejecución.
- Las cuatro respuestas de Play que mueve la monetización están redactadas en
  [Seguridad de los datos](play-data-safety.md): «Registros de fallos» y «Diagnósticos» como tipos
  nuevos, los fines publicitarios/analítica sobre los tres tipos ya declarados, «Contiene
  anuncios» → **sí** y la frase de monetización en la ficha. Notas `es-419` para la consola:
  [play-release-notes-beta52-es-419.txt](play-release-notes-beta52-es-419.txt).

## Validación local

- **6.052 Vitest en 325 archivos**, cero rojas, con `scripts/release-version.test.mjs`
  incluyendo el README. La corrida se repitió entera sobre el árbol con el #33 fusionado y dio lo
  mismo: **6.052** en **325**, porque el anclaje nuevo no mueve ni una línea del esquema. Los 83
  archivos que aún importaban las clases C# borradas por `895fbcb` siguen excluidos por inventario
  explícito (`scripts/legacy-desktop-vitetest-exclusions.json`), no por rojo silencioso.
- **Once agujas de documento re-ancleadas por abrir ronda.** El bullet nuevo de la IM se puso al frente
  de `## Ejecutado` en `docs/validation.md`, y siete archivos de prueba dejaron de ver la IL como primer
  bullet: `rondaFX`, `rondaFY` y `rondaFZ` pasan a mirar `(ronda IM)` con sus posiciones absolutas
  (`i + 11`→`i + 12`, `i + 10`→`i + 11`, `i + 9`→`i + 10`), las cuatro listas de
  `rondaGA`/`rondaGB`/`rondaGC`/`rondaGD` bajan un puesto con `filas[i + k + 1]`, y las cuentas de la
  validación suben a **3.046** renglones y **2.241.129** bytes con los **25.840** de `rondaFX.test.ts`
  que mide la GA. El run `51824891397` del workflow `Validation` sobre `df675d1` cae **rojo** por esas
  once agujas **antes** de re-anclarlas —no por el paquete ni por el código—; re-ancleadas, la suite
  vuelve **6.052** en **325** con `exit 0` y los **11** typechecks `Done`. La torre
  (`docs/web-tdlib.md`) no se tocó: sigue en **1.108**/**236.448**.
- **Ronda IN: el descargador de TDLib deja de leer un pico del CDN como fallo de anclaje.** El descargador pasa a
  `downloadWithRetry` en `scripts/tdlib-update-policy.mjs` —**4** intentos con esperas de
  **1.500 / 3.000 / 6.000** ms— y `scripts/prepare-tdlib.mjs` lo usa conservando la forma del mensaje
  (`Download failed (503): java/org/drinkless/tdlib/Client.java`, con el motivo en `error.reason`).
  Solo se reintentan `408/425/429/500/502/503/504` y errores de transporte: un `404` falla en el primer
  intento y el cotejo SHA-256 sigue sobre el cuerpo recibido, así que ningún reintento afloja el anclaje.
  **3** pruebas nuevas en `scripts/tdlib-update-policy.test.mjs` (**5**→**8**) lo sujetan, y el camino
  real se comprueba borrando `vendor/java/org/drinkless/tdlib/Client.java`: vuelve con el
  **`644fcba4…`** del lock y el script sale **0** con la TDLib `2b4f90ae6181`. La suite sube a
  **6.055** en **325** archivos con cero rojas; el bullet nuevo al frente del cajón se lleva
  **26** agujas de posición y de cuenta —`(ronda IN)`, `i + 13`/`i + 12`/`i + 11`, `filas[i + k + 2]`,
  la validación en **3.047**/**2.243.088** y `rondaFX.test.ts` en **26.001**—. El portón de paridad,
  intacto: el cambio no añade ni quita RPC ni verbos. El reintento amortigua el pico, no el apagón:
  el run 51830056784 del push `db59cd6` agotó las cuatro ventadas contra la misma ventana de `503`
  (**12** s) y volvió a ganar la re-ejecución del job.
- **Ronda IO: el prerelease `v1.0.0-beta52` se publica en GitHub y la ficha deja de negarlo.** Por orden
  y autorización explícita del titular, `gh release create` deja la etiqueta sobre `main` en `1193aea`
  como pre-release con tres assets: el AAB (**95.872.801**), el APK (**212.657.911**) y
  `SHA256SUMS-beta52.txt` (**180** bytes, `8d888706350183485b35ec93f25a7c8639a495d852a8a1bd99b2c0c6a5c01c29`).
  El cotejo se hizo del lado de GitHub, no volviendo a calcular nada en el disco: los `digest` que
  devuelve el propio release son `sha256:b9483057…` y `sha256:f23c913a…`, los dos de la tabla de abajo.
  Con la publicación dos frases de esta ficha pasan a ser falsas y se reescriben: la de límites, que
  afirmaba «**no se crea el** release `v1.0.0-beta52` en GitHub», y la de artefactos, que excluía el AAB
  de las descargas. Lo que **no** se adjunta sigue siendo el mapa R8 y el ZIP de Windows, así que la
  descarga de escritorio del README queda en `v1.0.0-beta51` y Play sigue exactamente igual: **nada
  subido**, beta50/código78. **Las dos frases de esa cola las levantó la ronda IP el mismo 25 de
  diciembre** —el envío **69** quedó **En revisión** con el 80 dentro, y la alpha arrancó este lote con
  el **79/beta51** publicado—; el bullet de la IP, más abajo, y la **IQ** del mismo día sacó el 69 de
  revisión: hoy el 80 está **Publicado**. El bullet nuevo al frente del cajón se lleva otras **26** agujas —**7**
  marcadores `(ronda IN)`→`(ronda IO)`, **13** de posición (`i + 14`/`i + 13`/`i + 12`/`i + 11` y las
  cuatro listas `filas[i + k + 3]`) y **6** de cuenta: la validación en **3.048**/**2.245.403** —un
  renglón y **2.315** bytes sobre la IN— y `rondaFX.test.ts` en **26.118**, **117** más—, y las siete
  pruebas afectadas vuelven verdes en el primer pase. La suite raíz queda **6.055** en **325** archivos
  con cero rojas. La torre no se tocó: **1.108**/**236.448**.
- **Ronda IP: el código 80 entra en Play Console y el envío 69 queda en revisión.** Por orden y
  autorización explícita del titular —«deploya en mi playstore», con el alcance *subir + declaraciones
  + revisión* elegido en la misma ronda— sube el AAB de la tabla, no las dos generaciones descartadas,
  y la release se lista `80 (1.0.0-beta52)` con **lanzamiento completo (100 %)** sobre los **178**
  países/regiones. Las notas `es-419` se pegan del archivo canónico —**471** bytes, **468** caracteres,
  «tú» y «→» incluidos— dentro del marcador `<es-419>` del único textarea y la consola las confirma en
  **1** idioma. Entran tres escrituras de política: «Contiene anuncios» → **sí**, «ID de publicidad» →
  **sí** con motivo «Publicidad o marketing», y Seguridad de los datos con **Registros de fallas** y
  **Diagnóstico** como tipos recopilados y compartidos, opcionales y no efímeros, más Publicidad y
  Estadísticas en «Dispositivo u otros IDs» e «Interacciones en la app» y Publicidad en «Ubicación
  aproximada». El rastro de la consola es explícito: **envío 68** (5:17 p.m., 2 cambios) **Cancelada**
  a las 5:43 p.m., **envío 69** (5:43 p.m., **4** cambios) **En revisión**, y la pista «Activo Versión 80
  (1.0.0-beta52) en revisión 178 países o regiones». Con la vista encima caen dos cosas que este
  documento afirmaba: la alpha no estaba en el 78 —**envío 67**, «79 (1.0.0-beta51) · Iniciar lanzamiento
  completo», publicado el 13 dic 11:23 a.m.— y «Contenido de la app» cierra con **1** sola declaración
  pendiente, **Permisos de ubicación** con límite **28 ene 2027**, más **«Ubicación precisa»** sin
  declarar. La ficha pública no recibió una letra. El bullet nuevo al frente del cajón se lleva otras
  **26** agujas —**7** marcadores `(ronda IO)`→`(ronda IP)`, **13** de posición (`i + 15`/`i + 14`/
  `i + 13`/`i + 12`/`i + 11` y las cuatro listas `filas[i + k + 3]`→`filas[i + k + 4]`) y **6** de
  cuenta: la validación en **3.049**/**2.248.528** —un renglón y **3.125** bytes sobre la IO— y
  `rondaFX.test.ts` en **26.223**, **105** más—, y las siete pruebas afectadas vuelven verdes en el
  primer pase. La torre no se tocó: **1.108**/**236.448**.
- **Ronda IQ: las dos deudas de la consola se escriben y el envío 69 queda Publicado.** Por orden del
  titular se cierran los dos huecos que la IP dejó abiertos, con el código delante antes de escribir
  nada. **Permisos de ubicación** —la única «Requiere atención», límite **28 ene 2027**— se declara en
  `app-content/background-location-permissions` con **Compartir ubicación por única vez**, **Seguimiento
  en vivo** y **Otro** (**426**/500) y un motivo de la precisa de **2.450**/4.000: `share.location`
  (`NativeBridge.java:860`), `location.live.start` (`:861`, con `lastFix()` en `:4842` y la suscripción a
  GPS/red en `:4889`) y `web_app_request_location` (`MiniAppActivity.java:83`). No se marca «Acceso a la
  ubicación del navegador» porque la geolocalización del WebView está desactivada en los dos contenedores
  (`ShellActivity.java:308`, `MiniAppActivity.java:49`) y no se declara acceso en segundo plano porque el
  manifiesto no pide `ACCESS_BACKGROUND_LOCATION` ni `FOREGROUND_SERVICE_LOCATION` (`AndroidManifest.xml:7-8`).
  **«Ubicación precisa»** entra en el cuestionario: la categoría pasa de **1** a **2** tipos y queda
  recopilada **y** compartida, **no** efímera, **opcional**, con el único fin **Funciones de la app** en
  las dos preguntas; el paso 5 la muestra en compartidos y en recopilados. La consola guarda las dos como
  cambios listos y el envío se hace tras plantearle al titular que un envío nuevo podía cancelar el 69: no
  lo canceló. El registro, vuelta a leer a las 8:44 p.m., dice **envío 70** (8:29 p.m., **1** cambio
  etiquetado «Contenido de la app») **Publicado** y **envío 69** (5:43 p.m., **4** cambios) **Publicado**, sin
  ningún envío quedando en revisión, con la pista en «Activo Versión más
  reciente: **80 (1.0.0-beta52)** · 178 países o regiones · Disponible para verificadores específicos»,
  fecha de lanzamiento 25 dic 5:52 p.m. —todo lo que este documento daba «en revisión» queda corregido—.
  «Contenido de la app» cierra sin nada requiriendo atención: **14** declaraciones completadas, con Seguridad de los datos,
  Permisos de ubicación, Anuncios e ID de publicidad fechadas el 25 dic 2026. El renglón nuevo del cajón mueve **26** agujas —**7**
  marcadores `(ronda IP)`→`(ronda IQ)`, **13** de posición (`i + 16`/`i + 15`/`i + 14`/`i + 13`/`i + 12` y
  las cuatro listas `filas[i + k + 4]`→`filas[i + k + 5]`) y **6** de cuenta: validación **3.050**/**2.252.041**
  —un renglón y **3.513** bytes sobre la IP— y `rondaFX.test.ts` **26.328**, **105** más—. La suite raíz del
  primer pase sale **2** rojas en `citasNativas.test.ts`, el cortafuegos que no estaba en las siete: la cita
  nueva `NativeBridge.java:860` cae sobre una rama del `switch` que no estaba registrada, así que entra la fila
  `860: ['share.location']` y suben sus dos cuentas —`Object.keys(cables)` **130**→**131** y `cited.size`
  **501**→**502**—; las cuatro pruebas que leen la tabla (`rondaDL`, `rondaDT`, `rondaDW` y las excluidas
  `rondaDU`/`rondaDV`) no se mueven porque `linea()` cae al `find` cuando el índice falla y la fila nueva entra
  por debajo de sus anclas. Después, la re-lectura del registro de envío corrige el estado del 70 dentro del
  propio renglón de la IQ —no se añade línea, así que los **3.050** renglones siguen— y los **4** contadores
  de bytes pasan a **2.252.247**, **206** más. Con eso la suite vuelve a **325** archivos / **6.055** pruebas
  verdes y la torre sigue en **1.108**/**236.448**.
- `apps/api` **83** archivos, `apps/mobile-ui` **205** de **288** recolectados, `apps/web` **5**,
  `apps/mobile` **3**: cero pruebas rojas en los cuatro proyectos.
- **11** typechecks —`pnpm -r typecheck` otra vez con el #33 fusionado: **11** proyectos `Done`, salida
  **0**—, `check-web-parity` con el portón en **RPC=363, navegador=26, sesión=2,
  host-null=9, invocados-literales=333, pendientes=13, nombrados-sin-brazo=14,
  android-sin-brazo=15**, escaneo de secretos sobre **1.292** archivos y build público validado:
  **48** archivos en `apps/web/dist` —los **47** de beta51 más el `app-ads.txt`— y **32** en la UI
  compartida. El escaneo se corrió otra vez con el lote entero en el índice, que es lo que suma las
  **4** rutas nuevas. El portón se volvió a medir con el TDLib del #33 dentro y escupió la misma
  línea, incluyendo su cola `TDLib: 840 llamadas en 44 archivos (467 tipos, 287 verbos de 1114)`:
  el `1114` sale de `@prebuilt-tdlib/types` del gateway Node, que este bump no toca.
- `scripts/android.ps1 -Task release` **sin** `-SkipLegacySuite`: `:app:testDebugUnitTest`
  **78** suites y **608** pruebas con **0** fallos, `lintRelease` **0** errores y **26** avisos
  —ninguno en `AdsSurface` ni `AdsPolicy`—, `bundleRelease` y `assembleRelease`. Las **78** suites
  se volvieron a ejecutar aparte con `--rerun` sobre el `classpath` ya fusionado, para que el conteo
  no venga de un resultado anterior a la ronda IL: mismos **608** con **0** fallos. Con el #33
  fusionado el ritual las volvió a correr él solo —`:app:testDebugUnitTest` sin `UP-TO-DATE` y los
  **78** XMLs escritos a las 14:32—: otra vez **608**, **0** fallos, **0** saltadas, y con
  `:tdlib:compileReleaseJavaWithJavac` y `:tdlib:mergeReleaseNativeLibs` ejecutados, que es la
  prueba de que el Java se compiló contra el `TdApi.java` nuevo y las nativas nuevas entraron al AAB.
- R8 ejercitado contra el SDK de anuncios por primera vez: el mapa conserva
  **644** renglones de `com.google.android.ump` y `cc.webrom.wrgram.AdsSurface` se ofusca a
  `f4`, es decir, el consumo de las reglas del `AAR` pasó la minificación. Sobre el paquete
  pre-dependencias eran **648**: los cuatro renglones de diferencia son renombrado de métodos dentro
  del propio mapa, no tipos que desaparezcan, porque los renglones de clase `com.google.android.ump`
  son **8** en los dos mapas y **2** las marcas `R8$$REMOVED$$CLASS` en los dos. Fusionado el #33,
  el ritual regeneró el mapa y salió **idéntico byte a byte** al del paquete pre-tdlib —los mismos
  60.846.344 bytes y la misma SHA-256 `39a92c646fa6999e3c4c37aa74f1a4370ab71c7eb39a356b863b574984066e3a`—:
  a R8 le importan los tipos y los nombres, no los `.so` ni un comentario de Javadoc.
- `bundletool validate` correcto, `zipalign -c -P 16 4` correcto, `apksigner verify` con el
  **mismo** certificado de subida que beta51 (SHA-256
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`,
  `CN=WRGram Upload, OU=Mobile, O=Webrom`).
- **24** bibliotecas nativas despojadas de símbolos, tanto en el APK como en el AAB: son cuatro más
  que en el paquete pre-dependencias porque `firebase-messaging` 26.0.3 arrastra
  `androidx.datastore:datastore-preferences:1.1.7` y con él
  `libdatastore_shared_counter.so` en los cuatro `abi`, como se lee en el grafo de
  `:app:dependencies --configuration releaseRuntimeClasspath`. El conteo sigue en **24** con el TDLib
  del #33 y lo que cambió es el tamaño de `libtdjni.so` dentro del APK: 17.068.136 en arm64-v8a,
  15.537.864 en armeabi-v7a, 32.884.632 en x86 y 32.525.656 en x86_64, o sea **98.016.288** bytes
  frente a los **98.017.280** del paquete de las 13:55 —**992** bytes menos en total, repartidos en
  las cuatro ABI—. Las otras dos bibliotecas ancladas no se movieron de hash.
- **Los 32 assets UI** del APK y del AAB coinciden byte a byte con `apps/mobile-ui/dist`, que es lo
  midió la pasada del mediodía. Sobre el APK del #33 se repitió con otra técnica —la tabla `unzip -v`
  contra un CRC-32 calculado en local—: las **32** entradas bajo `assets/ui/` casan en tamaño y CRC
  con los **32** archivos del `dist`, sin sobrantes ni faltantes. En el AAB nuevo no se volvió al
  cotejo archivo por archivo; lo que sí se le midió es que las nativas entran despojadas.
- El AAB del release pasa de **531** entradas de payload verificadas (beta51) a **554** con los
  anuncios y a **557** tras la ronda IL: las **23** primeras son del SDK de anuncios y del UMP, y la
  diferencia final contra el `pre-deps` son ocho entradas nuevas —los cuatro `.so` de `datastore` y
  cuatro `.version`/`LICENSE` de `androidx`— frente a cinco perdidas, que son los cuatro
  `firebase-encoders*`/`firebase-annotations.properties` que el mensajería 26 consolida y el
  `androidx.room_room-ktx.version` que deja de publicarse. Con el TDLib del #33 el verificador vuelve
  a decir **557** contra las **531** de beta51: el bump cambia bytes dentro de los cuatro `libtdjni.so`
  y no añade ni una entrada.
- **El anclaje, vuelto a medir en dos niveles.** `node scripts/prepare-tdlib.mjs` sale **0**: baja el
  `TdApi.java` y los cuatro `libtdjni.so` del commit `2b4f90ae6181`, los coteja contra el lock, valida
  el ELF y la alineación de 16 KB, los despoja con el `llvm-strip` fijado por hash y comprueba que los
  bytes despojados coinciden con `shipped` —que es justo donde habría abortado si el PR hubiera fijado
  una suma imposible de reproducir—. Después se recalcularon aparte, releyendo el disco, las **30**
  sumas del lock: **2** Java, **12** nativas originales y **16** empaquetadas → **30 correctas, 0 fallidas**.
- Manifiesto release combinado: `com.google.android.gms.permission.AD_ID` y
  `ACCESS_ADSERVICES_AD_ID`, con el marcador
  `com.google.android.gms.ads.APPLICATION_ID = ca-app-pub-8258058186888619~6414987536`.
- **Windows rehecho con el `WebView2` de la ronda IL**: `scripts/desktop.ps1 -Task publish` sale **0**
  con `dotnet build` en `Release`, las **43** comprobaciones de política del escritorio, los **11**
  vitest de `scripts/desktop-shell.test.mjs` y el `publish` autocontenido `win-x64` en un archivo. El
  `Microsoft.Web.WebView2.Core.dll` que entra es **1.0.4402.50**, el `WRGram.Desktop.exe` pesa
  **72.046.302** bytes (beta51: **72.046.198**, ciento cuatro más) con SHA-256
  `31c95ba76b8d68bc70ecb83e572f76c0e16445930bf617d1d7debd87f40ce6bf` y `ProductVersion`
  `1.0.0-beta52+4e3831a…`; el ZIP de una sola entrada releído byte a byte contra el disco da lo mismo.
  No se firma ni se sube a ningún lado: sigue siendo el binario que se reparte a mano y que pide el
  runtime de WebView2. El #33 no lo roza: el ZIP de las 14:14 sigue ahí con su SHA-256
  `2b34255c9a9df2ccdc9066217c3fb4ad623b8399f3244c6fbc61028dacca948c`, y la tabla de sumas
  `artifacts/SHA256SUMS-beta52.txt` se reescribió con el APK nuevo junto a ese ZIP sin tocar.
- **El APK release firmado, instalado y arrancado en el emulador**, y repetido con el paquete
  reconstruido de la ronda IL (`emulator-5554`, API 36, `cc.webrom.wrgram` código **80** /
  `1.0.0-beta52`, desinstalación previa e instalación nueva, no `-r` sobre la debug):
  `mCurrentFocus` en `cc.webrom.wrgram.ShellActivity`, proceso vivo y **0** líneas de
  `FATAL`/`Uncaught`/`UnsatisfiedLinkError`/`CANNOT LINK` sobre **2.125** renglones de `logcat` en
  esta pasada —**6.537** en la del paquete pre-dependencias—. **R8 no rompe el arranque del paquete
  con anuncios**, que era el fallo que tumbó la release 60, ni con el `firebase-messaging` 26 dentro.
- **Tercera pasada del arranque, ya con el TDLib del #33 dentro** (mismo emulador, desinstalación
  previa, `dumpsys package` confirmando `versionCode=80` / `versionName=1.0.0-beta52`): foco en
  `cc.webrom.wrgram.ShellActivity`, proceso **4170** vivo tras doce segundos y **0** líneas de
  `FATAL`, `Uncaught`, `UnsatisfiedLinkError`, `CANNOT` o `LINK` sobre **1.614** renglones de
  `logcat`. Que las bibliotecas se carguen desde el propio APK se nota en que el paquete no deja
  directorio `lib/` descomprimido —`extractNativeLibs` apagado— y en que no hay ni un error de enlace.
- **El paquete carga la fuente nueva, no la vieja:** `classes.dex` del APK tiene **1** aparición de
  `ba53e6aefe05` y **0** de `5bf7455f88c4` ni de `13dc0eb1222c`, que son las cadenas que `TdApi.java`
  incrusta como `GIT_COMMIT_HASH`. La prueba va del archivo empaquetado al string, no del árbol al aire.
- **El UMP responde contra el formulario publicado:** el arranque escribe
  `IABTCF_CmpSdkID: 300`, `UMP_consentModeValues: 4444` e `IABTCF_gdprApplies: 0`, y el aviso de
  la primera pasada —`Publisher misconfiguration: … no form(s) configured for the input app ID`—
  **desaparece**: **0** apariciones en el registro de las dos pasadas, y **0** también en las **1.614**
  líneas de la pasada del #33. El SDK de anuncios llega a inicializarse de verdad dentro del proceso
  (`I Ads : JS: The jsLoaded GMSG has been sent
  …/sdk/native/sdk-core-v40.html`).
- **Cero anuncio en pantalla** donde no debe haberlo: el volcado de la jerarquía de vistas del
  release —**31** nodos, **11.443** bytes— no contiene ni un nodo `com.google.android.gms.ads.*` en la
  pantalla de bienvenida. Repetido sobre el APK del #33: otros **31** nodos y los mismos **11.443**
  bytes, con **0** coincidencias de `ads` y la bienvenida intacta («BIENVENIDO A WRGRAM»).

## Artefactos locales

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/android/WRGram-1.0.0-beta52.aab` | 95.872.801 | `b94830570f407b5b53d18feb0c447d4bf64edebb83337f7f00e8e26bff0d8787` |
| `artifacts/android/WRGram-1.0.0-beta52.apk` | 212.657.911 | `f23c913aac160539869cbe4979faaecaa0ff21e6d4f8cb17d882e98ceb2a89cc` |
| `artifacts/android/mapping-1.0.0-beta52.txt` | 60.846.344 | `39a92c646fa6999e3c4c37aa74f1a4370ab71c7eb39a356b863b574984066e3a` |
| `artifacts/desktop/WRGram-1.0.0-beta52-win-x64.zip` | 66.458.477 | `2b34255c9a9df2ccdc9066217c3fb4ad623b8399f3244c6fbc61028dacca948c` |

El AAB y el APK salen además como assets del prerelease de GitHub; el mapa R8 y el ZIP de Windows no se
publican como descargas. beta49/beta50/beta51 y sus mapas siguen en
`artifacts/android/`; ningún paquete anterior se sobrescribe. `artifacts/android/LEEME.md` es la copia
del [estado de Play](android-play.md) que viaja con el cajón: se volvió a copiar **después** de
re-anclar el bloque de beta52, así que ya no lleva el hash `13c65c50…` de la generación retirada.

**Estos tres son la reconstrucción con el TDLib del #33.** Del código 80 hay tres generaciones en el
mismo cajón, ninguna sobrescrita. La primera compilación se hizo sobre el árbol anterior a las trece
fusiones de Dependabot, así que quedó como `WRGram-1.0.0-beta52.aab.pre-deps` (95.626.583 /
`7a8a9481f19d3fa3a3516b011ca1b61556d6bae224824efb8f8a1019b5b511cf`),
`WRGram-1.0.0-beta52.apk.pre-deps` (212.522.570 / `04aa683d1c8feb4eba745cfbdfd234ce168ca0e2dc717a0369719e8b7bd33dd0`)
y `mapping-1.0.0-beta52.txt.pre-deps` (58.691.241 / `5eb46f31106e90573a17e5290c8b1494873abcdbaa7ae515ab0be71f8da85f37`).
La segunda, ya con las dependencias dentro pero con la TDLib `5bf7455f88c4`, se retiró a
`WRGram-1.0.0-beta52.aab.pre-tdlib` (95.864.917 / `13c65c50b902af289f0a11708c06ab44552020480315e0279c50a0e36b090dcd`),
`WRGram-1.0.0-beta52.apk.pre-tdlib` (212.656.839 / `59167d3e1d5e6b9a3289445d72b0deeb8a81245dafe7e86bfc06182c56fdc1c5`)
y `mapping-1.0.0-beta52.txt.pre-tdlib` (60.846.344 / `39a92c646fa6999e3c4c37aa74f1a4370ab71c7eb39a356b863b574984066e3a`,
el mismo archivo byte a byte que el vigente). Los tres llevan el mismo `versionCode` 80 y se dejaron sin
tocar para que la guarda de código duplicado no los confunda con el paquete vigente y para que la
diferencia de contenido quede medible: **7.884** bytes más de AAB y **1.072** de APK entre la generación
`pre-tdlib` y esta. Lo que sube a Play es el AAB de la tabla.

## Límites honestos

- **Comprobado con la puerta de sesión delante, no con una cuenta dentro.** Después del reinicio,
  `https://wrgram.webrom.cc/app/version.json` responde `1.0.0-beta52` y una ruta inexistente del
  borde devuelve el 404 de Fastify con el prefijo `/api` quitado, es decir, el borde sigue llegando
  al gateway. No se ejercitó ningún método con sesión iniciada: sigue en pie que nada de este lote
  corre contra una cuenta real.
- El **formulario publicado no se ha visto todavía sobre un aparato físico**, ni el intersticial
  ni el recompensado con relleno real. Lo comprobado en emulador es que el SDK y el UMP arrancan
  dentro del proceso y que en la pantalla de bienvenida no se pide ni se pinta anuncio alguno. Y
  hay un límite que el emulador no puede cerrar: Google devolvió `IABTCF_gdprApplies: 0` —la
  región del aparato no está en el EEE—, así que **el formulario en sí no llegó a dibujarse ni
  sobre el release**; su trazado real exige una IP del EEE, o el público objetivo de la ficha.
  Tampoco se ejercitó el botón de Ajustes: la pantalla vive detrás de una sesión iniciada y en
  este lote no se entra con una cuenta real.
- El ejecutable de **Windows** y su **ZIP** sí se rehacen en este lote sobre el `WebView2`
  1.0.4402.50, pero **no se abren**: `-Task smoke` no se corrió contra el binario nuevo —eso exigiría
  una ventana real de WebView2—, el `.exe` no va firmado y ninguna copia sube a un servidor de
  descargas. El release de GitHub **sí** se creó —[`v1.0.0-beta52`](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta52),
  pre-release con el AAB, el APK y el manifiesto de sumas, por autorización del titular—, pero **solo
  de Android**: el ZIP de Windows no se adjunta, así que la descarga de escritorio del README sigue en
  [`v1.0.0-beta51`](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta51). La PWA, el
  Worker y el gateway Node ya sirven **beta52** desde el despliegue de esta ronda. Manifiesto de
  sumas en `artifacts/SHA256SUMS-beta52.txt` (local, sin versionar, como el de beta51); la copia
  publicada es el asset de **180** bytes del release.
- **Nada contra una cuenta real**: ni anuncios pedidos con sesión iniciada, ni canje de regalo,
  ni envío de mensajes. El canje `premium.gift.apply` sigue esperando el código del titular.
- **Play Console escrito el 25 de diciembre, con la autorización del titular.** «Contiene anuncios» →
  **sí**, «ID de publicidad» → **sí** con motivo «Publicidad o marketing» y Seguridad de los datos con los
  dos tipos nuevos y los fines publicitarios viajaron en el **envío 69**, que salió de revisión el mismo
  día y figura **Publicado**: esas tres declaraciones ya no son «pendientes», son el estado de la pista.
  La ronda IQ añade además **Permisos de ubicación** y **«Ubicación precisa»**, que salieron en el **envío
  70** y figuran **Publicados** en la re-lectura del registro de esa misma noche: las dos son ya el estado
  vivo de la pista y no queda ningún envío en revisión. Nada de lo anterior toca la ficha pública,
  que no se modificó, y la frase de monetización en la ficha queda descartada por elección del titular.
  Las unidades de AdMob siguen en «Debe revisarse/Publicación limitada».
- **Las dos deudas de la consola se cerraron el 25 de diciembre (ronda IQ)**, antes del límite
  **28 ene 2027** que impone la primera: **Permisos de ubicación** quedó declarado con las tres funciones
  reales y **«Ubicación precisa»** entró al cuestionario. Ninguna declaración de «Contenido de la app»
  requiere atención ahora —**14** completadas—. Lo que queda por delante no es una deuda sino una
  resolución: que la revisión del **envío 70** no traiga objeciones —salió **Publicado** el mismo 25 de
  diciembre, así que hoy no hay nada en revisión— y, si Google pide más detalle sobre el motivo de la
  ubicación precisa, responderlo.
- La guía específica del UMP para Seguridad de los datos no volvió a leerse: la URL habitual de
  Google responde 404. La tabla de datos se copió de la divulgación del SDK de Google Mobile Ads
  escrita para la 25.6.0, la misma fijada en `build.gradle`.
