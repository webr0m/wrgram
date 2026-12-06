import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { isWebPwa } from './pwa';

describe('Instalación PWA compartida', () => {
  it('activa solo el cliente web y excluye los paquetes nativos', () => {
    expect(isWebPwa({ protocol: 'https:', pathname: '/app/' }, 'https://wrgram.webrom.cc/api/v1/telegram')).toBe(true);
    expect(isWebPwa({ protocol: 'https:', pathname: '/app/' }, 'https://appassets.androidplatform.net/media')).toBe(false);
    expect(isWebPwa({ protocol: 'file:', pathname: '/app/' }, '/api')).toBe(false);
  });
  it('deja API, archivos, autenticación y POST fuera de la caché y ofrece explicación sin conexión', async () => {
    const listeners: Record<string, Function[]> = {};
    const offline = new Response('Sin conexión');
    const self = { location: { href: 'https://wrgram.webrom.cc/app/sw.js' }, addEventListener: (name: string, callback: Function) => (listeners[name] ??= []).push(callback) };
    runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, URL, Response, Request, fetch: async () => { throw new Error('offline'); }, caches: { match: async () => offline } });
    const navigation = (url: string, method = 'GET', mode = 'navigate') => {
      let response: Promise<Response> | undefined;
      const event = { request: { url, method, mode }, respondWith: (value: Promise<Response>) => { response = value; } };
      for (const listener of listeners.fetch) listener(event);
      return response;
    };
    expect(navigation('https://wrgram.webrom.cc/api/v1/telegram/session')).toBeUndefined();
    expect(navigation('https://wrgram.webrom.cc/app/assets/main.js', 'GET', 'cors')).toBeInstanceOf(Promise);
    expect(navigation('https://wrgram.webrom.cc/api/v1/telegram/rpc', 'POST')).toBeUndefined();
    expect(await (await navigation('https://wrgram.webrom.cc/app/'))?.text()).toBe('Sin conexión');
  });
});
