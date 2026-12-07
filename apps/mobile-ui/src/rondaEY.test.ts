import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EY: la línea con la que Android nombra el contenido que no tiene pie de foto baja por fin a la web.
 *
 * **Qué faltaba.** El catálogo de `extractContent` conocía cinco de los doce brazos que el puente escribe: la
 * historia compartida, la ubicación en vivo, el emoji animado, el dado con apuesta y el regalo salían en la fila
 * y en la lista de chats con «Contenido no compatible todavía.», y el lugar, el contacto, el dado, el juego, la
 * factura y la ubicación con las frases que la web se había puesto a sí misma. `MessageExtras.summary:14-35` es
 * el sitio del teléfono que las nombra, `NativeSnapshot.caption:487` añade el regalo y `TdSession.text:1406` la
 * factura; la tarjeta de la pantalla estaba escrita desde la ronda CX, pero la línea no.
 *
 * **Qué se prueba aquí.** Los diez descriptores del puente, leídos de su renglón y comparados con los brazos del
 * módulo nuevo; las cinco frases planas letra por letra; las comas de las que el módulo copia su recorte (2048,
 * `En curso`, los dos nombres del contacto) sacadas de su renglón java en lugar de transcritas; el orden real de
 * `NativeSnapshot.caption`, que es lo que hace que el juego y la multimedia de pago lleven su pie delante; el
 * defecto del `FormattedText` pelado que la ronda venía arrastrando; y las tres cosas que la web no puede copiar.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const extras = texto(`${javaDir}MessageExtras.java`).split('\n');
const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const sesion = texto(`${javaDir}TdSession.java`).split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const modulo = texto('../../api/src/telegram/web-summary.ts').split('\n');
const patrocinado = texto('../../api/src/telegram/web-sponsor.ts').split('\n');
const pruebas = texto('../../api/src/telegram/web-summary.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Los diez descriptores que `MessageExtras.summary:15-33` prueba con `instanceof`, en su orden. */
function brazosJava(): string[] {
  return [...tramo(extras, 15, 33).matchAll(/instanceof TdApi\.Message(\w+)/g)].map(m => `message${m[1]}`);
}
/** Los brazos que el módulo nombra, leídos de sus `if (kind === …)`. */
function brazosWeb(): string[] {
  const desde = modulo.findIndex(fila => fila.startsWith('export function summaryLine')) + 1;
  return [...tramo(modulo, desde, modulo.length).matchAll(/kind === '(message\w+)'/g)].map(m => m[1]);
}
/** Los brazos que el catálogo del gateway despacha por esta función, caso a caso y sin contar los que caen al `default`. */
function brazosMapa(): string[] {
  const desde = mapa.findIndex(fila => fila.startsWith('export function extractContent')) + 1;
  const hasta = mapa.findIndex((fila, i) => i >= desde && fila === '  }');
  const nombres: string[] = [];
  for (const fila of tramo(mapa, desde, hasta).split('\n').filter(f => f.includes('summaryLine(content)'))) {
    const partes = fila.split(/case '(message\w+)'/).slice(1); // [nombre, resto, nombre, resto, …]
    for (let i = 0; i < partes.length; i += 2) {
      // Un `case` encadenado deja como resto dos puntos pelados: hereda el `return` del siguiente.
      if (partes[i] && (partes[i + 1]?.includes('summaryLine(content)') || /^:\s*$/.test(partes[i + 1] ?? ''))) nombres.push(partes[i]);
    }
  }
  return [...new Set(nombres)];
}

describe('los doce brazos, leídos del renglón que los escribe', () => {
  it('el catálogo del puente vive entero entre los renglones 14 y 35', () => {
    linea(extras, 14, 'static String summary(TdApi.MessageContent content) {');
    linea(extras, 126, 'return null;');
    expect(brazosJava()).toEqual([
      'messageLocation', 'messageLiveLocation', 'messageVenue', 'messageContact', 'messageAnimatedEmoji',
      'messageDice', 'messageStakeDice', 'messageGame', 'messageStory', 'messageUnsupported',
    ]);
    expect(tramo(extras, 15, 33).match(/instanceof/g)).toHaveLength(10);
  });

  it('el módulo nombra los diez del puente y los dos que el puente escribe más arriba', () => {
    expect(brazosWeb()).toEqual([...brazosJava(), 'messageGift', 'messageInvoice']);
    // El regalo sale en `caption:487`, antes de bajar a `TdSession.text`, y la factura en `text:1406`.
    linea(ficha, 487, 'if(content instanceof TdApi.MessageGift)return "Regalo de Telegram"');
    linea(sesion, 1406, 'if (message.content instanceof TdApi.MessageInvoice) return "Solicitud de pago";');
    linea(sesion, 1392, 'gift.text.text.isEmpty()?"Regalo de Telegram":gift.text.text');
  });

  it('cada brazo del módulo tiene su caso en el catálogo, y al revés', () => {
    expect(brazosMapa().sort()).toEqual(brazosWeb().sort());
    expect(modulo.join('\n').match(/kind === '(message\w+)'/g)).toHaveLength(12);
    expect(pruebas).toContain('el catálogo de la fila, con los brazos que le faltaban');
  });

  it('las cinco frases planas son las mismas letras', () => {
    for (const [at, frase] of [
      [15, 'Ubicación'], [16, 'Ubicación en vivo'],
      [33, 'Esta versión de TDLib no puede leer el contenido de este mensaje.'],
    ] as [number, string][]) {
      linea(extras, at, `return "${frase}";`);
      expect(modulo.join('\n'), `el módulo perdió «${frase}»`).toContain(`'${frase}'`);
    }
    expect(linea(ficha, 487, '"Regalo de Telegram"')).toContain('TdApi.MessageGift');
    expect(linea(sesion, 1406, '"Solicitud de pago"')).toContain('TdApi.MessageInvoice');
  });

  it('las cuatro frases armadas salen de las mismas piezas', () => {
    linea(extras, 19, 'return venue == null ? "Lugar" : text(venue.title, "Lugar");');
    linea(extras, 23, 'return "Contacto · " + contactName(contact);');
    linea(extras, 26, 'return text(((TdApi.MessageDice) content).emoji, "🎲") + " · " + result(');
    linea(extras, 27, 'return "🎲 Dado con apuesta · " + result(');
    linea(extras, 32, 'viaMention ? "Mención en una historia" : "Historia compartida"');
    const hoja = modulo.join('\n');
    for (const pedazo of ["'Lugar'", '`Contacto · ${contactName(content.contact)}`', "'🎲'", ' · ${resultado(content.value)}', '🎲 Dado con apuesta ·', 'Mención en una historia', 'Historia compartida']) {
      expect(hoja, `el módulo dejó de armar ${pedazo}`).toContain(pedazo);
    }
  });
});

describe('las comas de las que el módulo copia su recorte', () => {
  it('el texto del puente se corta en 2048 con punto suspensivo', () => {
    linea(extras, 136, 'value == null || value.isBlank() ? fallback : NativeSnapshot.limit(value, 2048)');
    linea(ficha, 552, 'text.substring(0,size)+"…"');
    linea(modulo, 18, 'recorta(valor, 2048)');
    // `recorta` es el mismo techo con la misma elipsis que la ronda EW dejó en el módulo de texto.
    linea(texto('../../api/src/telegram/web-text.ts').split('\n'), 59, "export const recorta = (valor: string, max: number) => (valor.length > max ? `${valor.slice(0, max)}…` : valor);");
  });

  it('un dado que todavía no cayó no es un cero', () => {
    linea(extras, 135, 'value > 0 ? Integer.toString(value) : "En curso"');
    linea(modulo, 24, 'Number.isFinite(numero) && numero > 0');
    linea(modulo, 24, "'En curso'");
    expect(pruebas).toContain('un valor imposible no se convierte en número');
  });

  it('el nombre del contacto son las dos cadenas, o la palabra suelta', () => {
    linea(extras, 137, 'private static String contactName(TdApi.Contact contact)');
    linea(extras, 138, 'if (contact == null) return "Contacto";');
    linea(extras, 139, '(text(contact.firstName, "") + " " + text(contact.lastName, "")).trim(), "Contacto"');
    linea(modulo, 29, "if (!contact) return 'Contacto';");
    linea(modulo, 30, "`${texto(contact.first_name, '')} ${texto(contact.last_name, '')}`.trim()");
  });

  it('el regalo no mira su texto, porque el caption lo corta antes', () => {
    // `caption:487` escribe la palabra plana y vuelve, así que `text:1392` no se alcanza desde la fila.
    linea(ficha, 485, 'TdApi.FormattedText formatted=formatted(content);');
    linea(ficha, 486, 'if(formatted!=null&&formatted.text!=null');
    linea(modulo, 57, "if (kind === 'messageGift') return 'Regalo de Telegram';");
    expect(tramo(modulo, 55, 58)).not.toContain('content.text');
  });

  it('el juego lleva su texto delante y su título detrás', () => {
    linea(ficha, 511, 'if(content instanceof TdApi.MessageGame){TdApi.Game game=((TdApi.MessageGame)content).game;return game==null?null:game.text;}');
    linea(ficha, 486, '(!(content instanceof TdApi.MessageGame)||!formatted.text.isBlank())');
    linea(extras, 30, 'return game == null ? "Juego de Telegram" : text(game.title, "Juego de Telegram");');
    linea(modulo, 51, 'const dicho = str(content.game?.text?.text);');
    linea(modulo, 53, "return texto(content.game?.title, 'Juego de Telegram');");
  });
});

describe('el orden del puente, reproducido en la fila', () => {
  it('la línea del puente entra después del regalo, del rich y de la lista', () => {
    linea(sesion, 1393, 'TdApi.MessageRichMessage');
    linea(sesion, 1394, 'TdApi.MessageChecklist');
    linea(sesion, 1399, 'String extra = MessageExtras.summary(message.content);');
    linea(sesion, 1400, 'if (extra != null) return extra;');
    linea(sesion, 1401, 'TdApi.FormattedText formatted = NativeSnapshot.formatted(message.content);');
    linea(sesion, 1408, 'return "Contenido del mensaje no disponible";');
  });

  it('el catálogo llama a la línea en los doce casos y en ninguno más', () => {
    expect(mapa.join('\n').match(/summaryLine\(content\)/g)).toHaveLength(8);
    for (const at of [171, 172, 173, 184, 185, 186, 192]) {
      expect(mapa[at - 1], `el renglón ${at} dejó de llamar a la línea`).toContain('summaryLine(content)');
    }
    // La multimedia de pago no pasa por aquí: `formatted:510` le pone el pie delante.
    linea(mapa, 192, "case 'messagePaidMedia': return shown('Multimedia de pago', content.caption);");
    linea(ficha, 510, 'if(content instanceof TdApi.MessagePaidMedia)return ((TdApi.MessagePaidMedia)content).caption;');
  });

  it('el pie del `FormattedText` se lee pelado, que es como TDLib lo manda', () => {
    linea(ficha, 505, 'if(content instanceof TdApi.MessagePhoto)return ((TdApi.MessagePhoto)content).caption;');
    linea(ficha, 508, 'if(content instanceof TdApi.MessageDocument)return ((TdApi.MessageDocument)content).caption;');
    linea(ficha, 486, 'if(formatted!=null&&formatted.text!=null');
    linea(texto(tdlibJava).split('\n'), 26433, 'public String text;');
    expect(linea(mapa, 145, "typeof caption?.text === 'string' ? caption.text")).toContain(": '').trim();");
    expect(linea(mapa, 150, "const pie = typeof caption?.text === 'string'")).toContain("pie.trim() || String(name ?? '').trim() || fallback");
    // El patrocinado leía el pie anidado igual que la fila: la misma coma, el mismo arreglo.
    linea(patrocinado, 35, "typeof content.caption?.text === 'string' ? content.caption.text");
    expect(pruebas).toContain('el pie del puente por fin se lee en la fila');
  });

  it('el documento pierde su nombre cuando tiene pie, como en el teléfono', () => {
    linea(sesion, 1388, '.document.fileName==null||((TdApi.MessageDocument)message.content).document.fileName.isEmpty()?"Documento"');
    linea(mapa, 169, "case 'messageDocument': return named('Documento', content.document?.file_name, content.caption);");
    expect(pruebas).toContain("caption: { _: 'formattedText', text: 'El temario' }");
  });

  it('la fila y la previsualización siguen por el puente de siempre', () => {
    linea(mapa, 341, 'text: dicho ?? content.text,');
    // La lista lee la misma línea: `lastText` sale de `extractContent` y `preview` lo reescribe sin inventar nada.
    expect(tramo(mapa, 406, 409)).toContain("serviceText(last, accountId, lookup.senderName) || extractContent(last.content).text");
    linea(mapa, 455, "preview: previewText(lastText) || 'Sin mensajes recientes'");
    linea(ficha, 91, 'put("preview",caption(chat.lastMessage))');
    linea(ficha, 145, '"text",caption(message)');
    expect(texto('../../../packages/telegram/src/web-state.ts')).toContain('...message.web');
  });
});

describe('lo que la web no puede copiar del teléfono', () => {
  it('el descriptor va en camelCase y los campos en snake_case', () => {
    // El puente prueba clases de Java; el gateway lee el JSON de TDLib, que escribe los campos con guion bajo.
    const codigo = modulo.filter(fila => !/^\s*(\/\/|\/?\*)/.test(fila)).join('\n');
    expect(codigo).not.toContain('instanceof');
    expect(codigo).not.toContain('firstName');
    for (const clave of ['first_name', 'last_name', 'via_mention', 'messageStakeDice', 'messageAnimatedEmoji']) {
      expect(codigo, `al módulo se le fue ${clave}`).toContain(clave);
    }
  });

  it('la reserva de la web sigue siendo la suya', () => {
    // El paraguas del teléfono («Contenido del mensaje no disponible») está en la firma como reserva del módulo,
    // pero la fila del catálogo nunca lo alcanza: lo que ninguno nombra sigue disculpándose como hasta ahora.
    linea(mapa, 154, "'Contenido no compatible todavía.'");
    expect(mapa.join('\n')).not.toContain('Contenido del mensaje no disponible');
    linea(modulo, 40, "fallback = 'Contenido del mensaje no disponible'");
  });

  it('el sticker no pasa por el pie, aunque traiga uno', () => {
    // `text:1391` lee el emoji del `Sticker` sin mirar `formatted`, así que el catálogo tampoco lo mira.
    linea(sesion, 1391, '.sticker.emoji==null?"Sticker":((TdApi.MessageSticker)message.content).sticker.emoji');
    linea(mapa, 169, "case 'messageSticker': return named('Sticker', content.sticker?.emoji);");
    expect(pruebas).toContain('El sticker no pasa por `formatted`, así que su emoji se lee aunque traiga pie.');
  });

  it('la cadena de relleno del puente no tiene nada que arreglar aquí', () => {
    // `NativeSnapshot:115-118` cambia la previsualización cuando `caption` sale vacío. Eso solo pasa con un
    // `MessageText` sin texto (`text:1385`), y el catálogo de la web escribe «Mensaje vacío.» en ese caso, así
    // que la cadena del teléfono nunca se alcanzaría. Se deja como está, sin copiar ni fingir su «Mensaje».
    linea(ficha, 115, 'if(chat.lastMessage!=null&&caption(chat.lastMessage).isEmpty()){');
    linea(sesion, 1385, 'if (message.content instanceof TdApi.MessageText) return ((TdApi.MessageText) message.content).text.text;');
    linea(mapa, 158, "return { text: text || 'Mensaje vacío.', kind: 'text' };");
    expect(modulo.join('\n')).not.toContain('Mensaje vacío');
    expect(modulo.join('\n')).not.toContain("'Mensaje'");
  });

  it('los ocho brazos que la ronda DG ancló siguen en su renglón', () => {
    for (const [at, fun] of [[163, 'shown'], [164, 'shown'], [165, 'shown'], [166, 'shown'], [169, 'named']] as [number, string][]) {
      expect(mapa[at - 1], `el renglón ${at} dejó de llamar a ${fun}`).toMatch(new RegExp(`case 'message\\w+': return ${fun}\\('`));
    }
    // La nota de voz y el videomensaje no tienen pie que leer: siguen con su palabra, como los escribió DG.
    linea(mapa, 167, "case 'messageVoiceNote': return { text: 'Nota de voz', kind: 'unsupported' };");
    linea(mapa, 168, "case 'messageVideoNote': return { text: 'Videomensaje', kind: 'unsupported' };");
    linea(mapa, 21, "import { summaryLine } from './web-summary';");
    expect(linea(mapa, 21, "from './web-service'")).toContain("summaryLine");
  });
});

describe('ronda EY · las fichas', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda EY'), indiceDe(validacion, '### Despliegue de la ronda EX', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda EY web'), indiceDe(validacion, '### Despliegue de la ronda EY', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda EY web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda EY web · la línea con la que Android nombra cada contenido, bajada a la fila · 28 de noviembre de 2026');
    // Las rondas suben y los despliegues bajan: EY va detrás de EX y delante de su viaje.
    expect(validacion.indexOf('### Ronda EX web')).toBeLessThan(validacion.indexOf('### Ronda EY web'));
    expect(validacion.indexOf('### Ronda EY web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EX'));
    expect(capas).toContain('la línea con la que Android nombra los contenidos sin pie de foto (ronda EY)');
    expect(capas).toContain('Antes de EY, la ronda EX baja a la fila del chat');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(plan).toContain('EY baja a la fila del chat la línea con la que Android nombra los contenidos que no tienen pie de foto.');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    // Las seis frases inventadas y los seis contenidos sin brazo, contados sobre el archivo desplegado en EX.
    for (const frase of ['«Ubicación compartida.»', '«Lugar compartido.»', '«Contacto compartido.»', '«Dado o animación de Telegram.»', '«Juego de Telegram.»', '«Factura de Telegram.»']) {
      expect(ronda, `la ficha olvidó ${frase}`).toContain(frase);
    }
    for (const tipo of ['messageStory', 'messageLiveLocation', 'messageAnimatedEmoji', 'messageStakeDice', 'messageGift', 'messagePaidMedia']) {
      expect(ronda, `la ficha olvidó ${tipo}`).toContain(tipo);
    }
    for (const medida of ['**141** renglones', '**60** renglones, **3.739** bytes', '**2.048**', '**12** brazos', '**294 archivos / 6253 pruebas**', '**60 archivos / 1774 pruebas**', '**4374 en 220**', '**2.362** renglones', '**5.440** citas', '**19 podridas · 4 huecos · 5 amb-pedidas**']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    // La reserva del teléfono no se cuela en el catálogo, y el defecto del pie queda nombrado.
    expect(ronda).toContain('`TdApi.java:26433`');
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('`rondaDG.test.ts`: `:308`');
  });

  it('la ficha del viaje mide los tres archivos que subieron', () => {
    expect(cuenta(validacion, '### Despliegue de la ronda EY ·'), 'la ficha del viaje').toBe(1);
    expect(validacion.indexOf('### Despliegue de la ronda EY')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EX'));
    const bloques: [string, string, number, number][] = [
      ['apps/api/src/telegram/web-summary.ts', '../../api/src/telegram/web-summary.ts', 60, 3_739],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 147_742],
      ['apps/api/src/telegram/web-sponsor.ts', '../../api/src/telegram/web-sponsor.ts', 149, 7_872],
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
    expect(viaje).toContain('{"files":58,"differences":[]}');
    expect(viaje).toContain('pre-deploy-EY-20261128-051928.zip');
    expect(viaje).toContain('**645.410**');
    expect(viaje).toContain('084ca63fd65302d60debe7f22e827fd16e21f37e38c24c101025ee4dd1c1f56c');
    // Nada del paquete cambió: la pestaña sigue montada sobre el bloque que publicaron ER, ES, ET, EU, EV, EW y EX.
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('cero retrabajo');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('mismo nombre y el mismo hash que publicaron ER, ES, ET, EU, EV, EW y EX');
    expect(viaje).toContain('4968');
    expect(viaje).toContain('05:19:47');
  });
});
