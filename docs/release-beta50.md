# WRGram beta50 · corrección del inicio Android release

Versión `1.0.0-beta50`, código Android **78**, paquete `cc.webrom.wrgram`.
También se versionan la PWA, Worker, API Node y contenedor Windows.

## Causa reproducida y corrección

En el emulador Android con el APK **release firmado 77/beta49**, la app
terminaba antes de mostrar `ShellActivity`. Logcat contenía:

```text
java.lang.NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>
    at androidx.work.WorkManagerInitializer.onCreate
```

La causa es la construcción reflexiva de la implementación Room de WorkManager.
R8 elimina su constructor no-arg generado si no se conserva. La APK debug no
reproducía el fallo porque no aplica minificación. Se añadió la regla mínima
en `apps/mobile/android/app/proguard-rules.pro`:

```proguard
-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }
```

No se inicializa WorkManager aparte, no se amplía un `keep` genérico y no se
cambian dependencias, permisos, NDK, runtime ni TDLib. Una regresión comprueba
que la regla permanezca. Este fallo explica por qué pasar solo pruebas unitarias
o compilar debug no basta para verificar una app release.

## Verificación en Android real

- Primero reproducido el `FATAL EXCEPTION` en `wrgram-test`, Android emulator.
- Con la regla, reconstruida la APK release firmada 78 para verificar el crash.
  Se instaló en el mismo emulador sin borrar datos; `ShellActivity` y `WebView`
  siguen activos y no aparece `FATAL EXCEPTION`, `WorkDatabase` ni error de
  inicio en logs. No se usó una sesión nueva ni se enviaron mensajes.
- Con una construcción temporal y local, sin cambio versionado en Git, se
  comprobó mediante DevTools que el `WebView` tiene contenido real, botones,
  no `ErrorBoundary`, no `startupError`, ni errores JS; la inspección detallada
  no se conserva en esta ficha. Se retiró la instrumentación temporal.
- La UI compartida también se renderizó con su puente nativo sintético en
  Chromium; no es una prueba de Telegram real.
- Repetido el arranque con el **APK release firmado 78/beta50**, sin borrar
  datos. `versionCode=78`, `versionName=1.0.0-beta50`, `ShellActivity` y
  `WebView` presentes; sin `FATAL EXCEPTION`, `WorkDatabase`, `NoSuchMethod`,
  `UnsatisfiedLinkError`, `CANNOT LINK`. No se enviaron mensajes ni se abrió
  una sesión nueva.
- No se reutiliza ni se intenta sobrescribir el **77** ya enviado a Play.
  La sustitución debe ser código78.

## Estado

**Código integrado, web/backend desplegados y beta50 disponible para
verificadores específicos en Prueba cerrada - Alpha.** Confirmada la release
**61**, nombre `78 (1.0.0-beta50)`, AAB incluido, ReTrace adjunto, **Admite
16 KB**, API 26+, targetSdk 36, cuatro ABI y **18.423 dispositivos compatibles**.
Notas `es-419`. Play confirma **«Disponible para verificadores específicos»**,
**«Se inició el lanzamiento en un 100% en todos los países de segmentación.»**;
la entrega efectiva se evalúa por verificador. **No se publica en Producción.**
La release rota **60** de beta49 fue detenida antes de enviar la corrección;
no se reanuda ni se modifica un paquete con código77.

La release anterior [beta49](release-beta49.md) queda intacta como registro
histórico, incluido su envío original a revisión. En Play Console se detuvo
la release 60 del código77 tras reproducir el fallo; Play ofrece rollback a
beta48/código76, que sigue disponible. No había usuarios que conservaran el
código77. Su nombre `77 (1.0.0-beta49)`, artefactos y registro no se modifican.

**Confirmado en Play:** la release detenida no puede reanudarse con otro AAB;
el siguiente paquete debe usar código78. Beta48 y sus artefactos no se tocan.

## Cambios de versión

- Android `versionCode=78`, `versionName=1.0.0-beta50`.
- PWA, web, API Node, Worker, Windows y paquetes `@wrgram/*` versionados
  públicamente pasan a `1.0.0-beta50` donde aplican.
- Notas para Play `es-419`, dentro del límite de 500 caracteres.
- No cambia Producción, países ni verificadores. La subida del AAB, el envío
  y el lanzamiento inicial para verificadores se confirmaron en Play Console;
  no se automatiza la publicación.
- No se afirma una operación nueva contra Telegram, envío/recepción de
  mensajes o llamada entre dos dispositivos con la build correctiva; no se
  abrió una sesión nueva ni se envió contenido.

## Validación local

- **6.003 Vitest / 316 archivos**, **605 JUnit / 77 suites**; sin fallos.
- **11 typechecks**; Android `testDebugUnitTest`, `lintRelease`, `bundleRelease`
  y `assembleRelease` correctos.
- **lintRelease:** 0 errores / 26 avisos. ReTrace incluido.
- `bundletool validate`, `zipalign -P 16`, certificado de subida histórico,
  alineación ELF 16 KB y **20 bibliotecas sin símbolos** verificados.
- Los registros históricos y artefactos beta48/beta49 no se modifican.

## Artefactos Android

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/android/WRGram-1.0.0-beta50.aab` | 91.680.668 | `a709bf66800c2316b46326b17857972ca1e1aa1840d9d8aa53978da882c97c6e` |
| `artifacts/android/WRGram-1.0.0-beta50.apk` | 210.548.509 | `0fda3aa33960ba8e59e7547994bf86c3c220824d38598bf9ccc93dcf5b1a6c4c` |
| `artifacts/android/mapping-1.0.0-beta50.txt` | 31.523.076 | `f4eb4bb7ae2acefa86e2f2b7fd0561509f5328a2e44f37d079f3c1de68a7329c` |

El AAB para Play es **`artifacts/android/WRGram-1.0.0-beta50.aab`**.
Su nombre en Play es `78 (1.0.0-beta50)`; notas `es-419`.

## GitHub, web, Windows y backend

- PR **#23** integrado; commit fusionado `53cb090`.
- CI PR correcta: [Validation 48446292729](https://github.com/webr0m/wrgram/actions/runs/48446292729).
- CI `main` correcta sobre `53cb090`:
  [Validation 48447371918](https://github.com/webr0m/wrgram/actions/runs/48447371918).
- Lockfile congelado, TDLib nativo verificado, checks completos y builds repetidos.
- Android test/lint/debug + release; `bundleRelease`; `assembleRelease`.
- Windows `43 + 11` checks correctos; ejecutable local verificado.
- Cloudflare Worker + PWA + política publicados:
  `75b85492-1bdc-4870-9bd2-710d0aaf2252`.
- `/api/health` beta50; `/app/version.json` beta50,
  build `36cf1a6913998d2b`, `index-mNaetRvR.js`; entrada pública y asset
  coincidentes; privacidad Android beta50/código78.
- Backend persistente `wrgram-api` beta50; TDLib `1.8.71` carga nativa
  correcta. `.env`, claves, configuración de arranque y sesiones no se tocan.
- About GitHub actualizado; no se cambia Producción ni Play a Producción.
