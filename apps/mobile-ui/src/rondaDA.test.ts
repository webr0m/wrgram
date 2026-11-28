import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DA: el panel de enlaces de invitación ya estaba escrito, pero el puente web devolvía un array pelado con
 * claves que la pantalla no lee, así que `InviteLinksPanel.tsx:41` siempre llegaba al «No se pudieron cargar los
 * enlaces de invitación.» y las tres escrituras no tenían brazo.
 *
 * **Qué se comprueba aquí.** Que la política web (`web-invites.ts`) dice los mismos números y las mismas frases que
 * `InviteLinks.java` y `NativeBridge.java`; que los cuatro brazos del despacho respetan el orden de guardas del
 * puente; que la forma que sale del puente es la que el contrato y el panel esperan, clave por clave; y que el
 * marcador opaco que produce la web pasa el filtro con el que el panel decide si ofrece «Cargar más enlaces».
 *
 * **Las líneas citadas se leen, no se copian.** Cada aguja de la tabla se busca en la fila que dice citar: si Android
 * mueve la frase de sitio, esta prueba se rompe en lugar de dejar la web anclada a una línea que ya no dice nada.
 */

const texto = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
const filas = (ruta: string) => texto(ruta).split(/\r?\n/);
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const modelo = filas(`${javaDir}InviteLinks.java`);
const puente = filas(`${javaDir}NativeBridge.java`);
const politica = texto('../../api/src/telegram/web-invites.ts');
const armas = texto('../../api/src/telegram/web-operations.ts');
const despacho = texto('../../api/src/telegram/rpc.ts');
const mapa = texto('../../api/src/telegram/tdlib.ts');
const panel = texto('./InviteLinksPanel.tsx');
const pantalla = texto('./inviteLinkModel.ts');
const contrato = texto('./contract.ts');
const transporte = texto('./bridge.ts');
const ambito = texto('./desktopScope.ts');
const borde = texto('../../edge/src/index.ts');
const esquema = texto('../../api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');

/** La aguja tiene que aparecer justo una vez: dos brazos para el mismo nombre es un nombre que no se puede invocar. */
const una = (aguja: string, fuente: string, etiqueta = aguja) => {
  expect(fuente.split(aguja).length - 1, etiqueta).toBe(1);
};

const linea = (fuente: string[], numero: number): string => fuente[numero - 1] ?? '';

/** El cuerpo de un brazo del despacho web, entre su `case` y el `case` siguiente. */
function brazo(nombre: string): string {
  const inicio = armas.indexOf(`case '${nombre}': {`);
  if (inicio < 0) throw new Error(`el puente web no tiene el brazo ${nombre}`);
  const siguiente = armas.indexOf('\n    case ', inicio + 1);
  return armas.slice(inicio, siguiente < 0 ? armas.length : siguiente);
}

/** Las claves del objeto que `inviteRow` devuelve, leídas del archivo web. */
function clavesFila(): string[] {
  const cuerpo = politica.slice(politica.indexOf('export function inviteRow'));
  const literal = /return \{([\s\S]*?)\n  \};/.exec(cuerpo)?.[1] ?? '';
  return [...literal.matchAll(/^\s*([a-zA-Z]+)\s*[:,]/gm)].map(match => match[1]);
}

/** Las claves de una interfaz del contrato, leídas de su línea. */
function clavesInterfaz(nombre: string): string[] {
  const fila = contrato.split(/\r?\n/).find(row => row.includes(`export interface ${nombre} `) || row.includes(`export type ${nombre} =`));
  if (!fila) throw new Error(`el contrato ya no declara ${nombre}`);
  return [...fila.matchAll(/(?:^|[{;])\s*([a-zA-Z]+)\??:/g)].map(match => match[1]);
}

/**
 * Las líneas java que la ronda cita, con lo que cada una tiene que seguir diciendo.
 */
const AGUJAS: [string, number, string][] = [
  ['InviteLinks.java', 12, 'static final int PAGE = 20;'],
  ['InviteLinks.java', 13, 'static final int MAX_URL = 512;'],
  ['InviteLinks.java', 14, 'static final int MAX_NAME = 32;'],
  ['InviteLinks.java', 15, 'static final int MAX_MEMBERS = 99_999;'],
  ['InviteLinks.java', 16, 'static final int MAX_SPAN = 31_536_000;'],
  ['InviteLinks.java', 26, "Integer.toString(Math.max(0, date)) + ':'"],
  ['InviteLinks.java', 32, 'throw new IllegalArgumentException("El marcador de enlaces no es válido.");'],
  ['InviteLinks.java', 41, 'if (link == null || link.inviteLink == null || link.inviteLink.isEmpty() || link.inviteLink.length() > MAX_URL) return null;'],
  ['InviteLinks.java', 55, '"paid", link.subscriptionPricing != null'],
  ['InviteLinks.java', 62, 'boolean full = values.length() >= PAGE;'],
  ['InviteLinks.java', 66, 'data.put("cursor", token(last.getInt("created"), last.getString("link")));'],
  ['InviteLinks.java', 74, '|tg://join\\\\?invite=\\\\S+)'],
  ['InviteLinks.java', 84, 'if (approval && memberLimit > 0) return "Un enlace que exige aprobación no puede limitar además el número de miembros.";'],
  ['InviteLinks.java', 93, 'if (value > Integer.MAX_VALUE) throw new IllegalArgumentException("La caducidad del enlace no es válida.");'],
  ['InviteLinks.java', 99, 'return link != null && !link.isPrimary && link.subscriptionPricing == null && !link.isRevoked;'],
  ['NativeBridge.java', 761, 'case "chat.invitelinks":inviteLinks(p,a);break;'],
  ['NativeBridge.java', 762, 'case "chat.invitelink.create":try{inviteLinkForm(p,a,true);}'],
  ['NativeBridge.java', 763, 'case "chat.invitelink.edit":try{inviteLinkForm(p,a,false);}'],
  ['NativeBridge.java', 764, 'case "chat.invitelink.revoke":revokeInviteLink(p,a);break;'],
  ['NativeBridge.java', 3640, 'private void inviteLinks(JSONObject p,Answer a){'],
  ['NativeBridge.java', 3647, 'a.fail("Vuelve a abrir los enlaces para continuar.")'],
  ['NativeBridge.java', 3650, 'clearLinkCursor();'],
  ['NativeBridge.java', 3652, 'permiso para revisar sus enlaces de invitación'],
  ['NativeBridge.java', 3676, 'private void inviteLinkForm(JSONObject p,Answer a,boolean create)throws Exception{'],
  ['NativeBridge.java', 3679, 'if(p.has("accountId")&&BridgePolicy.id(p,"accountId")!=session.selfId){a.ok(false);return;}'],
  ['NativeBridge.java', 3683, '!InviteLinks.validUrl(url))throw new IllegalArgumentException("El enlace no es válido.");'],
  ['NativeBridge.java', 3689, 'String problem=InviteLinks.problem(name,expiresIn,memberLimit,approval);'],
  ['NativeBridge.java', 3696, 'permiso para crear enlaces de invitación'],
  ['NativeBridge.java', 3708, 'a.fail("Telegram ya no reconoce ese enlace en este chat.")'],
  ['NativeBridge.java', 3710, 'Los enlaces de suscripción se administran desde Stars.'],
  ['NativeBridge.java', 3711, 'El enlace principal no admite nombre, caducidad ni límite'],
  ['NativeBridge.java', 3712, 'Ese enlace ya está revocado y no se puede editar.'],
  ['NativeBridge.java', 3716, 'permiso para editar sus enlaces de invitación'],
  ['NativeBridge.java', 3717, 'Solo el propietario puede cambiar un enlace creado por otra persona.'],
  ['NativeBridge.java', 3734, 'private void revokeInviteLink(JSONObject p,Answer a){'],
  ['NativeBridge.java', 3742, 'a.fail("Indica qué enlace quieres revocar.")'],
  ['NativeBridge.java', 3745, 'current.inviteLink.equals(linkUrl)'],
  ['NativeBridge.java', 3748, 'permiso para revocar sus enlaces de invitación'],
  ['NativeBridge.java', 3749, 'Solo el propietario puede revocar un enlace creado por otra persona.'],
];

const fuenteJava = (nombre: string) => (nombre === 'InviteLinks.java' ? modelo : puente);

describe('las líneas java que la ronda DA cita siguen diciendo lo que se afirma', () => {
  it.each(AGUJAS)('%s:%s', (archivo, numero, aguja) => {
    expect(linea(fuenteJava(archivo), numero), `${archivo}:${numero}`).toContain(aguja);
  });
});

describe('la política web dice los mismos números que el modelo java', () => {
  it('los cinco topes, con el mismo texto de la tabla', () => {
    for (const [constante, lineaJava] of [['INVITE_PAGE', 12], ['INVITE_URL', 13], ['INVITE_NAME', 14], ['INVITE_MEMBERS', 15], ['INVITE_SPAN', 16]] as const) {
      const valor = lineaJava === 15 ? '99_999' : lineaJava === 16 ? '31_536_000' : /(\d+)/.exec(linea(modelo, lineaJava))?.[1] ?? '';
      expect(politica, `${constante} = ${valor}`).toContain(`export const ${constante} = ${valor};`);
    }
  });

  it('cada frase que responde el puente existe literalmente en Android', () => {
    const citas = [...politica.matchAll(/^export const INVITE_[A-Z_]+ = '([^']+)';$/gm)].map(match => match[1]);
    const bloque = politica.slice(politica.indexOf('export const INVITE_PERMISSION = {'), politica.indexOf('};', politica.indexOf('export const INVITE_PERMISSION = {')));
    const permisos = [...bloque.matchAll(/^ {2}[a-z]+: '([^']+)',$/gm)].map(match => match[1]);
    const inicioProblema = politica.indexOf('export const INVITE_PROBLEM = {');
    const motivos = [...politica.slice(inicioProblema, politica.indexOf('};', inicioProblema)).matchAll(/^ {2}[a-z]+: '([^']+)',$/gm)].map(match => match[1]);
    const todas = [...citas, ...permisos, ...motivos].filter(frase => frase !== 'WRGram');
    expect(todas.length).toBeGreaterThan(20);
    for (const frase of todas) {
      expect([puente, modelo].some(filasJava => filasJava.join('\n').includes(`"${frase}"`)), frase).toBe(true);
    }
  });
});

describe('los cuatro brazos del puente web siguen el orden de guardas del puente android', () => {
  it('cada nombre tiene un brazo, una línea de despacho y un sitio en la lista', () => {
    for (const nombre of ['chat.invitelinks', 'chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke']) {
      una(`\n    case '${nombre}': {`, armas, `brazo ${nombre}`);
      una(`\n    case '${nombre}': return session.webOperation(method, params);`, despacho, `despacho ${nombre}`);
      const web = despacho.slice(despacho.indexOf('export const WEB_METHODS'), despacho.indexOf('] as const'));
      expect(web.split(`'${nombre}'`).length - 1, `declaración ${nombre}`).toBe(1);
    }
  });

  it('listar: chat, marcador, permiso y página, en ese orden', () => {
    const cuerpo = brazo('chat.invitelinks');
    // La rama del marcador: se valida lo que el puente guardó y solo entonces se lee la siguiente página.
    const seguir = cuerpo.slice(cuerpo.indexOf('if (marker) {'));
    for (const paso of ['inviteCursorHeld(context', 'return inviteLoad(context, target, revoked, marker)']) {
      expect(seguir, paso).toContain(paso);
    }
    expect(seguir.indexOf('inviteCursorHeld')).toBeLessThan(seguir.indexOf('return inviteLoad'));
    // La rama de empezar de nuevo: `NativeBridge.java:3650` tira la marca antes de preguntar el permiso.
    const fresca = cuerpo.slice(cuerpo.indexOf('inviteClear(context)'));
    const pasos = ['inviteClear(context)', 'await invitePermission(context, target, INVITE_PERMISSION.list)', 'return inviteLoad(context, target, revoked)'];
    for (const paso of pasos) expect(fresca, paso).toContain(paso);
    for (const [indice, paso] of pasos.entries()) {
      if (!indice) continue;
      expect(fresca.indexOf(paso), `${pasos[indice - 1]} → ${paso}`).toBeGreaterThan(fresca.indexOf(pasos[indice - 1]));
    }
    expect(cuerpo).toContain('inviteChat(context, target)');
    expect(cuerpo).toContain('inviteCursor(params.cursor)');
    expect(cuerpo.indexOf('inviteChat')).toBeLessThan(cuerpo.indexOf('inviteCursor(params.cursor)'));
  });

  it('crear: chat, cuenta, formulario, permiso, escritura y marcador retirado', () => {
    const cuerpo = brazo('chat.invitelink.create');
    const pasos = ['await inviteChat(context, target)', 'inviteStaleAccount(context, params)', 'inviteProblem(name, expiresIn, memberLimit, approval)', 'await invitePermission(context, target, INVITE_PERMISSION.create)', "_: 'createChatInviteLink'", 'inviteClear(context)', 'await context.refreshChat(target)'];
    for (const paso of pasos) expect(cuerpo, paso).toContain(paso);
    for (const [indice, paso] of pasos.entries()) {
      if (!indice) continue;
      expect(cuerpo.indexOf(paso), `${pasos[indice - 1]} → ${paso}`).toBeGreaterThan(cuerpo.indexOf(pasos[indice - 1]));
    }
    // `NativeBridge.java:3696`: el permiso se pide después de validar el formulario, no antes, y el enlace sin título se guarda con el nombre de la app.
    expect(cuerpo).toContain('name: name || INVITE_DEFAULT_NAME');
    expect(cuerpo).toContain('if (problem) invalid(problem);');
  });

  it('cambiar: url, formulario, lectura, forma, permiso, creador y escritura', () => {
    const cuerpo = brazo('chat.invitelink.edit');
    const pasos = ['inviteValidUrl(link)', 'inviteProblem(name, expiresIn, memberLimit, approval)', "_: 'getChatInviteLink'", 'invalid(INVITE_GONE)', 'inviteEditable(current)', 'INVITE_SUBSCRIPTION', 'INVITE_PRIMARY', 'INVITE_REVOKED', 'INVITE_PERMISSION.edit', 'invalid(INVITE_FOREIGN)', "_: 'editChatInviteLink'"];
    for (const paso of pasos) expect(cuerpo, paso).toContain(paso);
    for (const [indice, paso] of pasos.entries()) {
      if (!indice) continue;
      expect(cuerpo.indexOf(paso), `${pasos[indice - 1]} → ${paso}`).toBeGreaterThanOrEqual(cuerpo.indexOf(pasos[indice - 1]));
    }
    // `NativeBridge.java:3708`: se lee antes de tocar, porque la fila de la pantalla puede ser vieja.
    expect(cuerpo).toContain('current?.invite_link !== link');
    expect(cuerpo).toContain('creator !== context.selfId()');
  });

  it('revocar: enlace, lectura, lo ya revocado no es error, permiso, creador y escritura', () => {
    const cuerpo = brazo('chat.invitelink.revoke');
    const pasos = ['invalid(INVITE_NO_LINK)', "_: 'getChatInviteLink'", 'invalid(INVITE_GONE)', 'if (current.is_revoked === true) return false;', 'INVITE_PERMISSION.revoke', 'invalid(INVITE_FOREIGN_REVOKE)', "_: 'revokeChatInviteLink'"];
    for (const paso of pasos) expect(cuerpo, paso).toContain(paso);
    for (const [indice, paso] of pasos.entries()) {
      if (!indice) continue;
      expect(cuerpo.indexOf(paso), `${pasos[indice - 1]} → ${paso}`).toBeGreaterThan(cuerpo.indexOf(pasos[indice - 1]));
    }
    // `NativeBridge.java:3745`: revocar lo ya revocado responde `false`, no una frase de error.
    expect(cuerpo).toContain('await context.refreshChat(target)');
  });

  it('el creador de la lista lo fija la sesión: el visitante no elige de quién se lista', () => {
    const carga = armas.slice(armas.indexOf('async function inviteLoad'));
    expect(carga).toContain('creator_user_id: Number(context.selfId())');
    expect(panel).not.toContain('creator:');
    expect(transporte).not.toContain('chat.invitelinks", { creator');
  });
});

describe('la forma que sale del puente es la que el panel lee', () => {
  it('las trece claves de la fila son las del contrato', () => {
    expect(clavesFila()).toEqual(clavesInterfaz('InviteLink'));
    expect(clavesFila()).toHaveLength(13);
  });

  it('la página lleva total, links, revoked, next y el cursor cuando toca', () => {
    expect(clavesInterfaz('InviteLinkPage').sort()).toEqual(['cursor', 'links', 'next', 'revoked', 'total']);
    for (const acceso of ['page.links', 'page.total']) expect(panel, acceso).toContain(acceso);
    for (const acceso of ['page.next', 'page.cursor']) expect(pantalla, acceso).toContain(acceso);
    expect(panel).toContain('if (!page || !Array.isArray(page.links)) throw new Error(');
    expect(panel).toContain('setTotal(page.total);');
  });

  it('el marcador que produce la web pasa el filtro con el que el panel ofrece más enlaces', () => {
    const plantilla = /export function inviteToken[^}]+return (`[^`]+`);/.exec(politica)?.[1];
    expect(plantilla, 'inviteToken').toBeTruthy();
    expect(plantilla).toContain('Math.max(0, Math.trunc(date))');
    const filtro = /=== 'string' && (\/[^/]+\/)\.test/.exec(pantalla)?.[1] ?? '';
    expect(filtro, 'cursorFor').toBeTruthy();
    const expresion = new RegExp(filtro.slice(1, -1));
    // Misma forma que `InviteLinks.java:26`: fecha sin signo, dos puntos, enlace sin espacios.
    expect(expresion.test('1700000019:https://t.me/+QwErTy')).toBe(true);
    expect(expresion.test('-5:https://t.me/+QwErTy')).toBe(false);
    expect(expresion.test('1700000019:con espacio')).toBe(false);
    expect(expresion.test('')).toBe(false);
    expect(linea(modelo, 66)).toContain('token(last.getInt("created"), last.getString("link"))');
    expect(politica).toContain('data.cursor = inviteToken(rows[rows.length - 1].created, rows[rows.length - 1].link);');
  });

  it('la pestaña pedida viaja como la lee el puente', () => {
    expect(panel).toContain("{ id: chat.id, revoked: showing, cursor: marker } : { id: chat.id, revoked: showing }");
    expect(brazo('chat.invitelinks')).toContain('boolean(params.revoked, false)');
    expect(politica).toContain('revoked, next: false');
  });
});

describe('lo que la web escribe en TDLib existe en el esquema y no se inventa', () => {
  const ordenes: [string, string[]][] = [
    ['getChatInviteLinks', ['chat_id', 'creator_user_id', 'is_revoked', 'offset_date', 'offset_invite_link', 'limit']],
    ['getChatInviteLink', ['chat_id', 'invite_link']],
    ['createChatInviteLink', ['chat_id', 'name', 'expiration_date', 'member_limit', 'creates_join_request']],
    ['editChatInviteLink', ['chat_id', 'invite_link', 'name', 'expiration_date', 'member_limit', 'creates_join_request']],
    ['revokeChatInviteLink', ['chat_id', 'invite_link']],
  ];

  it('las cinco funciones y los campos que la web les escribe', () => {
    for (const [nombre, campos] of ordenes) {
      const cuerpo = new RegExp(`export type ${nombre}(\\$Input)? = \\{([\\s\\S]*?)\\n  \\}`).exec(esquema)?.[2];
      expect(cuerpo, nombre).toBeTruthy();
      for (const campo of campos) {
        expect(new RegExp(`\\b${campo}\\??:`).test(cuerpo as string), `${nombre}.${campo}`).toBe(true);
      }
      expect(armas, nombre).toContain(`_: '${nombre}'`);
    }
  });

  it('ningún nombre crudo de TDLib sale al navegador', () => {
    for (const [nombre] of ordenes) expect(despacho).not.toContain(`'${nombre}'`);
    for (const nombre of ['inviteRow', 'invitePage', 'inviteCursor', 'inviteValidUrl', 'inviteEditable']) {
      expect(despacho, nombre).not.toContain(nombre);
      expect(panel, nombre).not.toContain(nombre);
    }
  });

  it('el hueco del marcador vive en la sesión, no en el objeto que se arma por llamada', () => {
    expect(mapa).toContain('private readonly webInvites = { owner: \'\', chat: \'\', revoked: false, date: 0, link: \'\' };');
    expect(mapa).toContain('invites: this.webInvites,');
    expect(armas).toContain('invites?: { owner: string; chat: string; revoked: boolean; date: number; link: string };');
    expect(armas).toContain('if (context.invites) Object.assign(context.invites, { owner: \'\', chat: \'\', revoked: false, date: 0, link: \'\' });');
    expect(armas).toContain('if (!held?.owner || held.owner !== context.selfId() || held.chat !== target || held.revoked !== revoked || held.date !== marker.date || held.link !== marker.link) invalid(INVITE_STALE);');
    expect(linea(puente, 3647)).toContain('linkOwner!=session.selfId||linkChat!=chat.id||linkRevoked!=revoked||linkOffsetDate!=cursor.date');
  });
});

describe('el panel sigue siendo un nombre del puente y el borde no cambia de cuenta', () => {
  it('los cuatro nombres están en la familia de administración de comunidades', () => {
    for (const nombre of ['chat.invitelinks', 'chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke']) {
      expect(ambito, nombre).toContain(`'${nombre}'`);
    }
  });

  it('las tres escrituras esperan la confirmación larga del puente', () => {
    const bloque = transporte.slice(transporte.indexOf('const USER_DRIVEN'), transporte.indexOf(']);', transporte.indexOf('const USER_DRIVEN')));
    for (const nombre of ['chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke']) {
      expect(bloque, nombre).toContain(`'${nombre}'`);
    }
    expect(bloque).not.toContain("'chat.invitelinks'");
  });

  it('el borde sigue prometiendo tantos métodos como el despacho declara', () => {
    const prometidos = Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1]);
    const web = despacho.slice(despacho.indexOf('export const WEB_METHODS'), despacho.indexOf('] as const'));
    expect(prometidos, 'TG_METODOS').toBe([...web.matchAll(/'([a-zA-Z.]+)'/g)].length);
  });
});
