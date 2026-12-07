# Auditoría local de cambios · 6 de diciembre de 2026

## Alcance y resultado

Revisión del diff local, transporte de llamadas del gateway/PWA, captura WebRTC,
cierre de llamadas Android, permisos WebView2 y tests modificados.
Al cerrar la auditoría no se había hecho commit, push ni despliegue.
Posteriormente se autorizaron y completaron el commit, push y despliegue web:
véase [`deployment-web-calls-2026-12-07.md`](deployment-web-calls-2026-12-07.md).
No se publicó en Play.
Las correcciones no están incluidas en los artefactos firmados anteriores.

## Defectos corregidos

- Respuestas tardías de aceptación, heartbeat y estado podían cerrar, liberar
  la captura o mostrar errores sobre una llamada posterior. Se comprueba la
  generación y el identificador antes de modificar la llamada vigente.
- Cancelar mientras se consultaban capacidades aún podía abrir un prompt de
  micrófono/cámara. Se comprueba la cancelación antes de pedir captura.
- Un error al preparar medios podía dejar la llamada remota activa hasta que
  caducara el lease. Se envía el descarte inmediatamente si ya hay propietario.
- Denegar permiso al responder conserva la llamada entrante para reintentar o
  rechazar, sin capturar medios automáticamente.
- Varios clics durante el permiso de cámara podían adquirir varias pistas.
  Se serializa la operación; las pistas tardías o fallidas se detienen.
- Un fallo de `replaceTrack(null)` podía dejar la cámara capturando.
  Ahora la pista se detiene antes de esperar a WebRTC.
- Una respuesta de negociación anterior a `InitialSetup` podía quedar bloqueada
  detrás de la propia oferta pendiente. Ahora se procesa la respuesta en cola.
  Las renegociaciones solicitadas durante una oferta también se conservan.
- Heartbeat y envío de señales consumían el buffer entrante sin devolverlo.
  La autorización ya no drena señales: solo lo hacen las respuestas de estado,
  apertura o aceptación que las entregan al propietario.
- Una segunda llamada entrante se ignoraba mientras había otra activa.
  Se rechaza sin reemplazar la llamada vigente y conservando su tipo de vídeo.
- Android descartaba todas las llamadas con `is_video=false`. Se conserva el
  tipo antes de reiniciar el estado. En web también se recuerda el vídeo usado
  al activar la cámara durante una llamada inicialmente de voz.
- Al pasar Android a segundo plano, la parada de cámara podía perderse si
  `connect()` estaba ejecutándose antes de publicar `mediaReady`. Se encola la
  parada detrás de la conexión y el estado de captura es visible entre hilos.
- Las ventanas enlazadas WebView2 podían pedir permisos privilegiados desde el
  mismo dominio. Solo la ventana principal de `/app/` puede solicitarlos.
- Se acota la entrada SDP: tipos de medio, canales de códec y saltos de línea
  en candidatos ICE. No se deshabilitan protecciones del navegador.
- Se eliminó una importación vacía mantenida solo para satisfacer un test.
  Se recuperó un recorte comprobable del contrato compartido y se endurecieron
  los anclajes de FO/FP/FQ/FR frente a coincidencias ambiguas.

Las nuevas pruebas reprodujeron ocho fallos antes de las primeras correcciones.
La prueba sintética ampliada reprodujo además el bloqueo de negociación.

## Verificación

- Vitest configurado: **5.839 tests, 292 archivos**, sin fallos.
- `pnpm -r typecheck`, build PWA/web, validación de assets y paridad TDLib.
- Interoperabilidad sintética Edge ↔ NTgCalls 13.0.0: caller/callee, voz/vídeo,
  audio/vídeo bidireccional, mute/unmute, cámara on/off/reactivación, llegada de
  nuevos frames después de activar cámara y liberación de pistas al colgar.
- Android `testDebugUnitTest`: **577 tests**; incluye dos nuevas regresiones
  de la petición `DiscardCall`. No son llamadas reales ni pruebas físicas.
- Windows Release: compilación sin errores ni avisos mediante el SDK local
  `.tools/dotnet8/dotnet.exe`; **43 comprobaciones de política**.
- WebView2 real con gateway simulado y perfil aislado: **13 comprobaciones**,
  sin autenticación, sin llamar a Telegram y sin permisos de captura concedidos.

## Límites de la auditoría

La suite configurada sigue excluyendo **83** auditorías históricas que importan
fuentes C# retiradas. El inventario permanece explícito y no se añadieron
exclusiones. Los contratos compartidos nuevos no demuestran equivalencia
individual con todas esas auditorías; esa migración de cobertura queda pendiente.
Otros tests históricos siguen siendo comprobaciones de contenido/posición,
no sustituyen pruebas de comportamiento.

No se han verificado llamadas entre cuentas reales, hardware Android, rotación,
Bluetooth, redes NAT/TURN restrictivas, interoperabilidad oficial ni llamadas
reales dentro de WebView2. El smoke Windows usa respuestas simuladas, no una
sesión real. Los APK/AAB necesitan una nueva validación y publicación explícita
para incorporar estas correcciones; la PWA y el gateway ya se actualizaron según
el registro de despliegue enlazado.
