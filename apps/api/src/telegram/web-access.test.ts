import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AGE_APPROVAL_MS, AGE_ALLOWED_METHODS, AGE_DENIAL_MS, AGE_FIELDS, AGE_LINKS, AGE_REFUSALS, AGE_REVISION,
  WebAgeStore, accessCountries, ageEligible, ageExpiresAt, ageGranted, ageMinimumAge, ageReceiptCurrent, ageState, ageStateOf,
} from './web-access';

const DAY = 24 * 60 * 60 * 1000;
/** El reloj del gateway no importa en los tests: todas las horas van pasadas por parámetro. */
const NOW = Date.UTC(2026, 10, 25, 12, 0, 0);
const ADULT = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'AU', 'AX', 'GF', 'GP', 'MQ', 'RE', 'YT', 'MF'];

async function freshStore(): Promise<WebAgeStore> {
  const store = new WebAgeStore(join(await mkdtemp(join(tmpdir(), 'wrgram-age-')), 'age-access.v1.json'));
  await store.load();
  return store;
}

describe('la regla de edad (AgePolicy.java)', () => {
  it('lleva la revisión y las dos ventanas de Android', () => {
    expect(AGE_REVISION).toBe(1);                                    // AgePolicy.java:13
    expect(AGE_APPROVAL_MS).toBe(30 * DAY);                          // :14
    expect(AGE_DENIAL_MS).toBe(DAY);                                 // :15
    expect(AGE_FIELDS).toEqual({ country: 2, day: 2, month: 2, year: 4 }); // NativeBridge.java:500
    expect([...AGE_ALLOWED_METHODS]).toEqual(['state', 'access.countries', 'access.declare', 'access.terms', 'access.privacy', 'app.background']);
    expect(AGE_LINKS).toEqual({ terms: 'https://telegram.org/tos', privacy: 'https://wrgram.webrom.cc/android/privacy/' });
  });

  it('da dieciocho en los treinta y seis territorios y trece fuera, y exige residencia', () => {
    for (const code of ADULT) expect(ageMinimumAge(code), code).toBe(18);
    for (const code of ['CL', 'US', 'JP', 'CH', 'NO', 'MX']) expect(ageMinimumAge(code), code).toBe(13);
    // `AgePolicy.java:25` no normaliza: Android compara contra `Locale.getISOCountries()`, que está en mayúsculas.
    expect(() => ageMinimumAge('es')).toThrow('Residence required');
    expect(() => ageMinimumAge('')).toThrow('Residence required');
    expect(() => ageMinimumAge('ES ')).toThrow('Residence required');
  });

  it('mira el aniversario, no la resta de años', () => {
    const today = { year: 2026, month: 11, day: 25 };
    expect(ageEligible('DE', { year: 2008, month: 11, day: 25 }, today)).toBe(true);    // justo los dieciocho
    expect(ageEligible('DE', { year: 2008, month: 11, day: 26 }, today)).toBe(false);   // un día antes
    expect(ageEligible('CL', { year: 2013, month: 11, day: 26 }, today)).toBe(false);
    expect(ageEligible('CL', { year: 2013, month: 11, day: 25 }, today)).toBe(true);
  });

  it('nacido en veintinueve de febrero celebra el primero de marzo', () => {
    const today = { year: 2026, month: 2, day: 28 };
    // `AgePolicy.java:33-34`: 2008+18 = 2026 no es bisiesto, así que el aniversario cae el 1 de marzo.
    expect(ageEligible('ES', { year: 2008, month: 2, day: 29 }, today)).toBe(false);
    expect(ageEligible('ES', { year: 2008, month: 2, day: 29 }, { year: 2026, month: 3, day: 1 })).toBe(true);
  });

  it('rechaza el calendario imposible, el futuro y los ciento veinte años', () => {
    const today = { year: 2026, month: 11, day: 25 };
    expect(() => ageEligible('DE', { year: 2020, month: 2, day: 30 }, today)).toThrow('Invalid date');
    expect(() => ageEligible('DE', { year: 2026, month: 12, day: 1 }, today)).toThrow('Invalid date');
    expect(() => ageEligible('DE', { year: 1905, month: 11, day: 25 }, today)).toThrow('Invalid date');
    expect(ageEligible('DE', { year: 1906, month: 11, day: 25 }, today)).toBe(true);
    expect(() => ageEligible('ZZ', { year: 1990, month: 1, day: 1 }, today)).toThrow('Residence required');
  });

  it('corta el recibo a treinta días si vale y a veinticuatro horas si no', () => {
    const yes = { country: 'DE', eligible: true, checkedAt: NOW, revision: AGE_REVISION };
    const no = { country: 'DE', eligible: false, checkedAt: NOW, revision: AGE_REVISION };
    expect(ageExpiresAt(yes) - NOW).toBe(AGE_APPROVAL_MS);
    expect(ageExpiresAt(no) - NOW).toBe(AGE_DENIAL_MS);
    expect(ageReceiptCurrent(yes, NOW + AGE_APPROVAL_MS - 1)).toBe(true);
    expect(ageReceiptCurrent(yes, NOW + AGE_APPROVAL_MS)).toBe(false);
    // `AgePolicy.java:47`: otra revisión ya no es este recibo.
    expect(ageReceiptCurrent({ ...yes, revision: 2 }, NOW + 1000)).toBe(false);
    expect(ageReceiptCurrent({ ...yes, country: 'ZZ' }, NOW + 1000)).toBe(false);
  });

  it('proyecta el estado de TdSession.java:120 en los cuatro casos', () => {
    expect(ageState(null, NOW)).toEqual({ checked: true, allowed: false, blocked: false, expiresAt: 0 });
    const yes = { country: 'DE', eligible: true, checkedAt: NOW, revision: AGE_REVISION };
    const no = { country: 'DE', eligible: false, checkedAt: NOW, revision: AGE_REVISION };
    expect(ageState(yes, NOW + 1000)).toEqual({ checked: true, allowed: true, blocked: false, expiresAt: NOW + AGE_APPROVAL_MS });
    expect(ageState(no, NOW + 1000)).toEqual({ checked: true, allowed: false, blocked: true, expiresAt: NOW + AGE_DENIAL_MS });
    expect(ageState(no, NOW + AGE_DENIAL_MS + 1).blocked).toBe(false);
    // `AgeAccessStore.java:30`: un recibo fechado en el futuro también cierra la puerta.
    expect(ageState(no, NOW - 1000).blocked).toBe(true);
    expect(ageState({ ...yes, revision: 2 }, NOW + 1000)).toEqual({ checked: true, allowed: false, blocked: false, expiresAt: NOW + AGE_APPROVAL_MS });
  });
});

describe('la lista de países (TdSession.java:121)', () => {
  const rows = accessCountries();

  it('son las doscientas cuarenta y nueve del JDK, sin duplicados y con nombre', () => {
    expect(rows).toHaveLength(249);
    expect(new Set(rows.map(row => row.code)).size).toBe(249);
    for (const row of rows) {
      expect(row.code).toMatch(/^[A-Z]{2}$/);
      expect(row.name.length).toBeGreaterThan(1);
      expect(row.name).not.toBe(row.code);   // ninguna fila se queda en el código sin traducir
    }
    for (const code of ADULT) expect(rows.some(row => row.code === code), code).toBe(true);
  });

  it('viene ordenada por el nombre en español y no por el código', () => {
    expect(rows.slice(0, 3).map(row => `${row.code}:${row.name}`)).toEqual(['AF:Afganistán', 'AL:Albania', 'DE:Alemania']);
    expect(rows.slice(-3).map(row => `${row.code}:${row.name}`)).toEqual(['DJ:Yibuti', 'ZM:Zambia', 'ZW:Zimbabue']);
    const order = new Intl.Collator('es');
    const names = rows.map(row => row.name);
    expect([...names].sort(order.compare)).toEqual(names);
    expect(names).not.toEqual([...names].sort());   // el collator español no es el orden léxico crudo
  });

  it('se separa del JDK medido en cuatro parejas vecinas y solo en esas', () => {
    // `TdSession.java:121` ordena con `Collator.getInstance(Locale.es)`. La lista del JDK 21.0.13.1, fila por
    // fila, coincide con esta en doscientas cuarenta y una posiciones; las ocho restantes son estas cuatro
    // parejas, y son gustos del diccionario: ningún código entra, sale ni cambia de letra.
    const codes = rows.map(row => row.code);
    const at = new Map(codes.map((code, index) => [code, index]));
    expect(codes[at.get('GQ')! + 1]).toBe('GW');
    expect(codes[at.get('NF')! + 1]).toBe('IS');
    expect(codes.filter(code => ['SH', 'LC', 'ST', 'VC'].includes(code))).toEqual(['VC', 'SH', 'LC', 'ST']);
    const JDK_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW';
    expect([...codes].sort().join(' ')).toBe(JDK_CODES);   // el conjunto es idéntico; solo cambia el orden
  });
});

describe('el almacén del recibo (AgeAccessStore.java)', () => {
  it('sin archivo no hay acceso y no hay espera', async () => {
    const store = await freshStore();
    expect(store.allowed(NOW)).toBe(false);
    expect(store.blocked(NOW)).toBe(false);
    expect(store.state(NOW)).toEqual({ checked: true, allowed: false, blocked: false, expiresAt: 0 });
  });

  it('guarda las cuatro claves y ni un día de nacimiento', async () => {
    const store = await freshStore();
    await store.declare({ country: 'DE', day: '25', month: '11', year: '2010' }, NOW);
    const saved = JSON.parse(await readFile(store.path, 'utf8'));
    expect(Object.keys(saved).sort()).toEqual(['checkedAt', 'country', 'eligible', 'revision']);
    expect(saved).toEqual({ country: 'DE', eligible: false, checkedAt: NOW, revision: 1 });
    expect(await readFile(store.path, 'utf8')).not.toContain('2010');
    expect(await readFile(store.path, 'utf8')).not.toContain('"day"');
    expect(store.allowed(NOW + 1000)).toBe(false);
    expect(store.blocked(NOW + 1000)).toBe(true);
  });

  it('un «sí» de mayor vale treinta días', async () => {
    const store = await freshStore();
    const state = await store.declare({ country: 'CL', day: '1', month: '1', year: '1990' }, NOW);
    expect(state).toEqual({ checked: true, allowed: true, blocked: false, expiresAt: NOW + AGE_APPROVAL_MS });
    const vuelto = new WebAgeStore(store.path);
    await vuelto.load();
    expect(vuelto.allowed(NOW + 1000)).toBe(true);
    expect(vuelto.allowed(NOW + AGE_APPROVAL_MS)).toBe(false);
  });

  it('la espera de veinticuatro horas cierra otra declaración', async () => {
    const store = await freshStore();
    await store.declare({ country: 'DE', day: '1', month: '1', year: '2020' }, NOW);
    await expect(store.declare({ country: 'DE', day: '1', month: '1', year: '1990' }, NOW + 1000))
      .rejects.toMatchObject({ statusCode: 403, message: AGE_REFUSALS.locked });
    // Pasada la ventana, declarar vuelve a valer aunque el recibo dijera que no.
    expect((await store.declare({ country: 'DE', day: '1', month: '1', year: '1990' }, NOW + AGE_DENIAL_MS + 1)).allowed).toBe(true);
  });

  it('las cuatro entradas fuera de su techo revientan con la frase del puente', async () => {
    const store = await freshStore();
    for (const params of [
      { country: 'DEU', day: '1', month: '1', year: '1990' },
      { country: 'DE', day: '111', month: '1', year: '1990' },
      { country: 'DE', day: '1', month: '1', year: '19900' },
      { country: 'DE', day: '', month: '1', year: '1990' },
      { country: 'DE', day: '1x', month: '1', year: '1990' },
      { country: 'DE', day: 1, month: '1', year: '1990' },
      { country: 'DE', month: '1', year: '1990' },
      { country: 'DE', day: '30', month: '2', year: '1990' },
    ]) {
      await expect(store.declare(params, NOW), JSON.stringify(params)).rejects.toMatchObject({ statusCode: 400, message: AGE_REFUSALS.broken });
    }
    expect(store.current()).toBeNull();   // ningún intento dejó recibo
  });

  it('un archivo ajeno, roto o sobrecargado no concede nada', async () => {
    const store = await freshStore();
    const bad = [
      JSON.stringify({ country: 'DE', eligible: true, checkedAt: NOW, revision: 1, extra: 1 }),   // :39 exige cuatro claves
      JSON.stringify({ country: 'ZZ', eligible: true, checkedAt: NOW, revision: 1 }),             // :42 filtra el país
      JSON.stringify({ country: 'DE', eligible: 'si', checkedAt: NOW, revision: 1 }),
      JSON.stringify({ country: 'DE', eligible: true, checkedAt: NOW }),
      'esto no es json',
      'x'.repeat(4096),                                                                           // :34 corta por tamaño
    ];
    for (const body of bad) {
      await writeFile(store.path, body, { mode: 0o600 });
      const vuelto = new WebAgeStore(store.path);
      await vuelto.load();
      expect(vuelto.allowed(NOW + 1000), body.slice(0, 24)).toBe(false);
    }
  });

  it('leer dos veces no vuelve a tocar el disco', async () => {
    const store = await freshStore();
    await store.declare({ country: 'ES', day: '1', month: '1', year: '1990' }, NOW);
    await writeFile(store.path, '[]', { mode: 0o600 });
    await store.load();                                     // ya está cargado: no relee
    expect(store.allowed(NOW + 1000)).toBe(true);
  });
});

describe('el muro (NativeBridge.java:166)', () => {
  it('una sesión sin almacén no pasa', async () => {
    expect(ageGranted(null)).toBe(false);
    expect(ageGranted({})).toBe(false);
    expect(ageGranted({ age: () => { throw new Error('sin directorio'); } })).toBe(false);
    const store = await freshStore();
    expect(ageGranted({ age: () => store })).toBe(false);
    await store.declare({ country: 'ES', day: '1', month: '1', year: '1990' }, Date.now() - 1000);
    expect(ageGranted({ age: () => store })).toBe(true);       // el muro mira el reloj de la máquina, sin parámetro
    await store.declare({ country: 'ES', day: '1', month: '1', year: '2020' }, Date.now() - 1000);
    expect(ageGranted({ age: () => store })).toBe(false);
  });
  // Las rutas de sesión no llevan verbo: entregan el recibo en el cuerpo (`routes.ts`, `httpPort.ts`).
  it('el recibo viaja en las rutas de sesión y un doble sin almacén no lo inventa', async () => {
    expect(ageStateOf(null)).toBeUndefined();
    expect(ageStateOf({})).toBeUndefined();
    expect(ageStateOf({ age: () => { throw new Error('sin directorio'); } })).toBeUndefined();
    expect(ageStateOf({ age: () => ({ allowed: () => true }) } as never)).toBeUndefined(); // un almacén que solo sabe `allowed()` no inventa un estado
    const store = await freshStore();
    expect(ageStateOf({ age: () => store })).toEqual({ checked: true, allowed: false, blocked: false, expiresAt: 0 });
    await store.declare({ country: 'ES', day: '1', month: '1', year: '1990' }, NOW);
    expect(ageStateOf({ age: () => store })).toEqual({ checked: true, allowed: true, blocked: false, expiresAt: NOW + AGE_APPROVAL_MS });
  });
});
