# Corte web: punto de reanudación de producción

Medido el 25-11-2026. El propietario aprobó `tg-wrgram.webrom.cc` y después
autorizó cargar los secretos, publicar y hacer el commit del corte, sin push.

## Estado comprobado

- MiniPC: API escuchando solo en `127.0.0.1:8788`; tarea
  `wrgram-web-api` en ejecución; `/v1/telegram/status` devuelve
  `200 {"enabled":true}`.
- Su entorno tiene `WRGRAM_WEB_ORIGIN=https://wrgram.webrom.cc`,
  cookies seguras, proxy de confianza y persistencia habilitados,
  con clave de base configurada. No copiar valores secretos al repositorio.
- Servicio `Cloudflared` automático y en ejecución, con
  `C:\ProgramData\wrgram-cloudflared\config.yml`.
  La configuración usa `credentials-file`, reenvía exclusivamente
  `tg-wrgram.webrom.cc` a `http://127.0.0.1:8788` y termina en
  `http_status:404`. Se conservó copia previa del config, se validó el
  ingress y se reinició solo `Cloudflared`. La regla del nuevo hostname
  apunta a la API; un hostname ajeno cae en la regla 404.
- DNS publicado después de configurar Access: CNAME proxied de
  `tg-wrgram.webrom.cc` al túnel existente
  `e99c86de-29e1-423b-8580-335a6bb4adce.cfargotunnel.com`.
  El resolver `1.1.1.1` devuelve direcciones de Cloudflare.
- Aplicación Access `wrgram-tg`, destino `tg-wrgram.webrom.cc`,
  política `wrgram-worker-tg-service` de tipo **Service Auth** con
  una única regla que incluye solo `wrgram-worker-tg-20261125`.
- Nuevo token con duración de un año; credenciales capturadas sin
  imprimir sus valores en un archivo de `.private/`, ignorado por Git,
  con ACL restringida al usuario actual y SYSTEM. El token previo
  `wrgram-worker-tg` no se rotó ni se borró.
- Prueba real HTTPS con validación TLS normal:
  `GET /v1/telegram/status` con el nuevo token devuelve
  `200 {"enabled":true}`; sin token devuelve `403`.
  No se creó sesión TDLib ni se inició sesión en Telegram.
- Secretos `TG_TUNNEL_URL`, `CF_ACCESS_CLIENT_ID` y
  `CF_ACCESS_CLIENT_SECRET` cargados en `wrgram`, comprobados por nombre
  con `wrangler secret list`, sin leer ni mostrar valores remotos.
- La comparación SHA-256 de los 16 archivos de ejecución de `apps/api/src`
  y `packages/telegram/src` coincide entre este árbol y el miniPC.
  Solo faltaban dos controles de origen en `routes.ts`: se guardó copia
  previa, se sincronizaron con comprobación de hash y se relanzó la API
  mediante su wrapper existente. El directorio y la clave TDLib no se tocaron.
- Configuración realizada en la pestaña de Chrome del propietario mediante
  accesibilidad de Windows; no se copiaron cookies del navegador ni se
  habilitó depuración remota.

## Corrección y validación local

El panel de información de `App.tsx` usaba `web` sin declararlo en su
componente. Se declara junto a `desktop`, conservando el texto diferenciado
para web y nativo. `webScope.test.ts` comprueba ambos alcances.

- `pnpm check`: tipos correctos, 179 archivos y 2878 pruebas aprobados,
  build público correcto.
- `wrangler deploy --dry-run --outdir .wrangler/dry-run`: correcto;
  validación posterior de 36 archivos sin las credenciales locales conocidas.
- `.tools/web-rpc.mjs`: 11 métodos servidos, 7 exclusivos del host,
  307 invocados todavía fuera del corte.
- La primera comprobación en producción detectó que Access añadía
  `CF_Authorization` a las respuestas y el proxy la transmitía.
  El Worker ahora elimina exclusivamente esa cookie de máquina,
  sin dividir cookies por comas ni perder `wrgram_tg`.
  Una prueba roja antes de la corrección, y verde después, cubre la cookie
  de sesión junto a dos cookies Access, distintas mayúsculas y `Expires`.
  No se cambió la configuración global de la organización Access.

## Decisiones y pasos pendientes

1. **Hostname decidido y comprobado.** Se aprobó `tg-wrgram.webrom.cc`,
   cubierto por Universal SSL de `webrom.cc`; no se compraron certificados
   ni se desactivó la validación TLS. El nombre original de segundo nivel
   `tg.wrgram.webrom.cc` no se publicó.
2. **Access y DNS completados**, con pruebas positiva y negativa de acceso.
3. **Secretos cargados con autorización**, incluida la URL nueva
   `https://tg-wrgram.webrom.cc`. Ningún valor de Client ID o Client Secret
   aparece en los 36 artefactos revisados de web y dry-run.
4. **Publicación autorizada.** Verificar por separado salud del Worker
   y conectividad real del gateway. `telegram: "rpc"` solo indica
   configuración, no demuestra que el túnel esté accesible.
5. El propietario realiza el login en `/app/`; no introducir teléfono,
   código ni contraseña en el chat ni enviar mensajes de prueba sin permiso.
6. Commit del corte aprobado, sin push. El CTA de la landing permanece
   en `/demo/`; no se aprobó moverlo a `/app/`.

## Resultado publicado

- Worker final: `e05c20e3-7e72-4ba7-8e64-72cbf5a98927`,
  desplegado en `wrgram.webrom.cc` tras `pnpm check`, dry-run y escaneo público.
- Salud: 200, `telegram:"rpc"`, `methods:11`.
- Gateway a través del Worker: 200, `enabled:true`.
- GET de sesión sin cookie: 200, `active:false`; SSE sin cookie: 401.
- RPC sin Origin y con origen ajeno: 403; RPC con
  `Origin: https://wrgram.webrom.cc` pero sin sesión: 401.
  Las tres respuestas no emiten ninguna cookie; el token Access
  ya no llega al navegador.
- `/app/` coincide byte a byte con el HTML compilado y sus tres assets
  de arranque devuelven 200 sin fallback HTML.
- `/demo/`: 200 y `noindex, nofollow`.
- Política Android: idéntica byte a byte al archivo local, SHA-256
  `fc5e36617151d45c8525d136bb4d07f97632feee87be842c5c01c12fd0ccc9d2`.
- Se abrió `/app/` en Chrome para que el propietario haga el login.
  El agente no introdujo teléfono, código ni contraseña ni envió mensajes.

Referencias: [cobertura de Universal SSL](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/),
[Service Tokens y Service Auth](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/).
