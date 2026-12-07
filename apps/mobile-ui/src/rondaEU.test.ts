import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EU: la bandeja de programados existe en la web, y se escribe sobre la fila que ya está programada.
 *
 * **Qué faltaba.** `NativeSnapshot.java:159-164` escribe en la fila su horario —`scheduledAt`, y si el mensaje es
 * recurrente también `scheduledRepeat` y `repeatPeriod`, o `scheduledOnline` cuando espera al destinatario—, y
 * `App.tsx:875` lo lee desde siempre: la fecha en la fila, la etiqueta de la recurrencia y los dos botones que
 * desaparecen con ella. El gateway no proyectaba ninguna de las cuatro claves, así que la bandeja web decía «Sin
 * fecha» en todas sus filas y ofrecía reprogramar lo que Telegram no deja reprogramar. Y de las dos escrituras, la
 * de cambiar la hora era `deleteMessages` seguido de `forwardMessages`: si el reenvío fallaba, el mensaje ya no
 * estaba. Android hace las dos cosas con una sola llamada, `EditMessageSchedulingState` (`NativeBridge.java:219`),
 * después de haber vuelto a leer la bandeja (`:227-239`).
 *
 * **Qué se prueba aquí.** Las cuatro claves sobre las tres ramas del estado de TDLib; los renglones del puente, con
 * sus frases leídas del java en lugar de transcritas; el orden de las guardas —la hora se corta antes de leer nada,
 * como en `:208-210`—; y que la escritura no borra ni reenvía. Al final, el andamio del diseño con su rama web, que
 * es donde se ve la diferencia con Windows: «cuando se conecte» aquí sí se acepta, y ninguna fila se reconstruye.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const brazo = texto('../../api/src/telegram/web-operations.ts');
const mapa = texto('../../api/src/telegram/tdlib.ts');
const estado = texto('../../../packages/telegram/src/web-state.ts');
const contrato = texto('./contract.ts').split('\n');
const pantalla = texto('./App.tsx').split('\n');
const andamio = texto('./preview.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const count = (needle: string, hoja: string) => hoja.split(needle).length - 1;
/** El número como lo escribe la ficha: con punto de millar. */
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Una frase del puente, leída de su renglón en lugar de copiada aquí. */
function frase(at: number, capta: RegExp, marca: string): string {
  const grupo = capta.exec(linea(puente, at, marca));
  if (!grupo) throw new Error(`el renglón ${at} no tiene la frase de ${marca}`);
  return grupo[1]!;
}
const CAMBIO = frase(228, /a\.fail\("([^"]+)"\)/, 'a.fail(');
const VENTANA = frase(209, /IllegalArgumentException\("([^"]+)"\)/, 'IllegalArgumentException(');
const RECURRENT = frase(214, /a\.fail\("([^"]+)"\)/, 'a.fail(');
const PERDIDA = frase(237, /a\.fail\("([^"]+)"\)/, 'a.fail(');
/** Las mismas frases, en la tabla del andamio, leídas de su clave en vez de transcritas. */
function fraseUI(tabla: string, clave: string): string {
  const bloque = andamio.slice(indiceDe(andamio, `const ${tabla} = {`));
  const fila = bloque.split('\n').find(row => row.trim().startsWith(`${clave}:`));
  if (!fila) throw new Error(`el andamio no tiene ${tabla}.${clave}`);
  return /'([^']+)'/.exec(fila)![1];
}

describe('Android decora la fila con su horario', () => {
  it('las cuatro claves salen del estado de programación', () => {
    linea(ficha, 159, 'if(message.schedulingState instanceof TdApi.MessageSchedulingStateSendAtDate){');
    linea(ficha, 161, 'data.put("scheduledAt",scheduled.sendDate)');
    linea(ficha, 162, 'if(scheduled.repeatPeriod>0)data.put("scheduledRepeat",true).put("repeatPeriod",scheduled.repeatPeriod)');
    linea(ficha, 164, 'else if(message.schedulingState instanceof TdApi.MessageSchedulingStateSendWhenOnline)data.put("scheduledOnline",true)');
  });

  it('las escrituras vuelven a leer la bandeja antes de tocar nada', () => {
    linea(puente, 227, 'private void withScheduledMessage(long chat,long messageId,Answer a,');
    linea(puente, 229, 'perform(new TdApi.GetChatScheduledMessages(chat),a,result->{');
    linea(puente, 232, 'message.chatId==chat&&message.id==messageId&&message.schedulingState!=null');
    // Las dos guardas de la conversación son la de `:228` antes de leer y la de `:230` después: la misma frase.
    expect(frase(230, /a\.fail\("([^"]+)"\)/, 'a.fail(')).toBe(CAMBIO);
  });

  it('la hora se corta antes de pedir, y el recurrente se gestiona en otro cliente', () => {
    linea(puente, 208, 'if(!now&&!online&&(at<seconds+5||at>seconds+367L*86400L)){');
    linea(puente, 213, '((TdApi.MessageSchedulingStateSendAtDate)message.schedulingState).repeatPeriod>0){');
    // La misma ventana ya regía el envío programado desde el borrador (`:177`), letra por letra.
    const borrador = linea(puente, 177, 'if(schedule<now+5||schedule>now+367L*86400L)');
    expect(/IllegalArgumentException\("([^"]+)"\)/.exec(borrador)![1]!).toBe(VENTANA);
  });

  it('cambiar la hora y enviar ya son una sola escritura sobre la misma fila', () => {
    linea(puente, 217, 'TdApi.MessageSchedulingState state=null;');
    linea(puente, 218, 'online?new TdApi.MessageSchedulingStateSendWhenOnline():new TdApi.MessageSchedulingStateSendAtDate((int)at,0)');
    linea(puente, 219, 'perform(new TdApi.EditMessageSchedulingState(chat,messageId,state),a,');
    linea(puente, 225, 'perform(new TdApi.DeleteMessages(chat,new long[]{messageId},true),a,');
    // Dentro de `scheduledSchedule` (`:204-221`) no hay borrado: la única fila que se elimina es la del `DeleteMessages` de `:225`.
    expect(count('TdApi.DeleteMessages', puente.slice(203, 221).join('\n'))).toBe(0);
  });
});

describe('la pantalla ya leía las cuatro claves', () => {
  it('el contrato del visitante las declara desde antes', () => {
    linea(contrato, 171, 'scheduledAt?');
    linea(contrato, 241, 'scheduledOnline?:boolean; scheduledRepeat?:boolean; repeatPeriod?:number');
  });

  it('la bandeja pregunta por su lista y pinta lo que lee', () => {
    linea(pantalla, 869, "run<Message[]>('scheduled.list',{id:chat.id})");
    linea(pantalla, 874, "run<boolean>('scheduled.delete',{id:chat.id,messageId:message.id})");
    linea(pantalla, 875, "message.scheduledOnline?'Cuando se conecte':'Sin fecha'");
    linea(pantalla, 875, '<small>{scheduleRepeats.find(([period])=>period===message.repeatPeriod)');
    // Con la recurrencia la pantalla esconde los dos botones: sin la clave, nunca los escondía.
    linea(pantalla, 875, '{!message.scheduledRepeat&&<>');
  });
});

describe('el gateway proyecta el horario', () => {
  it('las cuatro claves están declaradas y salen del estado de programación', () => {
    linea(estado.split('\n'), 129, 'scheduledAt?: number; scheduledRepeat?: boolean; repeatPeriod?: number; scheduledOnline?: boolean;');
    linea(mapa.split('\n'), 330, "const dated = !temporal && message.scheduling_state?._ === 'messageSchedulingStateSendAtDate'");
    linea(mapa.split('\n'), 331, "const schedule = dated ? { scheduledAt: Number(dated.send_date) || 0, ...((Number(dated.repeat_period) || 0) > 0 ? { scheduledRepeat: true");
    linea(mapa.split('\n'), 332, ": !temporal && message.scheduling_state?._ === 'messageSchedulingStateSendWhenOnline' ? { scheduledOnline: true } : undefined;");
    expect(linea(mapa.split('\n'), 345, '...(schedule ?? {})')).toContain(': content.kind,');
  });
});

describe('los cuatro brazos del gateway', () => {
  it('la lectura es la del puente, proyectada con las filas del chat', () => {
    const brazoFilas = brazo.split('\n');
    linea(brazoFilas, 1977, "case 'scheduled.list': {");
    linea(brazoFilas, 1984, 'const target = panelChat(context, params);');
    expect(brazo).toContain("const result = await invoke({ _: 'getChatScheduledMessages', chat_id: target });");
    expect(brazo).toContain('const messages = await context.projectMessages((result.messages ?? []).filter(Boolean));');
  });

  it('la guarda de la bandeja copia las negativas del puente, letra por letra', () => {
    const bloque = brazo.slice(indiceDe(brazo, 'async function scheduledRow'), indiceDe(brazo, 'function offsetOf', 0, 'cierre'));
    expect(count('invalid(', bloque), 'las cuatro salidas de withScheduledMessage').toBe(4);
    expect(bloque).toContain(`invalid('${CAMBIO}')`);
    expect(bloque).toContain(`invalid('${PERDIDA}')`);
    expect(bloque).toContain(`invalid('${RECURRENT}')`);
    expect(count('if (context.activeId() !== target)', bloque), 'la conversación, antes y después de leer').toBe(2);
    expect(bloque).toContain('const row = (result.messages ?? []).filter(Boolean).find((message: TdValue) => String(message.chat_id) === target && Number(message.id) === wanted && message.scheduling_state);');
  });

  it('borrar es el identificador que la pantalla pidió, con revoke', () => {
    const brazoFilas = brazo.split('\n');
    linea(brazoFilas, 1985, 'const row = await scheduledRow(context, target, messageId(params.messageId));');
    linea(brazoFilas, 1987, "await invoke({ _: 'deleteMessages', chat_id: target, message_ids: [Number(row.id)], revoke: true });");
    // La clave `ids` era del lote de borrado del historial; la bandeja manda `messageId` desde `App.tsx:874`.
    const bloque = brazo.slice(indiceDe(brazo, "case 'scheduled.delete': {"), indiceDe(brazo, "case 'scheduled.reschedule': {", 0, 'cierre'));
    expect(bloque).not.toContain('ids(params.ids)');
    expect(bloque).toContain('await context.refreshHistory(); await context.refreshChat(target); return true;');
  });

  it('reprogramar y enviar ya escriben un solo estado, sin borrar ni reenviar', () => {
    const bloque = brazo.slice(indiceDe(brazo, "case 'scheduled.reschedule': {"), indiceDe(brazo, "case 'notes.read': {", 0, 'cierre'));
    expect(bloque).toContain(`invalid('${VENTANA}')`);
    expect(bloque).toContain("state = { _: 'messageSchedulingStateSendAtDate', send_date: at };");
    expect(bloque).toContain("state = { _: 'messageSchedulingStateSendWhenOnline' };");
    expect(bloque).toContain('scheduling_state: state }');
    expect(bloque).toContain('scheduling_state: null }');
    expect(bloque).not.toContain('forwardMessages');
    expect(bloque).not.toContain('deleteMessages');
    expect(bloque).not.toContain('sendMessage');
    // La ventana corta antes de leer: `scheduledRow` se llama después de la guarda de la hora (`:208-210`).
    expect(bloque.indexOf(VENTANA)).toBeLessThan(bloque.indexOf('await scheduledRow'));
    expect(count('const row = await scheduledRow(context, target, id, true);', brazo)).toBe(1);
    expect(count('const row = await scheduledRow(context, target, messageId(params.messageId), true);', brazo)).toBe(1);
    expect(count("case 'scheduled.", brazo), 'las cuatro peticiones de la bandeja').toBe(4);
  });
});

describe('el andamio modela la rama web', () => {
  type DesignCall = (method: string, params: Record<string, unknown>) => Promise<unknown>;
  type Fila = Record<string, unknown>;
  let call: DesignCall = async () => undefined;
  let transport: typeof import('./bridge');
  const hoy = () => Math.floor(Date.now() / 1000);

  beforeEach(async () => {
    vi.stubGlobal('window', {});
    vi.resetModules();
    const { fixture, designRequest } = await import('./preview');
    transport = await import('./bridge');
    transport.acceptState({ ...fixture, platform: 'web' });
    call = designRequest as DesignCall;
    await call('chat.open', { id: '11' });
  });

  const bandeja = async () => (await call('scheduled.list', { id: '11' })) as Fila[];
  const fila = async (id: string) => (await bandeja()).find(row => row.id === id);
  const historial = () => (transport.snapshot() as unknown as { messages: Fila[] }).messages;
  const pedir = (method: string, params: Record<string, unknown>) =>
    call(method, params).catch((error: Error) => error.message);

  it('entra en la bandeja de las tres filas, cada una con su horario', async () => {
    const filas = await bandeja();
    expect(filas.map(row => row.id)).toEqual(['9001', '9002', '9003']);
    expect(Number(filas[0].scheduledAt)).toBeGreaterThan(hoy());
    expect(filas[1]).toMatchObject({ scheduledRepeat: true, repeatPeriod: 604800 });
    expect(filas[2].checklist).toBeTruthy();
  });

  it('otra conversación abierta y una fila que no está cargada, como en el api', async () => {
    expect(await pedir('scheduled.list', { id: '14' })).toBe(fraseUI('SCHEDULED_REFUSALS', 'changed'));
    expect(await pedir('scheduled.delete', { id: '999', messageId: '9001' })).toBe(fraseUI('FOLDER_REFUSALS', 'loaded'));
    expect(fraseUI('SCHEDULED_REFUSALS', 'changed'), 'la frase del andamio es la del puente').toBe(CAMBIO);
  });

  it('reprogramar deja la misma fila con su hora nueva', async () => {
    const at = hoy() + 7200;
    expect(await pedir('scheduled.reschedule', { id: '11', messageId: '9001', at })).toBe(true);
    expect(await fila('9001'), 'la fila sigue programada, no reenviada').toMatchObject({ id: '9001', scheduledAt: at });
    expect(historial().some(row => row.id === '9001'), 'no apareció en el historial').toBe(false);
  });

  it('la ventana de los 367 días es la misma frase, cortada antes de leer', async () => {
    expect(fraseUI('FORWARD_REFUSALS', 'range'), 'la hora del andamio es la del puente').toBe(VENTANA);
    expect(await pedir('scheduled.reschedule', { id: '11', messageId: '9001', at: hoy() + 3 })).toBe(VENTANA);
    expect(await pedir('scheduled.reschedule', { id: '11', messageId: '9001', at: hoy() + 368 * 86400 })).toBe(VENTANA);
    expect((await fila('9001'))?.scheduledAt, 'la hora no se tocó').toBeGreaterThan(hoy());
  });

  it('«cuando se conecte» se acepta aquí y Windows lo niega', async () => {
    expect(await pedir('scheduled.reschedule', { id: '11', messageId: '9001', online: true })).toBe(true);
    const nueva = await fila('9001');
    expect(nueva).toMatchObject({ scheduledOnline: true });
    expect(nueva?.scheduledAt, 'el estado nuevo quita la fecha').toBeUndefined();
    expect(nueva?.repeatPeriod, 'y la recurrencia, que ya no viaja con la fila').toBeUndefined();
    transport.acceptState({ ...transport.snapshot(), platform: 'desktop' } as never);
    expect(await pedir('scheduled.reschedule', { id: '11', messageId: '9002', online: true }))
      .toBe(fraseUI('FORWARD_REFUSALS', 'online'));
  });

  it('el recurrente no se reprograma ni se envía, pero sí se borra', async () => {
    expect(fraseUI('SCHEDULED_REFUSALS', 'recurring'), 'la frase del andamio es la del puente').toBe(RECURRENT);
    expect(await pedir('scheduled.reschedule', { id: '11', messageId: '9002', at: hoy() + 7200 })).toBe(RECURRENT);
    expect(await pedir('scheduled.sendNow', { id: '11', messageId: '9002' })).toBe(RECURRENT);
    expect(await fila('9002'), 'la fila quedó como estaba').toMatchObject({ scheduledRepeat: true });
    expect(await pedir('scheduled.delete', { id: '11', messageId: '9002' })).toBe(true);
    expect(await fila('9002'), 'la fila salió de la bandeja').toBeUndefined();
  });

  it('la fila con lista de tareas se reprograma desde la web', async () => {
    // La negativa `unsupported` es del puente de Windows, que reconstruye el contenido; aquí no se reconstruye nada.
    expect(fraseUI('SCHEDULED_REFUSALS', 'unsupported')).toContain('no le cambia la hora');
    expect(andamio).toContain("if (kind === 'at' && scheduledTray[index].checklist) throw new Error(SCHEDULED_REFUSALS.unsupported);");
    expect(await pedir('scheduled.reschedule', { id: '11', messageId: '9003', at: hoy() + 9000 })).toBe(true);
    expect(Number((await fila('9003'))?.scheduledAt)).toBe(hoy() + 9000);
  });

  it('enviar ya saca la fila de la bandeja y la deja en el historial', async () => {
    expect(await pedir('scheduled.sendNow', { id: '11', messageId: '9001' })).toBe(true);
    expect(await fila('9001'), 'ya no está programada').toBeUndefined();
    const enviada = historial().find(row => row.text === 'Recordad la revisión de la barra a las diez.');
    expect(enviada).toMatchObject({ chatId: '11', outgoing: true, status: 'sent' });
    expect(enviada?.scheduledAt, 'con su horario borrado').toBeUndefined();
    expect(enviada?.id).not.toBe('9001');
  });

  it('una fila que no está en la bandeja se dice con la frase del puente', async () => {
    expect(fraseUI('SCHEDULED_REFUSALS', 'gone')).toBe(PERDIDA);
    expect(await pedir('scheduled.delete', { id: '11', messageId: '9404' })).toBe(PERDIDA);
    expect(await pedir('scheduled.delete', { id: '11', messageId: '0' })).not.toBe(true);
    expect(await pedir('scheduled.sendNow', { id: '11' })).not.toBe(true);
  });

  it('las cuatro rutas cuelgan de la plataforma, sin tocar las de escritorio', () => {
    for (const orden of ['list', 'sendNow', 'reschedule', 'delete']) {
      expect(count(`method === 'scheduled.${orden}' && state.platform === 'web'`, andamio)).toBe(1);
      expect(count(`method === 'scheduled.${orden}' && state.platform === 'desktop'`, andamio)).toBe(1);
    }
    expect(count('function webScheduledTarget(', andamio)).toBe(1);
    expect(count('function webScheduledList(', andamio)).toBe(1);
    expect(count('function webScheduledWrite(', andamio)).toBe(1);
    expect(andamio).toContain('if (method === \'scheduled.reschedule\' && state.platform === \'web\') return webScheduledWrite(params, state, \'at\');');
  });
});


describe('ronda EU · las fichas', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const despacho = texto('../../api/src/telegram/rpc.ts').split('\n');

  it('la ronda está escrita donde se lee', () => {
    expect(count('### Ronda EU web ·', validacion), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda EU web · la bandeja de programados, con su horario y sus dos escrituras');
    expect(count('### Despliegue de la ronda EU ·', validacion), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Despliegue de la ronda EU · la bandeja con su horario, subida al gateway');
    // La ficha del viaje va por delante de la de ET: las secciones fechadas se leen de la más nueva a la más vieja.
    expect(validacion.indexOf('### Despliegue de la ronda EU')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda ET'));
    expect(capas).toContain('las cuatro claves del horario que la pestaña ya sabía leer (ronda EU)');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('los renglones de las fichas caen sobre lo que afirman', () => {
    // La entrada del despacho, que es lo que hace alcanzables los cuatro brazos y no tenía cribado todavía.
    linea(despacho, 13, "'scheduled.list', 'scheduled.delete', 'scheduled.reschedule', 'scheduled.sendNow'");
    for (const [at, orden] of [[226, 'list'], [227, 'delete'], [228, 'reschedule'], [229, 'sendNow']] as [number, string][]) {
      linea(despacho, at, `case 'scheduled.${orden}': return session.webOperation(method, params);`);
    }
    const brazoFilas = brazo.split('\n');
    linea(brazoFilas, 2009, "case 'scheduled.sendNow': {");
    linea(brazoFilas, 2025, '}');
    linea(brazoFilas, 519, '}');
    // El andamio: su bloque de las cuatro rutas web y las tres filas de la bandeja del fotograma.
    const andamioFilas = andamio.split('\n');
    linea(andamioFilas, 777, 'function webScheduledTarget(');
    linea(andamioFilas, 815, '}');
    linea(andamioFilas, 3351, 'const scheduledTray: Message[] = [');
    linea(andamioFilas, 3352, "id: '9001'");
    linea(andamioFilas, 3356, '];');
    // Android, donde la ficha dice que está escrito.
    linea(puente, 768, 'case "scheduled.list":scheduledList(p,a);break;');
    linea(puente, 770, 'case "scheduled.sendNow":scheduledSchedule(p,a,true);break;');
    linea(puente, 771, 'case "scheduled.delete":scheduledDelete(p,a);break;');
    linea(puente, 197, 'private void scheduledList(JSONObject p,Answer a){');
    linea(puente, 204, 'private void scheduledSchedule(JSONObject p,Answer a,boolean now){');
    linea(puente, 222, 'private void scheduledDelete(JSONObject p,Answer a){');
    linea(puente, 239, '}');
    linea(ficha, 164, 'data.put("scheduledOnline",true)');
  });

  it('la ficha del viaje mide los cuatro archivos que subieron', () => {
    const bloques: [string, string, number, number][] = [
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 144_639],
      ['apps/api/src/telegram/web-operations.ts', '../../api/src/telegram/web-operations.ts', 5141, 339_451],
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 284, 20_481],
      ['apps/api/src/telegram/web-phone.ts', '../../api/src/telegram/web-phone.ts', 173, 9_635],
    ];
    const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda EU'));
    for (const [nombre, ruta, renglones, bytes] of bloques) {
      // La ficha guarda lo que subió el 28 de noviembre, y desde entonces el árbol creció con la ronda EV. Lo que se
      // coteja es el renglón de la ficha y su suma, y que el archivo vivo no perdió nada de lo que viajó.
      const tramo = viajeBloque(viaje, nombre);
      expect(tramo, `${nombre} medido en la ficha`).toContain(`**${numero(renglones)}**`);
      expect(tramo, `${nombre} en bytes, medido en la ficha`).toContain(`**${numero(bytes)}**`);
      expect(tramo, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      expect(readFileSync(new URL(ruta, import.meta.url)).length, `${nombre} conserva sus bytes`).toBeGreaterThanOrEqual(bytes);
    }
  });

  function viajeBloque(fichaViaje: string, nombre: string): string {
    const i = fichaViaje.indexOf(nombre);
    return i < 0 ? '' : fichaViaje.slice(i, fichaViaje.indexOf('—', i));
  }
});
