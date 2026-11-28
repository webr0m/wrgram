import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');
const access = { checked: true, allowed: true, blocked: false, expiresAt: 0 };
// Cada entorno necesita su propio módulo freshly evaluado: `import('./web-boot')` dos veces seguidas
// entrega la misma copia ya ejecutada, y la segunda vez no volvería a pasar por la instalación que se juzga.
const boot = async (env: { pathname: string; search: string; port?: unknown }) => {
  vi.resetModules();
  vi.stubGlobal('window', env.port ? { WRGramNative: env.port } : {});
  vi.stubGlobal('location', { origin: 'https://wrgram.webrom.cc', pathname: env.pathname, search: env.search });
  vi.stubGlobal('fetch', vi.fn(async (_target: unknown, init?: { body?: string }) => {
    const request = JSON.parse(String(init?.body ?? '{}')) as { id?: string };
    return { ok: true, json: async () => ({ id: request.id, result: { access, selfId: '42', name: 'Ana', ready: true } }) };
  }));
  await import('./web-boot');
  return { native: (globalThis.window as unknown as { WRGramNative?: unknown }).WRGramNative, mediaBase: (globalThis.window as unknown as { WRGRAM_MEDIA_BASE?: string }).WRGRAM_MEDIA_BASE };
};
// Todo lo que hace falta para que la cadena se resuelva son microtareas: el puerto encadena la sesión,
// la respuesta del `rpc` y el `json()`, y el puente aplica el estado al recibir la contestación.
const flush = async () => { for (let step = 0; step < 12; step += 1) await Promise.resolve(); };

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('arranque del cliente web', () => {
  it('engancha el puerto antes de cualquier módulo que traiga el puente', () => {
    const main = source('./main.tsx');
    const boot = main.indexOf("'./web-boot'");
    expect(boot).toBeGreaterThan(-1);
    // `./App` también cuenta: importa el puente, así que su evaluación lo dejaría sin puerto.
    for (const arrastra of ["'./App'", "'./bridge'"]) expect(boot).toBeLessThan(main.indexOf(arrastra));
  });

  it('monta el puerto en su propia evaluación, no en una llamada posterior', async () => {
    const { native } = await boot({ pathname: '/app/', search: '' });
    expect(native).toBeTruthy();
  });

  it('sin nativo, el puente pide su estado inicial al servidor web', async () => {
    const url: string[] = [];
    vi.stubGlobal('window', {});
    vi.stubGlobal('location', { pathname: '/app/', search: '' });
    // El arranque con sesión son dos llamadas: la sonda `GET /session` y, solo si está activa, el `state` por el rpc.
    vi.stubGlobal('fetch', vi.fn(async (target: unknown, init?: { body?: string }) => {
      url.push(String(target));
      if (String(target) === '/api/v1/telegram/session') {
        return { ok: true, json: async () => ({ enabled: true, active: true, auth: { step: 'ready' } }) };
      }
      const request = JSON.parse(String(init?.body ?? '{}')) as { id?: string };
      return { ok: true, json: async () => ({ id: request.id, result: { access, selfId: '42', name: 'Ana', ready: true } }) };
    }));
    await import('./web-boot');
    const bridge = await import('./bridge');
    await flush();
    expect(url).toContain('/api/v1/telegram/rpc');
    expect(bridge.snapshot()).toMatchObject({ selfId: '42', name: 'Ana', ready: true });
  });

  // Sin cookie, `/v1/telegram/rpc` responde 401 con un cuerpo que no lleva `id`: el puente lo descarta y la
  // pantalla se queda en «No se pudo iniciar WRGram» al vencer los 8 s. La sonda es lo que evita ese camino.
  it('sin cookie el arranque aterriza en el formulario en lugar del plazo de 8 s', async () => {
    const url: string[] = [];
    vi.stubGlobal('window', {});
    vi.stubGlobal('location', { pathname: '/app/', search: '' });
    vi.stubGlobal('fetch', vi.fn(async (target: unknown) => {
      url.push(String(target));
      if (String(target) === '/api/v1/telegram/session') return { ok: true, json: async () => ({ enabled: true, active: false }) };
      return { ok: false, status: 401, json: async () => ({ message: 'No hay una sesión web activa.' }) };
    }));
    await import('./web-boot');
    const bridge = await import('./bridge');
    await flush();
    expect(bridge.snapshot()).toMatchObject({ consent: false, auth: 'welcome', access });
    expect(url.filter(target => target.endsWith('/rpc'))).toEqual([]);
  });

  it('no monta nada donde ya manda Android', async () => {
    const port = { postMessage: vi.fn(), onmessage: null };
    const { native } = await boot({ pathname: '/app/', search: '', port });
    expect(native).toBe(port);
  });

  it('no monta nada en el andamio de datos sintéticos', async () => {
    const { native } = await boot({ pathname: '/app/', search: '?preview=1' });
    expect(native).toBeUndefined();
  });
  it('las miniaturas usan el gateway del mismo origen, no el host de Android', async () => {
    const { mediaBase } = await boot({ pathname: '/app/', search: '' });
    expect(mediaBase).toBe('https://wrgram.webrom.cc/api/v1/telegram');
  });
});
