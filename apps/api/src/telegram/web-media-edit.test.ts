import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  MEDIA_ALBUM_TYPE, MEDIA_ANIMATION, MEDIA_AUDIO, MEDIA_CHANGED, MEDIA_DOCUMENT, MEDIA_NONE, MEDIA_NOT_MEDIA,
  MEDIA_PHOTO, MEDIA_REFUSED, MEDIA_VIDEO, currentKindOf, exchangeableInAlbum, mediaEditProblem, staleUpload, wantedKindOf,
} from './web-media-edit';

const java = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n').split('\n');
const puente = java('../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/MessageMediaEdit.java');
const brazo = java('../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const esquema = java('../../../../apps/mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java');

describe('los cinco medios que admite el cambio', () => {
  it('`currentKind` solo conoce foto, vídeo, animación, audio y documento', () => {
    for (const [contenido, clase] of [['messagePhoto', MEDIA_PHOTO], ['messageVideo', MEDIA_VIDEO], ['messageAnimation', MEDIA_ANIMATION], ['messageAudio', MEDIA_AUDIO], ['messageDocument', MEDIA_DOCUMENT]] as const) {
      expect(currentKindOf({ _: contenido })).toBe(clase);
    }
  });
  it('todo lo demás sale vacío, igual que en el puente', () => {
    for (const contenido of ['messageText', 'messageVoiceNote', 'messageVideoNote', 'messageSticker', 'messagePoll', 'messageContact', 'messageLocation', 'messageStory', 'messageGift', 'messageInvoice', 'messageAlbum']) {
      expect(currentKindOf({ _: contenido })).toBe(MEDIA_NONE);
    }
    expect(currentKindOf(undefined)).toBe(MEDIA_NONE);
    expect(currentKindOf({})).toBe(MEDIA_NONE);
  });
  it('el nombre de cada clase es el del puente, renglón por renglón', () => {
    for (const [at, valor] of [[32, MEDIA_PHOTO], [33, MEDIA_VIDEO], [34, MEDIA_ANIMATION], [35, MEDIA_AUDIO], [36, MEDIA_DOCUMENT]] as const) {
      expect(puente[at - 1], `MessageMediaEdit.java:${at}`).toContain(`"${valor}"`);
    }
    expect(puente[37], 'el vacío de `:38`').toContain('static final String NONE = "";');
  });
});

describe('la clase del archivo que entra', () => {
  it('el GIF es animación, como decide el puente', () => {
    expect(wantedKindOf('image/gif')).toBe(MEDIA_ANIMATION);
    expect(wantedKindOf('IMAGE/GIF')).toBe(MEDIA_ANIMATION);
  });
  it('las tres fotos de siempre son foto', () => {
    for (const mime of ['image/jpeg', 'image/png', 'image/webp']) expect(wantedKindOf(mime)).toBe(MEDIA_PHOTO);
  });
  it('cualquier vídeo es vídeo y cualquier audio es audio', () => {
    for (const mime of ['video/mp4', 'video/webm', 'video/quicktime']) expect(wantedKindOf(mime)).toBe(MEDIA_VIDEO);
    for (const mime of ['audio/mpeg', 'audio/ogg', 'audio/mp4']) expect(wantedKindOf(mime)).toBe(MEDIA_AUDIO);
  });
  it('el resto es documento: ningún archivo se queda sin tipo', () => {
    for (const mime of ['application/pdf', 'text/plain', '', 'image/heic', 'image/svg+xml', 'image/tiff']) expect(wantedKindOf(mime), mime).toBe(MEDIA_DOCUMENT);
    expect(wantedKindOf(undefined)).toBe(MEDIA_DOCUMENT);
    expect(wantedKindOf(null)).toBe(MEDIA_DOCUMENT);
  });
});

describe('la pareja que puede cambiarse dentro de un álbum', () => {
  it('foto y vídeo, en los dos sentidos', () => {
    expect(exchangeableInAlbum(MEDIA_PHOTO, MEDIA_VIDEO)).toBe(true);
    expect(exchangeableInAlbum(MEDIA_VIDEO, MEDIA_PHOTO)).toBe(true);
    expect(exchangeableInAlbum(MEDIA_PHOTO, MEDIA_PHOTO)).toBe(true);
    expect(exchangeableInAlbum(MEDIA_VIDEO, MEDIA_VIDEO)).toBe(true);
  });
  it('ninguna otra entra', () => {
    for (const pareja of [[MEDIA_ANIMATION, MEDIA_PHOTO], [MEDIA_PHOTO, MEDIA_ANIMATION], [MEDIA_AUDIO, MEDIA_VIDEO], [MEDIA_DOCUMENT, MEDIA_PHOTO], [MEDIA_NONE, MEDIA_PHOTO]] as const) {
      expect(exchangeableInAlbum(pareja[0], pareja[1]), `${pareja[0]}→${pareja[1]}`).toBe(false);
    }
  });
});

describe('el orden de las tres negativas', () => {
  it('sin medio no hay nada que preguntar: manda la forma sobre el permiso', () => {
    expect(mediaEditProblem(false, MEDIA_NONE, MEDIA_PHOTO, 0)).toBe(MEDIA_NOT_MEDIA);
  });
  it('con medio y sin permiso, la frase es la del permiso', () => {
    expect(mediaEditProblem(false, MEDIA_PHOTO, MEDIA_PHOTO, 0)).toBe(MEDIA_REFUSED);
    expect(mediaEditProblem(false, MEDIA_DOCUMENT, MEDIA_DOCUMENT, 9)).toBe(MEDIA_REFUSED);
  });
  it('la restricción del álbum es la última, y solo con álbum', () => {
    expect(mediaEditProblem(true, MEDIA_PHOTO, MEDIA_ANIMATION, 55)).toBe(MEDIA_ALBUM_TYPE);
    expect(mediaEditProblem(true, MEDIA_PHOTO, MEDIA_ANIMATION, 0)).toBeUndefined();
    expect(mediaEditProblem(true, MEDIA_ANIMATION, MEDIA_PHOTO, 55)).toBe(MEDIA_ALBUM_TYPE);
  });
  it('las cuatro ramas que pasan', () => {
    expect(mediaEditProblem(true, MEDIA_PHOTO, MEDIA_VIDEO, 55)).toBeUndefined();
    expect(mediaEditProblem(true, MEDIA_VIDEO, MEDIA_PHOTO, 55)).toBeUndefined();
    expect(mediaEditProblem(true, MEDIA_AUDIO, MEDIA_DOCUMENT, 0)).toBeUndefined();
    expect(mediaEditProblem(true, MEDIA_DOCUMENT, MEDIA_DOCUMENT, 0)).toBeUndefined();
  });
  it('el orden está escrito en el puente, no deducido', () => {
    expect(puente[81], '`problem` de `:82`').toMatch(/current\.equals\(NONE\)\) return NOT_MEDIA/);
    expect(puente[82], '`problem` de `:83`').toMatch(/!canEditMedia\) return REFUSED/);
    expect(puente[83], '`problem` de `:84`').toMatch(/mediaAlbumId != 0 && !exchangeableInAlbum\(current, wanted\)\) return ALBUM_TYPE/);
    expect(puente[84], 'el `return null` de `:85`').toContain('return null');
  });
});

describe('el sello de la conversación', () => {
  it('otro chat es la frase de cambio, la misma de los tres casos del puente', () => {
    expect(staleUpload('999', '100')).toBe(MEDIA_CHANGED);
  });
  it('el mismo chat no estorba', () => {
    expect(staleUpload('100', '100')).toBeUndefined();
  });
  it('sin sello el vale es del panel de adjuntos, no de otra conversación', () => {
    for (const sello of [undefined, '', null]) expect(staleUpload(sello, '100')).toBeUndefined();
  });
  it('la guarda del puente es una sola línea con sus tres motivos', () => {
    expect(brazo[4710], '`NativeBridge.java:4711`').toContain('item.chat!=message.chatId');
    expect(brazo[4710]).toContain('MessageMediaEdit.CHANGED');
    expect(brazo[4710]).toContain('item.account!=session.selfId');
  });
});

describe('las cuatro frases, copiadas del puente', () => {
  it('cada frase está escrita tal cual en su renglón', () => {
    for (const [at, frase] of [[41, MEDIA_REFUSED], [43, MEDIA_NOT_MEDIA], [45, MEDIA_ALBUM_TYPE], [47, MEDIA_CHANGED]] as const) {
      expect(puente[at - 1], `MessageMediaEdit.java:${at}`).toContain(frase);
    }
  });
  it('ninguna se reescribe para la web', () => {
    expect(MEDIA_NOT_MEDIA).toBe('Este mensaje no tiene un medio que se pueda sustituir.');
    expect(MEDIA_REFUSED).toBe('Telegram no permite cambiar el medio de este mensaje.');
    expect(MEDIA_ALBUM_TYPE).toBe('Dentro de un álbum solo se puede cambiar una foto por un vídeo, o un vídeo por una foto.');
    expect(MEDIA_CHANGED).toBe('La conversación cambió. Vuelve a elegir el archivo.');
  });
});

describe('lo que la web no copia del teléfono', () => {
  it('el puente pregunta el permiso con `getMessageProperties`, y la web también', () => {
    expect(brazo[4714], 'el `perform` de `:4715`').toContain('TdApi.GetMessageProperties(chatId,messageId)');
    expect(brazo[4715], 'la llamada a `problem` de `:4716`').toContain('props.canEditMedia');
    expect(esquema[54712], 'el campo del esquema de `:54713`').toContain('canEditMedia');
    expect(esquema[120728], 'la función de `:120729`').toContain('class EditMessageMedia');
  });
  it('la web clasifica cualquier imagen como foto al construir, y la guarda usa la regla estricta', () => {
    expect(wantedKindOf('image/heic')).toBe(MEDIA_DOCUMENT);
    expect(wantedKindOf('image/svg+xml')).toBe(MEDIA_DOCUMENT);
  });
  it('el brazo no escribe nada cuando alguna guarda falla', () => {
    const problema = mediaEditProblem(true, MEDIA_PHOTO, MEDIA_DOCUMENT, 55);
    expect(problema).toBe(MEDIA_ALBUM_TYPE);
    expect(mediaEditProblem(true, MEDIA_PHOTO, MEDIA_DOCUMENT, 0)).toBeUndefined();
  });
});
