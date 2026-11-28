import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MAX_ERROR, UNDISPLAYABLE_CODE, UNSENT_ACCOUNT, UNSENT_ALREADY_SENT, UNSENT_DELETE_INCOMING, UNSENT_DELETE_SENT,
  UNSENT_INCOMING, UNSENT_NO_RETRY, UNSENT_NOT_ALLOWED, UNSENT_NOT_LOADED, UNSENT_PENDING, UNSENT_QUOTE, UNSENT_SENDER,
  deleteExplanation, deleteProblem, dropsReply, failureOf, limited, pendingSend, retryExplanation, retryProblem,
  telegramText, unsentInfo, waitSeconds, waiting,
} from './web-unsent';

const java = (nombre: string) => readFileSync(new URL(`../../../mobile/android/app/src/main/java/cc/webrom/wrgram/${nombre}`, import.meta.url), 'utf8');
const lines = (nombre: string) => java(nombre).replace(/\r\n/g, '\n').split('\n');
const unsent = lines('UnsentMessages.java');
const bridge = lines('NativeBridge.java');
const snapshot = java('NativeSnapshot.java');

/**
 * La portada de `UnsentMessages.java`, comprobada contra la clase que la escribió.
 *
 * Ninguna de las frases está copiada a mano: se leen de la línea que las pone, así que si Android cambia una
 * negativa la prueba se pone roja antes de que la web siga prometiendo lo que el puente ya no hace. Lo mismo con
 * los dos topes (`:15` y `:17`), con `NativeSnapshot.limit` (`:552`) y con el orden de las guardas.
 */

/** La frase literal que una línea de la clase java escribe, sin copiarla a mano en la prueba. */
function frase(de: number, hasta = de): string {
  const trozo = unsent.slice(de - 1, hasta).join('\n');
  const hallada = /"([^"]+)"/.exec(trozo);
  expect(hallada, `UnsentMessages.java:${de} no escribe una frase`).toBeTruthy();
  return hallada![1];
}

/** Todos los literales que la clase escribe entre dos líneas, recortados y sin los vacíos. */
function literales(de: number, hasta: number): string[] {
  return [...unsent.slice(de - 1, hasta).join('\n').matchAll(/"([^"]+)"/g)].map(match => match[1].trim()).filter(Boolean);
}

const pendingState = { _: 'messageSendingStatePending' };
const failedState = (over: Record<string, unknown> = {}) => ({
  _: 'messageSendingStateFailed', error: { _: 'error', code: 420, message: 'Flood wait 30s' }, can_retry: true, ...over,
});
const message = (over: Record<string, unknown> = {}) => ({
  _: 'message', id: 7, chat_id: '100', is_outgoing: true, sending_state: failedState(), ...over,
});

describe('ronda DD · los topes y el recorte son los de la clase', () => {
  it('el tope del aviso y el código proscrito salen de las dos constantes', () => {
    expect(MAX_ERROR).toBe(Number(/static final int MAX_ERROR = (\d+)/.exec(unsent[14])?.[1]));
    expect(UNDISPLAYABLE_CODE).toBe(Number(/static final int UNDISPLAYABLE_CODE = (\d+)/.exec(unsent[16])?.[1]));
  });

  it('recortar es lo que hace `NativeSnapshot.limit`, con puntos suspensivos', () => {
    expect(unsent[76]).toContain('NativeSnapshot.limit(said, MAX_ERROR)');
    expect(limited('abcdefgh', 5)).toBe('abcde…');
    expect(limited('abc', 5)).toBe('abc');
    expect(snapshot).toMatch(/static String limit\(String text,int size\)\{return text\.length\(\)>size\?text\.substring\(0,size\)\+"…":text;\}/);
  });
});

describe('ronda DD · los tres estados del envío', () => {
  it('salir, fallar y estar sin enviar se deciden con las mismas dos condiciones', () => {
    expect(pendingSend(message({ sending_state: pendingState }))).toBe(true);
    expect(pendingSend(message())).toBe(false);
    expect(failureOf(message())?._).toBe('messageSendingStateFailed');
    expect(failureOf(message({ sending_state: pendingState }))).toBeUndefined();
    expect(waiting(message({ sending_state: pendingState }))).toBe(true);
    expect(waiting(message({ sending_state: undefined }))).toBe(false);
    expect(waiting(message({ is_outgoing: false }))).toBe(false);
    expect(waiting(undefined)).toBe(false);
    // `UnsentMessages.java:22`, `:26` y `:31`: las tres piden el propio y miran el estado.
    for (const at of [22, 26, 31]) expect(unsent[at - 1]).toContain('message.isOutgoing');
  });

  it('el aviso de Telegram es una línea limpia y nada de la 406', () => {
    expect(telegramText(message())).toBe('Flood wait 30s');
    expect(telegramText(message({ sending_state: failedState({ error: { code: UNDISPLAYABLE_CODE, message: 'Seguimiento prohibido' } }) }))).toBe('');
    expect(telegramText(message({ sending_state: failedState({ error: { code: 400, message: '   ' } }) }))).toBe('');
    expect(telegramText(message({ sending_state: failedState({ error: { code: 400, message: 'una\notra\rmás  demasiados  huecos' } }) }))).toBe('una otra más demasiados huecos');
    expect(telegramText(message({ sending_state: failedState({ error: undefined }) }))).toBe('');
    expect(telegramText(message({ is_outgoing: false }))).toBe('');
    expect(telegramText(undefined)).toBe('');
    expect(telegramText(message({ sending_state: failedState({ error: { code: 500, message: 'x'.repeat(MAX_ERROR + 40) } }) }))).toHaveLength(MAX_ERROR + 1);
    expect(unsent[73]).toContain('UNDISPLAYABLE_CODE');
    expect(unsent[73]).toContain('return ""');
  });

  it('la espera redondea hacia arriba y no pasa de un entero de treinta y dos bits', () => {
    expect(waitSeconds(message())).toBe(0);
    expect(waitSeconds(message({ sending_state: failedState({ retry_after: 12.1 }) }))).toBe(13);
    expect(waitSeconds(message({ sending_state: failedState({ retry_after: -4 }) }))).toBe(0);
    expect(waitSeconds(message({ sending_state: failedState({ retry_after: 9e18 }) }))).toBe(2147483647);
    expect(unsent[82]).toContain('failure.retryAfter > 0');
    expect(unsent[83]).toContain('Math.min(Integer.MAX_VALUE, Math.ceil(failure.retryAfter))');
  });
});

describe('ronda DD · la fila que ve la interfaz', () => {
  it('las nueve claves son las que la clase pone, en el mismo orden', () => {
    const cuerpo = unsent.slice(42, 68).join('\n');
    // `reason` escribe los valores neutros y luego los reescribe con los del fallo: lo que se compara es el orden de aparición.
    expect([...new Set([...cuerpo.matchAll(/row\.put\("([A-Za-z]+)"/g)].map(match => match[1]))]).toEqual(
      ['pending', 'code', 'telegram', 'canRetry', 'anotherSender', 'otherQuote', 'dropsReply', 'stars', 'wait']);
    expect(Object.keys(unsentInfo(message())!)).toEqual(['pending', 'code', 'telegram', 'canRetry', 'anotherSender', 'otherQuote', 'dropsReply', 'stars', 'wait']);
  });

  it('de un pendiente solo se sabe que sigue saliendo', () => {
    expect(unsentInfo(message({ sending_state: pendingState }))).toMatchObject({
      pending: true, code: 0, telegram: '', canRetry: false, anotherSender: false, otherQuote: false, dropsReply: false, stars: '0', wait: 0,
    });
  });

  it('de un fallido sale todo lo que Telegram condicionó, y las Stars en texto', () => {
    const row = unsentInfo(message({
      sending_state: failedState({ can_retry: false, need_another_sender: true, need_another_reply_quote: true, need_drop_reply: true, required_paid_message_star_count: '9007199254740993', retry_after: 31.4 }),
    }))!;
    expect(row).toMatchObject({
      pending: false, code: 420, telegram: 'Flood wait 30s', canRetry: false, anotherSender: true, otherQuote: true, dropsReply: true,
      stars: '9007199254740993', wait: 32,
    });
    // `UnsentMessages.java:65`: `Long.toString`, porque 2^53 ya no es un entero seguro en JSON.
    expect(typeof row.stars).toBe('string');
    expect(unsent[64]).toContain('Long.toString(failure.requiredPaidMessageStarCount)');
  });

  it('lo que ya está en Telegram no projeta fila', () => {
    expect(unsentInfo(message({ sending_state: undefined }))).toBeUndefined();
    expect(unsentInfo(message({ is_outgoing: false }))).toBeUndefined();
    expect(unsentInfo(undefined)).toBeUndefined();
  });

  it('la respuesta solo se tira en el caso que la clase nombra', () => {
    expect(dropsReply(message({ sending_state: failedState({ need_drop_reply: true }) }))).toBe(true);
    expect(dropsReply(message())).toBe(false);
    expect(dropsReply(message({ sending_state: pendingState }))).toBe(false);
    expect(unsent[105]).toContain('failure.needDropReply');
  });
});

describe('ronda DD · por qué no se puede reintentar', () => {
  it('las siete negativas son las frases de la clase, carácter a carácter', () => {
    expect(UNSENT_NOT_LOADED).toBe(frase(89));
    expect(UNSENT_INCOMING).toBe(frase(90));
    expect(UNSENT_PENDING).toBe(frase(91, 92));
    expect(UNSENT_ALREADY_SENT).toBe(frase(94));
    expect(UNSENT_NO_RETRY).toBe(frase(95));
    expect(UNSENT_SENDER).toBe(frase(98));
    expect(UNSENT_QUOTE).toBe(frase(99));
    expect(UNSENT_ACCOUNT).toBe(/answer\.fail\("([^"]+)"\)/.exec(bridge[487])![1]);
  });

  it('el orden de las guardas es el medido en la clase', () => {
    expect(retryProblem(undefined)).toBe(UNSENT_NOT_LOADED);
    expect(retryProblem(message({ is_outgoing: false }))).toBe(UNSENT_INCOMING);
    expect(retryProblem(message({ sending_state: pendingState }))).toBe(UNSENT_PENDING);
    expect(retryProblem(message({ sending_state: undefined }))).toBe(UNSENT_ALREADY_SENT);
    expect(retryProblem(message({ sending_state: failedState({ can_retry: false }) }))).toBe(UNSENT_NO_RETRY);
    // El coste en Stars va antes que las dos condiciones de forma: es lo que la clase comprueba primero.
    expect(retryProblem(message({ sending_state: failedState({ required_paid_message_star_count: 25, need_another_sender: true, need_another_reply_quote: true }) }))
    ).toBe('Telegram pide 25 Stars para enviar este mensaje otra vez; hazlo desde el propio mensaje, donde puedes revisar el coste.');
    expect(retryProblem(message({ sending_state: failedState({ need_another_sender: true, need_another_reply_quote: true }) }))).toBe(UNSENT_SENDER);
    expect(retryProblem(message({ sending_state: failedState({ need_another_reply_quote: true }) }))).toBe(UNSENT_QUOTE);
    expect(retryProblem(message())).toBeUndefined();
    // Y el orden no se puede reorganizar: las siete frases aparecen en el método java en el mismo sitio que las mira la portada.
    const cuerpo = unsent.slice(87, 101).join('\n');
    const sitios = [UNSENT_NOT_LOADED, UNSENT_INCOMING, UNSENT_PENDING, UNSENT_ALREADY_SENT, UNSENT_NO_RETRY, UNSENT_SENDER, UNSENT_QUOTE]
      .map(valores => cuerpo.indexOf(valores));
    expect(sitios.every(at => at >= 0)).toBe(true);
    expect(sitios).toEqual([...sitios].sort((left, right) => left - right));
  });

  it('lo que la clase condiciona, el puente lo niega antes de escribir', () => {
    const withStars = message({ sending_state: failedState({ required_paid_message_star_count: 40 }) });
    expect(retryProblem(withStars)).toContain('Telegram pide 40 Stars');
    expect(retryProblem(message({ sending_state: failedState({ required_paid_message_star_count: 0 }) }))).toBeUndefined();
    expect(unsent[95]).toContain('failure.requiredPaidMessageStarCount > 0');
  });
});

describe('ronda DD · por qué no se puede quitar', () => {
  it('las dos negativas del borrado son las de la clase', () => {
    expect(UNSENT_DELETE_INCOMING).toBe(frase(128));
    expect(UNSENT_DELETE_SENT).toBe(frase(129));
    expect(UNSENT_NOT_ALLOWED).toBe(/a\.fail\("([^"]+)"\)/.exec(bridge[4676])![1]);
    expect(bridge[4675]).toContain('TdApi.GetMessageProperties');
  });

  it('un pendiente sí se quita: es la vía normal de cancelar un envío propio', () => {
    expect(deleteProblem(undefined)).toBe(UNSENT_NOT_LOADED);
    expect(deleteProblem(message({ is_outgoing: false }))).toBe(UNSENT_DELETE_INCOMING);
    expect(deleteProblem(message({ sending_state: undefined }))).toBe(UNSENT_DELETE_SENT);
    expect(deleteProblem(message({ sending_state: pendingState }))).toBeUndefined();
    expect(deleteProblem(message())).toBeUndefined();
  });
});

describe('ronda DD · lo que Android pregunta antes de escribir', () => {  it('la explicación del reintento lleva las frases de la clase, en su orden', () => {
    const caso = message({ sending_state: failedState({ need_drop_reply: true, retry_after: 61.2 }) });
    const texto = retryExplanation(caso);
    expect(texto).toBe(`Telegram dijo: «${telegramText(caso)}». Al enviarlo otra vez Telegram quitará la respuesta al mensaje original, que ya no está en el chat. Telegram pidió esperar 62 s antes de reintentar; si vuelve a rechazarlo, inténtalo dentro de un momento. El mensaje se envía tal como lo escribiste.`);
    for (const literal of literales(113, 117)) expect(texto, literal).toContain(literal);
  });

  it('sin aviso, sin respuesta y sin espera, solo queda la última frase', () => {
    const limpio = message({ sending_state: failedState({ error: { code: UNDISPLAYABLE_CODE, message: 'nada' } }) });
    expect(retryExplanation(limpio)).toBe('El mensaje se envía tal como lo escribiste.');
  });

  it('el borrado distingue el pendiente que se descarta del fallido que se retira', () => {
    expect(deleteExplanation(message({ sending_state: pendingState }))).toBe(frase(135));
    expect(deleteExplanation(message())).toBe(frase(136));
    expect(deleteExplanation(undefined)).toBe(frase(136));
  });
});

/**
 * Los rangos que la portada del módulo cita no se creen por su cuenta: la primera línea del rango tiene que ser
 * todavía la firma de lo que nombra y la última, la llave que lo cierra. Un número que señala una línea en blanco
 * no miente con una frase, pero deja de afirmar lo que dice, que es peor que señalarse a sí mismo.
 */
describe('ronda DD · los rangos citados en la portada cierran donde dicen', () => {
  const portada = readFileSync(new URL('./web-unsent.ts', import.meta.url), 'utf8');
  const rangos = [...portada.matchAll(/UnsentMessages\.java:(\d+)-(\d+)/g)].map(bus => [Number(bus[1]), Number(bus[2])]);
  const sueltos = [...portada.matchAll(/UnsentMessages\.java:(\d+)(?![\d-])/g)].map(bus => Number(bus[1]));

  it('la portada cita rangos y los cita en números que existen', () => {
    expect(rangos.length).toBeGreaterThanOrEqual(6);
    for (const [de, hasta] of rangos) {
      expect(unsent[de - 1], `UnsentMessages.java:${de}`).toBeDefined();
      expect(unsent[hasta - 1], `UnsentMessages.java:${hasta}`).toBeDefined();
    }
  });

  it.each(rangos)('el rango %d-%d abre en una firma y cierra en su llave', (de, hasta) => {
    expect(unsent[de - 1]).toMatch(/\bstatic\b/);
    expect(unsent[hasta - 1].trim()).toBe('}');
  });

  it('las dos líneas sueltas dicen lo que la portada les atribuye', () => {
    // `:65` es el `Long.toString` del coste y `:54` el comentario del 2^53; ningún otro sitio los escribe.
    expect(sueltos).toContain(65);
    expect(portada).toContain('comentario de la clase (`:54`)');
    expect(unsent[64]).toContain('Long.toString(failure.requiredPaidMessageStarCount)');
    expect(unsent[53]).toContain('2^53');
  });
});
