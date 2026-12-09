import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda HH: lo que una persona lee sale del gateway con el punto suspensivo del puente.
 *
 * **Qué faltaba.** Android tiene una sola forma de podar texto: `NativeSnapshot.java:552`, que es
 * `text.length()>size?text.substring(0,size)+"…":text`. La web ya tenía esa función espejada —`recorta` en
 * `web-text.ts:59`, copiada renglón por renglón en la ronda EL— pero solo la llamaban cinco sitios. El resto de
 * las proyecciones cortaba con `.slice(0,n)`, con un `limit` local mudo o con `limitText`, así que una persona
 * leía el nombre truncado de un regalo, de un pack de stickers o de un adjunto sin que el puente dijera que ahí
 * falta algo. Cuarenta y seis renglones de catorce archivos pasan ahora por `recorta`.
 *
 * **Qué se queda mudo y por qué.** Un token opaco no es texto de pantalla: el marcador de la página siguiente y
 * los `received_gift_id` de `web-gifts.ts` se siguen cortando con el `limit` mudo de su renglón 14, porque un
 * token al que se le pega «…» es la llamada que va a fallar. Mudas siguen la orden del bot y su descripción, el
 * portapapeles de `copyAnswer`, el título que se escribe en un enlace de negocio y la fila de
 * `InviteLinks.java:44`, que en Android también se poda con un `cut` sin punto.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const hojas: Record<string, string[]> = {
  'NativeSnapshot.java': texto(`${javaDir}NativeSnapshot.java`).split('\n'),
  'NativeBridge.java': texto(`${javaDir}NativeBridge.java`).split('\n'),
  'GiftsPolicy.java': texto(`${javaDir}GiftsPolicy.java`).split('\n'),
  'PersonName.java': texto(`${javaDir}PersonName.java`).split('\n'),
  'TelegramCache.java': texto(`${javaDir}TelegramCache.java`).split('\n'),
  'ContactSync.java': texto(`${javaDir}ContactSync.java`).split('\n'),
  'ChatReportFlow.java': texto(`${javaDir}ChatReportFlow.java`).split('\n'),
  'MessageExtras.java': texto(`${javaDir}MessageExtras.java`).split('\n'),
  'InviteLinks.java': texto(`${javaDir}InviteLinks.java`).split('\n'),
  'BusinessPolicy.java': texto(`${javaDir}BusinessPolicy.java`).split('\n'),
};
const modulos: Record<string, string[]> = {
  codec: texto(`${apiDir}web-text.ts`).split('\n'),
  regalos: texto(`${apiDir}web-gifts.ts`).split('\n'),
  teclado: texto(`${apiDir}web-keyboard.ts`).split('\n'),
  negocio: texto(`${apiDir}web-business.ts`).split('\n'),
  seguridad: texto(`${apiDir}web-account-safety.ts`).split('\n'),
  extras: texto(`${apiDir}web-extras.ts`).split('\n'),
  operaciones: texto(`${apiDir}web-operations.ts`).split('\n'),
  miembros: texto(`${apiDir}web-members.ts`).split('\n'),
  cache: texto(`${apiDir}web-cache.ts`).split('\n'),
  documentos: texto(`${apiDir}web-documents.ts`).split('\n'),
  informes: texto(`${apiDir}web-report.ts`).split('\n'),
  invitaciones: texto(`${apiDir}web-invites.ts`).split('\n'),
  contactos: texto(`${apiDir}web-contacts.ts`).split('\n'),
  catalogo: texto(`${apiDir}web-catalog.ts`).split('\n'),
  medios: texto('../../../packages/telegram/src/web-media.ts').split('\n'),
};

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};

/** Cada campo que se lee: su renglón web, su línea del puente y la cota que las dos capas comparten. */
type Cita = { campo: string; web: [string, number, string, string]; java: [string, number, string, string] };
const LEIDOS: Cita[] = [
  { campo: 'el nombre de un atributo del regalo', web: ['regalos', 85, "name: recorta(String(name ?? ''), 120)", ', 120)'], java: ['GiftsPolicy.java', 76, 'NativeSnapshot.limit(name==null?"":name,120)', ',120)'] },
  { campo: 'el título del regalo mejorado', web: ['regalos', 93, "title: recorta(String(gift?.title ?? ''), 180)", ', 180)'], java: ['GiftsPolicy.java', 88, 'item.put("title",NativeSnapshot.limit(value.title==null?"":value.title,180))', ',180)'] },
  { campo: 'el nombre del regalo mejorado', web: ['regalos', 93, "name: recorta(String(gift?.name ?? ''), 180)", ', 180)'], java: ['GiftsPolicy.java', 89, '.put("name",NativeSnapshot.limit(value.name==null?"":value.name,180))', ',180)'] },
  { campo: 'el fondo del regalo único', web: ['regalos', 104, "name: recorta(String(gift.backdrop.name ?? ''), 120)", ', 120)'], java: ['GiftsPolicy.java', 95, 'NativeSnapshot.limit(value.backdrop.name==null?"":value.backdrop.name,120)', ',120)'] },
  { campo: 'la moneda del valor', web: ['regalos', 110, "item.valueCurrency = recorta(String(gift?.value_currency ?? ''), 8)", ', 8)'], java: ['GiftsPolicy.java', 97, 'NativeSnapshot.limit(value.valueCurrency==null?"":value.valueCurrency,8)', ',8)'] },
  { campo: 'el título ya mejorado', web: ['regalos', 139, "upgradedTitle: recorta(String(value.title ?? ''), 180)", ', 180)'], java: ['GiftsPolicy.java', 112, '.put("upgradedTitle",NativeSnapshot.limit(value.title==null?"":value.title,180))', ',180)'] },
  { campo: 'quien envió el regalo', web: ['regalos', 164, 'if (sender) item.sender = recorta(sender, 180);', ', 180)'], java: ['GiftsPolicy.java', 136, 'item.put("sender",NativeSnapshot.limit(sender,180))', ',180)'] },
  { campo: 'el texto que acompaña el regalo', web: ['regalos', 169, 'if (text) item.text = recorta(text, MAX_TEXT);', ', MAX_TEXT)'], java: ['GiftsPolicy.java', 139, 'item.put("text",NativeSnapshot.limit(value.text.text,MAX_TEXT))', ',MAX_TEXT)'] },
  { campo: 'el motivo por el que Telegram niega un envío', web: ['regalos', 198, "reason: recorta(String(result.reason?.text ?? ''), 300)", ', 300)'], java: ['GiftsPolicy.java', 167, 'NativeSnapshot.limit(reason==null||reason.text==null?"":reason.text,300)', ',300)'] },
  { campo: 'el fondo de la vista previa', web: ['regalos', 209, "name: recorta(String(backdrop?.name ?? ''), 120)", ', 120)'], java: ['GiftsPolicy.java', 177, 'NativeSnapshot.limit(backdrop.name==null?"":backdrop.name,120)', ',120)'] },
  { campo: 'el rótulo de un botón del bot', web: ['teclado', 46, "text: recorta(String(text ?? ''), BUTTON_TEXT)", ', BUTTON_TEXT)'], java: ['NativeSnapshot.java', 255, 'limit(text==null?"":text,128)', ',128)'] },
  { campo: 'el título de un resultado inline', web: ['teclado', 191, "title: recorta(String(title ?? ''), 160) || 'Resultado inline'", ', 160)'], java: ['NativeBridge.java', 1180, 'NativeSnapshot.limit(title==null||title.isEmpty()?"Resultado inline":title,160)', ',160)'] },
  { campo: 'la descripción de ese resultado', web: ['teclado', 191, "description: recorta(String(description ?? ''), 320)", ', 320)'], java: ['NativeBridge.java', 1180, 'NativeSnapshot.limit(description==null?"":description,320)', ',320)'] },
  { campo: 'el bot de la tanda inline', web: ['teclado', 228, "bot: recorta(batch.botName, 80) || 'bot'", ', 80)'], java: ['NativeBridge.java', 1166, 'NativeSnapshot.limit(batch.botName==null?"bot":batch.botName,80)', ',80)'] },
  { campo: 'la conversación donde se manda', web: ['teclado', 229, "target: recorta(batch.targetTitle, 120) || 'chat actual'", ', 120)'], java: ['NativeBridge.java', 1166, 'NativeSnapshot.limit(batch.targetChat==null?"chat actual":batch.targetChat,120)', ',120)'] },
  { campo: 'el bot de la selección de chat', web: ['teclado', 236, "bot: recorta(selection.botName, 80) || 'bot'", ', 80)'], java: ['NativeBridge.java', 1155, 'NativeSnapshot.limit(selection.botName==null?"bot":selection.botName,80)', ',80)'] },
  { campo: 'lo que el bot respondió a un botón', web: ['teclado', 250, "text: recorta(String(answer.text ?? ''), 512)", ', 512)'], java: ['NativeBridge.java', 1186, 'NativeSnapshot.limit(result.text,512)', ',512)'] },
  { campo: 'el título de un enlace de negocio', web: ['negocio', 132, 'title: limit(str(link.title), BUSINESS_TITLE)', ', BUSINESS_TITLE)'], java: ['NativeBridge.java', 4255, 'NativeSnapshot.limit(link.title==null?"":link.title,BusinessPolicy.MAX_TITLE)', ',BusinessPolicy.MAX_TITLE)'] },
  { campo: 'el texto de ese enlace', web: ['negocio', 133, 'text: limit(str(link.text?.text), BUSINESS_TEXT)', ', BUSINESS_TEXT)'], java: ['NativeBridge.java', 4255, 'NativeSnapshot.limit(link.text==null||link.text.text==null?"":link.text.text,BusinessPolicy.MAX_TEXT)', ',BusinessPolicy.MAX_TEXT)'] },
  { campo: 'el nombre del bot conectado', web: ['negocio', 141, 'if (bot && botName) value.name = limit(botName, 96);', ', 96)'], java: ['NativeBridge.java', 4275, ',96)', ',96)'] },
  { campo: 'el nombre de un atajo de respuesta', web: ['negocio', 201, 'name: limit(str(shortcut.name), 64)', ', 64)'], java: ['NativeSnapshot.java', 249, 'limit(shortcut.name==null?"":shortcut.name,64)', ',64)'] },
  { campo: 'la primera frase del atajo', web: ['negocio', 202, 'first: limit(extractContent(shortcut.first_message.content).text, 400)', ', 400)'], java: ['NativeSnapshot.java', 250, 'limit(contentCaption(shortcut.firstMessage.content),400)', ',400)'] },
  { campo: 'el pie de las respuestas rápidas', web: ['negocio', 222, 'list.map(message => limit(extractContent(message.content).text, 1000))', ', 1000)'], java: ['NativeSnapshot.java', 245, 'limit(contentCaption(message.content),1000)', ',1000)'] },
  { campo: 'el indicio de la contraseña', web: ['seguridad', 113, "hint: clip(String(state.password_hint ?? ''), HINT_MAX)", ', HINT_MAX)'], java: ['NativeBridge.java', 241, 'NativeSnapshot.limit(state.passwordHint,64)', ',64)'] },
  { campo: 'el nombre con el que se añade un contacto', web: ['seguridad', 145, 'first: !firstName.trim() ? CONTACT_FALLBACK_NAME : clip(firstName, NAME_MAX)', ', NAME_MAX)'], java: ['NativeBridge.java', 1883, 'NativeSnapshot.limit(user.firstName,64)', ',64)'] },
  { campo: 'su apellido', web: ['seguridad', 146, "last: clip(String(user.last_name ?? ''), NAME_MAX)", ', NAME_MAX)'], java: ['NativeBridge.java', 1883, 'NativeSnapshot.limit(user.lastName==null?"":user.lastName,64)', ',64)'] },
  { campo: 'el texto de la tarjeta de contenido', web: ['extras', 70, 'return recorta(text.trim() ? text : fallback, 2048);', ', 2048)'], java: ['MessageExtras.java', 136, 'NativeSnapshot.limit(value, 2048)', ', 2048)'] },
  { campo: 'el pie de una historia', web: ['extras', 249, "return recorta(String(story?.caption?.text ?? ''), 1000);", ', 1000)'], java: ['NativeBridge.java', 429, 'NativeSnapshot.limit(story.caption.text,1000)', ',1000)'] },
  { campo: 'el pie de una historia del álbum', web: ['extras', 249, "return recorta(String(story?.caption?.text ?? ''), 1000);", ', 1000)'], java: ['NativeBridge.java', 443, 'NativeSnapshot.limit(story.caption.text,1000)', ',1000)'] },
  { campo: 'el resumen del último mensaje de un tema', web: ['operaciones', 543, 'recorta(extractContent(message.content).text, 180)', ', 180)'], java: ['NativeBridge.java', 3298, 'NativeSnapshot.limit(TdSession.text(topic.lastMessage), 180)', ', 180)'] },
  { campo: 'el título de un pack de stickers', web: ['operaciones', 606, "title: recorta(String(set.title ?? ''), 128)", ', 128)'], java: ['NativeBridge.java', 4990, 'NativeSnapshot.limit(set.title,128)', ',128)'] },
  { campo: 'el nombre completo de una persona', web: ['operaciones', 761, "recorta([user.first_name, user.last_name].filter(Boolean).join(' '), 90)", ', 90)'], java: ['PersonName.java', 21, 'NativeSnapshot.limit(join(user.firstName, user.lastName), 90)', ', 90)'] },
  { campo: 'su arroba', web: ['operaciones', 763, "return full || (handle ? recorta(`@${handle}`, 90) : '');", ', 90)'], java: ['PersonName.java', 24, 'NativeSnapshot.limit("@" + username, 90)', ', 90)'] },
  { campo: 'el nombre de un miembro en la lista', web: ['miembros', 376, "recorta(`${String(user.first_name ?? '')} ${String(user.last_name ?? '')}`.trim(), 90)", ', 90)'], java: ['PersonName.java', 21, 'NativeSnapshot.limit(join(user.firstName, user.lastName), 90)', ', 90)'] },
  { campo: 'el título de la fila de caché', web: ['cache', 163, 'title: recorta(title, 128)', ', 128)'], java: ['TelegramCache.java', 223, 'NativeSnapshot.limit(chat.title, 128)', ', 128)'] },
  { campo: 'el nombre de un archivo dentro del zip', web: ['documentos', 148, 'name: recorta(name, DOC_NAME_LIMIT)', ', DOC_NAME_LIMIT)'], java: ['NativeBridge.java', 5251, 'NativeSnapshot.limit(entry.getName(),512)', ',512)'] },
  { campo: 'la etiqueta de una fila elegida para denunciar', web: ['informes', 100, 'label: recorta(label, REPORT_LABEL)', ', REPORT_LABEL)'], java: ['ChatReportFlow.java', 106, 'NativeSnapshot.limit(session.senderName(message.senderId)+": "+TdSession.text(message,session),140)', ',140)'] },
  { campo: 'el nombre de pila de un contacto subido', web: ['contactos', 50, "const first = !parts[0] ? 'Contacto' : recorta(parts[0], CONTACT_NAME_LIMIT);", ', CONTACT_NAME_LIMIT)'], java: ['ContactSync.java', 63, 'NativeSnapshot.limit(parts[0],64)', ',64)'] },
  { campo: 'sus apellidos', web: ['contactos', 51, "last_name: recorta(parts.slice(1).join(' '), CONTACT_NAME_LIMIT)", ', CONTACT_NAME_LIMIT)'], java: ['ContactSync.java', 64, 'NativeSnapshot.limit(parts[1],64)', ',64)'] },
  { campo: 'el título del pack en el catálogo', web: ['catalogo', 172, "const pack: TdValue = { id: String(info.id ?? ''), title: recorta(title, 128) }", ', 128)'], java: ['NativeBridge.java', 4991, 'NativeSnapshot.limit(set.title,128)', ',128)'] },
];

/** El negocio y la seguridad llaman a la marca por alias; los demás, por su nombre. */
const MARCA: Record<string, string> = { negocio: 'limit(', seguridad: 'clip(' };

describe.each(LEIDOS)('ronda HH · $campo', ({ web, java }: Cita) => {
  it('pasa por la marca y cae sobre la línea del puente que lo recorta', () => {
    const [hojaWeb, numeroWeb, agujaWeb, cotaWeb] = web;
    const leido = linea(modulos[hojaWeb], numeroWeb, agujaWeb);
    if (MARCA[hojaWeb]) {
      expect(leido, `${hojaWeb}:${numeroWeb} no pasa por la alias`).toContain(MARCA[hojaWeb]);
      expect(modulos[hojaWeb].join('\n'), `${hojaWeb} desanudó su alias`).toContain('= recorta;');
    } else {
      expect(leido, `${hojaWeb}:${numeroWeb} no pasa por la marca`).toContain('recorta(');
    }
    expect(leido, `${hojaWeb}:${numeroWeb} cambia de cota`).toContain(cotaWeb);
    const [hojaJava, numeroJava, agujaJava, cotaJava] = java;
    const fila = linea(hojas[hojaJava], numeroJava, agujaJava);
    expect(fila, `${hojaJava}:${numeroJava} ya no recorta`).toContain('limit(');
    expect(fila, `${hojaJava}:${numeroJava} cambia de cota`).toContain(cotaJava);
  });
});

describe('ronda HH · la marca es una sola', () => {
  it('Android solo tiene una forma de podar, y la web la copia renglón por renglón', () => {
    linea(hojas['NativeSnapshot.java'], 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
    linea(modulos.codec, 59, 'export const recorta = (valor: string, max: number) => (valor.length > max ? `${valor.slice(0, max)}…` : valor);');
    for (const [nombre, filas] of Object.entries(modulos)) {
      if (nombre === 'codec') continue;
      expect(veces(filas.join('\n'), 'const recorta ='), `${nombre} se fabrica su propia marca`).toBe(0);
    }
  });

  it('la ronda EL ya había anclado esa función, y HH no la tocó', () => {
    const el = texto('./rondaEL.test.ts');
    expect(el).toContain("max: number) => (valor.length > max ? `${valor.slice(0, max)}…` : valor);");
    expect(el).toContain("expect(veces(codec, 'recorta(')).toBe(3);");
    expect(veces(modulos.codec.join('\n'), 'recorta('), 'el codec sigue con sus tres llamadas').toBe(3);
  });

  it('los doce módulos del gateway importan la marca; el paquete de medios no puede', () => {
    for (const nombre of ['regalos', 'teclado', 'negocio', 'seguridad', 'extras', 'operaciones', 'miembros', 'cache', 'documentos', 'informes', 'contactos', 'catalogo']) {
      expect(modulos[nombre].join('\n'), `${nombre} dejó de importar de ./web-text`).toMatch(/from '\.\/web-text'/);
    }
    const media = modulos.medios.join('\n');
    expect(media, 'packages no puede importar de apps').not.toContain('web-text');
    expect(linea(modulos.medios, 109, 'return raw.length > 512 ? `${raw.slice(0, 512)}…` : raw;')).toContain('}…');
    expect(linea(modulos.medios, 105, 'NativeSnapshot.limit')).toContain('desde HH');
  });
});

describe('ronda HH · lo que se queda cortando en seco', () => {
  const MUDOS: [string, string, number, string][] = [
    ['el marcador de la próxima página de regalos', 'regalos', 37, 'return limit(raw, 256);'],
    ['el identificador del regalo recibido', 'regalos', 153, "id: limit(String(value.received_gift_id ?? ''), 64), date: Number(value.date) || 0,"],
    ['el marcador que devuelve la página', 'regalos', 190, "offset: limit(String(value?.next_offset ?? ''), 256),"],
    ['el identificador que devuelve la mejora', 'regalos', 222, "id: limit(String(value.received_gift_id ?? ''), 64), saved: value.is_saved === true,"],
    ['el nombre de la orden del bot', 'teclado', 123, 'name: String(command.command).slice(0, 32), description: clip(command.description, COMMAND_TEXT),'],
    ['lo que la Mini App lleva a otra pantalla', 'teclado', 131, "if (String(button?.url ?? '').trim()) return { text: clip(button?.text, 64), kind: 'webapp' };"],
    ['lo que el bot manda al portapapeles', 'teclado', 253, 'export const copyAnswer = (value: unknown): TdValue => ({ copy: clip(value, 4096) });'],
    ['el rótulo de la fila de altas', 'operaciones', 1077, 'const label = personName(name).slice(0, 60);'],
    ['el título que se escribe en un enlace de negocio', 'operaciones', 3052, 'title: limitText(requiredText(params.title, BUSINESS_TITLE), BUSINESS_TITLE)'],
    ['el nombre de un enlace de invitación', 'invitaciones', 89, "const name = typeof link.name === 'string' ? link.name.slice(0, INVITE_NAME) : '';"],
  ];
  it.each(MUDOS)('%s sigue sin punto', (_campo, hoja, numero, aguja) => {
    const fila = linea(modulos[hoja], numero, aguja);
    expect(fila, `${hoja}:${numero} se pasó a la marca por error`).not.toContain('recorta(');
  });

  it('los dos topes mudos del gateway siguen siendo topes, no rechazos', () => {
    linea(modulos.regalos, 14, 'const limit = (value: string, size: number) => (value.length > size ? value.slice(0, size) : value);');
    linea(modulos.teclado, 13, "const clip = (value: unknown, maximum: number): string => String(value ?? '').slice(0, maximum);");
    expect(veces(modulos.regalos.join('\n'), 'limit('), 'los cuatro tokens de los regalos').toBe(4);
    expect(veces(modulos.teclado.join('\n'), 'clip('), 'las tres salidas mudas del teclado').toBe(3);
    expect(veces(modulos.operaciones.join('\n'), 'limitText('), 'el título que se escribe').toBe(1);
  });

  it('en Android, la fila de enlaces también se poda muda', () => {
    linea(hojas['InviteLinks.java'], 44, '.put("name", cut(link.name, MAX_NAME))');
    const corte = linea(hojas['InviteLinks.java'], 102, 'private static String cut(String value, int size)');
    expect(corte).toContain('value.substring(0, size) : value');
    expect(corte, 'el `cut` del puente no pone punto').not.toContain('…');
    // El diálogo sí recorta con marca, y esa línea no es la de la fila.
    linea(hojas['NativeBridge.java'], 3750, 'NativeSnapshot.limit(current.name,InviteLinks.MAX_NAME)');
  });

  it('el marcador de regalos trae punto en Android y la web lo deja fuera a propósito', () => {
    linea(hojas['GiftsPolicy.java'], 158, '.put("offset",value==null||value.nextOffset==null?"":NativeSnapshot.limit(value.nextOffset,256))');
    linea(hojas['GiftsPolicy.java'], 125, 'NativeSnapshot.limit(value.receivedGiftId==null?"":value.receivedGiftId,64)');
    linea(hojas['GiftsPolicy.java'], 214, 'NativeSnapshot.limit(value.receivedGiftId==null?"":value.receivedGiftId,64)');
    expect(modulos.regalos[6], 'la divergencia está escrita donde se lee').toContain('un token adornado con «…» es la llamada que va a fallar a la página siguiente');
  });
});

describe('ronda HH · las dos alias que apuntan a la marca', () => {
  it('el negocio y la seguridad dejan de fabricarse su corte', () => {
    expect(linea(modulos.negocio, 37, 'const limit = recorta;')).toContain('NativeSnapshot.limit');
    expect(linea(modulos.seguridad, 54, 'const clip = recorta;')).toContain('HH');
    expect(modulos.negocio.join('\n'), 'el negocio volvió a su propio corte').not.toContain('const limit = (value: string');
    expect(modulos.seguridad.join('\n'), 'la seguridad volvió a su propio corte').not.toContain('const clip = (value: string');
    expect(veces(modulos.negocio.join('\n'), 'limit('), 'los seis campos de pantalla del negocio').toBe(6);
    expect(veces(modulos.seguridad.join('\n'), 'clip('), 'el indicio y los dos nombres').toBe(3);
  });

  it('las cotas siguen siendo las del puente', () => {
    linea(modulos.negocio, 14, 'export const BUSINESS_TEXT = 4096;');
    linea(hojas['BusinessPolicy.java'], 15, 'static final int MAX_TEXT = 4096;');
    linea(modulos.negocio, 15, 'export const BUSINESS_TITLE = 64;');
    linea(hojas['BusinessPolicy.java'], 16, 'static final int MAX_TITLE = 64;');
    linea(modulos.teclado, 17, 'export const BUTTON_TEXT = 128;');
    linea(modulos.seguridad, 47, 'export const HINT_MAX = 64;');
    linea(modulos.seguridad, 48, 'export const NAME_MAX = 64;');
    linea(modulos.documentos, 15, 'export const DOC_NAME_LIMIT = 512;');
    linea(modulos.informes, 22, 'export const REPORT_LABEL = 140;');
    linea(modulos.contactos, 22, 'export const CONTACT_NAME_LIMIT = 64;');
    linea(modulos.invitaciones, 22, 'export const INVITE_NAME = 32;');
    linea(hojas['InviteLinks.java'], 14, 'static final int MAX_NAME = 32;');
    linea(modulos.regalos, 12, 'const MAX_TEXT = 500;');
    linea(hojas['GiftsPolicy.java'], 16, 'static final int MAX_TEXT=500;');
  });
});

describe('ronda HH · las pruebas del gateway se movieron con el código', () => {
  const AGUJAS: [string, string, number][] = [
    [`${apiDir}web-gifts.test.ts`, "name: `${'C'.repeat(120)}…`", 83],
    [`${apiDir}web-gifts.test.ts`, 'expect(regular.text).toHaveLength(501);', 104],
    [`${apiDir}web-gifts.test.ts`, "reason: `${'r'.repeat(300)}…`", 119],
    [`${apiDir}extras.test.ts`, 'toHaveLength(1_001);', 232],
    [`${apiDir}web-account-safety.test.ts`, 'toHaveLength(HINT_MAX + 1);', 168],
    [`${apiDir}web-account-safety.test.ts`, 'first: `${', 203],
    [`${apiDir}web-account-safety.test.ts`, "hint: `${'g'.repeat(64)}…`", 328],
    [`${apiDir}web-business.test.ts`, "title: `${'x'.repeat(64)}…`, text: `${'y'.repeat(BUSINESS_TEXT)}…`", 103],
    [`${apiDir}web-business.test.ts`, 'toHaveLength(97);', 121],
    [`${apiDir}web-business.test.ts`, "name: `${'x'.repeat(64)}…`", 152],
    [`${apiDir}web-cache.test.ts`, 'toHaveLength(129);', 314],
    [`${apiDir}web-contacts.test.ts`, '[CONTACT_NAME_LIMIT + 1, CONTACT_NAME_LIMIT + 1]', 40],
    [`${apiDir}web-documents.test.ts`, 'toHaveLength(DOC_NAME_LIMIT + 1);', 179],
    [`${apiDir}web-invites.test.ts`, 'toHaveLength(INVITE_NAME);', 81],
    [`${apiDir}web-keyboard.test.ts`, 'toHaveLength(BUTTON_TEXT + 1);', 39],
    [`${apiDir}web-keyboard.test.ts`, "text: `${'x'.repeat(512)}…`", 240],
    [`${apiDir}web-operations.test.ts`, "title: `${'X'.repeat(128)}…`", 956],
    [`${apiDir}web-operations.test.ts`, "Ana: ${'x'.repeat(135)}…", 3213],
    [`${apiDir}web-operations.test.ts`, 'toHaveLength(1_001);', 3593],
    [`${apiDir}web-report.test.ts`, 'toHaveLength(REPORT_LABEL + 1);', 51],
    ['../../../packages/telegram/src/web-media.test.ts', 'toHaveLength(513);', 110],
  ];
  for (const [ruta, aguja, numero] of AGUJAS) {
    it(`${ruta.split('/').pop()}:${numero} mide la marca`, () => {
      const fila = linea(texto(ruta).split('\n'), numero, aguja);
      expect(fila, `${ruta.split('/').pop()}:${numero} se olvidó de anotar la ronda`).toContain('HH');
    });
  }
});

describe('ronda HH · la pantalla no se toca', () => {
  it('HH es gateway: ningún archivo de la interfaz cambió de renglón', () => {
    expect(texto('./App.tsx').split('\n').length - 1, 'App.tsx').toBe(1620);
    expect(texto('./contract.ts').split('\n').length - 1, 'contract.ts').toBe(256);
    expect(texto('./MessageExtraCard.tsx').split('\n').length - 1, 'MessageExtraCard.tsx').toBe(111);
  });

  it('la marca no se filtra a la interfaz: allí el texto ya llega podado', () => {
    expect(texto('./App.tsx'), 'App.tsx llama a la marca').not.toContain('recorta(');
    expect(texto('./MessageContent.tsx'), 'MessageContent.tsx llama a la marca').not.toContain('recorta(');
  });
});

/** Lo que pesa cada archivo del viaje, medido en el árbol después de escribir. */
// La quinta columna es la pareja que quedó escrita en la ficha: es la medida de aquel 28 de noviembre, y solo se
// pone cuando una ronda posterior cambió el archivo, porque la ficha no se reescribe con el árbol.
const MEDIDAS: [string, string, number, number, string?][] = [
  ['web-gifts.ts', `${apiDir}web-gifts.ts`, 237, 12_755, '237/12717'], // Auditoría TDLib: mint_date con fallback export_date; la medida histórica HH permanece en la documentación.
  ['web-keyboard.ts', `${apiDir}web-keyboard.ts`, 280, 16_319],
  ['web-business.ts', `${apiDir}web-business.ts`, 240, 11_949],
  ['web-account-safety.ts', `${apiDir}web-account-safety.ts`, 148, 8_559],
  ['web-extras.ts', `${apiDir}web-extras.ts`, 391, 22_610, '391/22434'], // FI: `storyMedia` bifurca foto y vídeo sobre renglones que ya estaban.
  ['web-operations.ts', `${apiDir}web-operations.ts`, 5_542, 374001, '5141/342490'], // FJ: la lista de temas del foro se proyecta en el gateway y cierra el archivo. La FK escribe la guarda del foro por debajo. La FL, los dos brazos de Premium. La FM, las cuatro del regalo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP sube el archivo del portón con sus cuatro renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
  ['web-members.ts', `${apiDir}web-members.ts`, 455, 26_731],
  ['web-cache.ts', `${apiDir}web-cache.ts`, 266, 13_967],
  ['web-documents.ts', `${apiDir}web-documents.ts`, 205, 11_091],
  ['web-report.ts', `${apiDir}web-report.ts`, 176, 9_011],
  ['web-invites.ts', `${apiDir}web-invites.ts`, 146, 8_942],
  ['web-contacts.ts', `${apiDir}web-contacts.ts`, 74, 4_368],
  ['web-catalog.ts', `${apiDir}web-catalog.ts`, 223, 14_607, '226/14776'], // La ronda de permisos reutiliza `channelCanPublish`: tres renglones y 194 bytes menos; la ficha HH conserva la medida publicada.
  ['web-media.ts', '../../../packages/telegram/src/web-media.ts', 371, 23_155, '361/22393'], // FI: `storyVideoMedia` estrena once renglones al final del archivo. FT: el trabajo ajeno sube el techo del documento a 4 GB desde el módulo nuevo `file-limits.ts`: una línea y 211 bytes menos.
];
const PRUEBAS: [string, string, number, number][] = [
  ['web-gifts.test.ts', `${apiDir}web-gifts.test.ts`, 151, 10_376],
  ['web-keyboard.test.ts', `${apiDir}web-keyboard.test.ts`, 261, 17_397],
  ['web-business.test.ts', `${apiDir}web-business.test.ts`, 181, 12_147],
  ['web-account-safety.test.ts', `${apiDir}web-account-safety.test.ts`, 331, 21_748],
  ['extras.test.ts', `${apiDir}extras.test.ts`, 269, 18_472], // FI: los tres `it` del brazo de vídeo, escritos por debajo de la aguja de `:232`.
  ['web-operations.test.ts', `${apiDir}web-operations.test.ts`, 5497, 402663], // FI: la historia de vídeo se abre y la negativa pasa a `storyContentUnsupported`. FJ: las dos pruebas de los temas del foro. La FK prueba la guarda tres veces. La FL, los cinco casos de Premium. La FM, los seis del regalo. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos.La FP une su import en el renglón de arriba. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
  ['web-cache.test.ts', `${apiDir}web-cache.test.ts`, 409, 27_445],
  ['web-documents.test.ts', `${apiDir}web-documents.test.ts`, 255, 15_307],
  ['web-report.test.ts', `${apiDir}web-report.test.ts`, 138, 7_290],
  ['web-invites.test.ts', `${apiDir}web-invites.test.ts`, 392, 27_483],
  ['web-contacts.test.ts', `${apiDir}web-contacts.test.ts`, 102, 5_234],
  ['web-media.test.ts', '../../../packages/telegram/src/web-media.test.ts', 358, 21_825], // FT: el trabajo ajeno añade dos pruebas al archivo: dieciocho bytes más. // PWA/WebView2 shared contract replaces removed desktop MTProto checks.
];

describe('ronda HH · los renglones y bytes que viajan', () => {
  it('ningún archivo cambió de renglón: HH escribe encima', () => {
    for (const [nombre, ruta, renglones, peso] of [...MEDIDAS, ...PRUEBAS]) {
      expect(texto(ruta).split('\n').length - 1, `${nombre} cambió de renglón`).toBe(renglones);
      expect(bytes(ruta), `${nombre} pesa lo que midió HH`).toBe(peso);
    }
  });

  it('las llamadas a la marca, contadas archivo por archivo', () => {
    const cuentas: [string, number][] = [
      ['regalos', 10], ['teclado', 7], ['extras', 2], ['operaciones', 7], ['miembros', 1], // FJ: `forumTopicsDto` recorta el último mensaje a ciento veinte, y es la llamada sexta. La FL recorta el estado de Premium a seiscientos: la séptima.
      ['cache', 1], ['documentos', 1], ['informes', 1], ['contactos', 2], ['catalogo', 1],
      ['negocio', 0], ['seguridad', 0], ['invitaciones', 0], ['medios', 0],
    ];
    for (const [nombre, llamadas] of cuentas) {
      expect(veces(modulos[nombre].join('\n'), 'recorta('), `${nombre} llama a la marca ${llamadas} veces`).toBe(llamadas);
    }
  });
});

describe('ronda HH · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda HH web'), indiceDe(validacion, '### Despliegue de la ronda HH', 0, 'cierre'));
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda HH'), indiceDe(validacion, '### Despliegue de la ronda GG', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda HH web ·'), 'la ficha de la ronda').toBe(1);
    expect(cuenta(validacion, '### Despliegue de la ronda HH ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Ronda HH web · lo que se lee sale con el punto del puente · 28 de noviembre de 2026');
    expect(validacion.indexOf('### Ronda GG web')).toBeLessThan(validacion.indexOf('### Ronda HH web'));
    expect(validacion.indexOf('### Ronda HH web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda HH'));
    expect(validacion.indexOf('### Despliegue de la ronda HH')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda GG'));
    expect(capas).toContain('lo que se lee sale con punto (ronda HH)');
    expect(capas).toContain('Antes de HH, el bloque más reciente');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha de la ronda dice qué se marcó y qué se dejó mudo', () => {
    for (const aguja of ['**46** renglones', 'catorce archivos', '`NativeSnapshot.java:552`', '`recorta`', '`InviteLinks.java:44`', 'GiftsPolicy.java:158', '`web-text.ts:59`']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('next_offset');
  });

  it('la ficha del viaje mide los catorce archivos que subieron', () => {
    expect(viaje).toContain('pre-deploy-HH-');
    expect(viaje).toContain('{"files":67,"differences":[]}');
    expect(viaje).toContain('**67** barridos');
    expect(viaje).toContain('las sesiones web caen con el reinicio');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14');
    expect(viaje).toContain('Nada contra una cuenta real');
    for (const [nombre, _ruta, renglones, peso, ficha] of MEDIDAS) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      expect(viaje.slice(i, indiceDe(viaje, '—', i, 'cierre')), `${nombre} medido`).toContain(`**${ficha ?? `${renglones}/${peso}`}**`);
    }
  });
});
