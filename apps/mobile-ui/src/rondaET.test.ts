import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda ET · la marca de quién escribe: la chapa de Premium, su estado emoji y su retrato.
 *
 * **Qué faltaba.** Android decora a la persona en cuatro sitios y la web no mandaba ninguno. La fila del mensaje
 * lleva `senderPremium`/`senderEmojiStatus` (`NativeSnapshot.java:148-151`, que llama a `addPremiumMark` con esos
 * dos nombres) y `senderPhoto` (`:226`, con el avatar que resuelve `TdSession.senderPhoto:1318`); la fila del chat
 * lleva `premium`/`emojiStatus` de la persona con la que se habla (`:104` para la conversación privada, `:113` para
 * la secreta); y el fotograma entero lleva el `emojiStatus` de la propia cuenta (`:27-28`). La pestaña publicada ya
 * leía esas siete claves —`contract.ts:6`, `:30`, `:84`, `:171`, `App.tsx:1283`, `App.tsx:1289` y
 * `PremiumMark.tsx:36`—, de modo que `PremiumMark`, que se apaga con `if (!premium) return null` (`:26`), nunca
 * llegaba a encenderse: el servidor no las escribía jamás.
 *
 * **Qué se prueba aquí.** Primero Android, que fija las cuatro respuestas del estado emoji y el orden de las ramas.
 * Luego la pantalla, para dejar constancia de que las claves se leían desde antes de que existieran. Después las
 * capas nuevas: el marcador (`emojiStatusMark`), la escritura en la fila (`mapTdMessage`, `mapTdChat`), el retrato
 * propio (`loadMe`, `refreshSelf`) y el aviso que re-pinta lo que ya está delante (`updateUser`, `paintSender`). Al
 * final, lo que a propósito no se copió.
 *
 * **Qué se adaptó, que no es copiar.** Android reconstruye su fotograma desde cero y por eso `TdSession.java:364`
 * puede permitirse un `emit("chats"); emit("messages")` doble con cada persona que cambia. La web no: sus ventanales
 * salen de páginas de `getChatHistory` y no guarda la fila cruda, así que el aviso re-pinta solo las tres claves que
 * dependen de esa persona, sobre las filas que ya viven en la sombra (`paintSender`), y calla si ninguna la nombra.
 * El techo de 2000 perfiles (`:363`) y la lista de reintentos `unknownUsers` (`:362`) tampoco vinieron: aquí la
 * memoria muere con la sesión, y preguntar a Telegram desde el mapeo de una fila convertiría cada fotograma en una
 * llamada. El reloj de caducidad se queda en el servidor (`emojiStatusMark`, contra el de la sesión) y la pantalla
 * conserva el suyo (`PremiumMark.tsx:28`): un fotograma puede vivir más que el estado que pinta.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const java = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const foto = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const tdlib = filas('../../api/src/telegram/tdlib.ts');
const sombra = filas('../../api/src/telegram/web-store.ts');
const protocolo = filas('../../../packages/telegram/src/web-state.ts');
const contrato = filas('./contract.ts');
const app = filas('./App.tsx');
const marca = filas('./PremiumMark.tsx');
const puente = filas('./bridge.ts');
const medios = filas('../../../packages/telegram/src/web-media.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(fuente: string[], at: number, aguja: string): string {
  const fila = (fuente[at - 1]?.includes(aguja) ? fuente[at - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('Android decora a quien escribe', () => {
  it('la fila del mensaje lleva la chapa de la persona', () => {
    linea(foto, 148, 'if(message.senderId instanceof TdApi.MessageSenderUser)');
    linea(foto, 149, 'TdApi.User sender=session.user(((TdApi.MessageSenderUser)message.senderId).userId)');
    linea(foto, 150, 'addPremiumMark(data,sender,"senderPremium","senderEmojiStatus")');
  });
  it('su retrato sale del cache y se registra con nombre propio', () => {
    const avatar = linea(foto, 226, 'if(!temporary){TdApi.File avatar=session.senderPhoto(message.senderId)');
    expect(avatar).toContain('data.put("senderPhoto",media.register(avatar,"image/jpeg","image","Foto del remitente"))');
    linea(java, 1318, 'user!=null&&user.profilePhoto!=null?user.profilePhoto.small:null');
    linea(java, 1318, 'chat!=null&&chat.photo!=null?chat.photo.small:null');
  });
  it('addPremiumMark solo escribe si la persona es Premium', () => {
    linea(foto, 123, 'private static void addPremiumMark(JSONObject data,TdApi.User user,String premium,String status)');
    linea(foto, 124, 'if(user==null||!user.isPremium)return;');
    linea(foto, 125, 'data.put(premium,true).put(status,emojiStatus(user));');
  });
  it('el estado emoji tiene cuatro respuestas', () => {
    linea(foto, 51, 'static JSONObject emojiStatus(TdApi.User user');
    linea(foto, 52, 'if(user==null||!user.isPremium||user.emojiStatus==null)return null;');
    linea(foto, 54, 'if(status.expirationDate!=0&&status.expirationDate<=System.currentTimeMillis()/1000)return null;');
    linea(foto, 56, 'TdApi.EmojiStatusTypeCustomEmoji)id=((TdApi.EmojiStatusTypeCustomEmoji)status.type).customEmojiId');
    linea(foto, 57, 'TdApi.EmojiStatusTypeUpgradedGift)id=((TdApi.EmojiStatusTypeUpgradedGift)status.type).modelCustomEmojiId');
    linea(foto, 58, 'else return null;');
  });
  it('la cabecera del chat y la cuenta propia usan el mismo marcado', () => {
    linea(foto, 104, 'addPremiumMark(data,privateUser,"premium","emojiStatus")');
    linea(foto, 113, 'if(peer!=null)addPremiumMark(data,session.user(peer.userId),"premium","emojiStatus")');
    linea(foto, 27, 'JSONObject ownStatus=emojiStatus(self);');
    linea(foto, 28, 'data.put("emojiStatus",ownStatus==null?JSONObject.NULL:ownStatus)');
  });
  it('con cada persona Android redibuja bandeja e historial', () => {
    linea(java, 361, 'instanceof TdApi.UpdateUser');
    linea(java, 362, 'users.put(user.id, user); unknownUsers.remove(user.id)');
    linea(java, 364, 'emit("chats"); emit("messages")');
  });
});

describe('la pestaña publicada ya leía esas claves', () => {
  it('el contrato del visitante las declara desde antes', () => {
    linea(contrato, 6, 'emojiStatus?:EmojiStatusMark|null');
    linea(contrato, 30, 'export interface Chat { premium?:boolean; emojiStatus?:EmojiStatusMark;');
    linea(contrato, 84, 'export interface Message { senderPhoto?:Media;');
    linea(contrato, 171, 'senderPremium?:boolean; senderEmojiStatus?:EmojiStatusMark');
  });
  it('la pantalla las pide en la cabecera y en cada fila', () => {
    linea(app, 1284, 'PremiumMark premium={active.premium} status={active.emojiStatus}');
    const fila = linea(app, 1291, 'PremiumMark premium={message.senderPremium} status={message.senderEmojiStatus}');
    expect(fila).toContain('message.senderPhoto&&<span className="sender-photo">');
  });
  it('la chapa se apaga sin el booleano, y el retrato propio mira a la cartera', () => {
    linea(marca, 26, 'if (!premium) return null;');
    linea(marca, 28, 'const active = id && id !== \'0\' && (!expiration || expiration*1000 > Date.now());');
    linea(marca, 36, 'const status = useSyncExternalStore(subscribe,() => snapshot().emojiStatus);');
    linea(marca, 37, 'const premium = useSyncExternalStore(subscribe,() => snapshot().wallet?.premium);');
  });
  it('el puente no tiene lista blanca de claves', () => {
    linea(puente, 99, 'acceptState({ ...base, ...next, startupError: undefined });');
  });
});

describe('el gateway escribe las claves en la fila', () => {
  it('el contrato interno las declara', () => {
    linea(protocolo, 36, 'export interface WebEmojiStatus { customEmojiId: string; expiration: number }');
    linea(protocolo, 27, 'premium?: boolean; emojiStatus?: WebEmojiStatus;');
    linea(protocolo, 127, 'senderPremium?: boolean; senderEmojiStatus?: WebEmojiStatus; senderPhoto?: WebMedia;');
    linea(protocolo, 182, 'emojiStatus?: WebEmojiStatus | null;');
    linea(protocolo, 267, '...(input.selfEmojiStatus === undefined ? {} : { emojiStatus: input.selfEmojiStatus }),');
  });
  it('el marcador sigue las cuatro respuestas de Android', () => {
    linea(tdlib, 93, 'export function emojiStatusMark(user: TdObject | undefined, now = Math.floor(Date.now() / 1000))');
    linea(tdlib, 94, "const status = user?.is_premium === true ? user.emoji_status : undefined;");
    linea(tdlib, 97, 'if (expiration && expiration <= now) return undefined;');
    linea(tdlib, 98, "status.type?._ === 'emojiStatusTypeCustomEmoji' ? status.type.custom_emoji_id");
    linea(tdlib, 99, "status.type?._ === 'emojiStatusTypeUpgradedGift' ? status.type.model_custom_emoji_id");
  });
  it('la fila del mensaje lleva las tres', () => {
    linea(tdlib, 322, "const byUser = message.sender_id?._ === 'messageSenderUser';");
    linea(tdlib, 323, 'const mark = byUser && author?.is_premium === true ? emojiStatusMark(author) : undefined;');
    linea(tdlib, 325, "photoMedia(author.profile_photo, 'Foto del remitente')");
    linea(tdlib, 326, "photoMedia(author.photo, 'Foto del remitente')");
    linea(tdlib, 346, '...(byUser && author?.is_premium === true ? { senderPremium: true, ...(mark ? { senderEmojiStatus: mark } : {}) } : {}), ...(avatar ? { senderPhoto: avatar } : {}),');
  });
  it('la fila del chat lleva la del par, privada y secreta', () => {
    linea(tdlib, 446, 'const peerMark = user?.is_premium === true ? emojiStatusMark(user) : undefined;');
    linea(tdlib, 465, '...(userId && user?.is_premium === true ? { premium: true, ...(peerMark ? { emojiStatus: peerMark } : {}) } : {})');
    linea(tdlib, 371, "const userId = typeId === 'chatTypePrivate' || typeId === 'chatTypeSecret' ? idString(type.user_id) : '';");
  });
  it('el retrato propio viaja con el perfil, no con una pregunta nueva', () => {
    linea(tdlib, 1611, 'this.store.setSelfStatus(emojiStatusMark(user) ?? null);');
    linea(tdlib, 2308, "refreshSelf: async () => { const me = await this.invoke({ _: 'getMe' });");
    linea(tdlib, 2308, 'this.store.setSelfStatus(emojiStatusMark(me) ?? null); this.pushState(); },');
    linea(sombra, 74, 'setSelfStatus(status: WebEmojiStatus | null): void { this.selfStatus = status; }');
    linea(sombra, 469, 'folders: this.folders, profilePhoto: this.selfPhoto, selfEmojiStatus: this.selfStatus,');
  });
  it('el avatar usa la escalera de tallas del retrato', () => {
    linea(medios, 91, 'return media ? { ...media, name } : undefined;');
    linea(medios, 94, "return photoMedia(photo, 'Foto de perfil');");
  });
});

describe('el aviso re-pinta lo que ya está delante', () => {
  it('la persona entra por el cache, como en Android', () => {
    linea(tdlib, 1371, "case 'updateUser': {");
    linea(tdlib, 1374, 'this.users.set(userId, update.user);');
    linea(tdlib, 1382, 'if (this.meId && userId === this.meId) { this.store.setSelfStatus(emojiStatusMark(update.user) ?? null); touched = true; }');
    linea(tdlib, 1385, "if ((type._ === 'chatTypePrivate' || type._ === 'chatTypeSecret') && idString(type.user_id) === userId) { this.syncChat(chatId); touched = true; }");
  });
  it('las filas que la nombran se re-pintan, y el resto no emite nada', () => {
    linea(tdlib, 1387, 'if (this.store.paintSender(userId, {');
    linea(tdlib, 1388, 'premium: update.user.is_premium === true,');
    linea(tdlib, 1389, 'emojiStatus: emojiStatusMark(update.user) ?? null,');
    linea(tdlib, 1390, 'photo: profilePhotoMedia(update.user.profile_photo) ?? null,');
    linea(tdlib, 1392, 'if (touched) this.pushState();');
    linea(sombra, 377, 'paintSender(userId: string, patch: { premium?: unknown; emojiStatus?: WebEmojiStatus | null; photo?: WebMedia | null }): boolean {');
    linea(sombra, 383, "if (message.web?.authorKind !== 'user' || String(message.web.authorId ?? '') !== userId) return message;");
    linea(sombra, 395, "set('senderPremium', patch.premium); set('senderEmojiStatus', patch.emojiStatus); set('senderPhoto', patch.photo);");
    linea(sombra, 398, 'if (changed) { this.history.set(window, next); touched = true; }');
  });
});

describe('lo que a propósito no se copió', () => {
  const texto = tdlib.join('\n');
  it('mapear una fila no pregunta a Telegram', () => {
    linea(java, 1313, 'if (user == null) requestUser(id)');
    // Android puede permitírselo porque su `requestUser` llega por otra ruta y pinta con el nombre viejo mientras
    // tanto. Aquí el autor sale del cache (`authorOf`), y lo que no está sale sin chapa, no inventado.
    linea(tdlib, 1740, 'private authorOf(senderId: TdObject | undefined): TdObject | undefined {');
    linea(tdlib, 1741, "if (senderId?._ === 'messageSenderUser') return this.users.get(idString(senderId.user_id));");
    linea(tdlib, 1742, "if (senderId?._ === 'messageSenderChat') return this.chats.get(idString(senderId.chat_id));");
    expect(tdlib.slice(316, 341).join('\n')).not.toMatch(/invoke\(|await /);
  });
  it('el cache de perfiles no tiene techo de 2000 ni lista de reintentos', () => {
    linea(java, 363, 'while (users.size() > 2000) users.remove(users.keySet().iterator().next());');
    // La memoria de esta sesión vive en el proceso del gateway y se destruye con ella (`maxSessions`, el TTL de la
    // cookie): desalojar un perfil dejaría sin chapa a una fila que sigue en pantalla.
    expect(texto).not.toMatch(/this\.users\.delete\(|unknownUsers/);
  });
  it('la caducidad se mira dos veces, en dos relojes distintos', () => {
    // El servidor descarta lo que ya venció al proyectar; la pantalla además apaga la chapa cuando el fotograma que
    // tiene en memoria envejece (`PremiumMark.tsx:15-23`), porque el aviso no vuelve a llegar.
    linea(marca, 15, 'if (!expiration) return;');
    linea(marca, 22, 'if (expiration*1000 > Date.now()) check();');
    expect(java.join('\n'), 'Android tampoco oye el aviso del estado: solo UpdateUser').not.toMatch(/UpdateUserEmojiStatus/);
    expect(texto).not.toMatch(/case 'updateUserEmojiStatus'/);
  });
  it('la chapa del canal sigue siendo de la persona, no del canal', () => {
    const fila = linea(foto, 148, 'if(message.senderId instanceof TdApi.MessageSenderUser)');
    expect(foto[150], 'la rama del canal solo aporta el avatar').toContain('}');
    expect(fila).not.toContain('MessageSenderChat');
    expect(linea(tdlib, 346, 'byUser && author?.is_premium === true')).not.toContain('senderPhoto: undefined');
  });
});

describe('ronda ET · las fichas', () => {
  const validacion = filas('../../../docs/validation.md').join('\n');
  const plan = filas('../../../docs/superpowers/plans/2026-11-25-web-parity.md').join('\n');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, 'Ronda ET web ·'), 'el bloque de la ronda en validación').toBe(1);
    expect(validacion).toContain('Despliegue de la ronda ET ·');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });
});
