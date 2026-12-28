# WRGram · Android

TDLib/JNI real con interfaz React empaquetada localmente en un WebView
restringido. `ShellActivity` sirve
`https://appassets.androidplatform.net/assets/ui/index.html`; no carga la PWA
remota ni la demo pública.

Versión fuente **`1.0.0-beta52` / `versionCode 80`**.
Estado de compilación y publicación: [release-beta51](../../docs/release-beta51.md) —la línea
publicada más reciente—; la ficha del paquete en preparación es
[release-beta52](../../docs/release-beta52.md).
En Google Play sigue la **beta50/código78**, disponible para verificadores en
Prueba cerrada; la release rota **60** (77/beta49) fue detenida y el código77 no
se reutilizó. No se publica en Producción.

## Requisitos

- Node 22.12+ y pnpm 12.18.0.
- JDK 17+, Android SDK Platform **37** y Build Tools compatibles.
- `minSdk 26`, `targetSdk 36`, `compileSdk 37`.
- Wrapper **Gradle 9.9.4**, **AGP 9.5.3**; NDK/runtime fijado en el lock.
- Anuncios: **Google Mobile Ads 25.6.0** y **User Messaging Platform 4.0.0**, con
  el permiso `com.google.android.gms.permission.AD_ID`. Los cuatro identificadores
  viven en `app/build.gradle` y de ahí salen el marcador del manifiesto y las
  constantes `BuildConfig`; son valores públicos de cliente, no credenciales.
- Credenciales propias de aplicación Telegram para un release real.

```powershell
corepack pnpm install --frozen-lockfile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task version
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task check
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task release
```

El script compila la UI compartida, prepara TDLib y ejecuta las compuertas
antes de firmar. La suite raíz corre completa y verde para esta release: **325
archivos y 6.052 pruebas**, medida el 25 de diciembre de 2026. Los 83 archivos
históricos que aún importaban las clases MTProto de C# borradas por `895fbcb`
están excluidos por inventario explícito en
`scripts/legacy-desktop-vitetest-exclusions.json`, con su contrato de migración en
`scripts/legacy-desktop-migration.test.mjs`; no es un rojo silencioso. Por eso
**no hace falta `-SkipLegacySuite`**, que además solo admite omitir el `vitest run`
raíz y nunca las compuertas de Gradle: `:app:testDebugUnitTest`, `:app:lintRelease`,
`:app:bundleRelease` y `:app:assembleRelease`. La prueba
`scripts/release-version.test.mjs` verifica también las versiones de los componentes
web, servicios, Windows y política pública.

## Firma

La clave existente vive en `.private/android-signing/`, fuera de Git.
**No crear ni reemplazar la clave de subida de una app existente en Play.**
El certificado debe coincidir con los paquetes anteriores. El script verifica
firma, bundle, alineación de 16 KB y ausencia de símbolos nativos antes de
copiar los artefactos a nombres de versión nuevos en `artifacts/android/`.
No sobrescribe las betas anteriores ni publica por sí solo en Play.

`TELEGRAM_API_ID` y `TELEGRAM_API_HASH` se leen del entorno o del `.env` raíz.
Identifican la aplicación, no una sesión, y son extraíbles de un cliente
distribuido. No se incluyen en los assets web públicos ni en Git.

## TDLib fijada

- Build TGX `2b4f90ae6181`, fuente TDLib `ba53e6aefe05` (PR #33, 25-dic-2026).
- OpenSSL **3.5.10**.
- ABI: arm64-v8a, armeabi-v7a, x86_64 y x86.
- Java y bibliotecas del mismo commit; hashes originales y empaquetados.
- `node scripts/prepare-tdlib.mjs` verifica y prepara el vendor. Reintenta cuatro veces
  los picos transitorios del CDN (`408/425/429/5xx` y errores de transporte) y sigue
  cotejando el SHA-256 del lock contra el cuerpo recibido: un `404` o una suma que no
  cuadra fallan igual que antes.
- La herramienta Windows de strip incluye su DLL verificada del mismo NDK,
  sin depender del PATH de otra instalación.

TGX advierte que sus binarios se destinan a Telegram X y pueden ser
inestables. No se describen como una distribución oficial de TDLib.
Cambiar fuente/NDK/runtime requiere revisión; no se hace automáticamente.

## Validación y límites

La [auditoría posterior de TDLib](../../docs/audit-tdlib-2026-12-09.md)
corrige fechas de regalos, citas con bloques y estados on-chain, con pruebas
de regresión funcionales. La [ficha beta50](../../docs/release-beta50.md)
registra la causa del fallo de inicio release, la reproducción en Android real
y la regla R8 mínima. Los artefactos del release se verifican por separado.

No se ha probado aún una sesión real con la TDLib nueva ni llamadas entre
dos dispositivos. Los widgets muestran caption y aviso, sin ejecutar HTML
o queries. No se promete paridad total con el cliente oficial.

Los anuncios se comprobaron en el emulador (API 36, cero fatales; el `app-debug` de
entonces pesaba 223.484.769 bytes y el release vigente, 212.657.911): el contenedor
del banner queda `GONE` y la consola decía entonces
que el App ID **no tenía formulario de consentimiento configurado**. Ese estado
cambió el 25 de diciembre de 2026: el mensaje europeo **`WRGram · privacidad
europea · ES EN DE`** está **publicado** en AdMob —política
`https://wrgram.webrom.cc/android/privacy/`, «No consentir» activo, 34 regiones—
y la app expone el vínculo de revocación que Google exige, `ads.privacy`, que
reabre el formulario y vuelve a consultar `canRequestAds`. `apps/web/public/app-ads.txt`
declara el publicador `pub-8258058186888619`, y **política y `app-ads.txt` quedaron
desplegados** en `wrgram.webrom.cc`, releídos desde la URL pública con el mismo SHA-256
del árbol. Lo que sigue sin comprobarse, medido el 27 de diciembre: que algún anuncio se
sirva con relleno real. Sin sesión iniciada el contenedor ni se construye —`App.tsx:230`
pide anuncio solo con `state.access.allowed`—, y el volcado de `uiautomator` del AVD
devuelve 34 nodos con cero nodos de `com.google.android.gms.ads`, formulario incluido.
Del lado del paquete no falta nada: el `AndroidManifest` del APK release declara
`AD_ID` y `classes.dex` carga las tres unidades de producción del publicador, sin ningún
ID de pruebas. Y el paquete ya está declarado monetizado donde corresponde: el envío 69
de Play dice «Contiene anuncios» y AdMob vincula `cc.webrom.wrgram` con la tienda y figura
**Verificada**, en «En preparación / Publicación limitada» hasta que Google cierre la
revisión. Lo que eso no cambia: el formulario publicado sigue sin dibujarse sobre el paquete
firmado y ningún anuncio se ha visto en un aparato físico.

## Google Play e historial

Se mantiene **Prueba cerrada - Alpha**, sin cambiar Producción, países ni
verificadores. La subida del AAB y el envío a revisión son operaciones
separadas de compilar; su estado real se registra en
[android-play](../../docs/android-play.md).

Registros históricos: [beta48](../../docs/release-beta48.md) y
[validaciones anteriores](../../docs/validation.md). No se reutilizan sus
códigos ni se alteran sus artefactos.
