// Native Windows capabilities are separate from WRGramNative (the Telegram HTTP port).
(() => {
  if (window.self !== window.top || location.origin !== 'https://wrgram.webrom.cc' ||
      !(location.pathname === '/app' || location.pathname.startsWith('/app/'))) return;
  if (window.wrgramDesktop || !window.chrome?.webview) return;
  const channel = 'wrgram.desktop.v1';
  const pending = new Map();
  const methods = new Set(['info', 'window.minimize', 'window.restore']);
  let closed = false;
  function request(method) {
    if (closed || !methods.has(method) || pending.size >= 16) {
      return Promise.reject(new Error('La integración de Windows no está disponible.'));
    }
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Windows no confirmó la operación.'));
      }, 10000);
      pending.set(id, { resolve, reject, timer });
      try { window.chrome.webview.postMessage(JSON.stringify({ channel, id, method })); }
      catch (error) { clearTimeout(timer); pending.delete(id); reject(error); }
    });
  }
  window.chrome.webview.addEventListener('message', event => {
    let data;
    try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
    if (data?.channel !== channel) return;
    const item = pending.get(data.id);
    if (!item) return;
    clearTimeout(item.timer); pending.delete(data.id);
    if (typeof data.error === 'string') item.reject(new Error(data.error));
    else item.resolve(data.result);
  });
  window.addEventListener('pagehide', () => {
    closed = true;
    for (const item of pending.values()) {
      clearTimeout(item.timer);
      item.reject(new Error('La página de WRGram se cerró.'));
    }
    pending.clear();
  }, { once: true });
  Object.defineProperty(window, 'wrgramDesktop', {
    value: Object.freeze({
      platform: 'windows',
      info: () => request('info'),
      minimize: () => request('window.minimize'),
      restore: () => request('window.restore'),
    }),
    writable: false, configurable: false,
  });
})();
