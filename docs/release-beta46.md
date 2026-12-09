# WRGram beta46 · corrección del envío de imágenes

Android `1.0.0-beta46`, código **74**, paquete `cc.webrom.wrgram`.
Fuente: commit `d43a28f`.

## Alcance y validación

- Fotos que superan los límites de Telegram se envían como archivos en vez de
  fallar como fotos. Las restricciones efectivas del miembro y los permisos de
  publicación del administrador/canal también se aplican al envío multimedia.
- Vitest: **5.884 pruebas / 299 archivos**; typecheck del monorepo correcto.
- Android: pruebas unitarias, `lintRelease`, bundle, firma, alineación de 16 KB
  y 20 bibliotecas nativas despojadas correctas.
- Certificado de subida SHA-256:
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`.
- AAB `artifacts/android/WRGram-1.0.0-beta46.aab`: **83.125.755 bytes**,
  SHA-256 `bde3680e17ef3844d1d591f63ef8bcef6e80fbc79d6226e00e4f263eb0e77001`.

## Google Play

- Pista: **Prueba cerrada - Alpha**, track ID `4700288648811573105`, release
  ID `57`.
- Nombre: `74 (1.0.0-beta46)`.
- Notas `es-419`: «WRGram beta46 corrige el envío de imágenes. Las fotos
  grandes se envían como archivos y los permisos efectivos del chat, los
  canales y los administradores se respetan.»
- Enviado a revisión el 9 de diciembre de 2026. La consola muestra
  **«Cambios en la etapa de revisión» / «En revisión»**; no se afirma aprobación
  ni disponibilidad en Alpha. Producción no se modificó.
- Play no detectó pérdida de dispositivos frente a beta45. Queda una advertencia
  no bloqueante por falta de símbolos nativos de depuración.
- Beta45/código73 permanece disponible en la prueba interna mientras se revisa
  la promoción a Alpha.

La política Android pública se actualizó a beta46 en el Worker
`e48755bc-283f-4620-8096-4d1f59da7628` y se verificó byte a byte. El bundle PWA
sigue en beta44. No se publicó una release GitHub beta46. El flujo no se probó
con un envío real desde un dispositivo o cuenta de Telegram.
