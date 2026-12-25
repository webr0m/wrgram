import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { join, resolve } from 'node:path';

/**
 * Ronda FV: los dos brazos del bot conectado.
 *
 * **Qué se debía.** La FS abrió la cuenta al revés —los nombres que Android declara y la web no contesta— y salió
 * **17**. Dos de ellos eran `business.bot.pause` y `business.bot.remove`, y eran los únicos dos del censo que no
 * piden nada del aparato: el puente de Android los despacha en `NativeBridge.java:657-658` con una orden de TDLib
 * y un `a.ok(true)`, sin cámara, sin sensor, sin visor nativo y sin segunda sesión. FV los escribe y deja los
 * **15** que quedan donde estaban, con su razón medida.
 *
 * **Qué se copia.** Las dos líneas del puente, no una aproximación. El `chatId` lo criba `BridgePolicy.id:59`, el
 * booleano baja con la clave `value` que Android lee con `p.getBoolean("value")` —sin hueco: si falta, el puente
 * falla y aquí también—, la respuesta es `true` pelado y no el objeto `Ok`, y nadie vuelve a leer el bot después:
 * el `businessBotDto` de `:4431` lo llama Android desde otra rama, no desde estas dos.
 *
 * **Qué no es FV.** No es un botón nuevo: ninguna pantalla de ninguna capa escribe estos dos nombres, y por eso la
 * FS los contó entre los tres que «ninguna capa escribe». Ahora tienen brazo, así que la resta del portón baja a
 * **15** y la partición queda en **13** llamados + **1** nombrado + **1** que nadie escribe. `groups.banned` sigue
 * sin brazo a propósito: la lista de expulsados ya se lee por `groups.members.page` con `filter:'banned'`, que es
 * el mismo `supergroupMembersFilterBanned` de `:2899` con la guarda de permisos ya resuelta. Cero cuenta real, cero
 * viaje al miniPC: los dos brazos no se ejercitan contra Telegram, los ejercita `web-operations.test.ts` con su
 * `invoke` de mentira.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const texto = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const filas = (ruta: string) => texto(ruta).split('\n');
const bytes = (ruta: string) => readFileSync(resolve(raiz, ruta)).length;
const java = 'apps/mobile/android/app/src/main/java/cc/webrom/wrgram/';

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(f: string[], at: number, aguja: string): string {
  const fila = (f[at - 1]?.includes(aguja) ? f[at - 1] : f.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

const rpc = filas('apps/api/src/telegram/rpc.ts');
const rpcTexto = texto('apps/api/src/telegram/rpc.ts');
const despacho = filas('apps/api/src/telegram/web-operations.ts');
const gateway = filas('apps/api/src/telegram/web-operations.test.ts');
const puente = filas(`${java}NativeBridge.java`);
const politica = filas(`${java}BridgePolicy.java`);
const borde = filas('apps/edge/src/index.ts');
const alcance = filas('apps/mobile-ui/src/desktopScope.ts');
const interfaz = filas('apps/mobile-ui/src/App.tsx');
const criba = filas('scripts/check-web-parity.mjs');

const lista = [...(new RegExp('export const WEB_METHODS = \\[([\\s\\S]*?)\\] as const').exec(rpcTexto)?.[1] ?? '').matchAll(/'([a-zA-Z.]+)'/g)].map(m => m[1]);
const host = [...(new RegExp('export const HOST_ONLY_METHODS = \\[([\\s\\S]*?)\\] as const').exec(rpcTexto)?.[1] ?? '').matchAll(/'([a-zA-Z.]+)'/g)].map(m => m[1]);
const navegador = [...texto('apps/mobile-ui/src/web-browser.ts').matchAll(/new Set\(\[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(i => i[1]));
const brazosWeb = new Set<string>([...lista, ...host, ...navegador, 'connect', 'logout']);
const android = new Set([...texto(`${java}BridgePolicy.java`).matchAll(/"([a-z][a-zA-Z.]+)"/g)].map(m => m[1]).filter(n => n !== 'method'));
const casos = new Set([...texto(`${java}NativeBridge.java`).matchAll(/case "([a-z][a-zA-Z.]+)"/g)].map(m => m[1]));

/** El `TdApi.X` de la rama del puente, escrito como TDLib nombra la función. */
const verboNativo = (at: number): string => {
  const fila = puente[at - 1] ?? '';
  const nombre = /new TdApi\.([A-Z]\w+)\(/.exec(fila)?.[1];
  if (!nombre) throw new Error(`NativeBridge.java:${at} no construye ninguna orden`);
  return nombre.charAt(0).toLowerCase() + nombre.slice(1);
};

function fuentes(dir: string, into: string[] = []): string[] {
  for (const entrada of readdirSync(resolve(raiz, dir))) {
    const ruta = join(dir, entrada);
    if (statSync(resolve(raiz, ruta)).isDirectory()) fuentes(ruta, into);
    else if (/\.tsx?$/.test(entrada) && !entrada.includes('.test.')) into.push(ruta);
  }
  return into;
}
const llamados = new Set<string>();
const nombrados = new Set<string>();
for (const ruta of fuentes('apps/mobile-ui/src')) {
  const cuerpo = texto(ruta);
  for (const m of cuerpo.matchAll(/\b(?:request|run|sendRequest)(?:<[^(]*>)?\(\s*'([a-z][a-zA-Z0-9._]*)'/g)) llamados.add(m[1]);
  for (const m of cuerpo.matchAll(/'([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)'/g)) nombrados.add(m[1]);
}
const CIEGOS = [...android].filter(n => !brazosWeb.has(n) && n !== 'id' && n !== 'params').sort();
const pendientes = [...llamados].filter(n => !brazosWeb.has(n)).sort();
const nombradosSinBrazo = [...nombrados].filter(n => android.has(n) && !brazosWeb.has(n)).sort();

/** Los quince que quedan, agrupados por lo que son. La suma de las familias es la prueba de que no sobra ninguno. */
const FAMILIAS: Record<string, string[]> = {
  'varias cuentas en el aparato': ['accounts.add', 'accounts.remove', 'accounts.switch'],
  'agenda sincronizada con el teléfono': ['contacts.sync.now', 'contacts.sync.set'],
  'WR IA y los ajustes del aparato': ['native.assistant', 'native.settings'],
  'actualización de la app': ['updates.check', 'updates.complete', 'updates.open', 'updates.start'],
  'reproducción en el visor nativo': ['media.play'],
  'lista de expulsados de una comunidad': ['groups.banned'],
  'estado emoji, que viaja empujado': ['emojiStatus.state'], 'privacidad de la ventana Android': ['screen.context'],
};

describe('ronda FV · los dos brazos bajan al gateway', () => {
  it('los dos nombres entran en la lista RPC y en su despacho', () => {
    expect(lista).toContain('business.bot.pause');
    expect(lista).toContain('business.bot.remove');
    expect(lista.length, 'la lista RPC').toBe(363);
    expect(host.length, 'la lista de host con las cuatro del aparato').toBe(9); // IJ: la FV dejó cinco y la IJ sumó las tres que contesta el teléfono. IK: la revocación es la cuarta.
    linea(rpc, 361, "case 'business.bot.pause': return session.webOperation(method, params);");
    linea(rpc, 362, "case 'business.bot.remove': return session.webOperation(method, params);");
    linea(rpc, 360, "case 'business.bot.delete': return session.webOperation(method, params);");
  });

  it('pausar escribe las dos claves de TDLib y contesta `true`', () => {
    linea(despacho, 3087, "case 'business.bot.pause': {");
    linea(despacho, 3089, "await invoke({ _: 'toggleBusinessConnectedBotChatIsPaused', chat_id: id(params.chatId), is_paused: boolean(params.value) });");
    linea(despacho, 3090, 'return true;');
  });

  it('quitar el bot del chat no inventa ningún segundo parámetro', () => {
    linea(despacho, 3092, "case 'business.bot.remove': {");
    linea(despacho, 3094, "await invoke({ _: 'removeBusinessConnectedBotFromChat', chat_id: id(params.chatId) });");
    linea(despacho, 3095, 'return true;');
    expect(despacho.slice(3086, 3095).join('\n'), 'ninguno de los dos vuelve a leer el bot').not.toContain('getBusinessConnectedBot');
  });

  it('el verbo que baja es el que nombra la línea del puente', () => {
    expect(verboNativo(657)).toBe('toggleBusinessConnectedBotChatIsPaused');
    expect(verboNativo(658)).toBe('removeBusinessConnectedBotFromChat');
    expect(despacho[3088]).toContain(`_: '${verboNativo(657)}'`);
    expect(despacho[3093]).toContain(`_: '${verboNativo(658)}'`);
    linea(puente, 657, 'case "business.bot.pause":requireAccount();perform(new TdApi.ToggleBusinessConnectedBotChatIsPaused(');
    linea(puente, 658, 'case "business.bot.remove":requireAccount();perform(new TdApi.RemoveBusinessConnectedBotFromChat(');
    linea(politica, 39, '"business.bot.pause","business.bot.remove"');
  });

  it('el booleano no tiene hueco en ninguna de las dos capas', () => {
    expect(puente[656]).toContain('p.getBoolean("value")');
    expect(despacho[3088]).toContain('boolean(params.value)');
    expect(despacho[3088], 'la web no admite un `false` por defecto que Android no pone').not.toContain('boolean(params.value,');
    linea(despacho, 218, "if (typeof value !== 'boolean') invalid();");
  });

  it('la prueba de comportamiento vive en el gateway, no en esta aguja', () => {
    linea(gateway, 2294, "it('pausar y quitar el bot del chat bajan los dos brazos de `NativeBridge.java:657-658`'");
    linea(gateway, 2295, 'const { context, invoke } = fixture();');
    linea(gateway, 2302, "await expect(op(context, 'business.bot.pause', { chatId: '5' })).rejects.toThrow(");
    linea(gateway, 2303, "await expect(op(context, 'business.bot.remove', { chatId: '0' })).rejects.toThrow(");
  });

  it('el borde no promete una cifra que el servidor ya no tiene', () => {
    linea(borde, 117, 'const TG_METODOS = 363;');
    expect(Number(/const TG_METODOS = (\d+);/.exec(borde.join('\n'))?.[1]), 'la promesa de `/api/health`').toBe(lista.length);
  });
});

describe('ronda FV · el censo del revés baja de diecisiete a quince', () => {
  it('cuatrocientos once declarados, cuatrocientos ochenta y siete despachados, cuatrocientos brazos web', () => {
    expect(android.size, 'nombres de `BridgePolicy.java`').toBe(411);
    expect(casos.size, 'etiquetas `case` de `NativeBridge.java`').toBe(487); // IK: el brazo del formulario de revocación es el cuarto pegado a `native.assistant`.
    expect(brazosWeb.size, 'nombres con brazo en la web').toBe(400); // Incluye las llamadas WebRTC compartidas. IK: el noveno de la lista de host cuenta aquí.
    expect(navegador.length, 'el Set de `web-browser.ts`').toBe(26);
  });

  it('los dos brazos nuevos salen del censo de ciegos', () => {
    expect(brazosWeb.has('business.bot.pause')).toBe(true);
    expect(brazosWeb.has('business.bot.remove')).toBe(true);
    expect(CIEGOS).not.toContain('business.bot.pause');
    expect(CIEGOS).not.toContain('business.bot.remove');
    expect(CIEGOS).toEqual(['accounts.add', 'accounts.remove', 'accounts.switch', 'contacts.sync.now', 'contacts.sync.set',
      'emojiStatus.state', 'groups.banned', 'media.play', 'native.assistant', 'native.settings', 'screen.context', 'updates.check', 'updates.complete',
      'updates.open', 'updates.start']);
    for (const nombre of CIEGOS) expect(casos.has(nombre), `${nombre} no lo despacha ni Android`).toBe(true);
  });

  it('las familias salen exactas: trece llamados, uno nombrado, uno que ninguna capa escribe', () => {
    const todas = Object.values(FAMILIAS).flat();
    expect(todas.length, 'una familia repite un nombre').toBe(new Set(todas).size);
    expect([...todas].sort()).toEqual(CIEGOS);
    expect(pendientes.length, 'los que la interfaz llama').toBe(13);
    expect(pendientes).toEqual([...todas].filter(nombre => llamados.has(nombre)).sort());
    expect(nombradosSinBrazo).toEqual([...pendientes, 'groups.banned'].sort());
    expect(nombradosSinBrazo.length, 'los que la interfaz nombra').toBe(14);
    expect(llamados.has('emojiStatus.state') || nombrados.has('emojiStatus.state'), 'el estado emoji no lo escribe ninguna capa').toBe(false);
  });

  it('los que siguen negados están dichos donde se niegan', () => {
    linea(alcance, 92, "'groups.banned'");
    linea(alcance, 93, "'contacts.sync.set', 'contacts.sync.now'");
    linea(alcance, 96, "'accounts.add', 'accounts.switch'");
    linea(alcance, 66, "methods: ['call.open']"); // Las llamadas individuales ya están ofrecidas en la PWA.
    linea(alcance, 97, "'calls.list'");
    linea(alcance, 102, "'media.play'"); // `media.open` ya está ofrecido en la PWA/WebView2.
    linea(alcance, 56, '`emojiStatus.state` se queda fuera de la lista a');
    linea(alcance, 58, 'la compuerta BJ solo admite afirmar lo que la interfaz nombra');
  });

  it('`groups.banned` no es un hueco: la lista de expulsados ya se lee con el filtro', () => {
    linea(despacho, 819, "banned: ['supergroupMembersFilterBanned', 'chatMembersFilterBanned']");
    linea(interfaz, 1371, "['banned','Baneados']");
    linea(interfaz, 1460, "run<GroupMemberPage>('groups.members.page',{id:chat.id,query:query.trim(),filter,offset:nextOffset,limit:50})");
    linea(puente, 586, 'case "groups.banned":bannedMembers(p,a);break;');
    expect(despacho.join('\n')).not.toContain("case 'groups.banned'");
  });

  it('el portón cuenta las ocho cifras nuevas sin mover las otras', () => {
    linea(criba, 163, 'androidNoArm: orphan.length, androidNoArmList: orphan,');
    linea(criba, 163, 'android-sin-brazo=${report.androidNoArm}');
    expect(texto('scripts/check-web-parity.mjs'), 'el corte del revés no se tocó').toContain("const artifacts = new Set(['id', 'params']);");
    expect(criba.length - 1, 'renglones del portón').toBe(172);
    expect(bytes('scripts/check-web-parity.mjs'), 'bytes del portón').toBe(11_928);
  });
});

describe('ronda FV · lo que pesa el lote', () => {
  it('los cuatro archivos del gateway y del borde, medidos', () => {
    expect(bytes('apps/api/src/telegram/rpc.ts'), 'rpc.ts').toBe(47030);
    expect(rpc.length - 1, 'renglones de rpc.ts').toBe(537);
    expect(bytes('apps/api/src/telegram/web-operations.ts'), 'web-operations.ts').toBe(374001);
    expect(despacho.length - 1, 'renglones del despacho').toBe(5_542);
    expect(bytes('apps/api/src/telegram/web-operations.test.ts'), 'la prueba del gateway').toBe(402663);
    expect(gateway.length - 1, 'renglones de la prueba del gateway').toBe(5497);
    expect(bytes('apps/edge/src/index.ts'), 'el borde con opciones gratuita y alternativa separadas').toBe(16_171); // Beta49.
    expect(borde.length - 1, 'el borde añade el motor gratuito alternativo').toBe(248);
  });

  it('nada de la interfaz se movió: la pantalla del bot sigue con sus tres brazos', () => {
    const paneles = filas('apps/mobile-ui/src/BusinessPanels.tsx');
    linea(paneles, 360, "run<BusinessBotState>('business.bot.get')");
    linea(paneles, 369, "run<BusinessBotState>('business.bot.set'");
    linea(paneles, 374, "run<boolean>('business.bot.delete'");
    const cuerpo = paneles.join('\n');
    expect(cuerpo, 'FV no estrenó botón').not.toContain("'business.bot.pause'");
    expect(cuerpo).not.toContain("'business.bot.remove'");
    expect(bytes('apps/mobile-ui/src/BusinessPanels.tsx'), 'pantalla sin explicaciones trasladadas a la política').toBe(30_072);
  });
});
