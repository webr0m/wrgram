# Llamadas WebRTC y Android · validación y despliegue · 6 de diciembre de 2026

## Estado

**Auditoría local posterior:** véase
[`audit-changes-2026-12-06.md`](audit-changes-2026-12-06.md).
La suite configurada pasa 5.839 tests en 292 archivos; mantiene 83 auditorías
históricas excluidas y no se afirma haber migrado toda su cobertura.
Las correcciones posteriores de llamadas y cámara se desplegaron en la PWA y
el gateway: véase [`deployment-web-calls-2026-12-07.md`](deployment-web-calls-2026-12-07.md).
No se incorporaron a los APK/AAB firmados de este registro ni se distribuyó
un nuevo binario Windows.

El despliegue registrado a continuación es anterior a esas correcciones.
Las llamadas de voz/vídeo están implementadas en la PWA beta41; `call.open`
negocia con Telegram y el motor WebRTC mediante el gateway. La implementación
Android está compilada como beta41 (código 69). La PWA y el
gateway se desplegaron después de pasar la interoperabilidad local Edge ↔
NTgCalls. No se subió el AAB/APK a Google Play.

## Despliegue

- Cloudflare Worker `wrgram`, versión
  `1feaa5f9-5d1f-4313-8143-be993cdda64d`, 100 % del tráfico.
- `GET https://wrgram.webrom.cc/api/health`: HTTP 200,
  `{"status":"ok","service":"wrgram-edge","version":"0.1.0","telegram":"rpc","methods":363}`.
- `GET /app/version.json`: HTTP 200, `1.0.0-beta41`,
  build `c5a1ad2047f46105`, entry `index-CU09qbP-.js`.
- SHA-256 de los assets leídos en producción:
  `/app/` `c5a1ad2047f46105abe78cb25b2a074f3490648ba7ff2b99d386500e6463dbfc`,
  JS principal `77cc50309532067cbd24293a510aff62b3d35fdb77b986a08bcb2be19d213d65`,
  política `/android/privacy/`
  `c2fadd6c36edb3bdf8024bef400f47f3b75e3a915a051f0f76e728ae83dbb60a`.
- `/app/` sirve HTTP 200 con CSP y `Permissions-Policy` de cámara/micrófono
  limitadas a `self`; no se relajaron las cabeceras generales del sitio.
- La política pública `/android/privacy/` está en beta41 y describe los
  permisos y el transporte de llamadas.
- Gateway miniPC: release local `.deploy-calls-20261206211940`; respaldo
  creado antes de la copia. Los cinco archivos remotos se cotejaron por SHA-256:

| Archivo | SHA-256 instalado |
|---|---|
| `apps/api/src/telegram/tdlib.ts` | `802417d97e036cb537a2e16ec50ee80495ec16b939cf375dd583ae54bce0a5e6` |
| `apps/api/src/telegram/rpc.ts` | `1e3735748497d7621bc95b69d656d4485c5ee013627fa7db21049ef32dfebdb2` |
| `apps/api/src/telegram/routes.ts` | `aff1727ec7bb7c1e8d448a0283ae1eeb99855c08d9cfa568cbb57982cc76a373` |
| `packages/telegram/src/web-protocol.ts` | `942387959195aa8847955fb5555c6303ca5d4775fa26384230ba9fa806d8cb86` |
| `apps/api/src/telegram/web-calls.ts` | `07ce559d27aa07292c29cb6f2360a78e4a96fb692841cb9eeb935e09d8886210` |

El API del miniPC respondió health 200 después del reinicio. No se borraron
sesiones de usuarios. Las operaciones de RPC ligadas a una cuenta no se
probaron con credenciales reales; los intentos sin el origen/token exigidos
fueron rechazados antes de operar sobre Telegram.

## Interoperabilidad

`node scripts/test-call-interop.mjs` terminó con código 0 y cuatro casos PASS:

1. navegador caller ↔ NTgCalls, audio bidireccional;
2. navegador caller ↔ NTgCalls, audio/vídeo bidireccional;
3. navegador callee ↔ NTgCalls, audio bidireccional;
4. navegador callee ↔ NTgCalls, audio/vídeo bidireccional.

En cada escenario se probó mute y colgar, comprobando que se detienen todas
las pistas del navegador. La prueba usa Edge headless, audio y canvas sintéticos
y un proceso NTgCalls local; no es una llamada entre cuentas de Telegram ni
prueba una red externa.

## Android beta41

Los detalles de AAB/APK, hashes, firma, pruebas y límites están en
[`artifacts/android/BETA-1.0.0-beta41.md`](../artifacts/android/BETA-1.0.0-beta41.md).
En resumen: 575 pruebas JUnit unitarias, 3 instrumentadas en Android 16,
207 pruebas Vitest seleccionadas y 11 typechecks pasaron. Las instrumentadas
ejercitan por separado la captura y liberación de cámara del emulador, la carga
del motor NTgCalls y el diseño de controles; no simulan una llamada real.

En la compilación firmada histórica, la suite Vitest registró 187 archivos fallidos y 501 aserciones
fallidas frente a 5.241 correctas, con numerosas comprobaciones históricas
atadas a renglones y archivos anteriores. La compilación firmada se hizo con
`-SkipLegacySuite`; no se afirma que la suite general haya pasado.

## Smoke público y límites

Edge abrió `https://wrgram.webrom.cc/app/`, mostró el formulario QR/inicio de
sesión, confirmó contexto seguro y permisos de cámara/micrófono en estado
`prompt`; cero errores de consola y cero solicitudes fallidas. No se inició
sesión por Telegram, no se concedieron permisos y no se llamó a ningún
contacto. El acceso autenticado anterior recibió HTTP 429; no se reintentó
para eludir ese límite.

Quedan sin verificar: llamadas reales entre cuentas, cámara y micrófono
físicos, Bluetooth, rotación física, TURN/NAT restrictivo y la operación
dentro de WebView2 durante una llamada real. La interfaz desktop usa la PWA
compartida dentro de WebView2 y no abre un navegador externo. Android tampoco
se ha distribuido por Play.

El trabajo se incorporó a `main` y se subió al remoto. Las verificaciones posteriores y las
limitaciones de cobertura quedan registradas en la auditoría local enlazada arriba.
