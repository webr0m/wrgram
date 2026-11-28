import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * El permiso de los complementos, medido contra el archivo del aparato.
 *
 * `NativeBridge.java:880` escribe una preferencia por cuenta y `NativeSnapshot.java:85` solo la lee con cuenta
 * delante; aquí eso son dos variables de módulo y un archivo JSON. Las pruebas cargan el módulo en cada caso porque
 * el estado —la cuenta y su espejo— vive dentro del archivo, no dentro de la prueba.
 */

const clave = 'wrgram.plugins.v1';
// El archivo del aparato es IndexedDB (`deviceStore.ts` sobre `devicePreferences.ts`): aquí el disco es un `Map`.
const map = new Map<string, string>();
let sinSitio = false;
vi.mock('./devicePreferences', () => ({
  readPreference: async (key: string) => map.get(key),
  writePreference: async (key: string, value?: string) => {
    if (sinSitio) throw new Error('QuotaExceededError');
    if (value === undefined) map.delete(key); else map.set(key, value);
  },
}));
const memory = (initial: Record<string, string> = {}) => {
  sinSitio = false;
  map.clear();
  for (const [key, value] of Object.entries(initial)) map.set(key, value);
  return { raw: map };
};

type Modulo = typeof import('./web-plugins');
let plugins: Modulo;

async function carga(inicial: Record<string, string> = {}) {
  vi.resetModules();
  const box = memory(inicial);
  plugins = await import('./web-plugins');
  plugins.pluginAccount('');
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  return box;
}

const marcos = () => {
  const list: Record<string, unknown>[] = [];
  return { list, notify: (state: Record<string, unknown>) => { list.push(state); } };
};

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('la puerta de los complementos en el navegador', () => {
  it('sin cuenta no hay nada concedido, y la orden no escribe', async () => {
    const box = await carga();
    expect(plugins.permissionsFor()).toEqual({ notes: false, replies: false });
    await expect(plugins.pluginOperation('plugin.permission', { plugin: 'notes', value: true })).rejects.toThrow('Solicitud no válida o función no disponible.');
    expect(box.raw.size).toBe(0);
  });

  it('la cuenta la presta el fotograma, y solo si es un número que no es cero', async () => {
    const box = await carga({ [clave]: JSON.stringify({ '7': { notes: true, replies: true } }) });
    for (const raro of ['0', '', '7a', '-7', '7.5']) {
      plugins.pluginAccount(raro);
      expect(plugins.permissionsFor(), `cuenta ${raro}`).toEqual({ notes: false, replies: false });
    }
    plugins.pluginAccount('7');
    expect(plugins.permissionsFor()).toEqual({ notes: true, replies: true });
    expect(box.raw.size).toBe(1);
  });

  it('conceder notas escribe la cuenta por delante y avisa con su fotograma', async () => {
    const box = await carga();
    const { list, notify } = marcos();
    plugins.pluginAccount('7');
    expect(await plugins.pluginOperation('plugin.permission', { plugin: 'notes', value: true }, notify)).toBe(true);
    expect(list).toEqual([{ permissions: { notes: true, replies: false } }]);
    expect(JSON.parse(String(box.raw.get(clave)))).toEqual({ '7': { notes: true, replies: false } });
  });

  it('revocar y no mandar `value` son lo mismo, que es lo que hace `getBoolean` del puente', async () => {
    await carga();
    const { list, notify } = marcos();
    plugins.pluginAccount('7');
    await plugins.pluginOperation('plugin.permission', { plugin: 'notes', value: true }, notify);
    expect(await plugins.pluginOperation('plugin.permission', { plugin: 'notes', value: false }, notify)).toBe(true);
    await plugins.pluginOperation('plugin.permission', { plugin: 'notes' }, notify);
    expect(plugins.permissionsFor()).toEqual({ notes: false, replies: false });
    expect(list.at(-1)).toEqual({ permissions: { notes: false, replies: false } });
  });

  it('un nombre que no es complemento, ausente o de veintiuno no se guarda', async () => {
    const box = await carga();
    plugins.pluginAccount('7');
    for (const plugin of [undefined, 'notes ', 'x'.repeat(21), 7, null, 'Notes', 'replies.extra']) {
      await expect(plugins.pluginOperation('plugin.permission', { plugin, value: true })).rejects.toThrow('Solicitud no válida o función no disponible.');
    }
    expect(box.raw.size).toBe(0);
    expect(plugins.permissionsFor()).toEqual({ notes: false, replies: false });
  });

  it('lo concedido en una cuenta no vale para la otra', async () => {
    await carga();
    plugins.pluginAccount('7');
    await plugins.pluginOperation('plugin.permission', { plugin: 'replies', value: true });
    plugins.pluginAccount('8');
    expect(plugins.permissionsFor()).toEqual({ notes: false, replies: false });
    plugins.pluginAccount('7');
    expect(plugins.permissionsFor()).toEqual({ notes: false, replies: true });
  });

  it('el archivo escrito por otra versión no rompe el arranque', async () => {
    for (const crudo of ['{', '[]', 'null', '"7"', JSON.stringify({ '7': 'notas' })]) {
      const box = await carga({ [clave]: crudo });
      plugins.pluginAccount('7');
      expect(plugins.permissionsFor(), String(crudo)).toEqual({ notes: false, replies: false });
      await plugins.pluginOperation('plugin.permission', { plugin: 'notes', value: true });
      expect(JSON.parse(String(box.raw.get(clave)))).toEqual({ '7': { notes: true, replies: false } });
    }
  });

  it('las claves que no son una cuenta se tiran, y lo que no es booleano cuenta como negado', async () => {
    const box = await carga({ [clave]: JSON.stringify({ '0': { notes: true }, abc: { notes: true }, '9': { notes: true, replies: 'si' } }) });
    plugins.pluginAccount('9');
    expect(plugins.permissionsFor()).toEqual({ notes: true, replies: false });
    await plugins.pluginOperation('plugin.permission', { plugin: 'replies', value: true });
    expect(JSON.parse(String(box.raw.get(clave)))).toEqual({ '9': { notes: true, replies: true } });
  });

  it('si el almacén no cabe, el permiso manda igual durante la visita', async () => {
    await carga();
    sinSitio = true;
    plugins.pluginAccount('7');
    expect(await plugins.pluginOperation('plugin.permission', { plugin: 'notes', value: true })).toBe(true);
    expect(plugins.permissionsFor()).toEqual({ notes: true, replies: false });
  });

  it('los dos complementos se suman sin borrarse entre sí', async () => {
    await carga();
    plugins.pluginAccount('7');
    await plugins.pluginOperation('plugin.permission', { plugin: 'notes', value: true });
    await plugins.pluginOperation('plugin.permission', { plugin: 'replies', value: true });
    expect(plugins.permissionsFor()).toEqual({ notes: true, replies: true });
  });

  it('la puerta solo conoce su nombre, y viaja con las funciones del navegador', async () => {
    await carga();
    expect([...plugins.PLUGIN_METHODS]).toEqual(['plugin.permission']);
    plugins.pluginAccount('7');
    const { list, notify } = marcos();
    await expect(plugins.pluginOperation('notas', {}, notify)).rejects.toThrow('Solicitud no válida o función no disponible.');
    const { browserOperation } = await import('./web-browser');
    expect(await browserOperation('plugin.permission', { plugin: 'notes', value: true }, notify)).toBe(true);
    expect(list).toEqual([{ permissions: { notes: true, replies: false } }]);
  });
});
