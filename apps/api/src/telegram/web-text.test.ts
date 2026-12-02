import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fromTdDraft, fromTdEntities, toTdText } from './web-text'; import { indice as indiceDe, ultimo as ultimoDe } from '../../../mobile-ui/src/agujas'; // GB: el `slice` de la tabla leía cotas que podían ser -1; la importación va en la misma línea para no mover los renglones que pincha la ronda.

/**
 * Ronda EL · el texto formateado que llega de Telegram entra entero, no recortado a dieciocho clases.
 *
 * **Qué faltaba.** `fromTdEntities` era el único camino por el que las entidades de TDLib llegan a la pantalla
 * —mensaje, pie de foto, borrador, biografía, traducción y publicación de bot—, y su tabla de lectura tenía
 * dieciocho nombres: le faltaban `cashtag`, `bankCardNumber`, `tonAddress`, `mediaTimestamp` y `dateTime`. Las
 * cinco salen de Telegram en mensajes normales —la marca de tiempo de un pie que salta al minuto dos del vídeo,
 * la fecha de una convocatoria— y el puente las proyecta todas desde `NativeSnapshot.entities` (`:515-533`), así
 * que en el navegador se veían como texto pelado: `formatting.tsx:126-131` tiene su envoltorio y su aviso
 * esperando una entidad que el gateway nunca mandaba.
 *
 * **Qué se prueba aquí.** Primero la tabla, extraída del java en lugar de copiada: cada nombre de TDLib que el
 * puente sabe traducir tiene que salir aquí con su mismo nombre de interfaz. Después los campos que cada clase
 * arrastra —`media_timestamp`, `unix_time` con su tipo de formato, `url` de la entidad pelada recortada del
 * texto, `language`, los ids de persona y de emoji— con los mismos topes de `NativeSnapshot.java:552`. Luego lo que se
 * descarta: entidad desconocida, offset negativo, longitud nula, `formattedText` que no lo es. Al final los dos
 * cuellos del camino: las cinco proyecciones de pantalla pasan el `formattedText` completo y las tres de
 * borrador pasan por el filtro de `fromTdDraft`, el que deja lo que `toTdText` sabe reescribir.
 */

const puente = readFileSync(new URL('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const esquema = readFileSync(new URL('../../node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const mapa = readFileSync(new URL('./tdlib.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const operaciones = readFileSync(new URL('./web-operations.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** `NativeSnapshot.java:519`: la cadena de ternarios que decide el nombre de interfaz de cada entidad. */
function tablaDelPuente(): Map<string, string> {
  const linea = puente.split('\n').find(row => row.includes('String type=kind instanceof TdApi.TextEntityTypeBold'));
  if (!linea) throw new Error('el puente ya no traduce las entidades con la cadena de ternarios');
  const cadena = linea.slice(indiceDe(linea, 'String type='), ultimoDe(linea, ':null;')); // GB: la tabla del puente se leía con las dos cotas crudas.
  // `split` con grupo de captura intercala el nombre con el trozo de `instanceof` que lo precede: así la
  // alternativa `TextUrl||Url`, que comparte un solo `"link"`, no pierde ninguna de sus dos clases.
  const trozos = cadena.split(/\?"([a-zA-Z]+)"/);
  const pares = new Map<string, string>();
  for (let i = 0; i + 1 < trozos.length; i += 2) {
    for (const [, clase] of [...trozos[i].matchAll(/instanceof TdApi\.(\w+)/g)]) {
      pares.set(`${clase.charAt(0).toLowerCase()}${clase.slice(1)}`, trozos[i + 1]);
    }
  }
  return pares;
}

/** Un `formattedText` de una sola entidad, con los campos que TDLib pone en cada clase. */
function una(type: Record<string, unknown>, texto = 'hola que tal', offset = 0, length = 4): TdRow[] {
  return fromTdEntities({ text: texto, entities: [{ offset, length, type }] }) as TdRow[];
}
type TdRow = Record<string, any>;

describe('ronda EL · la tabla de lectura es la del puente', () => {
  const nombres = [...tablaDelPuente().keys()];
  it('los veinticuatro nombres del esquema están, y son los del java', () => {
    const delEsquema = [...esquema.matchAll(/export type (textEntityType[A-Za-z]+) = \{/g)].map(m => m[1]);
    expect(delEsquema).toHaveLength(24);
    expect(new Set(nombres).size).toBe(24);
    expect([...nombres].sort()).toEqual([...delEsquema].sort());
  });
  it('cada nombre sale con el mismo nombre de interfaz que le pone Android', () => {
    for (const [nombre, kind] of tablaDelPuente()) {
      const rows = una({ _: nombre });
      expect(rows, nombre).toHaveLength(1);
      expect(rows[0].type, nombre).toBe(kind);
    }
  });
  it('las cinco que faltaban llegan con su nombre', () => {
    const tipos = (type: string) => (fromTdEntities({ text: 'x', entities: [{ offset: 0, length: 1, type: { _: type } }] }) as TdRow[])[0]?.type;
    expect(tipos('textEntityTypeCashtag')).toBe('cashtag');
    expect(tipos('textEntityTypeBankCardNumber')).toBe('bankCard');
    expect(tipos('textEntityTypeTonAddress')).toBe('tonAddress');
    expect(tipos('textEntityTypeMediaTimestamp')).toBe('mediaTimestamp');
    expect(tipos('textEntityTypeDateTime')).toBe('dateTime');
  });
});

describe('ronda EL · cada clase arrastra su campo, con los topes del puente', () => {
  it('la marca de tiempo trae los segundos desde las que la pantalla salta', () => {
    expect(una({ _: 'textEntityTypeMediaTimestamp', media_timestamp: 125 }, 'salta a 02:05', 8, 5)[0]).toEqual({ type: 'mediaTimestamp', offset: 8, length: 5, mediaTimestamp: 125 });
  });
  it('sin segundos enteros no hay salto que prometer', () => {
    expect(una({ _: 'textEntityTypeMediaTimestamp' })[0]).toEqual({ type: 'mediaTimestamp', offset: 0, length: 4 });
    expect(una({ _: 'textEntityTypeMediaTimestamp', media_timestamp: 2.5 })[0]).toEqual({ type: 'mediaTimestamp', offset: 0, length: 4 });
  });
  it('la fecha trae su instante y su forma de decirse', () => {
    expect(una({ _: 'textEntityTypeDateTime', unix_time: 1_700_000_000, formatting_type: { _: 'dateTimeFormattingTypeRelative' } })[0])
      .toEqual({ type: 'dateTime', offset: 0, length: 4, unixTime: 1_700_000_000, dateTimeType: 'relative' });
    expect(una({ _: 'textEntityTypeDateTime', unix_time: 1_700_000_000, formatting_type: { _: 'dateTimeFormattingTypeAbsolute' } })[0].dateTimeType).toBe('absolute');
    // `formatting_type` puede venir nulo, y el esquema lo dice: entonces la pantalla pinta el texto tal cual.
    expect(una({ _: 'textEntityTypeDateTime', unix_time: 1_700_000_000 })[0]).toEqual({ type: 'dateTime', offset: 0, length: 4, unixTime: 1_700_000_000 });
  });
  it('la url de la entidad con destino propio, recortada como `limit`', () => {
    expect(una({ _: 'textEntityTypeTextUrl', url: 'https://webrom.cc/a' })[0].url).toBe('https://webrom.cc/a');
    expect(una({ _: 'textEntityTypeTextUrl', url: 'x'.repeat(2049) })[0].url).toBe(`${'x'.repeat(2048)}…`);
  });
  it('la url pelada se corta del texto, que es lo que hace `:523`', () => {
    expect(una({ _: 'textEntityTypeUrl' }, 'mira https://webrom.cc/a aquí', 5, 19)[0]).toEqual({ type: 'link', offset: 5, length: 19, url: 'https://webrom.cc/a' });
    // Fuera del texto no hay substring posible, así que la entidad se queda sin dirección y sin clic.
    expect(una({ _: 'textEntityTypeUrl' }, 'corto', 0, 99)[0]).toEqual({ type: 'link', offset: 0, length: 99 });
  });
  it('el idioma del bloque de código, vacío fuera y largo recortado', () => {
    expect(una({ _: 'textEntityTypePreCode', language: 'typescript' })[0].language).toBe('typescript');
    expect(una({ _: 'textEntityTypePreCode', language: '   ' })[0]).toEqual({ type: 'preCode', offset: 0, length: 4 });
    expect(una({ _: 'textEntityTypePreCode', language: 'l'.repeat(33) })[0].language).toBe(`${'l'.repeat(32)}…`);
  });
  it('la persona y el emoji personalizado viajan en cadena, como en el puente', () => {
    expect(una({ _: 'textEntityTypeMentionName', user_id: '9007199254740993' })[0].userId).toBe('9007199254740993');
    expect(una({ _: 'textEntityTypeCustomEmoji', custom_emoji_id: 42 })[0].customEmojiId).toBe('42');
  });
});

describe('ronda EL · lo que no es una entidad conocida no pasa', () => {
  it('las clases que TDLib no define se descartan', () => {
    expect(fromTdEntities({ text: 'x', entities: [{ offset: 0, length: 1, type: { _: 'textEntityTypeQuote' } }] })).toEqual([]);
    expect(fromTdEntities({ text: 'x', entities: [{ offset: 0, length: 1 }] })).toEqual([]);
    expect(fromTdEntities({ text: 'x', entities: [null] })).toEqual([]);
  });
  it('offset y longitud tienen que ser un trozo de verdad', () => {
    for (const forma of [{ offset: -1, length: 2 }, { offset: 0, length: 0 }, { offset: 0, length: -3 }, { offset: 1.5, length: 2 }, { offset: 0, length: 2.5 }]) {
      expect(fromTdEntities({ text: 'hola', entities: [{ ...forma, type: { _: 'textEntityTypeBold' } }] }), JSON.stringify(forma)).toEqual([]);
    }
  });
  it('sin `formattedText` no hay nada que proyectar', () => {
    expect(fromTdEntities(undefined)).toEqual([]);
    expect(fromTdEntities(null)).toEqual([]);
    expect(fromTdEntities('hola')).toEqual([]);
    expect(fromTdEntities({ text: 'hola' })).toEqual([]);
    expect(fromTdEntities({ entities: [{ offset: 0, length: 1, type: { _: 'textEntityTypeBold' } }] })).toHaveLength(1);
  });
  it('varias entidades salen en su orden y cada una con lo suyo', () => {
    const rows = fromTdEntities({
      text: 'mira https://webrom.cc/a el 01:30',
      entities: [
        { offset: 5, length: 19, type: { _: 'textEntityTypeUrl' } },
        { offset: 28, length: 5, type: { _: 'textEntityTypeMediaTimestamp', media_timestamp: 90 } },
        { offset: 0, length: 4, type: { _: 'textEntityTypeBold' } },
      ],
    }) as TdRow[];
    expect(rows.map(row => row.type)).toEqual(['link', 'mediaTimestamp', 'bold']);
    expect(rows[1].mediaTimestamp).toBe(90);
  });
});

describe('ronda EL · el camino entero', () => {
  it('las cinco proyecciones de pantalla pasan el `formattedText`, no solo sus entidades', () => {
    const llamadas = `${mapa}\n${operaciones}`.match(/fromTdEntities\([^)]*\)/g) ?? [];
    expect(llamadas).toEqual([
      'fromTdEntities(message.content?.text ?? message.content?.caption)',
      'fromTdEntities(full.bio)',
      'fromTdEntities(full.bio)',
      'fromTdEntities(result)',
      'fromTdEntities(item.content?.text)',
    ]);
    for (const llamada of llamadas) expect(llamada, llamada).not.toMatch(/\.entities\)$/);
  });
  it('las tres de borrador van por el camino que vuelve a casa', () => {
    const llamadas = `${mapa}\n${operaciones}`.match(/fromTdDraft\([^)]*\)/g) ?? [];
    expect(llamadas).toEqual([
      'fromTdDraft(chat.draft_message?.content?.text)',
      'fromTdDraft(topic.draft_message?.content?.text)',
      'fromTdDraft(result.draft_message?.content?.text)',
    ]);
  });
  it('el borrador se queda con lo que `toTdText` sabe reescribir', () => {
    const texto = '#tema mira https://webrom.cc/a a las 01:30';
    const formatted = {
      text: texto,
      entities: [
        { offset: 0, length: 5, type: { _: 'textEntityTypeHashtag' } },
        { offset: 6, length: 4, type: { _: 'textEntityTypeBold' } },
        { offset: 11, length: 19, type: { _: 'textEntityTypeUrl' } },
        { offset: 37, length: 5, type: { _: 'textEntityTypeMediaTimestamp', media_timestamp: 90 } },
        { offset: 6, length: 24, type: { _: 'textEntityTypeCustomEmoji', custom_emoji_id: '9' } },
      ],
    };
    expect(fromTdEntities(formatted).map(row => row.type)).toEqual(['hashtag', 'bold', 'link', 'mediaTimestamp', 'customEmoji']);
    expect(fromTdDraft(formatted).map(row => row.type)).toEqual(['bold', 'link', 'customEmoji']);
    // Lo que sale del borrador entra en el mensaje sin que nadie lo rechace.
    expect(() => toTdText(texto, fromTdDraft(formatted))).not.toThrow();
    expect(() => toTdText(texto, fromTdEntities(formatted))).toThrow('El texto o sus entidades de formato no son válidos.');
  });
  it('un pie de foto con marca de tiempo se proyecta desde el caption', () => {
    const filas = fromTdEntities({ text: 'empieza en 00:12', entities: [{ offset: 11, length: 5, type: { _: 'textEntityTypeMediaTimestamp', media_timestamp: 12 } }] }) as TdRow[];
    expect(filas).toEqual([{ type: 'mediaTimestamp', offset: 11, length: 5, mediaTimestamp: 12 }]);
  });
});

describe('ronda EL · escribir sigue siendo lo que se compone', () => {
  it('el mapa de escritura no acepta las clases que nadie teclea', () => {
    for (const type of ['dateTime', 'mediaTimestamp', 'cashtag', 'bankCard', 'tonAddress']) {
      expect(() => toTdText('hola', [{ type, offset: 0, length: 4 }]), type).toThrow('El texto o sus entidades de formato no son válidos.');
    }
  });
  it('y mantiene las trece que la pantalla sí produce', () => {
    const delEsquema = new Set([...esquema.matchAll(/export type (textEntityType[A-Za-z]+) = \{/g)].map(m => m[1]));
    const tipos = ['bold', 'italic', 'underline', 'strikethrough', 'spoiler', 'code', 'pre', 'preCode', 'blockquote', 'expandableBlockquote', 'mentionName', 'customEmoji', 'link'];
    const nombres: Record<string, string> = {};
    for (const type of tipos) {
      const extra = type === 'link' ? { url: 'https://webrom.cc' } : type === 'preCode' ? { language: 'ts' } : type === 'mentionName' ? { userId: '7' } : type === 'customEmoji' ? { customEmojiId: '9' } : {};
      const formatted = toTdText('hola que tal', [{ type, offset: 0, length: 4, ...extra }]);
      expect(formatted.text).toBe('hola que tal');
      expect(formatted.entities).toHaveLength(1);
      nombres[type] = formatted.entities[0].type._;
      expect(delEsquema.has(nombres[type]), `${type} → ${nombres[type]}`).toBe(true);
    }
    // Los dos nombres que el mapa no puede deducir de la tinta del teclado: la cita va a `TextUrl` y la
    // comilla alta es `BlockQuote`, con la Q mayúscula que TDLib escribe.
    expect(nombres).toMatchObject({ link: 'textEntityTypeTextUrl', blockquote: 'textEntityTypeBlockQuote', expandableBlockquote: 'textEntityTypeExpandableBlockQuote' });
    expect(tipos).toHaveLength(13);
  });
});
