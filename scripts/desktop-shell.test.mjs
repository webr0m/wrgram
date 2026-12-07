import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../apps/desktop/src/WRGram.Desktop/desktop-shell.js', import.meta.url), 'utf8');
const channel = 'wrgram.desktop.v1';
function boot(address = 'https://wrgram.webrom.cc/app/', frame = false) {
  const listeners = {}, windowListeners = {};
  let serial = 0;
  const postMessage = vi.fn();
  const window = {
    chrome: { webview: { postMessage, addEventListener: (name, fn) => { listeners[name] = fn; } } },
    addEventListener: (name, fn) => { windowListeners[name] = fn; },
  };
  window.self = window; window.top = frame ? {} : window;
  const context = {
    window, location: new URL(address), crypto: { randomUUID: () => `test-${++serial}` },
    setTimeout, clearTimeout, Map, Set,
  };
  runInNewContext(source, context);
  return { window, postMessage, context, listeners, hide: () => windowListeners.pagehide?.(),
    reply: data => listeners.message?.({ data: JSON.stringify(data) }) };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
describe('Windows PWA bridge', () => {
  it('does not replace the Telegram HTTP port or its media origin', () => {
    const { window } = boot();
    expect(window.WRGramNative).toBeUndefined();
    expect(window.WRGRAM_MEDIA_BASE).toBeUndefined();
    expect(window.wrgramDesktop.platform).toBe('windows');
    expect(Object.isFrozen(window.wrgramDesktop)).toBe(true);
  });
  it.each([
    'http://wrgram.webrom.cc/app/', 'https://evil.test/app/',
    'https://wrgram.webrom.cc:444/app/', 'https://wrgram.webrom.cc/application/',
    'https://wrgram.webrom.cc/android/privacy/',
  ])('does not expose native capabilities on %s', url => {
    expect(boot(url).window.wrgramDesktop).toBeUndefined();
  });
  it('does not expose capabilities in an iframe', () => {
    expect(boot(undefined, true).window.wrgramDesktop).toBeUndefined();
  });
  it('resolves the right request and ignores messages for other channels', async () => {
    const b = boot();
    const promise = b.window.wrgramDesktop.info();
    expect(JSON.parse(b.postMessage.mock.calls[0][0])).toEqual({ channel, id: 'test-1', method: 'info' });
    b.reply({ channel: 'other', id: 'test-1', result: 'wrong' });
    expect(vi.getTimerCount()).toBe(1);
    b.reply({ channel, id: 'test-1', result: { platform: 'windows' } });
    await expect(promise).resolves.toEqual({ platform: 'windows' });
    expect(vi.getTimerCount()).toBe(0);
  });
  it('settles errors, timeout and navigation without leaking pending promises', async () => {
    const b = boot();
    const first = expect(b.window.wrgramDesktop.info()).rejects.toThrow('Denied');
    b.reply({ channel, id: 'test-1', error: 'Denied' }); await first;
    const timeout = expect(b.window.wrgramDesktop.info()).rejects.toThrow('Windows no confirmó');
    await vi.advanceTimersByTimeAsync(10000); await timeout;
    const closed = expect(b.window.wrgramDesktop.minimize()).rejects.toThrow('se cerró');
    b.hide(); await closed;
    await expect(b.window.wrgramDesktop.info()).rejects.toThrow('no está disponible');
    expect(vi.getTimerCount()).toBe(0);
  });
  it('limits pending work and rejects transport failures', async () => {
    const b = boot();
    const pending = Array.from({ length: 16 }, () => b.window.wrgramDesktop.info());
    const settled = Promise.allSettled(pending);
    await expect(b.window.wrgramDesktop.info()).rejects.toThrow('no está disponible');
    b.hide(); expect((await settled).every(item => item.status === 'rejected')).toBe(true);
    const next = boot();
    next.postMessage.mockImplementationOnce(() => { throw new Error('Transport closed'); });
    await expect(next.window.wrgramDesktop.restore()).rejects.toThrow('Transport closed');
    expect(vi.getTimerCount()).toBe(0);
  });
  it('is idempotent and exposes no file paths or script execution', async () => {
    const b = boot();
    const original = b.window.wrgramDesktop;
    runInNewContext(source, b.context);
    expect(b.window.wrgramDesktop).toBe(original);
    expect(Object.keys(original).sort()).toEqual(['info', 'minimize', 'platform', 'restore']);
  });
});
