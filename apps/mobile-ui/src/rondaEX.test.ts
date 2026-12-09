import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EX: las líneas de servicio de Android (`ServiceMessages.java`) bajan por fin a la web.
 *
 * **Qué faltaba.** `NativeSnapshot.java:165` escribe la ficha de servicio en la fila y `App.tsx:1289` la pinta
 * como pastilla en lugar de burbuja; el contrato del visitante declaraba `Message.service` desde hacía rondas
 * (`contract.ts:160-161`) y `ServiceMessage.tsx` ya sabía dibujar las veintitrés clases con su icono. Pero el
 * gateway no proyectaba esa clave nunca: las ochenta y tres acciones que Telegram manda como contenido de
 * servicio salían en la lista con el paraguas «Mensaje de servicio de Telegram.» y en la conversación, cuando
 * el mensaje tenía frase, con la del propio `extractContent`. Así que ni el «Ana añadió a Bruno», ni el
 * «Pago completado · 10.5 EUR», ni la pastilla de llamada perdida existían en la web.
 *
 * **Qué se prueba aquí.** El catálogo, leído del renglón del puente y comparado descriptor por descriptor con la
 * tabla del módulo nuevo; la ficha (`dto:34-45`) contra las claves que el gateway autoriza; la prioridad del
 * `caption` de Android y su fila en crudo; los números de los formateadores (700, tres nombres, `Math.max(0, …)`,
 * `<=0`) sacados de su renglón java en lugar de transcritos; las tres adaptaciones que el puente no puede
 * copiar tal cual; y que la fila lleve la pastilla bajo `web.service` sin que el puente del estado la nombre.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';

const puente = texto(`${javaDir}ServiceMessages.java`).split('\n');
const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const modulo = texto('../../api/src/telegram/web-service.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const contrato = texto('./contract.ts').split('\n');
const pantalla = texto('./App.tsx').split('\n');
const pastilla = texto('./ServiceMessage.tsx').split('\n');
const pruebas = texto('../../api/src/telegram/web-service.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Los descriptores de `isService:26`, en el orden en que el puente los enumera. */
function tiposJava(): string[] {
  const hoja = linea(puente, 26, 'return c!=null&&(');
  return [...hoja.matchAll(/instanceof TdApi\.(Message\w+)/g)].map(m => `message${m[1]!.slice('Message'.length)}`)
    .map(nombre => nombre[0].toLowerCase() + nombre.slice(1));
}
/** La tabla del gateway, leída de su declaración. */
function tiposWeb(): string[] {
  const desde = modulo.findIndex(fila => fila.startsWith('export const SERVICE_TYPES')) + 1;
  const hasta = modulo.findIndex((fila, i) => i >= desde && fila === '];');
  return [...tramo(modulo, desde, hasta).matchAll(/'([a-zA-Z]+)'/g)].map(m => m[1]);
}
/** Las clases que el puente sabe pintar, leídas de su `const icons`. */
function iconos(): string[] {
  const hoja = linea(pastilla, 6, 'const icons:Record<string,typeof Info>={').match(/\{(.+)\}/)?.[1] ?? '';
  return [...hoja.matchAll(/([a-zA-Z]+):/g)].map(m => m[1]);
}
/** Las clases que el módulo emite, leídas de sus llamadas a `note(…)` e `id(…)`. */
function clasesWeb(): string[] {
  const desde = modulo.findIndex(fila => fila.startsWith('function info(')) + 1;
  const hasta = modulo.findIndex(fila => fila.startsWith('export function participants'));
  return [...new Set([...tramo(modulo, desde, hasta).matchAll(/(?:note|id)\('([a-z]+)'/g)].map(m => m[1]))];
}

describe('el catálogo de Android', () => {
  it('vive en un solo renglón del puente', () => {
    linea(puente, 25, 'static boolean isService(TdApi.MessageContent c){');
    expect(tiposJava()).toHaveLength(86);
    // Ochenta y tres `instanceof` y ochenta y tres descriptores: ninguno se añade ni se cae.
    expect(linea(puente, 26, 'c!=null&&(').match(/instanceof/g)).toHaveLength(86);
  });

  it('el gateway lista exactamente los mismos descriptores, en el mismo orden', () => {
    expect(tiposWeb()).toEqual(tiposJava());
  });

  it('cada descriptor tiene su rama dentro de `info`', () => {
    const desde = modulo.findIndex(fila => fila.startsWith('function info(')) + 1;
    const hasta = modulo.findIndex(fila => fila.startsWith('export function participants'));
    const cuerpo = tramo(modulo, desde, hasta);
    for (const tipo of tiposWeb()) {
      expect(cuerpo, `el gateway no tiene rama para ${tipo}`).toContain(`c._ === '${tipo}'`);
    }
    expect([...cuerpo.matchAll(/c\._ === '(message\w+)'/g)]).toHaveLength(86);
  });

  it('la tabla de clases y frases está también en las pruebas unitarias', () => {
    expect(pruebas).toContain('reconoce los ochenta y seis descriptores de Android, en su orden');
    for (const tipo of ['messageChatSetMessageAutoDeleteTime', 'messageGiveawayCompleted', 'messageTonWalletTransfer']) {
      expect(pruebas).toContain(tipo);
    }
  });

  it('lo que el puente no considera servicio no tiene descriptor', () => {
    const hoja = modulo.join('\n');
    for (const tipo of ['messageText', 'messagePhoto', 'messageDocument', 'messageUnsupported', 'messageGift']) {
      expect(tiposJava(), `el puente sí considera ${tipo} línea de servicio`).not.toContain(tipo);
      expect(tiposWeb()).not.toContain(tipo);
    }
    expect(hoja).toContain("if (!c || typeof c._ !== 'string' || !SERVICE_TYPES.includes(c._)) return undefined;");
  });
});

describe('la ficha que Android pone bajo `service`', () => {
  it('nace del mismo `info` y recorta el texto a setecientos', () => {
    linea(puente, 34, 'static JSONObject dto(TdApi.Message message,NativeSnapshot snapshot){');
    linea(puente, 36, 'if(info==null)return null;');
    expect(linea(puente, 38, 'NativeSnapshot.limit(info.text,')).toContain('limit(info.text,700)');
    linea(modulo, 403, 'recorta(note.text, 700)');
    // El recorte con elipsis es el del puente (`NativeSnapshot.java:552`), no el de `tdlib.ts`, que corta sin puntos.
    linea(ficha, 552, 'text.substring(0,size)+"…"');
    expect(tramo(estado, 320, 332)).toContain('export interface WebServiceInfo {');
  });

  it('viaja con las ocho claves del puente y ninguna más', () => {
    const bruto = (at: number) => linea(puente, at, 'for(String key:new String[]{').match(/new String\[\]\{([^}]+)\}/)?.[1] ?? '';
    const java = [...`${bruto(39)},${bruto(40)}`.matchAll(/"([a-zA-Z]+)"/g)].map(m => m[1]);
    expect(java).toEqual(['messageId', 'currency', 'amount', 'date', 'duration', 'count', 'chatId', 'userId']);
    // Las cuatro cifras van en un `for` y los dos identificadores en otro, igual que en el puente.
    linea(modulo, 422, "'amount', 'date', 'duration', 'count'");
    linea(modulo, 423, "'chatId', 'userId'");
    linea(modulo, 420, 'cifra.messageId !== undefined');
    linea(modulo, 421, 'cifra.currency !== undefined');
    // `Info.put:22` calla los nulos y `Info.id:21` solo escribe el identificador cuando existe.
    linea(puente, 21, 'Info id(long value){if(value>0)');
    linea(puente, 22, 'Info put(String key,Object value){if(value!=null)');
    const cuerpo = tramo(modulo, 419, 423);
    const enListas = [...cuerpo.matchAll(/for \(const key of \[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]));
    const directas = [...cuerpo.matchAll(/if \(cifra\.(\w+) !== undefined\)/g)].map(m => m[1]);
    expect([...enListas, ...directas].sort()).toEqual([...java].sort());
  });

  it('la foto sale de las dos ramas que traen `ChatPhoto`', () => {
    linea(puente, 41, 'TdApi.ChatPhoto photo=content instanceof TdApi.MessageChatChangePhoto');
    linea(puente, 41, 'TdApi.MessageSuggestProfilePhoto');
    linea(puente, 42, 'Foto del chat');
    linea(modulo, 408, "photoMedia(note.photo, 'Foto del chat')");
    linea(modulo, 167, "if (c._ === 'messageChatChangePhoto') return { ...note('photo', 'Se cambió la foto del chat'), photo: c.photo }");
    linea(modulo, 230, "if (c._ === 'messageSuggestProfilePhoto') return { ...note('photo', 'Se sugirió una foto de perfil'), photo: c.photo }");
    // Ninguna otra rama ofrece foto, así que `serviceInfo` solo la escribe en esas dos.
    expect([...modulo.join('\n').matchAll(/photo: c\.\w+/g)]).toHaveLength(2);
  });

  it('la pantalla pinta la pastilla en lugar de la burbuja', () => {
    expect(linea(pantalla, 1289, 'message.service?<ServiceMessage')).toContain('jump={message.service.messageId?()=>openSearchResult');
    linea(contrato, 160, 'export interface ServiceInfo { kind:string; text:string; photo?:Media;');
    linea(contrato, 161, 'export interface Message { service?:ServiceInfo }');
    expect(iconos()).toHaveLength(23);
    const pinta = iconos();
    const sinIcono = clasesWeb().filter(kind => !pinta.includes(kind));
    expect(sinIcono).toEqual(['widget', 'profile', 'system']);
    for (const kind of clasesWeb()) if (!pinta.includes(kind)) linea(pastilla, 11, 'icons[service.kind]??Info');
    expect(clasesWeb().sort()).toEqual([...new Set(iconos().concat(sinIcono))].sort());
  });
});

describe('la prioridad del caption, leída del puente', () => {
  it('el temporal va primero y la línea de servicio, después', () => {
    linea(ficha, 482, 'if(message.selfDestructType!=null||message.ephemeralContent!=null)return "Contenido temporal · ábrelo en Telegram oficial"');
    linea(ficha, 483, 'String service=ServiceMessages.text(message,session);if(service!=null)return service;');
    linea(ficha, 486, 'if(formatted!=null&&formatted.text!=null');
    linea(ficha, 487, 'if(content instanceof TdApi.MessageGift)return "Regalo de Telegram"');
    linea(ficha, 489, 'if(content instanceof TdApi.MessagePoll){');
  });

  it('la fila lleva la frase en crudo y la ficha aparte', () => {
    expect(linea(ficha, 145, '"text",caption(message)')).toContain('put("id",String.valueOf(message.id))');
    linea(ficha, 165, 'JSONObject service=ServiceMessages.dto(message,this);if(service!=null)data.put("service",service);');
    // Por eso el texto de la fila no está recortado a 700: lo que recorta es la ficha (`dto:38`).
    expect(linea(ficha, 145, '"text",caption(message)')).not.toContain('limit(caption(message)');
  });

  it('el gateway respeta ese orden en la fila', () => {
    // La firma de la proyección lleva el resolvedor de servicios y, desde la ronda FA, el de procedencia.
    expect(linea(mapa, 290, 'export function mapTdMessage(message')).toMatch(/names\?: ServiceNames.*\): LiveMessage/);
    expect(linea(mapa, 332, 'const service = temporal ? undefined : serviceInfo(message, accountId, names)')).toContain('const dicho = service ? serviceText(message');
    linea(mapa, 341, 'text: dicho ?? content.text,');
    linea(mapa, 345, "kind: service ? 'service' as const : content.kind");
    linea(mapa, 345, '...(service ? { service } : {})');
    // La clave viaja dentro de `web`, así que el puente del estado no tiene que saber que existe.
    linea(estado, 129, 'service?: WebServiceInfo');
    expect(tramo(estado, 235, 245)).toContain('...message.web');
  });

  it('la previsualización del chat también manda la línea de servicio', () => {
    linea(ficha, 480, 'static String contentCaption(TdApi.MessageContent content){TdApi.Message message=new TdApi.Message();message.content=content;return TdSession.text(message,null);}');
    expect(linea(mapa, 408, 'serviceText(last, accountId, lookup.senderName) || extractContent(last.content).text')).toContain('NativeSnapshot.java:483');
    linea(mapa, 193, 'const linea = serviceCaption(content)');
    linea(mapa, 21, "import { serviceCaption, serviceInfo, serviceText, type ServiceNames } from './web-service'");
  });

  it('los cinco brazos que el catálogo no pisa siguen declarados en el `switch`', () => {
    // `extractContent` consulta el catálogo en su `default`, así que estos cinco conservan la frase que la web
    // usaba antes de EX; la fila y la previsualización sí llevan ya la de Android.
    for (const at of [187, 188, 189, 190, 191]) {
      expect(mapa[at - 1], `el renglón ${at} desapareció del switch`).toMatch(/case 'message(Call|Expired\w+)': return \{ text:/);
    }
    expect(pruebas).toContain('los cinco brazos que el catálogo no pisa siguen diciendo lo de antes');
  });
});

describe('los formateadores, con los números de su renglón', () => {
  it('la duración se parte como la parte el puente', () => {
    linea(puente, 186, 'static String duration(int seconds){');
    linea(puente, 187, 'int total=Math.max(0,seconds)');
    linea(puente, 188, 'return hours+" h "+minutes+" min"');
    linea(puente, 189, 'return minutes+" min "+secs+" s"');
    linea(modulo, 73, 'Math.max(0, num(seconds))');
    linea(modulo, 77, ' h ${minutes} min');
    linea(modulo, 78, ' min ${secs} s');
  });

  it('la hora corta es día, mes abreviado y hora de dos dígitos', () => {
    const java = linea(puente, 192, 'private static String date(int timestamp){return timestamp<=0?"":new SimpleDateFormat("d MMM, HH:mm"');
    expect(java).toContain('new Locale("es","ES")');
    expect(java).toContain('timestamp*1000L');
    linea(modulo, 85, 'if (at <= 0) return');
    linea(modulo, 89, '${local.getDate()} ${MESES[local.getMonth()]}, ');
    // Node escribe «5 de mar» con ese patrón, así que la tabla de meses va a mano y sale con su punto.
    const tabla = linea(modulo, 82, "const MESES = [").match(/\[([^\]]+)\]/)?.[1] ?? '';
    expect([...tabla.matchAll(/'([^']+)'/g)].map(m => m[1])).toEqual(['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.']);
  });

  it('el dinero divide por cien y las estrellas no', () => {
    linea(puente, 193, 'private static String money(String currency,long amount){');
    linea(puente, 196, 'return (amount/100.0)+" "+code;');
    linea(puente, 198, 'return count+" ⭐";');
    linea(modulo, 95, 'double(num(amount) / 100)');
    linea(modulo, 71, '${value}.0'); // `Double.toString` deja el punto en los enteros.
    linea(modulo, 91, ' ⭐');
  });

  it('tres nombres como mucho, y puntos suspensivos con lo que sobra', () => {
    linea(puente, 170, 'static String participantList(String[] names){');
    linea(puente, 172, 'int shown=Math.min(3,names.length)');
    linea(puente, 176, 'joined+"…"');
    linea(modulo, 381, 'Math.min(3, names.length)');
    linea(modulo, 385, '${joined}');
    // `names:149-157`, en cambio, sí cifra los que quedan fuera: allí la lista es el censo de los añadidos.
    linea(puente, 154, '" y "+(total-values.size())+" más"');
    expect(modulo.join('\n')).toContain('y ${total - values.length} más');
  });

  it('los rellenos de sesión nula son los del puente', () => {
    linea(puente, 145, 'return session==null?"Alguien"');
    linea(puente, 146, 'return session==null?"un usuario"');
    linea(puente, 150, '"un miembro"');
    linea(puente, 140, 'return message!=null&&message.isOutgoing&&other==0;');
    const hoja = modulo.join('\n');
    for (const relleno of ["'Alguien'", "'un usuario'", "'un miembro'"]) expect(hoja).toContain(relleno);
    linea(modulo, 105, '!SERVICE_TYPES.includes(c._)');
  });
});

describe('las tres adaptaciones que el puente no puede copiar', () => {
  it('el descriptor se lee en JSON, no con `instanceof`', () => {
    // El puente prueba clases de Java; el gateway lee el descriptore `_` del JSON que devuelve TDLib.
    const codigo = modulo.filter(fila => !/^\s*(\/\/|\/?\*)/.test(fila)).join('\n');
    expect(codigo).not.toContain('instanceof');
    expect(codigo).toContain("if (c._ === 'messageChatAddMembers')");
    linea(modulo, 103, 'function info(message: TdValue, meId: string, names?: ServiceNames)');
  });

  it('los nombres llegan por un resolvedor, porque la web no tiene sesión que consultar', () => {
    linea(modulo, 47, 'export type ServiceNames = (sender: TdValue) => string;');
    // El puente saca el nombre de su `TdSession`; el gateway lo pide por el camino que ya usaba `senderName`.
    const sesion = texto(`${javaDir}TdSession.java`).split('\n');
    linea(sesion, 1310, 'String senderName(TdApi.MessageSender sender)');
    linea(mapa, 408, 'lookup.senderName');
    linea(mapa, 1718, 'private chatSenderName(sender: TdObject): string');
    const sitios = mapa.map((fila, i) => [fila, i + 1] as const).filter(([fila]) => fila.includes('mapTdMessage(') && !fila.startsWith('export function'));
    expect(sitios).toHaveLength(7);
    for (const [fila, at] of sitios) {
      expect(fila, `el renglón ${at} dejó de pasar el resolvedor`).toContain('(sender: TdObject) => this.chatSenderName(sender)');
    }
  });

  it('la llamada sale de la cuenta propia, que la web siempre conoce', () => {
    // `isSelfUser:139-143` compara contra `session.selfId`; aquí entra el identificador como argumento.
    linea(modulo, 103, 'meId: string');
    linea(modulo, 106, 'const outgoing = message.is_outgoing === true;');
    expect(pruebas).toContain('degrada los nombres a los rellenos de Android sin sesión');
  });
});

describe('ronda EX · las fichas', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda EX'), indiceDe(validacion, '### Despliegue de la ronda EW', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda EX web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda EX web · la línea de servicio de Telegram, bajada a la fila · 28 de noviembre de 2026');
    expect(cuenta(validacion, '### Despliegue de la ronda EX ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Despliegue de la ronda EX · los ochenta y tres mensajes de sistema, subidos al gateway · 28 de noviembre de 2026');
    // Las secciones fechadas: la ronda va detrás de la de EW y el viaje delante del de EW.
    expect(validacion.indexOf('### Ronda EW web')).toBeLessThan(validacion.indexOf('### Ronda EX web'));
    expect(validacion.indexOf('### Despliegue de la ronda EX')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EW'));
    expect(validacion.indexOf('### Ronda EX web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EX'));
    expect(capas).toContain('la línea con la que Android nombra sus **83** mensajes de sistema (ronda EX)');
    expect(capas).toContain('Antes de EX, la ronda EW baja a la fila del mensaje');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(plan).toContain('EX baja a la fila del chat la línea con la que Android nombra sus **83** mensajes de sistema.');
  });

  it('la ficha del viaje mide los tres archivos que subieron', () => {
    const bloques: [string, string, number, number][] = [
      ['apps/api/src/telegram/web-service.ts', '../../api/src/telegram/web-service.ts', 421, 30_571],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 146_385],
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 24_669],
    ];
    for (const [nombre, ruta, renglones, bytes] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramo = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramo, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramo, `${nombre} medido en bytes`).toContain(`**${numero(bytes)}**`);
      expect(tramo, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${bytes}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      expect(readFileSync(new URL(ruta, import.meta.url)).length, `${nombre} conserva sus bytes`).toBeGreaterThanOrEqual(bytes);
    }
  });

  it('la ficha del viaje dice lo que no subió y por qué', () => {
    expect(viaje).toContain('{"files":57,"differences":[]}');
    expect(viaje).toContain('pre-deploy-EX-20261128-044941.zip');
    expect(viaje).toContain('**635.748**');
    expect(viaje).toContain('6678e38ea0cdb965f6fcf263d1315c9876863edce65911d353442d6eea618e33');
    // Nada del paquete cambió: la pestaña sigue montada sobre el bloque que publicaron ER, ES, ET, EU, EV y EW.
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('cero retrabajo');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('mismo nombre y el mismo hash que publicaron ER, ES, ET, EU, EV y EW');
  });
});
