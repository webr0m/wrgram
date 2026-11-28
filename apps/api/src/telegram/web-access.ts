import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { TelegramGatewayError } from './tdlib';

/**
 * La comprobación regional de edad y residencia, portada de `AgePolicy.java`, `AgeAccessStore.java`,
 * `TdSession.java:120-121`, `NativeBridge.java:499-506` y el muro de `:166` (ronda DR).
 *
 * Antes de esta ronda la web no tenía puerta: `packages/telegram/src/web-state.ts:211` afirmaba
 * `access:{checked:true,allowed:true}` escrito a mano y `web-operations.ts:3051` devolvía una lista vacía de
 * países, así que la pantalla de `AgeGate.tsx` —compartida con Android— no tenía opciones y no tenía motivo
 * de aparecer. Aquí viven la regla, el recibo y las cuentas de veinticuatro horas.
 *
 * Lo que decide Android y decide igual esta ronda: dieciocho años en los treinta y seis territorios de
 * `AgePolicy.java:19-22` (UE27 + Reino Unido + Australia + los ultramarinos de la lista y Åland) y trece en
 * el resto (`:26`), con la vuelta del veintinueve de febrero al primero de marzo (`:33-34`).
 *
 * Lo que no viaja tal cual:
 * — El cifrado. `AgeAccessStore.java:51-58` sella el recibo con una clave de `AndroidKeyStore` que no sale
 *   del chip y la guarda en `noBackupFilesDir`; el navegador no tiene ese almacén por sesión, así que el
 *   archivo vive en el directorio `0700` de la sesión del gateway con modo `0600`, que es lo que hace
 *   `web-settings.ts:29-33` con los filtros de búsqueda. Lo escrito son las mismas cuatro claves y ni un día
 *   más: la fecha de nacimiento decide y se tira, igual que en Android (`AgeAccessStore.java:50`).
 * — Las frases. El `catch` de `NativeBridge.java:167` se traga `Residence required` (`AgePolicy.java:25`),
 *   `Invalid date` (`:31`) y hasta `La espera de 24 horas aún no termina.` (`NativeBridge.java:500`) y
 *   devuelve siempre `Solicitud no válida o función no disponible.`. El puente web no tiene ese envoltorio,
 *   así que las dos primeras se convierten aquí en esa misma frase genérica y la espera se dice por su
 *   nombre: la pantalla muestra `error.message` y un aviso genérico no explica que quedan horas.
 * — La hora. `AgeAccessStore.java:48` usa `LocalDate.now()`, la zona del dispositivo; el gateway no la conoce
 *   y toma UTC, que solo puede dar o quitar el acceso unas horas el día exacto del cumpleaños.
 * — El temporizador. `AccessActivity.java:16` reprograma un `postDelayed` para reintentar el muro cuando
 *   caduca el recibo; aquí no hay reloj que mantener: el estado se proyecta en cada petición y la pantalla
 *   ya cuenta los segundos por su cuenta (`AgeGate.tsx:24`).
 *
 * El orden de los países se mide con `Intl.Collator('es')` sobre los nombres de `Intl.DisplayNames`. Cotejado
 * con el collator del JDK 21.0.13.1 —el de `TdSession.java:121`— sobre las mismas doscientas cuarenta y nueve
 * filas, coincide en doscientas cuarenta y una posiciones y difiere en ocho: Guinea-Bisáu con Guinea
 * Ecuatorial, Islandia con el Territorio de las Islas Norfolk y las cuatro filas que empiezan por «San» o
 * «Santa». Son gustos del diccionario y no de la regla: el conjunto de códigos y los treinta y seis
 * territorios de mínimo dieciocho salen idénticos, y la lista no es un identificador que nadie pueda escribir
 * a mano — sale del propio módulo, no del visitante.
 */

/** `AgePolicy.java:13`: cambia solo si cambia la regla, y con ella caducan los recibos viejos. */
export const AGE_REVISION = 1;
/** `AgePolicy.java:14`: cuánto dura un «sí». */
export const AGE_APPROVAL_MS = 30 * 24 * 60 * 60 * 1000;
/** `AgePolicy.java:15`: cuánto hay que esperar después de un «no». */
export const AGE_DENIAL_MS = 24 * 60 * 60 * 1000;
/** Los cuatro techos de `NativeBridge.java:500`, que usa `BridgePolicy.text` con su longitud máxima. */
export const AGE_FIELDS = { country: 2, day: 2, month: 2, year: 4 } as const;
/** `NativeBridge.java:505-506`: los dos enlaces que la pantalla ofrece antes de declarar nada. */
export const AGE_LINKS = { terms: 'https://telegram.org/tos', privacy: 'https://wrgram.webrom.cc/android/privacy/' } as const;
/** Las tres frases que el puente dice, con su origen. */
export const AGE_REFUSALS = {
  gate: 'Completa primero la comprobación regional de edad y residencia.',
  locked: 'La espera de 24 horas aún no termina.',
  broken: 'Solicitud no válida o función no disponible.',
} as const;
/** `NativeBridge.java:120`: lo único que se puede pedir sin recibo vigente. */
export const AGE_ALLOWED_METHODS = new Set(['state', 'access.countries', 'access.declare', 'access.terms', 'access.privacy', 'app.background']);

// `AgePolicy.java:19-22`, los treinta y seis códigos de mínimo dieciocho, en el orden del archivo.
const ADULT_REGIONS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'AU',
  'AX', 'GF', 'GP', 'MQ', 'RE', 'YT', 'MF'];
// `AgePolicy.java:16` es `Locale.getISOCountries()`. Medido con el JDK 21.0.13.1 del árbol: doscientas
// cuarenta y nueve filas, las treinta y seis de arriba incluidas. Va escrito aquí porque el navegador no
// tiene esa llamada y porque la lista tiene que ser la misma lista que valida el recibo guardado.
const COUNTRY_CODES = ('AF AL DE AD AO AI AQ AG SA DZ AR AM AW AU AT AZ BS BD BB BH BE BZ BJ BM BY BO BA BW BR BN BG BF BI BT CV KH CM CA BQ QA TD CZ CL CN CY VA CO KM CG KP KR CR CI HR CU CW DK DM EC EG SV AE ER SK SI ES US EE SZ ET PH FI FJ FR GA GM GE GH GI GD GR GL GP GU GT GF GG GN GW GQ GY HT HN HU IN ID IQ IR IE BV IM CX IS NF AX KY CC CK FO GS HM FK MP MH UM PN SB TC VG VI IL IT JM JP JE JO KZ KE KG KI KW LA LS LV LB LR LY LI LT LU MK MG MY MW MV ML MT MA MQ MU MR YT MX FM MD MC MN ME MS MZ MM NA NR NP NI NE NG NU NO NC NZ OM NL PK PW PA PG PY PE PF PL PT PR HK MO GB CF CD DO RE RW RO RU EH WS AS BL KN SM MF PM SH LC ST VC SN RS SC SL SG SX SY SO LK ZA SD SS SE CH SR SJ TH TW TZ TJ IO TF PS TL TG TK TO TT TN TM TR TV UA UG UY UZ VU VE VN WF YE DJ ZM ZW').split(' ');
const COUNTRIES = new Set(COUNTRY_CODES);
const ADULT = new Set(ADULT_REGIONS);
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export interface AgeDate { year: number; month: number; day: number }
/** Las cuatro claves de `AgeAccessStore.java:50`, y solo esas cuatro. */
export interface AgeReceipt { country: string; eligible: boolean; checkedAt: number; revision: number }
/** El objeto que `TdSession.java:120` pone en el estado y `contract.ts:77` lee. */
export interface AgeState { checked: true; allowed: boolean; blocked: boolean; expiresAt: number }

function leap(year: number): boolean { return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0); }
/** Lo que `LocalDate.of` (`NativeBridge.java:500`) valida: mes del uno al doce y día dentro del mes. */
function realDate(value: AgeDate): boolean {
  if (!Number.isInteger(value.year) || !Number.isInteger(value.month) || !Number.isInteger(value.day)) return false;
  if (value.year < -999999999 || value.year > 999999999) return false;
  if (value.month < 1 || value.month > 12) return false;
  const last = value.month === 2 && !leap(value.year) ? 28 : MONTH_DAYS[value.month - 1];
  return value.day >= 1 && value.day <= last;
}
/** `ChronoLocalDate.compareTo`: negativo si `a` va antes, cero si son el mismo día. */
function compareDates(a: AgeDate, b: AgeDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}
/** `today.minusYears(120)` (`AgePolicy.java:30`), con el recorte de febrero del propio `LocalDate`. */
function minusYears(value: AgeDate, years: number): AgeDate {
  const year = value.year - years;
  const last = value.month === 2 && !leap(year) ? 28 : MONTH_DAYS[value.month - 1];
  return { year, month: value.month, day: Math.min(value.day, last) };
}
function utcDate(now: number): AgeDate { const date = new Date(now); return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }; }

/** `AgePolicy.java:24-27`: sin residencia conocida no hay mínimo, y el mínimo es dieciocho o trece. */
export function ageMinimumAge(country: string): number {
  if (!COUNTRIES.has(country)) throw new Error('Residence required');
  return ADULT.has(country) ? 18 : 13;
}

/** `AgePolicy.java:28-36`: la edad cumplida se mira contra el aniversario, no restando años a hoy. */
export function ageEligible(country: string, birth: AgeDate, today: AgeDate): boolean {
  const minimum = ageMinimumAge(country);
  if (!realDate(birth) || !realDate(today) || compareDates(birth, today) > 0 || compareDates(birth, minusYears(today, 120)) < 0) {
    throw new Error('Invalid date');
  }
  const direct: AgeDate = { year: birth.year + minimum, month: birth.month, day: birth.day };
  // `AgePolicy.java:33-34`: el veintinueve de febrero nace el uno de marzo del año del aniversario.
  const anniversary = realDate(direct) ? direct : { year: birth.year + minimum, month: 3, day: 1 };
  return compareDates(anniversary, today) <= 0;
}

/** `AgePolicy.java:45`: un «sí» caduca a los treinta días, un «no» a las veinticuatro horas. */
export function ageExpiresAt(receipt: AgeReceipt): number {
  return receipt.checkedAt + (receipt.eligible ? AGE_APPROVAL_MS : AGE_DENIAL_MS);
}

/** `AgePolicy.java:46-49`: revisión, país de la lista, hora sana y ventana aún abierta. */
export function ageReceiptCurrent(receipt: AgeReceipt, now: number): boolean {
  return receipt.revision === AGE_REVISION && COUNTRIES.has(receipt.country) && receipt.checkedAt > 0 &&
    now >= receipt.checkedAt && receipt.checkedAt <= Number.MAX_SAFE_INTEGER - AGE_APPROVAL_MS && now < ageExpiresAt(receipt);
}

/** `TdSession.java:120`: lo que el estado proyecta. `checked` siempre es verdadero, recibo o no. */
export function ageState(receipt: AgeReceipt | null, now = Date.now()): AgeState {
  return {
    checked: true,
    allowed: !!receipt && receipt.eligible && ageReceiptCurrent(receipt, now),
    blocked: !!receipt && !receipt.eligible && receipt.revision === AGE_REVISION &&
      (ageReceiptCurrent(receipt, now) || now < receipt.checkedAt),
    expiresAt: receipt ? ageExpiresAt(receipt) : 0,
  };
}

/** `TdSession.java:121`: las doscientas cuarenta y nueve filas, ordenadas por su nombre en español. */
let countriesCache: { code: string; name: string }[] | null = null;
export function accessCountries(): { code: string; name: string }[] {
  if (countriesCache) return [...countriesCache];
  const names = new Intl.DisplayNames('es', { type: 'region' });
  const order = new Intl.Collator('es');
  countriesCache = COUNTRY_CODES.map(code => ({ code, name: names.of(code) ?? code }))
    .sort((left, right) => order.compare(left.name, right.name) || left.code.localeCompare(right.code));
  return [...countriesCache];
}

/** `BridgePolicy.java:61`: texto que no es texto, o más largo que su techo, no vale. */
function textField(params: Record<string, unknown>, key: keyof typeof AGE_FIELDS): string {
  const value = params[key];
  if (typeof value !== 'string' || value.length > AGE_FIELDS[key]) throw new Error('Invalid text');
  return value;
}
/** `Integer.parseInt` (`NativeBridge.java:500`): un vacío o un «12x» revienta, no se convierte en cero. */
function intField(params: Record<string, unknown>, key: 'day' | 'month' | 'year'): number {
  const raw = textField(params, key);
  if (!/^[+-]?\d{1,9}$/.test(raw)) throw new Error('Invalid text');
  return Number.parseInt(raw, 10);
}

/**
 * El recibo de esta sesión de navegador, con su archivo (`AgeAccessStore.java`). Android cifra con clave de
 * hardware; aquí manda el modo `0600` y el directorio `0700`, y el contenido son las cuatro claves justas.
 */
export class WebAgeStore {
  private receipt: AgeReceipt | null = null;
  private loaded = false;

  constructor(private readonly file: string) {}

  /** `AgeAccessStore.java:31-43`: una vez leído, el archivo no se vuelve a tocar hasta declarar otra vez. */
  async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    this.receipt = null;
    try {
      const info = await stat(this.file);
      // `:34` mide el archivo antes de descifrarlo; aquí el tamaño corta un JSON absurdo antes de parsearlo.
      if (info.size < 16 || info.size > 2048) return;
      const value = JSON.parse(await readFile(this.file, 'utf8')) as Record<string, unknown>;
      if (Object.keys(value).length !== 4 || typeof value.eligible !== 'boolean' || typeof value.country !== 'string' ||
        !Number.isInteger(value.checkedAt) || !Number.isInteger(value.revision) || !COUNTRIES.has(value.country)) return;
      this.receipt = { country: value.country, eligible: value.eligible, checkedAt: value.checkedAt as number, revision: value.revision as number };
    } catch {
      // Ausente, dañado o ilegible nunca concede acceso, igual que el `catch (Exception ignored)` de `:43`.
    }
  }

  /** `AgeAccessStore.java:27`: el recibo en memoria, ya caducado o no. */
  current(): AgeReceipt | null { return this.receipt; }
  /** `AgeAccessStore.java:28`. */
  allowed(now = Date.now()): boolean { return !!this.receipt && this.receipt.eligible && ageReceiptCurrent(this.receipt, now); }
  /** `AgeAccessStore.java:29-30`, incluida la marca del futuro por reloj movido. */
  blocked(now = Date.now()): boolean {
    const state = ageState(this.receipt, now);
    return state.blocked;
  }
  /** `TdSession.java:120`. */
  state(now = Date.now()): AgeState { return ageState(this.receipt, now); }

  /**
   * `NativeBridge.java:500` con `AgeAccessStore.java:45-58`: los cuatro techos, la espera de veinticuatro
   * horas, la regla y el archivo. Devuelve el estado nuevo para que la pantalla lo aplique ya.
   */
  async declare(params: Record<string, unknown>, now = Date.now()): Promise<AgeState> {
    if (this.blocked(now)) throw new TelegramGatewayError(403, AGE_REFUSALS.locked);
    let eligible: boolean;
    let country: string;
    try {
      country = textField(params, 'country');
      const birth = { year: intField(params, 'year'), month: intField(params, 'month'), day: intField(params, 'day') };
      if (!realDate(birth)) throw new Error('Invalid date');   // `LocalDate.of` de `NativeBridge.java:500`
      eligible = ageEligible(country, birth, utcDate(now));
    } catch {
      // `NativeBridge.java:167`: Android no distingue; el puente web tampoco inventa una frase propia.
      throw new TelegramGatewayError(400, AGE_REFUSALS.broken);
    }
    const next: AgeReceipt = { country, eligible, checkedAt: now, revision: AGE_REVISION };
    // `AgeAccessStore.java:49-57` escribe y luego recuerda. Aquí la decisión entra en memoria antes del disco
    // porque el muro se mira en cada petición y no puede esperar a un `fsync`; si el archivo no sale, se deshace.
    const previous = this.receipt;
    this.receipt = next;
    this.loaded = true;
    const body = JSON.stringify({ country: next.country, eligible: next.eligible, checkedAt: next.checkedAt, revision: next.revision });
    const temporary = `${this.file}.tmp`;
    try {
      await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
      await writeFile(temporary, body, { mode: 0o600 });
      await rename(temporary, this.file);
    } catch {
      this.receipt = previous;
      throw new TelegramGatewayError(400, AGE_REFUSALS.broken);
    }
    return this.state(now);
  }

  /** Dónde guarda, para el doc-comment de la sesión y para los tests. */
  get path(): string { return this.file; }
}

/** `AgeAccessStore.java:26`: el nombre del archivo, con la versión dentro como en Android. */
export function ageAccessFile(directory: string): string { return join(directory, 'age-access.v1.json'); }

/**
 * `NativeBridge.java:166`: el muro. Una sesión sin almacén no tiene recibo, y sin recibo no hay paso —
 * fail-closed a propósito, que es lo que `AgeAccessStore.java:43` hace con el archivo ilegible.
 */
export function ageGranted(session: { age?(): WebAgeStore } | null): boolean {
  try { return session?.age?.().allowed() === true; } catch { return false; }
}

/**
 * Las cuatro rutas de sesión no llevan verbo, así que el muro de `NativeBridge.java:166` no puede decidir
 * por nombre: lo que hacen es entregar el recibo en el cuerpo para que el puente web sepa si tiene que
 * pedirlo antes de dejar escribir un número. Un doble de prueba sin almacén devuelve `undefined` y la
 * pantalla se queda con el marco que ya traía, igual que hace `ageGranted` con el muro.
 */
export function ageStateOf(session: { age?(): { state(): AgeState } } | null): AgeState | undefined {
  try { return session?.age?.().state(); } catch { return undefined; }
}
