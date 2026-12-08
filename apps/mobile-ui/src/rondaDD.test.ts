import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canDelete, canRetry, deleteProblem, noticeOf, retryProblem, waiting } from './unsentMessages';
import type { Message, UnsentInfo } from './contract';
import { indice as indiceDe } from './agujas';

/**
 * Ronda DD: el mensaje propio que Telegram todavía no tiene por buenos, del brazo web a la fila de la pantalla.
 *
 * **Qué faltaba.** Android atiende las dos órdenes desde `NativeBridge.java:836-837` —`retryUnsent` (línea 4653) y
 * `deleteUnsent` (línea 4669)— y la pantalla compartida ya las llama y ya muestra el aviso: `UnsentActions.tsx`
 * existe desde la ronda K y su modelo `unsentMessages.ts` es espejo de `UnsentMessages.java`. Al puente web le
 * pasaban dos cosas: `mapTdMessage` no proyectaba `unsent`, así que ninguna fila salía pendiente ni fallida en el
 * navegador, y `message.retry` / `message.unsent.delete` no tenían brazo.
 *
 * **Qué se prueba aquí.** Ninguna frase está copiada a mano: las ocho negativas se leen de la línea java que las
 * escribe y se buscan, carácter a carácter, en la salida del espejo de la interfaz y en el módulo del puente. El
 * orden de las guardas se compara con el cuerpo java, que es lo que decide qué oye la persona primero. Se comprueba
 * además el viaje completo de la marca —TDLib → `tdlib.ts` → `web-state.ts` → contrato → pantalla— y que los dos
 * nombres están declarados una sola vez en las tres capas.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rows = (path: string) => text(path).split(/\r?\n/);
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const reglas = rows(`${javaDir}UnsentMessages.java`);
const instantanea = rows(`${javaDir}NativeSnapshot.java`);
const politica = text(`${javaDir}BridgePolicy.java`);
const modulo = text('../../api/src/telegram/web-unsent.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const sesion = text('../../api/src/telegram/tdlib.ts');
const estado = text('../../../packages/telegram/src/web-state.ts');
const borde = text('../../edge/src/index.ts');
const criba = text('../../../scripts/check-web-parity.mjs');
const espejo = text('./unsentMessages.ts');
const acciones = text('./UnsentActions.tsx');
const contrato = text('./contract.ts');

/** La frase entre comillas que la línea java citada pronuncia. */
function dicho(filas: string[], numero: number, marcador = ''): string {
  const linea = filas[numero - 1] ?? '';
  const desde = marcador ? linea.indexOf(marcador) : 0;
  expect(desde, `la línea ${numero} ya no menciona «${marcador}»`).toBeGreaterThanOrEqual(0);
  const cita = /"([^"]+)"/.exec(linea.slice(desde));
  if (!cita) throw new Error(`la línea ${numero} no dice ninguna frase`);
  return cita[1];
}

/** Las nueve claves del aviso, como las puso la clase java y como las mira la interfaz. */
const CLAVES = ['pending', 'code', 'telegram', 'canRetry', 'anotherSender', 'otherQuote', 'dropsReply', 'stars', 'wait'];
const fila = (over: Partial<UnsentInfo> = {}): UnsentInfo => ({
  pending: false, code: 0, telegram: '', canRetry: true, anotherSender: false, otherQuote: false, dropsReply: false, stars: '0', wait: 0, ...over,
});
const mensaje = (over: Partial<Message> = {}): Message => ({
  id: '7', chatId: '100', sender: 'Tú', text: 'hola', date: 1_700_000_000, outgoing: true, status: 'failed',
  edited: false, reactions: [], unsent: fila(), ...over,
});
/** Las claves declaradas en una `interface` de texto, en el orden en que están escritas. */
const clavesDe = (fuente: string, interfaz: string): string[] => {
  const cuerpo = new RegExp(`interface ${interfaz}[^{]*\\{([^}]*)\\}`).exec(fuente)?.[1] ?? '';
  return [...cuerpo.matchAll(/([a-zA-Z]+)\??:/g)].map(match => match[1]);
};

describe('ronda DD · las negativas son las mismas tres veces', () => {
  const casos: [string, () => string | undefined, number][] = [
    ['un mensaje recibido no se reintenta', () => retryProblem(mensaje({ outgoing: false })), 90],
    ['un pendiente no se duplica', () => retryProblem(mensaje({ unsent: fila({ pending: true }) })), 92],
    ['lo que ya está en Telegram no se reintenta', () => retryProblem(mensaje({ unsent: undefined })), 94],
    ['Telegram no admite reintentar', () => retryProblem(mensaje({ unsent: fila({ canRetry: false }) })), 95],
    ['hay que cambiar de remitente', () => retryProblem(mensaje({ unsent: fila({ anotherSender: true }) })), 98],
    ['hay que cambiar de cita', () => retryProblem(mensaje({ unsent: fila({ otherQuote: true }) })), 99],
    ['un mensaje recibido no se quita', () => deleteProblem(mensaje({ outgoing: false, unsent: undefined })), 128],
    ['lo que ya llegó no se quita por aquí', () => deleteProblem(mensaje({ unsent: undefined })), 129],
  ];

  it.each(casos)('%s: la frase es la de la línea java', (_nombre, resolver, numero) => {
    const frase = dicho(reglas, numero);
    expect(resolver()).toBe(frase);
    expect(modulo, `web-unsent.ts no tiene «${frase}»`).toContain(frase);
    expect(espejo, `unsentMessages.ts no tiene «${frase}»`).toContain(frase);
  });

  it('las dos negativas que solo pronuncia el puente están en su módulo', () => {
    expect(modulo).toContain(`'${dicho(puente, 4650)}'`);
    expect(modulo).toContain(`'${dicho(puente, 488, 'answer.fail')}'`);
    expect(modulo).toContain(`'${dicho(puente, 4678)}'`);
  });

  it('el coste en Stars se dice con las dos mitades de la clase', () => {
    const [prefijo, sufijo] = [...reglas[96].matchAll(/"([^"]+)"/g)].map(match => match[1]);
    expect(retryProblem(mensaje({ unsent: fila({ stars: '40' }) }))).toBe(`${prefijo}40${sufijo}`);
    expect(modulo).toContain(`${prefijo}\${stars}${sufijo}`);
    // `UnsentMessages.java:96`: el coste se lee del fallo, y 0 no es una negativa.
    expect(retryProblem(mensaje({ unsent: fila({ stars: '0' }) }))).toBeUndefined();
    expect(canRetry(mensaje({ unsent: fila({ stars: '40' }) }))).toBe(false);
  });

  it('un pendiente sí se quita, que es la vía normal de cancelar un envío propio', () => {
    const pendiente = mensaje({ status: 'pending', unsent: fila({ pending: true }) });
    expect(deleteProblem(pendiente)).toBeUndefined();
    expect(canDelete(pendiente)).toBe(true);
    expect(canRetry(pendiente)).toBe(false);
  });
});

describe('ronda DD · el orden de las guardas es el medido', () => {
  const orden = ['Solo puedes reintentar mensajes que enviaste tú.', 'Telegram sigue intentando enviar este mensaje.', 'Este mensaje ya está en Telegram.', 'Telegram no admite reintentar este mensaje.', 'Telegram solo permite enviarlo otra vez a nombre de otro remitente del chat.', 'Telegram solo permite enviarlo otra vez con una cita distinta'];
  /** El texto desde una firma hasta el final del archivo: lo que la prueba mira es el orden dentro del método. */
  const desde = (fuente: string, firma: string) => {
    const inicio = fuente.indexOf(firma);
    expect(inicio, firma).toBeGreaterThan(-1);
    return fuente.slice(inicio);
  };

  it('el orden de las seis negativas es el del método java', () => {
    const cuerpo = desde(reglas.join('\n'), 'static String retryProblem');
    const sitios = orden.map(frase => cuerpo.indexOf(frase));
    expect(sitios.every(posicion => posicion >= 0), 'falta alguna frase').toBe(true);
    expect(sitios).toEqual([...sitios].sort((left, right) => left - right));
    // El puente no repite las frases: las nombra con constantes, y el orden se sigue mirando las constantes.
    const portada = desde(modulo, 'export function retryProblem');
    const marcas = ['UNSENT_INCOMING', 'UNSENT_PENDING', 'UNSENT_ALREADY_SENT', 'UNSENT_NO_RETRY', 'UNSENT_SENDER', 'UNSENT_QUOTE']
      .map(nombre => portada.indexOf(nombre));
    expect(marcas.every(posicion => posicion >= 0), 'falta alguna guarda').toBe(true);
    expect(marcas).toEqual([...marcas].sort((left, right) => left - right));
  });

  it('el espejo de la interfaz respeta las mismas precedencias', () => {
    // La fila solo existe cuando el envío está esperando, así que «ya está en Telegram» se decide antes y no cambia nada.
    const cuerpo = desde(espejo, 'export function retryProblem');
    const sitios = ['!message.outgoing', 'info.pending', '!info.canRetry', 'Number(info.stars) > 0', 'info.anotherSender', 'info.otherQuote'].map(bandera => cuerpo.indexOf(bandera));
    expect(sitios.every(posicion => posicion >= 0)).toBe(true);
    expect(sitios).toEqual([...sitios].sort((left, right) => left - right));
  });

  it('el Stars va antes que las dos condiciones de forma, como en la clase', () => {
    const cuerpo = reglas.slice(87, 101).join('\n');
    expect(cuerpo.indexOf('requiredPaidMessageStarCount > 0')).toBeLessThan(cuerpo.indexOf('needAnotherSender'));
    const portada = desde(modulo, 'export function retryProblem');
    expect(portada.indexOf('required_paid_message_star_count')).toBeLessThan(portada.indexOf('UNSENT_SENDER'));
    expect(espejo.indexOf('Number(info.stars) > 0')).toBeLessThan(espejo.indexOf('info.anotherSender'));
  });

  it('la primera negativa que gana es la que oye la persona', () => {
    // Pendiente y sin permiso de reintentar: la clase mira el pendiente primero, y los tres espejos igual.
    expect(retryProblem(mensaje({ unsent: fila({ pending: true, canRetry: false }) }))).toBe(dicho(reglas, 92));
    // Con Stars y con cita distinta: manda el coste, que es lo que la persona tiene que decidir.
    expect(retryProblem(mensaje({ unsent: fila({ stars: '9', otherQuote: true }) }))).toContain('Telegram pide 9 Stars');
  });
});

describe('ronda DD · la marca viaja de TDLib a la pantalla', () => {
  it('el puente la proyecta dentro de la bolsa web de la fila', () => {
    expect(sesion).toContain('const unsent = unsentInfo(message);');
    expect(sesion).toContain('...(unsent ? { unsent } : {})');
    expect(modulo).toContain('export function unsentInfo(');
    // `NativeSnapshot.java:147`: en Android la marca sale con la fila, no en una lista aparte.
    expect(instantanea[146]).toContain('data.put("unsent",UnsentMessages.reason(message))');
  });

  it('el aviso recortado es el de `NativeSnapshot.limit`', () => {
    expect(instantanea[551]).toContain('static String limit(String text,int size)');
    expect(modulo).toContain("value.length > size ? `${value.slice(0, size)}…`");
    expect(reglas[76]).toContain('NativeSnapshot.limit(said, MAX_ERROR)');
  });

  it('las nueve claves son las mismas en el contrato, en la proyección y en el aviso', () => {
    expect(clavesDe(contrato, 'UnsentInfo')).toEqual(CLAVES);
    expect(clavesDe(estado, 'WebUnsentInfo')).toEqual(CLAVES);
    expect(clavesDe(modulo, 'TdValue')).toEqual([]);
    expect(reglas.slice(42, 68).join('\n').match(/row\.put\("([A-Za-z]+)"/g)?.map(clave => clave.slice(9, -1)).filter((clave, index, todas) => todas.indexOf(clave) === index)).toEqual(CLAVES);
  });

  it('la proyección pasa la bolsa tal cual a la fila que lee la interfaz', () => {
    expect(estado).toContain('unsent?: WebUnsentInfo;');
    const cuerpo = estado.slice(indiceDe(estado, 'export function messageRow'), indiceDe(estado, '}', indiceDe(estado, 'export function messageRow'), 'cierre'));
    expect(cuerpo).toContain('...message.web');
  });

  it('la pantalla llama a los dos nombres y muestra lo que dijo Telegram', () => {
    expect(acciones).toContain(`kind === 'retry' ? 'message.retry' : 'message.unsent.delete'`);
    expect(noticeOf(mensaje({ unsent: fila({ pending: true }) }))).toBe('Enviando a Telegram…');
    expect(noticeOf(mensaje({ unsent: fila({ telegram: 'Flood wait 30s' }) }))).toBe(`Telegram dijo: «${'Flood wait 30s'}»`);
    expect(noticeOf(mensaje({ unsent: undefined }))).toBe('');
    expect(waiting(mensaje())).toBe(true);
    expect(waiting(mensaje({ outgoing: false }))).toBe(false);
    expect(waiting(mensaje({ status: 'sent' }))).toBe(false);
  });
});

describe('ronda DD · el nombre registrado y contado en las tres capas', () => {
  const nombres = ['message.retry', 'message.unsent.delete'];
  const lista = (() => {
    const bloque = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(despacho)?.[1] ?? '';
    return [...bloque.matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);
  })();

  it('están en la agenda del despacho, una sola vez cada uno', () => {
    for (const nombre of nombres) {
      expect(lista, nombre).toContain(nombre);
      expect(lista.filter(valor => valor === nombre)).toHaveLength(1);
      expect(despacho.split(`case '${nombre}': return session.webOperation`).length - 1).toBe(1);
      expect(brazos.split(`case '${nombre}':`).length - 1).toBe(1);
    }
  });

  it('Android los declara, y la criba conoce el módulo nuevo', () => {
    for (const nombre of nombres) expect(politica, nombre).toContain(`"${nombre}"`);
    expect(criba).toContain('apps/api/src/telegram/web-unsent.ts');
  });

  it('no son un transporte prestado: ni navegador, ni ruta de sesión', () => {
    const navegador = text('./web-browser.ts');
    for (const nombre of nombres) {
      expect(navegador.includes(`'${nombre}'`), nombre).toBe(false);
      expect(borde.includes(`'${nombre}'`), nombre).toBe(false);
    }
  });

  it('el borde promete tantos métodos RPC como la lista', () => {
    expect(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1])).toBe(lista.length);
  });

  it('el brazo no asoma ninguna clave cruda de TDLib al navegador', () => {
    const inicio = indiceDe(brazos, "    case 'message.retry':", 0, 'arranque'); // GD: misma forma que la CY: la cota ya no puede valer -1 sin decir qué ancla falta.
    const cuerpo = brazos.slice(inicio, indiceDe(brazos, '\n    }', inicio, 'cierre'));
    expect(cuerpo).toContain("_: 'resendMessages'");
    expect(cuerpo).toContain("_: 'deleteMessages'");
    expect(cuerpo).toContain('await context.refreshHistory();');
    expect(cuerpo).not.toMatch(/return \{ _:/);
  });
});

describe('ronda DD · cada número citado señala hoy la línea que afirma', () => {
  const anchors: Record<string, string> = {
    'NativeBridge.java:488': 'answer.fail("La cuenta cambió. Vuelve a abrir la conversación.")',
    'NativeBridge.java:4643': 'private TdApi.Message unsentMessage(JSONObject p,Answer a){',
    'NativeBridge.java:4646': 'Ese mensaje no corresponde a ninguno de la conversación.',
    'NativeBridge.java:4650': 'El mensaje ya no está cargado. Vuelve a abrir la conversación.',
    'NativeBridge.java:4654': 'private void retryUnsent(JSONObject p,Answer a){',
    'NativeBridge.java:4660': 'new TdApi.ResendMessages(chatId,new long[]{messageId},null,0L)',
    'NativeBridge.java:4670': 'private void deleteUnsent(JSONObject p,Answer a){',
    'NativeBridge.java:4677': 'TdApi.GetMessageProperties(chatId,messageId)',
    'NativeBridge.java:4678': 'Telegram no permite quitar este mensaje.',
    'NativeBridge.java:4681': 'new TdApi.DeleteMessages(chatId,new long[]{messageId},false)',
    'UnsentMessages.java:15': 'static final int MAX_ERROR = 180;',
    'UnsentMessages.java:17': 'static final int UNDISPLAYABLE_CODE = 406;',
    'UnsentMessages.java:43': 'static JSONObject reason(TdApi.Message message)',
    'UnsentMessages.java:71': 'static String telegramText(TdApi.Message message) {',
    'UnsentMessages.java:81': 'static int waitSeconds(TdApi.Message message) {',
    'UnsentMessages.java:88': 'static String retryProblem(TdApi.Message message) {',
    'UnsentMessages.java:104': 'static boolean dropsReply(TdApi.Message message) {',
    'UnsentMessages.java:110': 'static String retryExplanation(TdApi.Message message) {',
    'UnsentMessages.java:126': 'static String deleteProblem(TdApi.Message message) {',
    'UnsentMessages.java:134': 'static String deleteExplanation(TdApi.Message message) {',
    'NativeSnapshot.java:147': 'data.put("unsent",UnsentMessages.reason(message))',
    'NativeSnapshot.java:552': 'static String limit(String text,int size)',
  };
  const fuentes: Record<string, string[]> = { 'NativeBridge.java': puente, 'UnsentMessages.java': reglas, 'NativeSnapshot.java': instantanea };

  it.each(Object.entries(anchors))('%s', (cita, aguja) => {
    const [archivo, numero] = cita.split(':');
    expect(fuentes[archivo][Number(numero) - 1], cita).toContain(aguja);
  });

  it('las citas del lado web apuntan a lo que hoy afirman', () => {
    expect(rows('../../api/src/telegram/rpc.ts')[14].includes("'message.retry'")).toBe(true);
    expect(rows('../../api/src/telegram/tdlib.ts')[314]).toContain('const unsent = unsentInfo(message);');
    expect(rows('../../api/src/telegram/web-operations.ts')[2433]).toContain("case 'message.retry':");
    expect(rows('./UnsentActions.tsx')[28]).toContain("'message.unsent.delete'");
  });

  it('los tres rangos del puente abren en su firma y cierran en su llave', () => {
    for (const [de, hasta] of [[4643, 4653], [4654, 4669], [4670, 4684]]) {
      expect(puente[de - 1], `NativeBridge.java:${de}`).toMatch(/private (?:TdApi\.Message|void) (?:unsentMessage|retryUnsent|deleteUnsent)\(/);
      expect(puente[hasta - 1], `NativeBridge.java:${hasta}`).toBeDefined();
      expect(puente[hasta - 1].trim(), `NativeBridge.java:${hasta} no cierra el método`).toBe('}');
    }
    // El brazo web cita esos rangos en su comentario: si el puente se mueve, se mueve la cita con él.
    expect(brazos).toContain('`unsentMessage` (`:4643-4653`)');
    expect(brazos).toContain('`NativeBridge.java:4654-4669`');
    expect(brazos).toContain('`:4670-4684`');
  });
});
