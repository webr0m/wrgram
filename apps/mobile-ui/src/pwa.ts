import { EMPTY } from './contract';
import { buildTag } from './web-build';
type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
export type PwaState = { enabled: boolean; installed: boolean; installable: boolean; update: boolean; checking: boolean; message: string; version: string };
let state: PwaState = { enabled: false, installed: false, installable: false, update: false, checking: false, message: '', version: '' };
const listeners = new Set<() => void>();
let installEvent: InstallEvent | undefined;
let registration: ServiceWorkerRegistration | undefined;
let lastCheck = 0;
let started = false;
const publish = (next: Partial<PwaState>) => { state = { ...state, ...next }; for (const listener of listeners) listener(); };
export const pwaSnapshot = () => state;
export const subscribePwa = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function isWebPwa(location: Pick<Location, 'protocol' | 'pathname'>, mediaBase?: string) {
  return /^https?:$/.test(location.protocol) && location.pathname.startsWith('/app/') && !!mediaBase && !mediaBase.includes('appassets.androidplatform.net');
}
// Capture before React mounts: Chromium may offer installation during startup.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installEvent = event as InstallEvent; publish({ installable: true }); });
  window.addEventListener('appinstalled', () => { installEvent = undefined; publish({ installed: true, installable: false }); });
}
export async function startPwa() {
  if (started || !isWebPwa(location, window.WRGRAM_MEDIA_BASE)) return;
  started = true;
  publish({ enabled: true, version: `${EMPTY.version} · ${buildTag()}`, installed: matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone });
  try {
    if ('serviceWorker' in navigator) {
      registration = await navigator.serviceWorker.register('/app/sw.js', { scope: '/app/', updateViaCache: 'none' });
      const waiting = () => { if (registration?.waiting && navigator.serviceWorker.controller) publish({ update: true }); };
      waiting();
      registration.addEventListener('updatefound', () => registration?.installing?.addEventListener('statechange', waiting));
    }
  } catch { publish({ message: 'La instalación necesita HTTPS y un navegador compatible.' }); }
  void checkPwaUpdate();
  const checkIfDue = () => { if (!document.hidden && Date.now() - lastCheck >= 300000) void checkPwaUpdate(); };
  document.addEventListener('visibilitychange', checkIfDue); setInterval(checkIfDue, 300000);
}
export async function checkPwaUpdate() {
  if (!state.enabled || state.checking) return;
  publish({ checking: true, message: '' }); lastCheck = Date.now();
  try {
    await registration?.update();
    const response = await fetch('/app/version.json', { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error();
    const release = await response.json() as { version?: string; entry?: string };
    const entry = document.querySelector('script[type="module"][src]')?.getAttribute('src')?.split('/').pop();
    if (!release.entry || !release.version) throw new Error();
    const available = (!!registration?.waiting && !!navigator.serviceWorker?.controller) || (!!entry && entry !== release.entry);
    publish({ update: available, message: available ? 'Hay una nueva versión lista.' : 'Ya usas la versión más reciente.' });
  } catch { publish({ message: 'No se pudo comprobar la actualización. Inténtalo cuando tengas conexión.' }); }
  finally { publish({ checking: false }); }
}
export async function installPwa() {
  if (!installEvent) { publish({ message: /iPad|iPhone/.test(navigator.userAgent) ? 'En Safari: Compartir → Añadir a pantalla de inicio → Abrir como app.' : 'Abre el menú del navegador y elige Instalar WRGram o Instalar esta página como aplicación.' }); return; }
  const offer = installEvent; installEvent = undefined; publish({ installable: false });
  try { await offer.prompt(); const choice = await offer.userChoice; if (choice.outcome === 'accepted') publish({ message: 'Instalación solicitada al navegador.' }); }
  catch { publish({ message: 'Usa la opción Instalar del menú del navegador.' }); }
}
export function applyPwaUpdate() {
  if (!window.confirm('Se recargará WRGram. Termina las subidas, descargas y llamadas y guarda tus borradores antes de continuar. ¿Actualizar ahora?')) return;
  if (registration?.waiting) {
    const reload = () => location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    registration.waiting.postMessage({ type: 'wrgram:update' });
  } else location.reload();
}
