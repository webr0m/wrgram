import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DU: el emoji animado del mensaje deja de ser exclusivo del teléfono.
 *
 * **Qué faltaba.** `NativeBridge.java:701` despacho el nombre y `:396-408` lo atiende con la fila delante, y la
 * pantalla está escrita desde la ronda de las tarjetas (`MessageExtraCard.tsx:72-87`, con su llamada en `:81`). Lo
 * que no existía eran dos cosas: el brazo —el nombre caía entre los declarados sin integración— y, antes que él, la
 * proyección. `messageExtra` devolvía nada para `messageAnimatedEmoji` porque el medio pedía la decisión de archivo
 * protegido que Android toma en `MessageExtras.asset:98-99`. Sin carta no se pinta el botón (`:84`) y sin botón
 * nadie llegaba a llamar: cablear solo el RPC habría dejado un nombre vivo del que nadie puede salir.
 *
 * **Qué se prueba aquí.** Que la carta tiene las tres claves que la pantalla tipa en `contract.ts:165` y que cada
 * una sale de su línea del puente —el glifo de `:60`, el medio de `:61`, la interactividad de `:62`—; que el medio
 * es el de `NativeSnapshot.sticker:446-453` con sus tres brazos, no un archivo inventado, y que bajo protección se
 * marca como no exportable igual que `restricted:102-108`; que las seis guardas de `:399-400` comparten la frase de
 * `:401`, palabra por palabra; que el clic viaja con los dos ids de `:404` y que los cuatro caminos que en Android
 * responden `ok(null)` (`:405`, `:407`, `:408` y el sticker vacío de `:406`) salen aquí en `null` y no como error; y
 * que el nombre está en la agenda, en el despacho, en la criba y en la lista de lo que Windows todavía no tiene.
 *
 * **Lo que no viaja.** `dto.protect(id)` (`NativeSnapshot.java:469-477`): el almacén de medios de la web no guarda
 * la marca de no-exportable, así que `exportable:false` corta la salida en la pantalla pero no en la ruta de bytes,
 * y la prueba de la ronda lo dice en vez de callarlo. El `requireAccount()` de `message(params)` (`:364`), su
 * búsqueda en `searchResults` y su exigencia de que la fila sea del chat abierto son aquí el estado preparado del
 * despacho y la lectura fresca de `getMessage`. Y `answer.owner != session.selfId` (`:405`), que en la web se mide
 * sobre el chat abierto al devolver el sticker.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const tarjeta = rows(`${javaDir}MessageExtras.java`);
const instantanea = rows(`${javaDir}NativeSnapshot.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const schemaFilas = rows('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java');
const agenda = rows('../../api/src/telegram/rpc.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const extras = rows('../../api/src/telegram/web-extras.ts');
const borde = rows('../../edge/src/index.ts');
const estado = rows('../../../packages/telegram/src/web-state.ts');
const proyeccion = rows('../../../packages/telegram/src/web-media.ts');
const navegador = text('./web-browser.ts');
const pantalla = rows('./MessageExtraCard.tsx');
const contrato = rows('./contract.ts');
const alcance = rows('./desktopScope.ts');
const cables = rows('./citasNativas.test.ts');
const servicio = text('../../desktop/src/WRGram.Desktop/TelegramService.cs');
const pruebasApi = text('../../api/src/telegram/web-emoji.test.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('el nombre, sobre su fila del puente', () => {
  it('el despacho, la política y el cable caen sobre su línea', () => {
    linea(puente, 701, 'case "message.emoji.play":playMessageEmoji(p,a);break;');
    linea(politica, 25, '"message.emoji.play"');
    linea(cables, 106, "701: ['message.emoji.play'],");
    linea(agenda, 16, "'message.emoji.play', 'storage.settings', 'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel', 'notifications.status', 'notifications.enable', 'notifications.disable', 'share.import', ] as const;");
    linea(agenda, 516, "case 'message.emoji.play': return session.webOperation(method, params);");
    linea(brazos, 4191, "case 'message.emoji.play': {");
  });

  it('viaja por RPC y no por el navegador ni por el host', () => {
    // Aquí sí hay una llamada que hacer: Telegram tiene que enterarse del toque.
    expect(navegador).not.toContain('message.emoji');
    expect(text('../../api/src/telegram/rpc.test.ts')).toContain('expect(WEB_METHODS).toHaveLength(363);');
    linea(borde, 117, 'const TG_METODOS = 363;');
  });

  it('Windows todavía no lo conoce y la lista lo dice por su nombre', () => {
    linea(alcance, 120, "{ label: 'el efecto del emoji animado al tocarlo', methods: ['message.emoji.play'] },");
    expect(servicio).not.toContain('message.emoji.play');
  });
});

describe('la carta, campo por campo', () => {
  it('las tres claves que la pantalla tipa, ninguna más', () => {
    linea(contrato, 165, "{kind:'animatedEmoji';emoji:string;media?:Media;interactive:boolean}");
    linea(estado, 284, "export interface WebExtraAnimatedEmoji { kind: 'animatedEmoji'; emoji: string; media?: WebMedia; interactive: boolean }");
    linea(extras, 374, "return { kind: 'animatedEmoji', emoji: capped(content.emoji, '✨'), interactive: !protect, ...(media ? { media } : {}) };");
  });

  it('cada clave sale de su línea del puente', () => {
    linea(tarjeta, 58, 'content instanceof TdApi.MessageAnimatedEmoji');
    linea(tarjeta, 60, 'kind("animatedEmoji").put("emoji", text(emoji.emoji, "✨"))');
    linea(tarjeta, 61, '.put("media", asset(dto, emoji.animatedEmoji == null ? null : emoji.animatedEmoji.sticker, protect))');
    linea(tarjeta, 62, '.put("interactive", !protect)');
    linea(extras, 371, "if (String(content?._ ?? '') !== 'messageAnimatedEmoji') return undefined;");
    linea(extras, 372, 'const sticker = stickerMedia(content.animated_emoji?.sticker);');
  });

  it('`messageExtra` ya la pide antes de devolver nada', () => {
    linea(extras, 194, 'export function messageExtra(message: TdValue | undefined, chat: TdValue | undefined): WebExtra | undefined {');
    linea(extras, 219, 'return emojiCard(message, protect);');
    linea(estado, 92, 'export type WebExtra = WebExtraLocation | WebExtraContact | WebExtraStory | WebExtraAnimatedEmoji;');
  });

  it('la schema escribe los dos campos con los nombres que viajan en JSON', () => {
    linea(schemaFilas, 49267, 'public static class MessageAnimatedEmoji extends MessageContent {');
    linea(schemaFilas, 49271, 'public AnimatedEmoji animatedEmoji;');
    linea(schemaFilas, 49275, 'public String emoji;');
    linea(schemaFilas, 2374, '@Nullable public Sticker sticker;');
    // Java los declara en camelCase; el JSON de TDLib los entrega en snake_case, que es lo que lee la proyección.
    expect(extras.slice(369, 375).join(' ')).toContain('animated_emoji');
  });
});

describe('el medio, con los tres brazos del puente', () => {
  it('sale de `stickerMedia`, no de un archivo inventado', () => {
    linea(proyeccion, 196, 'export function stickerMedia(sticker: Td | undefined): WebMedia | undefined {');
    linea(instantanea, 446, 'JSONObject sticker(TdApi.Sticker sticker)throws Exception{');
    linea(instantanea, 447, 'media.register(sticker.sticker,"image/webp","image",sticker.emoji)');
    linea(instantanea, 448, 'application/x-tgsticker');
    linea(instantanea, 451, '.put("animated",true)');
    linea(instantanea, 453, 'return thumbnail(sticker.thumbnail,sticker.emoji)');
    expect(pruebasApi).toContain("media!.kind).toBe('sticker')");
    expect(pruebasApi).toContain('video.animated).toBe(true)');
  });

  it('sin sticker no hay medio: la carta sale con dos claves', () => {
    linea(tarjeta, 98, 'private static JSONObject asset(NativeSnapshot dto, TdApi.Sticker sticker, boolean protect) throws Exception {');
    linea(tarjeta, 99, 'return sticker == null ? null : restricted(dto, dto.sticker(sticker), protect);');
    linea(extras, 374, '...(media ? { media } : {})');
    expect(pruebasApi).toContain("toEqual({ kind: 'animatedEmoji', emoji: '🥶', interactive: true })");
  });

  it('el chat protegido marca el archivo como no exportable', () => {
    linea(tarjeta, 103, 'if (file != null && protect) {');
    linea(tarjeta, 105, 'file.put("exportable", false);');
    linea(extras, 373, 'const media = protect && sticker ? { ...sticker, exportable: false } : sticker;');
    linea(proyeccion, 6, 'exportable?: boolean');
    // Lo que no viaja: el almacén de la web no tiene la marca de `NativeSnapshot.protect`, solo la pantalla la lee.
    expect(text('../../api/src/telegram/web-images.ts')).not.toContain('exportable');
    expect(text('./MediaView.tsx')).toContain('media.exportable!==false');
  });
});

describe('las guardas y el silencio', () => {
  it('las seis guardas caben en la frase del puente', () => {
    linea(puente, 397, 'TdApi.Message source=message(params);');
    linea(puente, 398, 'TdApi.Chat chat=session.chat(source.chatId);');
    linea(puente, 399, 'if(MessageExtras.temporary(source)||!(source.content instanceof TdApi.MessageAnimatedEmoji)');
    linea(puente, 400, '||!source.canBeSaved||chat==null||chat.hasProtectedContent||chat.type instanceof TdApi.ChatTypeSecret){');
    linea(puente, 401, 'answer.fail("Este emoji no tiene un efecto interactivo disponible.");');
    linea(extras, 361, "export const EMOJI_NO_EFFECT = 'Este emoji no tiene un efecto interactivo disponible.';");
    linea(extras, 384, "return extrasTemporary(message) || String(message?.content?._ ?? '') !== 'messageAnimatedEmoji'");
    linea(extras, 385, "|| message?.can_be_saved === false || !chat || chat.has_protected_content === true || chat.type?._ === 'chatTypeSecret';");
  });

  it('el brazo niega antes de tocar, y la lectura es fresca', () => {
    linea(brazos, 4193, "const message = await invoke({ _: 'getMessage', chat_id: target, message_id });");
    linea(brazos, 4194, "const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });");
    linea(brazos, 4195, "const chat = await invoke({ _: 'getChat', chat_id: target });");
    linea(brazos, 4196, 'if (emojiPlayBlocked({ ...message, can_be_saved: properties.can_be_saved ?? message.can_be_saved }, chat)) invalid(EMOJI_NO_EFFECT);');
    linea(brazos, 4198, 'try {');
    // `can_be_saved` sale de las propiedades, la misma fuente que eligió el brazo de la ubicación en la ronda DN.
    linea(brazos, 1564, "const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });");
  });

  it('los cuatro caminos que Android contesta `ok(null)` salen en `null`', () => {
    linea(puente, 405, 'if(!currentAccount()||answer.owner!=session.selfId||source.chatId!=session.activeChat){answer.ok(null);return;}');
    linea(puente, 406, 'try{answer.ok(sticker==null?null:dto.sticker(sticker));}');
    linea(puente, 407, 'catch(Exception ignored){answer.ok(null);}');
    linea(puente, 408, 'error->answer.ok(null)); // TDLib returns 404 when only the normal animation is available.');
    linea(brazos, 4200, 'return context.activeId() !== target ? null : stickerMedia(sticker) ?? null;');
    linea(brazos, 4201, '} catch { return null; }');
    expect(pruebasApi).toContain('resolves.toBeNull()');
    expect(pruebasApi).toContain("new Error('Not found: MESSAGE_NOT_FOUND')");
  });

  it('el clic lleva los dos ids y nada más', () => {
    linea(puente, 404, 'session.perform(new TdApi.ClickAnimatedEmojiMessage(source.chatId,source.id),sticker->{');
    linea(extras, 390, "return { _: 'clickAnimatedEmojiMessage', chat_id: chat, message_id: message };");
    linea(brazos, 4199, 'const sticker = await invoke(clickEmojiQuery(target, message_id));');
    linea(schemaFilas, 113284, 'public static class ClickAnimatedEmojiMessage extends Function<Sticker> {');
    linea(schemaFilas, 82038, 'public static class Sticker extends Object {');
  });
});

describe('la pantalla, que ya estaba escrita', () => {
  it('la carta se pinta con las tres claves y el botón solo donde es interactiva', () => {
    linea(pantalla, 72, "function AnimatedEmoji({message,run}:{message:Message;run?:Run}) {");
    linea(pantalla, 76, "if(extra?.kind!=='animatedEmoji')return null;");
    linea(pantalla, 77, 'const art=(effect??extra.media);');
    linea(pantalla, 84, 'return extra.interactive&&run');
    linea(pantalla, 86, '<span className="message-emoji-art" role="img"');
  });

  it('el toque manda la fila y, si vuelve un medio, replaya con él', () => {
    linea(pantalla, 81, "const animation=await run?.<Media>('message.emoji.play',{id:message.id});");
    linea(pantalla, 82, 'if(animation?.id){setEffect(animation);replay(value=>value+1);}');
    // La respuesta `null` del brazo no toca el estado: la animación que ya estaba sigue en pantalla.
    expect(pantalla.slice(78, 83).join(' ')).not.toContain('setEffect(null)');
  });
});
