import { EMPTY } from './contract'; import { deviceStore, type Espejo } from './deviceStore';

/**
 * Ronda EB: el permiso de los complementos locales se guarda en el navegador.
 *
 * **Qué faltaba.** `NativeBridge.java:880` resuelve `plugin.permission` escribiendo una preferencia del aparato y
 * `NativeSnapshot.java:40` proyecta las dos booleanas en cada fotograma. La pantalla lleva rondas pintando el
 * interruptor —`BetaPanels.tsx:26` lee `state.permissions` y `App.tsx:1295` confirma antes de mandar la orden—, pero
 * en la web no lo escribía nadie: `plugin.permission` no estaba en ningún transporte y el gateway no proyecta
 * `permissions`, así que el panel de «Herramientas locales» se quedaba en «Activar con permisos» para siempre.
 *
 * **Qué es el permiso.** No es una orden a Telegram: en Android `MainActivity.java:486` lo consulta antes de dejar
 * entrar a las notas privadas (`:514`) o a las respuestas rápidas (`:530`), y `NativeSnapshot.java:85` lo cuelga del
 * identificador de la cuenta, así que concederlo en una cuenta no vale para las demás. Aquí se guarda igual: un
 * archivo del navegador con las cuentas por dentro, vacío mientras no hay sesión.
 *
 * **Qué se copia.** Las dos claves y los veinte caracteres de `BridgePolicy.text(p,"plugin",20)`
 * (`BridgePolicy.java:61`), el `p.getBoolean("value")` de la misma línea —lo que no es `true` cuenta como revocar—,
 * el `schedule()` que reescribe el fotograma y el `a.ok(true)` con el que el puente responde en cuanto escribe.
 *
 * **Lo que no viaja.** Las notas en sí: `NativeBridge.java:881` resuelve `notes.read`, `notes.write` y `notes.clear`
 * contra el archivo cifrado del aparato, y en la web esas tres ya tienen brazo en el gateway con su almacén de la
 * sesión. Aquí solo se guarda la puerta, que es lo que Android guarda en `SharedPreferences`.
 */
type Permisos = typeof EMPTY.permissions;

/** `NativeBridge.java:880`: son dos complementos de veinte caracteres, y ninguno más entra. */
const COMPLEMENTOS = ['notes', 'replies'];
const CLAVE_MAX = 20;
/** `NativeSnapshot.java:85`: la preferencia cuelga de la cuenta, no del navegador entero. */
const ALMACEN = 'wrgram.plugins.v1';
const SIN_CUENTA = '';
const RECHAZO = 'Solicitud no válida o función no disponible.';

let cuenta: string = SIN_CUENTA;
/** Lo que la cuenta tiene concedido, leído una vez por visita: el archivo solo se toca al escribir. */
let concedido: Permisos | null = null;

function almacén(): Espejo | null {
  return deviceStore; // IndexedDB con espejo de memoria: `deviceStore.ts`, y no el almacén del navegador.
}

/** El mapa de todas las cuentas guardadas: lo que no pase la regla se tira, que es lo que hace un `getBoolean` sin clave. */
function leido(): Record<string, Permisos> {
  let crudo: string | null = null;
  try { crudo = almacén()?.getItem(ALMACEN) ?? null; } catch { crudo = null; }
  const todo: Record<string, Permisos> = {};
  if (crudo === null) return todo;
  let escrito: unknown;
  try { escrito = JSON.parse(crudo); } catch { return todo; }
  if (!escrito || typeof escrito !== 'object' || Array.isArray(escrito)) return todo;
  for (const [clave, valor] of Object.entries(escrito as Record<string, unknown>)) {
    if (!/^\d+$/.test(clave) || clave === '0' || !valor || typeof valor !== 'object') continue;
    const caja = valor as Record<string, unknown>;
    todo[clave] = { notes: caja.notes === true, replies: caja.replies === true };
  }
  return todo;
}

/** El espejo de la cuenta: si el archivo no cabe, el permiso manda igual durante esta visita. */
function concede(permisos: Permisos): void { concedido = permisos; }

function escribe(todo: Record<string, Permisos>): void {
  try { almacén()?.setItem(ALMACEN, JSON.stringify(todo)); } catch { /* Cuota llena: el permiso manda igual durante esta visita. */ }
}

/** `NativeBridge.java:880` no lleva el identificador en la orden: se lo presta el fotograma de `state`. */
export function pluginAccount(value: string): void {
  const siguiente = /^\d+$/.test(value) && value !== '0' ? value : SIN_CUENTA;
  if (siguiente !== cuenta) concedido = null;
  cuenta = siguiente;
}

/** `NativeSnapshot.java:85`: sin cuenta no hay nada concedido, y sin archivo tampoco. */
export function permissionsFor(): Permisos {
  if (cuenta === SIN_CUENTA) return { notes: false, replies: false };
  if (!concedido) concedido = leido()[cuenta] ?? { notes: false, replies: false };
  return concedido;
}

export const PLUGIN_METHODS = new Set(['plugin.permission']);

/**
 * `NativeBridge.java:880`: la orden exige cuenta, escribe, avisa y responde `true`. El nombre mal formado o
 * ausente no se guarda ni se explica: sale el rechazo genérico de `NativeBridge.java:167`, que es lo que el puente
 * contesta cuando su `BridgePolicy.text` lanza.
 */
export async function pluginOperation(
  method: string,
  params: Record<string, unknown>,
  notify?: (state: Record<string, unknown>) => void,
): Promise<unknown> {
  if (method !== 'plugin.permission' || cuenta === SIN_CUENTA) throw new Error(RECHAZO);
  const plugin = typeof params.plugin === 'string' && params.plugin.length <= CLAVE_MAX ? params.plugin : '';
  if (!COMPLEMENTOS.includes(plugin)) throw new Error(RECHAZO);
  const todo = leido();
  const antes = todo[cuenta] ?? permissionsFor();
  const despues: Permisos = { ...antes, [plugin]: params.value === true };
  todo[cuenta] = despues;
  concede(despues);
  escribe(todo);
  notify?.({ permissions: despues });
  return true;
}

// El permiso de la cuenta se pide al cargar el módulo, como en `web-appearance.ts:223`: la red del puerto es más
// larga que IndexedDB y `permissionsFor()` (`web-plugins.ts:77`) no puede latchear un permiso que todavía no llegó.
void deviceStore.getItem(ALMACEN);
