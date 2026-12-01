import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  TGS_MIME, WEB_DOC_LIMIT, WEB_IMAGE_LIMIT, WEB_STICKER_LIMIT, documentMedia, mediaKind, mediaMime, messageAnimationMedia,
  messageAudioMedia, messageDocumentMedia, messageMedia, messagePhotoMedia, messageStickerMedia, messageVideoMedia,
  messageVideoNoteMedia, messageVoiceNoteMedia, stickerMedia,
} from './web-media';

const java = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const snapshot = java('../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const bridge = java('../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const store = java('../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeMediaStore.java');

/**
 * Rondas DF y DG · la proyección de un documento.
 *
 * La tabla de sufijos, la regla del tipo y la raya de los 64 MB se leen del archivo de Android en vez de copiarse
 * aquí: si el puente cambia de opinión, esta prueba se rompe en lugar de seguir describiendo un cliente que ya no
 * existe. Lo que manda Telegram siempre, nunca lo que escribe quien visita.
 */
describe('ronda DF · el mime del documento lo decide Telegram con la tabla de Android', () => {
  it('cada sufijo que Android reconoce llega al mismo mime en la web', () => {
    const linea = snapshot[443] ?? '';
    expect(linea, 'NativeSnapshot.java:444 ya no es `mediaMime`').toContain('static String mediaMime(');
    // `if(filename.endsWith(".jpg")||filename.endsWith(".jpeg"))return "image/jpeg";` → los dos sufijos, un mime.
    const pares: [string, string][] = linea.split('if(').slice(1).flatMap(sentencia => {
      const mime = /return "([^"]+)"/.exec(sentencia)?.[1];
      const sufijos = [...sentencia.matchAll(/endsWith\("\.([a-z0-9]+)"\)/g)].map(match => `.${match[1]}`);
      return mime ? sufijos.map(sufijo => [sufijo, mime] as [string, string]) : [];
    });
    expect(pares).toHaveLength(17);
    for (const [sufijo, mime] of pares) expect(mediaMime('', `documento${sufijo}`), sufijo).toBe(mime);
  });

  it('el mime de medio manda sobre el nombre y lo desconocido se queda como vino', () => {
    const muestras: [string, string, string][] = [
      ['IMAGE/JPEG', 'g.jpg', 'image/jpeg'],
      ['video/mp4', 'clip.bin', 'video/mp4'],
      ['application/pdf', 'factura.pdf', 'application/pdf'],
      ['text/vcard', 'contacto.vcf', 'text/vcard'],
      ['image/svg+xml', 'logo.svg', 'image/svg+xml'],
      ['', 'legible.txt', 'application/octet-stream'],
      ['   ', 'sin-nombre', 'application/octet-stream'],
    ];
    for (const [mime, nombre, esperado] of muestras) expect(mediaMime(mime, nombre), `${mime} · ${nombre}`).toBe(esperado);
  });

  it('la web normaliza a minúsculas el mime que Android devuelve tal cual', () => {
    // `mediaMime` (`NativeSnapshot.java:444`) solo baja a minúsculas cuando pasa la raya de `image|video|audio`; el
    // resto lo entrega como lo escribió Telegram. Aquí el mime acaba en `Content-Type` y decide la clase del
    // archivo, así que todo sale normalizado: una diferencia deliberada, no un descuelgue de la tabla.
    expect(mediaMime('Application/PDF', 'factura.PDF')).toBe('application/pdf');
    expect(mediaMime('IMAGE/PNG', 'x.bin')).toBe('image/png');
  });
});

describe('ronda DF · lo que la proyección anuncia de un documento', () => {
  const doc = (over: Record<string, any> = {}) => ({
    file_name: 'informe.pdf', mime_type: 'application/pdf',
    document: { id: 30, size: 4096, local: { is_downloading_completed: false } }, ...over,
  });

  it('id, mime, nombre y techo salen de lo que dijo Telegram', () => {
    expect(documentMedia(doc())).toMatchObject({
      id: 30, kind: 'file', mime: 'application/pdf', name: 'informe.pdf', size: 4096, ready: false,
      downloadLimit: WEB_DOC_LIMIT,
    });
  });

  it('una foto enviada como documento sigue siendo foto y cabe en el techo de las imágenes', () => {
    const media = documentMedia(doc({
      file_name: 'playa.jpg', mime_type: '',
      document: { id: 31, size: 2048, local: { is_downloading_completed: true } },
    }));
    expect(media).toMatchObject({ kind: 'image', mime: 'image/jpeg', ready: true, downloadLimit: WEB_IMAGE_LIMIT });
  });

  it('el `expected_size` de TDLib vale cuando el tamaño real aún no llegó', () => {
    expect(documentMedia(doc({ document: { id: 33, expected_size: 9000 } }))?.size).toBe(9000);
  });

  it('sin id no hay documento que proyectar: la ruta valida hasta el entero de TDLib', () => {
    expect(documentMedia(undefined)).toBeUndefined();
    expect(documentMedia({ file_name: 'x.bin', mime_type: '', document: {} })).toBeUndefined();
    expect(documentMedia(doc({ document: { id: 2147483648, size: 10 } }))).toBeUndefined();
    expect(documentMedia(doc({ document: { id: -4, size: 10 } }))).toBeUndefined();
  });

  it('la miniatura que recorta TDLib viaja con su propio id descargable', () => {
    const media = documentMedia(doc({
      thumbnail: { format: { _: 'thumbnailFormatJpeg' }, width: 200, height: 200, file: { id: 32, size: 500 } },
    }));
    expect(media?.thumbnail).toMatchObject({ id: 32, mime: 'image/jpeg', kind: 'image', width: 200, height: 200 });
  });

  it('una miniatura `tgs` o `webm` sale con su clase, no disfrazada de foto', () => {
    // La ronda DG abrió la tabla a los siete formatos de `NativeSnapshot.thumbnail` (`NativeSnapshot.java:461`):
    // `MediaView.tsx:155` ya espera un `application/x-tgsticker` para `TgsSticker` y un `video/…` para el `<video>`.
    const tgs = documentMedia(doc({
      thumbnail: { format: { _: 'thumbnailFormatTgs' }, width: 128, height: 128, file: { id: 34, size: 900 } },
    }));
    expect(tgs?.thumbnail).toMatchObject({ id: 34, kind: 'sticker', mime: 'application/x-tgsticker', downloadLimit: WEB_STICKER_LIMIT });
    const webm = documentMedia(doc({
      thumbnail: { format: { _: 'thumbnailFormatWebm' }, width: 320, height: 240, file: { id: 35, size: 4000 } },
    }));
    expect(webm?.thumbnail).toMatchObject({ id: 35, kind: 'video', mime: 'video/webm', downloadLimit: WEB_DOC_LIMIT });
  });

  it('un nombre de miles de caracteres se corta a 512', () => {
    expect(documentMedia(doc({ file_name: `${'n'.repeat(600)}.txt` }))?.name).toHaveLength(513); // HH: el corte de 512 lleva el punto de `NativeSnapshot.java:552`.
  });

  it('un vídeo o un audio enviado como documento se clasifica como lo que es', () => {
    // La ronda DG ensanchó `WebMedia.kind`: la regla es `mediaKind` (`NativeSnapshot.java:445`) y el nombre hace de
    // tabla cuando Telegram no anunció mime, así que `clip.mp4` es vídeo igual que `video/mp4` a secas.
    expect(documentMedia(doc({ file_name: 'concierto.mp3', mime_type: '' }))?.kind).toBe('audio');
    expect(documentMedia(doc({ file_name: 'clip.mp4', mime_type: '' }))?.kind).toBe('video');
    expect(documentMedia(doc({ file_name: 'sin-nombre', mime_type: 'audio/ogg' }))?.kind).toBe('audio');
    expect(documentMedia(doc({ file_name: 'película.mkv', mime_type: '' }))?.kind).toBe('video');
  });

  it('los tres tipos viajan con el techo del documento, no con el de la foto', () => {
    for (const nombre of ['clip.mp4', 'concierto.mp3', 'informe.pdf']) {
      expect(documentMedia(doc({ file_name: nombre, mime_type: '' })), nombre).toMatchObject({ downloadLimit: WEB_DOC_LIMIT });
    }
  });
});

describe('ronda DG · mediaKind es la regla de Android, leída de su línea', () => {
  const linea = snapshot[444] ?? '';

  it('la firma de Android está en la línea que la prueba cita', () => {
    expect(linea, 'NativeSnapshot.java:445 ya no es `mediaKind`').toContain('static String mediaKind(String mime,String fallback)');
  });

  it('los cuatro brazos, en el mismo orden de decisión', () => {
    expect(linea).toContain('mime.startsWith("image/")||mime.startsWith("video/")||mime.startsWith("audio/")');
    expect(linea).toContain('mime.startsWith("image/")?"image":mime.startsWith("audio/")?"audio":"video"');
    for (const [mime, kind] of [
      ['image/png', 'image'], ['video/mp4', 'video'], ['audio/mpeg', 'audio'], ['application/pdf', 'file'],
      ['application/zip', 'file'], ['', 'file'], ['text/plain', 'file'],
    ] as const) expect(mediaKind(mime, 'file'), mime).toBe(kind);
  });

  it('Windows clasifica igual: la tabla del registro está en sus líneas', () => {
    const registry = java('../../../apps/desktop/src/WRGram.Desktop/MediaRegistry.cs');
    expect(registry[267], 'MediaRegistry.cs:268').toContain('if (mime.StartsWith("image/")) return "image";');
    expect(registry[268], 'MediaRegistry.cs:269').toContain('if (mime.StartsWith("video/")) return "video";');
    expect(registry[269], 'MediaRegistry.cs:270').toContain('if (mime.StartsWith("audio/")) return "audio";');
    expect(registry[270], 'MediaRegistry.cs:271').toContain('return "file";');
  });
});

describe('ronda DF · el mensaje que trae un documento', () => {
  const mensaje = (content: Record<string, any>, over: Record<string, any> = {}) => ({ content, ...over });
  const document = { file_name: 'planos.zip', mime_type: 'application/zip', document: { id: 40, size: 1024 } };

  it('un documento se proyecta y se le reconoce el ZIP por el mime', () => {
    expect(messageDocumentMedia(mensaje({ _: 'messageDocument', document }))).toMatchObject({ id: 40, mime: 'application/zip', name: 'planos.zip' });
  });

  it('lo autodestructible y lo efímero no salen: la misma raya que en la foto', () => {
    // `NativeSnapshot.java:225` deja `media` fuera del mensaje temporal, y el caché del navegador no sabe de plazos.
    const base = mensaje({ _: 'messageDocument', document });
    expect(messageDocumentMedia({ ...base, self_destruct_in: 10 })).toBeUndefined();
    expect(messageDocumentMedia({ ...base, self_destruct_type: { _: 'messageSelfDestructTypeImmediately' } })).toBeUndefined();
    expect(messageDocumentMedia({ ...base, ephemeral_content: { _: 'ephemeralMessage' } })).toBeUndefined();
    expect(messageDocumentMedia(mensaje({ _: 'messagePhoto', photo: {} }))).toBeUndefined();
  });

  it('`messageMedia` sirve lo que el mensaje traiga: la foto primero y el documento después', () => {
    const photo = mensaje({ _: 'messagePhoto', photo: { sizes: [{ width: 320, height: 240, photo: { id: 41, size: 900 } }] } });
    expect(messageMedia(photo)).toMatchObject({ id: 41, kind: 'image' });
    expect(messageMedia(mensaje({ _: 'messageDocument', document }))).toMatchObject({ id: 40, kind: 'file' });
    expect(messageMedia(mensaje({ _: 'messageText', text: { text: 'solo texto' } }))).toBeUndefined();
    // Una foto y un documento no conviven en el mismo contenido: la prioridad solo decide entre las dos funciones.
    expect(messagePhotoMedia(photo)?.id).toBe(41);
  });
});

describe('ronda DF · las dos cotas, medidas en el archivo de Android', () => {
  it('el límite del índice ZIP es independiente del límite de descarga de Telegram', () => {
    expect(bridge[5240], 'NativeBridge.java:5241 ya no es la raya del ZIP').toContain('64L*1024*1024');
    expect(WEB_DOC_LIMIT).toBe(4000 * 1024 * 1024);
  });

  it('la web admite los archivos de cuatro GB que pueden recibir cuentas gratuitas y Premium', () => {
    expect(store[28], 'NativeMediaStore.java:29 ya no es el techo de TDLib').toContain('4096L*MB');
    expect(WEB_DOC_LIMIT).toBe(4000 * 1024 * 1024);
    expect(WEB_DOC_LIMIT).toBeGreaterThan(WEB_IMAGE_LIMIT);
  });

  it('el techo del documento viaja en la proyección para que la interfaz lo lea, no lo adivine', () => {
    expect(documentMedia({ file_name: 'película.mkv', mime_type: '', document: { id: 44, size: 700 * 1024 * 1024 } }))
      .toMatchObject({ kind: 'video', downloadLimit: WEB_DOC_LIMIT });
  });
});

/**
 * Ronda DG · el mensaje multimedia entero.
 *
 * `NativeSnapshot.contentMedia` (`NativeSnapshot.java:396-405`) decide qué se proyecta de un mensaje probando sus
 * brazos en orden, y hasta aquí la web solo tenía dos: la foto y el documento. Un vídeo, un GIF, un audio, una nota
 * de voz, un videomensaje o un sticker `tgs` no llegaban nunca a `/media/:id`. Lo que se comprueba abajo es el orden
 * del puente, la clase y el mime que sale de cada brazo y las dos negativas que comparten todos: la efímera
 * (`:225`) y el archivo sin id (`NativeMediaStore.java:57`).
 */
describe('ronda DG · los ocho brazos de `contentMedia`, leídos en su orden', () => {
  it('el puente prueba foto, sticker, animación, vídeo, videomensaje, documento, audio y nota de voz', () => {
    for (const [linea, tipo] of [
      [398, 'MessagePhoto'], [399, 'MessageSticker'], [400, 'MessageAnimation'], [401, 'MessageVideo'],
      [402, 'MessageVideoNote'], [403, 'MessageDocument'], [404, 'MessageAudio'], [405, 'MessageVoiceNote'],
    ] as const) expect(snapshot[linea - 1], `NativeSnapshot.java:${linea}`).toContain(`content instanceof TdApi.${tipo}`);
  });

  it('cada contenido cae en su brazo y ninguno dos veces', () => {
    const mensaje = (_: string, content: Record<string, any>) => ({ content });
    const file = (id: number) => ({ id, size: 1024, local: { is_downloading_completed: false } });
    const casos: [Record<string, any>, string, string][] = [
      [{ _: 'messageVideo', video: { video: file(50), mime_type: 'video/mp4', file_name: 'playa.mp4' } }, 'video', 'playa.mp4'],
      [{ _: 'messageAnimation', animation: { animation: file(51), mime_type: 'video/mp4', file_name: 'baile.gif' } }, 'video', 'baile.gif'],
      [{ _: 'messageAudio', audio: { audio: file(52), mime_type: 'audio/mpeg', file_name: 'pista.mp3' } }, 'audio', 'pista.mp3'],
      [{ _: 'messageVoiceNote', voice_note: { voice: file(53), mime_type: 'audio/ogg' } }, 'audio', 'Nota de voz'],
      [{ _: 'messageVideoNote', video_note: { video: file(54) } }, 'video', 'Videomensaje'],
      [{ _: 'messageDocument', document: { document: file(55), mime_type: 'application/pdf', file_name: 'temario.pdf' } }, 'file', 'temario.pdf'],
      [{ _: 'messageSticker', sticker: { sticker: file(56), format: { _: 'stickerFormatTgs' }, emoji: '🥳' } }, 'sticker', '🥳'],
    ];
    for (const [content, kind, name] of casos) {
      const media = messageMedia(mensaje(content._, content));
      expect(media, content._).toMatchObject({ kind, name });
      expect(media?.id, content._).toBeGreaterThan(0);
    }
    expect(messageMedia(mensaje('messageText', { _: 'messageText', text: { text: 'solo texto' } }))).toBeUndefined();
  });
});

describe('ronda DG · vídeo, animación y videomensaje', () => {
  const file = (over: Record<string, any> = {}) => ({ id: 60, size: 4 * 1024 * 1024, local: { is_downloading_completed: true } , ...over });
  const video = { _: 'messageVideo', video: { video: file(), mime_type: '', file_name: 'concierto.mkv', duration: 214, width: 1920, height: 1080, thumbnail: { format: { _: 'thumbnailFormatJpeg' }, width: 320, height: 180, file: { id: 61, size: 20000 } } } };

  it('el mime del vídeo lo decide la tabla de sufijos cuando Telegram calla', () => {
    expect(messageVideoMedia({ content: video })).toMatchObject({
      id: 60, kind: 'video', mime: 'video/x-matroska', name: 'concierto.mkv', ready: true, downloadLimit: WEB_DOC_LIMIT,
    });
  });

  it('la miniatura que recorta TDLib acompaña al vídeo con su propio id', () => {
    expect(messageVideoMedia({ content: video })?.thumbnail).toMatchObject({ id: 61, kind: 'image', mime: 'image/jpeg' });
  });

  it('el vídeo circular no pregunta el mime: es `video/mp4` y se llama como lo nombra Android', () => {
    expect(messageVideoNoteMedia({ content: { _: 'messageVideoNote', video_note: { video: file({ id: 62 }) } } }))
      .toMatchObject({ id: 62, kind: 'video', mime: 'video/mp4', name: 'Videomensaje' });
  });

  it('un GIF sale animado y con las medidas que anunció TDLib', () => {
    const media = messageAnimationMedia({
      content: { _: 'messageAnimation', animation: { animation: file({ id: 63, size: 900_000 }), mime_type: 'video/mp4', file_name: 'gato', width: 480, height: 270 } },
    });
    expect(media).toMatchObject({ id: 63, kind: 'video', animated: true, width: 480, height: 270, name: 'gato' });
    // `NativeSnapshot.java:457`: el fallback de `animation()` es `video`, no `file`.
    expect(snapshot[456]).toContain('mediaKind(mime,"video")');
    expect(snapshot[457]).toContain('.put("animated",true).put("width",animation.width)');
  });

  it('sin archivo no hay vídeo que proyectar, igual que Android devuelve nulo', () => {
    expect(messageVideoMedia({ content: { _: 'messageVideo', video: { mime_type: 'video/mp4' } } })).toBeUndefined();
    expect(messageAnimationMedia({ content: { _: 'messageAnimation', animation: {} } })).toBeUndefined();
  });
});

describe('ronda DG · audio y nota de voz', () => {
  const audio = (over: Record<string, any> = {}) => ({
    content: { _: 'messageAudio', audio: { audio: { id: 70, size: 5 * 1024 * 1024 }, mime_type: 'audio/mpeg', file_name: 'maqueta.mp3', ...over } },
  });

  it('el audio viaja por la tubería de los documentos, con su nombre real', () => {
    expect(messageAudioMedia(audio())).toMatchObject({
      id: 70, kind: 'audio', mime: 'audio/mpeg', name: 'maqueta.mp3', downloadLimit: WEB_DOC_LIMIT,
    });
  });

  it('la portada del álbum es la miniatura, no una talla del archivo', () => {
    // `NativeSnapshot.java:404` pasa `albumCoverThumbnail` y `albumCoverMinithumbnail` a `preview()`.
    const media = messageAudioMedia(audio({
      album_cover_thumbnail: { format: { _: 'thumbnailFormatPng' }, width: 300, height: 300, file: { id: 71, size: 40000 } },
      album_cover_minithumbnail: { data: '/9j/AA==' },
    }));
    expect(media?.thumbnail).toMatchObject({ id: 71, kind: 'image', mime: 'image/png' });
    expect(media?.minithumbnail).toBe('data:image/jpeg;base64,/9j/AA==');
  });

  it('la nota de voz se llama como la llama Android y su ogg viene del nombre que el puente fija', () => {
    expect(snapshot[404], 'NativeSnapshot.java:405').toContain('mediaMime(value.mimeType,"voice.ogg"),"audio","Nota de voz"');
    const media = messageVoiceNoteMedia({ content: { _: 'messageVoiceNote', voice_note: { voice: { id: 72, size: 90_000 }, mime_type: '' } } });
    expect(media).toMatchObject({ id: 72, kind: 'audio', mime: 'audio/ogg', name: 'Nota de voz' });
  });
});

describe('ronda DG · los tres formatos de sticker', () => {
  const sticker = (format: string, over: Record<string, any> = {}) => ({
    sticker: { id: 80, size: 300_000 }, format: { _: format }, emoji: '🎉', width: 512, height: 512,
    thumbnail: { format: { _: 'thumbnailFormatJpeg' }, width: 128, height: 128, file: { id: 81, size: 9000 } }, ...over,
  });

  it('el `webp` es una imagen y cabe en el techo de las imágenes', () => {
    expect(stickerMedia(sticker('stickerFormatWebp'))).toMatchObject({
      id: 80, kind: 'image', mime: 'image/webp', name: '🎉', downloadLimit: WEB_IMAGE_LIMIT,
    });
  });

  it('el `tgs` sale como sticker animado con los dos megabytes de Android', () => {
    // `NativeSnapshot.java:448` lo registra con ese mime y esa clase; `NativeMediaStore.java:61` le pone el techo.
    expect(snapshot[447], 'NativeSnapshot.java:448').toContain('"application/x-tgsticker","sticker"');
    expect(store[60], 'NativeMediaStore.java:61').toContain('"application/x-tgsticker".equalsIgnoreCase(mimeTypes.get(id))?2L*MB');
    expect(stickerMedia(sticker('stickerFormatTgs'))).toMatchObject({
      id: 80, kind: 'sticker', mime: TGS_MIME, downloadLimit: WEB_STICKER_LIMIT, thumbnail: { id: 81, kind: 'image' },
    });
  });

  it('el `webm` es vídeo animado, no sticker', () => {
    expect(snapshot[450], 'NativeSnapshot.java:451').toContain('.put("animated",true).put("width",sticker.width)');
    expect(stickerMedia(sticker('stickerFormatWebm'))).toMatchObject({
      id: 80, kind: 'video', mime: 'video/webm', animated: true, width: 512, height: 512, downloadLimit: WEB_DOC_LIMIT,
    });
  });

  it('un formato que no es ninguno de los tres se queda con su miniatura fija', () => {
    expect(stickerMedia(sticker('stickerFormatWeChat', { sticker: undefined }))).toMatchObject({ id: 81, kind: 'image' });
  });
});

describe('ronda DG · lo que no sale', () => {
  const pieza = (id: number) => ({ id, size: 1024 });
  const contenidos: [string, Record<string, any>][] = [
    ['messageVideo', { _: 'messageVideo', video: { video: pieza(90), mime_type: 'video/mp4' } }],
    ['messageAnimation', { _: 'messageAnimation', animation: { animation: pieza(91), mime_type: 'video/mp4' } }],
    ['messageAudio', { _: 'messageAudio', audio: { audio: pieza(92), mime_type: 'audio/mpeg' } }],
    ['messageVoiceNote', { _: 'messageVoiceNote', voice_note: { voice: pieza(93) } }],
    ['messageVideoNote', { _: 'messageVideoNote', video_note: { video: pieza(94) } }],
    ['messageSticker', { _: 'messageSticker', sticker: { sticker: pieza(95), format: { _: 'stickerFormatWebp' } } }],
  ];

  it('ningún medio de un mensaje autodestructible o efímero sale a la vista', () => {
    for (const [name, content] of contenidos) {
      const base = { content };
      expect(messageMedia({ ...base, self_destruct_in: 9 }), name).toBeUndefined();
      expect(messageMedia({ ...base, self_destruct_type: { _: 'messageSelfDestructTypeImmediately' } }), name).toBeUndefined();
      expect(messageMedia({ ...base, ephemeral_content: { _: 'ephemeralMessage' } }), name).toBeUndefined();
    }
  });

  it('cada brazo solo mira su propio contenido', () => {
    const video = { content: { _: 'messageVideo', video: { video: pieza(96), mime_type: 'video/mp4' } } };
    expect(messageAudioMedia(video)).toBeUndefined();
    expect(messageStickerMedia(video)).toBeUndefined();
    expect(messageVoiceNoteMedia(video)).toBeUndefined();
  });
});
