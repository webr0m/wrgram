# Android: llamadas y capturas — validación local

Fecha: 4 de diciembre de 2026.

## Publicación autorizada

El usuario autorizó el push y los despliegues el 4 de diciembre de 2026, después de la validación local. Beta38, código 66, quedó subida a Alpha y enviada a revisión. El código está en GitHub y en el miniPC, y los assets web y la política actualizada están desplegados. Los identificadores, artefactos y límites de esa confirmación se registran en [validación de beta38](validation-beta38.md).

## Capturas

- La ventana principal permite capturas en listas, ajustes y otras páginas públicas. Los chats privados, secretos y con contenido protegido conservan `FLAG_SECURE`, igual que el bloqueo de la aplicación.
- Una conversación espera la confirmación nativa antes de mostrar su contenido. Al salir de contenido privado, la protección se conserva hasta que WebView haya preparado y dibujado la pantalla que lo reemplaza. La rotación invalida la confirmación anterior; las respuestas antiguas no pueden desbloquear otra cuenta o conversación.
- Reproductor, Mini Apps y Telegraph heredan la protección de la ventana de origen; un origen desconocido se protege por defecto. El cliente nativo de respaldo también actualiza la protección al renderizar, reanudar y recibir cambios.
- Siete pruebas unitarias cubren la política, incluidos cambios de cuenta, rotación, bloqueo y protección activada en un grupo ya visible. No se capturaron conversaciones reales durante esta validación.

## Llamadas

- Menú adaptable, miniaturas de contactos e historial, nombres largos y acceso a la llamada en curso sin abrir conversaciones ni descargar su historial.
- Pantalla nativa con avatar pequeño de Telegram, iniciales de respaldo, duración, micrófono, selector de salida de audio, comparación de emojis de cifrado, minimizar y control de pantalla encendida. La notificación permite volver y colgar.
- Fotos decodificadas fuera del hilo de interfaz, con tamaño acotado, caché y comprobación de cuenta; sin sondeo periódico. El selector de contactos busca bajo demanda y limita el listado visible a 50 personas.
- Se conservan los permisos y las restricciones del motor de voz. Una restauración de pantalla no reutiliza el destinatario de otra cuenta; una orden antigua para retomar una llamada no inicia una nueva.

## Inventarios de pruebas conciliados

- Actualizados los pesos, las referencias de línea y los censos actuales: 407 nombres declarados y 483 etiquetas de despacho en Android. `screen.context` tiene su familia de privacidad de ventana; continúa siendo una operación del aparato. El menú Android contiene dos entradas literales a `call.open`: iniciar y retomar.
- Las poblaciones históricas de FX, FZ y GA–GD quedan fijadas a `a0000f6`. La migración FZ se comprueba en `8c66171^..8c66171`: 67 archivos migrados y 79 caminos en el lote completo. El alcance de GD se comprueba en `3284a29..17ee9dd`: sus 17 fuentes y su prueba nueva. Editar o incorporar nuevas pruebas ya no redefine esos lotes históricos.
- La normalización LF/CRLF se contrasta con los hashes filtrados de Git y el contenido local actual. Se conservan las comprobaciones de existencia, partición del inventario, recortes y comportamiento; no se eliminó ni desactivó ninguna prueba.

## Comprobaciones

- `pnpm typecheck`: correcto en todos los paquetes.
- `pnpm build`: correcto; compilación de Android UI y web, comprobación del paquete público sin credenciales locales y cotejo de paridad web.
- Suite Vitest completa: 7.589 pruebas correctas en 357 archivos, sin fallos.
- `:app:testDebugUnitTest`: 573 pruebas correctas, sin fallos ni omisiones.
- `:app:lintDebug`: sin errores; 22 advertencias, incluidas cadenas anteriores de llamada que dejaron de usarse.
- Emulador Android 16: dos pruebas instrumentadas correctas. Pantalla nativa a 320 dp y escalas de fuente 100 %/200 %; menú React y CSS reales en WebView a 320/390 dp y texto 100 %/200 %. Se comprueban límites horizontales, tamaño de controles y conexión de acciones. Las imágenes y contactos son sintéticos; los fixtures solo se incluyen en androidTest.
- `git diff --check`: correcto.

Las comprobaciones nativas y del emulador corresponden al lote Android validado antes de esta conciliación; esta última solo cambia pruebas e informe. La comprobación general de tipos, pruebas y compilación queda en verde. No se realizó una llamada real con otro contacto, ni se comprobó el audio Bluetooth en un dispositivo físico.
