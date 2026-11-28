import { afterEach, describe, expect, it, vi } from 'vitest';
import { locationParams, readPosition } from './web-location';
import { createHttpPort, type HttpFetch } from './httpPort';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** El `GeolocationPositionError` real trae las constantes en la instancia; el navegador las pone ahí. */
function geolocation(handler: (callbacks: { success: (value: unknown) => void; error: (code: number) => void }) => void) {
  return (options: Record<string, unknown>[] = []) => ({
    getCurrentPosition: (success: (value: unknown) => void, error: (value: unknown) => void, sent: Record<string, unknown>) => {
      options.push(sent);
      handler({
        success,
        error: (code: number) => error(Object.assign(new Error('geo'), { code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 })),
      });
    },
  });
}

const NEGADA = 1, SIN_SEÑAL = 2, AGOTADA = 3;

describe('la ubicación la lee el navegador', () => {
  it('no toca los métodos que no piden coordenadas', async () => {
    expect(await locationParams('share.contact', { id: '9' })).toEqual({ id: '9' });
  });

  it('las coordenadas admitidas viajan con la precisión del dispositivo', async () => {
    vi.stubGlobal('navigator', {
      geolocation: geolocation(({ success }) => success({ coords: { latitude: 40.4167754, longitude: -3.7037902, accuracy: 24 } }))(),
    });
    expect(await locationParams('share.location', { id: '100', silent: false })).toEqual({
      id: '100', silent: false, latitude: 40.4167754, longitude: -3.7037902, accuracy: 24, heading: 0,
    });
  });

  // La ronda DN: `location.live.start` se añade a `LOCATION_METHODS` porque el único sensor del flujo web es el del
  // equipo —en Android lo lee el puente (`NativeBridge.java:4841-4847`), y por eso la orden no pedía coordenadas—.
  it('la compartida en directo entra por el mismo lector', async () => {
    vi.stubGlobal('navigator', {
      geolocation: geolocation(({ success }) => success({ coords: { latitude: 41.3851, longitude: 2.1734, accuracy: 12, heading: 90 } }))(),
    });
    expect(await locationParams('location.live.start', { period: 900 })).toEqual({
      period: 900, latitude: 41.3851, longitude: 2.1734, accuracy: 12, heading: 90,
    });
  });

  it('el rumbo que el sensor no conoce es cero, no «hacia el norte»', async () => {
    for (const heading of [undefined, null, Number.NaN]) {
      vi.stubGlobal('navigator', { geolocation: geolocation(({ success }) => success({ coords: { latitude: 1, longitude: 2, accuracy: 5, heading } }))() });
      expect(await readPosition(), String(heading)).toMatchObject({ heading: 0 });
    }
  });

  it('una precisión que el navegador no conoce llega como cero', async () => {
    vi.stubGlobal('navigator', { geolocation: geolocation(({ success }) => success({ coords: { latitude: 1, longitude: 2, accuracy: Number.NaN } }))() });
    expect(await readPosition()).toEqual({ latitude: 1, longitude: 2, accuracy: 0, heading: 0 });
  });

  it('decir «no» no es un error: el puente responde lo mismo que Android al cancelar', async () => {
    vi.stubGlobal('navigator', { geolocation: geolocation(({ error }) => error(NEGADA))() });
    expect(await locationParams('share.location', { id: '100' })).toBeNull();
  });

  it.each([[SIN_SEÑAL, /no pudo determinar/], [AGOTADA, /tardó demasiado/]])('el fallo del sensor %d se cuenta en español', async (code, message) => {
    vi.stubGlobal('navigator', { geolocation: geolocation(({ error }) => error(code))() });
    await expect(readPosition()).rejects.toThrow(message);
  });

  it('un navegador sin geolocalización no se hace el listo', async () => {
    vi.stubGlobal('navigator', {});
    await expect(readPosition()).rejects.toThrow(/no puede leer tu ubicación/);
    await expect(locationParams('share.location', {})).rejects.toThrow(/no puede leer tu ubicación/);
  });

  it('pide la posición con precisión alta y sin caché', async () => {
    const opciones: Record<string, unknown>[] = [];
    vi.stubGlobal('navigator', { geolocation: geolocation(({ success }) => success({ coords: { latitude: 0, longitude: 0, accuracy: 0 } }))(opciones) });
    await readPosition();
    expect(opciones).toEqual([{ enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }]);
  });
});

describe('el puerto web pide la ubicación antes de escribir', () => {
  function puerto(response: Record<string, unknown>) {
    const llamadas: { url: string; body: Record<string, unknown> }[] = [];
    const fetchImpl: HttpFetch = async (url, init) => {
      llamadas.push({ url, body: JSON.parse(String(init?.body ?? '{}')) });
      return { json: async () => response };
    };
    const port = createHttpPort({ fetchImpl });
    const heard: Record<string, unknown>[] = [];
    port.onmessage = event => heard.push(JSON.parse(event.data));
    return { llamadas, port, heard };
  }

  it('envía al servidor las coordenadas que dio el navegador, no un texto inventado', async () => {
    vi.stubGlobal('navigator', { geolocation: geolocation(({ success }) => success({ coords: { latitude: 41.3851, longitude: 2.1734, accuracy: 12 } }))() });
    const { llamadas, port, heard } = puerto({ id: '4', result: true });
    await port.postMessage(JSON.stringify({ id: '4', method: 'share.location', params: { id: '100' } }));
    expect(llamadas).toEqual([{ url: '/api/v1/telegram/rpc', body: { id: '4', method: 'share.location', params: { id: '100', latitude: 41.3851, longitude: 2.1734, accuracy: 12, heading: 0 } } }]);
    expect(heard).toEqual([{ id: '4', result: true }]);
  });

  it('con el permiso denegado no se llama al servidor', async () => {
    vi.stubGlobal('navigator', { geolocation: geolocation(({ error }) => error(NEGADA))() });
    const { llamadas, port, heard } = puerto({ id: '5', result: true });
    await port.postMessage(JSON.stringify({ id: '5', method: 'share.location', params: { id: '100' } }));
    expect(llamadas).toEqual([]);
    expect(heard).toEqual([{ id: '5', result: false }]);
  });

  it('un fallo del sensor se entrega como error del puente', async () => {
    vi.stubGlobal('navigator', { geolocation: geolocation(({ error }) => error(AGOTADA))() });
    const { llamadas, port, heard } = puerto({ id: '6', result: true });
    await port.postMessage(JSON.stringify({ id: '6', method: 'share.location', params: {} }));
    expect(llamadas).toEqual([]);
    expect(heard).toEqual([{ id: '6', error: 'El navegador tardó demasiado en leer la ubicación. Vuelve a intentarlo.' }]);
  });

  it('un método sin ubicación no espera al navegador', async () => {
    const { llamadas, port } = puerto({ id: '7', result: true });
    await port.postMessage(JSON.stringify({ id: '7', method: 'share.contact', params: { id: '9' } }));
    expect(llamadas[0]?.body).toEqual({ id: '7', method: 'share.contact', params: { id: '9' } });
  });
});
