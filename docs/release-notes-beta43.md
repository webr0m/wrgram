# WRGram 1.0.0-beta43 · Descargas con progreso

- Indicador dinámico con anillo y barra para las descargas manuales de archivos,
  audio, vídeo y otros medios en Android, PWA y Windows/WebView2.
- Elige porcentaje, tamaño descargado o ambos en Ajustes. La preferencia queda
  guardada en el dispositivo y también se aplica a la cola de descargas.
- Usa bytes reales; si falta el total, muestra un indicador indeterminado.
- Conserva la descarga automática, reproducción, vista previa y reintentos.

## Descargas

- **APK Android:** `1.0.0-beta43`, código **71**, Android 8.0 o posterior.
- **EXE Windows x64:** autocontenido; requiere WebView2 Runtime e Internet.
  Sin firma Authenticode: Windows puede mostrar un aviso de SmartScreen.
- **PWA:** https://wrgram.webrom.cc/app/
- **SHA256SUMS-beta43.txt:** hashes para verificar los binarios.

El APK mantiene el certificado histórico de subida. La firma de Google Play
puede ser distinta: no se garantiza instalar este APK encima de una copia de
Play. No se publica el AAB ni el mapa R8.

**Esta versión no se envía ni se publica en Google Play.**

En PWA/Windows el progreso corresponde a Telegram → gateway, antes de servir
el archivo al navegador; no mide el diálogo «Guardar» del sistema.
Validación automatizada y visual con datos sintéticos; no certifica descargas
en todos los dispositivos físicos. Permanecen las 83 exclusiones históricas
inventariadas de la suite y los límites previos de validación de llamadas.

WRGram es un cliente independiente, no afiliado ni avalado por Telegram.
