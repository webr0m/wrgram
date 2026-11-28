import { choose } from './web-attachments';

/**
 * La agenda del teléfono solo la lee Android: `contacts.import` entra en `NativeBridge.java:575`, `importPhonebook:1812`
 * abre su aviso, el permiso `READ_CONTACTS` lo mide `hasContactsPermission:1831` y el multiselector es el de
 * `showPhonebookSelection:1829`, sobre lo que `ContactSync.read:50-70` saca del `ContentResolver`. Un navegador no
 * tiene libreta del sistema que abrir —`navigator.contacts` no existe en Safari, ni en Firefox, ni en el Chrome de escritorio—, así que la web entra
 * por el archivo que la persona exporta de Google Contacts, Apple u Outlook: un `.vcf` que se lee aquí, se
 * traduce y viaja por el mismo `contacts.import` que Android resuelve con su agenda.
 *
 * Dos cosas se quedan en el navegador y no hay forma de que viajen: el archivo entero (aquí solo salen nombre y
 * teléfono de cada ficha, y `web-contacts.ts` los recorta a los mismos 64 caracteres de `ContactSync.java:63-64` y al
 * mismo número con prefijo de `normalize:72-76`) y la promesa de `:1829` de que los datos van «a Telegram; no a los
 * servidores de WRGram». En la web eso no es cierto: la sesión de Telegram vive en el gateway y es él quien escribe la
 * importación, así que la pantalla lo dice. La hoja la llama el componente, como hace con `assistantVoice`, y no
 * es un verbo del puerto: `check-web-parity.mjs` rechaza cualquier nombre que Android no declare en `BridgePolicy`.
 */

/** `ContactSync.MAX_CONTACTS:25`, el techo con el que `read:56` corta la lectura de la agenda. */
export const PHONEBOOK_LIMIT = 200;

/** Un `.vcf` de doscientas fichas no llega a un megabyte; por encima de esto el archivo ya no es una agenda. */
export const PHONEBOOK_FILE_LIMIT = 4 * 1024 * 1024;

/** `:1812` y `:1829` siguen siendo ciertos en lo demás: no se sube la agenda de otro ni se lee nada sin que la persona lo elija. */
export const PHONEBOOK_BAD_FILE = 'Elige un archivo de contactos exportado (.vcf).';
export const PHONEBOOK_EMPTY = 'El archivo no trae ninguna ficha con número de teléfono.';

/** `ContactSync.read:62-65` parte el nombre; aquí la ficha entera es `{name, phone}` y el corte lo hace el gateway. */
export type PhonebookEntry = { name: string; phone: string };

/**
 * RFC 6350 en lo que un exportador usa: las líneas continuadas empiezan con espacio o tabulador y van pegadas a
 * la anterior, una ficha va entre `BEGIN:VCARD` y `END:VCARD`, `FN` es el nombre para mostrar y `TEL` el número,
 * con los parámetros (`TEL;TYPE=CELL,VOICE`) antes de la primera coma dos puntos. Android no tiene que elegir tipo:
 * `read:57-59` prefiere el `NORMALIZED_NUMBER` de la ficha y se queda con la primera fila que normaliza. Un `.vcf` sí
 * puede traer varios `TEL` por ficha y `importContacts` admite uno solo, así que aquí manda `CELL` —el móvil, frente a
 * casa o trabajo— por decisión de esta hoja, no porque Android haga la misma distinción.
 */
export function parseVcf(raw: string): PhonebookEntry[] {
  const rows: PhonebookEntry[] = [];
  const unfolded = raw.replace(/\r?\n[ \t]/g, '');
  let name = '', cells: string[] = [], others: string[] = [], open = false;
  const close = () => {
    if (!open) return;
    const phone = cells[0] ?? others[0] ?? '';
    if (phone.trim() && rows.length < PHONEBOOK_LIMIT) rows.push({ name: name.trim(), phone: phone.trim() });
  };
  for (const line of unfolded.split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at < 0) continue;
    const head = line.slice(0, at).toUpperCase();
    const value = line.slice(at + 1);
    const key = head.split(';')[0];
    if (key === 'BEGIN' && value.trim().toUpperCase() === 'VCARD') { close(); open = true; name = ''; cells = []; others = []; continue; }
    if (key === 'END' && value.trim().toUpperCase() === 'VCARD') { close(); open = false; continue; }
    if (!open) continue;
    if (key === 'FN') name = value;
    else if (key === 'TEL') (head.includes('CELL') ? cells : others).push(value);
  }
  return rows;
}

/** El archivo elegido se lee aquí: `choose` es el mismo selector de `attachment.pick`, con su `cancel`. */
export async function phonebookOperation(): Promise<{ contacts: PhonebookEntry[] } | null> {
  const [file] = await choose(false, 'file', false);
  if (!file) return null; // Cancelado: en Android `finishContactsImport:1830` responde `false` y la pantalla no dice nada.
  if (file.size > PHONEBOOK_FILE_LIMIT || !/\.vcf$/i.test(file.name) && !/vcard/i.test(file.type)) throw new Error(PHONEBOOK_BAD_FILE);
  const contacts = parseVcf(await file.text());
  if (!contacts.length) throw new Error(PHONEBOOK_EMPTY);
  return { contacts };
}
