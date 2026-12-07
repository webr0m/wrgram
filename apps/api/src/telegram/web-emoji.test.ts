import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { EMOJI_NO_EFFECT, clickEmojiQuery, emojiCard, emojiPlayBlocked, messageExtra } from './web-extras';
import { executeWebOperation, type WebOperationContext } from './web-operations';

/**
 * La ronda DU porta el emoji animado del mensaje: la carta de `MessageExtras.card:58-62` y el clic de
 * `playMessageEmoji` (`NativeBridge.java:396-408`).
 *
 * **Qué faltaba.** `MessageExtraCard.tsx:71-88` está escrito desde la ronda de las tarjetas y llama al nombre en
 * `:81`; el puente lo despacho en `:701`. Lo que no existía era el brazo —el nombre caía en «no tiene integración
 * web»— y, antes, la proyección: `messageExtra` devolvía nada para `messageAnimatedEmoji` porque el medio pedía la
 * misma decisión de archivo protegido que Android toma en `asset:98-99`. Sin carta no hay botón, y sin botón nadie
 * llegaba a llamar.
 *
 * **Qué se prueba aquí.** Que la carta sale con las tres claves que la pantalla tipa en `contract.ts:165` —glifo,
 * medio e interactividad—, con el `✨` de `:60` cuando Telegram no escribió ninguno y con los tres brazos de
 * `NativeSnapshot.sticker:446-453` detrás (webp como imagen, tgs como calcomanía, webm como vídeo animado); que
 * bajo protección la carta deja de ser interactiva y el archivo sale con `exportable:false`, que es lo que hace
 * `restricted:102-108`; que las seis guardas del puente (`:399-400`) caben en una sola frase, la suya, palabra por
 * palabra; y que el brazo llama a `ClickAnimatedEmojiMessage` con los dos ids y se calla ante cualquier fallo,
 * porque Android responde `ok(null)` —no un error— al 404, a la cuenta que cambió y al chat que dejó de estar
 * abierto.
 *
 * **Lo que no viaja.** `dto.protect(id)` (`NativeSnapshot.java:469-477`) marca el archivo como no exportable en el
 * almacén de medios del teléfono; el `WebImageStore` de la web no tiene esa marca, así que `exportable:false` corta
 * la salida en la pantalla pero no en la ruta de bytes. El `requireAccount()` de `message(params)` (`:364`) y su
 * búsqueda en `searchResults` son aquí el estado preparado del despacho y la lectura fresca de `getMessage`. Y
 * `answer.owner != session.selfId`, que en la web se mide sobre el chat abierto al recibir el sticker.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const puente = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const tarjeta = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/MessageExtras.java');
const snapshot = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const tdapi = filas('../../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(source: string[], at: number, aguja: string): string {
  const fila = (source[at - 1]?.includes(aguja) ? source[at - 1] : source.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

const sticker = (over: Record<string, any> = {}) => ({
  _: 'sticker', emoji: '🥶', width: 128, height: 128, format: { _: 'stickerFormatWebp' },
  sticker: { id: 55, size: 2048, local: { is_downloading_completed: true } }, ...over,
});
const emojiMsg = (content: Record<string, any> = {}, over: Record<string, any> = {}) => ({
  _: 'message', id: 7, chat_id: '100', can_be_saved: true,
  content: { _: 'messageAnimatedEmoji', emoji: '🥶', animated_emoji: { _: 'animatedEmoji', sticker: sticker() }, ...content },
  ...over,
});
const chat = (over: Record<string, any> = {}) => ({ _: 'chat', id: '100', type: { _: 'chatTypePrivate' }, ...over });

describe('la carta que proyecta el mensaje', () => {
  it('sale con el glifo, la calcomanía y el permiso de tocar', () => {
    expect(emojiCard(emojiMsg(), false)).toEqual({
      kind: 'animatedEmoji', emoji: '🥶', interactive: true,
      media: { id: 55, ready: true, mime: 'image/webp', kind: 'image', name: '🥶', size: 2048, downloadLimit: 8 * 1024 * 1024, width: 128, height: 128 },
    });
    linea(tarjeta, 58, 'content instanceof TdApi.MessageAnimatedEmoji');
    linea(tarjeta, 60, 'kind("animatedEmoji")');
  });

  it('el glifo que Telegram no escribió sale con la ✨ del puente', () => {
    expect(emojiCard(emojiMsg({ emoji: '   ' }), false)!.emoji).toBe('✨');
    linea(tarjeta, 60, 'text(emoji.emoji, "✨")');
    linea(tdapi, 49275, 'public String emoji;');
  });

  it('las tres formas de `NativeSnapshot.sticker` salen con su clase de medio', () => {
    expect(emojiCard(emojiMsg({ animated_emoji: { sticker: sticker({ format: { _: 'stickerFormatWebp' } }) } }), false)!.media!.kind).toBe('image');
    expect(emojiCard(emojiMsg({ animated_emoji: { sticker: sticker({ format: { _: 'stickerFormatTgs' } }) } }), false)!.media!.kind).toBe('sticker');
    const video = emojiCard(emojiMsg({ animated_emoji: { sticker: sticker({ format: { _: 'stickerFormatWebm' } }) } }), false)!.media!;
    expect(video.kind).toBe('video');
    expect(video.animated).toBe(true);
    linea(snapshot, 447, 'StickerFormatWebp');
    linea(snapshot, 448, 'application/x-tgsticker');
    linea(snapshot, 451, '.put("animated",true)');
  });

  it('un chat protegido apaga el botón y marca el archivo como no exportable', () => {
    const carta = emojiCard(emojiMsg(), true)!;
    expect(carta.interactive).toBe(false);
    expect(carta.media!.exportable).toBe(false);
    linea(tarjeta, 62, '.put("interactive", !protect)');
    linea(tarjeta, 99, 'restricted(dto, dto.sticker(sticker), protect)');
    linea(tarjeta, 105, 'file.put("exportable", false)');
  });

  it('sin sticker no se inventa un medio vacío', () => {
    expect(emojiCard(emojiMsg({ animated_emoji: null }), false)).toEqual({ kind: 'animatedEmoji', emoji: '🥶', interactive: true });
    expect(emojiCard(emojiMsg({ animated_emoji: { sticker: { ...sticker(), sticker: { id: 0 } } } }), false)!.media).toBeUndefined();
    linea(tarjeta, 99, 'sticker == null ? null');
  });

  it('lo que no es un emoji animado no proyecta carta', () => {
    expect(emojiCard(emojiMsg({ _: 'messageText' }), false)).toBeUndefined();
    expect(emojiCard({ content: undefined }, false)).toBeUndefined();
    expect(clickEmojiQuery('100', 7)).toEqual({ _: 'clickAnimatedEmojiMessage', chat_id: '100', message_id: 7 });
    linea(tdapi, 113284, 'public static class ClickAnimatedEmojiMessage extends Function<Sticker> {');
    linea(tdapi, 49271, 'public AnimatedEmoji animatedEmoji;');
    linea(tdapi, 2374, '@Nullable public Sticker sticker;');
  });

  it('`messageExtra` ya devuelve la carta donde antes no devolvía nada', () => {
    expect(messageExtra(emojiMsg(), chat())).toMatchObject({ kind: 'animatedEmoji', emoji: '🥶', interactive: true });
    expect(messageExtra(emojiMsg(), chat({ has_protected_content: true }))).toMatchObject({ interactive: false });
    expect(messageExtra(emojiMsg(), chat({ type: { _: 'chatTypeSecret' } }))).toMatchObject({ interactive: false });
    expect(messageExtra(emojiMsg({}, { self_destruct_type: { _: 'selfDestructTypeTimed' } }), chat())).toBeUndefined();
  });
});

describe('las guardas del puente', () => {
  it.each<[string, Record<string, any>, Record<string, any> | undefined]>([
    ['la fila que se autodstruye', emojiMsg({}, { self_destruct_type: { _: 'selfDestructTypeTimed' } }), chat()],
    ['la fila efímera', emojiMsg({}, { ephemeral_content: { _: 'messageEphemeralContent' } }), chat()],
    ['el contenido que ya no es un emoji', emojiMsg({ _: 'messageText' }), chat()],
    ['el mensaje que no se puede guardar', emojiMsg({}, { can_be_saved: false }), chat()],
    ['el chat que no está', emojiMsg(), undefined],
    ['el chat protegido', emojiMsg(), chat({ has_protected_content: true })],
    ['el chat secreto', emojiMsg(), chat({ type: { _: 'chatTypeSecret' } })],
  ])('%s se niega', (_caso, mensaje, conversacion) => {
    expect(emojiPlayBlocked(mensaje, conversacion)).toBe(true);
  });

  it('un emoji normal de un chat abierto se deja tocar', () => {
    expect(emojiPlayBlocked(emojiMsg(), chat())).toBe(false);
    linea(puente, 397, 'TdApi.Message source=message(params);');
    linea(puente, 399, 'MessageExtras.temporary(source)');
    linea(puente, 400, '!source.canBeSaved||chat==null||chat.hasProtectedContent');
  });

  it('las siete situaciones caben en la frase del puente', () => {
    expect(EMOJI_NO_EFFECT).toBe('Este emoji no tiene un efecto interactivo disponible.');
    linea(puente, 401, `answer.fail("${EMOJI_NO_EFFECT}")`);
  });
});

describe('el brazo', () => {
  function contexto(trama: Record<string, any> = {}, ventana = { active: '100' }, alTocar?: () => void) {
    const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
      const clave = String(query._);
      if (clave === 'clickAnimatedEmojiMessage') alTocar?.();
      const value = Object.hasOwn(trama, clave) ? trama[clave]
        : clave === 'getMessage' ? emojiMsg() : clave === 'getMessageProperties' ? { can_be_saved: true } : clave === 'getChat' ? chat() : { _: 'ok' };
      if (value instanceof Error) throw value;
      return value as Record<string, any>;
    });
    const context = { invoke, activeId: () => ventana.active, selfId: () => '9' } as unknown as WebOperationContext;
    return { context, invoke, ventana };
  }
  const tocadas = (invoke: ReturnType<typeof vi.fn>) =>
    invoke.mock.calls.map(call => call[0]).filter((query: Record<string, any>) => query._ === 'clickAnimatedEmojiMessage');

  it('toca la fila que se está mirando y proyecta su calcomanía', async () => {
    const { context, invoke } = contexto({ clickAnimatedEmojiMessage: sticker() });
    await expect(executeWebOperation(context, 'message.emoji.play', { id: '7' })).resolves.toMatchObject({
      id: 55, mime: 'image/webp', kind: 'image', name: '🥶',
    });
    expect(tocadas(invoke)).toEqual([{ _: 'clickAnimatedEmojiMessage', chat_id: '100', message_id: 7 }]);
    linea(puente, 404, 'perform(new TdApi.ClickAnimatedEmojiMessage(source.chatId,source.id)');
    linea(tdapi, 82038, 'public static class Sticker extends Object {');
  });

  it('el 404 con el que TDLib responde a veces se contesta en silencio', async () => {
    const { context } = contexto({ clickAnimatedEmojiMessage: new Error('Not found: MESSAGE_NOT_FOUND') });
    await expect(executeWebOperation(context, 'message.emoji.play', { id: '7' })).resolves.toBeNull();
    linea(puente, 408, 'error->answer.ok(null)');
  });

  it('la conversación que dejó de estar abierta no recibe un sticker de otro chat', async () => {
    const ventana = { active: '100' };
    const { context } = contexto({ clickAnimatedEmojiMessage: sticker() }, ventana, () => { ventana.active = '101'; });
    await expect(executeWebOperation(context, 'message.emoji.play', { id: '7' })).resolves.toBeNull();
    linea(puente, 405, 'source.chatId!=session.activeChat');
  });

  it('un sticker sin archivo no se devuelve a medias', async () => {
    const { context } = contexto({ clickAnimatedEmojiMessage: { _: 'sticker', emoji: '🥶', format: { _: 'stickerFormatTgs' }, sticker: { id: 0 } } });
    await expect(executeWebOperation(context, 'message.emoji.play', { id: '7' })).resolves.toBeNull();
    linea(puente, 406, 'answer.ok(sticker==null?null:dto.sticker(sticker))');
  });

  it('las guardas niegan antes de tocar, con la frase de Android', async () => {
    const protegido = contexto({ getChat: chat({ has_protected_content: true }) });
    await expect(executeWebOperation(protegido.context, 'message.emoji.play', { id: '7' })).rejects.toThrow(EMOJI_NO_EFFECT);
    expect(tocadas(protegido.invoke)).toHaveLength(0);
    const ausente = contexto({ getChat: null });
    await expect(executeWebOperation(ausente.context, 'message.emoji.play', { id: '7' })).rejects.toThrow(EMOJI_NO_EFFECT);
    expect(tocadas(ausente.invoke)).toHaveLength(0);
  });

  it('la guarda lee `can_be_saved` de las propiedades del mensaje, como el brazo de la ubicación', async () => {
    const { context, invoke } = contexto({ getMessageProperties: { can_be_saved: false } });
    await expect(executeWebOperation(context, 'message.emoji.play', { id: '7' })).rejects.toThrow(EMOJI_NO_EFFECT);
    expect(invoke).toHaveBeenCalledWith({ _: 'getMessageProperties', chat_id: '100', message_id: 7 });
    expect(tocadas(invoke)).toHaveLength(0);
  });
});
