# WRGram beta48 · notas de WR IA en la interfaz actual

Android `1.0.0-beta48`, código **76**, paquete `cc.webrom.wrgram`.

## Cambios

- «Notas personales y propuestas confirmadas» abre un diálogo sobre
  `ShellActivity`, sin iniciar `MainActivity` ni la interfaz antigua.
- Conserva el archivo cifrado existente; permite leer y crear notas, revisar
  propuestas antes de guardarlas y borrar notas con confirmación.
- Incluye el selector del conjunto gratuito Cloudflare Workers AI/Groq y
  los cambios actuales de menús de Ajustes y Mini Apps.
- Qoder sigue sin generación pública; OpenCode permanece no disponible.
- No se modifican cuentas, chats ni mensajes de Telegram.

## Validación

- **5.970 pruebas Vitest / 311 archivos**, todas correctas
  (`artifacts/beta48-vitest.json`).
- **596 pruebas Android / 74 suites**, cero fallos y errores.
- **11 typechecks**, builds web/PWA y comprobación de credenciales públicas:
  correctos.
- `lintRelease`: **0 errores / 27 avisos**.
- AAB y APK release firmados; `bundletool validate`, alineación de 16 KB
  y verificación de firma APK correctos. Las 20 bibliotecas nativas de
  cada paquete están despojadas.
- Los **611 archivos de payload** del AAB se verificaron con firma, sin
  duplicados ni archivos sin firmar. Mismo certificado de subida que beta47:
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`.
- Manifiesto APK: código76/beta48, paquete correcto y entrada `ShellActivity`.
  Los 13 assets JavaScript del AAB coinciden con el build aprobado y el
  mapeo release contiene el código nuevo de `AssistantNotesDialog`.
- Sin dispositivo Android conectado: no se declara una prueba visual real
  del diálogo ni una prueba con cuenta de Telegram.

## Artefactos

- AAB: `artifacts/android/WRGram-1.0.0-beta48.aab`, **83.124.306 bytes**,
  SHA-256 `334c45c8019ab80ab9bd7eb2b0eddc03b51d10874edca1f9926fc27107c7bc55`.
- APK: `artifacts/android/WRGram-1.0.0-beta48.apk`, **182.486.650 bytes**,
  SHA-256 `fb6f32497466edca7b93b8a7ba23957db15e45ebe461cd1745df81072dd36f0c`.
- Mapeo: `artifacts/android/mapping-1.0.0-beta48.txt`, **30.249.303 bytes**,
  SHA-256 `23ed48cdae1862a615926e5bc001193ac9200be1f4965822b24bda973ded279e`.
- Sumas: `artifacts/android/SHA256SUMS-beta48.txt`.

## Despliegue web

- Worker, PWA y política publicados el 9 de diciembre de 2026 en
  `https://wrgram.webrom.cc`.
- Worker: `6c4cfffa-c7c9-4fa5-b85e-b2b35bcfcccc`.
- `/app/version.json`: beta48, build `cd9f70cc31a247e5`; pool en `ready`.
- Política pública idéntica al archivo fuente, encabezado beta48/código76,
  SHA-256 `c21e993bc442089d38f1afc9ce1a6e2835d4b5274d16c98ae03e07b81765efd9`.
- No se ejecutaron nuevas inferencias ni se inició sesión en Telegram.

## Google Play · enviada a revisión

- Canal existente confirmado: **Prueba cerrada - Alpha**,
  track `4700288648811573105`; beta47 está disponible para verificadores.
- Release **59**, nombre `76 (1.0.0-beta48)`, notas `es-419`,
  lanzamiento completo al **100 % dentro de Alpha**.
- El propietario cargó el AAB manualmente. Un intento duplicado mostró
  «Ya se usó el código de la versión 76»; se comprobó beta48/código76 en
  la biblioteca y se agregó ese paquete existente, sin recompilar ni
  reutilizar el código para otro artefacto.
- Play muestra el paquete 76 incluido y su mapeo ReTrace adjunto.
  Confirma **compatibilidad con páginas de 16 KB**, 18.424 dispositivos
  compatibles y **cero dispositivos perdidos** frente a beta47.
- Queda una advertencia no bloqueante por falta de símbolos nativos de
  depuración; no se mostraron errores bloqueantes en la revisión de versión.
- **Enviada a revisión el 9 de diciembre de 2026.** Se guardó el lanzamiento
  y se confirmó el envío del único cambio de Alpha. Play mostró
  **«Se envió 1 cambio a revisión»** y **«Cambios en la etapa de revisión»**
  junto a `76 (1.0.0-beta48)`.
- **Aprobación y disponibilidad de beta48 pendientes.** No se afirma que
  los verificadores ya puedan instalarla.
- No se incluyó de nuevo beta47 ni se cambiaron producción, países,
  verificadores o declaraciones de Data Safety.
