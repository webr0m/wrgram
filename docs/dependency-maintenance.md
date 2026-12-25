# Dependencias y TDLib

## Política acordada

- Actualizaciones por PR, con pruebas y revisión humana; sin autofusión.
- No se incrementa automáticamente el `versionCode` de Android, ni se firma,
  despliega en Cloudflare o publica en Google Play desde estos workflows.
- No se habilitan motores/modelos de pago ni servicios de programación externos.
- Los cambios previos de beta47/beta48 se publican por autorización del propietario.

## GitHub

`.github/dependabot.yml` revisa semanalmente npm/pnpm, Gradle, NuGet y
GitHub Actions. Agrupa React, mtcute y las parejas JavaScript de TDLib.
Las acciones se fijan a commits completos; Dependabot propone sus siguientes pins.

`Validation` ejecuta en Windows: instalación congelada, hashes de TDLib,
11 typechecks, suite Vitest, builds web/PWA, pruebas y lint Android con
credenciales ficticias, compilación de la shell Windows y sus pruebas de política.
No se dan claves reales, firma de Android ni acceso a Telegram a los PRs.
Los PRs de forks tampoco reciben secretos. Se usa `pull_request`, no
`pull_request_target`. El checkout no persiste credenciales.

`.gitattributes` fija LF salvo los scripts Windows y cinco entradas de auditorías
históricas medidas en CRLF. Las medidas actuales de bytes corresponden a un
checkout limpio, no a archivos con finales de línea mezclados. El informe público
`artifacts/android/BETA-1.0.0-beta41.md` se versiona porque una prueba lo usa;
los binarios y demás artefactos siguen excluidos.

El repositorio debe permitir a GitHub Actions crear PRs. El workflow de TDLib
tiene permisos de escritura solo para crear una rama nueva/PR y despachar CI;
no contiene aprobaciones ni merges. Los PRs creados con `GITHUB_TOKEN` no
disparan otro evento `pull_request`: por eso se despacha `Validation` explícitamente
sobre la rama del candidato. Las ramas existentes no se fuerzan ni sobrescriben.
GitHub Actions y Dependabot están sujetos a sus límites y condiciones de uso.

## TDLib: dos integraciones distintas

- Node usa `tdl`, `prebuilt-tdlib` y `@prebuilt-tdlib/types`; los dos paquetes
  prebuilt deben seguir emparejados y Dependabot los agrupa.
- Android usa `TGX-Android/tdlib`, fijado en
  `apps/mobile/android/tdlib/native-lock.json`. No es una dependencia Maven
  que Dependabot pueda actualizar por sí solo.

`TDLib update proposal` consulta los commits oficiales de `tdlib/td` y los
builds de `TGX-Android/tdlib` los lunes y bajo demanda. Si hay un build nuevo:

1. Comprueba el submódulo oficial contra `version.txt`.
2. Descarga Java y las 12 bibliotecas de las cuatro ABI del **mismo commit**.
3. Verifica ELF, alineación 16 KB y ausencia de símbolos tras usar el
   `llvm-strip` ya fijado. Calcula SHA-256 originales y empaquetados.
4. Solo entonces escribe el lock candidato y abre un **PR en borrador**.
5. Despacha la validación completa; los cambios de API que no compilen requieren
   adaptar el cliente y revisión humana. No se promete reescritura automática
   correcta del código de WRGram.

No mezcla Java nuevo con binarios viejos, no cambia NDK/runtime automáticamente
y no ejecuta scripts descargados de TGX. Un cambio de layout/NDK, archivo
faltante o descarga inválida detiene el workflow y exige intervención. El 25 de
diciembre de 2026 el paso `Verify pinned TDLib and native libraries` cayó rojo en
el run `51827242268` por un **`503`** de `raw.githubusercontent.com` al pedir
`java/org/drinkless/tdlib/Client.java`: el script no reintentaba, así que un pico
del CDN se leía como fallo de anclaje. El remedio de aquel día fue re-ejecutar el
job sobre el mismo commit —el run del push `3ebc1be`, con el mismo lock, pasó, y
la re-ejecución del rojo quedó `success` a las 18:20:43Z—. Desde la ronda IN el
descargador vive en `downloadWithRetry` (`scripts/tdlib-update-policy.mjs`): cuatro
intentos con esperas de 1,5 s, 3 s y 6 s, solo para respuestas transitorias
(408/425/429/500/502/503/504) y errores de transporte; un `404` falla en el primer
intento y el cuerpo recibido se sigue cotejando contra el SHA-256 del lock, así que
ningún reintento afloja el anclaje. Tres pruebas en
`scripts/tdlib-update-policy.test.mjs` sujetan ese comportamiento. El reintento está
para el pico, no para el apagón: esa misma tarde el run `51830056784` del push
`db59cd6` agotó los cuatro intentos contra una ventana larga de `503` —unos **12**
segundos de espera— y el remedio volvió a ser re-ejecutar el job sobre el mismo
commit, que quedó **`success`**. El reintento no puede prometer eso: está para el
pico, no para el apagón.
El código fuente oficial puede avanzar antes de que haya binarios compatibles:
esa situación se informa, no se sustituye la biblioteca con un build arbitrario.

**Riesgo existente:** el README de TGX dice que sus binarios están destinados
a Telegram X y pueden incluir cambios inestables. La automatización conserva la
fuente actual, no la convierte en una distribución oficial. Una migración a
builds propios de TDLib debe revisarse aparte.

## Equipo local

```powershell
corepack pnpm deps:check
corepack pnpm deps:update
corepack pnpm tdlib:check
```

`deps:update` propone/aplica solo versiones estables del mismo major, manteniendo
pins exactos, y ejecuta tipos y pruebas. Un minor de un paquete 0.x puede ser
incompatible: CI y revisión siguen siendo obligatorios. No cambia pnpm,
TypeScript de major, Gradle, NDK ni el lock nativo. Si una prueba falla, conserva
el diff para revisarlo; no descarta trabajo previo del usuario.

Después de integrar un PR y traer sus cambios mediante Git, sincroniza la
instalación con `corepack pnpm deps:sync`; para un lock nativo revisado ejecuta
`node scripts/prepare-tdlib.mjs`. No se instala una tarea que haga `git pull`
o sobrescriba el árbol con cambios locales de forma desatendida.

La actualización local inicial no modifica los artefactos beta48 ya enviados
a Play, ni redepliega los builds publicados. Una nueva distribución necesita
su propio ciclo de release.

Actualización del 9 de diciembre de 2026: mtcute 0.32.9, Vite 8.4.2,
plugin React 6.3.1, lucide-react 1.89.0, rate-limit 11.3.0,
tipos Node 26.6.11/React 19.3.3, Vitest 5.1.2, Wrangler 4.171.1 y
prebuilt TDLib/tipos 0.1008071.0 instalados localmente. El esquema Node
pasa de 1076 a 1114 verbos; se conservan las mediciones históricas de la
documentación. TypeScript 7 es un salto mayor y no se aplicó.

Actualización del 25 de diciembre de 2026: las **12** ramas abiertas por
Dependabot se fusionaron en `main` de forma local, una por una, y el
`pnpm-lock.yaml` se reconcilió después con `pnpm install --lockfile-only`.
Salto npm: lucide-react 1.91.0, tipos Node 26.6.12, Wrangler 4.173.1, tsx
4.23.16, fastify 5.12.9 y `@qoder-ai/qoder-agent-sdk` 1.0.62. Salto Gradle:
Fragment 1.9.2, Work 2.12.0, `firebase-messaging` 26.0.3, `org.json`
20261213 y wrapper **Gradle 9.9.4**. Salto NuGet: WebView2 1.0.4402.50. El
decimotercero es `hono` 4.13.28, que solo aparece en el lock como dependencia
transitiva de `@hono/node-server`. Quedan sin tocar los mayores que no vienen
de Dependabot: Kotlin, AGP 9.5.3, `compileSdk`/`targetSdk`. La rama automática
de TDLib sí se resolvió ese mismo día: el borrador #33 se fusionó en local y su
lock es el anclaje vigente.

La propuesta posterior de TypeScript 7 requiere declarar los tipos Node de
`packages/telegram` explícitamente. Los typechecks usan el compilador nuevo;
la auditoría AST conserva la API JavaScript de TypeScript 5.9.3 mediante el
alias `ts-ast-api`, ya que TypeScript 7 no expone esa API. No se sustituye la
auditoría por expresiones regulares ni se elimina la comprobación de campos.

## Auditoría posterior de la integración

El [informe del 9 de diciembre](audit-tdlib-2026-12-09.md) registra las
regresiones funcionales corregidas tras PR #8: `mintDate`, citas con bloques
y formato, estados on-chain y dependencias Windows de `llvm-strip`.
TypeScript 7.0.2 está integrado y la TDLib `13dc0eb1222c` quedó como la fuente
de ese ciclo; los párrafos
anteriores sobre sus propuestas describen la secuencia histórica. El mismo
autómata abrió luego el borrador `ba53e6aefe05` (PR #33), fusionado el 25 de
diciembre de 2026 y compilado dentro del paquete código 80, que es el anclaje
vigente en `apps/mobile/android/tdlib/native-lock.json`.
