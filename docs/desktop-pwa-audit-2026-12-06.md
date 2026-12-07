# Auditoría del escritorio PWA · 6 de diciembre de 2026

## Diagnóstico sobre `895fbcb`

1. El escritorio no compilaba: `UseWindowsForms` introducía una referencia
   ambigua a `Application`. El SDK 8.0.427 **sí** estaba instalado en `.tools/dotnet8`.
2. El supuesto contenedor PWA abría `https://wrgram.local/index.html`,
   instalaba un `WRGramNative` sin servidor Telegram y conservaba el prefijo
   multimedia local, que devolvía siempre 404. Así no había autenticación HTTP,
   sesión, medios ni actualizaciones del sitio publicado.
3. El puente no comprobaba el origen del mensaje. Los permisos de cámara,
   micrófono, ubicación y portapapeles se concedían automáticamente.
4. Las promesas de archivos/notificaciones no tenían resolución, cancelación
   ni plazo. Se devolvían rutas sin acceso a sus bytes y se copiaban archivos
   completos a base64. El NotifyIcon se destruía antes de mantener el aviso.
5. El proyecto y el script aún incluían credenciales antiguas, construían
   una UI que no correspondía al transporte y ejecutaban sondas de archivos borrados.
6. `call.open` web creaba llamadas sin motor de medios y devolvía un objeto
   donde la interfaz esperaba `true`. Tampoco había flujo de aceptación,
   cámara local/remota o colgar. La integración anterior del escritorio solo
   devolvía éxito ficticio al reenviarse el mensaje a sí mismo.
7. Las cabeceras globales de la landing impedían cámara/micrófono, estilos
   inline de React, blobs multimedia y workers que necesita el cliente real.
   También se comprobó que la política de permisos y CSP debía limitarse a
   `/app/*`, sin relajar la landing.

## Reparación

El contenedor navega al origen público `/app/`, reutiliza el puerto HTTP,
cookies y servicio PWA y conserva un puente Windows separado y acotado.
Valida el origen en JS y C#, no expone host objects ni ejecución arbitraria,
solicita permisos, mantiene enlaces en vistas internas sin privilegios y
usa el selector y gestor de archivos del motor. Los diálogos se difieren
fuera del callback WebView2 para evitar reentradas.

Se retiraron el empaquetado de claves y las referencias al transporte antiguo.
El perfil PWA es independiente; los datos anteriores permanecen intactos.
HTTP 503 y errores de navegación muestran recuperación, no una ventana vacía.

La política de `/app/*` separa la aplicación de la landing mediante detach
de las cabeceras heredadas. Mantiene `connect-src 'self'`, bloqueo de framing
y consentimiento para permisos, y no concede capacidades a otros orígenes.

La auditoría inicial encontró que el gateway negaba `call.open`. Desde
entonces se implementaron el transporte de señalización con propiedad
exclusiva por pestaña y el motor de medios WebRTC compatible con Telegram
13.0.0. El gateway solo entrega claves y credenciales de relay mediante RPC
autenticado de la pestaña propietaria; nunca se incluyen en el snapshot global
ni en SSE. La interoperabilidad local con Edge y NTgCalls pasa voz/vídeo
bidireccional, mute y limpieza de pistas.

El 6 de diciembre se desplegaron el gateway del miniPC y la PWA/Worker:
`/api/health` informa 363 métodos; `/app/version.json` sirve `1.0.0-beta41`,
build `c5a1ad2047f46105`. La respuesta pública `/app/` es HTTP 200 y aplica
CSP y permisos de cámara/micrófono limitados a `self`; la política Android
publicada también identifica beta41. El smoke de Edge cargó la PWA, mostró
el formulario de acceso y no registró errores de consola ni solicitudes
fallidas. No se inició sesión: las llamadas contra cuentas reales y la
interoperabilidad con una red real siguen sin verificarse.

## Validación ejecutada

- Release .NET 8: 0 errores y 0 advertencias.
- Pruebas ejecutables de política de escritorio: 43 comprobaciones.
- Pruebas JS del puente Windows: 11 casos.
- Pruebas de cabeceras: 4 casos.
- Regresión del arranque web, puerto HTTP y guardas de llamadas:
  52 pruebas seleccionadas en 6 archivos, todas correctas.
- WebView2/WPF real con perfil aislado, gateway simulado y bundle compilado:
  13 comprobaciones correctas (QR sintético, cookies HttpOnly, recarga,
  RPC HTTP, puente Windows, políticas de captura, 503/reintento, ventana
  interna y ausencia de claves/UI obsoleta en recursos).
- Typecheck completo y build público correctos.
- Interoperabilidad WebRTC ↔ NTgCalls 13.0.0: cuatro escenarios correctos
  (caller/callee × voz/vídeo), audio/vídeo bidireccional, mute y cierre con
  liberación de pistas; fuentes de audio/vídeo sintéticas.
- Despliegue público verificado: Worker `wrgram` con 363 métodos, PWA beta41,
  CSP/Permissions-Policy de `/app/*` y página de privacidad beta41.
- El intento de acceso real llegó al sitio y al puente, pero la creación
  de sesión respondió HTTP 429. No se repitió para saltarse el límite.
  No hubo autenticación de cuenta, llamadas a contactos ni mensajes enviados.

## Suite general: no está verde

Se midió **antes** de modificar fuentes y después de la reparación inicial.
Antes: 367 archivos; 162 archivos fallidos, 280 aserciones fallidas de 5.707
ejecutadas, y 88 archivos sin casos ejecutados por fallos de carga.
Muchas pruebas intentan leer los fuentes del escritorio MTProto borrados
en la migración anterior.

La comprobación posterior mantuvo los mismos 162 archivos fallidos; 5.435
aserciones pasaron y 286 fallaron de 5.721. No aparecieron archivos fallidos
nuevos. Cambiaron también expectativas de tamaños/líneas/censos del gateway
al retirar `createCall`. **No se desactivaron las pruebas históricas ni se
retocaron sus números para fabricar una suite verde.** La migración de esas
pruebas y sus referencias requiere un lote propio.

## Entrega

Ejecutable autocontenido local:
`artifacts/desktop/pwa-win-x64/WRGram.Desktop.exe`.
El resultado y su hash final se registran al terminar la generación.

El miniPC y Cloudflare sí recibieron el gateway y los assets web de beta41.
No se publica un nuevo ejecutable Windows ni se reemplaza el ejecutable legacy.
La entrega de escritorio existente carga la PWA que esté publicada.
