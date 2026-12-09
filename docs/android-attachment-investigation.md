# Android: archivo de imagen eliminado antes de terminar la subida

## Evidencia y causa

La captura del 9 de diciembre de 2026 muestra el fallo de TDLib:
`File "/data/data/cc.webrom.wrgram/no_backup/outbox/…/IMG-20240417-WA0067.jpg" can't be opened for reading`.
No es un error de permisos del grupo: el motor no puede leer la copia local.

`TdSession.sendContent` considera aceptada la petición cuando `SendMessage`
devuelve un mensaje, que puede seguir en estado pendiente. El puente borraba el
archivo en ese mismo callback. La lectura/subida nativa es asíncrona: si abre el
archivo después del borrado, falla. Esto explica la intermitencia y también la
miniatura ausente; no demuestra una reproducción en el teléfono de la captura.
El borrado seguía presente en el código de beta46.

## Corrección local

- `OutgoingAttachment` separa un borrador descartable de un archivo entregado
  a TDLib. Antes de enviarlo mueve el archivo a la caché privada de la cuenta,
  conserva el nombre y no duplica los gigabytes del adjunto.
- Las rutas respetan los directorios por tipo de TDLib y el almacenamiento
  seguro de los chats secretos. Los archivos registrados quedan a cargo de la
  base de archivos y de la limpieza nativa, no de un temporizador de la interfaz.
  La comprobación de rutas se contrastó con el commit TDLib fijado en
  `native-lock.json`: `4c6377aa7386c39217878a9a56d581922ad37ca4`
  (`FileManager::can_delete` y `FileLoaderUtils::get_files_dir`).
- Aceptar el mensaje pendiente, cerrar el diálogo, destruir la Activity o agotar
  el plazo de respuesta no elimina una fuente ya entregada. Se cubren foto,
  documento, GIF, audio/vídeo, notas, álbum, encuesta y multimedia de pago.
- No se reenvían mensajes automáticamente. Un fallo previo cuyo archivo ya se
  borró no se recupera con esta corrección.

## Otros errores encontrados en el mismo flujo

- Abrir otro selector borraba **todos** los borradores: se perdían selecciones
  anteriores de encuestas con imágenes y multimedia de pago. Cada selección
  conserva ahora su token hasta que se descarte explícitamente o se cierre
  el puente.
- Los resultados del selector se asociaban al chat/cuenta activos al regresar,
  no necesariamente a los originales. Ahora se comprueban la cuenta, el chat,
  el tema y la vigencia de la solicitud antes y después de la copia.
- Una edición o confirmación de pago podía seguir usando un token descartado
  durante su consulta asíncrona. Se vuelve a comprobar antes de enviar.
- Un proveedor que devolviera un nombre nulo provocaba un fallo de importación.
  Se normalizan nombres nulos, vacíos o inseguros con un nombre de reserva.
- La validación de foto limitaba cada lado por separado; ahora comprueba
  **ancho + alto ≤ 10.000**, sin desbordamiento. Las imágenes no compatibles
  siguen la alternativa de documento, respetando los permisos.

## Validación

- Vitest: **5.893 pruebas / 300 archivos**, todas correctas.
- Android: **593 pruebas / 74 suites**, sin fallos ni errores.
- Typecheck del monorepo: correcto.
- `lintDebug` y `assembleDebug`: correctos. APK de prueba:
  `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`
  (paquete de desarrollo, no actualización de la app de Play).

Las pruebas de `OutgoingAttachmentTest` leen el archivo desde otro hilo
**después** de simular la respuesta pendiente y la limpieza del diálogo.
También cubren cancelación sin enviar, timeout/fallo, aislamiento entre cuentas,
álbumes, nombres repetidos, nombres nulos y archivos vacíos/inexistentes.
`android-attachment-lifecycle.test.ts` comprueba la integración de las rutas
de envío, el descarte y las guardas del puente.

Pendiente de prueba con cuenta y dispositivo reales:

1. JPG/PNG/WebP, incluidos archivos de WhatsApp, desde galería y selector.
2. GIF desde teclado, cámara, álbum y archivos compartidos por otra aplicación.
3. Enviar con subida lenta; cerrar el diálogo/cambiar de pantalla mientras sube.
4. Elegir varias imágenes de encuesta sin perder las anteriores.
5. Cambiar de cuenta/chat/tema con el selector abierto: no importar ni enviar
   a un destino distinto.
6. Tras un envío correcto, comprobar la miniatura y la limpieza de caché nativa.

La investigación inicial no modificó versión ni Play Console. A petición del
propietario, estas correcciones se preparan después para beta47/código75;
véase [release-beta47.md](release-beta47.md). No se reescriben los artefactos
beta46 ni se modifica Producción.
