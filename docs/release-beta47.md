# WRGram beta47 · conservación de archivos durante la subida

Android `1.0.0-beta47`, código **75**, paquete `cc.webrom.wrgram`.

## Cambios

- Conserva los archivos mientras TDLib procesa el mensaje pendiente y los sube.
  Cerrar el diálogo, cambiar de pantalla o agotar la espera no borra la fuente.
- Aplica la conservación a fotos, documentos, GIF, notas, álbumes, encuestas,
  sustitución de medios y multimedia de pago.
- Elegir otra imagen ya no descarta las anteriores.
- Comprueba cuenta, chat, tema y vigencia de los resultados del selector y
  vuelve a comprobar selecciones tras consultas o confirmaciones asíncronas.
- Normaliza nombres de archivo nulos y valida la suma de dimensiones de fotos.

Investigación y límites: [android-attachment-investigation.md](android-attachment-investigation.md).

## Validación y artefactos

- Vitest: **5.893 pruebas / 300 archivos**, todas correctas; repetición final con
  dos workers para evitar la contención observada al ejecutar Gradle en paralelo.
- Android: **593 pruebas / 74 suites**, cero fallos y errores.
- Typecheck del monorepo y build de la interfaz local: correctos.
- `lintRelease`: **0 errores / 24 avisos**. Bundle y APK release compilados.
- `bundletool validate`, manifiestos código75/beta47, alineación de 16 KB,
  firma APK y **20 bibliotecas nativas despojadas** en APK/AAB: correctos.
- Los **610 archivos de payload** del AAB se verificaron con firma, sin
  duplicados ni archivos sin firmar. Certificado de subida idéntico a beta46:
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`.
- AAB: `artifacts/android/WRGram-1.0.0-beta47.aab`, **83.130.665 bytes**,
  SHA-256 `99b7ffe8479232cdee1038caac6760ec6fd4bd6059e3abf2def0a0728b950d35`.
- APK: `artifacts/android/WRGram-1.0.0-beta47.apk`, **182.494.776 bytes**,
  SHA-256 `be82b14c60d7a0b568871438c48062c573f9bbff0af5749a64f770875b3bfbbf`.
- Mapeo: `artifacts/android/mapping-1.0.0-beta47.txt`, **30.220.401 bytes**,
  SHA-256 `7b3eba65960148942e6145aeb5e4cf214564d1a6c23ead65342d2e9b9f50a86a`.
- Sumas: `artifacts/android/SHA256SUMS-beta47.txt`.

No se ha ejercitado el envío con un teléfono físico y una cuenta real.

## Política pública

- Encabezado Android beta47/código75 y conservación de adjuntos actualizados.
- Se retiró la referencia obsoleta a 32 MB: límite general de 2 GB o 4 GB
  con Telegram Premium; los límites de foto siguen siendo menores.
- Publicación del 9 de diciembre de 2026, Worker
  `bc849467-c255-421e-ab7a-799744724388`.
- Respuesta pública idéntica byte a byte al HTML del árbol: **31.088 bytes**,
  SHA-256 `cf1d2ffe34f15ff645935c80cda01af6e3629b631952a62765cf863a007e56c3`.
- Solo cambió `/android/privacy/index.html`; los recursos de la PWA se
  conservaron en beta44.

## Google Play

- Destino autorizado: **Prueba cerrada - Alpha**, track `4700288648811573105`.
- Release ID `58`, nombre `75 (1.0.0-beta47)`, lanzamiento completo al **100 %**
  dentro de Alpha.
- Notas `es-419` rellenadas y guardadas.
- El propietario adjuntó `WRGram-1.0.0-beta47.aab`; se comprobó el artefacto
  incluido **75 (1.0.0-beta47)** y su adjunto de mapeo ReTrace en Play.
- **Enviado a revisión el 9 de diciembre de 2026.** Se confirmó el envío del
  único cambio, correspondiente a Alpha. La descripción general mostró
  **«Se envió 1 cambio a revisión» / «Cambios en la etapa de revisión»**.
  Los detalles de la versión muestran **«En revisión»**.
- **Aprobación y disponibilidad de beta47 pendientes.** No se afirma publicación
  para verificadores.
- Play confirmó **compatibilidad con páginas de 16 KB** y **cero dispositivos
  que dejen de admitirse** frente a beta46.
- Queda una advertencia no bloqueante por ausencia de símbolos de depuración
  del código nativo. El mapeo ReTrace sí figura adjunto.
- Beta46/código74 aparece **Disponible para verificadores específicos** el
  9 de diciembre de 2026. No se incluye de nuevo como si fuera beta47.
- Producción, países y lista de verificadores no se modifican.

La carga inicial tuvo que ser manual porque el navegador del agente admite
hasta **5 MiB** y el AAB pesa **83.130.665 bytes**. Tras la confirmación del
propietario, el agente verificó el paquete, revisó las advertencias y confirmó
el envío a revisión desde Play Console.
