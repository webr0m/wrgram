# Calidad de miniaturas y avatares

Fecha: 2026-12-05. Incluido en la preparación de Android 1.0.0-beta39, código 67.

## Correcciones

- La selección de talla deja de ampliar hasta 1,5 veces las variantes pequeñas. Escoge la menor que cubra los píxeles físicos del hueco; si ninguna llega, utiliza la mayor disponible. Se mantiene el techo de 2.048 px del selector.
- Las imágenes con variantes esperan la medición antes de solicitar una talla. Así no se descarga primero una foto pequeña que se reemplazará inmediatamente por otra.
- El estado de decodificación se vincula a cuenta, archivo y reintento. Ya no hay un efecto que vuelva a ocultar la imagen nítida después de su evento de carga. Se comprueba también una imagen ya decodificada desde caché.
- Android anuncia ambas tallas de los avatares, incluida la foto de la propia cuenta. Antes serializaba solamente la pequeña, incluso para el perfil grande. Registrar la talla mayor no la descarga.
- Se corrigen las dimensiones del contrato web a 160/640 px para `chatPhotoInfo` y `profilePhoto`. Las fotos con dimensiones explícitas conservan las proporcionadas por TDLib.
- No se añaden llamadas de historial, sondeo ni procesos de imagen en el servidor. Se mantienen la cola de cuatro descargas y la caché existentes.

## Evidencia

- Vitest: 359 archivos y 7.598 pruebas correctas, tras actualizar las expectativas del contrato y del inventario de código. Una ejecución simultánea con Gradle agotó el límite de tiempo de tres censos históricos; la ejecución completa sin esa contención pasó sin ampliar sus timeouts.
- Typecheck de todos los paquetes, build público y `deploy:check`: correctos.
- Android: 573 JUnit correctos; lint release, 0 errores y 22 advertencias.
- Android 16/WebView: `ThumbnailQualityTest`, `AvatarPhotoTest` y `ComposerMenuLayoutTest` correctos. Se decodifican PNG sintéticos de las tallas anunciadas, se comprueba resolución frente a densidad real, cambio de avatar pequeño a grande y tres remontajes con imágenes en caché. Se comprueba que la foto de 1.280 px no pida primero las de 90/320 px y que el avatar de 44 dp conserve la de 160 px.
- Las pruebas no utilizan sesiones reales ni datos de Telegram. No demuestran la calidad del archivo original de cada contacto; una foto que Telegram solo entrega pequeña no puede recuperar detalle inexistente.

## Referencias

- [TDLib: chatPhotoInfo, tallas de 160 y 640 px](https://core.telegram.org/tdlib/docs/classtd_1_1td__api_1_1chat_photo_info.html).
- [TDLib: profilePhoto, tallas de 160 y 640 px](https://core.telegram.org/tdlib/docs/classtd_1_1td__api_1_1profile_photo.html).
