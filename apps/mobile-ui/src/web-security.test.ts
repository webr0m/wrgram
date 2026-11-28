import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * El bloqueo de la web, medido contra su propio archivo.
 *
 * En Android la credencial la guarda el sistema y `AppLock` solo conserva cuatro preferencias; en el navegador el
 * almacén es a la vez la puerta y la cerradura, así que aquí se mide lo que se escribe, lo que se lee y lo que nunca
 * se guarda: el código tiene que salir hecho hash con su sal, y el `biometric` tiene que quedarse en `false`
 * precisamente porque nadie lo comprueba. Las pruebas recargan el módulo en cada caso porque el estado —el espejo,
 * el `abierto` y el `enSegundoPlano`— vive dentro del archivo, no dentro de la prueba.
 */

const clave = 'wrgram.security.v1';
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

type Modulo = typeof import('./web-security');
let seguridad: Modulo;

async function carga(inicial: Record<string, string> = {}) {
  vi.resetModules();
  const box = memory(inicial);
  seguridad = await import('./web-security');
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  return box;
}

const marcos = () => {
  const list: Record<string, unknown>[] = [];
  return { list, notify: (state: Record<string, unknown>) => { list.push(state); } };
};

/** El `document` del entorno `node` no existe: se le presta el mínimo que usa `watchSecurity`. */
const dom = () => {
  const oyes = new Map<string, Set<() => void>>();
  return {
    visibilityState: 'visible',
    addEventListener: (tipo: string, fn: () => void) => {
      if (!oyes.has(tipo)) oyes.set(tipo, new Set());
      oyes.get(tipo)!.add(fn);
    },
    removeEventListener: (tipo: string, fn: () => void) => { oyes.get(tipo)?.delete(fn); },
    escuchas: () => [...oyes.values()].reduce((total, set) => total + set.size, 0),
    cambia(estado: string) { this.visibilityState = estado; for (const fn of oyes.get('visibilitychange') ?? []) fn(); },
  };
};

const SIN_BLOQUEO = 'Activa el bloqueo de la app primero.';
const CAMBIO_NEGADO = 'No se cambió el bloqueo de la app.';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('web-security · lo que el navegador guarda y lo que no', () => {
  it('sin nada guardado la puerta no existe, y la biometría nunca se finge', async () => {
    await carga();
    expect(seguridad.securityFrame()).toEqual({ enabled: false, available: false, biometric: false, lockAfter: 0, locked: false });
  });

  it('activar con código deja hash y sal, y el código no se guarda en claro', async () => {
    const box = await carga();
    const entregados = marcos();
    expect(await seguridad.securityOperation('security.lock', { enabled: true, code: '1234' }, entregados.notify)).toBe(true);
    const escrito = JSON.parse(String(box.raw.get(clave)));
    expect(Object.keys(escrito).sort()).toEqual(['enabled', 'hash', 'lockAfter', 'salt']);
    expect(escrito.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(escrito.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(String(box.raw.get(clave)).replace(/"(?:hash|salt)":"[0-9a-f]+"/g, '')).not.toContain('1234'); // sin quitar los dos hex, un «1234» nacido al azar de la sal aprobaría esta prueba por accidente
    const abierto = { enabled: true, available: true, biometric: false, lockAfter: 0, locked: false };
    expect(seguridad.securityFrame()).toEqual(abierto);
    expect(entregados.list).toEqual([{ security: abierto }]);
  });

  it('el código fuera de medida se rechaza con su frase y no se escribe nada', async () => {
    const box = await carga();
    for (const code of ['123', '123456789', 'abcd', '', '12 34', '1234 ', 1234, undefined, null]) {
      await expect(seguridad.securityOperation('security.lock', { enabled: true, code })).rejects.toThrow('El código debe tener entre cuatro y ocho cifras.');
    }
    expect(box.raw.get(clave)).toBeUndefined();
    expect(seguridad.securityFrame().enabled).toBe(false);
  });

  it('bloquear ahora sin bloqueo activo tira con la frase del puente', async () => {
    await carga();
    await expect(seguridad.securityOperation('security.lockNow', {})).rejects.toThrow(SIN_BLOQUEO);
    await carga({ [clave]: JSON.stringify({ enabled: true, lockAfter: 0, salt: '', hash: '' }) });
    await expect(seguridad.securityOperation('security.lockNow', {})).rejects.toThrow(SIN_BLOQUEO);
  });

  it('el plazo solo admite los cuatro números de Android, y el escrito a mano se filtra', async () => {
    const box = await carga();
    for (const seconds of [0, 30, 60, 300]) expect(await seguridad.securityOperation('security.timeout', { seconds })).toBe(true);
    expect(seguridad.securityFrame().lockAfter).toBe(300);
    await expect(seguridad.securityOperation('security.timeout', { seconds: 15 })).rejects.toThrow('Duración de bloqueo no válida');
    await expect(seguridad.securityOperation('security.timeout', { seconds: -1 })).rejects.toThrow('Duración de bloqueo no válida');
    await expect(seguridad.securityOperation('security.timeout', {})).rejects.toThrow('Duración de bloqueo no válida');
    expect(JSON.parse(String(box.raw.get(clave))).lockAfter).toBe(300);
    await carga({ [clave]: JSON.stringify({ enabled: true, lockAfter: 999, salt: 'aa', hash: 'bb' }) });
    expect(seguridad.securityFrame().lockAfter).toBe(0);
  });

  it('una recarga de la página es el proceso muriendo: la app vuelve a estar bloqueada', async () => {
    const box = await carga();
    await seguridad.securityOperation('security.lock', { enabled: true, code: '4321' });
    expect(seguridad.securityFrame().locked).toBe(false);
    const crudo = String(box.raw.get(clave));
    vi.resetModules();
    seguridad = await import('./web-security');
    expect(seguridad.securityFrame()).toMatchObject({ enabled: true, available: true, locked: true });
    expect(String(box.raw.get(clave))).toBe(crudo);
    expect(await seguridad.unlockWith('4321')).toBe(true);
    expect(seguridad.securityFrame().locked).toBe(false);
  });

  it('el código abre, el equivocado no, y los suscritos solo se enteran cuando abre', async () => {
    const box = await carga();
    await seguridad.securityOperation('security.lock', { enabled: true, code: '7777' });
    const escrito = String(box.raw.get(clave));
    await seguridad.securityOperation('security.lockNow', {});
    expect(seguridad.securityFrame().locked).toBe(true);
    const oidos: unknown[] = [];
    const deja = seguridad.onSecurity(estado => oidos.push(estado));
    expect(await seguridad.unlockWith('7778')).toBe(false);
    expect(await seguridad.unlockWith('777')).toBe(false);
    expect(await seguridad.unlockWith(undefined)).toBe(false);
    expect(seguridad.securityFrame().locked).toBe(true);
    expect(oidos).toEqual([{ enabled: true, available: true, biometric: false, lockAfter: 0, locked: true }]);
    expect(await seguridad.unlockWith('7777')).toBe(true);
    expect(oidos.at(-1)).toMatchObject({ locked: false });
    expect(String(box.raw.get(clave))).toBe(escrito);
    const antes = oidos.length;
    deja();
    await seguridad.securityOperation('security.lockNow', {});
    expect(oidos).toHaveLength(antes);
  });

  it('quitar el bloqueo exige el código y deja la hash donde estaba', async () => {
    const box = await carga();
    await seguridad.securityOperation('security.lock', { enabled: true, code: '2468' });
    const escrito = String(box.raw.get(clave));
    await expect(seguridad.securityOperation('security.lock', { enabled: false, code: '1111' })).rejects.toThrow(CAMBIO_NEGADO);
    await expect(seguridad.securityOperation('security.lock', { enabled: false })).rejects.toThrow(CAMBIO_NEGADO);
    expect(seguridad.securityFrame().enabled).toBe(true);
    expect(await seguridad.securityOperation('security.lock', { enabled: false, code: '2468' })).toBe(true);
    expect(seguridad.securityFrame()).toMatchObject({ enabled: false, available: true, locked: false });
    expect(String(box.raw.get(clave))).toBe(escrito.replace('"enabled":true', '"enabled":false'));
  });

  it('un `enabled` sin hash en el almacén se repara solo, para no dejar la app inservible', async () => {
    const box = await carga({ [clave]: JSON.stringify({ enabled: true, lockAfter: 60, salt: 'aa', hash: '' }) });
    expect(seguridad.securityFrame()).toEqual({ enabled: false, available: false, biometric: false, lockAfter: 60, locked: false });
    expect(JSON.parse(String(box.raw.get(clave)))).toEqual({ enabled: false, lockAfter: 60, salt: 'aa', hash: '' });
  });

  it('un almacén roto no derriba la puerta: se vuelve al estado sin bloqueo', async () => {
    await carga({ [clave]: 'esto no es json' });
    expect(seguridad.securityFrame()).toMatchObject({ enabled: false, available: false, locked: false });
    await carga({ [clave]: JSON.stringify({ enabled: 'sí', lockAfter: '30', salt: 7, hash: 8 }) });
    expect(seguridad.securityFrame()).toEqual({ enabled: false, available: false, biometric: false, lockAfter: 0, locked: false });
  });

  it('la vuelta antes del plazo no rearma nada y no entrega fotograma', async () => {
    await carga();
    const caja = dom();
    vi.stubGlobal('document', caja);
    const entregados: unknown[] = [];
    const deja = seguridad.watchSecurity(estado => entregados.push(estado));
    await seguridad.securityOperation('security.lock', { enabled: true, code: '1357' });
    await seguridad.securityOperation('security.timeout', { seconds: 300 });
    caja.cambia('hidden');
    caja.cambia('visible');
    expect(seguridad.securityFrame().locked).toBe(false);
    expect(entregados).toEqual([]);
    deja();
    expect(caja.escuchas()).toBe(0);
  });

  it('con plazo inmediato la vuelta bloquea, y solo se entrega cuando el bloqueo cambia', async () => {
    await carga();
    const caja = dom();
    vi.stubGlobal('document', caja);
    const entregados: Record<string, unknown>[] = [];
    seguridad.watchSecurity(estado => entregados.push(estado));
    await seguridad.securityOperation('security.lock', { enabled: true, code: '1357' });
    await seguridad.securityOperation('security.timeout', { seconds: 0 });
    caja.cambia('hidden');
    caja.cambia('visible');
    expect(seguridad.securityFrame().locked).toBe(true);
    expect(entregados).toEqual([{ security: { enabled: true, available: true, biometric: false, lockAfter: 0, locked: true } }]);
    caja.cambia('hidden');
    caja.cambia('visible');
    expect(entregados).toHaveLength(1);
    expect(await seguridad.unlockWith('1357')).toBe(true);
  });

  it('el plazo corre desde que se salió, no desde que se volvió a entrar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    await carga();
    const caja = dom();
    vi.stubGlobal('document', caja);
    seguridad.watchSecurity(() => undefined);
    await seguridad.securityOperation('security.lock', { enabled: true, code: '1357' });
    await seguridad.securityOperation('security.timeout', { seconds: 30 });
    caja.cambia('hidden');
    vi.advanceTimersByTime(10_000);
    caja.cambia('visible');
    expect(seguridad.securityFrame().locked).toBe(false);
    caja.cambia('hidden');
    vi.advanceTimersByTime(31_000);
    caja.cambia('visible');
    expect(seguridad.securityFrame().locked).toBe(true);
    expect(await seguridad.unlockWith('1357')).toBe(true);
  });

  it('sin bloqueo activo la salida no marca segundo plano, y ninguna otra orden sale por este brazo', async () => {
    await carga();
    const caja = dom();
    vi.stubGlobal('document', caja);
    seguridad.watchSecurity(() => undefined);
    caja.cambia('hidden');
    caja.cambia('visible');
    expect(seguridad.securityFrame().locked).toBe(false);
    expect(seguridad.SECURITY_METHODS).toEqual(new Set(['security.lock', 'security.timeout', 'security.lockNow']));
    await expect(seguridad.securityOperation('security.status', {})).rejects.toThrow('Solicitud no válida o función no disponible.');
    await expect(seguridad.securityOperation('chats.list', {})).rejects.toThrow('Solicitud no válida o función no disponible.');
  });
});
