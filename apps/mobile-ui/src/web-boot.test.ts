import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.doUnmock('./httpPort'); vi.unstubAllGlobals(); vi.resetModules(); });

describe('arranque del puente web con módulos compartidos', () => {
  it('inicializa el puente aunque el chunk compartido se haya evaluado antes del puerto', async () => {
    vi.resetModules();
    vi.stubGlobal('window', {});
    vi.stubGlobal('location', { origin: 'https://wrgram.example', pathname: '/app/', search: '' });
    const bridge = await import('./bridge');
    expect(bridge.native).toBe(false);
    const port = {
      onmessage: null as ((event: { data: string }) => void) | null,
      postMessage: vi.fn((raw: string) => {
        const { id, method } = JSON.parse(raw);
        port.onmessage?.({ data: JSON.stringify({ id, result: method === 'state'
          ? { auth: 'welcome', consent: false, access: { checked: true, allowed: true } }
          : true }) });
      }),
    };
    vi.doMock('./httpPort', () => ({ shouldInstallHttpPort: () => true, createHttpPort: () => port }));
    await import('./web-boot');
    expect(bridge.native).toBe(true);
    expect(port.onmessage).toBeTypeOf('function');
    await vi.waitFor(() => expect(bridge.snapshot().access.checked).toBe(true));
    expect(bridge.snapshot()).toMatchObject({ auth: 'welcome', access: { checked: true } });
    bridge.initializeNativeBridge();
    expect(port.postMessage).toHaveBeenCalledTimes(1);
    await expect(bridge.request('connect')).resolves.toBe(true);
  });
});
