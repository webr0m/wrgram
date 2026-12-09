# WRGram beta45 · prueba interna y promoción a prueba cerrada

Android `1.0.0-beta45`, código **73**, paquete `cc.webrom.wrgram`.
Fuente: commit `fc7581e` (`prepare beta45 internal Play build`).

## Validación del paquete

- Vitest: **5.884 pruebas / 299 archivos**.
- Android: pruebas unitarias, `lintRelease`, validación de bundle, firma,
  alineación de 16 KB y las 20 bibliotecas nativas despojadas correctas.
- Certificado de subida SHA-256:
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`.
- AAB local:
  `artifacts/android/WRGram-1.0.0-beta45.aab`, **83.123.769 bytes**,
  SHA-256 `0ea41390fc0a89504696c284d682da62898221a20935bd9af3ffe7ddf588e0db`.

## Google Play

- Prueba interna: track ID `4700393140236754107`, release ID `5`, **Disponible
  para verificadores internos** desde el 8 de diciembre de 2026.
- Prueba cerrada Alpha: track ID `4700288648811573105`, release ID `56`,
  promoción al **100 %** enviada a revisión.
- Nombre: `73 (1.0.0-beta45)`.
- Notas `es-419`: canales publican solo con permiso de Telegram; los temas
  cerrados respetan al creador y a administradores autorizados; el compositor
  y el gateway verifican los permisos antes de enviar.
- Resultado: **Disponible para verificadores internos**, mostrado por la
  consola tras «Guardar y publicar», el 8 de diciembre de 2026 a las
  `9:27 p.m.` según el reloj de la consola.
- La promoción a prueba cerrada aparece en **«Cambios en la etapa de revisión»**,
  con verificaciones rápidas en curso. No se afirma todavía aprobación ni
  disponibilidad para los verificadores de Alpha. Producción no se modificó.
- En la interna, Play avisó que 20 dispositivos perderían
  compatibilidad por los requisitos `android.hardware.location` y
  `android.hardware.microphone` (0 instalaciones afectadas en ese momento), y
  faltan símbolos nativos de depuración. En la promoción a Alpha no se mostró
  pérdida de dispositivos; siguió la advertencia de símbolos nativos. El mapeo
  ReTrace sí quedó adjunto.

La política Android pública se actualizó a beta45 en el Worker
`c1b36d08-4b06-4f8d-988d-e7f76fe863cf` y se verificó byte a byte. El bundle PWA
sigue en beta44; no se publicó una release GitHub beta45 ni una versión de
producción de Google Play.
