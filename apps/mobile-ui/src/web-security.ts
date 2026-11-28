import { EMPTY } from './contract'; import { deviceStore, espejoListo, type Espejo } from './deviceStore';

/**
 * Ronda EC: el bloqueo de la app, hecho con lo que el navegador sí tiene.
 *
 * **Qué faltaba.** `NativeBridge.java:570-572` resuelve `security.lock`, `security.timeout` y `security.lockNow`
 * contra `AppLock.java`, y `NativeSnapshot.java` proyecta las cuatro claves del estado. En la web nadie proyectaba
 * `security`: el fotograma salía con el `EMPTY` de `contract.ts:248`, así que `SettingsPage.tsx:131` enseñaba
 * «Configura un PIN, patrón o contraseña en Android» y bloqueaba el interruptor para siempre.
 *
 * **Qué es y qué no es.** En Android la credencial es del sistema: `AppLockScreen.java` abre el
 * `BiometricPrompt` y el `KeyguardManager`, y el comentario de su `:27` promete que el PIN, el patrón, la contraseña
 * y las huellas «never reach WRGram». El navegador no tiene esa hoja: no puede pedir la credencial del equipo ni
 * verificarla. Lo que sí puede es una puerta propia —un código de cuatro a ocho cifras que se guarda hash y sal
 * en el almacén del navegador—, y eso es lo que se implementa, con su aviso a la vista: `biometric` sale siempre
 * `false` y la pantalla lo dice. No se finge la autenticación del aparato.
 *
 * **Qué se copia.** La máquina de `AppLock.java`: los cuatro plazos de su `:12` y el rechazo del que no está en la
 * lista (`:48`, «Duración de bloqueo no válida»), el `unlocked` que el proceso pierde al morir (`:19`), el
 * `backgroundAt` (`:22`) con el que `activityStarted` (`:85-96`) mide la vuelta y `activityStopped` (`:98-101`) marca la
 * salida, la regla de `enabled` de `AppLock.java:26-28`, la reparación de `AppLock.java:104-113` y las negativas del
 * `security.lockNow` en `NativeBridge.java:572`.
 *
 * **Qué se juntan.** `AppLock.java:51` llama `available` a «el dispositivo tiene credencial», y en Android eso es una
 * cosa distinta de `enabled`: la hoja del sistema puede quedarse sin PIN mientras la preferencia sigue puesta, y por
 * eso `NativeBridge.java:572` se niega dos veces. Aquí `available` es «hay código guardado», y `repara` es la única
 * dueña de esa diferencia: cuando el registro dice `enabled` sin hash, lo escribe apagado antes de que nadie pregunte,
 * así que la segunda negativa del puente no tiene caso que atrapar y no se copia.
 *
 * **Lo que no viaja.** Ninguna credencial real, ninguna orden a Telegram y ningún dato de la sesión: el bloqueo es de
 * la ventana, no de la cuenta, y por eso no cuelga del `selfId` como el permiso de los complementos. El código no se
 * guarda en texto claro ni sale del navegador; aquí no hay servidor al que mandarlo.
 */
type Seguridad = typeof EMPTY.security & { locked: boolean };

/** `AppLock.java:12`: `DELAYS = {0, 30, 60, 300}`, y ningún otro número se admite. */
const DELAYS = [0, 30, 60, 300];
/** `AppLock.java:13-15`: las preferencias se llaman `security` y guardan `app_lock` y `lock_after`. */
const ALMACEN = 'wrgram.security.v1';
const DIGITOS = /^[0-9]{4,8}$/;
/** `NativeBridge.java:570`: cuando el cambio no se concede, esa es la frase del puente. */
const CAMBIO_NEGADO = 'No se cambió el bloqueo de la app.';
const SIN_BLOQUEO = 'Activa el bloqueo de la app primero.'; // `NativeBridge.java:572`, la primera de sus dos negativas.

let guardado: { enabled: boolean; lockAfter: number; salt: string; hash: string } = {
  enabled: false, lockAfter: 0, salt: '', hash: '',
};
/** `AppLock.java:19`: el proceso arranca bloqueado; en la web, la recarga hace lo mismo. */
let abierto = false;
let enSegundoPlano = 0;
let suscriptores: ((estado: Seguridad) => void)[] = [];

function almacén(): Espejo | null {
  return deviceStore; // IndexedDB con espejo de memoria: `deviceStore.ts`, y no el almacén del navegador.
}

function lee(): typeof guardado {
  let crudo: string | null = null;
  try { crudo = almacén()?.getItem(ALMACEN) ?? null; } catch { crudo = null; }
  if (crudo === null) return guardado;
  let caja: unknown;
  try { caja = JSON.parse(crudo); } catch { return guardado; }
  if (!caja || typeof caja !== 'object') return guardado;
  const valor = caja as Record<string, unknown>;
  const delay = typeof valor.lockAfter === 'number' ? valor.lockAfter : 0;
  const hash = typeof valor.hash === 'string' ? valor.hash : '';
  return {
    enabled: typeof valor.enabled === 'boolean' ? valor.enabled : hash !== '', // `AppLock.java:27`: sin preferencia escrita, manda `available`.
    lockAfter: DELAYS.includes(delay) ? delay : 0,
    salt: typeof valor.salt === 'string' ? valor.salt : '',
    hash,
  };
}

function escribe(): void {
  try { almacén()?.setItem(ALMACEN, JSON.stringify(guardado)); } catch { /* Cuota llena: la visita sigue protegida. */ }
}

/** `AppLock.java:26`: lo que hay en las preferencias manda sobre lo que hay en memoria. */
function cargado(): void { guardado = lee(); abierto = !guardado.enabled; }

let leido = false;
function asegura(): void { if (!leido && espejoListo(ALMACEN)) { leido = true; cargado(); repara(); } }

/** `AppLock.java:104-113`: si la credencial desaparece, la puerta se quita antes que dejar la app inutilizable. */
function repara(): boolean {
  if (!guardado.enabled || guardado.hash !== '') return false;
  guardado = { ...guardado, enabled: false };
  escribe();
  abierto = true;
  avisa();
  return true;
}

async function huella(salt: string, code: string): Promise<string> {
  const datos = new TextEncoder().encode(`${salt}:${code}`);
  const digesto = await globalThis.crypto.subtle.digest('SHA-256', datos);
  return [...new Uint8Array(digesto)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function valido(code: unknown): code is string {
  return typeof code === 'string' && DIGITOS.test(code);
}

export function securityFrame(): Seguridad {
  asegura();
  return {
    enabled: guardado.enabled,
    available: guardado.hash !== '',
    biometric: false,
    lockAfter: guardado.lockAfter,
    locked: guardado.enabled && !abierto,
  };
}

function avisa(): void {
  const estado = securityFrame();
  for (const sub of suscriptores) sub(estado);
}

export const SECURITY_METHODS = new Set(['security.lock', 'security.timeout', 'security.lockNow']);

export async function securityOperation(
  method: string,
  params: Record<string, unknown>,
  notify?: (state: Record<string, unknown>) => void,
): Promise<unknown> {
  asegura();
  const entrega = (estado: Seguridad) => { notify?.({ security: estado }); avisa(); };
  if (method === 'security.lock') {
    const quiere = params.enabled === true;
    if (!quiere) {
      if (!guardado.enabled) throw new Error(CAMBIO_NEGADO);
      if (!(valido(params.code) && await coincide(params.code))) throw new Error(CAMBIO_NEGADO);
      guardado = { ...guardado, enabled: false };
      abierto = true;
      escribe();
      entrega(securityFrame());
      return true;
    }
    if (!valido(params.code)) throw new Error('El código debe tener entre cuatro y ocho cifras.');
    const salt = [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    guardado = { ...guardado, enabled: true, salt, hash: await huella(salt, params.code) };
    abierto = true;
    escribe();
    entrega(securityFrame());
    return true;
  }
  if (method === 'security.timeout') {
    const seconds = typeof params.seconds === 'number' ? params.seconds : -1;
    if (!DELAYS.includes(seconds)) throw new Error('Duración de bloqueo no válida');
    guardado = { ...guardado, lockAfter: seconds };
    escribe();
    entrega(securityFrame());
    return true;
  }
  if (method === 'security.lockNow') {
    // La segunda negativa del puente no tiene caso aquí: `repara` apaga el interruptor si el registro pierde el hash.
    if (!guardado.enabled) throw new Error(SIN_BLOQUEO);
    abierto = false;
    enSegundoPlano = 0;
    entrega(securityFrame());
    return true;
  }
  throw new Error('Solicitud no válida o función no disponible.');
}

/** El código se comprueba aquí dentro: ni la pantalla ni el puente ven el hash. */
async function coincide(code: string): Promise<boolean> {
  if (guardado.hash === '') return false;
  const esperado = guardado.hash;
  const calculado = await huella(guardado.salt, code);
  if (esperado.length !== calculado.length) return false;
  let diferencia = 0;
  for (let i = 0; i < esperado.length; i += 1) diferencia |= esperado.charCodeAt(i) ^ calculado.charCodeAt(i);
  return diferencia === 0;
}

/** Lo que llama la pantalla de bloqueo; en Android este paso lo hace el sistema (`AppLockScreen.java:163`). */
export async function unlockWith(code: unknown): Promise<boolean> {
  asegura();
  if (!valido(code) || !(await coincide(code))) return false;
  abierto = true;
  enSegundoPlano = 0;
  avisa();
  return true;
}

/** `AppLock.java:98-101`: la pestaña oculta es la app yendo a segundo plano. */
function saliendo(): void {
  asegura();
  if (guardado.enabled) enSegundoPlano = Date.now();
}

/** `AppLock.java:85-96`: solo una vuelta de verdad rearma la espera; el plazo corre desde que se salió. */
function volviendo(): void {
  asegura();
  const regresando = enSegundoPlano !== 0;
  if (regresando && guardado.enabled && abierto && Date.now() - enSegundoPlano >= guardado.lockAfter * 1000) {
    abierto = false;
  }
  enSegundoPlano = 0;
  if (regresando && !abierto) avisa();
}

export function onSecurity(sub: (estado: Seguridad) => void): () => void {
  asegura();
  suscriptores = [...suscriptores, sub];
  sub(securityFrame());
  return () => { suscriptores = suscriptores.filter(item => item !== sub); };
}

/** El puerto necesita el mismo canal que `watchSystemTheme`: el bloqueo cambia sin que nadie lo pida. */
export function watchSecurity(deliver: (state: Record<string, unknown>) => void): () => void {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return () => undefined;
  let ultimo = securityFrame().locked;
  const escucha = () => {
    if (document.visibilityState === 'hidden') saliendo();
    else volviendo();
    const ahora = securityFrame().locked;
    if (ahora !== ultimo) { ultimo = ahora; deliver({ security: securityFrame() }); }
  };
  document.addEventListener('visibilitychange', escucha);
  return () => document.removeEventListener('visibilitychange', escucha);
}

// El registro del bloqueo se pide al cargar el módulo, como en `web-appearance.ts:223`: mientras IndexedDB no
// contesta, `asegura()` (`web-security.ts:83`) no latchea, así que una visita no puede quedarse sin puerta por leer demasiado pronto.
void deviceStore.getItem(ALMACEN);
