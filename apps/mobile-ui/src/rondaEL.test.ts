import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TextEntityType } from './contract';
import { indice as indiceDe, ultimo as ultimoDe } from './agujas';

/**
 * Ronda EL · el texto formateado de Telegram llega entero al navegador.
 *
 * **Qué faltaba.** El gateway recortaba las entidades de TDLib a dieciocho nombres en su tabla de lectura
 * (`apps/api/src/telegram/web-text.ts`), mientras el puente de Android traduce los veinticuatro que define el
 * esquema (`NativeSnapshot.java:514-533`). Las cinco ausentes —`cashtag`, `bankCard`, `tonAddress`,
 * `mediaTimestamp`, `dateTime`— eran las únicas que la pantalla ya sabía pintar y nunca recibía:
 * `formatting.tsx:126-131` monta el envoltorio y el aviso de la fecha y de la marca de tiempo,
 * `visual-polish.css:181-182` les da su tinta, y el `contract.ts:157` las nombra. En el navegador se veían como
 * texto pelado: un pie de vídeo con «01:30» no saltaba al minuto, y la fecha de una convocatoria no decía nada.
 * Con el mismo corte se colaba otro hueco: la `textEntityTypeUrl` pelada —la que Telegram pone sobre la dirección
 * que el propio texto lleva— no viajaba con `href`, así que el enlace se pintaba de color pero no se podía abrir.
 *
 * **Qué se prueba aquí.** Primero Android, renglón a renglón: la firma del proyector, su guarda de offsets, la
 * cadena de veinticuatro clases, los cinco campos opcionales y los dos topes de `limit` (`:552`); y su
 * `draftEmojis` (`:66-75`), que es lo que autoriza que el borrador web no mande lo que no sabe reescribir.
 * Después el esquema, que es el que fija los veinticuatro nombres. Luego el codec web, comparado contra la
 * tabla del puente en lugar de contra una lista copiada, y sus ocho sitios de llamada. Al final la pantalla:
 * que el contrato nombra lo mismo que sale del gateway, que el ORDER del renderista las incluye y que el marcado
 * que produce es el que el CSS viste.
 *
 * Las divergencias son contadas. Android recorta el borrador a los emojis personalizados y nada más (`:72`), de
 * modo que un borrador con negrita pierde la negrita al recargar; la web conserva las trece marcas que su
 * codificador de escritura sabe volver a enviar y tira las once restantes, que nadie compone. El puente escribe
 * diez clases en `textEntities` (`NativeBridge.java:4615-4630`) y la web trece: `preCode`, `expandableBlockquote`
 * y `mentionName` son propio de la capa web, y las tres existen en el esquema. Ninguna de las dos acepta lo que
 * no compone: el `default` del puente lanza y `toTdText` responde con su frase en español.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const texto = (path: string) => filas(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const nativo = filas(`${javaDir}NativeSnapshot.java`);
const puente = filas(`${javaDir}NativeBridge.java`);
const esquema = texto('../../api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');
const codec = texto('../../api/src/telegram/web-text.ts');
const mapa = filas('../../api/src/telegram/tdlib.ts');
const operaciones = filas('../../api/src/telegram/web-operations.ts');
const contrato = texto('./contract.ts');
const pincel = filas('./formatting.tsx');
const hojas = texto('./visual-polish.css');
const validacion = texto('../../../docs/validation.md');
const ficha = texto('../../../docs/web-tdlib.md');
const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');

function linea(fuente: string[], at: number, aguja: string): string {
  const fila = (fuente[at - 1]?.includes(aguja) ? fuente[at - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

/** La tabla de lectura del puente, leída de su cadena de ternarios: clase de TDLib → nombre de interfaz. */
function tablaDelPuente(): Map<string, string> {
  const cadena = linea(nativo, 519, 'String type=kind instanceof TdApi.TextEntityTypeBold');
  const trozos = cadena.slice(indiceDe(cadena, 'String type='), ultimoDe(cadena, ':null;')).split(/\?"([a-zA-Z]+)"/);
  const pares = new Map<string, string>();
  for (let i = 0; i + 1 < trozos.length; i += 2) {
    for (const [, clase] of [...trozos[i].matchAll(/instanceof TdApi\.(\w+)/g)]) {
      pares.set(`${clase.charAt(0).toLowerCase()}${clase.slice(1)}`, trozos[i + 1]);
    }
  }
  return pares;
}

/** La tabla del codec web, leída de su objeto `LECTURA`. */
function tablaWeb(): Map<string, string> {
  const bloque = codec.slice(indiceDe(codec, 'const LECTURA: Record<string, string> = {'), indiceDe(codec, '};', indiceDe(codec, 'const LECTURA'), 'cierre'));
  const pares = new Map<string, string>();
  for (const match of bloque.matchAll(/(textEntityType[A-Za-z]+):\s*'([a-zA-Z]+)'/g)) pares.set(match[1], match[2]);
  return pares;
}

const { FormattedText } = await import('./formatting');

describe('ronda EL · el proyector de Android, medido por renglón', () => {
  it('la firma y sus dos guardas', () => {
    linea(nativo, 514, 'static JSONArray entities(TdApi.FormattedText formatted){');
    linea(nativo, 515, 'if(formatted==null||formatted.entities==null)return result');
    linea(nativo, 517, 'if(entity==null||entity.offset<0||entity.length<=0)continue');
    linea(nativo, 520, 'if(type==null)continue;');
    linea(nativo, 530, '}');
  });
  it('veinticuatro clases, con las cinco que la web no tenía', () => {
    const tabla = tablaDelPuente();
    expect(tabla.size).toBe(24);
    for (const clase of ['textEntityTypeCashtag', 'textEntityTypeBankCardNumber', 'textEntityTypeTonAddress', 'textEntityTypeMediaTimestamp', 'textEntityTypeDateTime']) {
      expect(tabla.has(clase), clase).toBe(true);
    }
    expect(tabla.get('textEntityTypeTextUrl')).toBe('link');
    expect(tabla.get('textEntityTypeUrl')).toBe('link');
    expect(tabla.get('textEntityTypeExpandableBlockQuote')).toBe('expandableBlockquote');
  });
  it('los cinco campos opcionales, cada uno en su renglón', () => {
    linea(nativo, 522, 'item.put("url",limit(((TdApi.TextEntityTypeTextUrl)kind).url,2048))');
    linea(nativo, 523, 'item.put("url",limit(formatted.text.substring(entity.offset,entity.offset+entity.length),2048))');
    linea(nativo, 524, 'item.put("userId",String.valueOf(((TdApi.TextEntityTypeMentionName)kind).userId))');
    linea(nativo, 525, 'item.put("customEmojiId",String.valueOf(((TdApi.TextEntityTypeCustomEmoji)kind).customEmojiId))');
    linea(nativo, 526, 'item.put("mediaTimestamp",((TdApi.TextEntityTypeMediaTimestamp)kind).mediaTimestamp)');
    linea(nativo, 527, 'item.put("unixTime",date.unixTime)');
    linea(nativo, 527, 'dateTimeType","relative"');
    linea(nativo, 527, 'dateTimeType","absolute"');
    linea(nativo, 528, 'item.put("language",limit(((TdApi.TextEntityTypePreCode)kind).language,32))');
    // Los cinco campos van en cadena `else if`: una entidad lleva un solo adorno, y aquí también.
    expect(linea(nativo, 528, 'else if').trim().startsWith('else if')).toBe(true);
  });
  it('el recorte con punto suspensivo y el borrador reducido a emojis', () => {
    linea(nativo, 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
    linea(nativo, 66, 'static JSONArray draftEmojis(TdApi.DraftMessage draft){');
    linea(nativo, 69, 'JSONArray all=entities(formatted),result=new JSONArray();');
    linea(nativo, 72, 'if(entity!=null&&"customEmoji".equals(entity.optString("type")))result.put(entity);');
    linea(nativo, 99, 'if(emojis.length()>0)data.put("draftEntities",emojis);');
  });
});

describe('ronda EL · el esquema de TDLib es el que fija los nombres', () => {
  it('veinticuatro clases declaradas, ni una más', () => {
    const declaradas = [...esquema.matchAll(/export type (textEntityType[A-Za-z]+) = \{/g)].map(match => match[1]);
    expect([...new Set(declaradas)].sort()).toEqual([...tablaDelPuente().keys()].sort());
    expect(declaradas).toHaveLength(24);
  });
  it('los cinco adornos nuevos existen con sus campos', () => {
    const bloque = (nombre: string) => {
      const inicio = esquema.indexOf(`export type ${nombre} = {`);
      expect(inicio, nombre).toBeGreaterThan(-1);
      return esquema.slice(inicio, indiceDe(esquema, '\n  }', inicio, 'cierre'));
    };
    expect(bloque('textEntityTypeMediaTimestamp')).toContain('media_timestamp: number');
    expect(bloque('textEntityTypeDateTime')).toContain('unix_time: number');
    expect(bloque('textEntityTypeDateTime')).toContain('formatting_type?: DateTimeFormattingType');
    expect(bloque('textEntityTypeTonAddress')).toContain("_: 'textEntityTypeTonAddress'");
    expect(bloque('textEntityTypeCashtag')).toContain("_: 'textEntityTypeCashtag'");
    expect(bloque('textEntityTypeBankCardNumber')).toContain("_: 'textEntityTypeBankCardNumber'");
    expect(esquema).toContain('export type dateTimeFormattingTypeRelative = {');
    expect(esquema).toContain('export type dateTimeFormattingTypeAbsolute = {');
    // En snake_case, que es lo que sale del puente y lo que `fromTdEntities` lee.
    expect(bloque('textEntityTypePreCode')).toContain('language: string');
  });
});

describe('ronda EL · el codec web copia la tabla del puente', () => {
  it('las veinticuatro decisiones, nombre por nombre', () => {
    const delPuente = tablaDelPuente(), delCodec = tablaWeb();
    expect([...delCodec.keys()].sort()).toEqual([...delPuente.keys()].sort());
    for (const [clase, nombre] of delPuente) expect(delCodec.get(clase), clase).toBe(nombre);
  });
  it('entra el `formattedText` entero, no su lista de entidades', () => {
    expect(codec).toContain('export function fromTdEntities(formatted: unknown): TdValue[] {');
    expect(codec).toContain('if (!Array.isArray(source.entities)) return [];');
    // El enlace pelado necesita el texto para sacar la dirección, que es lo que hace `:523`.
    expect(codec).toContain("const pelada = kind === 'link' && typeof type.url !== 'string' && entity.offset + entity.length <= texto.length;");
    expect(codec).toContain('url: recorta(texto.slice(entity.offset, entity.offset + entity.length), 2048)');
    expect(codec).toContain('const recorta = (valor: string, max: number) => (valor.length > max ? `${valor.slice(0, max)}…` : valor);');
    expect(veces(codec, 'recorta(')).toBe(3);
    expect(codec).toContain('const kind = LECTURA[entity?.type?._];');
  });
  it('los ocho sitios: cinco de pantalla y tres de borrador', () => {
    const servido = `${mapa.join('\n')}\n${operaciones.join('\n')}`;
    const display = servido.match(/fromTdEntities\([^)]*\)/g) ?? [];
    const draft = servido.match(/fromTdDraft\([^)]*\)/g) ?? [];
    expect(display).toHaveLength(5);
    expect(draft).toHaveLength(3);
    linea(mapa, 346, 'entities: fromTdEntities(message.content?.text ?? message.content?.caption)');
    linea(mapa, 465, 'draftEntities: fromTdDraft(chat.draft_message?.content?.text)');
    linea(mapa, 768, 'draftEntities: fromTdDraft(topic.draft_message?.content?.text)');
    expect(veces(operaciones.join('\n'), 'fromTdEntities(full.bio)')).toBe(2);
    linea(operaciones, 1587, 'return { text: result.text ?? \'\', entities: fromTdEntities(result) };');
    linea(operaciones, 2019, 'entities: fromTdDraft(result.draft_message?.content?.text)');
    linea(operaciones, 4723, 'botPostRow(item, bot, fromTdEntities(item.content?.text))');
  });
  it('el filtro del borrador es el mapa de escritura', () => {
    expect(codec).toContain('export function fromTdDraft(formatted: unknown): TdValue[] {');
    expect(codec).toContain('return fromTdEntities(formatted).filter(entity => Object.hasOwn(TYPES, entity.type));');
    const escribe = new Set([...codec.slice(indiceDe(codec, 'const TYPES: Record<string, string> = {'), indiceDe(codec, '};', indiceDe(codec, 'const TYPES'), 'cierre')).matchAll(/(\w+):\s*'[A-Za-z]+'/g)].map(m => m[1]));
    expect([...escribe].sort()).toEqual(['blockquote', 'bold', 'code', 'customEmoji', 'expandableBlockquote', 'italic', 'link', 'mentionName', 'pre', 'preCode', 'spoiler', 'strikethrough', 'underline']);
    // Las diez que escribe el puente caben todas en las trece de la web.
    const desde = puente.findIndex(row => row.includes('private static TdApi.TextEntity[] textEntities('));
    expect(desde, 'el puente ya no compone entidades en `textEntities`').toBeGreaterThan(-1);
    const bloque_java = puente.slice(desde, desde + 33).join('\n');
    const delPuente = [...bloque_java.matchAll(/case "([a-zA-Z]+)":/g)].map(m => m[1]);
    expect(delPuente).toEqual(['bold', 'italic', 'underline', 'strikethrough', 'spoiler', 'code', 'pre', 'blockquote', 'customEmoji', 'link']);
    for (const tipo of delPuente) expect(escribe.has(tipo), tipo).toBe(true);
    expect(bloque_java).toContain('default:throw new IllegalArgumentException();');
  });
});

describe('ronda EL · la pantalla ya sabía pintarlo', () => {
  it('el contrato nombra exactamente lo que sale del gateway', () => {
    const union = contrato.match(/export type TextEntityType = ([^;]+);/)?.[1] ?? '';
    const nombres = [...union.matchAll(/'([a-zA-Z]+)'/g)].map(m => m[1]);
    expect([...new Set(nombres)].sort()).toEqual([...new Set(tablaDelPuente().values())].sort());
  });
  it('el orden del renderista trae las dos que llevan aviso', () => {
    const order = linea(pincel, 74, 'const ORDER: TextEntityType[] = [');
    for (const tipo of ['mediaTimestamp', 'dateTime', 'cashtag', 'bankCard', 'tonAddress']) expect(order, tipo).toContain(`'${tipo}'`);
  });
  it('la marca de tiempo sale con el salto y su aviso', () => {
    const html = renderToStaticMarkup(createElement(FormattedText, {
      text: 'el gato a las 01:30',
      entities: [{ type: 'mediaTimestamp', offset: 14, length: 5, mediaTimestamp: 90 }],
    }));
    expect(html).toContain('<span class="text-mediaTimestamp" title="Reproducir desde 1:30">01:30</span>');
  });
  it('la fecha sale con su etiqueta legible', () => {
    const html = renderToStaticMarkup(createElement(FormattedText, {
      text: 'queda el 3 de noviembre',
      entities: [{ type: 'dateTime', offset: 9, length: 14, unixTime: 1_762_000_000, dateTimeType: 'absolute' }],
    }));
    expect(html).toContain('class="text-dateTime"');
    expect(/title="[^"]*\d[^"]*"/.test(html), html).toBe(true);
  });
  it('los tres textos de datos salen con su clase', () => {
    const muestras: [TextEntityType, string][] = [['cashtag', '$WRGM'], ['bankCard', '4111 1111 1111 1111'], ['tonAddress', 'EQAU3onJHwo']];
    for (const [type, text] of muestras) {
      const html = renderToStaticMarkup(createElement(FormattedText, { text, entities: [{ type, offset: 0, length: text.length }] }));
      expect(html).toBe(`<span class="text-${type}">${text}</span>`);
      expect(hojas, type).toContain(`.text-${type}`);
    }
  });
  it('la url pelada vuelve a ser clicable, que era el hueco viejo', () => {
    const html = renderToStaticMarkup(createElement(FormattedText, {
      text: 'mira https://webrom.cc/a por aquí',
      entities: [{ type: 'link', offset: 5, length: 19, url: 'https://webrom.cc/a' }],
      openUrl: () => {},
    }));
    expect(html).toContain('<a class="text-link" href="https://webrom.cc/a"');
    linea(pincel, 113, 'const safe = url ? safeUrl(url) : undefined;');
  });
});

describe('ronda EL · las fichas', () => {
  it('la ronda está escrita donde se lee', () => {
    expect(veces(validacion, 'Ronda EL web ·'), 'el bloque de la ronda en validación').toBe(1);
    expect(validacion).toContain('Despliegue de la ronda EL ·');
    expect(ficha).toContain('fromTdDraft');
    expect(plan).toContain('EK, EL, EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI)');
  });
});
