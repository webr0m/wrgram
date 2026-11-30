import { describe, expect, it, vi } from 'vitest';
import { TelegramGatewayError } from './tdlib';
import type { WebOperationContext } from './web-operations';
import {
  ALBUM_ACCOUNT, ALBUM_BAD, ALBUM_CAPTION_MAX, ALBUM_DTO_NAME, ALBUM_FOREIGN, ALBUM_LIST_FAILED, ALBUM_NAME,
  ALBUM_NOT_ALLOWED, ALBUM_ORDER, ALBUM_ORDER_MAX, ALBUM_ORDER_TWO, ALBUM_PAGE, ALBUM_PAGE_FAILED, ALBUM_SAVED,
  ALBUM_STORIES, ALBUM_STORY, ALBUM_STORY_ORDER_MAX, albumDto, storyAlbum,
} from './web-albums';

/**
 * Los nueve brazos de los álbumes medidos contra `NativeBridge.java:434-446`.
 *
 * Lo que se comprueba aquí es lo que estaba roto: las claves que la pantalla compartida manda (`albumId`,
 * `storyId`, `storyIds`, `albumIds`, `id`), la forma de la respuesta que `App.tsx:235-263` lee —una lista de
 * `{id,name}` y una página `{stories,nextOffset,hasMore}`— y el chat sobre el que se trabaja, que es el de
 * «Mensajes guardados» (`:438`) y no el que la sesión tenga abierto. El arnés devuelve un chat activo distinto
 * del guardado a propósito: si un brazo se equivocara de chat, la prueba lo vería en el `chat_id` de la llamada.
 *
 * Cada brazo se mide también en su orden: el `requireAccount()` de `:169` por delante de los parámetros, los
 * parámetros por delante de abrir el chat guardado, y en `add` las dos guardas de `:444` por delante del alta.
 */

const ÁLBUM = { _: 'storyAlbum', id: 7, name: 'Viajes' };
const HISTORIA = { _: 'story', id: 11, poster_chat_id: '9', can_be_added_to_album: true };

interface Opciones {
  self?: string;
  saved?: unknown;
  albums?: unknown;
  page?: unknown;
  story?: Record<string, unknown>;
  album?: Record<string, unknown>;
  falla?: string;
}

function sesion(over: Opciones = {}) {
  const llamadas: Record<string, any>[] = [];
  const refrescos: string[] = [];
  const invoke = vi.fn(async (query: Record<string, any>): Promise<any> => {
    llamadas.push(query);
    if (over.falla === query._) throw new Error('Telegram falló.');
    if (query._ === 'createPrivateChat') return over.saved === undefined ? { _: 'chat', id: '555' } : over.saved;
    if (query._ === 'getChatStoryAlbums') return over.albums === undefined ? { _: 'storyAlbums', albums: [ÁLBUM] } : over.albums;
    if (query._ === 'getStoryAlbumStories') {
      return over.page === undefined ? {
        _: 'stories', total_count: 3, pinned_story_ids: [],
        stories: [
          { _: 'story', id: 11, date: 1_700_000_000, caption: { _: 'formattedText', text: 'Una tarde' } },
          { _: 'story', id: 12, date: 1_700_000_100, caption: null },
        ],
      } : over.page;
    }
    if (query._ === 'getStory') return over.story ?? HISTORIA;
    return over.album ?? ÁLBUM;
  });
  const context: WebOperationContext = {
    invoke, activeId: () => '100', selfId: () => over.self ?? '9',
    openChat: async () => undefined, closeChat: async () => undefined,
    refreshChat: vi.fn(async (id: string) => { refrescos.push(id); }),
    refreshHistory: async () => undefined,
    projectMessages: async (items) => items,
  };
  const orden = () => llamadas.map(item => item._);
  const ultima = (metodo: string) => llamadas.filter(item => item._ === metodo).pop();
  return { context, llamadas, refrescos, orden, ultima };
}

/** La negativa del puente: un 400 con su frase entera, ni la cadena de TDLib ni un rechazo mudo. */
async function niega(promesa: Promise<unknown>, frase: string) {
  try {
    await promesa;
  } catch (error) {
    expect(error).toBeInstanceOf(TelegramGatewayError);
    expect((error as TelegramGatewayError).statusCode).toBe(400);
    expect((error as Error).message).toBe(frase);
    return;
  }
  throw new Error(`Se esperaba la negativa «${frase}» y la orden se aceptó.`);
}

describe('los álbumes viven en «Mensajes guardados», no en la conversación abierta', () => {
  it('listar abre el chat de la cuenta y proyecta la lista que lee la pantalla', async () => {
    const { context, orden, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.list', {})).toEqual([{ id: 7, name: 'Viajes' }]);
    expect(orden()).toEqual(['createPrivateChat', 'getChatStoryAlbums']); // `NativeBridge.java:438`.
    expect(ultima('createPrivateChat')).toEqual({ _: 'createPrivateChat', user_id: '9', force: false });
    expect(ultima('getChatStoryAlbums')).toEqual({ _: 'getChatStoryAlbums', chat_id: 555 });
    expect(refrescos).toEqual([]); // `list` es una lectura: el puente no llama a `schedule()`.
  });

  it('el chat activo de la sesión no aparece en ninguna llamada', async () => {
    const { context, llamadas } = sesion();
    await storyAlbum(context, 'story.albums.list', {});
    await storyAlbum(context, 'story.albums.stories', { albumId: 7 });
    await storyAlbum(context, 'story.albums.delete', { albumId: 7 });
    expect(llamadas.some(item => item.chat_id === 100 || item.story_poster_chat_id === 100)).toBe(false);
  });

  it('sin álbumes devuelve la lista vacía, no un objeto crudo', async () => {
    const { context } = sesion({ albums: { _: 'storyAlbums', albums: null } });
    expect(await storyAlbum(context, 'story.albums.list', {})).toEqual([]);
    const vacía = sesion({ albums: { _: 'storyAlbums' } });
    expect(await storyAlbum(vacía.context, 'story.albums.list', {})).toEqual([]);
  });

  it('una lista que no se puede proyectar cae con la frase de `:438`', async () => {
    const { context } = sesion({ albums: { _: 'storyAlbums', albums: 17 } });
    await niega(storyAlbum(context, 'story.albums.list', {}), ALBUM_LIST_FAILED);
  });

  it('sin cuenta lista los nueve brazos se niegan antes de tocar Telegram', async () => {
    for (const method of ['story.albums.list', 'story.albums.create', 'story.albums.rename', 'story.albums.delete',
      'story.albums.order', 'story.albums.stories', 'story.albums.add', 'story.albums.remove', 'story.albums.story.order']) {
      const { context, llamadas } = sesion({ self: '' });
      await niega(storyAlbum(context, method, { albumId: 7, name: 'Viajes', storyId: 11, id: '9', albumIds: [1, 2], storyIds: [11] }), ALBUM_ACCOUNT);
      expect(llamadas, method).toEqual([]);
    }
  });

  it('sin «Mensajes guardados» la frase es la del chat que no llegó', async () => {
    for (const saved of [{ _: 'chat' }, { _: 'chat', id: '0' }, { _: 'chat', id: '-5' }, { _: 'chat', id: 'no' }]) {
      const { context, llamadas } = sesion({ saved });
      await niega(storyAlbum(context, 'story.albums.list', {}), ALBUM_SAVED);
      expect(llamadas.map(item => item._)).toEqual(['createPrivateChat']);
    }
  });

  it('un nombre de brazo que no existe se niega por su nombre', async () => {
    const { context, llamadas } = sesion();
    await niega(storyAlbum(context, 'story.albums.nope', {}), 'Operación de álbumes no disponible.');
    expect(llamadas).toEqual([]);
  });
});

describe('el dto del álbum: `NativeBridge.java:437`', () => {
  it('corta el nombre a veinticuatro con la marca de que falta texto', () => {
    expect(albumDto({ id: 7, name: 'x'.repeat(ALBUM_DTO_NAME) })).toEqual({ id: 7, name: 'x'.repeat(24) });
    expect(albumDto({ id: 7, name: 'x'.repeat(25) })).toEqual({ id: 7, name: `${'x'.repeat(24)}…` });
    expect(albumDto({ id: 7 })).toEqual({ id: 7, name: '' }); // `album.name==null?"":album.name`.
    expect(albumDto({ name: 'Viajes' })).toEqual({ id: 0, name: 'Viajes' });
    expect(albumDto({})).toEqual({ id: 0, name: '' });
  });

  it('el identificador del álbum es un int32 y viaja como número, igual que en Android', async () => {
    const { context } = sesion({ album: { _: 'storyAlbum', id: '7', name: 'Viajes' } });
    expect(await storyAlbum(context, 'story.albums.create', { name: 'Viajes' })).toEqual({ id: 7, name: 'Viajes' });
  });
});

describe('crear, renombrar y borrar: `:439-441`', () => {
  it('crear valida el nombre antes de abrir el chat y nace sin historias', async () => {
    const { context, orden, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.create', { name: '  Viajes  ' })).toEqual({ id: 7, name: 'Viajes' });
    expect(orden()).toEqual(['createPrivateChat', 'createStoryAlbum']);
    expect(ultima('createStoryAlbum')).toEqual({ _: 'createStoryAlbum', story_poster_chat_id: 555, name: 'Viajes', story_ids: [] });
    expect(refrescos).toEqual(['555']); // el `schedule()` del puente.
  });

  it('el nombre tiene de uno a doce caracteres y no puede quedar vacío', async () => {
    for (const name of [undefined, null, 7, '', '   ', 'x'.repeat(13)]) {
      const { context, llamadas } = sesion();
      await niega(storyAlbum(context, 'story.albums.create', { name }), ALBUM_NAME);
      expect(llamadas, String(name)).toEqual([]);
    }
    const { context } = sesion();
    expect(await storyAlbum(context, 'story.albums.create', { name: 'x'.repeat(12) })).toEqual({ id: 7, name: 'Viajes' });
  });

  it('renombrar manda el álbum y el nombre al chat guardado', async () => {
    const { context, orden, ultima, refrescos } = sesion({ album: { _: 'storyAlbum', id: 7, name: 'Verano' } });
    expect(await storyAlbum(context, 'story.albums.rename', { albumId: 7, name: ' Verano ' })).toEqual({ id: 7, name: 'Verano' });
    expect(orden()).toEqual(['createPrivateChat', 'setStoryAlbumName']);
    expect(ultima('setStoryAlbumName')).toEqual({ _: 'setStoryAlbumName', chat_id: 555, story_album_id: 7, name: 'Verano' });
    expect(refrescos).toEqual(['555']);
  });

  it('borrar devuelve `true` y refresca, sin tocar las historias', async () => {
    const { context, orden, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.delete', { albumId: 7 })).toBe(true);
    expect(orden()).toEqual(['createPrivateChat', 'deleteStoryAlbum']);
    expect(ultima('deleteStoryAlbum')).toEqual({ _: 'deleteStoryAlbum', chat_id: 555, story_album_id: 7 });
    expect(refrescos).toEqual(['555']);
  });

  it('un `albumId` que no es un entero positivo cae con «Álbum no válido.»', async () => {
    for (const albumId of [undefined, null, '7', 0, -3, 1.5, Number.NaN]) {
      for (const method of ['story.albums.rename', 'story.albums.delete', 'story.albums.stories', 'story.albums.remove']) {
        const { context, llamadas } = sesion();
        await niega(storyAlbum(context, method, { albumId, name: 'Viajes', storyId: 11 }), ALBUM_BAD);
        expect(llamadas, `${method} ${String(albumId)}`).toEqual([]);
      }
    }
  });
});

describe('el orden de los álbumes: `:442`', () => {
  it('conserva el orden de llegada y quita duplicados y no positivos', async () => {
    const { context, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.order', { albumIds: [9, 3, 9, 0, -1, 3, 4] })).toBe(true);
    expect(ultima('reorderStoryAlbums')).toEqual({ _: 'reorderStoryAlbums', chat_id: 555, story_album_ids: [9, 3, 4] });
    expect(refrescos).toEqual(['555']);
  });

  it('de uno a cincuenta identificadores, y al menos dos tras la criba', async () => {
    const { context, llamadas } = sesion();
    await niega(storyAlbum(context, 'story.albums.order', { albumIds: [] }), ALBUM_ORDER);
    await niega(storyAlbum(context, 'story.albums.order', { albumIds: Array.from({ length: ALBUM_ORDER_MAX + 1 }, (_, i) => i + 1) }), ALBUM_ORDER);
    await niega(storyAlbum(context, 'story.albums.order', {}), ALBUM_ORDER);
    await niega(storyAlbum(context, 'story.albums.order', { albumIds: [1, '2'] }), ALBUM_ORDER);
    await niega(storyAlbum(context, 'story.albums.order', { albumIds: [1, 1] }), ALBUM_ORDER_TWO);
    await niega(storyAlbum(context, 'story.albums.order', { albumIds: [0, -1] }), ALBUM_ORDER_TWO);
    expect(llamadas).toEqual([]);
    const cincuenta = sesion();
    expect(await storyAlbum(cincuenta.context, 'story.albums.order', { albumIds: Array.from({ length: ALBUM_ORDER_MAX }, (_, i) => i + 1) })).toBe(true);
  });
});

describe('la página de historias del álbum: `:443`', () => {
  it('pide cincuenta por página y devuelve el cursor que lee la pantalla', async () => {
    const { context, orden, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.stories', { albumId: 7, offset: 0 })).toEqual({
      stories: [
        { id: 11, chatId: '555', date: 1_700_000_000, caption: 'Una tarde' },
        { id: 12, chatId: '555', date: 1_700_000_100, caption: '' },
      ],
      nextOffset: 2, hasMore: true,
    });
    expect(orden()).toEqual(['createPrivateChat', 'getStoryAlbumStories']);
    expect(ultima('getStoryAlbumStories')).toEqual({ _: 'getStoryAlbumStories', chat_id: 555, story_album_id: 7, offset: 0, limit: ALBUM_PAGE });
    expect(refrescos).toEqual([]); // otra lectura: sin `schedule()`.
  });

  it('el `chatId` de la fila es el del chat guardado, en texto', async () => {
    const { context } = sesion({ page: { _: 'stories', total_count: 1, stories: [{ id: 11, date: 5, caption: { text: 'x' } }] } });
    const pagina = await storyAlbum(context, 'story.albums.stories', { albumId: 7 }) as { stories: { chatId: string }[] };
    expect(pagina.stories[0]!.chatId).toBe('555');
  });

  it('el desplazamiento se devuelve a cero fuera de margen y se ignora si no es un entero', async () => {
    for (const [offset, esperado] of [[-1, 0], [5001, 0], [5000, 5000], [40, 40], [undefined, 0], ['40', 0], [1.5, 0], [Number.NaN, 0]] as const) {
      const { context, ultima } = sesion();
      await storyAlbum(context, 'story.albums.stories', { albumId: 7, offset });
      expect(ultima('getStoryAlbumStories')!.offset, String(offset)).toBe(esperado);
    }
  });

  it('`hasMore` compara el cursor con el total de Telegram, no con el tamaño de la página', async () => {
    const llena = sesion({ page: { _: 'stories', total_count: 2, stories: [{ id: 11, date: 1 }, { id: 12, date: 2 }] } });
    expect(await storyAlbum(llena.context, 'story.albums.stories', { albumId: 7 })).toMatchObject({ nextOffset: 2, hasMore: false });
    const vacía = sesion({ page: { _: 'stories', total_count: 0, stories: [] } });
    expect(await storyAlbum(vacía.context, 'story.albums.stories', { albumId: 7 })).toEqual({ stories: [], nextOffset: 0, hasMore: false });
    const desplazada = sesion({ page: { _: 'stories', total_count: 60, stories: [{ id: 11, date: 1 }] } });
    expect(await storyAlbum(desplazada.context, 'story.albums.stories', { albumId: 7, offset: 50 })).toMatchObject({ nextOffset: 51, hasMore: true });
  });

  it('el pie se corta a mil con la marca de que falta texto', async () => {
    const largo = 'y'.repeat(ALBUM_CAPTION_MAX + 1);
    const { context } = sesion({ page: { _: 'stories', total_count: 1, stories: [{ id: 11, date: 1, caption: { text: largo } }] } });
    const pagina = await storyAlbum(context, 'story.albums.stories', { albumId: 7 }) as { stories: { caption: string }[] };
    expect(pagina.stories[0]!.caption).toBe(`${'y'.repeat(ALBUM_CAPTION_MAX)}…`);
  });

  it('una página que no se puede proyectar cae con la frase de `:443`', async () => {
    const { context } = sesion({ page: { _: 'stories', total_count: 1, stories: 'no' } });
    await niega(storyAlbum(context, 'story.albums.stories', { albumId: 7 }), ALBUM_PAGE_FAILED);
  });
});

describe('añadir y quitar una historia: `:444-445`', () => {
  it('añadir lee la historia y comprueba las dos guardas antes del alta', async () => {
    const { context, orden, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.add', { albumId: 7, id: '9', storyId: 11 })).toEqual({ id: 7, name: 'Viajes' });
    expect(orden()).toEqual(['getStory', 'createPrivateChat', 'addStoryAlbumStories']);
    expect(ultima('getStory')).toEqual({ _: 'getStory', story_poster_chat_id: 9, story_id: 11, only_local: false });
    expect(ultima('addStoryAlbumStories')).toEqual({ _: 'addStoryAlbumStories', chat_id: 555, story_album_id: 7, story_ids: [11] });
    expect(refrescos).toEqual(['555']);
  });

  it('una historia de otra cuenta no se puede organizar', async () => {
    const { context, llamadas } = sesion({ story: { ...HISTORIA, poster_chat_id: '42' } });
    await niega(storyAlbum(context, 'story.albums.add', { albumId: 7, id: '42', storyId: 11 }), ALBUM_FOREIGN);
    expect(llamadas.map(item => item._)).toEqual(['getStory']);
  });

  it('una historia que Telegram no deja guardar cae con su frase', async () => {
    for (const can of [false, undefined, 'true']) {
      const { context, llamadas } = sesion({ story: { ...HISTORIA, can_be_added_to_album: can } });
      await niega(storyAlbum(context, 'story.albums.add', { albumId: 7, id: '9', storyId: 11 }), ALBUM_NOT_ALLOWED);
      expect(llamadas.map(item => item._)).toEqual(['getStory']);
    }
  });

  it('el chat del autor se criba como `BridgePolicy.id` y el `storyId` tiene su propia frase', async () => {
    for (const id of [undefined, null, 9, '', '0', 'nueve', '09', '9.5']) {
      const { context, llamadas } = sesion();
      await niega(storyAlbum(context, 'story.albums.add', { albumId: 7, id, storyId: 11 }), 'Identificador no válido.');
      expect(llamadas, String(id)).toEqual([]);
    }
    for (const storyId of [undefined, null, '11', 0, -2, 2.5]) {
      for (const method of ['story.albums.add', 'story.albums.remove']) {
        const { context, llamadas } = sesion();
        await niega(storyAlbum(context, method, { albumId: 7, id: '9', storyId }), ALBUM_STORY);
        expect(llamadas, `${method} ${String(storyId)}`).toEqual([]);
      }
    }
  });

  it('quitar manda una sola historia y devuelve el álbum', async () => {
    const { context, orden, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.remove', { albumId: 7, storyId: 11 })).toEqual({ id: 7, name: 'Viajes' });
    expect(orden()).toEqual(['createPrivateChat', 'removeStoryAlbumStories']);
    expect(ultima('removeStoryAlbumStories')).toEqual({ _: 'removeStoryAlbumStories', chat_id: 555, story_album_id: 7, story_ids: [11] });
    expect(refrescos).toEqual(['555']);
  });

  it('un fallo de Telegram en el alta no se traga: sube hasta la pantalla', async () => {
    const { context } = sesion({ falla: 'addStoryAlbumStories' });
    await expect(storyAlbum(context, 'story.albums.add', { albumId: 7, id: '9', storyId: 11 })).rejects.toThrow('Telegram falló.');
  });
});

describe('mover historias al inicio del álbum: `:446`', () => {
  it('la lista conserva el orden, quita duplicados y no positivos, y topa en doscientas', async () => {
    const { context, ultima, refrescos } = sesion();
    expect(await storyAlbum(context, 'story.albums.story.order', { albumId: 7, storyIds: [12, 11, 12, 0, -4, 11] })).toEqual({ id: 7, name: 'Viajes' });
    expect(ultima('reorderStoryAlbumStories')).toEqual({ _: 'reorderStoryAlbumStories', chat_id: 555, story_album_id: 7, story_ids: [12, 11] });
    expect(refrescos).toEqual(['555']);
    const justas = sesion();
    await storyAlbum(justas.context, 'story.albums.story.order', { albumId: 7, storyIds: Array.from({ length: ALBUM_STORY_ORDER_MAX }, (_, i) => i + 1) });
    expect(justas.ultima('reorderStoryAlbumStories')!.story_ids).toHaveLength(ALBUM_STORY_ORDER_MAX);
  });

  it('una selección vacía, larga o con un elemento que no es entero cae entera', async () => {
    for (const storyIds of [undefined, null, [], [11, '12'], [0], [-1, 0], Array.from({ length: ALBUM_STORY_ORDER_MAX + 1 }, (_, i) => i + 1), [1.5]]) {
      const { context, llamadas } = sesion();
      await niega(storyAlbum(context, 'story.albums.story.order', { albumId: 7, storyIds }), ALBUM_STORIES);
      expect(llamadas, JSON.stringify(storyIds)).toEqual([]);
    }
  });
});

describe('las claves que manda la pantalla compartida', () => {
  it('los nueve brazos leen `albumId`, `storyId`, `storyIds`, `albumIds` e `id`, no `ids`', async () => {
    // `App.tsx:235-263` manda estas claves; leer otras era el fallo que pintaba «Telegram no devolvió la información».
    const { context, llamadas } = sesion();
    await storyAlbum(context, 'story.albums.rename', { albumId: 7, name: 'Viajes' });
    await storyAlbum(context, 'story.albums.order', { albumIds: [7, 8] });
    await storyAlbum(context, 'story.albums.story.order', { albumId: 7, storyIds: [11, 12] });
    await storyAlbum(context, 'story.albums.remove', { albumId: 7, storyId: 11 });
    expect(llamadas.filter(item => item.story_album_id !== undefined).every(item => item.story_album_id === 7)).toBe(true);
    const { context: otro, llamadas: otras } = sesion();
    await niega(storyAlbum(otro, 'story.albums.rename', { id: 7, name: 'Viajes' }), ALBUM_BAD);
    await niega(storyAlbum(otro, 'story.albums.order', { ids: [7, 8] }), ALBUM_ORDER);
    await niega(storyAlbum(otro, 'story.albums.story.order', { albumId: 7, ids: [11] }), ALBUM_STORIES);
    expect(otras).toEqual([]);
  });
});
