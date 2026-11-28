import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareStory, storyMethod } from './web-story';

type Any = Record<string, any>;
interface Opciones {
  /** Dimensiones del bitmap que el navegador decodifica (`decodificar`) y las que anuncia al subir (`measure`). */
  imagen?: { width: number; height: number };
  /** Lo que pesa el JPEG en cada pasada de la escalera de calidad; el último valor es el que se sube. */
  codas?: number[];
  /** `video/*` que el navegador mide: sin estas cifras `videoSize` no llega a resolver. */
  video?: { duration: number; width?: number; height?: number };
  /** El códec que el navegador no trae: el elemento de vídeo lanza `error` en vez de sus metadatos (`:43`). */
  videoFalla?: boolean;
  /** El archivo que el selector entrega al confirmar; sin él, el selector se cierra como si se cancelara. */
  file?: File;
  /** `createImageBitmap` falla (códec que el navegador no trae) o el lienzo no tiene contexto 2d. */
  sinBitmap?: boolean;
  sinLienzo?: boolean;
}
const MB = 1024 * 1024;

/**
 * El mismo esqueleto de `web-attachments.test.ts`: un `<input>` que dispara el plan elegido en `click()`, un
 * `<video>` que contesta sus metadatos en microtareas y un `<canvas>` cuyas pasadas de calidad se programan.
 */
function entorno(op: Opciones = {}) {
  const inputs: Any[] = [];
  const codas = [...(op.codas ?? [4096])];
  const calidades: number[] = [];
  const cuadros: number[][] = [];
  const tamaños: [number, number][] = [];
  const subidas: { url: string; init: Any; body: unknown }[] = [];
  const doc = {
    createElement: (tag: string): Any => {
      if (tag === 'input') {
        const input: Any = { type: '', accept: '', multiple: false, capture: '', style: {}, files: [], listeners: {}, setAttribute() { /* el aria-hidden no se comprueba aquí */ }, addEventListener(name: string, fn: () => void) { (input.listeners[name] ??= []).push(fn); }, remove() { /* el alta del input no le sirve a nadie */ }, click() { if (!op.file) { dispatch(input, 'cancel'); return; } input.files = [op.file]; dispatch(input, 'change'); } };
        inputs.push(input);
        return input;
      }
      if (tag === 'video') {
        const video: Any = { listeners: {}, preload: '', muted: false, playsInline: false, videoWidth: op.video?.width ?? 720, videoHeight: op.video?.height ?? 1280, duration: op.video?.duration ?? 8 };
        video.addEventListener = (name: string, fn: () => void) => { (video.listeners[name] ??= []).push(fn); };
        video.removeEventListener = () => undefined;
        Object.defineProperty(video, 'src', { set: () => queueMicrotask(() => video.listeners[op.videoFalla ? 'error' : 'loadedmetadata']?.forEach((fn: () => void) => fn())) });
        Object.defineProperty(video, 'currentTime', { set: () => queueMicrotask(() => video.listeners.seeked?.forEach((fn: () => void) => fn())) });
        return video;
      }
      const canvas: Any = { width: 0, height: 0, getContext: () => (op.sinLienzo ? null : { drawImage: (...args: unknown[]) => cuadros.push(args.slice(1).map(Number)) }) }; // Se anota el recorte, que es la matemática copiada de `:42`; la imagen de origen no.
      canvas.toDataURL = (_type: string, quality: number) => {
        calidades.push(quality);
        // Con calidad menor de uno es la miniatura (0.8 de la foto, 0.62 del fotograma); con entera, la escalera.
        if (quality < 1) return 'data:image/jpeg;base64,miniatura';
        const bytes = codas.shift() ?? 4096;
        return `data:image/jpeg;base64,${bytes}`;
      };
      return canvas;
    },
    body: { append: () => undefined },
  };
  vi.stubGlobal('document', doc);
  // `atob` devuelve tantos caracteres como bytes anuncia el lienzo: la escalera se recorre sin codificar de verdad.
  vi.stubGlobal('atob', (payload: string) => 'a'.repeat(Number(payload) || 0));
  vi.stubGlobal('createImageBitmap', vi.fn(async (_file: File, options?: Any) => {
    if (op.sinBitmap) throw new Error('codec');
    const size = options ? (op.imagen ?? { width: 3000, height: 2000 }) : { width: 1080, height: 1920 };
    tamaños.push([size.width, size.height]);
    return { width: size.width, height: size.height, close: vi.fn() };
  }));
  const fetch = vi.fn(async (url: string, init: Any) => {
    subidas.push({ url, init, body: init.body });
    return new Response(JSON.stringify({ token: 'historia00000001', name: init.headers['x-wrgram-name'] ? decodeURIComponent(init.headers['x-wrgram-name']) : 'historia.jpg', size: init.body.size, mime: (decodeURIComponent(init.headers['x-wrgram-mime'] ?? '') || 'image/jpeg').split('/')[0].startsWith('video') ? 'video/mp4' : 'image/jpeg', kind: 'photo' }), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetch);
  return { inputs, calidades, cuadros, tamaños, subidas, fetch };
}
const dispatch = (input: Any, event: string) => input.listeners[event]?.forEach((fn: () => void) => fn());
const foto = (name = 'playa.jpg', size = 2_000, type = 'image/jpeg') => new File([new Uint8Array(size)], name, { type });
const clip = (duration = 8, name = 'clip.mp4', size = 4_000) => entorno({ video: { duration }, file: foto(name, size, 'video/mp4') });

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('la historia preparada en el navegador', () => {
  it('la foto se recorta centrada a la razón de Telegram', async () => {
    const mundo = entorno({ imagen: { width: 3000, height: 2000 }, file: foto() });
    await prepareStory('photo');
    // `StoryPhotoProcessor.java:42`: de 3000 × 2000 se quedan 1125 × 2000 desplazados (3000 − 1125) / 2 = 937.
    expect(mundo.cuadros).toEqual([[937, 0, 1125, 2000, 0, 0, 1080, 1920]]);
  });
  it('un retrato alto se recorta por abajo la mitad que sobra', async () => {
    const mundo = entorno({ imagen: { width: 1000, height: 3000 }, file: foto('retrato.png', 2_000, 'image/png') });
    await prepareStory('photo');
    // `:42` con la rama contraria: 1000 / (1080/1920) = 1777.78 → 1778, y (3000 − 1778) / 2 = 611.
    expect(mundo.cuadros).toEqual([[0, 611, 1000, 1778, 0, 0, 1080, 1920]]);
  });
  it('la escalera baja de diez en diez hasta caber en diez megas', async () => {
    const mundo = entorno({ codas: [11 * MB, 11 * MB, 9 * MB], file: foto() });
    const draft = await prepareStory('photo');
    expect(mundo.calidades).toEqual([90, 80, 70, 0.8]); // `:46` recodifica 90 → 80 → 70 y `:48` pide la miniatura al final.
    expect(draft).toMatchObject({ kind: 'photo', size: 9 * MB, mime: 'image/jpeg' });
    expect(mundo.subidas).toHaveLength(1);
  });
  it('diez megas son el techo aunque baje la calidad', async () => {
    const mundo = entorno({ codas: [11 * MB, 11 * MB, 11 * MB, 11 * MB], file: foto() });
    await expect(prepareStory('photo')).rejects.toThrow('La foto de historia supera 10 MB tras optimizarla.'); // `:47`.
    expect(mundo.calidades).toEqual([90, 80, 70, 60]); // Cuatro intentos y se corta: `while(quality>=60)`.
    expect(mundo.fetch).not.toHaveBeenCalled();
  });
  it('la subida lleva el nombre, el tipo y las medidas de la foto recortada', async () => {
    const mundo = entorno({ file: foto() });
    const draft = await prepareStory('photo');
    expect(draft).toMatchObject({ kind: 'photo', token: 'historia00000001', name: 'historia.jpg', preview: 'data:image/jpeg;base64,miniatura' });
    const { url, init } = mundo.subidas[0];
    expect(url).toBe('/api/v1/telegram/upload');
    expect(init.headers['x-wrgram-name']).toBe('historia.jpg');
    expect(init.headers['x-wrgram-mime']).toBe('image/jpeg');
    expect(init.headers['x-wrgram-width']).toBe('1080'); // El `measure` del archivo ya recodificado, no el del aparato.
    expect(init.headers['x-wrgram-height']).toBe('1920');
    expect(init.headers['x-wrgram-duration']).toBeUndefined();
    expect(init.body.type).toBe('image/jpeg');
    expect(mundo.tamaños).toEqual([[3000, 2000], [1080, 1920]]);
  });
  it('el EXIF lo endereza el navegador y no una matriz propia', async () => {
    const mundo = entorno({ file: foto() });
    await prepareStory('photo');
    const bitmap = (globalThis as Any).createImageBitmap;
    expect(bitmap.mock.calls[0][1]).toEqual({ imageOrientation: 'from-image' }); // `:38-40` se resuelve aquí.
    expect(bitmap).toHaveBeenCalledTimes(2); // Decodificar una vez y medir la recortada: no se decodifica dos.
    expect(mundo.tamaños[0]).toEqual([3000, 2000]); // El lienzo parte del bitmap enderezado, no del archivo crudo.
  });
  it('cancelar el selector no sube nada', async () => {
    const mundo = entorno();
    expect(await prepareStory('photo')).toBeNull(); // `NativeBridge.java:449` con `uri == null`.
    expect(mundo.fetch).not.toHaveBeenCalled();
    expect(mundo.inputs[0]).toMatchObject({ type: 'file', multiple: false, accept: 'image/*' }); // `:26`.
  });
  it('la cámara la ofrece el filtro, no un botón aparte', async () => {
    const mundo = entorno({ file: foto() });
    await prepareStory('photo');
    expect(mundo.inputs[0].capture).toBe(''); // `pickImageOrCameraForStory` deja en el navegador las fuentes.
    const video = entorno({ video: { duration: 12 }, file: foto('clip.mp4', 4_000, 'video/mp4') });
    await prepareStory('video');
    expect(video.inputs[0].accept).toBe('video/*'); // `VideoStoryProcessor.java:33`.
  });
  it('los cuatro rechazos de la foto, con su frase', async () => {
    await entorno({ file: foto('peli.mp4', 2_000, 'video/mp4') });
    await expect(prepareStory('photo')).rejects.toThrow('Selecciona una imagen.'); // `:26`.
    await entorno({ file: foto('gordo.jpg', 20 * MB + 1) });
    await expect(prepareStory('photo')).rejects.toThrow('La imagen supera 20 MB.'); // `:28`.
    await entorno({ imagen: { width: 20_000, height: 400 }, file: foto() });
    await expect(prepareStory('photo')).rejects.toThrow('Las dimensiones de la imagen no son válidas.'); // `:34`.
    await entorno({ sinBitmap: true, file: foto() });
    await expect(prepareStory('photo')).rejects.toThrow('No se pudo decodificar la imagen.'); // `:37`.
  });
  it('un navegador sin lienzo no publica y lo dice', async () => {
    await entorno({ sinLienzo: true, file: foto() });
    await expect(prepareStory('photo')).rejects.toThrow('Este navegador no puede preparar la imagen de historia.'); // `:43` no tiene con qué dibujar.
    await entorno({ file: foto() });
    vi.stubGlobal('createImageBitmap', undefined); // El decodificador no existe en este motor (`:32`).
    await expect(prepareStory('photo')).rejects.toThrow('Este navegador no puede preparar la imagen de historia.');
  });
  it('el vídeo que el navegador no decodifica se corta antes de subirlo', async () => {
    entorno({ videoFalla: true, file: foto('rareza.mkv', 3_000, 'video/matroska') });
    await expect(prepareStory('video')).rejects.toThrow('No se pudo leer el vídeo.'); // `VideoStoryProcessor.java:43`.
  });
  it('el vídeo se sube tal cual, con su duración exacta', async () => {
    const mundo = clip(45.7);
    const draft = await prepareStory('video');
    expect(draft).toMatchObject({ kind: 'video', token: 'historia00000001', duration: 45.7, mime: 'video/mp4', preview: 'data:image/jpeg;base64,miniatura' });
    expect((mundo.subidas[0].body as File).name).toBe('clip.mp4'); // `VideoStoryProcessor.java:38`: no se re-codifica, se copia el archivo.
    expect(mundo.subidas[0].init.headers['x-wrgram-duration']).toBe('46'); // Al gateway sigue yendo el entero de siempre.
  });
  it('los rechazos del vídeo, con la frase de cada línea', async () => {
    await entorno({ file: foto('gato.jpg', 2_000) });
    await expect(prepareStory('video')).rejects.toThrow('Selecciona un vídeo MP4.'); // `:33`.
    await entorno({ file: foto('gordo.mp4', 20 * MB + 1, 'video/mp4') });
    await expect(prepareStory('video')).rejects.toThrow('El vídeo supera 20 MB.'); // `:35`.
    await entorno({ file: foto('vacio.mp4', 0, 'video/mp4') });
    await expect(prepareStory('video')).rejects.toThrow('El vídeo está vacío.'); // `:48`.
    await clip(0.6);
    await expect(prepareStory('video')).rejects.toThrow('La historia de vídeo debe durar entre 1 y 60 segundos.'); // `:62`, y 0.6 no se redondea a 1.
    await clip(61);
    await expect(prepareStory('video')).rejects.toThrow(/entre 1 y 60 segundos/);
  });
  it('el nombre del método es el que declara Android', () => {
    expect(storyMethod('photo')).toBe('story.create.photo');
    expect(storyMethod('video')).toBe('story.create.video');
  });
});
