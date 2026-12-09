# WR IA · motores independientes

## Estado y alcance

La web incluye un espacio propio para WR IA. Groq online y Ollama local conservan su configuración; Qoder global añade motores de pruebas personales locales. Cloudflare Workers AI se integra como una opción independiente con una cuota diaria compartida de Neurons. Las opciones se seleccionan manualmente y no se usan como fallback entre sí. Android usa su propio controlador y la disponibilidad depende del servicio y del consentimiento, sin incluir claves en la app. **iOS todavía no es una aplicación ejecutable.**

El asistente responde a instrucciones originales escritas en ese espacio. No recibe chats, contactos, sesiones ni mensajes seleccionados de Telegram. No debe usarse para eludir sus términos de uso de datos para IA. El aviso y el prompt de sistema son medidas de UX, no un detector fiable del origen del texto pegado manualmente.

La única herramienta prepara una **propuesta de nota personal**. Se valida con una lista cerrada y nunca se ejecutan funciones arbitrarias del modelo. La persona debe confirmar para guardar la nota en el navegador. No se inserta en un chat ni se envía a Telegram.

## Groq online: desarrollo local

1. Crea una cuenta y una clave en https://console.groq.com/keys. Revisa las cuotas del plan y evita habilitar facturación si solo quieres probar el nivel gratuito.
2. Copia `.env.example` a `.env` si todavía no existe. **No sobrescribas un `.env` existente.**
3. Configura en `.env`:

```dotenv
WRGRAM_AI_PROVIDER=groq
GROQ_API_KEY=tu_clave_privada
WRGRAM_GROQ_MODEL=openai/gpt-oss-20b
```

4. Arranca en dos terminales:

```sh
pnpm dev:api
pnpm dev
```

5. Abre WR IA en http://127.0.0.1:5173/app/. Actualiza su estado y acepta el aviso antes de enviar.

En Windows sin pnpm global, sustituye `pnpm` por `npm.cmd exec --yes --package=pnpm@12.18.0 -- pnpm`.

El script de API carga `.env` desde la raíz. Reinicia la API tras cambiar proveedor, modelo o clave. No hay cambio automático de proveedor ni escalado automático a un plan de pago. **La aplicación no puede comprobar si tu cuenta de Groq está facturando**: los controles de gasto se gestionan en Groq. «Cuota gratuita» no significa servicio ilimitado ni una garantía de coste cero de una cuenta con facturación activa.

La clave no usa prefijo `VITE_`, no se entrega al navegador y no se incluye en la compilación web. El historial de la sesión de WR IA se reenvía en cada consulta, con un máximo de 10 mensajes; se pierde al salir del panel o recargar.

## Ollama: alternativa local

Instala Ollama si no está disponible y descarga un modelo compatible con herramientas. La descarga puede ocupar varios GB; no se hace automáticamente.

```sh
ollama pull qwen3:1.7b
```

En `.env`:

```dotenv
WRGRAM_AI_PROVIDER=ollama
WRGRAM_OLLAMA_URL=http://127.0.0.1:11434
WRGRAM_AI_MODEL=qwen3:1.7b
```

Puedes elegir un modelo ya instalado mediante `WRGRAM_AI_MODEL`; debe admitir herramientas. El código no acepta nombres con `cloud` para esta opción, aunque eso no sustituye auditar una instalación personalizada de Ollama. Se usa el servidor configurado: «local» significa local al equipo que aloja la API, no necesariamente al teléfono o navegador.

No hay tarifa por petición del proveedor local, pero el hardware, consumo y alojamiento sí tienen coste. No exponemos Ollama directamente a Internet. Los modelos y sus licencias deben revisarse antes de redistribuirlos.

## Qoder global: motor alternativo

El responsable confirmó **qoder.com**, pero aclaró posteriormente que su credencial es un **PAT personal**, no una clave de cuenta de servicio. No se utilizó ni guardó la credencial compartida; se recomendó revocarla. Se usa el SDK oficial global `@qoder-ai/qoder-agent-sdk`, fijado a `1.0.61`, únicamente en Node. No se inicia sesión con la contraseña del propietario, no se reutiliza el login del escritorio y no se hace pasar un PAT personal por una cuenta de servicio.

La [vía documentada de Service Accounts](https://docs.qoder.com/account/enterprise/service-account-credits-pack) requiere una organización Teams/Enterprise creada mediante código de Cloud Marketplace y créditos dedicados. No hereda la cuota ilimitada personal. El responsable optó por un **PAT para pruebas personales**: no se compraron créditos ni se autorizó el uso multiusuario de su cuota. La autenticación personal del SDK es oficial, pero no se ha verificado que el modelo/cuota de esta cuenta cubra inferencia gratuita mediante el SDK.

1. **Revoca el PAT compartido** y crea uno nuevo en [Cuenta → Integraciones](https://qoder.com/account/integrations). Guarda el secreto solo en el backend mediante su gestor de secretos o el `.env` privado de la raíz; nunca en el chat, `VITE_*`, Android, Worker, código o capturas. No sobrescribas las otras variables del `.env`, que está ignorado por Git.

   ```dotenv
   HOST=127.0.0.1
   WRGRAM_QODER_AUTH_MODE=pat
   QODER_PERSONAL_ACCESS_TOKEN=REEMPLAZAR_LOCALMENTE_CON_EL_PAT_NUEVO
   WRGRAM_QODER_ENABLED=false
   WRGRAM_QODER_MODEL=
   ```

   En modo `pat`, el SDK usa `accessToken()` con ese secreto y **no** usa `QODER_SERVICE_ACCOUNT_KEY`, la sesión del escritorio ni otra identidad como respaldo. El modo explícito `service-account` sigue disponible si más adelante se obtiene una cuenta de servicio y autorización adecuadas.
2. La dependencia se instaló sin ejecutar scripts automáticos de dependencias. En la máquina que aloja Node, revisa y ejecuta el instalador oficial del runtime emparejado cuando sea necesario:

   ```sh
   node apps/api/node_modules/@qoder-ai/qoder-agent-sdk/scripts/postinstall.cjs
   ```

   Mantén la verificación de checksum y la edición global. No se utiliza un binario China/VPC con credenciales globales.
3. Con `QODER_PERSONAL_ACCESS_TOKEN` configurado de forma privada, consulta el ID sin enviar prompts ni generar texto:

   ```sh
   corepack pnpm --filter @wrgram/api qoder:models
   ```

   El comando devuelve `id` (el campo `value` del SDK), nombre y metadatos del catálogo, sin claves ni datos personales de la cuenta. No es una ruta pública. Funciona sin activar generación ni elegir todavía el modelo.
4. Fija `WRGRAM_QODER_MODEL` al `id` concreto y `WRGRAM_QODER_ENABLED=true` **solo si el catálogo devuelve ese modelo con `enabled=true`, `free=true` y `priceFactor=0`**. Esa bandera también permite comprobar la opción independiente `efficient`, que aplica los mismos controles de precio. Si no cumple, esa opción queda bloqueada: no basta el nombre «ilimitado» del plan. Arranca/reinicia la API con `corepack pnpm --filter @wrgram/api dev` (evita depender de un `pnpm` global en los scripts anidados). No cambies `WRGRAM_AI_PROVIDER`: Groq/Ollama siguen independientes.
5. En la interfaz elige **WRIA M4** (motor alternativo) o **WRIA eficiente**, acepta su nuevo consentimiento y escribe texto propio. Al cambiar de opción se cancelan viajes anteriores y se vacía la conversación, incluso entre dos opciones del mismo proveedor; ni historial ni consentimiento se heredan. Las notas guardadas previamente no se transmiten. La voz sigue exclusivamente en Groq: no se ofrece dictado ni propuestas de nota con Qoder.

**Bloqueo de gasto:** antes de cada inferencia, `resolveModel` solo admite el ID fijado para esa ruta, habilitado, con `isFree=true` y `priceFactor=0` en el catálogo actual. Falta de metadatos, cambios de precio, otros modelos y solicitudes auxiliares de compresión/subagentes se rechazan. Se permite el nivel `efficient` por petición expresa del responsable: Qoder determina su modelo subyacente, por lo que no se presenta como un modelo físico fijo ni como una garantía permanente de servicio ilimitado. `auto`/`ultimate`/`performance`/`lite` siguen bloqueados. No hay fallback entre M4, Efficient o Groq, ni herramientas, MCP, plugins, memoria del proyecto, persistencia de sesión o reintentos del SDK. El transporte daemon de este SDK no acepta `dontAsk`; se utiliza su modo `default` con herramientas vacías y un callback que deniega cualquier herramienta. La configuración y el directorio de trabajo se aíslan del repositorio y de las credenciales de Telegram/Groq. Los errores externos se normalizan.

Un límite de créditos «ilimitado» **no prueba una cuota gratuita**. Si la cuenta ofrece una condición sin coste que el catálogo no refleja inequívocamente, la integración permanece bloqueada hasta verificar un mecanismo oficial equivalente; no se habilita una excepción de pago. Los metadatos no sustituyen los controles contractuales de facturación de Qoder: no se promete coste cero basándose únicamente en una promoción o un saldo.

Rutas Node: `GET /v1/assistant/qoder/status` y `POST /v1/assistant/qoder/chat` para el modelo configurado; `GET /v1/assistant/qoder/efficient/status` y `POST /v1/assistant/qoder/efficient/chat` para Efficient. Requieren `provider: "qoder"` en chat y consentimiento explícito. El modelo no se toma del cuerpo del cliente. La ruta principal no acepta esas selecciones como alias de Groq.

**Restricción personal del PAT:** todas esas rutas comprueban la dirección real del socket (no el `request.ip` influenciado por `trustProxy`), el Host local y, si existe, el Origin del mismo host. Rechazan conexiones remotas, dominios públicos y cabeceras de proxy/túnel antes de invocar el SDK. Así no puede activarse el PAT desde el Worker aunque se cambie accidentalmente su bandera. Usa la web local a través del proxy de desarrollo; no es acceso desde Android físico o el dominio público. No publiques otro proxy que elimine esas protecciones ni expongas el servidor de desarrollo.

El Worker tiene el prefijo `/api` y su propia bandera `WRGRAM_QODER_ENABLED=false` por defecto. Su proxy dedicado está preparado para una futura integración de servicio autorizada, por el túnel HTTPS y Cloudflare Access, con límite por IP, límite de cuerpo y sin cookies/autorización del usuario. Ninguna credencial Qoder se configura en Cloudflare. Las peticiones no se reenvían a la API de Telegram.

**Estado verificado localmente (9 de diciembre de 2026):** el responsable configuró el PAT en el `.env` privado. Se instaló el runtime oficial global emparejado, verificando su checksum. La consulta de catálogo con `fetchStrategy: "live"` confirmó `efficient` y `mmodel_latest` (MiniMax-M4) habilitados, gratuitos y con factor de precio cero; la caché vacía inicial no se trató como catálogo real. Se configuró `WRGRAM_QODER_MODEL=mmodel_latest`, se habilitó la bandera local y se arrancó Node en `127.0.0.1:3001`. Las dos rutas de estado devolvieron `ready` y ambas rutas de chat respondieron a una instrucción de prueba «Responde únicamente OK.». No se imprimió la credencial. Las pruebas automáticas siguen usando un SDK simulado. Estos resultados no garantizan cuota ilimitada, disponibilidad futura ni ausencia de cambios de facturación del proveedor. No se desplegó el Worker, la política ni una versión Android.

Referencias oficiales: [autenticación PAT y de servicio](https://docs.qoder.com/cli/sdk/authentication), [selección sin fallback](https://docs.qoder.com/cli/sdk/model-policy), [catálogo y herramientas](https://docs.qoder.com/cli/sdk/references-typescript), [privacidad](https://qoder.com/privacy-policy).

## Alternancia gratuita entre Cloudflare Workers AI y Groq

Se añade una ruta al binding `AI` del Worker con el modelo fijo `@cf/zai-org/glm-4.7-flash` y otra ruta de alternancia automática entre ese modelo y Groq Free (`openai/gpt-oss-20b`). No se pasa por Qoder. Las solicitudes llevan solo el texto/historial que la persona escribió en WR IA y el consentimiento explícito. No se envían chats, notas de Telegram, archivos, ni llamadas a herramientas.

La opción «Conjunto gratuito · Alternancia automática» reparte cada turno, al azar y aproximadamente al 50 %, entre Cloudflare Workers AI y Groq Free. No es un round-robin estricto. Al entrar o salir de la opción, la interfaz vacía el historial en memoria y exige nuevo consentimiento. Cada turno se envía a un solo proveedor; si el elegido devuelve cuota agotada, error o indisponibilidad, se informa el fallo y no se reintenta con el otro. Groq sigue disponible por separado como motor principal.

**Cuota y facturación:** el responsable confirmó que Cloudflare Workers y Groq usan sus planes Free sin facturación habilitada. Cloudflare publica una asignación compartida de **10.000 Neurons al día para toda la cuenta**, que se reinicia a las 00:00 UTC. En Workers Free, el exceso hace que las solicitudes fallen hasta el reinicio; en Workers Paid, el exceso se cobra a $0,011 por cada 1.000 Neurons. Groq impone sus propios topes Free. Por eso la configuración requiere las cuatro confirmaciones explícitas: `WRGRAM_FREE_AI_POOL_ENABLED`, `WRGRAM_GROQ_FREE_PLAN_CONFIRMED`, `WRGRAM_CLOUDFLARE_AI_ENABLED` y `WRGRAM_CF_AI_FREE_PLAN_CONFIRMED`. Se activaron en `wrangler.jsonc` según la confirmación del responsable; estos flags no verifican cambios futuros de plan o facturación. Si alguna cuenta pasa a Paid, se debe deshabilitar el pool antes de volver a usarlo. El limitador por IP no es la cuota diaria ni una defensa suficiente contra abuso.

La ruta de producción para el pool es `/api/v1/assistant/free-pool/{status,chat}`. `/status` no ejecuta inferencia de Workers AI (sí consulta el catálogo de Groq). `chat` exige proveedor explícito, consentimiento, origen propio, JSON válido y rate limiter; el cliente no puede enviar un ID de modelo ni elegir modelos de pago. Las rutas directas `/api/v1/assistant/cloudflare-ai/{status,chat}` permanecen bloqueadas por `WRGRAM_CLOUDFLARE_AI_DIRECT_ENABLED=false`; solo el pool tiene permiso para escoger Cloudflare AI. La API Node local responde «no configurado» y nunca reenvía estos prompts a Groq; las pruebas locales usan bindings simulados y no consumen Neurons.

**Despliegue verificado (9 de diciembre de 2026):** se publicaron el Worker, la PWA y la política en `https://wrgram.webrom.cc`, versión de Worker `939d37fe-cacc-40e0-9b9d-1ea658516036`. El estado público del pool devuelve `ready`; el acceso directo a Cloudflare sigue en `not-configured`, como corresponde al bloqueo. La política publicada describe ambos proveedores y el bundle de entrada de `/app/` coincide con el build local aprobado. En `/demo/`, al seleccionar el conjunto gratuito y enviar «Responde únicamente WRIA-OK.», se obtuvo `WRIA-OK` (HTTP 200), con modelo `openai/gpt-oss-20b`: esa única prueba eligió Groq. El navegador registró una sola petición de chat y ningún error de consola. La ausencia de fallback interno está comprobada por las pruebas automáticas; no se forzó otra selección ni se validó una inferencia real de Cloudflare en esta comprobación. No se inició sesión en Telegram ni se publicó Android.

La validación previa al despliegue pasó 5.966 pruebas Vitest, los 11 typechecks, las pruebas unitarias Android, los builds web/PWA, la comprobación de credenciales del build público y el dry-run de Wrangler.

Cloudflare indica retención cero del contenido tras servir una inferencia estándar y que no usa el contenido de Workers AI para entrenar modelos; puede conservar metadatos operativos de uso, modelo, petición, tokens/Neurons, latencia y errores. Los modelos están sujetos a sus licencias propias. Fuentes: [precios y asignación diaria](https://developers.cloudflare.com/workers-ai/platform/pricing/), [límites](https://developers.cloudflare.com/workers-ai/platform/limits/), [modelo fijado](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/), [uso de datos](https://developers.cloudflare.com/workers-ai/platform/data-usage/), [condiciones específicas](https://www.cloudflare.com/service-specific-terms-developer-platform/).

## Oferta de modelos WRIA y conjunto gratuito

- Los nombres visibles son «Modelos de WRIA», «Motor principal», «Motor alternativo», «WRIA eficiente» y «Conjunto gratuito · Alternancia automática». Los identificadores técnicos Groq/Ollama/Qoder/Cloudflare Workers AI no se usan como nombres de producto; los destinatarios reales se explican en la política de privacidad.
- Groq se puede elegir como motor independiente. Solo si la persona elige expresamente el conjunto gratuito, Groq Free y Cloudflare Workers AI comparten aleatoriamente turnos; no hay fallback si uno falla.
- La [API de OpenCode](https://opencode.ai/docs/console/api/inference/#authentication) restringe los modelos gratuitos de chat a OpenCode: otros clientes reciben `403`, incluso con API key. No se suplanta al cliente ni se evade esa restricción.
- Revisión del 9 de diciembre de 2026: existe un SDK oficial para integrar el software OpenCode, incluso en Cloudflare Durable Objects, pero eso no autoriza por sí mismo a ofrecer sus modelos alojados a los usuarios de WRGram. Las [condiciones del servicio](https://opencode.ai/legal/terms-of-service#are-there-restrictions-in-how-i-can-use-the-services) exigen aprobación escrita para poner el servicio a disposición de terceros (punto 14). La licencia MIT del software y el acceso a la inferencia alojada son cosas distintas.
- El desbloqueo necesario es externo: aprobación de ese uso, condiciones gratuitas y un mecanismo de acceso oficial habilitado para WRIA. La [solicitud de autorización](./wria-opencode-authorization.md) se envió a `help@anoma.ly` el 9 de diciembre de 2026 por petición del responsable; Gmail confirmó el envío. No se ha recibido aprobación ni habilitado inferencia.
- Por ello, la opción gratuita adicional de OpenCode sigue **no disponible**, sin modelos habilitados y con su botón desactivado. No se implementa su inferencia ni catálogo remoto ni se permiten modelos de pago en esa opción. La alternancia Cloudflare/Groq es otra función, con rutas, selección y reglas de cuota propias.
- `GET /v1/assistant/opencode-free/status` comunica esa restricción; `POST /v1/assistant/opencode-free/chat` responde `503` sin inferencia, sin reenviar el cuerpo a Groq y sin fallback. En el Worker las rutas llevan el prefijo `/api`.
- El contrato de chat principal conserva su lista cerrada de proveedores. No admite `opencode-free` en la ruta principal: no puede aprovechar el consentimiento o historial de Groq accidentalmente.
- La selección de alternancia usa su propio proveedor lógico `wria-free-pool`; el servidor elige una sola cuota Free por turno y remapea la respuesta al contrato de esa opción.
- La configuración de la alternancia se habilitó en `wrangler.jsonc` después de que el responsable confirmara que ambos proveedores están en planes Free sin facturación. Esto no configura Qoder para acceso público ni cambia el APK/AAB Android.

## API compartida

- `GET /v1/assistant/status`: estado del proveedor y modelo, sin devolver la clave.
- `POST /v1/assistant/chat`: `messages`, `consent: true` y `provider` explícito.
- Proxy web local: `/api/v1/assistant/*` → API de desarrollo.
- Cloudflare: `/api/v1/assistant/*` en el mismo dominio.
- React Native futuro: `createAssistantClient('https://wrgram.webrom.cc/api')`, tras implementar autenticación del producto. `localhost` en un teléfono no apunta a tu ordenador.

Errores de cuota se presentan como tales: no se reintenta sin límite ni se reenvía el prompt a otro proveedor. Hay tiempo máximo de generación, límite de cuerpo, longitud e historial, y cancelación. Cancelar la petición no garantiza que un proveedor remoto no la haya procesado ya.

## Alpha pública

El Worker mantiene `WRGRAM_AI_ENABLED=true` para el motor Groq ya configurado; `GROQ_API_KEY` es secreto de Cloudflare y no está en el bundle. El pool está desplegado con su binding de Workers AI y flags Free explícitos; el resultado de la comprobación pública se registra arriba.

La app no autentica a cada usuario antes de llamar a WR IA. El consentimiento de interfaz protege el flujo normal, pero no es autenticación: un tercero puede llamar la ruta directamente. El limitador de Cloudflare por IP (10 solicitudes por minuto y dirección) es aproximado y no sustituye una cuota por usuario. El riesgo económico se reduce manteniendo ambas cuentas en Free: Cloudflare Workers Free corta tras 10.000 Neurons al día y Groq Free rechaza al agotarse sus límites; no se reintenta con un modelo pagado. Esa garantía desaparece si se activa facturación o se cambia el plan: en ese caso se deben apagar `WRGRAM_FREE_AI_POOL_ENABLED`, `WRGRAM_CLOUDFLARE_AI_ENABLED` y `WRGRAM_AI_ENABLED` antes de recibir más tráfico.

## Datos y privacidad

- Groq recibe las instrucciones y contexto de WR IA para inferencia. Consulta su [política de tratamiento y retención](https://console.groq.com/docs/your-data); no prometemos retención cero por defecto. Revisa el control ZDR de la organización.
- Qoder solo recibe texto e historial de su conversación al elegir el motor alternativo, configurarlo y consentir. Su SDK no guarda sesiones y deshabilita estadísticas, pero eso no implica retención cero por el servicio, su infraestructura o sus proveedores de modelos. El runtime utiliza un directorio temporal aislado, eliminado al cerrar ordenadamente la API; un cierre abrupto puede dejar archivos temporales que el administrador debe limpiar.
- El backend no almacena conversaciones de WR IA en una base de datos ni registra deliberadamente sus cuerpos.
- Las notas aprobadas usan `wrgram.assistant.notes.v1` en localStorage, **sin cifrado ni sincronización**. No guardes secretos. Se eliminan desde el panel de notas de WR IA.
- En Android, «Notas personales y propuestas confirmadas» abre `AssistantNotesDialog` sobre la interfaz actual (`ShellActivity`), no otra instancia de `MainActivity` con la interfaz antigua. Permite leer y crear notas, revisar y confirmar propuestas y borrar notas con confirmación. Conserva el archivo cifrado `assistant-notes.v1.enc` y el controlador de IA existente, sin enviar notas a Telegram ni a proveedores de IA. La corrección está compilada y firmada en beta48/código76, enviada a revisión en Alpha de Google Play; aprobación y disponibilidad pendientes. Estado: [release-beta48.md](./release-beta48.md).
- Los errores de API se normalizan para no mostrar claves ni respuestas de diagnóstico privadas del proveedor.
- Las pruebas automáticas usan proveedores simulados. La comprobación pública del pool descrita arriba sí validó una respuesta real con Groq; no validó inferencia real de Cloudflare.
