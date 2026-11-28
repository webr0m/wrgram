import { afterEach, describe, expect, it, vi } from 'vitest';

// El espejo del aparato (`deviceStore.ts`) lee y escribe a través de `devicePreferences.ts`; aquí el disco es un
// `Map` de verdad y la hidratación se espera de verdad, que es lo que el navegador hace con IndexedDB.
const disk = new Map<string, string>();
vi.mock('./devicePreferences', () => ({
  readPreference: async (key: string) => disk.get(key),
  writePreference: async (key: string, value?: string) => { if (value === undefined) disk.delete(key); else disk.set(key, value); },
}));

type Modulo = typeof import('./web-appearance');
let apariencia: Modulo;
let browserOperation: typeof import('./web-browser')['browserOperation'];
let createHttpPort: typeof import('./httpPort')['createHttpPort'];

/** Deja pasar la hidratación y las escrituras pendientes del `Map`. */
async function asienta(): Promise<void> {
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
}

async function carga(inicial: Record<string, string> = {}): Promise<void> {
  disk.clear();
  for (const [key, value] of Object.entries(inicial)) disk.set(key, value);
  vi.resetModules();
  apariencia = await import('./web-appearance');
  browserOperation = (await import('./web-browser')).browserOperation;
  createHttpPort = (await import('./httpPort')).createHttpPort;
  await asienta();
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('el aspecto del navegador', () => {
  it('arranca con los valores que proyecta `NativeSnapshot.java:540`', async () => {
    await carga();
    expect(apariencia.storedAppearance()).toEqual({
      theme: 'gold', font: 16, compact: false, typing: true, enter: false, fontFamily: 'system', wallpaper: 'none',
      auto: false, customThemes: [], chatThemes: {}, navigation: 'bar', systemDark: false,
    });
  });

  it('guarda el tema que pide la pantalla y lo entrega en un fotograma de estado', async () => {
    await carga();
    const frames: Record<string, unknown>[] = [];
    expect(await browserOperation('appearance', { theme: 'night', font: 18 }, state => frames.push(state))).toBe(true);
    expect(JSON.parse(disk.get('wrgram.appearance.v1') as string)).toMatchObject({ theme: 'night', font: 18 });
    expect(apariencia.storedAppearance()).toMatchObject({ theme: 'night', font: 18, typing: true });
    expect(frames[0].appearance).toMatchObject({ theme: 'night', font: 18 });
  });

  it('cada clave que no llega deja la suya intacta, como los `if (p.has(...))` del puente', async () => {
    await carga();
    await apariencia.appearanceOperation('appearance', { theme: 'ocean', compact: true }, undefined);
    expect(apariencia.storedAppearance()).toMatchObject({ theme: 'ocean', compact: true, font: 16 });
    await apariencia.appearanceOperation('appearance', { font: 21 }, undefined);
    expect(apariencia.storedAppearance()).toMatchObject({ theme: 'ocean', compact: true, font: 21 });
  });

  it('lo que se escribe esta visita manda sobre lo que el disco conteste tarde', async () => {
    await carga({ 'wrgram.appearance.v1': '{"theme":"forest"}' });
    await apariencia.appearanceOperation('appearance', { theme: 'day' }, undefined);
    await asienta();
    expect(apariencia.storedAppearance().theme).toBe('day');
  });

  it.each<[string, Record<string, unknown>]>([
    ['el tema fuera de `Palette.IDS`', { theme: 'cromoterapia' }],
    ['el tema demasiado largo', { theme: 'a'.repeat(21) }],
    ['el tema que no es texto', { theme: 4 }],
    ['la letra por debajo de doce', { font: 11 }],
    ['la letra por encima de veinticuatro', { font: 25 }],
    ['la letra con decimales', { font: 16.5 }],
    ['una tipografía inventada', { fontFamily: 'comic' }],
    ['un fondo inventado', { wallpaper: 'mandala' }],
    ['un botón de navegación inventado', { navigation: 'esquina' }],
    ['el compacto escrito como texto', { compact: 'sí' }],
    ['tres lados de gesto', { gestures: { left: 'reply', right: 'menu', arriba: 'copy' } }],
    ['un gesto sin acción conocida', { gestures: { left: 'volar' } }],
    ['ciento un chats con tema', { chatThemes: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`${i}`, 'night'])) }],
    ['un chat sin tema', { chatThemes: { '12': '' } }],
    ['veintiún temas guardados', { customThemes: Array.from({ length: 21 }, () => ({ name: 'x', palette: {} })) }],
    ['un tema sin nombre', { custom: { name: '', scheme: 'dark', palette: {} } }],
  ])('rechaza %s', async (_caso, params) => {
    await carga();
    await expect(browserOperation('appearance', params, undefined)).rejects.toThrow();
  });

  it('dice lo de la navegación con la frase del puente', async () => {
    await carga();
    // `NativeBridge.java:3142` mide cuatro caracteres antes de comparar: lo más largo sale con la negativa genérica.
    await expect(browserOperation('appearance', { navigation: 'lateral' }, undefined)).rejects.toThrow('Preferencia de aspecto no válida.');
    await expect(browserOperation('appearance', { navigation: 'fila' }, undefined)).rejects.toThrow('Navegación no válida.');
  });

  it('acepta los veinte nombres de tema que conoce el oráculo', async () => {
    await carga();
    for (const theme of ['gold', 'violet', 'day', 'night', 'ocean', 'forest', 'sunset', 'graphite', 'telegram', 'telegram-night',
      'tgx', 'nekogram', 'plus', 'ayu', 'catogram', 'ime', 'unigram', 'material', 'sixtyfour', 'custom']) {
      expect(await apariencia.appearanceOperation('appearance', { theme }, undefined)).toBe(true);
      expect(apariencia.storedAppearance().theme).toBe(theme);
    }
  });

  it('un `custom` nulo borra el tema propio y un `chatThemes` nulo vacía el mapa', async () => {
    await carga();
    const theme = { id: 'ct-1', name: 'Propio', scheme: 'dark', palette: { canvas: '#101010', surface: '#181818', text: '#f2f2f2', accent: '#d4a017', outgoing: '#2b5a8c' } };
    await apariencia.appearanceOperation('appearance', { theme: 'custom', custom: theme, chatThemes: { '55': 'night' } }, undefined);
    expect(apariencia.storedAppearance().custom?.name).toBe('Propio');
    expect(apariencia.storedAppearance().chatThemes).toEqual({ '55': 'night' });
    await apariencia.appearanceOperation('appearance', { custom: null, chatThemes: null }, undefined);
    expect(apariencia.storedAppearance().custom).toBeUndefined();
    expect(apariencia.storedAppearance().chatThemes).toEqual({});
  });

  it('un archivo ilegible deja el tema por defecto y se limpia', async () => {
    await carga({ 'wrgram.appearance.v1': '{esto no es json' });
    expect(apariencia.storedAppearance().theme).toBe('gold');
    await asienta();
    expect(disk.has('wrgram.appearance.v1')).toBe(false);
  });

  it('lo escrito por otra versión no se cuela: solo valen las claves conocidas', async () => {
    await carga({ 'wrgram.appearance.v1': '{"theme":"night","sesion":"ajena","font":99}' });
    expect(apariencia.storedAppearance().theme).toBe('gold');
    expect(Object.hasOwn(apariencia.storedAppearance(), 'sesion')).toBe(false);
  });

  it('el modo oscuro lo manda el sistema, no el miniPC', async () => {
    await carga();
    vi.stubGlobal('window', { matchMedia: (query: string) => ({ matches: query.includes('dark'), addEventListener: () => undefined, removeEventListener: () => undefined }) });
    expect(apariencia.storedAppearance().systemDark).toBe(true);
  });

  it('la paleta dinámica mezcla el acento del sistema con su fondo', async () => {
    await carga();
    const colors: Record<string, string> = { AccentColor: 'rgb(0, 120, 212)', Canvas: 'rgb(32, 32, 32)', CanvasText: 'rgb(238, 238, 238)' };
    vi.stubGlobal('document', { createElement: () => node(), body: { append: () => undefined } });
    vi.stubGlobal('getComputedStyle', (probe: { style: { color: string } }) => ({ color: colors[probe.style.color] ?? '' }));
    expect(await browserOperation('appearance.systemPalette', {})).toEqual({
      scheme: 'light', accent: '#0078d4', canvas: '#202020', text: '#eeeeee', outgoing: expect.stringMatching(/^#[0-9a-f]{6}$/),
    });
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    expect(await browserOperation('appearance.systemPalette', {})).toMatchObject({ scheme: 'dark', accent: '#0078d4' });
  });

  it('un navegador sin color de acento se niega, como Android bajo la API 31', async () => {
    await carga();
    vi.stubGlobal('document', { createElement: () => node(), body: { append: () => undefined } });
    vi.stubGlobal('getComputedStyle', (probe: { style: { color: string } }) => ({ color: probe.style.color }));
    return expect(browserOperation('appearance.systemPalette', {})).rejects.toThrow('Este navegador no expone el color de acento del sistema.');
  });

  it('`systemColor` solo devuelve hexadecimal', async () => {
    await carga();
    expect(apariencia.systemColor('NoSuchColor')).toBe('');
    vi.stubGlobal('document', { createElement: () => node(), body: { append: () => undefined } });
    vi.stubGlobal('getComputedStyle', () => ({ color: 'rgb(10, 20, 30)' }));
    expect(apariencia.systemColor('Canvas')).toBe('#0a141e');
  });

  it('cambiar el modo del sistema reentrega el aspecto, como `ShellActivity.java:399`', async () => {
    await carga();
    let hook: (() => void) | undefined;
    const media = {
      matches: false,
      addEventListener: (_type: string, fn: () => void) => { hook = fn; },
      removeEventListener: () => { hook = undefined; },
    };
    vi.stubGlobal('window', { matchMedia: () => media });
    const frames: Record<string, unknown>[] = [];
    const stop = apariencia.watchSystemTheme(state => frames.push(state));
    expect(apariencia.storedAppearance().systemDark).toBe(false);
    media.matches = true;
    hook?.();
    expect((frames[0].appearance as { systemDark: boolean }).systemDark).toBe(true);
    stop();
    expect(hook).toBeUndefined();
  });

  it('el puerto resuelve el aspecto sin llamar a la API de Telegram', async () => {
    await carga();
    const fetchImpl = vi.fn();
    const port = createHttpPort({ fetchImpl });
    const heard: string[] = [];
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '7', method: 'appearance', params: { theme: 'day' } }));
    expect(fetchImpl).not.toHaveBeenCalled();
    // Primero el fotograma con el tema nuevo —`App.tsx:466` pinta desde ahí— y después el `true` del puente.
    expect(JSON.parse(heard[0]).state.appearance).toMatchObject({ theme: 'day' });
    expect(JSON.parse(heard[1])).toEqual({ id: '7', result: true });
    port.close();
  });

  it('con el estado de escritura apagado el puerto responde sin subirlo', async () => {
    await carga();
    const fetchImpl = vi.fn(async (_url: string, _init?: Record<string, unknown>) => ({ json: async () => ({ id: 'x', result: true }) }));
    const port = createHttpPort({ fetchImpl });
    const heard: string[] = [];
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'appearance', params: { typing: false } }));
    const escrituras = fetchImpl.mock.calls.filter(call => call[0] === '/api/v1/telegram/rpc');
    expect(escrituras).toHaveLength(1);
    expect(JSON.parse(String(escrituras[0][1]?.body))).toMatchObject({ method: 'typing', params: { active: false } });
    await port.postMessage(JSON.stringify({ id: '2', method: 'typing', params: { active: true } }));
    expect(fetchImpl.mock.calls.filter(call => call[0] === '/api/v1/telegram/rpc')).toHaveLength(1);
    expect(JSON.parse(heard[heard.length - 1])).toEqual({ id: '2', result: true });
    port.close();
  });
});

/** Un nodo mínimo: `systemColor` solo escribe `style.color`, lo mete en el cuerpo y lo quita. */
function node() {
  const style: Record<string, string> = {};
  return { style, setAttribute: () => undefined, remove: () => undefined, appendChild: () => undefined };
}
