# WRGram

**Tu espacio, conectado.** Cliente no oficial de Telegram para Android, web/PWA
y Windows, con interfaz React compartida y complementos con permisos explícitos.

## Estado actual · 25 de diciembre de 2026

- **Versión actual: `1.0.0-beta51` / código Android `79`.**
  Código integrado, Android firmado y web/backend desplegados. Animaciones
  con presupuesto compartido y selector visual de WR IA.
  [Descargas Android y Windows](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta51).
  [Ficha y estado de despliegue](docs/release-beta51.md).
- **Google Play:** **beta50/código78 disponible para verificadores** en
  **Prueba cerrada - Alpha**, reemplazando la release rota **60**; fallback si
  se detiene: **beta48/código76**. El fallo de inicio release **R8** está
  corregido. No es un lanzamiento en Producción.
  [Estado](docs/android-play.md) · [release correctiva beta50](docs/release-beta50.md).
- **Anuncios:** el SDK de Google Mobile Ads y User Messaging Platform entran integrados y
  probados en el emulador —banner, intersticial y recompensado, siempre detrás del
  consentimiento—. **Nada empaquetado ni publicado**: la ficha y la política pública se
  mueven con el paquete versionado, y antes de firmar hace falta crear en AdMob el
  formulario de consentimiento que al App ID todavía no le existe.
- **Android:** TDLib/JNI nativo y recursos locales, sin cargar una web remota.
  `minSdk 26`, `targetSdk 36`, `compileSdk 37`; cuatro ABI y bibliotecas
  empaquetadas sin símbolos, con verificación de alineación de 16 KB.
- **Web/PWA:** cliente compartido en [wrgram.webrom.cc/app/](https://wrgram.webrom.cc/app/),
  con gateway Node/TDLib para sesiones y operaciones de Telegram. La landing
  está en `/` y la demo sintética separada en `/demo/`. Beta51 verificada;
  PWA build `33ea76a50ad8d068`, backend y Worker saludables.
- **Windows:** contenedor WPF/WebView2 de la PWA. Ya **no** usa WTelegramClient
  ni incluye un cliente MTProto .NET independiente. Su paridad es con la web,
  no con las funciones exclusivas de Android.
- **WR IA:** conjunto gratuito Cloudflare Workers AI/Groq, con consentimiento
  y límites; no adjunta chats automáticamente ni cambia de proveedor al fallar.
  Qoder permanece para uso personal local, deshabilitado públicamente.
  La opción OpenCode no tiene generación externa habilitada.
- **iOS:** no hay una aplicación disponible.

## Novedades integradas

### TDLib y auditoría funcional

- Android fija el build TGX `5bf7455f88c4`, con fuente TDLib
  `13dc0eb1222c` y **OpenSSL 3.5.10**. Java y bibliotecas de las cuatro ABI
  pertenecen al mismo build y se verifican por SHA-256.
- Adaptación de historias (`PostStory`) y paginación/filtros de foros
  (`GetForumTopics`), conservando los valores por defecto anteriores.
- Nuevos avisos para invitaciones de bots y ofertas on-chain de regalos.
  Los widgets muestran caption y aviso: **no ejecutan HTML ni consultas remotas**.
- Corregida la fecha de acuñación de regalos (`mintDate`), conservando el
  contrato de la interfaz y la compatibilidad con el esquema Node anterior.
- Citas expandibles con bloques, formato, enlaces y contenido anidado,
  sin aplanarlo a texto. Profundidad limitada y aviso de contenido parcial.
- Estados on-chain cancelado, rechazado, en transferencia y completado
  diferenciados; IDs de mensajes conservados como cadenas.
- QR de acceso codificado fuera del hilo UI, con caché y descarte de resultados
  obsoletos. Consultas y solicitudes de accesos directos Mini Apps en worker.
- Herramientas de strip Windows autocontenidas, incluyendo su DLL fijada por
  hash: no requieren que otro NDK suministre dependencias por PATH.

La auditoría posterior reprodujo los fallos antes de corregirlos y añadió
**24 pruebas de regresión**. Resultado de esa auditoría: **6.001 Vitest /
315 archivos**, **605 pruebas JVM / 77 suites**, 11 typechecks, builds
web/PWA y pruebas/lint/debug Android correctos.
[Informe y límites](docs/audit-tdlib-2026-12-09.md).

La release beta49 añade la comprobación de versiones entre componentes:
**6.002 Vitest / 316 archivos**, **605 JVM**, 11 typechecks, CI completa y
artefactos firmados correctos. Windows pasó además 43 comprobaciones de
política y 13 pruebas reales de WebView2 con un gateway sintético.

### Dependencias y mantenimiento

- **TypeScript 7.0.2**, manteniendo la API AST de TypeScript 5.9.3 aislada
  mediante `ts-ast-api` para las auditorías de código.
- **AGP 9.5.3**, **Gradle 9.9.3**, Android API 37 para compilación y
  **NTgCalls 3.0.7**, sin elevar `targetSdk` ni cambiar el NDK/runtime fijado.
- Biometric 1.4.0, Fragment 1.9.1, Annotation 1.11.0, ZXing 3.5.4,
  JSON 20260814 y WebView2 1.0.4370.26.
- **Google Mobile Ads 25.6.0** y **User Messaging Platform 4.0.0**, con el permiso
  `AD_ID` declarado. Los cuatro identificadores de anuncio son valores públicos de
  cliente y viven en `apps/mobile/android/app/build.gradle`, de donde salen el
  marcador del manifiesto y las constantes `BuildConfig`.
- Actualizaciones npm y Actions fijadas en los manifests/lockfiles.
  Node y los tipos TDLib precompilados se mantienen emparejados.
- Dependabot semanal y propuestas TDLib mediante **PR en borrador**.
  CI comprueba instalación congelada, credenciales, bibliotecas nativas,
  tipos, pruebas, builds, Android y Windows. **Sin autofusión ni publicación
  automática en Play.**

[Política de mantenimiento](docs/dependency-maintenance.md).

### Funciones de la aplicación

- Cuentas y sesiones, teléfono/código/2FA y QR; bloqueo local y protección
  de conversaciones privadas. El acceso no exige declarar fecha de nacimiento.
- Chats, grupos, canales, foros, carpetas y pestañas personalizables;
  historial, búsqueda, respuestas y citas, edición, reenvíos, reacciones,
  programados y recibos de lectura donde Telegram los aporte.
- Fotos, vídeo, audio, documentos, álbumes, stickers/TGS, GIF, encuestas,
  ubicaciones, contactos y listas; progreso real de descargas y reintentos.
  En Android, las imágenes que exceden el límite de foto se envían como archivos.
- Administración de comunidades, invitaciones y permisos de publicación;
  bots, Mini Apps aisladas, historias, Stars/Premium y Telegram Business,
  sujetos al soporte de cada plataforma y a los permisos de Telegram.
- Voz y vídeo 1:1 en Android y web, con permisos de micrófono/cámara,
  liberación de captura y protección frente a resultados tardíos.
- Notas cifradas Android de WR IA y propuestas confirmadas sobre la interfaz
  actual; temas, fondos, traducción y ajustes por plataforma.
- Anuncios en Android solo con el consentimiento resuelto: banner en el índice de
  chats y encendido por la preferencia de Ajustes, intersticial con ventana de
  descanso y recompensado que abre media hora sin intersticiales. Sin consentimiento
  la pantalla queda limpia. La web no carga el SDK.

## Desarrollo y comprobaciones

Node **22.12+** (recomendado 24 LTS), **pnpm 12.18.0**.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm -r typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm deploy:check
```

Sin pnpm global en Windows:

```powershell
npm.cmd exec --yes --package=pnpm@12.18.0 -- pnpm build
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task check
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task release
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/desktop.ps1 -Task check
```

`pnpm build` genera la UI compartida y la web, comprueba el bundle público y la
paridad. `pnpm deploy` **publica** en Cloudflare; no es una previsualización.
La API Node se despliega aparte, conservando configuración y sesiones.

Las claves de firma, credenciales y sesiones no se versionan. El `api_id` y
`api_hash` de Telegram identifican la aplicación Android, no una sesión de
usuario; no se incorporan a los assets web públicos.

## Descargas y publicación

Los AAB/APK nuevos no sobrescriben betas anteriores. Firma, versiones,
hashes, mapeo R8 y estado Play se registran en las fichas de release.
El mapeo de desofuscación no se publica como descarga pública.

- [Release beta51](docs/release-beta51.md)
- [Release publicada en Play beta50](docs/release-beta50.md)
- [Release anterior beta49](docs/release-beta49.md)
- [Google Play](docs/android-play.md)
- [Compilación Android](apps/mobile/README.md)
- [Contenedor Windows](docs/desktop.md)
- [Mejoras de animaciones y selector de WR IA](docs/animated-media-and-wria-2026-12-13.md)
- [Releases GitHub](https://github.com/webr0m/wrgram/releases)

## Límites y seguridad

No se afirma paridad total con Telegram oficial ni estabilidad de Producción.
La nueva TDLib no se ha probado aún con una sesión real y las llamadas entre
dos dispositivos siguen pendientes de validación completa. Pruebas unitarias,
compilación y lint no sustituyen esas pruebas.

Los binarios TGX se destinan a Telegram X y pueden incluir cambios inestables;
fijarlos y verificarlos no los convierte en una distribución oficial.
Widgets HTML, llamadas grupales, determinados pagos y funciones exclusivas
de Android no se prometen como compatibles en todas las plataformas.
La demo `/demo/` guarda notas en localStorage sin cifrado: no usar datos sensibles.
Los anuncios no se han visto sobre un aparato físico ni con relleno real, y el
formulario de consentimiento del App ID sigue sin crearse: ninguno de los dos
estados puede afirmarse en una ficha publicada.

## Estructura y referencias

```text
apps/mobile/android/   Android nativo, TDLib/JNI y UI local
apps/mobile-ui/        Interfaz compartida y PWA
apps/web/              Landing, demo y distribución de /app/
apps/edge/             Worker, assets y APIs de borde
apps/api/              Gateway persistente Node/TDLib e IA
apps/desktop/          WPF + WebView2, contenedor de la PWA
packages/              Contratos, Telegram, IA, plugins y tokens
scripts/               Builds, validaciones y mantenimiento
docs/                  Auditorías, arquitectura y fichas de release
```

[Seguridad](docs/security.md) · [Privacidad Android](https://wrgram.webrom.cc/android/privacy/)
· [WR IA](docs/ai.md) · [Cliente web TDLib](docs/web-tdlib.md)
· [Historial de validaciones](docs/validation.md)

WRGram es independiente: no está afiliado, patrocinado ni avalado por Telegram.
Su distribución está sujeta a los [términos de la API](https://core.telegram.org/api/terms)
y a las políticas de las tiendas.
