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

- **Paquete compilado y firmado; nada subido.** Play Console no se tocó en este lote y
  Google Play sigue en **beta50/código78**, Prueba cerrada - Alpha. No se modifica Producción,
  países ni verificadores.
- **Sin desplegar**: la política pública y el `app-ads.txt` están en el árbol pero aún no los
  sirve `wrgram.webrom.cc`. La consola cita la URL pública, así que el despliegue es previo a
  cualquier escritura en Play.
- **Sin push** en el momento de escribir esta ficha; el commit del lote queda local.
- Las cuatro respuestas de Play que mueve la monetización están redactadas en
  [Seguridad de los datos](play-data-safety.md): «Registros de fallos» y «Diagnósticos» como tipos
  nuevos, los fines publicitarios/analítica sobre los tres tipos ya declarados, «Contiene
  anuncios» → **sí** y la frase de monetización en la ficha. Notas `es-419` para la consola:
  [play-release-notes-beta52-es-419.txt](play-release-notes-beta52-es-419.txt).

## Validación local

- **6.052 Vitest en 325 archivos**, cero rojas, con `scripts/release-version.test.mjs`
  incluyendo el README. Los 83 archivos que aún importaban las clases C# borradas por `895fbcb`
  siguen excluidos por inventario explícito
  (`scripts/legacy-desktop-vitetest-exclusions.json`), no por rojo silencioso.
- `apps/api` **83** archivos, `apps/mobile-ui` **205** de **288** recolectados, `apps/web` **5**,
  `apps/mobile` **3**: cero pruebas rojas en los cuatro proyectos.
- **11** typechecks, `check-web-parity` con el portón en **RPC=363, navegador=26, sesión=2,
  host-null=9, invocados-literales=333, pendientes=13, nombrados-sin-brazo=14,
  android-sin-brazo=15**, escaneo de secretos sobre **1.292** archivos y build público validado:
  **48** archivos en `apps/web/dist` —los **47** de beta51 más el `app-ads.txt`— y **32** en la UI
  compartida. El escaneo se corrió otra vez con el lote entero en el índice, que es lo que suma las
  **4** rutas nuevas.
- `scripts/android.ps1 -Task release` **sin** `-SkipLegacySuite`: `:app:testDebugUnitTest`
  **78** suites y **608** pruebas con **0** fallos, `lintRelease` **0** errores y **27** avisos
  —ninguno en `AdsSurface` ni `AdsPolicy`—, `bundleRelease` y `assembleRelease`.
- R8 ejercitado contra el SDK de anuncios por primera vez: el mapa conserva
  **648** renglones de `com.google.android.ump` y `cc.webrom.wrgram.AdsSurface` se ofusca a
  `f4`, es decir, el consumo de las reglas del `AAR` pasó la minificación.
- `bundletool validate` correcto, `zipalign -c -P 16 4` correcto, `apksigner verify` con el
  **mismo** certificado de subida que beta51 (SHA-256
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`,
  `CN=WRGram Upload, OU=Mobile, O=Webrom`).
- **20** bibliotecas nativas despojadas de símbolos, tanto en el APK como en el AAB.
- **Los 32 assets UI** del APK y del AAB coinciden byte a byte con `apps/mobile-ui/dist`.
- El AAB del release pasa de **531** entradas de payload verificadas (beta51) a **554**: las
  **23** nuevas son del SDK de anuncios y del UMP.
- Manifiesto release combinado: `com.google.android.gms.permission.AD_ID` y
  `ACCESS_ADSERVICES_AD_ID`, con el marcador
  `com.google.android.gms.ads.APPLICATION_ID = ca-app-pub-8258058186888619~6414987536`.
- **El APK release firmado, instalado y arrancado en el emulador** (`emulator-5554`, API 36,
  `cc.webrom.wrgram` código **80** / `1.0.0-beta52`, instalación nueva, no `-r` sobre la debug):
  `mCurrentFocus` en `ShellActivity`, proceso vivo y **0** líneas de
  `FATAL`/`Uncaught`/`UnsatisfiedLinkError`/`CANNOT LINK` sobre **6.537** renglones de `logcat`.
  **R8 no rompe el arranque del paquete con anuncios**, que era el fallo que tumbó la release 60.
- **El UMP responde contra el formulario publicado:** el arranque escribe
  `IABTCF_CmpSdkID: 300`, `UMP_consentModeValues: 4444` e `IABTCF_gdprApplies: 0`, y el aviso de
  la primera pasada —`Publisher misconfiguration: … no form(s) configured for the input app ID`—
  **desaparece**: **0** apariciones en el registro. El SDK de anuncios llega a inicializarse de
  verdad dentro del proceso (`I Ads : JS: The jsLoaded GMSG has been sent
  …/sdk/native/sdk-core-v40.html`).
- **Cero anuncio en pantalla** donde no debe haberlo: el volcado de la jerarquía de vistas del
  release no contiene ni un nodo `com.google.android.gms.ads.*` en la pantalla de bienvenida.

## Artefactos locales

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/android/WRGram-1.0.0-beta52.aab` | 95.626.583 | `7a8a9481f19d3fa3a3516b011ca1b61556d6bae224824efb8f8a1019b5b511cf` |
| `artifacts/android/WRGram-1.0.0-beta52.apk` | 212.522.570 | `04aa683d1c8feb4eba745cfbdfd234ce168ca0e2dc717a0369719e8b7bd33dd0` |
| `artifacts/android/mapping-1.0.0-beta52.txt` | 58.691.241 | `5eb46f31106e90573a17e5290c8b1494873abcdbaa7ae515ab0be71f8da85f37` |

El AAB y el mapa R8 no se publican como descargas. beta49/beta50/beta51 y sus mapas siguen en
`artifacts/android/`; ningún paquete anterior se sobrescribe.

## Límites honestos

- El **formulario publicado no se ha visto todavía sobre un aparato físico**, ni el intersticial
  ni el recompensado con relleno real. Lo comprobado en emulador es que el SDK y el UMP arrancan
  dentro del proceso y que en la pantalla de bienvenida no se pide ni se pinta anuncio alguno. Y
  hay un límite que el emulador no puede cerrar: Google devolvió `IABTCF_gdprApplies: 0` —la
  región del aparato no está en el EEE—, así que **el formulario en sí no llegó a dibujarse ni
  sobre el release**; su trazado real exige una IP del EEE, o el público objetivo de la ficha.
  Tampoco se ejercitó el botón de Ajustes: la pantalla vive detrás de una sesión iniciada y en
  este lote no se entra con una cuenta real.
- El ejecutable de **Windows** y el **ZIP** de la release anterior no se rehacen en este lote:
  solo se actualizó `<Version>` del `.csproj`. La PWA, el Worker y el gateway Node siguen
  sirviendo beta51 hasta que se despliegue este árbol.
- **Nada contra una cuenta real**: ni anuncios pedidos con sesión iniciada, ni canje de regalo,
  ni envío de mensajes. El canje `premium.gift.apply` sigue esperando el código del titular.
- Play Console sin escribir: la declaración de «Contiene anuncios», los dos tipos de datos nuevos
  y la frase de monetización son del titular, y las unidades siguen en
  «Debe revisarse/Publicación limitada».
- La guía específica del UMP para Seguridad de los datos no volvió a leerse: la URL habitual de
  Google responde 404. La tabla de datos se copió de la divulgación del SDK de Google Mobile Ads
  escrita para la 25.6.0, la misma fijada en `build.gradle`.
