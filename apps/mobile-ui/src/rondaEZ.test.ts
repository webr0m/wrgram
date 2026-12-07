import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EZ: el hilo de comentarios de un post de canal baja por fin al gateway.
 *
 * **Qué faltaba.** `NativeSnapshot.java:230` escribe la clave `thread` en la fila y `CommentThread.tsx` monta sobre
 * ella el modal entero, pero el puente web no la ponía nunca: `App.tsx:1173` y `:1276` esperan `message.thread` y
 * `packages/telegram/src/web-state.ts` no lo declaraba, así que la pastilla «N comentarios» solo existía en el
 * índice simulado. Y cuando alguien la abría por otro camino, `thread.load` contestaba `{messages, next:número}` sin
 * `chatId`, que es lo único que `CommentThread.tsx:36` exige, de modo que la página se rechazaba a sí misma.
 *
 * **Qué se prueba aquí.** Las tres piezas de `MessageThread.java` leídas de su renglón (`badge:18-26`, `summary:30-38`,
 * `cursor:44-51`), el par de llamadas que arma `NativeBridge.threadLoad:3530-3556` con sus cinco argumentos, la forma
 * de la respuesta que consumen la pantalla y el contrato, y lo que la web no puede copiar: los cinco campos de sesión
 * que sujetan en Android el hilo abierto y su frase de candado.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const hilo = texto(`${javaDir}MessageThread.java`).split('\n');
const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const modulo = texto('../../api/src/telegram/web-thread.ts').split('\n');
const operaciones = texto('../../api/src/telegram/web-operations.ts').split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const puerta = texto('../../api/src/telegram/rpc.ts').split('\n');
const pantalla = texto('../../mobile-ui/src/CommentThread.tsx').split('\n');
const aplicacion = texto('./App.tsx').split('\n');
const contrato = texto('../../mobile-ui/src/contract.ts').split('\n');
const indice = texto('../../mobile-ui/src/preview.ts').split('\n');
const pruebas = texto('../../api/src/telegram/web-thread.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

describe('el contador que baja a la fila', () => {
  it('el puente lo saca del interactionInfo que ya tiene, sin preguntar a Telegram', () => {
    linea(hilo, 19, 'message.interactionInfo == null) return null');
    linea(hilo, 21, 'TdApi.MessageReplyInfo replies = message.interactionInfo.replyInfo;');
    linea(hilo, 22, 'if (replies == null) return null;');
    expect(tramo(hilo, 15, 17)).toContain('projecting history must never ask Telegram for anything');
    linea(modulo, 35, 'const replies = message?.interaction_info?.reply_info;');
    linea(modulo, 36, "if (!replies || typeof replies !== 'object') return undefined;");
  });

  it('el cero no abre nada y un positivo manda la pastilla', () => {
    linea(hilo, 23, 'int count = Math.max(0, replies.replyCount);');
    linea(hilo, 24, 'new JSONObject().put("comments", count)');
    linea(hilo, 25, 'if (count > 0) data.put("canOpen", true);');
    expect(linea(modulo, 37, 'const count = Math.max(0, longValue(replies.reply_count));')).toContain('longValue');
    linea(modulo, 38, "return count > 0 ? { comments: count, canOpen: true } : { comments: count };");
  });

  it('la fila lo lleva y la temporal se queda sin él, como el if(!temporary) del puente', () => {
    linea(ficha, 230, 'if(!temporary){JSONObject thread=MessageThread.badge(message);if(thread!=null)data.put("thread",thread);}');
    linea(mapa, 314, 'const thread = temporal ? undefined : threadBadge(message);');
    expect(linea(mapa, 345, '...(thread ? { thread } : {})')).toContain('web: temporal ? {}');
    linea(estado, 129, 'thread?: { comments: number; canOpen?: boolean };');
  });
});

describe('la cabecera y el pie de la paginación', () => {
  it('un chat o un hilo en cero significan que no hay conversación', () => {
    linea(hilo, 31, 'if (info == null || info.chatId == 0 || info.messageThreadId == 0) return null;');
    linea(modulo, 44, 'if (chat === \'\' || chat === \'0\' || root === \'\' || root === \'0\') return undefined;');
    expect(tramo(hilo, 28, 29)).toContain('identifiers travel as text because a chat id passes');
  });

  it('los identificadores viajan en texto y los contadores se sujetan en cero', () => {
    linea(hilo, 34, '.put("chatId", Long.toString(info.chatId))');
    linea(hilo, 35, '.put("threadId", Long.toString(info.messageThreadId))');
    linea(hilo, 36, 'replies == null ? 0 : Math.max(0, replies.replyCount)');
    linea(hilo, 37, '.put("unread", Math.max(0, info.unreadMessageCount));');
    linea(modulo, 45, 'comments: Math.max(0, longValue(info?.reply_info?.reply_count)), unread: Math.max(0, longValue(info?.unread_message_count))');
  });

  it('el cursor es el identificador más antiguo y se corta cuando la página no retrocede', () => {
    linea(hilo, 47, '(oldest == 0 || message.id < oldest)');
    linea(hilo, 49, 'return oldest > 0 && (previous == 0 || oldest < previous) ? oldest : 0;');
    linea(modulo, 51, 'const id = longValue(row?.id); if (id > 0 && (oldest === 0 || id < oldest)) oldest = id;');
    linea(modulo, 52, 'return oldest > 0 && (previous === 0 || oldest < previous) ? oldest : 0;');
  });
});

describe('las dos llamadas que el puente hace por orden', () => {
  it('la pantalla manda id, messageId y before', () => {
    linea(puente, 3532, 'long chat=BridgePolicy.id(p,"id"),root=p.optLong("messageId",0),cursor=p.optLong("before",0);');
    linea(pantalla, 34, "request<ThreadPage>('thread.load', { id: root.chatId, messageId: root.id, before })");
    expect(linea(puerta, 257, "'thread.load'")).toBeTruthy();
    linea(puerta, 257, "case 'thread.load': return session.webOperation(method, params);");
  });

  it('Telegram decide el chat de discusión y el gateway no lo adivina', () => {
    linea(puente, 3540, 'perform(new TdApi.GetMessageThread(chat,root),a,info->{');
    linea(puente, 3542, 'JSONObject head=MessageThread.summary(info);');
    linea(esquema, 131177, 'class GetMessageThread extends Function<MessageThreadInfo>');
    linea(modulo, 67, "const head = threadSummary(await context.invoke({ _: 'getMessageThread', chat_id: target, message_id: root }));");
  });

  it('la página sigue los cinco argumentos y el límite de 40 del puente', () => {
    linea(puente, 3550, 'perform(new TdApi.GetMessageThreadHistory(chat,root,cursor,0,40),a,result->{');
    linea(esquema, 131239, 'public long fromMessageId;');
    linea(esquema, 131247, 'public int limit;');
    expect(linea(modulo, 69, 'from_message_id: before, offset: 0, limit: THREAD_PAGE')).toContain("'getMessageThreadHistory'");
    expect(linea(modulo, 21, 'export const THREAD_PAGE = 40;')).toBeTruthy();
  });

  it('el brazo del gateway lee el panel abierto y no la conversación activa', () => {
    linea(operaciones, 2227, "case 'thread.load': {");
    linea(operaciones, 2231, 'return await threadLoad(context, params, panelChat(context, params));');
    expect(tramo(operaciones, 2228, 2230)).toContain('CommentThread.tsx:34');
    expect(tramo(operaciones, 2227, 2233)).not.toContain('params.thread');
    expect(tramo(operaciones, 2227, 2233)).not.toContain('next_from_message_id');
  });
});

describe('la forma que la pantalla exige', () => {
  it('los cinco campos del contrato, con next booleano', () => {
    linea(contrato, 181, 'export interface ThreadPage { chatId:string; threadId:string; comments:number; unread:number; messages:Message[]; next:boolean }');
    linea(pantalla, 36, 'if (!page || !Array.isArray(page.messages) || !page.chatId) throw');
    linea(pantalla, 39, 'setMore(page.next === true)');
    linea(modulo, 73, 'return { ...head, messages, next: threadCursor(rows, before) !== 0 };');
  });

  it('la cabecera se reutiliza en cada página y llega a los dos botones', () => {
    linea(pantalla, 76, 'openMessage(newest?.chatId ?? head.chatId, newest?.id ?? head.threadId)');
    linea(pantalla, 55, "head?.comments ?? root.thread?.comments ?? 0");
    expect(linea(aplicacion, 1173, 'message.thread?.canOpen')).toContain('comentarios');
    expect(linea(aplicacion, 1291, 'message.thread?.canOpen')).toContain('thread-chip');
  });

  it('el índice simulado ya pintaba esa forma y ahora la tiene el gateway', () => {
    expect(tramo(indice, 1977, 1983)).toContain("if (method === 'thread.load')");
    expect(tramo(indice, 1977, 1983)).toContain("chatId: '23', threadId: '9001'");
    expect(tramo(hilo, 41, 43)).toContain('Identificador más antiguo de la página');
  });
});

describe('lo que la web no copia del teléfono', () => {
  it('Android sujeta un solo hilo abierto y la web puede leer dos a la vez', () => {
    expect(tramo(puente, 3535, 3536)).toContain('Vuelve a abrir los comentarios para continuar.');
    expect(tramo(puente, 3551, 3551)).toContain('La conversación cambió. No se recargaron los comentarios.');
    const cuerpo = tramo(modulo, 63, 74);
    for (const campo of ['threadOwner', 'threadRootChat', 'threadRootId', 'threadNext']) {
      expect(cuerpo, `el candado de sesión de Android (${campo}) no tiene sitio en el gateway`).not.toContain(campo);
    }
    // El módulo no guarda nada entre llamadas: todo lo que escribe vive dentro de su función.
    expect(modulo.filter(fila => /^let |^var /.test(fila))).toEqual([]);
    expect(cuerpo).not.toContain('Vuelve a abrir los comentarios');
    expect(tramo(modulo, 57, 63)).toContain('El gateway no tiene esa ventana única');
  });

  it('las tres frases que sí viajan, letra por letra', () => {
    linea(puente, 3533, 'a.fail("El mensaje no tiene comentarios que abrir.")');
    linea(puente, 3543, 'a.fail("Telegram no devolvió la conversación de estos comentarios.")');
    linea(puente, 3557, 'a.fail("No se pudieron preparar los comentarios.")');
    expect(modulo.join('\n')).toContain("export const THREAD_NO_ROOT = 'El mensaje no tiene comentarios que abrir.';");
    expect(modulo.join('\n')).toContain("export const THREAD_NO_HEAD = 'Telegram no devolvió la conversación de estos comentarios.';");
    expect(modulo.join('\n')).toContain("export const THREAD_FAILED = 'No se pudieron preparar los comentarios.';");
  });
});

describe('ronda EZ · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    // Los renglones se cuentan sobre el texto normalizado; los bytes, sobre el archivo tal como sube el zip.
    const medidas: [string, string, string[], number, number][] = [
      ['web-thread.ts', '../../api/src/telegram/web-thread.ts', modulo, 74, 5395],
      ['tdlib.ts', '../../api/src/telegram/tdlib.ts', mapa, 2393, 155757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      // FF escribió sus dos guardas encima de `:3150` y `:3153`: los renglones no se movieron, el peso sí.
      ['web-operations.ts', '../../api/src/telegram/web-operations.ts', operaciones, 5528, 372717], // FH escribió sus nueve brazos de álbumes encima de los renglones de siempre; FJ añade la proyección de los temas del foro al final del archivo. La FK escribe la guarda del foro por debajo. La FL proyecta los dos brazos de Premium debajo de esa guarda. La FM, las cuatro del regalo y la búsqueda. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos y sus dos ayudantes: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      ['web-state.ts', '../../../packages/telegram/src/web-state.ts', estado, 326, 27305],
    ];
    for (const [nombre, ruta, filas, renglones, peso] of medidas) {
      expect(filas.length - 1, nombre).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(151580)).toBe('151.580');
    expect(numero(5395)).toBe('5.395');
  });

  it('las seis claves de la fila que EZ dejó pendientes ya bajan al gateway', () => {
    const interfaz = tramo(estado, 100, 130);
    const emision = linea(mapa, 345, '...(thread ? { thread } : {})');
    // FC bajó `albumId`, FD `paidMedia` y FE `gift` e `invoice`: de las seis que EZ dejó, no queda ninguna.
    for (const aguja of ['...(gift ? { gift } : {})', '...(invoice ? { invoice } : {})']) {
      expect(emision, `${aguja} ya viaja con la fila`).toContain(aguja);
    }
    expect(linea(estado, 129, 'gift?:')).toContain('NativeSnapshot.java:182');
    expect(linea(estado, 129, 'invoice?:')).toContain('NativeSnapshot.java:171');
    expect(emision).toContain('...(album ? { albumId: album } : {})');
    expect(interfaz).toContain('albumId?: string;');
    // `forward` ya no está en la lista: la ronda FA la bajó al gateway, declarada y emitida en los dos renglones.
    expect(linea(estado, 129, 'forward?:')).toContain("kind: 'user' | 'hidden' | 'chat' | 'channel'");
    expect(emision).toContain('...(forward ? { forward } : {})');
    expect(tramo(ficha, 143, 235)).toContain('data.put("thread",thread)');
    // `preview` salió con la FB por la misma coma: cuatro claves quedan, y la tarjeta ya tiene las suyas.
    expect(interfaz).toContain('preview?:');
    expect(emision).toContain('...(preview ? { preview } : {})');
    expect(tramo(ficha, 143, 235)).toContain('data.put("preview",card)');
  });

  it('la prueba de módulo existe y cubre el par de llamadas', () => {
    expect(pruebas).toContain("describe('thread.load como lo responde el puente'");
    expect(pruebas).toContain('{ _: \'getMessageThread\', chat_id: \'22\', message_id: 40 }');
    expect(pruebas).toContain('limit: THREAD_PAGE');
    expect(pruebas).toContain('describe(\'thread.load cruzando la puerta de operaciones\'');
  });
});

describe('ronda EZ · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda EZ'), indiceDe(validacion, '### Despliegue de la ronda EY', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda EZ web'), indiceDe(validacion, '### Despliegue de la ronda EZ', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda EZ web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda EZ web · el hilo de comentarios del canal, bajado al gateway · 28 de noviembre de 2026');
    // Las rondas suben y los despliegues bajan: EZ va detrás de EY y delante de su viaje.
    expect(validacion.indexOf('### Ronda EY web')).toBeLessThan(validacion.indexOf('### Ronda EZ web'));
    expect(validacion.indexOf('### Ronda EZ web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EZ'));
    expect(validacion.indexOf('### Despliegue de la ronda EZ')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EY'));
    expect(capas).toContain('el hilo de comentarios de un post de canal (ronda EZ)');
    expect(capas).toContain('Antes de EZ, el bloque más reciente baja a la fila del chat');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    // El brazo viejo, leído del respaldo tomado antes del viaje: parámetros, chat y forma de la respuesta.
    for (const aguja of ['`params.thread`', 'params.from', 'chatId(context, params)', 'next_from_message_id', '**50**']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**51** renglones y **2.452** bytes', '**88** renglones', '**74** renglones, **5.395** bytes', '**157** renglones, **8.067** bytes', '**296 archivos / 6290 pruebas**', '**61 archivos / 1789 pruebas**', '**4396 en 221**', '**22** de `apps/mobile-ui/src/rondaEZ.test.ts`', '**19 podridas · 4 huecos · 5 amb-pedidas**', '**5.463** citas en **320** archivos, **1.059** cuadran']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    // Las tres agujas del contrato de la pantalla y las seis claves que siguen sin bajar.
    expect(ronda).toContain('en `:36` exige `page.chatId`');
    expect(ronda).toContain('`albumId`, `paidMedia`, `gift`, `invoice`, `preview` y `forward`');
    expect(ronda).toContain('Nada contra una cuenta real');
  });

  it('la ficha del viaje mide los cuatro archivos que subieron', () => {
    expect(cuenta(validacion, '### Despliegue de la ronda EZ ·'), 'la ficha del viaje').toBe(1);
    const bloques: [string, string, number, number, number?][] = [
      ['apps/api/src/telegram/web-thread.ts', '../../api/src/telegram/web-thread.ts', 74, 5_395],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 148_047, 155_757], // FR: el aviso oído y su publicación escriben encima de `:652`, `:1434` y `:2113`: 888 bytes y ni un renglón. FS: el fix ajeno suma trece bytes al mapa sin abrirle renglón. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['apps/api/src/telegram/web-operations.ts', '../../api/src/telegram/web-operations.ts', 5141, 339_526, 372_717], // FJ: la lista de temas del foro se proyecta en el gateway. La FK añade la guarda del foro. La FL, las dos proyecciones de Premium. La FM, las cuatro del regalo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos de los fondos y sus dos ayudantes bajo el umbral: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 24_852, 27_305], // FR: la FR declara los huecos junto a `notifications`: 291 bytes y ni un renglón.
    ];
    for (const [nombre, ruta, renglones, peso, despues] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramo = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramo, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramo, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramo, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      if (despues) {
        // Los archivos que FA, FB y FC rellenaron sin mover un renglón: el peso de EZ queda en la ficha, el del
        // árbol es el de la ronda más reciente, y la diferencia son líneas escritas encima de las agujas.
        expect(bytes(ruta), `${nombre} pesa lo que midió la ronda más reciente`).toBe(despues);
        expect(despues, `${nombre} creció sobre lo que subió con EZ`).toBeGreaterThan(peso);
      } else {
        expect(bytes(ruta), `${nombre} conserva sus bytes`).toBe(peso);
      }
    }
  });

  it('la ficha del viaje dice lo que no subió y por qué', () => {
    expect(viaje).toContain('{"files":59,"differences":[]}');
    expect(viaje).toContain('pre-deploy-EZ-20261128-054840.zip');
    expect(viaje).toContain('**647.627**');
    expect(viaje).toContain('94c574415997a079f44fcf20b9ee80e3223e5ccce80f7b43fc4f3e3d4d3b4cc6');
    // Nada del paquete cambió: la pestaña sigue montada sobre el bloque que publicaron ER, ES, ET, EU, EV, EW, EX y EY.
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('cero retrabajo');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('mismo nombre y el mismo hash que publicaron ER, ES, ET, EU, EV, EW, EX y EY');
    expect(viaje).toContain('3816');
    expect(viaje).toContain('17724');
    expect(viaje).toContain('05:49:12');
  });
});
