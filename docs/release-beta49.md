# WRGram beta49 · actualización de dependencias y auditoría TDLib

Versión `1.0.0-beta49`, código Android **77**, paquete `cc.webrom.wrgram`.
También se versionan la PWA, Worker, API Node y contenedor Windows.

## Estado

**En preparación.** No se afirma subida, revisión ni publicación de beta49.
La consulta de Play Console del 9 de diciembre de 2026 confirma beta48/código76
**disponible para verificadores específicos** en Prueba cerrada - Alpha.
La nueva versión usará ese mismo canal, sin cambiar Producción, países,
verificadores ni declaraciones de privacidad.

## Cambios

- Actualizaciones revisadas de dependencias y TDLib: build TGX `5bf7455f88c4`,
  fuente TDLib `13dc0eb1222c`, OpenSSL 3.5.10, cuatro ABI.
- Correcciones funcionales de regalos, citas enriquecidas y ofertas on-chain.
- QR asíncrono y accesos directos Mini Apps sin bloquear la interfaz.
- Compatibilidad con historias y foros del nuevo esquema.
- Preparación nativa Windows sin depender de un NDK presente en PATH.
- README actualizado a la arquitectura Android/PWA/Windows vigente.

Informe: [auditoría TDLib](audit-tdlib-2026-12-09.md).
Los resultados de validación y hashes de **esta release** se añadirán al
terminar sus compuertas, sin reutilizar como evidencia los de la beta anterior.

## Límites

Sin prueba nueva de sesión real Telegram o de llamadas entre dos dispositivos.
Los widgets muestran caption y aviso, sin ejecutar HTML ni queries.
Se conserva la política de IA exclusivamente Free y Qoder personal deshabilitado
públicamente.
