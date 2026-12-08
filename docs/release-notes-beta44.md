# WRGram 1.0.0-beta44 · permisos y temas del foro

- Los canales permiten publicar solo cuando Telegram confirma `can_post_messages`
  o que la cuenta creadora sigue siendo miembro.
- El compositor queda en solo lectura cuando la cuenta no puede enviar. También
  se vuelven a comprobar los permisos en el gateway antes de una escritura.
- Los temas cerrados solo admiten mensajes de su creador o de administradores
  con `can_manage_topics`; los temas abiertos mantienen las reglas habituales.
- La PWA puede leer y guardar los ajustes de notificaciones por tipo de chat
  mediante el transporte existente de Telegram.

## Distribución prevista

- **APK Android:** `1.0.0-beta44`, código **72**, Android 8.0 o posterior.
- **EXE Windows x64:** autocontenido; requiere WebView2 Runtime e Internet.
- **PWA:** https://wrgram.webrom.cc/app/

Esta versión no se envía ni se publica en Google Play. No se distribuye ningún
AAB ni mapa R8. Las comprobaciones automatizadas no sustituyen las pruebas con
cuentas reales, dispositivos físicos ni canales y temas con permisos restrictivos.

WRGram es un cliente independiente, no afiliado ni avalado por Telegram.
