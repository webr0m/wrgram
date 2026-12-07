# Despliegue posterior a la auditoría · 7 de diciembre de 2026 (UTC)

## Código y verificaciones previas

- Commit principal: `9573a57`; ajuste del instalador: `6740981`.
  Ambos enviados a `origin/main`.
- Suite configurada: **5.845 tests verdes, 293 archivos**, incluidas seis
  regresiones del instalador. Permanecen 83 auditorías históricas excluidas.
- Typecheck, build web, validación de assets públicos y dry-run de Wrangler
  correctos; comprobación remota de TypeScript de producción correcta.
- Android y Windows conservan los resultados y límites de la
  [auditoría](audit-changes-2026-12-06.md). No se regeneraron paquetes firmados,
  no se publicó en Google Play ni se distribuyó un nuevo binario Windows.

## Gateway

- Release aplicada: `.deploy-calls-20261207015742`.
- Se creó respaldo; health local HTTP 200 y hashes de los cinco archivos
  preparados verificados tras el reinicio. No se borraron sesiones.
- El cambio efectivo es `apps/api/src/telegram/web-calls.ts`, SHA-256
  `8f3fecda70d9c6f38532820bd3d2d89d4ff88fde86161d8d021bc8ad18a7e14a`.
  Los otros cuatro archivos mantienen los hashes del despliegue anterior.
- El primer intento falló por resolución de tipos TDLib desde un config
  temporal y revirtió los archivos. Se verificaron el hash anterior y health
  200 antes de corregir el instalador y reintentar.
- La actualización exige el hash exacto del motor revisado, comprueba cambios
  concurrentes y no duplica métodos RPC de una integración ya existente.

## PWA y Worker

- Dominio: `https://wrgram.webrom.cc/app/`.
- Worker `wrgram`: `5ee954a0-2d55-43f5-9f72-d4185709e235`.
- PWA `1.0.0-beta41`, build `c6f755f3c34b6e50`,
  entry `index-C54bLGqe.js`.
- Verificación pública a las `2026-12-07T01:58:51Z`: `/api/health` HTTP 200,
  363 métodos; `/app/`, versión, JS principal, service worker y privacidad
  respondieron HTTP 200 con bytes idénticos a los assets locales.

| Asset | SHA-256 verificado |
|---|---|
| `/app/` | `c6f755f3c34b6e502a4839c6edf02c086280a6008ba5fd57bc575123487371e2` |
| JS principal | `19ccf97d0e90d709582cd4ba603ca34e6062b639723ef63c4d21da61164ef98d` |
| `/app/sw.js` | `5f132624f3b7ee31579898cc6a11a4c2a8627230b8dcecbd35d76eb2413517e0` |

La CSP sigue activa. `Permissions-Policy` permite solicitar cámara/micrófono
solo al propio origen de la app; privacidad los deniega. Esto no concede
automáticamente permisos ni demuestra que funcione una llamada.

## Pendiente

No se hicieron llamadas reales entre cuentas ni pruebas físicas de cámara,
micrófono, Android o llamadas dentro de WebView2 durante este despliegue.
La comprobación HTTP y los hashes no sustituyen esas pruebas.
