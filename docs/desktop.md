# WRGram para Windows: contenedor PWA

El escritorio usa WPF y WebView2 para abrir **https://wrgram.webrom.cc/app/**
dentro de la misma aplicación. Chats, autenticación y multimedia usan el
cliente web y su gateway TDLib; el ejecutable ya no ejecuta WTelegramClient
ni transporta las credenciales de aplicación de Telegram.

Existe un segundo camino hacia Windows que no pasa por este ejecutable: empaquetar
la PWA con PWABuilder y submitirla al Microsoft Store. Está preparado en el árbol
y documentado en [microsoft-store.md](microsoft-store.md); este contenedor no se
retira y sigue siendo la vía publicada.

La interfaz se actualiza con la PWA publicada, no con una copia local de
`apps/mobile-ui/dist`. Los cambios nativos del contenedor siguen necesitando
otro ejecutable. **La paridad es con la web disponible, no con todas las
funciones de Telegram oficial ni con las funciones exclusivas de Android.**

## Requisitos y uso

- Windows 10/11 x64 y WebView2 Runtime actualizado.
- Conexión al sitio y al gateway. El primer acceso requiere Internet.
- Para compilar: .NET 8 SDK. Se prefiere `.tools/dotnet8/dotnet.exe` si existe.
- Para pruebas JS y el cliente compilado de prueba: Node y las dependencias del workspace.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/desktop.ps1 -Task check
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/desktop.ps1 -Task run
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/desktop.ps1 -Task publish
```

`check` compila Release y ejecuta las pruebas de política y puente nativo.
`publish` añade la generación local de un ejecutable autocontenido:

`artifacts/desktop/pwa-win-x64/WRGram.Desktop.exe`

**No publica en Internet.** El ejecutable anterior en `artifacts/desktop/win-x64`
no se reemplaza. `WRGram-Desktop.cmd` sigue sirviendo como lanzador.

## Prueba real del motor WebView2, sin cuenta

```powershell
# Primero generar el cliente usado por la prueba:
npm.cmd exec --yes --package=pnpm@12.18.0 -- pnpm build
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/desktop.ps1 -Task smoke
```

Abre la ventana WPF real con un perfil temporal aislado y el bundle compilado.
Un gateway simulado intercepta las peticiones solo de ese WebView. Verifica
QR sintético, sesión HttpOnly, recarga, puente Windows, políticas HTTP,
recuperación tras 503 y ventanas internas sin privilegios.

No autentica cuentas ni hace llamadas. La opción explícita
`WRGRAM_SMOKE_LIVE=1` prueba contra producción y puede fallar por límites
de sesiones/HTTP 429; no debe repetirse para eludirlos.

## Integraciones y seguridad

- La PWA instala su puerto HTTP `WRGramNative`; .NET no lo sustituye.
- El puente separado `window.wrgramDesktop` solo ofrece `info()`,
  `minimize()` y `restore()`, con respuestas, errores, tiempo límite y limpieza.
- El host valida esquema HTTPS, dominio, puerto, ruta y canal del mensaje.
  No expone ejecución de scripts, objetos .NET, rutas del disco ni archivos
  completos en base64.
- Cámara, micrófono, ubicación, notificaciones y lectura del portapapeles
  requieren consentimiento. No se conceden automáticamente; Windows y la
  política del sitio también pueden denegarlos.
- El selector `<input type=file>` usa la integración del motor. Las descargas
  admitidas usan un diálogo Guardar como y el gestor de descargas, sin
  cargar documentos completos en RAM mediante el puente.
- Los enlaces y documentos se abren en ventanas internas propiedad de la
  aplicación, sin puente nativo ni host objects. No se lanza un navegador externo.
- Las notificaciones dependen del soporte y permisos de WebView2/Web Push.
  No se promete entrega con la aplicación cerrada.
- Una caída de navegación/HTTP 503 ofrece reintento; no borra sesiones.

## Sesión y migración

El perfil actual se guarda en `%LOCALAPPDATA%\WRGram\WebView2-PWA`.
La cookie identifica una sesión que TDLib mantiene en el servidor, como en
el resto del cliente web. El servidor procesa el historial; esto **no**
es el modelo de conexión local directa del antiguo escritorio MTProto.

La sesión antigua de `%APPDATA%\WRGram` y el perfil anterior
`%LOCALAPPDATA%\WRGram\WebView2` no se borran ni se copian automáticamente.
Se necesita vincular la cuenta una vez en la PWA. `-Task data` abre el
perfil nuevo; `-Task configure` explica que ya no hace falta api_id/api_hash.
No compartas estas carpetas ni introduzcas códigos o contraseñas en el chat.

## Límites conocidos

**Las llamadas web ya están implementadas de extremo a extremo en beta41.**
La PWA usa WebRTC y señalización Telegram `13.0.0`, con aceptación,
micrófono/cámara, silencio, colgado y liberación de captura. Windows abre la
misma PWA en WebView2; no lanza un navegador externo. La interoperabilidad
local pasó con Edge y NTgCalls en voz y vídeo, en ambos sentidos, con medios
sintéticos. Esto no sustituye una llamada entre cuentas reales ni prueba
cámara/micrófono físicos, WebView2 en una llamada real, Bluetooth, NAT
restrictivo o TURN en redes de producción. La web entrega material de llamada
al gateway WRGram, y recibir llamadas requiere que la aplicación esté abierta.

La prueba de acceso real de la auditoría recibió HTTP 429 y no se repitió para
eludir el límite. El smoke público posterior llegó a la pantalla de inicio de
sesión, pero no autenticó una cuenta. No se certifican login completo, cámara
física, micrófono físico, notificaciones del sistema ni una transferencia real
de varios GB en esta entrega.

Las pruebas históricas que inspeccionan los fuentes MTProto eliminados
siguen necesitando migración; no deben confundirse con las nuevas pruebas
del contenedor. Detalle en [la auditoría](desktop-pwa-audit-2026-12-06.md).
