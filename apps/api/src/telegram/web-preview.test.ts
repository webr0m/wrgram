import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { linkPreviewPhotoMedia, messageRow, thumbnailMedia, type WebMedia } from '@wrgram/telegram';
import { mapTdMessage } from './tdlib';
import { PREVIEW_NAME, linkPreview, linkPreviewCard, linkPreviewPhoto } from './web-preview';

/**
 * La ronda FB sube al gateway la tarjeta del eslabón: las dos ramas de `NativeSnapshot.java:462-467`, la foto con
 * sus tallas (`:463-464`) y el recorte animado (`:465-466`). El techo de 640 píxeles está en `:464`, los dos recortes
 * y el sitio sin medir en `:227`, y la forma final es la que `contract.ts:84` declara y la que
 * `MessageContent.tsx:152` pinta como `<section className="link-preview">` con su botón de enlace externo.
 */

const foto = (sizes: { id: number; width: number; height: number; size?: number }[], minithumbnail?: unknown) => ({
  _: 'photo', ...(minithumbnail ? { minithumbnail } : {}),
  sizes: sizes.map(s => ({ type: 'm', width: s.width, height: s.height, photo: { id: s.id, size: s.size ?? 3_000 } })),
});
const recorte = (id = 52, formato = 'thumbnailFormatJpeg') => ({ _: 'thumbnail', format: { _: formato }, file: { id, size: 1_200 }, width: 200, height: 150 });
const tarjeta = (over: Record<string, unknown> = {}) => ({ site_name: 'elpais.com', title: 'La nota', description: { text: 'El resumen' }, type: { _: 'linkPreviewTypeApp' }, ...over });
const cuerpo = (link: Record<string, unknown> | undefined) => ({ _: 'messageText', ...(link ? { link_preview: link } : {}) });
const mensaje = (content: Record<string, unknown>, over: Record<string, unknown> = {}) => ({ _: 'message', content, ...over });

describe('la foto de la vista previa, con su techo de 640', () => {
  it('elige la talla más ancha que cabe en 640, no la más grande', () => {
    const media = linkPreviewPhotoMedia(foto([{ id: 11, width: 90, height: 60 }, { id: 12, width: 320, height: 240 }, { id: 13, width: 1280, height: 960 }]) as never, PREVIEW_NAME);
    expect(media).toMatchObject({ id: 12, name: PREVIEW_NAME, mime: 'image/jpeg', kind: 'image', width: 320, height: 240, downloadLimit: 8 * 1024 * 1024 });
  });

  it('sin ninguna talla que quepa se queda la primera, como el `sizes[0]` del puente', () => {
    expect(linkPreviewPhotoMedia(foto([{ id: 21, width: 1280, height: 960 }, { id: 22, width: 2560, height: 1920 }]) as never, PREVIEW_NAME)?.id).toBe(21);
  });

  it('un ancho en cero no compite, pero puede ser el hueco cero con el que empieza el recorrido', () => {
    expect(linkPreviewPhotoMedia(foto([{ id: 31, width: 0, height: 0 }, { id: 32, width: 1280, height: 960 }]) as never, PREVIEW_NAME)?.id).toBe(31);
    expect(linkPreviewPhotoMedia(foto([{ id: 33, width: 0, height: 0 }, { id: 34, width: 90, height: 60 }]) as never, PREVIEW_NAME)?.id).toBe(34);
  });

  it('la miniatura embebida viaja y la escalera de tallas no', () => {
    const media = linkPreviewPhotoMedia(foto([{ id: 41, width: 320, height: 240 }], { data: 'QUJD' }) as never, PREVIEW_NAME);
    expect(media?.minithumbnail).toBe('data:image/jpeg;base64,QUJD');
    expect(media?.variants).toBeUndefined();
    expect(media?.thumbnail).toBeUndefined();
  });

  it('sin tallas, o con una talla sin archivo, no hay foto', () => {
    expect(linkPreviewPhotoMedia(undefined, PREVIEW_NAME)).toBeUndefined();
    expect(linkPreviewPhotoMedia({ _: 'photo', sizes: [] } as never, PREVIEW_NAME)).toBeUndefined();
    expect(linkPreviewPhotoMedia({ _: 'photo', sizes: [{ type: 'm', width: 320, height: 240 }] } as never, PREVIEW_NAME)).toBeUndefined();
    expect(linkPreviewPhotoMedia(foto([{ id: 0, width: 320, height: 240 }]) as never, PREVIEW_NAME)).toBeUndefined();
  });
});

describe('las siete ramas del puente, leídas de `NativeSnapshot.java:462-467`', () => {
  it('el artículo, la foto y el reproductor traen foto; el reproductor por su clave `thumbnail`', () => {
    for (const type of [{ _: 'linkPreviewTypeArticle', photo: foto([{ id: 51, width: 320, height: 240 }]) }, { _: 'linkPreviewTypePhoto', photo: foto([{ id: 51, width: 320, height: 240 }]) }, { _: 'linkPreviewTypeEmbeddedVideoPlayer', thumbnail: foto([{ id: 51, width: 320, height: 240 }]) }]) {
      expect(linkPreviewPhoto(type as never), JSON.stringify(type)).toMatchObject({ id: 51, kind: 'image' });
    }
  });

  it('el vídeo, la animación, el documento y el audio traen su recorte', () => {
    for (const type of [{ _: 'linkPreviewTypeVideo', video: { thumbnail: recorte() } }, { _: 'linkPreviewTypeAnimation', animation: { thumbnail: recorte() } }, { _: 'linkPreviewTypeDocument', document: { thumbnail: recorte() } }, { _: 'linkPreviewTypeAudio', audio: { album_cover_thumbnail: recorte() } }]) {
      expect(linkPreviewPhoto(type as never), JSON.stringify(type)).toEqual({ ...thumbnailMedia(recorte() as never, PREVIEW_NAME), name: PREVIEW_NAME });
    }
  });

  it('lo que el puente no conoce, o conoce vacío, se queda sin foto', () => {
    for (const type of [{ _: 'linkPreviewTypeApp' }, { _: 'linkPreviewTypeVideo', video: {} }, { _: 'linkPreviewTypeArticle' }, { _: 'linkPreviewTypeEmbeddedVideoPlayer' }, {}, undefined]) {
      expect(linkPreviewPhoto(type as never), JSON.stringify(type)).toBeUndefined();
    }
  });

  it('un recorte en un formato que la tabla no conoce no baja, igual que el mime nulo del puente', () => {
    expect(linkPreviewPhoto({ _: 'linkPreviewTypeDocument', document: { thumbnail: recorte(81, 'thumbnailFormatSvg') } } as never)).toBeUndefined();
  });
});

describe('la tarjeta que pide la pantalla', () => {
  it('los tres campos salen del `linkPreview` del texto', () => {
    expect(linkPreviewCard(tarjeta({ type: { _: 'linkPreviewTypeArticle', photo: foto([{ id: 61, width: 320, height: 240 }]) } }) as never)).toEqual({
      title: 'La nota', site: 'elpais.com', description: 'El resumen', photo: expect.objectContaining({ id: 61 }),
    });
  });

  it('las cuatro claves justas, y `photo` solo cuando el puente la arma', () => {
    const con = linkPreviewCard(tarjeta({ type: { _: 'linkPreviewTypeArticle', photo: foto([{ id: 62, width: 320, height: 240 }]) } }) as never);
    expect(Object.keys(con ?? {}).sort()).toEqual(['description', 'photo', 'site', 'title']);
    const sin = linkPreviewCard(tarjeta() as never);
    expect(Object.keys(sin ?? {}).sort()).toEqual(['description', 'site', 'title']);
    expect((sin?.photo as WebMedia | undefined)).toBeUndefined();
  });

  it('los dos recortes son los del puente, con su punto suspensivo', () => {
    const card = linkPreviewCard(tarjeta({ title: 't'.repeat(250), description: { text: 'd'.repeat(720) } }) as never);
    expect(card?.title).toBe(`${'t'.repeat(240)}…`);
    expect(card?.description).toBe(`${'d'.repeat(700)}…`);
  });

  it('el sitio no se recorta y lo que TDLib no trajo viaja en blanco', () => {
    expect(linkPreviewCard({ site_name: 's'.repeat(300) } as never)?.site).toBe('s'.repeat(300));
    expect(linkPreviewCard({ title: 'T' } as never)).toEqual({ title: 'T', site: '', description: '' });
    expect(linkPreviewCard({} as never)).toEqual({ title: '', site: '', description: '' });
  });

  it('sin `linkPreview` no hay tarjeta, que es el `if(link!=null)` del puente', () => {
    expect(linkPreviewCard(undefined)).toBeUndefined();
    expect(linkPreviewCard({} as never)).toBeDefined();
  });

  it('la tarjeta solo sale de un `messageText`', () => {
    expect(linkPreview(mensaje(cuerpo(tarjeta())) as never, undefined)).toMatchObject({ title: 'La nota' });
    expect(linkPreview(mensaje({ _: 'messagePhoto' }) as never, undefined)).toBeUndefined();
    expect(linkPreview(undefined, undefined)).toBeUndefined();
    expect(linkPreview({ _: 'message' } as never, undefined)).toBeUndefined();
    expect(linkPreview(mensaje(cuerpo(undefined)) as never, undefined)).toBeUndefined();
  });

  it('el chat secreto la esconde y la ausencia de chat no', () => {
    const contenido = mensaje(cuerpo(tarjeta())) as never;
    expect(linkPreview(contenido, { _: 'chat', type: { _: 'chatTypeSecret' } } as never)).toBeUndefined();
    expect(linkPreview(contenido, { _: 'chat', type: { _: 'chatTypePrivate' } } as never)).toBeDefined();
    expect(linkPreview(contenido, undefined)).toBeDefined();
  });

  it('el contenido protegido cierra la foto de la tarjeta, como el `if(restricted)` del puente', () => {
    const con = { _: 'linkPreviewTypeArticle', photo: foto([{ id: 95, width: 320, height: 240 }]) };
    const foto_de = (over: Record<string, unknown>, chat: Record<string, unknown> = { _: 'chat', type: { _: 'chatTypeChannel' } }) =>
      linkPreview(mensaje(cuerpo(tarjeta({ type: con })), over) as never, chat as never)?.photo;
    expect(foto_de({})).not.toHaveProperty('exportable');
    expect(foto_de({ can_be_saved: false })).toMatchObject({ id: 95, exportable: false });
    expect(foto_de({}, { _: 'chat', type: { _: 'chatTypeChannel' }, has_protected_content: true })).toMatchObject({ id: 95, exportable: false });
    expect(foto_de({ can_be_saved: true }, { _: 'chat', type: { _: 'chatTypeChannel' }, has_protected_content: false })).not.toHaveProperty('exportable');
  });

  it('un chat secreto con `can_be_saved` falso sigue sin tarjeta: la guarda del contenido manda', () => {
    expect(linkPreview(mensaje(cuerpo(tarjeta()), { can_be_saved: false }) as never, { _: 'chat', type: { _: 'chatTypeSecret' } } as never)).toBeUndefined();
  });

  it('la tarjeta sin foto no escribe la clave, restricción o no', () => {
    expect(linkPreviewCard(tarjeta(), true)).toEqual({ title: 'La nota', site: 'elpais.com', description: 'El resumen' });
    expect(Object.keys(linkPreviewCard(tarjeta({ type: { _: 'linkPreviewTypeApp' } }) as never, true) ?? {})).not.toContain('photo');
  });
});

describe('lo escrito en el módulo coincide con lo que hace la sesión', () => {
  it('el nombre de descarga es el del puente en las dos ramas', () => {
    expect(PREVIEW_NAME).toBe('Vista previa del enlace');
    expect(linkPreviewPhoto({ _: 'linkPreviewTypeArticle', photo: foto([{ id: 71, width: 320, height: 240 }]) } as never)?.name).toBe(PREVIEW_NAME);
    expect(linkPreviewPhoto({ _: 'linkPreviewTypeVideo', video: { thumbnail: recorte(72, 'thumbnailFormatPng') } } as never)?.name).toBe(PREVIEW_NAME);
  });

  it('el módulo no pregunta a Telegram: todo lo que lee viene de la fila', () => {
    const fuente = readFileSync(new URL('./web-preview.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    for (const aguja of ['invoke(', 'await ', 'fetch(', 'sendRequest', 'getLinkPreview']) expect(fuente, aguja).not.toContain(aguja);
  });
});

describe('la tarjeta baja a la fila', () => {
  const mensaje = (content: unknown, over: Record<string, unknown> = {}) => ({
    _: 'message', id: '40', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
    sender_id: { _: 'messageSenderUser', user_id: '7' }, content, ...over,
  });
  const link = { site_name: 'elpais.com', title: 'La nota', description: { text: 'El resumen' }, type: { _: 'linkPreviewTypeArticle', photo: foto([{ id: 91, width: 320, height: 240 }]) } };

  it('`mapTdMessage` la escribe en `web` y `messageRow` la pasa tal cual', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageText', text: { _: 'formattedText', text: 'lee esto https://elpais.com' }, link_preview: link }), '9', 'Bruno', { _: 'chat', id: '100', type: { _: 'chatTypePrivate' } }) as never);
    expect(row.preview).toEqual({ title: 'La nota', site: 'elpais.com', description: 'El resumen', photo: expect.objectContaining({ id: 91, name: PREVIEW_NAME }) });
  });

  it('un texto sin vista previa no escribe la clave', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageText', text: { _: 'formattedText', text: 'solo texto' } }), '9', 'Bruno', { _: 'chat', id: '100', type: { _: 'chatTypePrivate' } }) as never);
    expect(row.preview).toBeUndefined();
  });

  it('el contenido temporal se queda sin tarjeta, como el `if(!temporary)` del puente', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageText', link_preview: link }, { self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 10 } }), '9', 'Bruno', { _: 'chat', id: '100', type: { _: 'chatTypePrivate' } }) as never);
    expect(row.preview).toBeUndefined();
    expect(row.text).toBe('Contenido temporal: ábrelo en el cliente oficial.');
  });

  it('el chat secreto tampoco la pinta, y sin chat la sesión la deja pasar', () => {
    const content = { _: 'messageText', link_preview: link };
    const fila = (chat: Record<string, unknown> | undefined) => (mapTdMessage(mensaje(content), '9', 'Bruno', chat) as never as { web: { preview?: unknown } }).web.preview;
    expect(fila({ _: 'chat', id: '100', type: { _: 'chatTypeSecret' } })).toBeUndefined();
    expect(fila(undefined)).toMatchObject({ title: 'La nota' });
  });

  it('un chat protegido baja la tarjeta con su foto cerrada', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageText', link_preview: link }, { can_be_saved: false }), '9', 'Bruno', { _: 'chat', id: '100', type: { _: 'chatTypeChannel' } }) as never);
    expect(row.preview).toMatchObject({ title: 'La nota', photo: { id: 91, exportable: false } });
    const abierto = messageRow(mapTdMessage(mensaje({ _: 'messageText', link_preview: link }), '9', 'Bruno', { _: 'chat', id: '100', type: { _: 'chatTypeChannel' } }) as never);
    expect(abierto.preview?.photo).not.toHaveProperty('exportable');
  });
});

