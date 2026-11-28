import type { AdminEvent } from './contract';

/**
 * El espejo del registro de actividad administrativa (ronda DQ): la negativa del puente y las filas que enseña el
 * andamio.
 *
 * La pantalla compartida ya estaba escrita —`App.tsx:390-397` pide `groups.events` y pinta `title`, la fecha y el
 * `description`—, y lo que faltaba era la proyección: el brazo del gateway devolvía el `chatEventLog` crudo de TDLib
 * y `events.length` sobre un objeto no es longitud, así que el panel web siempre caía en «Telegram no devolvió
 * eventos recientes». Las reglas del puente viven ahora en `apps/api/src/telegram/web-adminevents.ts`; aquí solo hay
 * lo que la vista de diseño necesita para no mentir: la frase con que `NativeBridge.java:2301` niega un chat que no
 * es comunidad, y unas filas cuyas frases son las de `adminEventDescription:2302-2341` letra por letra, escritas a
 * mano y comprobadas contra el archivo de Android en `rondaDQ.test.ts`.
 *
 * Los cuatro nombres del autor («Tú», un nombre de persona, «Usuario de Telegram», «Conversación» y «Telegram») son
 * los de `senderName:1312-1316`: el registro de Android nombra siempre, y nombra por lo que falta antes que dejar la
 * fila sin título.
 */

/** La negativa de `adminEvents:2301` cuando el chat no es un supergrupo. */
export const ADMIN_EVENT_REFUSALS = {
  notCommunity: 'El registro de actividad solo está disponible en supergrupos y canales.',
};

/** `id` de la fila, minutos antes de ahora, autor y acción, en el orden en que Telegram las devuelve. */
const FILAS: [string, number, string, string][] = [
  ['148', 4, 'Tú', 'Fijó un tema'],
  ['147', 12, 'Marta Iglesias', 'Restringió o readmitió a un miembro'],
  ['145', 26, 'Comunidad WRGram', 'Cambió el modo lento'],
  ['141', 51, 'Tú', 'Editó un enlace de invitación'],
  ['139', 88, 'Usuario de Telegram', 'Se unió tras aprobar su solicitud'],
  ['134', 137, 'Telegram', 'Cambió los permisos predeterminados'],
  ['129', 196, 'Néstor Villaverde', 'Eliminó un mensaje'],
  ['121', 268, 'Marta Iglesias', 'Revocó un enlace de invitación'],
  ['112', 402, 'Tú', 'Cambió el nombre del chat'],
  ['104', 611, 'Sora Kim', 'Detuvo una encuesta'],
];

/**
 * Relativas a ahora: la pantalla dice «eventos de las últimas 48 horas», y un muestrario con fechas de hace dos años
 * enseñaría una fila que el panel real jamás pintaría.
 */
export function adminEventSample(now = Math.floor(Date.now() / 1000)): AdminEvent[] {
  return FILAS.map(([id, minutos, title, description]) => ({ id, date: now - minutos * 60, title, description }));
}
