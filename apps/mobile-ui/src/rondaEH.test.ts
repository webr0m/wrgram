import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EH: los avisos push del cliente web, del retrato de Android a la fila del navegador.
 *
 * **Qué faltaba.** `notifications.status`, `.enable` y `.disable` estaban en la lista del host (`HOST_ONLY_METHODS`)
 * porque el retrato que devolvían era el almacén de preferencias de Android: la marca de `PushNotifications.java:21`,
 * el permiso del sistema de `:22` y el token de Firebase que `:31` anota por cuenta. En la web nada de eso existe, así
 * que la sección entera estaba apartada de la pantalla y el nombre, sin brazo. Lo que sí existe es el servicio de
 * avisos del navegador (`Notification.permission`, `PushManager`) y el contador que TDLib ya anuncia por
 * `updateNotificationGroup` —el mismo aviso que Android atiende en `TdSession.java:311` y que la web ya leía para el
 * globo del chat—, y con esas dos piezas el viaje se puede hacer entero.
 *
 * **Qué se prueba aquí.** Primero Android, renglón a renglón: las tres verdades del retrato de `:23`, las guardas de
 * `:24`, el desandado de `:25`, la fila por chat de `:39`, el silencio del `:40`, el destino de `:44`, las dos frases
 * fijas y la privacidad de `:45`, las dos acciones de `:48-49` y la entrada de texto que solo Android tiene
 * (`:56`), más el brazo del puente (`NativeBridge.java:520-522`), el diálogo del permiso (`ShellActivity.java:72`),
 * las reglas puras de `NotificationActions.java:19-25`, el sitio del retrato en el fotograma
 * (`NativeSnapshot.java:44`) y las dos líneas de la sesión (`TdSession.java:117-118`). Después el gateway: los tres
 * brazos, su salida de la lista del host, la identidad VAPID y las guardas de `enable`, el almacén privado y el techo
 * del sobre. Al final el navegador: las cuatro verdades que `web-push.ts` pega sobre el retrato, el puerto que las
 * resuelve antes de bajar, el `sw.js` que enseña la fila y el salto al chat cuando se toca.
 *
 * Las divergencias son contadas, no fingidas: Android registra el aparato en Telegram con `TdApi.RegisterDevice`
 * (`PushNotifications.java:31`) y aquí no hay token de Telegram que registrar, así que `registered` cuenta ventanas
 * suscritas del navegador y la frase lo dice; la respuesta desde la notificación no cabe porque Web Notifications no
 * tiene el `RemoteInput` de `:56`, así que solo se ofrece marcar leído (`NotificationActions.markReadAllowed`); el
 * canal mudo de `:45` es `silent:true`, que es lo que el navegador admite; y `setSmallIcon` no tiene equivalente —el
 * bundle no trae un icono en el alcance del servicio—. La conducta se criba en `apps/api/src/telegram/web-push.test.ts`
 * y el alcance de la pantalla, en `webScope.test.ts`.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const proveedor = rows(`${javaDir}PushNotifications.java`);
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const actividad = rows(`${javaDir}ShellActivity.java`);
const acciones = rows(`${javaDir}NotificationActions.java`);
const fotograma = rows(`${javaDir}NativeSnapshot.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const agenda = rows('../../api/src/telegram/rpc.ts');
const operaciones = rows('../../api/src/telegram/web-operations.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const gateway = rows('../../api/src/telegram/web-push.ts');
const navegador = rows('./web-push.ts');
const borde = rows('./httpPort.ts');
const pantalla = rows('./App.tsx');
const ajustes = rows('./SettingsPage.tsx');
const contrato = rows('./contract.ts');
const servicio = rows('../public/sw.js');
const worker = rows('../../edge/src/index.ts');

function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}
const veces = (filas: string[], aguja: string) => filas.filter(fila => fila.includes(aguja)).length;

// Las agujas del modelo android, medidas sobre el árbol: la tabla es la que mueve `.tools/reanclar.mjs` cuando
// el puente crece, así que cada fila se juzga contra el archivo que su nombre dice.
const anclas: Record<string, string> = {
  'PushNotifications.java:21': 'static boolean enabled(Context c){return c.getSharedPreferences("notifications",0)',
  'PushNotifications.java:22': 'Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)',
  'PushNotifications.java:23': 'static JSONObject status(Context c)throws Exception{',
  'PushNotifications.java:24': 'static void enable(WrgramApplication app){if(!BuildConfig.FCM_CONFIGURED||!app.ageAccess().allowed()||!permitted(app))return;',
  'PushNotifications.java:25': 'static void disable(WrgramApplication app){',
  'PushNotifications.java:31': 'Telegram no confirmó el registro. ',
  'PushNotifications.java:34': 'static void clearReceiver(Context c,String slot){',
  'PushNotifications.java:39': 'static void update(Context c,TdSession session,TdApi.UpdateNotificationGroup group){if(!enabled(c)||!permitted(c)',
  'PushNotifications.java:40': 'ChatNotificationPolicy.explicitlyMuted(settings.notificationSettings)',
  'PushNotifications.java:44': 'new Intent(c,NotificationOpenActivity.class).putExtra("slot",session.slot).putExtra("chat",group.chatId).putExtra("message",message)',
  'PushNotifications.java:45': '.setContentTitle("WRGram").setContentText("Tienes mensajes nuevos en Telegram").setNumber(group.totalCount)',
  'PushNotifications.java:48': 'if(NotificationActions.replyAllowed(AppLock.enabled(c),secret))builder.addAction(replyAction(',
  'PushNotifications.java:49': 'if(NotificationActions.markReadAllowed(message))builder.addAction(markReadAction(',
  'PushNotifications.java:51': 'try{manager.notify(tag,1,notification);}catch(SecurityException ignored){}',
  'PushNotifications.java:56': 'RemoteInput input=new RemoteInput.Builder(NotificationActions.EXTRA_TEXT).setLabel("Responder").build();',
  'PushNotifications.java:64': '"Marcar leído",read).build();',
  'NativeBridge.java:520': 'case "notifications.status":a.ok(PushNotifications.status(activity));break;',
  'NativeBridge.java:521': 'case "notifications.enable":activity.enableNotifications();schedule();a.ok(true);break;',
  'NativeBridge.java:522': 'case "notifications.disable":PushNotifications.disable((WrgramApplication)activity.getApplication());schedule();a.ok(true);break;',
  'ShellActivity.java:72': 'void enableNotifications(){if(!BuildConfig.FCM_CONFIGURED){Dialogs.builder(this).setMessage("Esta compilación no incluye la configuración de Firebase',
  'NotificationActions.java:19': 'static boolean replyAllowed(boolean lockEnabled, boolean secretChat) {',
  'NotificationActions.java:23': 'static boolean markReadAllowed(long messageId) {',
  'NativeSnapshot.java:44': '.put("notifications",session.notificationStatus())',
  'TdSession.java:117': 'org.json.JSONObject notificationStatus()throws Exception{return PushNotifications.status(context);}',
  'TdSession.java:118': 'void notificationStatusChanged(){emit("notifications");}',
  'TdSession.java:311': 'if(object instanceof TdApi.UpdateNotificationGroup)',
};
const fuente = (cita: string) => cita.startsWith('PushNotifications') ? proveedor
  : cita.startsWith('NativeBridge') ? puente
    : cita.startsWith('ShellActivity') ? actividad
      : cita.startsWith('NotificationActions') ? acciones
        : cita.startsWith('NativeSnapshot') ? fotograma : sesion;

describe('ronda EH · Android, renglón por renglón', () => {
  it.each(Object.entries(anclas))('%s', (cita, aguja) => {
    expect(fuente(cita)[Number(cita.split(':')[1]) - 1], cita).toContain(aguja);
  });

  it('el retrato de `status` son siete campos y el proveedor se llama FCM', () => {
    const fila = linea(proveedor, 23, 'static JSONObject status(Context c)');
    expect([...fila.matchAll(/\.put\("([a-zA-Z]+)"/g)].map((m: RegExpExecArray) => m[1]))
      .toEqual(['configured', 'missing', 'enabled', 'permission', 'provider', 'registered', 'status']);
    expect(fila).toContain('.put("provider","FCM")');
    expect(fila).toContain('"Pendiente de registro en Telegram"');
  });

  it('la marca solo se pone si el proveedor, la edad y el permiso dicen que sí', () => {
    const guarda = linea(proveedor, 24, 'static void enable(WrgramApplication app)');
    expect(guarda.match(/!BuildConfig\.FCM_CONFIGURED|!app\.ageAccess\(\)\.allowed\(\)|!permitted\(app\)/g)?.length).toBe(3);
    expect(guarda).toContain('return;app.getSharedPreferences("notifications",0).edit().putBoolean("enabled",true).apply()');
    // `:26`initialize repite las mismas tres guardas por el camino del arranque frío.
    expect(linea(proveedor, 26, 'static void initialize(WrgramApplication app)')).toContain('!BuildConfig.FCM_CONFIGURED||!enabled(app)||!app.ageAccess().allowed()');
  });

  it('desactivar desanda el registro en Telegram y borra el del proveedor', () => {
    const vuelta = linea(proveedor, 25, 'static void disable(WrgramApplication app)');
    expect(vuelta).toContain('putBoolean("enabled",false)');
    expect(vuelta).toContain('new TdApi.DeviceTokenFirebaseCloudMessaging("",true)');
    expect(vuelta).toContain('clearReceiver(app,session.slot)');
    expect(vuelta).toContain('FirebaseMessaging.getInstance().deleteToken()');
    expect(linea(proveedor, 34, 'static void clearReceiver(Context c,String slot)')).toContain('manager.cancel(item.getTag(),item.getId())');
  });

  it('la fila es una por chat, se quita con el contador a cero y no nace muda sin motivo', () => {
    const abre = linea(proveedor, 39, 'static void update(Context c,TdSession session');
    expect(abre).toContain('if(group.totalCount==0){manager.cancel(tag,1);return;}');
    expect(abre).toContain('String tag="account."+session.slot+".group."+group.notificationGroupId');
    expect(linea(proveedor, 40, 'ChatNotificationPolicy.explicitlyMuted')).toContain('manager.cancel(tag,1)');
    expect(linea(proveedor, 41, 'NotificationChannel audible=new NotificationChannel(CHANNEL')).toContain('silent.setSound(null,null)');
  });

  it('las dos frases del aviso son fijas y el contenido ajeno no viaja', () => {
    const builder = linea(proveedor, 45, 'Notification.Builder builder=new Notification.Builder(');
    expect(builder).toContain('.setVisibility(Notification.VISIBILITY_SECRET)');
    expect(builder).toContain('group.notificationSoundId==0?SILENT:CHANNEL');
    expect(proveedor.slice(38, 52).join('')).not.toContain('getMessageText');
    expect(proveedor.slice(38, 52).join('')).not.toContain('.text');
  });

  it('de las dos acciones, la de escribir es la única que la web no puede copiar', () => {
    linea(proveedor, 48, 'NotificationActions.replyAllowed');
    linea(proveedor, 49, 'NotificationActions.markReadAllowed');
    linea(proveedor, 56, 'RemoteInput input=new RemoteInput.Builder(');
    expect(linea(acciones, 20, 'return !lockEnabled && !secretChat;')).toBeTruthy();
    expect(linea(acciones, 24, 'return messageId != 0;')).toBeTruthy();
    // La regla del «marcar leído» es el mismo suelo que pisa el `sw.js`: sin identificador de mensaje no hay fila.
    expect(servicio.join('\n')).toContain('const actions = message ? [{ action: READ, title: \'Marcar leído\' }] : [];');
  });
});

describe('ronda EH · el gateway', () => {
  it('los tres nombres tienen un solo brazo y ya no están en la lista del host', () => {
    for (const nombre of ['notifications.status', 'notifications.enable', 'notifications.disable']) {
      expect(veces(agenda, `case '${nombre}':`), nombre).toBe(1);
      expect(agenda.join('\n').match(/const HOST_ONLY_METHODS = \[[^\]]*\]/)?.[0], nombre).not.toContain(`'${nombre}'`);
      expect(operaciones.filter(fila => fila.trim().startsWith(`case '${nombre}':`)), nombre).toHaveLength(1);
    }
  });

  it('ninguno habla con TDLib: los tres leen y escriben el registro de la sesión', () => {
    linea(agenda, 286, 'Los tres de `NativeBridge.java:520-522`');
    linea(operaciones, 3301, "case 'notifications.status':");
    linea(operaciones, 3302, "if (!context.push) invalid('Este cliente no tiene registro de avisos.');");
    linea(operaciones, 3303, 'return context.push().status(params);');
    linea(operaciones, 3306, 'return context.push().enable(params);');
    linea(operaciones, 3309, 'return context.push().disable(params);');
    expect(operaciones.slice(3227, 3236).join(' ')).not.toContain('session.invoke');
  });

  it('el aviso que anuncia TDLib es el mismo que Android atiende', () => {
    linea(mapa, 1285, "case 'updateNotificationGroup': this.push().onNotificationGroup(update); break;");
    expect(veces(mapa, "case 'updateNotificationGroup':")).toBe(1);
  });

  it('el sobre lleva las dos frases de Android y su tag por chat', () => {
    linea(gateway, 37, "export const PUSH_TITLE = 'WRGram';");
    linea(gateway, 38, "export const PUSH_BODY = 'Tienes mensajes nuevos en Telegram';");
    linea(gateway, 40, "export const PUSH_TAG_PREFIX = 'wrgram-chat-';");
    expect(linea(proveedor, 45, 'Notification.Builder builder')).toContain('setContentTitle("WRGram")');
    expect(linea(proveedor, 45, 'Notification.Builder builder')).toContain('setContentText("Tienes mensajes nuevos en Telegram")');
    // El `tag` de Android es `account.slot.group.NN`; el web no tiene cuentas por slot, así que el chat lo identifica.
    expect(gateway.join('\n')).toContain('`${PUSH_TAG_PREFIX}${chatId}`');
  });

  it('el endpoint del navegador es el único destino que este proceso elige', () => {
    linea(gateway, 108, 'if (!value || typeof value.endpoint !== \'string\' || value.endpoint.length > 2048) return null;');
    linea(gateway, 113, "if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) return null;");
    linea(gateway, 116, "if (isIP(host) || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) return null;");
    linea(gateway, 117, 'const p256dh = decode64url(keys?.p256dh, 65);');
    linea(gateway, 118, 'const auth = decode64url(keys?.auth, 16);');
  });

  it('el retrato niega en el mismo orden que las guardas de Android', () => {
    // `:24` corta por el proveedor, por la edad y por el permiso; aquí son la identidad VAPID, el servicio del
    // navegador y el permiso del equipo, y la frase que se enseña es la primera que falta.
    linea(gateway, 295, "const missing = !this.identity ? PUSH_NO_SERVER : !this.supported ? PUSH_NO_BROWSER : !granted ? PUSH_DENIED : '';");
    linea(gateway, 297, "configured: !!this.identity && this.supported, missing,");
    linea(gateway, 299, "registered: this.subscriptions.length > 0, status: this.note,");
    linea(gateway, 300, "publicKey: this.identity?.publicKey ?? '',");
    // `enable` escribe solo con suscripción válida y permiso concedido, y el techo de ventanas es el de Android por chat.
    linea(gateway, 312, "if (!subscription) throw new TelegramGatewayError(400, params.subscription === undefined ? PUSH_DENIED : PUSH_BAD_SUB);");
    linea(gateway, 313, "if (this.permission !== 'granted') throw new TelegramGatewayError(403, PUSH_DENIED);");
    linea(gateway, 315, 'this.subscriptions = [subscription, ...rest].slice(0, PUSH_MAX_SUBSCRIPTIONS);');
    // El `provider` que se enseña es el del navegador, no el de `PushNotifications.java:23`.
    expect(linea(gateway, 298, "enabled: this.enabled, permission: granted, provider: 'Web Push',")).toContain("'Web Push'");
  });

  it('el registro vive en el directorio privado de la sesión, con su modo', () => {
    expect(gateway.join('\n')).toContain('push.json');
    linea(gateway, 24, "registro vive en este proceso (`push.json`, en el directorio privado de la sesión, modo `0600`, como");
    expect(veces(gateway, 'writeFile(this.file, body, { mode: 0o600 })')).toBe(1);
    // El archivo se reemplaza por el temporal escrito primero: media suscripción no puede dejar el registro roto.
    linea(gateway, 281, "await writeFile(`${this.file}.tmp`, body, { mode: 0o600 });");
  });
});

describe('ronda EH · el navegador', () => {
  it('los tres nombres se resuelven en el equipo antes de bajar', () => {
    linea(navegador, 24, "export const PUSH_METHODS = new Set(['notifications.status', 'notifications.enable', 'notifications.disable']);");
    linea(borde, 68, 'if (PUSH_METHODS.has(request.method)) {');
    linea(borde, 72, 'pushOperation(request.method, request.params, (m, p) => rpc(request.id, m, p), pushBrowser)');
    expect(veces(borde, 'PUSH_METHODS.has(request.method)')).toBe(1);
  });

  it('las dos verdades del equipo van pegadas sobre el retrato del gateway', () => {
    linea(navegador, 86, 'const missing = !browser.supported() ? PUSH_NO_BROWSER');
    linea(navegador, 92, 'configured: server?.configured === true && browser.supported(),');
    linea(navegador, 94, 'enabled: server?.enabled === true && browser.supported(),');
    linea(navegador, 95, 'permission: granted,');
    linea(navegador, 96, "provider: PUSH_PROVIDER,");
    // `enabled` es la preferencia y `permission` el sistema: Android los separa en `:23` y aquí también.
    expect(navegador.slice(77, 101).join(' ')).not.toContain('permission && server');
  });

  it('el orden de las frases del equipo es el de las guardas de `:24`', () => {
    linea(navegador, 122, "if (!browser.supported()) { nota = PUSH_NO_BROWSER; return true; }");
    linea(navegador, 125, "if (permission !== 'granted') { nota = permission === 'denied' ? PUSH_DENIED : PUSH_NO_PERMISSION; return true; }");
    linea(navegador, 128, 'if (server?.configured !== true || !publicKey) { nota = server');
    linea(navegador, 130, "if (!subscription) { nota = PUSH_NOT_SUBSCRIBED; return true; }");
    // Las cuatro negativas contestan `true` y callan, igual que `NativeBridge.java:521`; lo que pasó lo cuenta el retrato.
    expect(navegador.slice(119, 133).filter(fila => fila.includes('return true;')).length).toBe(5);
  });

  it('el retrato fiel de la pantalla es el mezclado, no el del fotograma', () => {
    linea(ajustes, 239, 'title="Notificaciones push"');
    expect(ajustes.join('\n')).toContain("const notification=state.platform==='web'?push??state.notifications:state.notifications??push;");
    expect(linea(contrato, 67, 'notifications?:{configured:boolean;missing?:string;enabled:boolean;permission:boolean;provider?:string;')).toContain('publicKey?:string');
  });

  it('el servicio enseña la fila y no guarda nada', () => {
    linea(servicio, 37, "if (!payload || !/^-?\\d{1,20}$/.test(String(payload.chatId ?? ''))) return;");
    linea(servicio, 43, 'return typeof payload.tag === \'string\' && payload.tag ? payload.tag : `wrgram-chat-${payload.chatId}`;');
    linea(servicio, 54, "const actions = message ? [{ action: READ, title: 'Marcar leído' }] : [];");
    linea(servicio, 62, 'silent: payload.silent !== false,');
    expect(servicio.join('\n')).toContain('body: String(payload.body || \'Tienes mensajes nuevos en Telegram\')');
    expect(servicio).not.toContain('fetch(');
    expect(servicio.join('\n')).toContain("caches.match(OFFLINE)");
  });

  it('el toque de la fila abre el chat por el mismo salto que una cita', () => {
    linea(navegador, 36, "export const PUSH_SW_MESSAGE = 'wrgram:chat';");
    linea(navegador, 37, "export const PUSH_OPEN_EVENT = 'wrgram:chat-open';");
    linea(servicio, 95, "try { target.postMessage({ type: OPEN, chatId: String(data.chatId ?? ''), message:");
    linea(pantalla, 520, "window.addEventListener('wrgram:chat-open',onPushOpen)");
    expect(linea(pantalla, 520, 'void openOrigin({chatId:String(detail.chatId)')).toContain('openOrigin({chatId:String(detail.chatId)');
    expect((pantalla.join('\n').match(/'wrgram:chat-open'/g) ?? []).length).toBe(2);
  });

  it('el oyente se monta con el puerto y se desmonta con él', () => {
    linea(borde, 196, 'pushWatch = watchChatOpen()');
    expect(borde.join('\n')).toContain('closeStream(); callaDuplex(); pushWatch?.();');
    expect(borde.join('\n')).toContain('clearPushNote()');
  });
});

describe('ronda EH · las cuatro capas nombran lo mismo', () => {
  const nombres = ['notifications.status', 'notifications.enable', 'notifications.disable'] as const;
  it.each(nombres)('«%s» está en la agenda, en el puente y en la lista del worker', nombre => {
    expect(agenda.join('\n')).toContain(`'${nombre}',`);
    expect(politica.join('\n')).toContain(`"${nombre}"`);
    expect(agenda.join('\n').match(/const HOST_ONLY_METHODS = \[[^\]]*\]/)?.[0]).not.toContain(`'${nombre}'`);
  });
  it('la aguja del worker cuenta los tres nuevos', () => {
    const declarada = ((/export const WEB_METHODS = \[([\s\S]*?)\] as const;/.exec(agenda.join('\n'))?.[1] ?? '').match(/'[a-z][a-zA-Z0-9._]*'/g) ?? []).length;
    expect(declarada).toBe(Number(/const TG_METODOS = (\d+)/.exec(worker.join('\n'))?.[1]));
    expect(worker.join('\n')).toContain('const TG_METODOS = 363');
  });
});
