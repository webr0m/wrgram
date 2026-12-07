import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADMIN_EVENT_REFUSALS, adminEventSample } from './adminEvents';
import { DESKTOP_AVAILABLE, DESKTOP_PENDING } from './desktopScope';

/**
 * Ronda DQ: el registro de actividad administrativa deja de devolver la trama cruda de TDLib.
 *
 * **Qué faltaba.** `groups.events` tenía nombre, despacho y pantalla desde la ronda DM, pero el brazo contestaba el
 * `chatEventLog` tal cual lo entrega Telegram. La interfaz compartida pide `AdminEvent[]` (`App.tsx:393`), y un
 * objeto sin `length` hace que el panel caiga siempre en «Telegram no devolvió eventos recientes»: en Android el
 * registro pintaba filas y en el navegador no pintaba ninguna. Además la petición se construía con lo que traía la
 * llamada —`params.query`, `params.from`, `params.limit`— y con `filters: null`, que en TDLib es otra forma de no
 * devolver nada.
 *
 * **Qué se prueba aquí.** Que el puente despacha la orden en su fila y la proyecta en la suya (`NativeBridge.java:602`
 * y `:2301`); que las diez frases del muestrario del andamio son letras del método `adminEventDescription`
 * (`:2302-2341`) y no etiquetas inventadas para la vista de diseño; que los cuatro nombres del autor son los de
 * `senderName:1312-1316` y el corte es el de `NativeSnapshot.limit:552`; que el brazo del gateway no negocia la
 * búsqueda, el techo ni las casillas con quien llama, y que las frases las toma del módulo de la ronda y no las copia;
 * que el andamio modela la fila proyectada y no la trama, detrás de la puerta de escritorio; y que Windows sigue sin
 * ella, declarado y no fingido.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const ficha = rows(`${javaDir}NativeSnapshot.java`);
const brazo = rows('../../api/src/telegram/web-adminevents.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const agenda = rows('../../api/src/telegram/rpc.ts');
const borde = rows('../../edge/src/index.ts');
const andamio = rows('./preview.ts');
const contrato = text('./contract.ts');
const aplicacion = rows('./App.tsx');
const alcance = rows('./desktopScope.ts');

function linea(filas: string[], at: number, aguja: string) {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** El brazo del despacho, desde su `case` hasta la víspera del siguiente: lo que ejecuta, sin lo que explica. */
function tramo(nombre: string): string {
  const inicio = brazos.findIndex(fila => fila.trim().startsWith(`case '${nombre}'`));
  if (inicio < 0) throw new Error(`el despacho no tiene brazo para ${nombre}`);
  const siguiente = brazos.findIndex((fila, at) => at > inicio && /^ {4}(case |default:)/.test(fila));
  return brazos.slice(inicio, siguiente < 0 ? brazos.length : siguiente)
    .filter(fila => !/^\s*(\/\/|\*|\/\*|--)/.test(fila)).join('\n');
}

describe('el puente: la orden, su proyección y sus frases', () => {
  it('`groups.events` sale de su rama del `switch`', () => {
    linea(puente, 602, 'case "groups.events":adminEvents(p,a);break;');
  });
  it('`adminEvents` es la fila que fija el blanco, la forma y la petición', () => {
    linea(puente, 2301, 'TdApi.Chat chat=target(params);if(!(chat.type instanceof TdApi.ChatTypeSupergroup)');
    linea(puente, 2301, `"${ADMIN_EVENT_REFUSALS.notCommunity}"`);
    linea(puente, 2301, 'new TdApi.GetChatEventLog(chat.id,"",0,50,allEventFilters(),new long[0])');
    linea(puente, 2301, 'session.senderName(event.memberId)');
    linea(puente, 2301, '"id",Long.toString(event.id),"date",event.date,"title",NativeSnapshot.limit(actor,80),"description",adminEventDescription(event.action)');
  });
  it('el muestrario del andamio no escribe una sola frase propia', () => {
    const cuerpo = puente.slice(2301, 2341).join('\n');
    const filas = adminEventSample(0);
    expect(filas.length).toBe(10);
    for (const fila of filas) {
      expect(cuerpo, fila.description).toContain(`return "${fila.description}"`);
      expect(fila.description).not.toBe('');
    }
    // Y las treinta y siete siguen siendo treinta y siete: el andamio pinta diez, no las inventa.
    expect([...cuerpo.matchAll(/return "/g)].length).toBe(38);
  });
  it('los cuatro nombres del autor y su corte, medidos en sus archivos', () => {
    linea(sesion, 1312, 'return "Tú"');
    linea(sesion, 1313, '"Usuario de Telegram"');
    linea(sesion, 1315, '"Conversación"');
    linea(sesion, 1316, 'return "Telegram"');
    linea(ficha, 552, 'text.length()>size?text.substring(0,size)+"…"');
    const titulos = adminEventSample(0).map(fila => fila.title);
    expect(titulos.filter(titulo => titulo === 'Tú').length).toBeGreaterThan(0);
    expect(titulos).toContain('Usuario de Telegram');
    expect(titulos).toContain('Telegram');
    for (const titulo of titulos) expect(titulo.length).toBeLessThanOrEqual(80);
  });
});

describe('el brazo del gateway proyecta, no reenvía', () => {
  const abierta = tramo('groups.events');
  it('lee la forma antes de preguntar el registro', () => {
    expect(abierta.indexOf("'getChat'")).toBeLessThan(abierta.indexOf("'getChatEventLog'"));
    expect(abierta).toContain("if (chat.type?._ !== 'chatTypeSupergroup') invalid(ADMIN_NOT_SUPER);");
  });
  it('la petición es la del puente: nada de lo que trae la llamada decide qué se lee', () => {
    expect(abierta).toContain("query: '', from_event_id: 0, limit: ADMIN_EVENT_LIMIT");
    expect(abierta).toContain('filters: adminEventFilters(), user_ids: []');
    for (const suelta of ['params.query', 'params.limit', 'params.from', 'params.filters']) {
      expect(abierta, suelta).not.toContain(suelta);
    }
  });
  it('las frases vienen del módulo de la ronda, copiadas del archivo de Android', () => {
    expect(abierta).toContain('ADMIN_NOT_SUPER');
    expect(abierta).not.toContain(ADMIN_EVENT_REFUSALS.notCommunity);
    expect(brazo.join('\n')).toContain(`export const ADMIN_NOT_SUPER = '${ADMIN_EVENT_REFUSALS.notCommunity}';`);
    const pascal = (nombre: string) => nombre[0].toUpperCase() + nombre.slice(1);
    const pares = [...brazo.join('\n').matchAll(/^ {2}\['(chatEvent[A-Za-z]+)', '(.+)'\],$/gm)];
    expect(pares).toHaveLength(37);
    const cuerpo = puente.slice(2301, 2341).join('\n');
    for (const [, nombre, frase] of pares) {
      expect(cuerpo, `${nombre} · ${frase}`).toContain(`if(action instanceof TdApi.${pascal(nombre)})return "${frase}"`);
    }
    expect(cuerpo).toContain('return "Acción administrativa"');
    expect(brazo.join('\n')).toContain("export const ADMIN_EVENT_FALLBACK = 'Acción administrativa';");
    expect(brazo.join('\n')).toContain('ADMIN_FILTER_FIELDS');
  });
  it('el actor se lee una vez por autor y con sus cuatro salidas', () => {
    expect(abierta).toContain('await adminActor(context, sender)');
    const ayudante = brazos.slice(brazos.findIndex(fila => fila.startsWith('async function adminActor')), brazos.findIndex(fila => fila.startsWith('/** `TelegramCache.java:64`'))).join('\n');
    expect(ayudante).toContain(`return ${'ADMIN_SELF'}`);
    expect(ayudante).toContain('ADMIN_NO_USER');
    expect(ayudante).toContain('ADMIN_NO_CHAT');
    expect(ayudante).toContain('ADMIN_NO_SENDER');
    expect(ayudante).not.toContain('params.');
  });
});

describe('la pantalla y el andamio', () => {
  it('`App.tsx` solo lee los cuatro campos de la fila', () => {
    linea(aplicacion, 394, "void run<AdminEvent[]>('groups.events',{id:chat.id})");
    expect(aplicacion[395]).toContain('{event.title}');
    expect(aplicacion[395]).toContain('event.date*1000');
    expect(aplicacion[395]).toContain('{event.description}');
    // Ninguna clave suelta de TDLib entra en la interfaz: lo que pinta la pantalla es lo que Android proyecta.
    const panel = aplicacion.slice(389, 394).join('\n');
    for (const suelta of ['event.action', 'member_id', 'chatEvent', 'raw.']) {
      expect(panel, suelta).not.toContain(suelta);
    }
  });
  it('el contrato sigue siendo el de cuatro campos', () => {
    expect(contrato).toContain('export interface AdminEvent {id:string;date:number;title:string;description:string}');
  });
  it('el andamio modela la fila proyectada, detrás de la puerta de escritorio', () => {
    const rama = andamio.findIndex(fila => fila.includes("if (method === 'groups.events')"));
    const puerta = andamio.findIndex(fila => fila.includes("if (state.platform === 'desktop') { const gap = desktopGapRefusal(method)"));
    expect(rama).toBeGreaterThan(puerta);
    expect(andamio[rama]).toContain('designAdminLog(state, String(params.id ?? state.active))');
    const funcion = andamio.slice(andamio.findIndex(fila => fila.startsWith('function designAdminLog'))).join('\n');
    expect(funcion).toContain("if (!isSupergroupOrChannel(chat)) throw new Error(ADMIN_EVENT_REFUSALS.notCommunity);");
    expect(funcion).toContain('return adminEventSample();');
    // Y la trama cruda no se cuela ni en la rama ni en su función.
    expect(`${andamio[rama]}\n${funcion}`).not.toContain('chatEventLog');
  });
  it('las fechas del muestrario caben en las cuarenta y ocho horas que dice el panel', () => {
    const ahora = Math.floor(Date.now() / 1000);
    const edades = adminEventSample(ahora).map(fila => ahora - fila.date);
    expect(Math.max(...edades)).toBeLessThanOrEqual(48 * 3600);
    expect([...edades].sort((a, b) => a - b)).toEqual(edades);
  });
});

describe('el alcance y la agenda', () => {
  it('Windows sigue sin el registro, declarado y no fingido', () => {
    const pendiente = DESKTOP_PENDING.find(claim => claim.methods.includes('groups.events'));
    expect(pendiente?.label).toContain('ver la lista de expulsados');
    expect(DESKTOP_AVAILABLE.flatMap(claim => claim.methods)).not.toContain('groups.events');
    linea(alcance, 92, "'groups.create', 'groups.createSuper', 'groups.banned', 'groups.events'");
  });
  it('la agenda la conoce y el borde cuenta lo mismo', () => {
    const despacho = agenda.findIndex(fila => fila.includes("case 'groups.events'"));
    expect(agenda[despacho]).toContain('return session.webOperation(method, params);');
    const lista = (/export const WEB_METHODS = \[([\s\S]*?)\] as const;/.exec(agenda.join('\n'))?.[1] ?? '')
      .split(',').map(item => item.trim().replace(/^'|'$/g, '')).filter(Boolean);
    expect(lista).toContain('groups.events');
    linea(borde, 117, `const TG_METODOS = ${lista.length};`);
  });
});
