import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MEMBERSHIP_UNSUPPORTED } from './membership';

/**
 * Ronda DC: unirse y salir, del brazo http a la escritura real de TDLib.
 *
 * **Qué faltaba.** `NativeBridge.java:742-743` atiende las dos órdenes desde hace rondas (`chatJoin`, línea 2039, y
 * `chatLeave`, línea 2049) y la pantalla las llama en las tres capas: el menú de Android (`App.tsx:1031-1032`), el
 * de escritorio con su cuadro de confirmación (`App.tsx:987`) y la vista de diseño (`preview.ts:2481-2506`). El
 * puente web no tenía brazo, así que en el navegador las dos puertas llevaban a una negativa genérica. Windows ya
 * las contesta desde `TelegramService.cs:225-226`, y su contrato —`{state, opened}` más las tres claves de la
 * propietaria— es el que copia esta ronda.
 *
 * **Qué se prueba aquí.** Las cinco negativas se leen de la línea java que las declara y se buscan, carácter a
 * carácter, en el módulo del puente, en el andamio y en la pantalla; el orden de las guardas se compara con el
 * cuerpo java (`applicable`, luego baneo, luego pertenencia, luego escribir), que es lo que decide qué oye la
 * persona. Se comprueba que el heredero se nombra antes de `leaveChat` —la razón de ser de `GetChatOwnerAfterLeaving`
 * —, que ninguna clave cruda de TDLib asoma al navegador, que los dos nombres están declarados una sola vez en el
 * despacho y que el borde cuenta los mismos métodos que la lista.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rows = (path: string) => text(path).split(/\r?\n/);
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const membresia = rows(`${javaDir}ChatMembership.java`);
const propiedad = rows(`${javaDir}ChatOwnership.java`);
const modulo = text('../../api/src/telegram/web-members.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const borde = text('../../edge/src/index.ts');
const pantalla = text('./App.tsx');
const andamio = text('./preview.ts');
const aviso = text('./membership.ts');
const contrato = text('./contract.ts');
const transporte = text('./bridge.ts');
const ambito = text('./desktopScope.ts');
const host = text('../../desktop/src/WRGram.Desktop/DesktopMembership.cs');
const esquema = text('../../api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');

/** La frase entre comillas que la línea java citada declara o pronuncia. */
const dicho = (filas: string[], numero: number, marcador = ''): string => {
  const linea = filas[numero - 1] ?? '';
  const desde = marcador ? linea.indexOf(marcador) : 0;
  expect(desde, `la línea ${numero} ya no menciona «${marcador}»`).toBeGreaterThanOrEqual(0);
  const cita = /"([^"]+)"/.exec(linea.slice(desde));
  if (!cita) throw new Error(`la línea ${numero} no dice ninguna frase`);
  return cita[1];
};

/** La cadena que el módulo del puente exporta con ese nombre. */
const exportada = (nombre: string): string => {
  const valor = new RegExp(`export const ${nombre} = '([^']+)'`).exec(modulo)?.[1];
  expect(valor, `${nombre} no está exportado en web-members.ts`).toBeTruthy();
  return valor ?? '';
};

/** El cuerpo de un brazo web, desde su `case` hasta la llave que lo cierra. */
const brazo = (nombre: string): string => {
  const inicio = brazos.indexOf(`    case '${nombre}': {`);
  expect(inicio, `el puente web no tiene brazo para ${nombre}`).toBeGreaterThan(-1);
  const fin = brazos.indexOf('\n    }', inicio);
  return brazos.slice(inicio, fin);
};

/** El cuerpo de un método del puente de Android, desde su firma hasta su llave de cierre. */
const java = (nombre: string): string => {
  const texto = puente.join('\n');
  const inicio = texto.search(new RegExp(`private void ${nombre}\\(`));
  expect(inicio, `Android no tiene ${nombre}`).toBeGreaterThan(-1);
  let profundidad = 0;
  for (let i = texto.indexOf('{', inicio); i < texto.length; i++) {
    if (texto[i] === '{') profundidad++;
    else if (texto[i] === '}' && --profundidad === 0) return texto.slice(inicio, i + 1);
  }
  throw new Error(`sin cierre para ${nombre}`);
};

const ORDEN = [
  ['MEMBERSHIP_UNSUPPORTED', 2027, ''],
  ['MEMBERSHIP_INSIDE', 2028, ''],
  ['MEMBERSHIP_OUTSIDE', 2029, ''],
  ['MEMBERSHIP_BLOCKED', 2030, ''],
  ['MEMBERSHIP_UNKNOWN', 2031, ''],
] as [string, number, string][];

describe('ronda DC · las cinco negativas son las del puente', () => {
  it.each(ORDEN)('%s se copia de la línea %d, no se reinventa', (nombre, numero, marcador) => {
    expect(exportada(nombre)).toBe(dicho(puente, numero, marcador));
  });

  it('la condena de un chat que cambia a mitad de vuelo es la misma frase', () => {
    expect(exportada('MEMBERSHIP_ACCOUNT')).toBe(dicho(puente, 2071, 'a.fail('));
  });

  it('el andamio y la pantalla dicen lo mismo que el puente', () => {
    for (const [nombre] of ORDEN) {
      if (nombre === 'MEMBERSHIP_UNSUPPORTED') continue;
      const frase = exportada(nombre);
      if (nombre === 'MEMBERSHIP_INSIDE') expect(andamio).toContain(`const INSIDE_NOTICE = '${frase}'`);
      if (nombre === 'MEMBERSHIP_OUTSIDE') expect(andamio).toContain(`const OUTSIDE_NOTICE = '${frase}'`);
    }
    expect(MEMBERSHIP_UNSUPPORTED).toBe(dicho(puente, 2027));
    expect(MEMBERSHIP_UNSUPPORTED).toBe(host.split('\n').find(linea => linea.includes('Unsupported ='))?.match(/"([^"]+)"/)?.[1] ?? '');
    expect(aviso).toContain(`export const MEMBERSHIP_UNSUPPORTED = '${MEMBERSHIP_UNSUPPORTED}'`);
  });

  it('ninguna de las cinco se escribe a mano dentro de los brazos', () => {
    const texto = brazo('chat.join') + brazo('chat.leave');
    for (const [nombre] of ORDEN) {
      expect(texto.includes(exportada(nombre)), nombre).toBe(false);
    }
    expect(texto).toContain('MEMBERSHIP_');
  });
});

describe('ronda DC · el orden de las guardas es el medido en Android', () => {
  it('unirse: forma, baneo, pertenencia y solo entonces la escritura', () => {
    const original = java('chatJoin');
    const web = brazo('chat.join');
    for (const aguja of ['membershipApplicable(chat)', 'statusBlocked(member.status)', 'statusInside(member.status)', "_: 'joinChat'"]) {
      expect(web, aguja).toContain(aguja);
    }
    expect(web.indexOf('membershipApplicable')).toBeLessThan(web.indexOf('statusBlocked'));
    expect(web.indexOf('statusBlocked')).toBeLessThan(web.indexOf('statusInside'));
    expect(web.indexOf('statusInside')).toBeLessThan(web.indexOf("_: 'joinChat'"));
    expect(original.indexOf('ChatMembership.blocked')).toBeLessThan(original.indexOf('ChatMembership.inside'));
    expect(original.indexOf('ChatMembership.inside')).toBeLessThan(original.indexOf('new TdApi.JoinChat'));
  });

  it('salir: forma, pertenencia, propiedad y la escritura al final', () => {
    const original = java('chatLeave');
    const web = brazo('chat.leave');
    expect(web.indexOf('membershipApplicable')).toBeLessThan(web.indexOf('statusInside'));
    expect(web.indexOf('statusInside')).toBeLessThan(web.indexOf('statusCreator'));
    expect(web.indexOf('statusCreator')).toBeLessThan(web.indexOf("_: 'leaveChat'"));
    expect(original.indexOf('ChatMembership.inside')).toBeLessThan(original.indexOf('ChatOwnership.creator'));
    expect(original.indexOf('ChatOwnership.creator')).toBeLessThan(original.indexOf('readSuccessor'));
  });

  it('el heredero se lee antes de salir, que es para lo que existe el método', () => {
    const web = brazo('chat.leave');
    expect(web).toContain("_: 'getChatOwnerAfterLeaving'");
    expect(web.indexOf('getChatOwnerAfterLeaving')).toBeLessThan(web.indexOf("_: 'leaveChat'"));
    expect(java('readSuccessor')).toContain('new TdApi.GetChatOwnerAfterLeaving(chat.id)');
    expect(esquema).toContain('export type getChatOwnerAfterLeaving = {');
  });

  it('la cuenta que se puso delante no escribe con el estado leído de la anterior', () => {
    expect(brazo('chat.join').indexOf('context.selfId() !== owner')).toBeLessThan(brazo('chat.join').indexOf("_: 'joinChat'"));
    expect(brazo('chat.leave').indexOf('context.selfId() !== owner')).toBeLessThan(brazo('chat.leave').indexOf("_: 'leaveChat'"));
  });
});

describe('ronda DC · las cuatro respuestas de JoinChat y las dos salidas', () => {
  it('el brazo no mira la clase cruda: reusa la proyección del enlace de invitación', () => {
    expect(brazo('chat.join')).toContain('linkJoinOutcome(');
    expect(brazo('chat.join')).not.toContain('chatJoinResult');
    for (const variante of ['chatJoinResultSuccess', 'chatJoinResultRequestSent', 'chatJoinResultDeclined', 'chatJoinResultGuardBotApprovalRequired']) {
      expect(esquema, variante).toContain(`export type ${variante} = {`);
    }
  });

  it('el bot de seguridad se abre y, si no se puede, la respuesta lo dice', () => {
    const web = brazo('chat.join');
    expect(web).toContain("_: 'createPrivateChat'");
    expect(web).toContain('opened: false');
    expect(web).toContain('opened }');
    expect(java('openGuardBot')).toContain('new TdApi.CreatePrivateChat(botUserId, false)');
  });

  it('las cinco claves que puede responder el puente son las que traduce la pantalla', () => {
    const tabla = /export const MEMBERSHIP_STATES: string\[\] = \[([^\]]+)\]/.exec(modulo)?.[1] ?? '';
    const claves = [...tabla.matchAll(/'([^']+)'/g)].map(match => match[1]);
    expect(claves).toEqual(['joined', 'request', 'guard', 'declined', 'left']);
    for (const clave of claves) expect(aviso, clave).toContain(`case '${clave}'`);
    // `cancelled` y `transfer` son las dos respuestas del cuadro nativo: en la web el cuadro levanta antes de llamar.
    expect(claves).not.toContain('cancelled');
    expect(claves).not.toContain('transfer');
    expect(pantalla).toContain("()=>{setDialog(undefined);confirm('Salir de la comunidad'");
  });

  it('la propietaria recibe el plazo y el nombre, y sin herencia no hay nombre', () => {
    const web = brazo('chat.leave');
    expect(web).toContain('owner: true, when: ownershipMoment(chat), successor');
    expect(web).toContain("successorId(heir) > 0 ? personName(heir) : ''");
    expect(contrato).toContain('export interface ChatMembership {state:string;opened:boolean;owner?:boolean;when?:string;successor?:string}');
    expect(dicho(propiedad, 19)).toBe('immediate');
    expect(dicho(propiedad, 20)).toBe('seven_days');
    expect(modulo).toContain(`export const OWNERSHIP_IMMEDIATE = '${dicho(propiedad, 19)}';`);
    expect(modulo).toContain(`export const OWNERSHIP_SEVEN_DAYS = '${dicho(propiedad, 20)}';`);
  });

  it('salir de la conversación abierta la cierra, como en el puente', () => {
    const web = brazo('chat.leave');
    expect(web).toContain('if (target === context.activeId()) await context.closeChat();');
    expect(java('chatLeave')).toContain('if (session.activeChat == chat.id) session.closeChat();');
  });
});

describe('ronda DC · el nombre registrado y contado en las tres capas', () => {
  const lista = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(despacho)?.[1] ?? '';
  const nombres = [...lista.matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);

  it('los dos nombres están en la lista y una sola vez', () => {
    for (const nombre of ['chat.join', 'chat.leave']) {
      expect(nombres.filter(valor => valor === nombre)).toHaveLength(1);
      expect(despacho.split(`case '${nombre}': return session.webOperation`).length - 1).toBe(1);
    }
  });

  it('el borde promete tantos métodos RPC como la lista', () => {
    expect(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1])).toBe(nombres.length);
  });

  it('no son un transporte prestado: ni navegador, ni ruta de sesión', () => {
    const navegador = text('./web-browser.ts');
    for (const nombre of ['chat.join', 'chat.leave']) {
      expect(nombre.includes('.')).toBe(true);
      expect(navegador.includes(`'${nombre}'`), nombre).toBe(false);
    }
    expect(transporte).toContain("'chat.join', 'chat.leave',");
    expect(ambito).toContain("methods: ['chat.join', 'chat.leave', 'telegram.link', 'link.open', 'message.link']");
  });

  it('el andamio responde las mismas claves que el brazo', () => {
    expect(andamio).toContain("if (method === 'chat.join') {");
    expect(andamio).toContain('if (method === \'chat.leave\') {');
    expect(andamio).toContain("{ state: 'left', opened: false } satisfies ChatMembership");
    expect(andamio).toContain("state:'left', opened:false, owner:true,");
  });
});

describe('ronda DC · cada número citado señala hoy la línea que afirma', () => {
  const anchors: Record<string, string> = {
    'NativeBridge.java:742': 'case "chat.join":chatJoin(p,a);break;',
    'NativeBridge.java:743': 'case "chat.leave":chatLeave(p,a);break;',
    'NativeBridge.java:2027': 'private static final String MEMBERSHIP_UNSUPPORTED',
    'NativeBridge.java:2028': 'private static final String MEMBERSHIP_INSIDE',
    'NativeBridge.java:2029': 'private static final String MEMBERSHIP_OUTSIDE',
    'NativeBridge.java:2030': 'private static final String MEMBERSHIP_BLOCKED',
    'NativeBridge.java:2031': 'private static final String MEMBERSHIP_UNKNOWN',
    'NativeBridge.java:2039': 'private void chatJoin(JSONObject params, Answer a)',
    'NativeBridge.java:2049': 'private void chatLeave(JSONObject params, Answer a)',
    'NativeBridge.java:2068': 'private void readSuccessor(Answer a, TdApi.Chat chat)',
    'NativeBridge.java:2071': 'a.fail("La cuenta cambió. No se envió nada a Telegram.")',
    'NativeBridge.java:2110': 'private void readMembership(TdApi.Chat chat, Answer a',
    'NativeBridge.java:2119': 'private void finishJoin(TdApi.ChatJoinResult result, Answer a)',
    'NativeBridge.java:2128': 'private void openGuardBot(long botUserId, long owner',
    'ChatMembership.java:30': 'static boolean applicable(TdApi.Chat chat)',
    'ChatMembership.java:56': 'static boolean inside(TdApi.ChatMemberStatus status)',
    'ChatMembership.java:63': 'static boolean blocked(TdApi.ChatMemberStatus status)',
    'ChatOwnership.java:46': 'static String moment(TdApi.Chat chat)',
    'ChatOwnership.java:51': 'static boolean creator(TdApi.ChatMemberStatus status)',
    'ChatOwnership.java:66': 'static long successor(TdApi.User user)',
  };
  const fuentes: Record<string, string[]> = { 'NativeBridge.java': puente, 'ChatMembership.java': membresia, 'ChatOwnership.java': propiedad };

  it.each(Object.entries(anchors))('%s', (cita, aguja) => {
    const [archivo, numero] = cita.split(':');
    expect(fuentes[archivo][Number(numero) - 1], cita).toContain(aguja);
  });

  it('las cuatro reglas portadas coinciden con las líneas java que citan', () => {
    expect(membresia[31]).toContain('TdApi.ChatTypeBasicGroup || chat.type instanceof TdApi.ChatTypeSupergroup');
    expect(modulo).toContain("const type = chat?.type?._;\n  return type === 'chatTypeBasicGroup' || type === 'chatTypeSupergroup';");
    expect(propiedad[51]).toContain('TdApi.ChatMemberStatusCreator && ((TdApi.ChatMemberStatusCreator) status).isMember');
    expect(modulo).toContain("return status?._ === 'chatMemberStatusCreator' && status.is_member === true;");
    expect(propiedad[46]).toContain('return basic(chat) ? IMMEDIATE : SEVEN_DAYS');
    expect(modulo).toContain('return isBasic(chat) ? OWNERSHIP_IMMEDIATE : OWNERSHIP_SEVEN_DAYS;');
    expect(propiedad[66]).toContain('return user == null ? 0L : user.id');
  });
});
