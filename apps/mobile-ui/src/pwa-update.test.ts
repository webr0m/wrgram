import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('Actualización de una PWA instalada', () => {
  it('conserva un worker pendiente aunque la entrada sea idéntica y solo recarga tras confirmación', async () => {
    vi.resetModules();
    const page = new EventTarget() as EventTarget & { WRGRAM_MEDIA_BASE: string; confirm: ReturnType<typeof vi.fn> };
    page.WRGRAM_MEDIA_BASE = 'https://wrgram.webrom.cc/api/v1/telegram'; page.confirm = vi.fn(() => false);
    const worker = { postMessage: vi.fn() };
    const registration = new EventTarget() as EventTarget & { waiting: typeof worker; update: ReturnType<typeof vi.fn> };
    registration.waiting = worker; registration.update = vi.fn(async () => {});
    const serviceWorker = new EventTarget() as EventTarget & { controller: object; register: ReturnType<typeof vi.fn> };
    serviceWorker.controller = {}; serviceWorker.register = vi.fn(async () => registration);
    const doc = new EventTarget() as EventTarget & { querySelector: ReturnType<typeof vi.fn> };
    doc.querySelector = vi.fn(() => ({ getAttribute: () => './assets/index-current.js' }));
    const reload = vi.fn();
    vi.stubGlobal('window', page); vi.stubGlobal('document', doc);
    vi.stubGlobal('location', { protocol: 'https:', pathname: '/app/', reload });
    vi.stubGlobal('navigator', { serviceWorker }); vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ version: '1.0.0-beta40', entry: 'index-current.js' }) })));
    const pwa = await import('./pwa'); await pwa.startPwa();
    await vi.waitFor(() => expect(pwa.pwaSnapshot().checking).toBe(false));
    expect(pwa.pwaSnapshot()).toMatchObject({ installed: true, update: true });
    pwa.applyPwaUpdate(); expect(worker.postMessage).not.toHaveBeenCalled(); expect(reload).not.toHaveBeenCalled();
    page.confirm.mockReturnValue(true); pwa.applyPwaUpdate();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'wrgram:update' }); expect(reload).not.toHaveBeenCalled();
    serviceWorker.dispatchEvent(new Event('controllerchange')); expect(reload).toHaveBeenCalledTimes(1);
  });
});
