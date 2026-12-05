# Arranque del acceso web · 5 de diciembre de 2026

## Causa y corrección

En producción, `/app/` quedaba en «Preparando código QR», sin peticiones a
`/api/v1/telegram/` y con `window.WRGramNative.onmessage === null`.
El gateway del miniPC respondía correctamente a salud y estado.

El empaquetador extrae `bridge.ts` a un chunk compartido que se evalúa antes
del cuerpo de `web-boot.ts`. Importar este último primero desde `main.tsx`
no garantiza que el puerto exista cuando se evalúe el puente. Este guardaba
`native=false` y no registraba el receptor ni solicitaba el estado inicial.

`initializeNativeBridge()` registra el receptor y consulta el estado después
de instalar el puerto web. Es idempotente para el mismo puerto y actualiza
la exportación viva `native`; conserva el arranque automático de Android y
Windows, donde el puerto ya está instalado.

## Validación

- Regresión: cargar el puente antes de instalar el puerto, arrancar desde
  `web-boot`, recibir el estado, conectar y no duplicar el arranque.
- 360 archivos y 7.580 pruebas correctas con `vitest run --maxWorkers=2`.
  Una ejecución concurrente con typechecks tuvo dos fallos temporales en
  pruebas ajenas (lectura de disco con espera fija y límite de 5 segundos);
  la ejecución completa con concurrencia acotada pasó sin cambiar esas pruebas.
- Typechecks de todo el workspace, build público y `deploy:check` correctos.
- Bundle compilado probado en Chromium contra un gateway simulado local:
  QR sintético visible, cambio a teléfono y recarga correctos, con peticiones
  HTTP y receptor activo. No es una autenticación real de cuenta.
- Actualizadas las referencias de línea afectadas en los inventarios de
  pruebas, y una cita de escritorio que ya estaba desfasada desde beta40.
  La prueba del recorte ancho comprueba su relación con la lista acotada,
  no el tamaño accidental del archivo completo.

## Publicación

Autorizados commit, push y publicación web por el propietario:

- Corrección `92ff647`, subida a `origin/main`.
- Worker `wrgram`, versión `74f96826-88f7-45c5-903b-15a3533dbe91`;
  diez assets actualizados. Bundle publicado `index-DbKL09-F.js`.
- En Chromium sobre `https://wrgram.webrom.cc/app/`: QR real recibido y
  decodificado por el navegador, cambio a teléfono correcto, y QR visible
  después de recargar. Receptor instalado y respuestas HTTP 200 de sesión/RPC,
  sin errores de consola en la comprobación inicial.
- Se cerró únicamente el acceso de prueba no autenticado con `onlyPending`.
  No se escaneó el QR, se introdujeron credenciales ni se autenticó una cuenta.

Sin cambios en el gateway, reinicio del miniPC, borrado de sesiones existentes
ni entrega de Google Play. La entrada completa con la cuenta del propietario
requiere que este escanee el QR o introduzca sus credenciales en WRGram.
