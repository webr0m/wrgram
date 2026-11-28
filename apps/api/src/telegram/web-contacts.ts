import { recorta, type TdValue } from './web-text'; // HH: el teléfono recorta con punto incluso al subir la agenda

/**
 * La importación de agenda (`contacts.import`). En Android el puente lee la libreta del sistema
 * (`NativeBridge.java:575` → `importPhonebook:1812`), deja elegir en el multiselector de
 * `showPhonebookSelection:1829` y cierra con `{selected, matched}`: `selected` son los contactos que pasan los
 * filtros y `matched` los identificadores mayores que cero que Telegram devolvió. `ContactSync.read:50-70` es la
 * que decide qué número vale y cómo se parte el nombre, y ese es el criterio que se replica aquí.
 *
 * En la web no hay libreta que leer: `navigator.contacts` no existe en Safari, ni en Firefox, ni en el Chrome de
 * escritorio, así que el navegador trae lo que la persona exporta en un `.vcf` (`web-phonebook.ts` en la
 * interfaz). Lo que no cambia es quién escribe en Telegram: el que manda el `importContacts` es este gateway,
 * porque la sesión vive aquí. Por eso el número se normaliza en el servidor y no solo en el aparato —lo que
 * llega es entrada de un visitante—, y por eso la pantalla web no repite la promesa de `showPhonebookSelection:1829`
 * de que los datos van «a Telegram; no a los servidores de WRGram»: ahí sí pasa algo.
 */

/** `ContactSync.MAX_CONTACTS:25`, el techo con el que `read:56` corta la lectura. */
export const CONTACTS_IMPORT_MAX = 200;

/** `NativeSnapshot.limit(…,64)` de `ContactSync.java:63-64`. */
export const CONTACT_NAME_LIMIT = 64;

/**
 * `showPhonebookSelection:1829` no deja enviar una selección vacía («Selecciona al menos un contacto.»), y en la
 * web la selección la hace un archivo: si ninguno de sus números pasa `normalize`, no hay nada que mandar.
 */
export const CONTACTS_IMPORT_EMPTY = 'Ninguno de los contactos tiene un número con prefijo internacional.';

/**
 * `ContactSync.normalize:72-77`: se quitan los separadores, un solo `+` tiene que abrir el número y entre siete y
 * quince dígitos tiene que tener. Un número que no pasa no secorrige ni se adivina: se descarta, igual que en la
 * lectura de la agenda.
 */
export function importPhone(raw: unknown): string {
  const value = String(raw ?? '').trim().replace(/[^+0-9]/g, '');
  const digits = value.replace(/\+/g, '');
  return value.startsWith('+') && value.indexOf('+', 1) < 0 && digits.length >= 7 && digits.length <= 15 ? value : '';
}

/**
 * `ContactSync.read:62-65`: el nombre display se parte por el primer espacio (`split("\\s+",2)`), el apellido se
 * queda con el resto, un nombre vacío pasa a llamarse «Contacto» y los dos se recortan a 64. La fila se guarda
 * ya con su teléfono normalizado, como `new Contact(first,last,phone)`.
 */
export function importContact(full: unknown, raw: unknown): TdValue | null {
  const phone = importPhone(raw);
  if (!phone) return null;
  const parts = String(full ?? '').trim().split(/\s+/);
  const first = !parts[0] ? 'Contacto' : recorta(parts[0], CONTACT_NAME_LIMIT); // `ContactSync.java:63`
  return { phone, first_name: first, last_name: recorta(parts.slice(1).join(' '), CONTACT_NAME_LIMIT) }; // `ContactSync.java:64`
}

/**
 * La lista tal la arma `:1829` (`TdApi.ImportedContact(contact.phone, contact.first, contact.last, null)`), con el
 * techo de `MAX_CONTACTS` y el `containsKey` de `:60`: el primer contacto de un número se queda, el resto se
 * suelta. Aquí la entrada viene del navegador, así que el corte se vuelve a hacer: nadie cuenta con que el
 * archivo traiga doscientas filas.
 */
export function importContacts(list: TdValue[]): TdValue[] {
  const seen = new Set<string>(); const rows: TdValue[] = [];
  for (const entry of list) {
    const contact = importContact(entry?.name ?? [entry?.firstName, entry?.lastName].filter(Boolean).join(' '), entry?.phone);
    if (!contact) continue;
    if (seen.has(contact.phone)) continue;
    seen.add(contact.phone);
    rows.push({ _: 'importedContact', phone_number: contact.phone, first_name: contact.first_name, last_name: contact.last_name });
    if (rows.length === CONTACTS_IMPORT_MAX) break;
  }
  return rows;
}

/** `:1829`: `matched` solo cuenta los identificadores mayores que cero; los huecos no son contactos encontrados. */
export const importMatched = (userIds: unknown[]): number => userIds.filter(id => Number(id) > 0).length;
