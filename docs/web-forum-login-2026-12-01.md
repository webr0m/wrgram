# Grupos con tópicos y acceso web · 1 de diciembre de 2026

El gateway publicado devolvía `forum.topics` como la envoltura TDLib `{ topics: [...] }`, mientras el bundle publicado asumía un arreglo e intentaba iterarlo. El error desmontaba React y dejaba el fondo negro. La corrección del DTO y el borde de errores existentes en el repositorio todavía no estaban publicados.

La interfaz ahora normaliza tanto los DTO actuales como la envoltura antigua, valida identificadores y fechas, descarta temas ocultos y duplicados y distingue una lista vacía de un fallo de carga. La vista ofrece reintento y descarta las respuestas pendientes al cambiar de grupo, cuenta o recargar la lista. La administración de temas comparte la normalización. La compatibilidad permite actualizar la interfaz sin reemplazar todas las operaciones del gateway.

El acceso web ofrece directamente QR con instrucciones y alternativa de teléfono internacional; conserva código, correo, contraseña 2FA, recuperación y registro cuando Telegram los solicita. Oculta el resto del shell antes de autenticarse. La declaración regional deja de ser un requisito de la API web, incluido el estado de sesiones restauradas y SSE. La política nativa de Android permanece independiente. La interfaz explica que WRGram mantiene la sesión en su servidor.

Referencias oficiales consultadas: [QR de Telegram Web A](https://github.com/Ajaxy/telegram-tt/blob/master/src/components/auth/AuthQrCode.tsx), [teléfono de Telegram Web A](https://github.com/Ajaxy/telegram-tt/blob/master/src/components/auth/AuthPhoneNumber.tsx) y [estados admitidos por TDLib para teléfono](https://core.telegram.org/tdlib/docs/classtd_1_1td__api_1_1set_authentication_phone_number.html). Se adopta la estructura de acceso, manteniendo la identidad de WRGram.

TDLib no acepta un número mientras espera la confirmación del QR. Cambiar a teléfono descarta solo ese acceso pendiente y crea otro. La operación lleva `onlyPending: true` y el gestor comprueba el estado bajo su bloqueo antes de eliminarla; una sesión ya autenticada devuelve 409 y conserva su cookie y base. No se cierra una sesión real para probar este flujo.

Pruebas de regresión: renderizado de la envoltura real de producción y DTO actual, fechas inválidas, carga fallida/reintento, respuestas tardías, pantallas de QR/teléfono/código/2FA, reinicio de acceso pendiente, conservación de sesiones autenticadas y requisitos de cookie y origen.
## Validación del lote

Pasaron 222 pruebas seleccionadas en el checkout y 206 pruebas funcionales en la copia del árbol que se comitea. La prueba histórica FJ también pasó en el checkout; sus dos comprobaciones de bytes de archivos ajenos dependen de las conversiones CRLF del archivo exportado y no forman parte de la validación funcional de la copia. Pasaron los typechecks de API e interfaz y `pnpm build`, incluidos los controles de contenido público y paridad. Se compararon 257 fuentes de ejecución con el árbol preparado para el commit, normalizando finales de línea, sin diferencias inesperadas.
