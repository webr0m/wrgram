import type { TdValue } from './web-text';

/**
 * Las apps propias de `BuiltInApps.java` y las dos puertas que las abren (ronda DP): `apps.list`, `apps.profile`,
 * `apps.open` y `apps.chat` (`NativeBridge.java:512-515`), y `bot.menu.open` (`:5587`), que es el botón del
 * compositor. El panel y el botón llevaban rondas escritos y colgaban de `native`/`platform === 'android'`: desde el
 * navegador se veía la lista, se tocaba «Abrir Mini App» y no pasaba nada.
 *
 * La lista es estática y la firma del desarrollador (`BuiltInApps.java:9`: «Owner-supplied identities. No bot
 * tokens, guessed domains, payments or auto-enrolment.»). No hay nada que inventar aquí: seis identidades leídas de
 * `:16-21`, la misma proyección de `json():24` y el mismo rechazo de `require:23` para un identificador que no está.
 *
 * Lo que **no** viaja es el contenedor. Android abre la Mini App dentro de la app: `openApp:1209` y `openBotMenu:5530`
 * exigen `WebViewFeature.DOCUMENT_START_SCRIPT` porque el aislamiento del origen —y el puente que inyecta
 * `WebAppInitData`— lo pone ese script, y `launchMiniApp:1223-1225` guarda el lanzamiento en `MiniAppLaunch` para la
 * `MiniAppActivity`. Un navegador no tiene WebView que actualizar ni origen propio donde inyectar nada: el brazo
 * devuelve la dirección que TDLib resolvió y la pestaña la abre fuera. La Mini App que necesite los datos del
 * usuario para funcionar lo notará ahí, y por eso el aviso de `:5569-5570` se queda en la pantalla antes de llamar.
 *
 * El consentimiento tampoco viaja al gateway: Android lo recuerda por cuenta y bot (`botMenuConsent.<cuenta>.<bot>`,
 * `:5567`) y la pantalla web lo vuelve a pedir en cada lanzamiento, que es más estricto y no depende de un
 * almacenamiento que el api no tiene. Lo mismo con la cuenta cambiada: `openApp:1211` simplemente suelta la
 * devolución y no contesta, y aquí toda orden tiene que terminar en algo —se responde con la frase de `:513`.
 */

/** `BridgePolicy.text(p,"app",20)` de `NativeBridge.java:513-515`. */
export const BUILT_IN_FIELD = 20;

/**
 * `BuiltInApps.java:15-22`, las seis con su identificador, su usuario público, su nombre, su frase y su categoría
 * tales como los escribió el desarrollador. `require:23` no conoce ninguna más, y aquí tampoco hay más.
 */
export const BUILT_IN_APPS = [
  { id: 'groupbutler', username: 'GroupButlerEsp_bot', name: 'Group Butler Español', description: 'Administración de grupos.', category: 'grupos' },
  { id: 'antiu', username: 'antiubot', name: 'AntiU', description: 'Control de grupos contra bots y usuarios automatizados.', category: 'grupos' },
  { id: 'compressor', username: 'anycompressorbot', name: 'Any Compressor', description: 'Compresión de archivos en distintos formatos.', category: 'archivos' },
  { id: 'shorten', username: 'WRShorten_bot', name: 'WR Shorten', description: 'Acortador de URLs.', category: 'enlaces' },
  { id: 'downloads', username: 'mutidlprobot', name: 'MultiDL Pro', description: 'Descargas de archivos y medios con autorización del titular.', category: 'archivos' },
  { id: 'snake', username: 'Wrsnakebot', name: 'WR Snake', description: 'Juego Snake mediante Mini App.', category: 'juegos' },
];

/** `BuiltInApps.require:23`: el mensaje con el que el puente tira la petición, no una frase propia. */
export const BUILT_IN_UNKNOWN = 'Unknown built-in app';

/** Las cuatro negativas de `openApp:1212-1219`, más la cuenta cambiada de `apps.profile:513`. */
export const APPS_BOT_CHAT = 'Telegram no devolvió el bot esperado.';
export const APPS_BOT_UNAVAILABLE = 'El bot no está disponible para esta cuenta o región.';
export const APPS_NO_MAIN = 'Este bot no publica una Mini App principal ni un botón de menú. Abre la Mini App desde uno de sus botones inline/de respuesta, si la ofrece.';
export const APPS_NO_URL = 'Telegram no devolvió la dirección de la Mini App.';
export const APPS_ACCOUNT_CHANGED = 'La cuenta cambió.';

/** Las cinco de `openBotMenu:5528-5561`, con la cuenta o la conversación cambiadas por el camino. */
export const MENU_NOT_PRIVATE = 'Abre el chat privado del bot para usar su Mini App.';
export const MENU_BOT_UNAVAILABLE = 'Este bot no está disponible para abrir una Mini App.';
export const MENU_NO_APP = 'Este bot ya no publica una Mini App.';
export const MENU_CHANGED = 'La cuenta o conversación cambió.';
export const MENU_NO_LAUNCH = 'No se pudo abrir la Mini App en esta conversación.';

/**
 * Las cuatro negativas de `openInlineWebApp:1190-1193` y `openKeyboardWebApp:1195-1196`. Falta la de `:1191`,
 * que exige un `WebView` con `WEB_MESSAGE_LISTENER`: el navegador ya es el hospedador de la página del bot, así
 * que no hay versión de sí mismo que actualizar, y la dirección se le entrega abierta (`BotKeyboard.tsx:23`).
 */
export const MINI_APP_SECRET = 'Las Mini Apps no se pueden abrir en chats secretos.';
export const MINI_APP_BOT = 'Telegram no identificó al bot que publica esta Mini App.';
export const MINI_APP_NOT_BOT = 'El autor de este botón ya no es un bot.';
export const MINI_APP_NO_CHAT = 'Telegram no identificó una conversación compatible con esta Mini App.';

/** `BuiltInApps.require:23`, sin excepción: el brazo decide si tira o niega. */
export function builtInApp(id: string): { id: string; username: string; name: string; description: string; category: string } | undefined {
  return BUILT_IN_APPS.find(app => app.id === id);
}

/** `BuiltInApps.json:24`: los cinco campos, en el mismo orden en que el puente los mete en el objeto, y la marca con la que `:24` cierra la fila. */
export function builtInAppsJson(): TdValue[] {
  return BUILT_IN_APPS.map(app => ({ id: app.id, username: app.username, name: app.name, description: app.description, category: app.category, builtIn: true }));
}

/**
 * La misma condición en los dos sitios: `user.type instanceof TdApi.UserTypeBot` y sin
 * `restrictionInfo.restrictionReason` escrita (`openApp:1215`, `openBotMenu:5535`). Un usuario que no es bot o que
 * está restringido para esta cuenta o región no abre nada.
 */
export function botUsable(user: TdValue | undefined): boolean {
  if (user?.type?._ !== 'userTypeBot') return false;
  const reason = user.restriction_info?.restriction_reason;
  return reason == null || reason === '';
}

/**
 * El botón del menú tal lo lee `openBotMenu:5540-5541`: `full.botInfo.menuButton` y su `url` no vacía. Sin bot
 * informado no hay botón, igual que allí. No es el `menuButton` de `web-keyboard.ts:129`, que proyecta el texto y la
 * clase para el compositor y esconde la dirección: aquí la dirección es lo único que se necesita para lanzar.
 */
export function sideMenu(full: TdValue | undefined): { text: string; url: string } | undefined {
  const menu = full?.bot_info?.menu_button;
  const url = typeof menu?.url === 'string' ? menu.url.trim() : '';
  return menu && url ? { text: String(menu.text ?? ''), url } : undefined;
}

/**
 * `openApp:1217` pregunta primero `hasMainWebApp` —el campo del propio `UserTypeBot`— y solo si no lo tiene baja a
 * `GetUserFullInfo` por el botón del menú (`:1219`); `openBotMenu:5542` hace la misma prueba con las dos fuentes,
 * pero sin orden: si no hay botón y no hay aplicación principal, se niega.
 */
export function hasMainWebApp(user: TdValue | undefined): boolean {
  return user?.type?._ === 'userTypeBot' && user.type.has_main_web_app === true;
}

/**
 * `WebAppOpenParameters(null,"WRGram",WebAppOpenModeFullSize())` de `:1217`, `:1219` y `:5549`: sin tema, la
 * aplicación se llama «WRGram» en las dos capas y el modo es a pantalla completa, que es lo que el puente pide.
 */
export function webAppParameters(): TdValue {
  return { _: 'webAppOpenParameters', application_name: 'WRGram', mode: { _: 'webAppOpenModeFullSize' } };
}
