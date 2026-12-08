# WRGram beta44 · permisos de envío y temas cerrados

Android `1.0.0-beta44`, código **72**, paquete `cc.webrom.wrgram`.
Windows `1.0.0-beta44`, autocontenido `win-x64`, requiere WebView2 Runtime.

## Alcance y validación

- Los canales publican solo cuando Telegram confirma el permiso correspondiente.
  Los temas cerrados permiten responder únicamente a su creador o a una cuenta
  con `can_manage_topics`.
- El compositor bloquea escritura, pegado y envío cuando no hay permiso; el
  gateway vuelve a comprobar permisos antes de cada escritura protegida.
- La PWA expone los ajustes de notificaciones por tipo de chat usando el
  transporte existente de Telegram.
- Vitest: **5.884 pruebas / 299 archivos**, sin exclusiones nuevas.
- Typecheck del monorepo y auditoría de paridad: correctos (**363 RPC**).
- Android: pruebas unitarias, `lintRelease`, APK firmado, alineación de 16 KB,
  biblioteca nativa y verificaciones locales del bundle correctas. Certificado
  SHA-256: `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`.
- Windows: **43** checks de política, **11** tests del puente y **13** checks
  de smoke WebView2. Sin firma Authenticode.
- Wrangler dry-run, build público y comprobación de paridad correctos.

## Despliegue verificado · 8 de diciembre de 2026

- Gateway: `.deploy-beta44-20261208214409`, desde el commit
  `5a39b35196e23b4576a3115e6b5ba10d96f0c915`. Se actualizaron `tdlib.ts`,
  `web-operations.ts`, `web-catalog.ts`, `packages/telegram/src/index.ts` y el
  nuevo `forum-topic-access.ts`, tras guardar una copia anterior por archivo.
  TypeScript remoto, cinco hashes posteriores al reinicio y salud HTTP 200
  correctos. No se modificó ni eliminó el almacenamiento de sesiones.
- PWA: https://wrgram.webrom.cc/app/
- Cloudflare Worker: `21da3c6a-38a1-4a05-a9f7-918208523420`.
- Build `2616a6b8594bb771`, entrada `index-DDfU7GLD.js`. HTML, versión, JS,
  service worker y política Android devuelven HTTP 200 y coinciden por SHA-256
  con el build local. `/api/health`: HTTP 200, Telegram RPC, 363 métodos.

## Distribución

- Commit publicado: `5a39b35196e23b4576a3115e6b5ba10d96f0c915`.
- [GitHub prerelease v1.0.0-beta44](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta44),
  publicada a las `2026-12-08T21:45:35Z`.
- Los tres assets públicos son APK, EXE y checksums. Los hashes SHA-256 de
  GitHub coinciden con los archivos locales:

| Archivo | Bytes | SHA-256 |
|---|---:|---|
| `WRGram-1.0.0-beta44.apk` | 182.494.600 | `156d31842efb2dab50bcf060266b8c715dd5983342b3576194513e7a3a791ab6` |
| `WRGram.Desktop-1.0.0-beta44-win-x64.exe` | 72.045.837 | `6d19dc5dae760629319e623c0d40f0b4fbde79e208ad9e9c6b35cad7de5bb674` |
| `SHA256SUMS-beta44.txt` | 198 | `ccf52bcfefb753918be797cb416ec4bf6c0978ae7e70a6314fd89e46e3fae8cc` |

**Google Play se excluye expresamente:** no se subió ningún AAB ni mapa R8,
no se creó una release de Play y no se modificó el envío beta42/70 existente.
Los artefactos beta43 se conservan.

## Límites

Las pruebas de permisos usan datos sintéticos. No se verificaron con cuentas
reales canales, restricciones de membresía o temas cerrados de terceros ni se
certificó el comportamiento en todos los dispositivos físicos. Persisten los
límites anteriores para llamadas reales, Bluetooth y NAT/TURN.
