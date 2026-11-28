import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import type { WebUpload, WebUploadStore } from './web-uploads';
import { storyPostLimit, STORY_NO_PERMITE } from './web-stories';

/**
 * La publicación de historias medida contra el puente.
 *
 * `NativeBridge.java:451-486` es el tramo que copia `web-stories.ts`: el `createPrivateChat` con el
 * `canPostStory` delante, las seis frases de `:452`, el `PostStory` de `:472` con su `86400` y el archivo que
 * NO se borra al terminar (`:485`). El tipo de historia lo dice el nombre, como en Android, que tiene dos
 * funciones (`:447` y `:448`) y no una bandera: cada caso comprueba que la orden equivocada se estrella contra
 * la comprobación del archivo y que lo que no sea de las dos sigue oyendo la negativa de siempre.
 *
 * Cada sesión del arnés estrena sus dos vales: el módulo recuerda los ya publicados, y compartirlos entre
 * pruebas sería medir el cache en vez de medir la orden.
 */

const FOTO = { path: '/sesiones/hash/uploads/historia.jpg', name: 'historia.jpg', mime: 'image/jpeg', size: 480_000, kind: 'photo', width: 1080, height: 1920, duration: 0, waveform: '' };
const VÍDEO = { path: '/sesiones/hash/uploads/historia.mp4', name: 'historia.mp4', mime: 'video/mp4', size: 8_000_000, kind: 'video', width: 720, height: 1280, duration: 12, waveform: '' };

let turno = 0;

interface Opciones { foto?: Partial<WebUpload>; video?: Partial<WebUpload>; can?: Record<string, unknown>; postFails?: boolean; self?: string }

function sesion(over: Opciones = {}) {
  turno += 1;
  const foto = `historia-foto-${turno}`;
  const video = `historia-video-${turno}`;
  const archivos: WebUpload[] = [
    { ...FOTO, token: foto, path: `${FOTO.path}-${turno}`, ...over.foto } as WebUpload,
    { ...VÍDEO, token: video, path: `${VÍDEO.path}-${turno}`, ...over.video } as WebUpload,
  ];
  const mapa = new Map(archivos.map(item => [item.token, item]));
  const llamadas: Record<string, any>[] = [];
  const dropped: string[] = [];
  const invoke = vi.fn(async (query: Record<string, any>) => {
    llamadas.push(query);
    if (query._ === 'createPrivateChat') return { _: 'chat', id: '555' };
    if (query._ === 'canPostStory') return over.can ?? { _: 'canPostStoryResultOk' };
    if (query._ === 'postStory') { if (over.postFails) throw new Error('Telegram rechazó la historia.'); return { _: 'story', id: 1 }; }
    return { _: 'ok' };
  });
  const context: WebOperationContext = {
    invoke, activeId: () => '100', selfId: () => over.self ?? '9',
    openChat: async () => undefined, closeChat: async () => undefined,
    refreshChat: vi.fn(async () => undefined), refreshHistory: async () => undefined,
    projectMessages: async (items) => items,
    uploads: () => ({ get: (token: string) => mapa.get(token), drop: vi.fn(async (token: string) => { dropped.push(token); }) } as unknown as WebUploadStore),
  };
  const publica = () => llamadas.filter(item => item._ === 'postStory').pop();
  return { context, llamadas, dropped, publica, foto, video, ruta: (archivos[0] as WebUpload).path };
}

describe('la historia publicada desde el navegador', () => {
  it('copia el orden del puente: Guardados, comprobación y publicación', async () => {
    const { context, llamadas, foto } = sesion();
    expect(await executeWebOperation(context, 'story.create.photo', { token: foto })).toBe(true);
    expect(llamadas.map(item => item._)).toEqual(['createPrivateChat', 'canPostStory', 'postStory']);
    expect(llamadas[0]).toEqual({ _: 'createPrivateChat', user_id: '9', force: false }); // `NativeBridge.java:451`.
    expect(llamadas[1]).toEqual({ _: 'canPostStory', chat_id: 555 });
  });

  it('arma el `PostStory` con los campos del puente', async () => {
    const { context, publica, foto, ruta } = sesion();
    await executeWebOperation(context, 'story.create.photo', { token: foto, text: '  Una tarde  ' });
    const post = publica()!;
    expect(post.chat_id).toBe(555);
    expect(post.content).toEqual({ _: 'inputStoryContentPhoto', photo: { _: 'inputFileLocal', path: ruta }, added_sticker_file_ids: [] });
    expect(post.caption).toEqual({ _: 'formattedText', text: 'Una tarde', entities: [] }); // `NativeBridge.java:465`: `trim()` y sin entidades.
    expect(post.areas).toBeNull();
    expect(post.privacy_settings).toEqual({ _: 'storyPrivacySettingsContacts', except_user_ids: [] }); // «Mis contactos» es la marcable de `:458`.
    expect(post).toMatchObject({ album_ids: null, active_period: 86400, from_story_full_id: null, is_posted_to_chat_page: false, protect_content: false });
  });

  it('el nombre decide el tipo, y el archivo equivocado se rechaza', async () => {
    const fotoMala = sesion();
    await expect(executeWebOperation(fotoMala.context, 'story.create.photo', { token: fotoMala.video })).rejects.toThrow('Selecciona una imagen.');
    const videoMalo = sesion();
    await expect(executeWebOperation(videoMalo.context, 'story.create.video', { token: videoMalo.foto })).rejects.toThrow('Selecciona un vídeo MP4.');
    expect(fotoMala.llamadas.length).toBe(0);
    expect(videoMalo.llamadas.length).toBe(0);
  });

  it('las tres audiencias salen con su clase y la desconocida se niega', async () => {
    const todos = sesion();
    await executeWebOperation(todos.context, 'story.create.photo', { token: todos.foto, audience: 'everyone' });
    expect(todos.publica()!.privacy_settings).toEqual({ _: 'storyPrivacySettingsEveryone', except_user_ids: [] });
    const amigos = sesion();
    await executeWebOperation(amigos.context, 'story.create.photo', { token: amigos.foto, audience: 'close' });
    expect(amigos.publica()!.privacy_settings).toEqual({ _: 'storyPrivacySettingsCloseFriends' });
    const rara = sesion();
    await expect(executeWebOperation(rara.context, 'story.create.photo', { token: rara.foto, audience: 'todos' })).rejects.toThrow('Elige una audiencia para la historia.');
    expect(rara.llamadas.map(item => item._)).toEqual([]);
  });

  it('el área del enlace lleva la posición del puente y su propio filtro', async () => {
    const { context, publica, foto } = sesion();
    await executeWebOperation(context, 'story.create.photo', { token: foto, link: ' https://webrom.cc ' });
    expect(publica()!.areas).toEqual({
      _: 'inputStoryAreas',
      areas: [{
        _: 'inputStoryArea',
        position: { _: 'areaPosition', x_percentage: 50, y_percentage: 84, width_percentage: 72, height_percentage: 8, rotation_angle: 0, corner_radius_percentage: 2 },
        type: { _: 'inputStoryAreaTypeLink', url: 'https://webrom.cc' },
      }],
    });
    for (const malo of ['webrom.cc', 'ftp://webrom.cc', 'https://ab', `https://w${'x'.repeat(200)}`]) {
      const prueba = sesion();
      await expect(executeWebOperation(prueba.context, 'story.create.photo', { token: prueba.foto, link: malo })).rejects.toThrow('El enlace debe empezar por http://, https:// o tg://.'); // `NativeBridge.java:467`.
    }
  });

  it('el pie se corta en mil veinticuatro, que es el filtro del campo', async () => {
    const { context, publica, foto } = sesion();
    await executeWebOperation(context, 'story.create.photo', { token: foto, text: 'a'.repeat(1400) });
    expect(publica()!.caption.text).toHaveLength(1024); // `NativeBridge.java:456`: `LengthFilter(1024)`.
  });

  it('la foto tiene que venir recortada y en JPEG, como la deja el navegador', async () => {
    const casos: [string, Partial<WebUpload>, string][] = [
      ['documentos', { kind: 'document', mime: 'application/pdf' }, 'Selecciona una imagen.'],
      ['heic', { mime: 'image/heic' }, 'La historia de foto se publica en JPEG, que es como la codifica el navegador.'],
      ['sin recortar', { width: 1600, height: 900 }, 'La foto de historia debe medir 1080 × 1920 píxeles.'],
      ['pesada', { size: 11 * 1024 * 1024 }, 'La foto de historia supera 10 MB tras optimizarla.'],
    ];
    for (const [nombre, sobre, frase] of casos) {
      const { context, llamadas, foto } = sesion({ foto: sobre });
      await expect(executeWebOperation(context, 'story.create.photo', { token: foto }), nombre).rejects.toThrow(frase);
      expect(llamadas.length, nombre).toBe(0);
    }
  });

  it('el vídeo lleva la portada de medio segundo y su silencio pedido', async () => {
    const { context, publica, video } = sesion();
    await executeWebOperation(context, 'story.create.video', { token: video, silent: true });
    expect(publica()!.content).toEqual({
      _: 'inputStoryContentVideo', video: { _: 'inputFileLocal', path: `/sesiones/hash/uploads/historia.mp4-${turno}` }, added_sticker_file_ids: [],
      duration: 12, cover_frame_timestamp: 0.5, is_animation: true, // `NativeBridge.java:469`: el `0.5` y el `silent` del puente.
    });
  });

  it('las cuatro reglas de `VideoStoryProcessor` se respetan', async () => {
    const casos: [string, Partial<WebUpload>, string][] = [
      ['vacío', { size: 0 }, 'El vídeo está vacío.'],
      ['de veintiuno', { size: 21 * 1024 * 1024 }, 'El vídeo supera 20 MB.'],
      ['corto', { duration: 0 }, 'La historia de vídeo debe durar entre 1 y 60 segundos.'],
      ['largo', { duration: 90 }, 'La historia de vídeo debe durar entre 1 y 60 segundos.'],
    ];
    for (const [nombre, sobre, frase] of casos) {
      const { context, llamadas, video } = sesion({ video: sobre });
      await expect(executeWebOperation(context, 'story.create.video', { token: video }), nombre).rejects.toThrow(frase);
      expect(llamadas.length, nombre).toBe(0);
    }
  });

  it('sin cuenta no hay historia, y sin vale tampoco', async () => {
    const fuera = sesion({ self: '' });
    await expect(executeWebOperation(fuera.context, 'story.create.photo', { token: fuera.foto })).rejects.toThrow('Espera a que tu cuenta termine de conectar para publicar historias.');
    const perdido = sesion();
    await expect(executeWebOperation(perdido.context, 'story.create.photo', { token: 'vale-ajeno' })).rejects.toThrow('El archivo ya no está disponible en el servidor. Vuelve a elegirlo.');
    expect(fuera.llamadas.length).toBe(0);
    expect(perdido.llamadas.length).toBe(0);
  });

  it('un Guardados que no llega se niega en vez de publicar a cero', async () => {
    const { context, llamadas, foto } = sesion();
    context.invoke = async (query: Record<string, any>) => {
      llamadas.push(query);
      return query._ === 'createPrivateChat' ? { _: 'ok' } : { _: 'canPostStoryResultOk' };
    };
    await expect(executeWebOperation(context, 'story.create.photo', { token: foto })).rejects.toThrow('Telegram no devolvió «Mensajes guardados», que es donde se publica la historia.');
    expect(llamadas.map(item => item._)).toEqual(['createPrivateChat']);
  });

  it('las seis negativas de Telegram viajan traducidas y la séptima cae en la frase general', async () => {
    const casos: [string, string][] = [
      ['canPostStoryResultPremiumNeeded', 'Telegram indica que hace falta Premium para publicar otra historia.'],
      ['canPostStoryResultBoostNeeded', 'Telegram indica que este chat necesita más boosts para publicar historias.'],
      ['canPostStoryResultActiveStoryLimitExceeded', 'Alcanzaste el límite de historias activas de Telegram.'],
      ['canPostStoryResultWeeklyLimitExceeded', 'Alcanzaste el límite semanal de historias de Telegram.'],
      ['canPostStoryResultMonthlyLimitExceeded', 'Alcanzaste el límite mensual de historias de Telegram.'],
      ['canPostStoryResultLiveStoryIsActive', 'Termina la historia en vivo antes de publicar otra.'],
      ['canPostStoryResultUnknown', STORY_NO_PERMITE],
    ];
    for (const [respuesta, frase] of casos) {
      expect(storyPostLimit({ _: respuesta }), respuesta).toBe(frase);
      const { context, llamadas, foto } = sesion({ can: { _: respuesta } });
      await expect(executeWebOperation(context, 'story.create.photo', { token: foto })).rejects.toThrow(frase);
      expect(llamadas.map(item => item._), respuesta).toEqual(['createPrivateChat', 'canPostStory']);
    }
    expect(storyPostLimit(null)).toBe(STORY_NO_PERMITE);
    expect(storyPostLimit({ _: 'canPostStoryResultOk' })).toBe(STORY_NO_PERMITE); // nunca se usa: el `Ok` es el camino bueno
  });

  it('el archivo no se borra al publicar y el vale no sirve dos veces', async () => {
    const { context, llamadas, dropped, foto } = sesion();
    await executeWebOperation(context, 'story.create.photo', { token: foto });
    expect(dropped).toEqual([]); // `NativeBridge.java:485`: TDLib sigue leyendo la ruta después de responder.
    await expect(executeWebOperation(context, 'story.create.photo', { token: foto })).rejects.toThrow('Esta historia ya se publicó. Elige el archivo otra vez si quieres repetir.');
    expect(llamadas.filter(item => item._ === 'postStory')).toHaveLength(1);
  });

  it('si Telegram falla, el vale sigue vivo para reintentar', async () => {
    const { context, llamadas, foto } = sesion({ postFails: true });
    await expect(executeWebOperation(context, 'story.create.photo', { token: foto })).rejects.toThrow('Telegram rechazó la historia.');
    await expect(executeWebOperation(context, 'story.create.photo', { token: foto })).rejects.toThrow('Telegram rechazó la historia.'); // `NativeBridge.java:478` re-habilita el botón
    expect(llamadas.filter(item => item._ === 'postStory')).toHaveLength(2);
  });

  it('lo que no es de las dos sigue sin brazo, con su frase de siempre', async () => {
    const { context, foto } = sesion();
    await expect(executeWebOperation(context, 'story.publish', {})).rejects.toThrow('«story.publish» no tiene integración web.');
    await expect(executeWebOperation(context, 'story.create', { token: foto })).rejects.toThrow('«story.create» no tiene integración web.');
  });

  it('el brazo está en la tabla: ninguna de las dos cae en el default', async () => {
    const { context, foto, video } = sesion();
    await expect(executeWebOperation(context, 'story.create.photo', { token: foto })).resolves.toBe(true);
    await expect(executeWebOperation(context, 'story.create.video', { token: video })).resolves.toBe(true);
  });
});
