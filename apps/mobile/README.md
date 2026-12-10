# WRGram · Android

TDLib/JNI real con interfaz React empaquetada localmente en un WebView
restringido. `ShellActivity` sirve
`https://appassets.androidplatform.net/assets/ui/index.html`; no carga la PWA
remota ni la demo pública.

Versión fuente **`1.0.0-beta50` / `versionCode 78`**.
Estado de compilación y publicación: [release-beta50](../../docs/release-beta50.md).
El código76/beta48 sigue disponible y la release rota **60** (77/beta49) fue
detenida en Alpha; la corrección **78/beta50 está disponible para verificadores**
en Prueba cerrada, sin reutilizar el código77. No se publica en Producción.

## Requisitos

- Node 22.12+ y pnpm 12.18.0.
- JDK 17+, Android SDK Platform **37** y Build Tools compatibles.
- `minSdk 26`, `targetSdk 36`, `compileSdk 37`.
- Wrapper **Gradle 9.9.3**, **AGP 9.5.3**; NDK/runtime fijado en el lock.
- Credenciales propias de aplicación Telegram para un release real.

```powershell
corepack pnpm install --frozen-lockfile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task version
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task check
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task release
```

El script compila la UI compartida, prepara TDLib y ejecuta las compuertas
antes de firmar. No omitir la suite con `-SkipLegacySuite` para esta release.
La prueba `scripts/release-version.test.mjs` verifica también las versiones
de los componentes web, servicios, Windows y política pública.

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

- Build TGX `5bf7455f88c4`, fuente TDLib `13dc0eb1222c`.
- OpenSSL **3.5.10**.
- ABI: arm64-v8a, armeabi-v7a, x86_64 y x86.
- Java y bibliotecas del mismo commit; hashes originales y empaquetados.
- `node scripts/prepare-tdlib.mjs` verifica y prepara el vendor.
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

## Google Play e historial

Se mantiene **Prueba cerrada - Alpha**, sin cambiar Producción, países ni
verificadores. La subida del AAB y el envío a revisión son operaciones
separadas de compilar; su estado real se registra en
[android-play](../../docs/android-play.md).

Registros históricos: [beta48](../../docs/release-beta48.md) y
[validaciones anteriores](../../docs/validation.md). No se reutilizan sus
códigos ni se alteran sus artefactos.
