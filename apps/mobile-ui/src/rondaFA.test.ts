import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda FA: la chapa de procedencia de un reenvío baja por fin al gateway.
 *
 * **Qué faltaba.** `ForwardOrigin.java` proyecta el `MessageForwardInfo` de Telegram en cuatro ramas y
 * `NativeSnapshot.java:228` la baja a la fila dentro de su `if(!temporary)`. Del lado web los dos extremos estaban
 * escritos —`contract.ts:174` declara las siete claves, `App.tsx:104-109` arma la chapa y `:1276` la monta,
 * `messageProvenance.ts:9-13` decide cuándo se navega— pero el medio no existía: `tdlib.ts` nunca leía
 * `forward_info` y `web-state.ts` no declaraba la clave, así que la chapa solo pintaba en el índice simulado.
 *
 * **Qué se prueba aquí.** Las cuatro ramas leídas de su renglón (`project:22-42`), los dos recortes
 * (`text:51-53` en **120**, `signature:47-49` en **80**), el resolvedor de nombres de
 * `NativeSnapshot.forwardNames:133-142`, el viaje por la fila (`:314` → `:345` → `web-state.ts:129`), lo que la
 * pantalla hace con ella y lo que la web no copia: el puente resuelve contra su `session` y aquí el resolvedor es una
 * clausura sobre dos mapas, sin una sola llamada a Telegram.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const chapa = texto(`${javaDir}ForwardOrigin.java`).split('\n');
const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const modulo = texto('../../api/src/telegram/web-forward.ts').split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const contrato = texto('../../mobile-ui/src/contract.ts').split('\n');
const aplicacion = texto('./App.tsx').split('\n');
const procedencia = texto('./messageProvenance.ts').split('\n');
const indice = texto('./preview.ts').split('\n');
const pruebas = texto('../../api/src/telegram/web-forward.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

describe('las cuatro ramas del puente, leídas de su renglón', () => {
  it('los nombres salen del cache y nunca de Telegram', () => {
    expect(tramo(chapa, 6, 9)).toContain('must never make a new request to Telegram');
    linea(chapa, 11, 'interface Names {');
    linea(chapa, 12, 'String user(long id);');
    linea(chapa, 13, 'String chat(long id);');
    linea(chapa, 19, 'if (info == null || info.origin == null || names == null) return null;');
    linea(modulo, 16, 'user(id: string): string | undefined; chat(id: string): string | undefined');
    linea(modulo, 52, 'if (!info || !origin || !names) return undefined;');
    // El módulo espeja esa promesa: ni una llamada, ni un await, ni una red.
    const fuente = modulo.join('\n');
    for (const aguja of ['invoke(', 'await ', 'fetch(', 'sendRequest']) {
      expect(fuente, `la chapa no pregunta a Telegram (${aguja})`).not.toContain(aguja);
    }
  });

  it('el usuario conocido lleva su nombre y su id en texto', () => {
    linea(chapa, 22, 'if (origin instanceof TdApi.MessageOriginUser) {');
    linea(chapa, 23, 'long id = ((TdApi.MessageOriginUser) origin).senderUserId;');
    linea(chapa, 24, 'if (id == 0) return null;');
    expect(linea(chapa, 25, 'data.put("kind", "user")')).toContain('Long.toString(id)');
    linea(modulo, 54, "if (origin._ === 'messageOriginUser') {");
    linea(modulo, 55, "const autor = idText(origin.sender_user_id);");
    linea(modulo, 56, 'if (!presente(autor)) return undefined;');
    expect(linea(modulo, 57, "data.kind = 'user';")).toContain("'un usuario'");
  });

  it('el oculto copia solo el nombre que Telegram dejó mostrar', () => {
    expect(linea(chapa, 27, '// Telegram already hid this author on purpose')).toContain('only the name it chose to show is copied');
    linea(chapa, 28, 'String value = ((TdApi.MessageOriginHiddenUser) origin).senderName;');
    linea(chapa, 29, 'data.put("kind", "hidden").put("name", text(value, "un usuario anónimo"));');
    linea(modulo, 59, '// `:26-29`: Telegram ya ocultó a esa persona a propósito');
    expect(linea(modulo, 60, "data.kind = 'hidden';")).toContain("'un usuario anónimo'");
    expect(tramo(modulo, 58, 61)).not.toContain('names.user'); // sin id no hay a quién preguntar
  });

  it('la conversación y el canal: su título, su firma y el mensaje original', () => {
    expect(linea(chapa, 32, 'data.put("kind", "chat")')).toContain('"una conversación"');
    linea(chapa, 33, 'if (source.senderChatId != 0) data.put("chatId", Long.toString(source.senderChatId));');
    linea(chapa, 34, 'signature(data, source.authorSignature);');
    expect(linea(chapa, 37, 'data.put("kind", "channel")')).toContain('"un canal"');
    linea(chapa, 38, 'if (source.chatId != 0) data.put("chatId", Long.toString(source.chatId));');
    linea(chapa, 39, '// Only a channel post has an addressable original message; a chat or a user never does.');
    linea(chapa, 40, 'if (source.chatId != 0 && source.messageId != 0) data.put("messageId", Long.toString(source.messageId));');
    linea(chapa, 42, '} else return null;');
    linea(modulo, 63, "data.kind = 'chat'; data.name = texto(presente(fuente) ? names.chat(fuente) : undefined, 'una conversación');");
    linea(modulo, 64, 'if (presente(fuente)) data.chatId = fuente;');
    linea(modulo, 68, "data.kind = 'channel'; data.name = texto(presente(fuente) ? names.chat(fuente) : undefined, 'un canal');");
    linea(modulo, 71, 'if (presente(fuente) && presente(post)) data.messageId = post;');
    expect(tramo(modulo, 61, 66)).not.toContain('data.messageId'); // la rama de chat no directiona nada
    linea(modulo, 73, '} else return undefined;');
    expect(tramo(chapa, 30, 34) + tramo(chapa, 35, 41)).toContain('senderChatId');
  });
});

describe('los dos recortes y la fecha del reenvío', () => {
  it('el nombre se recorta en 120 y la firma en 80', () => {
    linea(chapa, 52, 'return value == null || value.isBlank() ? fallback : limit(value.trim(), 120);');
    linea(chapa, 48, 'if (value != null && !value.isBlank()) data.put("signature", limit(value.trim(), 80));');
    linea(chapa, 56, 'return value.length() <= maximum ? value : value.substring(0, maximum);');
    linea(modulo, 22, 'const NOMBRE = 120;');
    linea(modulo, 24, 'const FIRMA = 80;');
    linea(modulo, 35, 'return limpio === \'\' ? reserva : limpio.slice(0, NOMBRE);');
    expect(linea(modulo, 41, 'if (limpio !== \'\') data.signature = limpio.slice(0, FIRMA);')).toContain('FIRMA');
    // Las dos reservas de Android son literales y viajan iguales.
    for (const reserva of ['un usuario', 'un usuario anónimo', 'una conversación', 'un canal']) {
      expect(tramo(chapa, 22, 42), `la reserva «${reserva}» está en el puente`).toContain(`"${reserva}"`);
      expect(modulo.join('\n'), `la reserva «${reserva}» está en el gateway`).toContain(`'${reserva}'`);
    }
  });

  it('la fecha es la del reenvío, no la del envío', () => {
    linea(chapa, 43, 'if (info.date > 0) data.put("date", info.date);');
    linea(esquema, 54075, 'public int date;');
    linea(modulo, 74, 'const date = Number(info.date) || 0;');
    expect(linea(modulo, 75, 'if (date > 0) data.date = date;')).toContain('TdApi.java:54075');
    expect(tramo(modulo, 50, 77)).not.toContain('send_date');
  });
});

describe('el resolvedor, traducido de NativeSnapshot', () => {
  it('los dos mapas de la sesión, sin pregunta nueva', () => {
    linea(ficha, 133, 'private ForwardOrigin.Names forwardNames(){');
    linea(ficha, 136, 'TdApi.User value=session.user(id);if(value==null)return null;');
    linea(ficha, 137, 'String name=((value.firstName==null?"":value.firstName)+" "+(value.lastName==null?"":value.lastName)).trim();');
    linea(ficha, 138, 'return name.isEmpty()?null:name;');
    expect(linea(ficha, 140, 'public String chat(long id)')).toContain('session.chat(id)');
    expect(linea(ficha, 140, 'value.title.isBlank()?null:value.title')).toContain('isBlank');
    linea(modulo, 85, 'export function forwardNames(users: Map<string, TdValue>, chats: Map<string, TdValue>): ForwardNames {');
    linea(modulo, 89, 'const nombre = `${typeof value?.first_name === \'string\' ? value.first_name : \'\'} ${typeof value?.last_name === \'string\' ? value.last_name : \'\'}`.trim();');
    linea(modulo, 90, "return nombre === '' ? undefined : nombre;");
    linea(modulo, 93, 'const titulo = chats.get(id)?.title;');
    linea(modulo, 94, "return typeof titulo === 'string' && titulo.trim() !== '' ? titulo : undefined;");
  });

  it('el nombre del chat no se recorta aquí: lo recorta text:51-53', () => {
    expect(tramo(modulo, 92, 95)).not.toContain('slice');
    expect(tramo(ficha, 133, 142)).toContain('value.title.isBlank()?null:value.title;');
  });
});

describe('de la fila a la pantalla', () => {
  it('el puente la escribe si la fila no es temporal', () => {
    expect(linea(ficha, 228, 'if(!temporary&&message.forwardInfo!=null)')).toContain('ForwardOrigin.project(message.forwardInfo,forwardNames())');
    expect(linea(ficha, 228, 'data.put("forward",forward)')).toBeTruthy();
    linea(esquema, 47931, '@Nullable public MessageForwardInfo forwardInfo;');
    expect(linea(mapa, 21, "import { forwardNames, forwardOrigin, type ForwardNames } from './web-forward';")).toContain('ronda FA');
    expect(linea(mapa, 290, 'export function mapTdMessage(message')).toContain('origin?: ForwardNames');
    linea(mapa, 314, 'const forward = temporal ? undefined : forwardOrigin(message.forward_info, origin);');
    linea(mapa, 345, '...(forward ? { forward } : {})');
    linea(estado, 129, "forward?: { kind: 'user' | 'hidden' | 'chat' | 'channel'");
    expect(estado[128]).toContain('userId?: string; chatId?: string; messageId?: string');
    expect(tramo(estado, 233, 240)).toContain('...message.web');
  });

  it('las siete llamadas del gateway pasan el resolvedor', () => {
    const fuente = mapa.join('\n');
    expect(cuenta(fuente, 'forwardNames(this.users, this.chats))')).toBe(7);
    for (const at of [1066, 1628, 1649, 1858, 1888, 2172, 2219]) linea(mapa, at, 'forwardNames(this.users, this.chats))');
    expect(cuenta(fuente, 'mapTdMessage(')).toBe(8); // una declaración y siete llamadas
    expect(cuenta(fuente, 'message.forward_info')).toBe(1); // la lee una sola vez, en la guarda de la fila
  });

  it('la pantalla la monta, la nombra y solo navega lo directionable', () => {
    linea(contrato, 174, "kind:'user'|'hidden'|'chat'|'channel'");
    expect(linea(contrato, 174, 'signature?:string')).toContain('userId?:string');
    linea(contrato, 178, 'export interface Message { forward?:ForwardOrigin');
    linea(procedencia, 9, 'export function forwardTarget(origin:ForwardOrigin):JumpTarget|undefined {');
    linea(procedencia, 10, "if (!origin.chatId || origin.chatId === '0') return undefined;");
    linea(procedencia, 11, "const messageId = origin.messageId && origin.messageId !== '0' ? origin.messageId : undefined;");
    expect(linea(procedencia, 15, 'export function forwardLabel(origin:ForwardOrigin):string {')).toBeTruthy();
    expect(linea(procedencia, 18, 'Reenviado de ${name}')).toContain('signature');
    expect(linea(aplicacion, 104, 'function ForwardOriginTag({origin,open}')).toContain('JumpTarget');
    linea(aplicacion, 105, 'const target=forwardTarget(origin);');
    linea(aplicacion, 106, 'forwardLabel(origin)');
    expect(linea(aplicacion, 108, 'forward-origin is-navigable')).toContain('Abrir el mensaje original');
    expect(linea(aplicacion, 1289, 'ForwardOriginTag')).toBeTruthy();
    expect(linea(indice, 457, "forward: copy || message.outgoing ? undefined : { kind: 'user' as const")).toBeTruthy();
  });
});

describe('el esquema de TDLib, por su renglón', () => {
  it('el reenvío trae su origen y su fecha', () => {
    linea(esquema, 54067, 'class MessageForwardInfo extends Object {');
    linea(esquema, 54071, 'public MessageOrigin origin;');
    linea(esquema, 54075, 'public int date;');
  });

  it('los cuatro orígenes y sus cinco campos', () => {
    linea(esquema, 54377, 'class MessageOriginUser extends MessageOrigin {');
    linea(esquema, 54381, 'public long senderUserId;');
    linea(esquema, 54415, 'class MessageOriginHiddenUser extends MessageOrigin {');
    linea(esquema, 54419, 'public String senderName;');
    linea(esquema, 54453, 'class MessageOriginChat extends MessageOrigin {');
    linea(esquema, 54457, 'public long senderChatId;');
    linea(esquema, 54461, 'public String authorSignature;');
    linea(esquema, 54497, 'class MessageOriginChannel extends MessageOrigin {');
    linea(esquema, 54501, 'public long chatId;');
    linea(esquema, 54505, 'public long messageId;');
    linea(esquema, 54509, 'public String authorSignature;');
    // El puente de JSON de TDLib escribe los campos en snake_case y el constructor en minúscula.
    for (const nombre of ['sender_user_id', 'sender_name', 'sender_chat_id', 'author_signature']) {
      expect(modulo.join('\n'), `el módulo lee ${nombre}`).toContain(nombre);
    }
  });
});

describe('ronda FA · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    const medidas: [string, string, number, number][] = [
      ['apps/api/src/telegram/web-forward.ts', '../../api/src/telegram/web-forward.ts', 97, 5_958],
      ['apps/api/src/telegram/web-forward.test.ts', '../../api/src/telegram/web-forward.test.ts', 134, 8_795],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2_393, 155_757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 27_305], // FR: la FR declara los huecos junto a `notifications`: 291 bytes y ni un renglón.
    ];
    for (const [nombre, ruta, renglones, peso] of medidas) {
      expect(texto(ruta).split('\n').length - 1, `${nombre} en renglones`).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(5_958)).toBe('5.958');
    expect(numero(151_580)).toBe('151.580');
    expect(numero(27_014)).toBe('27.014');
  });

  it('las seis claves de la fila que FA dejó pendientes ya bajan al gateway', () => {
    const interfaz = tramo(estado, 100, 130);
    const emision = linea(mapa, 345, '...(thread ? { thread } : {})');
    // De las cuatro que quedaron listas después de FA, la FC se llevó `albumId`, la FD `paidMedia` y la FE `gift` e `invoice`.
    for (const aguja of ['...(gift ? { gift } : {})', '...(invoice ? { invoice } : {})']) {
      expect(emision, `${aguja} ya viaja con la fila`).toContain(aguja);
    }
    expect(linea(estado, 129, 'gift?:')).toContain('NativeSnapshot.java:182');
    expect(linea(estado, 129, 'invoice?:')).toContain('NativeSnapshot.java:171');
    expect(emision).toContain('...(album ? { albumId: album } : {})');
    expect(interfaz).toContain('albumId?: string;');
    // `forward` ya no está en la lista: esta ronda la bajó.
    expect(interfaz).toContain('forward?:');
    expect(emision).toContain('...(forward ? { forward } : {})');
    expect(tramo(ficha, 143, 235)).toContain('data.put("forward",forward)');
    // `preview` salió con la FB: declarada, emitida y escrita por el puente en la misma fila de su `if(!temporary)`.
    expect(interfaz).toContain('preview?:');
    expect(emision).toContain('...(preview ? { preview } : {})');
    expect(tramo(ficha, 143, 235)).toContain('data.put("preview",card)');
  });

  it('la prueba de módulo existe y cubre las cuatro ramas', () => {
    expect(pruebas).toContain("describe('los cuatro orígenes que el puente nombra'");
    expect(pruebas).toContain("it('el nombre se corta en 120 sin punto suspensivo'");
    expect(pruebas).toContain("it('la firma se corta en 80 y una firma en blanco no escribe la clave'");
    expect(pruebas).toContain("expect(con.forward).toEqual({ kind: 'channel', name: 'El canal', chatId: '61', messageId: '777', signature: 'Ana', date: 1_690_000_000 });");
    expect(pruebas).toContain('expect(efimero.forward).toBeUndefined();');
    expect(cuenta(pruebas, 'forwardOrigin(')).toBeGreaterThanOrEqual(17);
  });
});

describe('ronda FA · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda FA web'), indiceDe(validacion, '### Despliegue de la ronda FA', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda FA web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda FA web · la chapa de procedencia de un reenvío, bajada al gateway · 28 de noviembre de 2026');
    expect(validacion.indexOf('### Ronda EZ web')).toBeLessThan(validacion.indexOf('### Ronda FA web'));
    expect(validacion.indexOf('### Ronda FA web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FA'));
    expect(validacion.indexOf('### Despliegue de la ronda FA')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EZ'));
    expect(capas).toContain('la chapa de procedencia de un reenvío (ronda FA)');
    expect(capas).toContain('Antes de FA, el bloque más reciente sube al gateway el hilo de comentarios');
    expect(capas).toContain('el hilo de comentarios de un post de canal (ronda EZ)');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    for (const aguja of ['**58** renglones y **2.986** bytes', '**29** renglones', '`contract.ts:174`', '`preview.ts:457`', 'no leía `forward_info`', '**97** renglones, **5.958** bytes', '`tdlib.ts:314`', '`web-state.ts:129`', 'las siete llamadas', '`forwardNames(this.users, this.chats)`']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**298 archivos / 6327 pruebas**', '**1733 en 57**', '**62 archivos / 1804 pruebas**', '**4418 en 222**', '**22** de `apps/mobile-ui/src/rondaFA.test.ts`', '**19 podridas · 4 huecos · 5 amb-pedidas**', '**5.496** citas en **323** archivos, **1.060** cuadran', '148.047 → 148.605', '24.852 → 25.195', 'RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    expect(ronda).toContain('**120**');
    expect(ronda).toContain('**80**');
    expect(ronda).toContain('«Reenviado de');
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('`albumId`, `paidMedia`, `gift`, `invoice` y `preview`');
  });
});

describe('ronda FA · el viaje', () => {
  const validacion = texto('../../../docs/validation.md');
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda FA'), indiceDe(validacion, '### Despliegue de la ronda EZ', 0, 'cierre'));

  it('la ficha del viaje mide los tres archivos que subieron', () => {
    expect(cuenta(validacion, '### Despliegue de la ronda FA ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Despliegue de la ronda FA · la chapa del reenvío, subida al gateway · 28 de noviembre de 2026');
    const bloques: [string, string, number, number, number?][] = [
      ['apps/api/src/telegram/web-forward.ts', '../../api/src/telegram/web-forward.ts', 97, 5_958],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2_362, 148_605, 155_757], // FR: el aviso oído y su publicación escriben encima de `:652`, `:1434` y `:2113`: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 25_195, 27_305],
    ];
    for (const [nombre, ruta, renglones, peso, despues] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramo_ = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramo_, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramo_, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramo_, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      if (despues) {
        // Los renglones que FB, FC y FD escribieron encima de las agujas de FA: el peso de FA queda en su ficha, el del
        // árbol es el de la última ronda, y la línea no se movió ni con una ni con la otra.
        expect(bytes(ruta), `${nombre} pesa lo que midió la ronda más reciente`).toBe(despues);
        expect(despues, `${nombre} creció sobre lo que subió con FA`).toBeGreaterThan(peso);
      } else {
        expect(bytes(ruta), `${nombre} conserva sus bytes`).toBe(peso);
      }
    }
  });

  it('la ficha del viaje dice qué había delante, dejado por EZ', () => {
    for (const aguja of ['**2362/148047**', '`32c08c451791e288209a84cbb9900004485115dec7bd26f4282340ea03c45db3`', '**326/24852**', '`484d8109ea92161750f2e1e6cdaec9ac099333acc9fb055755964d4ee6a8ecff`', '**no existía**']) {
      expect(viaje, `la ficha del viaje olvidó ${aguja}`).toContain(aguja);
    }
    // El peso de EZ sigue escrito en su propia ficha, y los dos archivos no coinciden ya con el árbol.
    expect(validacion.slice(indiceDe(validacion, '### Despliegue de la ronda EZ'), indiceDe(validacion, '### Despliegue de la ronda EY', 0, 'cierre'))).toContain('**2362/148047**');
  });

  it('la ficha del viaje dice lo que no subió y por qué', () => {
    expect(viaje).toContain('{"files":60,"differences":[]}');
    expect(viaje).toContain('pre-deploy-FA-20261128-061710.zip');
    expect(viaje).toContain('**650.360**');
    expect(viaje).toContain('77df21cf12d54b2808dcb548b1a0dce93fe6348724644a6d18515fca3a5169c9');
    // Nada del paquete cambió: la pestaña sigue montada sobre el bloque que publicaron ER a EZ.
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('828c068a4ee3293f45e6b83b59f3cb3efbe5dbbdc0aea760ac35e76ec759cf89');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('cero retrabajo');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('mismo nombre y el mismo hash que publicaron ER, ES, ET, EU, EV, EW, EX, EY y EZ');
    expect(viaje).toContain('5912');
    expect(viaje).toContain('320');
    expect(viaje).toContain('06:17:40');
  });

  it('la ficha del viaje dice lo que no prueba', () => {
    expect(viaje).toContain('Lo que el despliegue no prueba');
    expect(viaje).toContain('una sesión autenticada');
    expect(viaje).toContain("_: 'messageOriginChannel'");
  });
});
