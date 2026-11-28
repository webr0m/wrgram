import { readPreference, writePreference } from './devicePreferences';

/**
 * Las tres preferencias que la web guarda —el aspecto, los complementos y el bloqueo de la app— se leen de forma
 * sincrónica: `httpPort.ts:98` consulta el aspecto en cada tecla y `securityFrame()` lo proyecta en cada fotograma.
 * El espejo de memoria es lo que responde ahí, y IndexedDB (`devicePreferences.ts`) lo rellena por detrás, que es el
 * mismo acuerdo con el que `language.ts:53-58` guarda el idioma.
 *
 * El almacén del navegador no está entre las opciones: este `dist` es el que se copia tal cual a los assets del APK
 * (`apps/mobile/android/app/build.gradle:113-119`) y `scripts/check-mobile-ui.mjs` no deja pasar el almacén de la
 * ventana en el paquete que Android firma. Mientras la clave no haya salido del disco,
 * `espejoListo()` dice que no: quien guarda una puerta (`web-security.ts:83`) no puede latchear su ausencia.
 */
export type Espejo = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const memoria = new Map<string, string>();
const pendientes = new Set<string>();
const leidas = new Set<string>();

function hidrata(clave: string): void {
  if (leidas.has(clave) || pendientes.has(clave)) return;
  pendientes.add(clave);
  void readPreference<string>(clave).then(valor => {
    // Un `setItem` de esta visita manda sobre lo que el disco conteste tarde.
    if (!pendientes.has(clave)) return;
    if (typeof valor === 'string') memoria.set(clave, valor); else memoria.delete(clave);
  }, () => undefined).finally(() => { pendientes.delete(clave); leidas.add(clave); });
}

/** Si lo que hay en memoria ya es el disco, o todavía es la nada de antes de leerlo. */
export function espejoListo(clave: string): boolean { hidrata(clave); return leidas.has(clave); }

export const deviceStore: Espejo = {
  getItem: clave => { hidrata(clave); return memoria.get(clave) ?? null; },
  setItem: (clave, valor) => { memoria.set(clave, valor); pendientes.delete(clave); leidas.add(clave); void writePreference(clave, valor).catch(() => undefined); },
  removeItem: clave => { memoria.delete(clave); pendientes.delete(clave); leidas.add(clave); void writePreference(clave, undefined).catch(() => undefined); },
};
