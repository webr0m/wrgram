import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DX: el fotograma web lleva cartera.
 *
 * **Qué faltaba.** `contract.ts:91-92` tipaba `wallet` y la pantalla lo leía —`StarsPanels.tsx:177` pinta el saldo,
 * `SettingsPage.tsx:211` lo resume en el ajuste, y el límite de subida, la repetición programada y los packs de
 * emojis cuelgan de `state.wallet.premium`—, pero el gateway nunca lo escribía. `projectState` no conocía la clave,
 * así que el fotograma llegaba sin ella y `EMPTY` (`contract.ts:248`) se quedaba con sus ceros de arranque para
 * siempre: la cabecera decía «0 Stars» con la cuenta llena y todas las puertas de Premium del navegador estaban
 * apagadas. La ronda DW lo dejó escrito como lo que no viaja (`rondaDW.test.ts:23`).
 *
 * **Qué se prueba aquí.** Que Android saca la cartera del fotograma y no de una consulta (`NativeSnapshot.java:44-49`);
 * que el saldo vive cacheado en la sesión y lo escriben su aviso (`TdSession.java:499-500`) y las dos lecturas de la
 * cartera (`NativeBridge.java:3069` y `:3077`), cada una con su guarda; que el Premium se lee del usuario propio
 * cacheado. Y del lado web, los cuatro sitios por donde viaja: la clave declarada y proyectada en `web-state.ts`, el
 * lector que la bandeja pregunta en `web-store.ts`, el cache y sus dos entradas en `tdlib.ts`, y el brazo que avisa
 * en `web-operations.ts`. Ninguno de ellos le pide el saldo a Telegram.
 *
 * **Lo que no viaja.** El lote de ochenta milisegundos del `emit` del puente (`TdSession.java:162-174`): el aviso web
 * es `pushState()` y sale en el momento. La guardia `users.size() > 2000` de `TdSession.java:363` tampoco: el cache
 * de personas de la sesión web tiene su propia cota en `tdlib.ts` y no la mueve esta ronda. Y Windows sigue sin
 * escribir las dos cifras: su `WalletDto` declara solo la bandera (`DesktopState.cs:715-717`) porque el host no tiene
 * brazo de saldo, que es justo lo que `:712-713` dice en su propio comentario.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const ficha = rows(`${javaDir}NativeSnapshot.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const puente = rows(`${javaDir}NativeBridge.java`);
const estado = rows('../../../packages/telegram/src/web-state.ts');
const bandeja = rows('../../api/src/telegram/web-store.ts');
const brazo = rows('../../api/src/telegram/tdlib.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const agenda = rows('../../api/src/telegram/rpc.ts');
const borde = rows('../../edge/src/index.ts');
const contrato = rows('./contract.ts');
const pantalla = rows('./StarsPanels.tsx');
const ajustes = rows('./SettingsPage.tsx');
const simulacro = rows('./preview.ts');
const aplicacion = rows('./App.tsx');
const pestanas = rows('./InboxTabs.tsx');
const distintivo = rows('./PremiumMark.tsx');
const anfitrion = rows('../../desktop/src/WRGram.Desktop/DesktopState.cs');
const servicio = rows('../../desktop/src/WRGram.Desktop/TelegramService.cs');
const pruebaSesion = rows('../../api/src/telegram/tdlib.test.ts');
const pruebaBandeja = rows('../../api/src/telegram/web-store.test.ts');
const pruebaEstrellas = rows('../../api/src/telegram/web-stars.test.ts');
const pruebaEstado = rows('../../../packages/telegram/src/web-state.test.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('Android, línea por línea', () => {
  it('la cartera sale del fotograma, y su comentario dice de dónde', () => {
    linea(ficha, 44, 'data.put("wallet",wallet())');
    linea(ficha, 46, 'Saldo y Premium llegan por UpdateOwnedStarCount/UpdateUser; aquí solo se reflejan, nunca se consultan.');
    linea(ficha, 47, 'JSONObject wallet()throws Exception{');
    linea(ficha, 48, 'TdApi.StarAmount amount=session.starAmount;TdApi.User self=session.user(session.selfId);');
    // Las tres claves del contrato salen de esta sola fila, con sus ceros.
    expect(linea(ficha, 49, 'new JSONObject().put("stars",amount==null?0:amount.starCount)')).toContain('.put("premium",self!=null&&self.isPremium)');
  });

  it('el saldo vive cacheado en la sesión y lo escribe su aviso', () => {
    linea(sesion, 90, 'TdApi.StarAmount starAmount;');
    linea(sesion, 160, 'void rememberStars(TdApi.StarAmount value) { if (value == null) return; starAmount = value; emit("stars"); }');
    linea(sesion, 499, 'object instanceof TdApi.UpdateOwnedStarCount');
    linea(sesion, 500, 'starAmount = ((TdApi.UpdateOwnedStarCount) object).starAmount; emit("stars");');
  });

  it('el Premium lo da la persona propia, sin una consulta nueva', () => {
    linea(sesion, 361, 'object instanceof TdApi.UpdateUser');
    linea(sesion, 362, 'users.put(user.id, user)');
    linea(sesion, 364, 'emit("chats"); emit("messages");');
    // `:48` lee `session.user(session.selfId)`: la cartera no pregunta a Telegram, pregunta al cache que el aviso llenó.
    expect(ficha[47]).toContain('session.user(session.selfId)');
  });

  it('las dos lecturas de la cartera refrescan el cache, cada una con su guarda', () => {
    linea(puente, 3069, 'if(sameSender(owner,new TdApi.MessageSenderUser(session.selfId)))session.rememberStars(value.starAmount);');
    linea(puente, 3077, 'session.rememberStars(value.starAmount);');
  });
});

describe('la web, sitio por sitio', () => {
  it('la clave está declarada y la proyección la escribe siempre', () => {
    linea(estado, 151, 'export interface WebWallet { stars: number; nanostars: number; premium: boolean }');
    linea(estado, 192, 'wallet?: WebWallet;');
    linea(estado, 256, 'wallet?: WebWallet;');
    // `NativeSnapshot.java:49`: sin cache no hay hueco, hay ceros.
    linea(estado, 274, 'wallet: input.wallet ?? { stars: 0, nanostars: 0, premium: false },');
  });

  it('la bandeja pregunta a la sesión y no calcula nada', () => {
    linea(bandeja, 68, 'wallet?: () => WebWallet;');
    linea(bandeja, 471, 'wallet: this.wallet?.(),');
  });

  it('el cache de la sesión web tiene la misma guarda que el del teléfono', () => {
    linea(brazo, 591, 'private starAmount?: TdObject;');
    linea(brazo, 653, 'rememberStars(value: TdObject | undefined): void { if (!value) return; this.starAmount = value; this.pushState(); }');
  });

  it('el aviso de TDLib entra por su caso y empuja el fotograma', () => {
    linea(brazo, 1395, "case 'updateOwnedStarCount': this.rememberStars(update.star_amount); break;");
    linea(brazo, 740, 'this.pushState(); }');
  });

  it('la cartera del fotograma no le pide nada a Telegram', () => {
    const fila = linea(brazo, 653, 'wallet(): WebWallet {');
    expect(fila).toContain('this.starAmount?.star_count');
    expect(fila).toContain('this.users.get(this.meId)');
    expect(fila).toContain('self?.is_premium === true');
    // «nunca se consultan» (`NativeSnapshot.java:46`): ni `invoke` ni `await` caben en esa fila.
    expect(fila).not.toMatch(/\binvoke\(|\bawait\b/);
    expect(brazo.join('\n')).not.toMatch(/invoke\(\{ _: 'getOwnedStarCount'/);
  });

  it('cambiar de bandera de Premium vuelve a empujar el fotograma', () => {
    linea(brazo, 1382, 'if (this.meId && userId === this.meId) { this.store.setSelfStatus(emojiStatusMark(update.user) ?? null); touched = true; }');
    linea(brazo, 1392, 'if (touched) this.pushState();');
    // Android emite con cada persona (`TdSession.java:364`). Aquí emite la propia, que es la única que entra en la
    // cartera del fotograma, y desde ET también cualquier persona con fila delante: las dos mitades caben en `touched`.
    expect(sesion[363].trim()).toBe('emit("chats"); emit("messages");');
  });

  it('el brazo cuelga del puente y no de una clave inventada', () => {
    linea(brazos, 197, 'rememberStars?: (amount: TdValue | undefined) => void;');
    linea(brazo, 2252, 'rememberStars: (amount: TdObject | undefined) => this.rememberStars(amount),');
  });

  it('las dos lecturas llaman al cache con la guarda de su fila', () => {
    linea(brazos, 2795, 'context.rememberStars?.(result.star_amount);');
    const historial = linea(brazos, 2806, "if (ownerId._ === 'messageSenderUser' && String(ownerId.user_id) === String(context.selfId())) context.rememberStars?.(result.star_amount);");
    expect(historial).toContain('return starTransactionsDto(result);');
  });
});

describe('lo que ya estaba tipado y ahora se pinta', () => {
  it('el contrato lo tipaba y el arranque ya partía de esos ceros', () => {
    linea(contrato, 91, 'export interface Wallet {stars:number;nanostars:number;premium:boolean}');
    linea(contrato, 92, 'export interface State {wallet?:Wallet}');
    linea(contrato, 248, 'wallet:{stars:0,nanostars:0,premium:false}');
  });

  it('la cabecera de la cartera y el resumen del ajuste leen el saldo', () => {
    linea(pantalla, 175, 'const wallet=state.wallet;');
    linea(pantalla, 177, '{starCount(wallet?.stars||0)} Stars');
    linea(ajustes, 217, 'starCount(state.wallet?.stars||0)');
  });

  it('las cinco puertas de Premium del navegador cuelgan del mismo campo', () => {
    linea(simulacro, 919, 'const premium = state.wallet?.premium === true;');
    linea(simulacro, 983, 'const premium = state.wallet?.premium === true;');
    linea(aplicacion, 1195, "state.wallet?.premium?'4 GB':'2 GB'");
    linea(pestanas, 42, 'snapshot().wallet?.premium===true');
    linea(distintivo, 37, 'snapshot().wallet?.premium');
  });
});

describe('lo que no viaja', () => {
  it('el lote de ochenta milisegundos del puente se queda en el teléfono', () => {
    linea(sesion, 162, 'private void emit(String kind) {');
    linea(sesion, 168, 'if (flushScheduled) return;');
    linea(sesion, 174, '}, 80);');
    expect(brazo[597]).not.toMatch(/setTimeout|flush/);
  });

  it('Windows sigue sin escribir las dos cifras', () => {
    linea(anfitrion, 50, 'public WalletDto? Wallet { get; set; }');
    linea(anfitrion, 715, 'public sealed class WalletDto');
    linea(anfitrion, 717, 'public bool Premium { get; set; }');
    linea(anfitrion, 712, 'las cifras de <c>stars</c> y <c>nanostars</c>, que aquí necesitarían el saldo real');
    linea(servicio, 610, '_state.Wallet = new WalletDto { Premium = DesktopEmojiCatalog.IsPremium(user) };');
    // La bandera viaja desde hace rondas; el saldo no, y el host lo dice en vez de fingir un cero.
    expect(anfitrion.join('\n')).not.toMatch(/public (long|int) (Stars|Nanostars)/);
  });
});

describe('la cadena queda medida', () => {
  it('cada tramo tiene sus pruebas en el archivo donde vive', () => {
    expect(pruebaEstado.join('\n')).toContain("describe('la cartera del fotograma'");
    expect(pruebaBandeja.join('\n')).toContain("describe('la cartera que la sesión aporta'");
    expect(pruebaSesion.join('\n')).toContain("describe('la cartera del fotograma'");
    expect(pruebaEstrellas.join('\n')).toContain("describe('el saldo que la cartera deja detrás'");
    expect(pruebaSesion.join('\n')).toContain("expect(session.stateSnapshot().wallet).toEqual({ stars: 42, nanostars: 500, premium: true })");
  });

  it('no hay orden nueva: la cartera viaja con el fotograma', () => {
    linea(borde, 117, 'const TG_METODOS = 363;');
    expect(agenda.join('\n')).not.toContain('wallet.');
    expect(estado.join('\n')).toMatch(/export interface WebState \{[\s\S]*wallet\?: WebWallet;[\s\S]*\}/);
  });
});
