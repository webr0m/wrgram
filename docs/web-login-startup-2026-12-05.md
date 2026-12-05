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

Autorizados commit, push y publicación web por el propietario. No requiere
cambios en el gateway, reiniciar el miniPC, borrar sesiones ni otra entrega
de Google Play. El resultado del despliegue se registrará al completarlo.
