import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EW: el mensaje con formato de Telegram (`messageRichMessage`) llega por fin a la web.
 *
 * **Qué faltaba.** `NativeSnapshot.java:219` escribe la ficha enriquecida en la fila y `RichMessages.java:9-14`
 * saca de ella la línea que se lee en la lista de chats. La pantalla tenía el renderer desde hacía rondas
 * (`RichMessage.tsx`, llamado en `MessageContent.tsx:152`), pero el gateway no proyectaba `rich` nunca, así que
 * esas burbujas salían vacías y el resumen tampoco alimentaba la previsualización del chat: `extractContent`
 * caía al default y la fila decía «Contenido no compatible todavía».
 *
 * **Qué se prueba aquí.** Los renglones del puente, leídos de su java; la tabla de bloques comparada tipo por
 * tipo entre el puente, el módulo nuevo y el renderer de la pantalla; las marcas que el puente tira y las que
 * escribe; los recortes de cada clave, con sus números sacados del java en lugar de transcritos; y que la fila
 * lleve la ficha bajo `web.rich` sin que el puente del estado tenga que saber que existe.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';

const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const resumen = texto(`${javaDir}RichMessages.java`).split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const modulo = texto('../../api/src/telegram/web-rich.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const contrato = texto('./contract.ts').split('\n');
const pantalla = texto('./MessageContent.tsx').split('\n');
const burbuja = texto('./RichMessage.tsx').split('\n');
const pruebas = texto('../../api/src/telegram/web-rich.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Los tipos que el puente escribe en la ficha, leídos de sus `put("type", …)` y de `richTextBlock(…)`. */
function tiposJava(): string[] {
  const cuerpo = tramo(ficha, 262, 299);
  const tipos = new Set<string>();
  for (const m of cuerpo.matchAll(/put\("type","([a-zA-Z]+)"\)/g)) tipos.add(m[1]);
  for (const m of cuerpo.matchAll(/richTextBlock\("([a-zA-Z]+)"/g)) tipos.add(m[1]);
  for (const m of cuerpo.matchAll(/richMedia\("([a-zA-Z]+)"/g)) tipos.add(m[1]);
  return [...tipos].sort();
}
/** Los mismos tipos del lado del gateway, leídos solo dentro de `richBlock` para no contar las marcas de texto. */
function tiposWeb(): string[] {
  const desde = modulo.findIndex(l => l.startsWith('function richBlock(')) + 1;
  const cuerpo = tramo(modulo, desde, desde + 108);
  const tipos = new Set<string>();
  for (const m of cuerpo.matchAll(/richTextBlock\('([a-zA-Z]+)'/g)) tipos.add(m[1]);
  for (const m of cuerpo.matchAll(/richMedia\('([a-zA-Z]+)'/g)) tipos.add(m[1]);
  for (const m of cuerpo.matchAll(/\{ type: '([a-zA-Z]+)'/g)) tipos.add(m[1]);
  return [...tipos].sort();
}
/** Los tipos que la pantalla sabe pintar: su `switch`, más los seis medios de `MEDIA_TYPES`. */
function tiposPantalla(): string[] {
  const hoja = burbuja.join('\n');
  const tipos = new Set<string>();
  for (const m of hoja.matchAll(/case '([a-zA-Z]+)':/g)) tipos.add(m[1]);
  const medios = /const MEDIA_TYPES = new Set\(\[([^\]]+)\]/.exec(hoja)?.[1] ?? '';
  for (const m of medios.matchAll(/'([a-zA-Z]+)'/g)) tipos.add(m[1]);
  return [...tipos].sort();
}

describe('Android pinta la ficha enriquecida sobre la fila', () => {
  it('la clave sale del contenido y nada más', () => {
    linea(ficha, 219, 'if(message.content instanceof TdApi.MessageRichMessage){JSONObject rich=rich((TdApi.MessageRichMessage)message.content)');
    linea(ficha, 257, 'TdApi.RichMessage value=content.message;if(value==null||value.blocks==null)return null;');
  });

  it('la ficha son tres claves y ninguna sin bloques', () => {
    linea(ficha, 258, 'for(TdApi.PageBlock block:value.blocks){JSONObject item=richBlock(block,0);if(item!=null)blocks.put(item);}');
    linea(ficha, 259, 'if(blocks.length()==0)return null;');
    linea(ficha, 260, 'return new JSONObject().put("rtl",value.isRtl).put("full",value.isFull&&richComplete(blocks)).put("blocks",blocks)');
  });

  it('el bloque desconocido se anuncia, no se calla', () => {
    linea(ficha, 299, 'return new JSONObject().put("type","unsupported");');
    // El ancla es el único caso que se descarta sin ficha: no es contenido, es destino de un salto.
    linea(ficha, 279, 'if(block instanceof TdApi.PageBlockAnchor)return null;');
  });

  it('el pie lleva su texto, sus entidades y su crédito recortado', () => {
    linea(ficha, 303, 'if(!text.optString("text","").isEmpty()){item.put("caption",text.optString("text"));item.put("captionEntities",text.optJSONArray("entities"));}');
    expect(linea(ficha, 303, 'limit(credit,')).toContain('limit(credit,200)');
  });

  it('el medio del bloque usa el mismo reproductor que la fila', () => {
    linea(ficha, 304, 'JSONObject mediaDto=contentMedia(content);if(mediaDto!=null)item.put("media",mediaDto)');
    // Por eso Android se inventa un `MessagePhoto` con el pie vacío antes de llamarlo (`:282`).
    linea(ficha, 282, 'TdApi.MessagePhoto content=new TdApi.MessagePhoto();content.photo=value.photo;');
  });
});

describe('el aplanado del árbol RichText', () => {
  it('mide la marca después de su hijo, que es lo que anida los envoltorios', () => {
    linea(ficha, 318, 'int start=out.length();flattenRich(child,out,entities);int len');
    linea(ficha, 319, 'JSONObject entity=new JSONObject().put("type",richType(text)).put("offset",start)');
  });

  it('calla el icono, el ancla y la referencia, y escribe el destello del emoji', () => {
    linea(ficha, 311, 'if(text instanceof TdApi.RichTextIcon)return;');
    linea(ficha, 312, 'if(text instanceof TdApi.RichTextAnchor)return;');
    linea(ficha, 310, '"✨":value.alternativeText');
    // La referencia tiene hijo pero no marca: `richType` (`:329-349`) no la nombra, y el puente tira la entidad.
    expect(tramo(ficha, 329, 349)).not.toContain('RichTextReference)');
    expect(tramo(ficha, 350, 374)).toContain('if(text instanceof TdApi.RichTextReference)return ((TdApi.RichTextReference)text).text;');
    expect(modulo.join('\n')).toContain("'richTextReference',");
    const desdeMarca = modulo.findIndex(fila => fila.startsWith('const MARCA:')) + 1;
    expect(tramo(modulo, desdeMarca, desdeMarca + 8)).not.toMatch(/'richTextReference':/);
  });

  it('el botón y la fórmula se aplanan como los escribe el puente', () => {
    linea(ficha, 313, "out.append('$').append(limit(((TdApi.RichTextMathematicalExpression)text).expression,2000)).append('$')");
    linea(ficha, 314, 'if(button!=null)flattenRich(button.text,out,entities);');
  });

  it('los veintitrés envoltorios del puente están también en el gateway', () => {
    const java = [...tramo(ficha, 350, 374).matchAll(/if\(text instanceof TdApi\.(RichText\w+)\)return \(\(TdApi\.\1\)text\)\.text;/g)].map(m => m[1]);
    expect(java).toHaveLength(23);
    const hoja = modulo.join('\n');
    for (const tipo of java) {
      const json = `richText${tipo.slice('RichText'.length)}`;
      expect(hoja, `el gateway no conoce ${tipo}`).toContain(`'${json[0].toLowerCase()}${json.slice(1)}'`);
    }
  });
});

describe('la tabla de bloques, tipo por tipo', () => {
  it('el gateway proyecta exactamente los tipos que escribe el puente', () => {
    expect(tiposWeb()).toEqual(tiposJava());
  });

  it('la pantalla pinta todo lo que el gateway proyecta', () => {
    const pinta = tiposPantalla();
    for (const tipo of tiposWeb()) {
      // `unsupported` es el único que la pantalla no dibuja: `RichMessage.tsx:74` cae al default y calla, igual
      // que la vista de Android, que no tiene ninguna rama para ese nombre (`RichMessages.java`, `NativeSnapshot.java`).
      if (tipo === 'unsupported') { expect(burbuja.join('\n')).toContain('default: return null;'); continue; }
      expect(pinta, `RichMessage.tsx no sabe pintar ${tipo}`).toContain(tipo);
    }
  });

  it('ningún tipo se pierde por el camino', () => {
    expect(tiposJava()).toEqual(expect.arrayContaining(['title', 'photo', 'table', 'buttons', 'unsupported']));
    expect(tiposJava().length).toBe(35);
  });
});

describe('los recortes del puente, leídos de su java', () => {
  it('cada clave corta donde corta el puente', () => {
    const hoja = modulo.join('\n');
    // Los números se sacan del renglón del puente, no de la memoria: si Android mueve un límite, esta prueba lo ve.
    const pares: [RegExp, number, number][] = [
      [/limit\(item\.label,(\d+)/, 280, 80],
      [/limit\(value\.language,(\d+)/, 271, 32],
      [/limit\(value\.title==null\?"":value\.title,(\d+)/, 293, 128],
      [/limit\(value\.username,(\d+)/, 293, 64],
      [/limit\(article\.title==null\?"":article\.title,(\d+)/, 296, 240],
      [/limit\(article\.description==null\?"":article\.description,(\d+)/, 296, 600],
      [/limit\(RichMessages\.plain\(button\.text\),(\d+)/, 298, 128],
    ];
    for (const [capta, at, esperado] of pares) {
      const grupo = capta.exec(linea(ficha, at, 'limit('));
      expect(grupo, `el renglón ${at} ya no recorta`).not.toBeNull();
      expect(Number(grupo![1]!), `el puente recorta a otro número en ${at}`).toBe(esperado);
      expect(hoja, `el gateway no recorta a ${esperado} donde el puente`).toContain(`, ${esperado})`);
    }
  });

  it('el resumen de la lista corta en cuatrocientos, como el puente', () => {
    linea(resumen, 13, 'String text=out.toString().replaceAll("\\\\s+"," ").trim();');
    linea(resumen, 14, 'return text.length()>400?text.substring(0,400)+"…":text;');
    expect(pruebas).toContain("'Informe Una foto si sale Canal x=y celda'");
  });

  it('el anidamiento se detiene en ocho niveles', () => {
    linea(resumen, 57, 'private static void collect(TdApi.PageBlock[] blocks,StringBuilder out,int depth){');
    linea(resumen, 58, 'if(blocks==null||depth>8)return;');
    expect(modulo.join('\n')).toContain('if (!Array.isArray(blocks) || depth > 8) return;');
  });

  it('la frase del puente cuando el resumen sale vacío', () => {
    const sesion = texto(`${javaDir}TdSession.java`).split('\n');
    const fila = linea(sesion, 1393, 'Mensaje con formato de Telegram');
    const capta = /"([^"]*)":summary;/.exec(fila);
    expect(capta, 'el puente ya no escribe la frase de respaldo').not.toBeNull();
    expect(mapa.join('\n'), 'el gateway no usa esa frase').toContain(`'${capta![1]!}'`);
  });
});

describe('el gateway proyecta la ficha', () => {
  it('declara la clave en la fila y la escribe dentro del bloque web', () => {
    linea(estado, 129, 'scheduledOnline?: boolean; rich?: WebRichMessage;');
    linea(estado, 313, 'export interface WebRichMessage { rtl: boolean; full: boolean; blocks: WebRichBlock[] }');
    linea(estado, 100, 'export interface WebMessage {');
    expect(tramo(estado, 100, 130)).toContain('rich?: WebRichMessage');
  });

  it('el importador, el brazo del contenido y la fila están en su renglón', () => {
    expect(mapa[21]).toContain("import { richMessage, richSummary } from './web-rich';");
    expect(mapa[183]).toContain("case 'messageRichMessage': return { text: richSummary(content) || 'Mensaje con formato de Telegram', kind: 'text' };");
    expect(mapa[332]).toContain('const rich = temporal ? undefined : richMessage(message.content);');
    // EX metió su propia clave delante, así que las dos se comprueban ya por separado sobre el renglón.
    expect(mapa[345]).toContain('web: temporal ? {} : {');
    expect(mapa[345]).toContain('...(rich ? { rich } : {}),');
  });

  it('el contrato del visitante declara la ficha desde antes', () => {
    linea(contrato, 145, 'export interface RichBlock { type:string;');
    linea(contrato, 146, 'export interface RichMessageInfo { rtl:boolean;full:boolean;blocks:RichBlock[] }');
  });

  it('la pantalla ya pedía la clave y ya la distinguía del texto', () => {
    linea(pantalla, 152, 'message.rich?<RichMessage rich={message.rich}');
    const traduccion = texto('./messageTranslation.ts').split('\n');
    linea(traduccion, 93, '!message.rich');
  });
});

describe('ronda EW · las fichas', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda EW'), indiceDe(validacion, '### Despliegue de la ronda EV', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda EW web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda EW web · el mensaje con formato de Telegram, bajado a la fila · 28 de noviembre de 2026');
    expect(cuenta(validacion, '### Despliegue de la ronda EW ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Despliegue de la ronda EW · el mensaje con formato, subido al gateway · 28 de noviembre de 2026');
    // Las secciones fechadas se leen de la más nueva a la más vieja: la ronda va detrás de la de EV y el viaje delante.
    expect(validacion.indexOf('### Ronda EV web')).toBeLessThan(validacion.indexOf('### Ronda EW web'));
    expect(validacion.indexOf('### Despliegue de la ronda EW')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EV'));
    expect(validacion.indexOf('### Ronda EW web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EW'));
    expect(capas).toContain('la ficha de formato que la pantalla ya sabía montar (ronda EW)');
    expect(capas).toContain('Antes de EW, la ronda EV sube a la fila del chat');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(plan).toContain('EW baja a la fila del mensaje la ficha de formato que la pantalla ya sabía montar.');
  });

  it('la ficha del viaje mide los tres archivos que subieron', () => {
    const bloques: [string, string, number, number][] = [
      ['apps/api/src/telegram/web-rich.ts', '../../api/src/telegram/web-rich.ts', 309, 19_085],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 145_120],
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 313, 23_652],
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
    expect(viaje).toContain('{"files":56,"differences":[]}');
    expect(viaje).toContain('pre-deploy-EW-20261128-034649.zip');
    expect(viaje).toContain('**629.419**');
    expect(viaje).toContain('0188bd72fa08281a032f5bee40d562b1af8f1677451be1b5e6ffd2e72d5a5ddd');
    // Nada del paquete cambió: la prueba del renderer sigue montada sobre el bloque que publicaron ER y EV.
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    // Y a diferencia del viaje de EV, este no necesitó una segunda copia de ningún archivo.
    expect(viaje).toContain('cero retrabajo');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('mismo nombre y el mismo hash que publicaron ER, ES, ET, EU y EV');
  });
});
