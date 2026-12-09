# WRIA: solicitud de acceso autorizado a modelos gratuitos de OpenCode

Estado al 9 de diciembre de 2026: **solicitud enviada; respuesta y autorización pendientes; sin acceso de inferencia habilitado**.

Enviada por petición del responsable desde `ridrogo@gmail.com` a `help@anoma.ly`, con el asunto y cuerpo indicados abajo, sin adjuntos. Gmail confirmó «Mensaje enviado». El envío no equivale a autorización ni confirma su recepción o lectura por OpenCode.

## Bloqueos verificados

1. La [API de inferencia](https://opencode.ai/docs/console/api/inference/#authentication) indica que los modelos gratuitos de chat solo están disponibles dentro de OpenCode; otros clientes reciben `403`, incluso con API key.
2. Las [condiciones del servicio](https://opencode.ai/legal/terms-of-service#are-there-restrictions-in-how-i-can-use-the-services), punto 14, requieren autorización escrita para poner el servicio o una cuenta a disposición de terceros. También limitan el uso a fines internos en el apartado anterior.
3. El [SDK oficial](https://opencode.ai/docs/build/sdk/) permite integrar el software; su licencia no amplía los permisos del servicio alojado. Usarlo en un backend compartido no resuelve por sí solo los puntos anteriores.

No se han hecho solicitudes de inferencia, usado credenciales de esta sesión, suplantado cabeceras del cliente, cambiado a un plan de pago ni habilitado un proxy a la sesión de desarrollo.

## Correo enviado

Destinatario: **help@anoma.ly**, contacto publicado en las condiciones de OpenCode.

Asunto: **Written approval request: free-only OpenCode models in WRIA / WRGram**

```text
Hello OpenCode team,

I maintain WRGram, an independent Telegram client for Android and the web.
It includes WRIA, a separate, opt-in assistant for user-authored instructions.
WRIA does not automatically receive Telegram chats, contacts, credentials,
or personal notes.

We would like to offer a separate pool of OpenCode free-tier chat models
to WRGram users, selecting one eligible free model randomly per request.
Groq would remain a separate option, with no cross-provider fallback.

We understand that free-tier chat inference is restricted to OpenCode and
that your Terms require written approval to make the hosted service
available to third parties. We have not enabled this integration.

Could you confirm:

1. Whether you can approve this third-party, multi-user use in writing.
2. Whether approved access can remain free-only, with no paid model,
   subscription, credits purchase, or automatic paid fallback.
3. Which officially supported integration and authentication mechanism
   should be used, and whether each user needs their own OpenCode account.
4. Which models, quotas, concurrency limits and permitted use cases apply.
5. Which privacy disclosures, retention/training notices and attribution
   are required.

We can evaluate your official embedded SDK or another integration you
explicitly support. We will not spoof client headers, bypass restrictions,
rotate accounts to evade limits, or proxy a developer's OpenCode session.
If a model becomes paid or unavailable, the request will fail closed.

The app would label the option as models offered through WRIA, while
identifying the actual processors in its privacy policy. Please confirm
whether this presentation is acceptable.

Please let us know whether this arrangement is supported and what is
needed to obtain approved access.

Thank you,
WRGram maintainer
```

## Después de recibir respuesta

- Confirmar que la autorización cubre a usuarios de Android y web, no solo pruebas internas.
- Configurar únicamente el mecanismo que OpenCode habilite; no guardar credenciales en el cliente.
- Habilitar un catálogo revisado con precios de entrada, salida y caché expresamente gratuitos. Un precio ausente no se interpreta como cero.
- Revalidar elegibilidad antes de cada consulta, elegir un modelo al azar y fallar si no hay modelos gratuitos autorizados. Sin reintentos para evadir cuotas ni respaldo a Groq.
- Separar consentimiento e historial, aplicar autenticación y límites por usuario y validar que no se exponga el host OpenCode, sus herramientas o archivos.
- Probar inferencia real y actualizar la política antes de habilitarlo para usuarios. No considerar un test simulado como prueba de acceso real.

Si OpenCode no concede ese acceso gratuito, no hay una implementación que cumpla el requisito original con ese servicio. Cambiar a otra API o alojar modelos abiertos sería una alternativa distinta que debe aprobar el responsable de WRGram.
