import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ForumTopics } from './ForumTopics';
import type { Chat } from './contract';

/**
 * Ronda FJ: los grupos con temas dejaban la pestaña en negro.
 *
 * **Qué pasaba.** `apps/api/src/telegram/web-operations.ts:2639-2643` devolvía el `forumTopics` de TDLib tal cual
 * (`{ _: 'forumTopics', topics: [...] }`), mientras `<ForumTopics>` espera la lista que el puente de Android arma en
 * `NativeBridge.java:2349-2354`. El estado se llenaba con un objeto y el primer `[...topics]` del pintado
 * (`ForumTopics.tsx:29`) lanza `topics is not iterable`: en React 19 un error durante el render desmonta el árbol
 * desde `createRoot` y, como `tokens.css:1` pinta el lienzo de `#101113`, lo que queda en pantalla es negro.
 * `apps/mobile-ui` no tiene ningún borde de error —solo `apps/web` tiene el suyo—, así que la pestaña no dice nada.
 *
 * **Por qué no se vio nunca en desarrollo.** `preview.ts:2542` responde `topics`, que es un arreglo literal de
 * `ForumTopicInfo` (`:3081-3086`), y `rondaBK.test.ts:240` mide `toBeInstanceOf(Array)` sobre ese andamio. La prueba
 * del gateway (`web-operations.test.ts:1513-1516`) miraba solo a qué conversación se preguntaba y nunca miraba qué
 * volvía. El contrato compartido (`contract.ts:40`) ya describía las doce llaves del puente.
 *
 * **Qué se copia.** La fila de `NativeBridge.java:2352`, llave por llave: caen los temas sin `info` y los
 * `isHidden`; el nombre en blanco es «Tema general»; `iconColor` va con el icono y `iconEmoji` solo si el
 * identificador no es cero; `readInbox` es cadena; `lastText` es `NativeSnapshot.caption:481-494` pasado por
 * `limit:552` a ciento veinte; `lastSender` es «Tú» o lo que dice `senderName`. Se quedó sin portar la guarda de
 * `forumChat:2342-2348`, que en la web resolvía TDLib con su propio rechazo —la trajo la ronda FK a `forumChat:5240`—.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const instantanea = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const pantalla = texto('./ForumTopics.tsx').split('\n');
const andamio = texto('./preview.ts');
const contrato = texto('./contract.ts').split('\n');
const arranque = texto('./main.tsx');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Las doce llaves que `contract.ts:40` comparte con el puente. */
const CLAVES = ['id', 'name', 'closed', 'general', 'pinned', 'unread', 'lastText', 'lastSender', 'date', 'iconColor', 'iconEmoji', 'readInbox'];

describe('el puente: la lista que Android arma en `forumTopics`', () => {
  it('el puente no devuelve el objeto de TDLib: arma una fila por tema', () => {
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
    linea(puente, 2349, 'private void forumTopics(JSONObject params,Answer answer)throws Exception{');
    linea(puente, 2351, 'perform(new TdApi.GetForumTopics(chat.id,params.has("query")');
    linea(puente, 2352, 'if(result.topics!=null)for(TdApi.ForumTopic topic:result.topics)');
    linea(puente, 2352, 'topic.info.isHidden)continue');
    linea(puente, 2352, 'topic.info.name==null||topic.info.name.isBlank()?"Tema general"');
    linea(puente, 2352, '"readInbox",Long.toString(topic.lastReadInboxMessageId)');
    linea(puente, 2352, 'if(topic.info.icon!=null){item.put("iconColor",topic.info.icon.color)');
    linea(puente, 2352, 'if(topic.info.icon.customEmojiId!=0)item.put("iconEmoji",Long.toString(topic.info.icon.customEmojiId))');
    linea(puente, 2353, '});');
    linea(puente, 2354, '}');
  });

  it('el recorte del último mensaje es el del puente, a ciento veinte', () => {
    linea(puente, 2352, 'NativeSnapshot.limit(dto.caption(topic.lastMessage),120)');
    linea(puente, 2352, 'topic.lastMessage.isOutgoing?"Tú":session.senderName(topic.lastMessage.senderId)');
    linea(instantanea, 481, 'String caption(TdApi.Message message){');
    linea(instantanea, 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
    expect(instantanea.length - 1, 'NativeSnapshot.java cambió de renglón').toBe(562); // Auditoría TDLib: detección de bloques parciales añadida al final.
  });

  it('la guarda del foro era del puente y la FK la baja al gateway', () => {
    linea(puente, 2344, 'if(!(chat.type instanceof TdApi.ChatTypeSupergroup))throw new IllegalArgumentException("Los temas solo existen en foros de supergrupos.")');
    linea(puente, 2346, 'if(group==null||!group.isForum)throw new IllegalArgumentException("Este chat no es un foro.")');
    expect(veces(operaciones.join('\n'), "invalid('Este chat no es un foro.')"), 'FJ midió cero: la FK escribió `forumChat` al final del archivo').toBe(1);
  });
});

describe('el gateway: la proyección vive al final del archivo', () => {
  it('el brazo llama a la proyección sin mover ningún renglón', () => {
    linea(operaciones, 2653, "case 'forum.topics': {");
    linea(operaciones, 2654, 'const target = await forumChat(context, params)'); // FK: el brazo pasa por la guarda del puente.
    linea(operaciones, 2656, 'const rows = await forumTopicsDto(context, result);');
    expect(veces(operaciones.join('\n'), 'const rows = await forumTopicsDto(context, result);'), 'una sola llamada').toBe(1);
    linea(operaciones, 5228, 'async function forumTopicsDto(context: WebOperationContext, result: TdValue): Promise<TdValue[]> {');
    expect(tramo(operaciones, 5228, 5259).split('\n').length).toBe(32);
    linea(operaciones, 5229, 'topic?.info && topic.info.is_hidden !== true');
    linea(operaciones, 5240, "name: titulo.trim() === '' ? 'Tema general' : titulo,");
    linea(operaciones, 5245, "readInbox: String(topic.last_read_inbox_message_id ?? 0),");
    linea(operaciones, 5253, 'fila.lastText = recorta(extractContent(last.content).text, 120);');
    linea(operaciones, 5255, "fila.lastSender = last.is_outgoing === true ? 'Tú' : await nombre(last.sender_id);");
    linea(operaciones, 5235, '}');
  });

  it('pesa lo medido, y las citas por renglón del portón siguen en su sitio', () => {
    expect(operaciones.length - 1).toBe(5542); // FK: 17 renglones de `forumChat` por debajo de la última aguja citada. La FL escribe 37 renglones de Premium debajo. La FM, 56 del regalo y la búsqueda. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(374001); // FL: lo mismo en bytes; la FM añade 56 renglones por debajo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
    // La proyección se escribió por debajo de la última aguja citada (`:3189` de la FF) y `forum.open` conserva su renglón.
    linea(operaciones, 2905, "case 'forum.open': {");
    linea(operaciones, 3213, "case 'message.edit.media': {");
  });

  it('la fila que arma es la del contrato compartido, ni una llave más', () => {
    const cuerpo = tramo(operaciones, 5228, 5258);
    const escritas = [...new Set([...cuerpo.matchAll(/(?:^|\s)(?:fila\.)?([a-zA-Z]+)\s*[:=]/g)].map(match => match[1]).filter(clave => CLAVES.includes(clave)))];
    expect(escritas.sort(), 'las doce llaves del contrato, escritas por la proyección').toEqual([...CLAVES].sort());
    expect(contrato.length - 1, 'contract.ts cambió de renglón').toBe(256);
    linea(contrato, 40, 'export interface ForumTopicInfo {id:number;name:string;closed:boolean;general:boolean;');
    for (const clave of CLAVES) expect(contrato[39], `el contrato dejó de nombrar ${clave}`).toMatch(new RegExp(`${clave}\\??:`));
    expect(veces(contrato.join('\n'), 'export interface ForumTopicInfo {'), 'una sola declaración del tema').toBe(1);
  });
});

describe('la pantalla: una forma que no es lista ya no desmonta el árbol', () => {
  it('el estado solo acepta arreglos', () => {
    expect(pantalla.join('\n')).toContain('then(normalizeForumPage)');
    expect(veces(pantalla.join('\n'), 'setTopics(value??[])'), 'la asignación ciega no vuelve').toBe(0);
    expect(pantalla.join('\n')).toContain('Reintentar');
    expect(pantalla.join('\n')).toContain('forumTopicDate(topic.date)');
  });

  it('la lista pinta su cabecera, su buscador y su botón de crear', () => {
    const chat = { id: '12', title: 'Equipo de diseño', isForum: true } as Chat;
    const html = renderToStaticMarkup(createElement(ForumTopics, {
      chat, version: 0, manage: () => {}, create: () => {},
      run: <T,>() => Promise.resolve([] as unknown as T),
    }));
    expect(html).toContain('aria-label="Temas de Equipo de diseño"');
    expect(html).toContain('aria-label="Buscar temas del foro"');
    expect(html).toContain('aria-label="Crear tema"');
    expect(html).toContain('Temas');
  });
});

describe('el andamio: lo que fingía `preview.ts`', () => {
  it('el andamio siempre dio una lista, y por eso la pestaña nunca se rompió en desarrollo', () => {
    expect(veces(andamio, "if (method === 'forum.topics') return params.page ?")).toBe(1);
    linea(andamio.split('\n'), 3081, 'const topics: ForumTopicInfo[] = [');
    expect(veces(andamio, 'Tema no disponible en la vista sintética')).toBe(1);
  });

  it('la fila sintética no trae las cuatro llaves que faltaban por probar', () => {
    const filas = andamio.split('\n').slice(3081, 3085);
    expect(filas).toHaveLength(4);
    for (const clave of ['lastSender', 'readInbox', 'iconColor', 'iconEmoji']) {
      expect(filas.join('\n'), `el andamio sí traía ${clave}`).not.toContain(clave);
    }
    // El andamio mete el remitente dentro del texto; el puente los deja en llaves separadas.
    expect(filas[0]).toContain("lastText: 'Álex: Ya dejé los nuevos bocetos'");
  });

  it('`rondaBK` sigue midiendo el andamio, no el gateway', () => {
    const prueba = texto('./rondaBK.test.ts').split('\n');
    linea(prueba, 241, "await expect(phone.call('forum.topics', { id: '12' })).resolves.toBeInstanceOf(Array)"); // FZ: la BK gana el renglón del import del ayudante, que su lote envolvió un indexOf.
  });
});

describe('la prueba del gateway: la forma ya no es ciega', () => {
  it('`web-operations.test.ts` compara la lista fila por fila', () => {
    linea(pruebaOperaciones, 4784, "describe('la lista de temas del foro sale nombrada, como la del puente', () => {");
    expect(tramo(pruebaOperaciones, 4784, 4817)).toContain('expect(Array.isArray(lista)).toBe(true);');
    expect(tramo(pruebaOperaciones, 4784, 4817)).toContain("lastText: `${'x'.repeat(120)}…`, date: 1_764_000_900, lastSender: 'Tú' },");
    expect(tramo(pruebaOperaciones, 4784, 4817)).toContain("expect(veces(invoke, 'getUser'), 'dos temas del mismo autor comparten su lectura de la persona').toBe(1);");
    expect(tramo(pruebaOperaciones, 4784, 4817)).toContain('.resolves.toEqual([])');
    expect(pruebaOperaciones.length - 1).toBe(5497); // FK: tres pruebas de la guarda, 38 renglones. La FL añade cinco de Premium, 73 renglones. La FM, siete del regalo, 122. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones; FP: la FP une su import en el renglón de arriba y baja un renglón. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // la FK añade la guarda del foro, la FL sus cinco pruebas y la FM sus siete. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: lo mismo en bytes: 12.213. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    for (const at of [956, 3_213, 3_593, 3_611, 3_624]) expect(pruebaOperaciones[at - 1], `la aguja posicional de :${at} se movió`).toBeTruthy();
  });

  it('la prueba del panel sigue midiendo el enrutado, y son dos llamadas distintas', () => {
    linea(pruebaOperaciones, 1515, "await executeWebOperation(context, 'forum.topics', { id: '555', limit: 50 });");
    expect(veces(pruebaOperaciones.join('\n'), "executeWebOperation(context, 'forum.topics'")).toBe(2); // FK: a la del enrutado se suma la de la guarda, en `:4826`
    expect(veces(pruebaOperaciones.join('\n'), "'forum.topics'")).toBe(7); // FJ contó tres: enrutado, forma y vacío; la FK añade la lista de la guarda y su negativa
  });
});

describe('la deuda que FJ deja escrita y la FK cierra', () => {
  it('apps/mobile-ui tenía borde de error a partir de la FK: la aguja se re-ancló', () => {
    expect(veces(arranque, 'ErrorBoundary'), 'FJ midió cero; la FK lo monta en el arranque').toBe(4);
    expect(arranque).toContain('createRoot(document.getElementById(\'root\')!).render(');
    expect(texto('../../../apps/web/src/components/ErrorBoundary.tsx')).toContain('class ErrorBoundary');
  });
});

describe('la ficha: el negro de los foros queda documentado', () => {
  it('docs/validation.md lleva la ronda y su arreglo, con la frase del puente', () => {
    expect(validacion).toContain('### Ronda FJ web · los temas del foro vuelven a ser una lista · 30 de noviembre de 2026');
    expect(validacion).toContain('topics is not iterable');
    expect(validacion).toContain('forumTopicsDto');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FJ)');
  });

  it('docs/web-tdlib.md cuenta la ronda encima de la de FI y anota las dos deudas', () => {
    expect(torre).toContain('(ronda FJ)');
    // La FK re-ancla estas dos: la frase propia baja a «Antes de FK, el bloque…» y la nueva cabecera es la de la guarda.
    expect(torre.indexOf('Antes de FK, el bloque más reciente baja al gateway la proyección de la lista de temas del foro (ronda FJ)')).toBeLessThan(torre.indexOf('Antes de FJ, el bloque más reciente sube al gateway la segunda rama'));
    expect(torre.indexOf('Antes de FK, el bloque más reciente baja al gateway la proyección')).toBeGreaterThan(-1);
    expect(torre).toContain('Antes de FJ, el bloque más reciente sube al gateway la segunda rama');
    expect(torre).toContain('borde de error');
    expect(torre).toContain('forumChat');
  });
});
