import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * El espejo web de `AccountBackgrounds.java:24-214`, la clase que en Android es «la única que decide qué se
 * pinta y con qué palabra» (`:22`). Hasta esta ronda los dos brazos del despacho (`web-operations.ts:2210` y
 * `:2214`) hacían otra cosa: la lectura devolvía el objeto crudo de TDLib con un `type` recortado al nombre del
 * tipo, y la escritura llamaba a `setChatBackground` —el fondo de **una conversación**, no el de la cuenta— con
 * `background: null` y `type: null`, que es una orden que Telegram rechaza, más dos campos (`dimming`,
 * `onlyForSelf`) que ninguna pantalla manda. El puente lee `GetInstalledBackgrounds` (`NativeBridge.java:5474`),
 * proyecta cada fila con `AccountBackgrounds.rows` (`:5477`) y escribe con `SetDefaultBackground` (`:5493-5512`).
 *
 * **De dónde sale `selected`.** Ninguna lectura dice cuál está puesto (`AccountBackgrounds.java:80-86`), así que
 * la marca viene de la tienda de los dos huecos: la escribe el propio brazo de puesta y la corrige, desde la FR,
 * el aviso `UpdateDefaultBackground` (`TdSession.java:318`), que entra por el caso del mapa de avisos y se pasa a
 * la tienda con el `rememberCloudBackgrounds` de `NativeBridge.java:5447-5458`. Vive en el directorio privado
 * de la sesión —como los filtros de `web-settings.ts:11`— con el `owner` dentro del JSON para que el fondo de una
 * cuenta no se pinte en la siguiente. Lo que sigue sin haber es una función que pregunte cuál está puesto.
 *
 * **Qué se niega y con qué palabra.** Un tipo sin relleno no se pinta, pero **se lista**: ocultar lo no pintable
 * dejaría sin salida a quien tiene puesto un fondo de serie (`:16-22` y `cloud-backgrounds.ts:16-28`). Las tres
 * negaciones del puente viajan con su texto exacto (`:31-33`) y el brazo de puesta añade la suya cuando no llegó
 * ni identificador ni color (`NativeBridge.java:5503`). Dos `catch` del puente no tienen copia: los mensajes de
 * `:5478` y `:5511` cubren fallos del `JSONObject` de Android, y proyectar un objeto de JavaScript no puede fallar;
 * lo que aquí sí puede fallar —escribir la tienda— sube su propio error, igual que hace `search.filters.save`.
 */

/** Los cuatro tipos que TDLib sabe traer en `Background.type` (`AccountBackgrounds.java:26-29`). */
export const BG_FILL = 'fill';
export const BG_WALLPAPER = 'wallpaper';
export const BG_PATTERN = 'pattern';
export const BG_CHAT_THEME = 'chatTheme';

/** Las tres frases de `AccountBackgrounds.java:31-33`, literales. */
export const BG_BAD_COLOR = 'El color del fondo no está en el formato de Telegram.';
export const BG_BAD_ANGLE = 'El giro del degradado tiene que ser múltiplo de 45 grados.';
export const BG_NOTHING = 'Hay que decir qué fondo elegir o qué colores ponerle.';

/** Las cuatro negaciones que sí tienen copia web: `NativeBridge.java:5476` y `:5499`, `AccountBackgrounds.java:31-33`. */
export const BG_ACCOUNT = 'La cuenta cambió.';
export const BG_BAD_ID = 'El identificador del fondo no vale.';

function rechazo(mensaje: string): never { throw new TelegramGatewayError(400, mensaje); }

/**
 * `AccountBackgrounds.java:38-44`: el nombre estable del tipo para que la pantalla no adivine de qué rama se
 * trata. Lo que Telegram no conoce sale con cadena vacía, que es la fila a la que `cloud-backgrounds.ts:27`
 * le pone «Telegram no ha dicho qué tipo de fondo es».
 */
export function bgKindOf(type: TdValue | undefined): string {
  if (type?._ === 'backgroundTypeFill') return BG_FILL;
  if (type?._ === 'backgroundTypeWallpaper') return BG_WALLPAPER;
  if (type?._ === 'backgroundTypePattern') return BG_PATTERN;
  if (type?._ === 'backgroundTypeChatTheme') return BG_CHAT_THEME;
  return '';
}

/** `AccountBackgrounds.java:72-76`: el relleno solo lo traen el relleno y el estampado. */
function bgFillOf(type: TdValue | undefined): TdValue | undefined {
  if (type?._ === 'backgroundTypeFill') return type.fill;
  if (type?._ === 'backgroundTypePattern') return type.fill;
  return undefined;
}

/**
 * `AccountBackgrounds.java:51-70`: la cadena CSS o `undefined` si no hay nada que pintar. El giro se convierte
 * porque el `rotationAngle` de Telegram mide en sentido horario desde la vertical y CSS mide desde abajo (`:48-50`
 * y `:207-209`). Un degradado libre necesita tres o cuatro colores y conserva su orden (`:61`); con dos o con
 * cinco no se pinta, aunque el fondo sí se liste.
 */
export function bgCss(type: TdValue | undefined): string | undefined {
  const fill = bgFillOf(type);
  if (fill?._ === 'backgroundFillSolid') return bgHex(fill.color);
  if (fill?._ === 'backgroundFillGradient') {
    return `linear-gradient(${bgCssAngle(fill.rotation_angle)}deg, ${bgHex(fill.top_color)}, ${bgHex(fill.bottom_color)})`;
  }
  if (fill?._ === 'backgroundFillFreeformGradient') {
    const colors = Array.isArray(fill.colors) ? fill.colors : [];
    if (colors.length < 3 || colors.length > 4) return undefined; // `:61`
    return `linear-gradient(180deg, ${colors.map((color: unknown) => bgHex(color)).join(', ')})`; // `:67`
  }
  return undefined;
}

/**
 * `AccountBackgrounds.java:87-97`: una fila del listado. El identificador viaja en texto porque un `long` de
 * Telegram no cabe en JavaScript (`:79-80`), `stock` es el `is_default` del documento —«de los que trae
 * Telegram», no «el elegido»— y `css` sale nulo cuando no hay relleno, que es lo que la pantalla pinta como
 * muestra vacía.
 */
export function backgroundRow(background: TdValue, chosen: string): TdValue {
  const paint = bgCss(background.type);
  const key = String(background.id ?? '');
  return {
    id: key,
    name: typeof background.name === 'string' ? background.name : '',
    dark: background.is_dark === true,
    stock: background.is_default === true,
    selected: key === chosen,
    kind: bgKindOf(background.type),
    css: paint === undefined ? null : paint,
  };
}

/** `AccountBackgrounds.java:99-104`: todas las filas, sin ordenar y sin perder ninguna. */
export function backgroundRows(list: unknown, chosen: string): TdValue[] {
  if (!Array.isArray(list)) return []; // `:101`
  const rows: TdValue[] = [];
  for (const background of list) {
    if (background && typeof background === 'object') rows.push(backgroundRow(background, chosen)); // `:102`
  }
  return rows;
}

/** Los dos formatos de Telegram, `#rrggbb` y `#rrggbbaa`, siempre con su almohadilla (`AccountBackgrounds.java:198`). */
const HEX = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/**
 * `AccountBackgrounds.java:200-204` sobre `Palette.java:124-135`: el color en RGB de Telegram. Con seis dígitos
 * el alfa es opaco; con ocho, los seis primeros son el color y los dos últimos se descartan porque el relleno de
 * fondo no admite transparencia. Sin ese formato no se pinta nada, y aquí tampoco se acepta el hex desnudo que
 * `Palette.parse` sí perdona: la pantalla manda el suyo con almohadilla.
 */
function bgRgb(value: string): number {
  const hex = (value ?? '').trim();
  if (!HEX.test(hex)) rechazo(BG_BAD_COLOR);
  return Number.parseInt(hex.length === 7 ? hex.slice(1) : hex.slice(1, 7), 16);
}

/** `AccountBackgrounds.java:211-213`: el color de vuelta a texto, con almohadilla y seis dígitos. */
function bgHex(color: unknown): string {
  const rgb = (Number(color) || 0) & 0xffffff;
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

/** `AccountBackgrounds.java:207-209`: el giro con el que CSS pinta lo mismo que Telegram. */
function bgCssAngle(rotation: unknown): number {
  const value = Math.trunc(Number(rotation) || 0);
  return (180 + (((value % 360) + 360) % 360)) % 360;
}

/**
 * `AccountBackgrounds.java:177-183`: el giro puede llegar como número o como texto, pero lo que no es un entero
 * se rechaza con la palabra del ángulo. `NativeBridge.java:5501` lo llama sobre `p.optString("angle","0")`, así
 * que una ausencia vale cero.
 */
export function bgAngleOf(value: unknown): number {
  const raw = value === undefined ? '0' : String(value).trim();
  if (!/^-?\d{1,9}$/.test(raw)) rechazo(BG_BAD_ANGLE);
  return Number.parseInt(raw, 10);
}

/**
 * `AccountBackgrounds.java:165-189`: el relleno que se escribe en la cuenta. Un solo color es relleno liso y ni
 * mira el giro; con segundo color se pide degradado y ahí sí rige la regla de los múltiplos de 45 (`:168`). No se
 * sube archivo alguno: `background: null` es justo lo que TDLib pide para crear un fondo relleno nuevo.
 */
export function bgFillType(top: string, bottom: string, rotation: number): TdValue {
  const first = bgRgb(top); // `:166`
  if (!bottom) return { _: 'backgroundTypeFill', fill: { _: 'backgroundFillSolid', color: first } }; // `:167`
  if (rotation % 45 !== 0 || rotation < 0 || rotation > 359) rechazo(BG_BAD_ANGLE); // `:168`
  return { _: 'backgroundTypeFill', fill: { _: 'backgroundFillGradient', top_color: first, bottom_color: bgRgb(bottom), rotation_angle: rotation } };
}

/**
 * La tienda de los dos huecos (`AccountBackgrounds.java:113-157`) en el directorio privado de la sesión. El
 * `owner` va dentro del JSON: `chosenId:134-138` y `slots:141-149` devuelven vacío si la cuenta guardada no es
 * esta, que es lo que impide que el fondo de una cuenta se pinte en la siguiente. Poner la fila a `null` deja el
 * hueco libre (`:118`), y un archivo ilegible se lee como si no hubiera nada puesto (`:151-157`): la pantalla
 * arranca sin fondo y la primera puesta lo reescribe.
 */
export class WebBackgroundSlotStore {
  private cached?: TdValue; private warming = false; /** `TdSession.java:54-55`: lo que esta sesión oyó por el aviso, con el fondo nulo guardado como centinela. */ private readonly heard = new Map<boolean, TdValue | null>();

  constructor(private readonly file: string, private readonly schedule?: () => void) {} // `NativeBridge.java:5437`: la tienda del aparato; el segundo argumento es el `schedule()` de `:127` y de `:5509`.

  /** `AccountBackgrounds.java:151-157`: nunca lanza. */
  async read(): Promise<TdValue> {
    if (this.cached) return this.cached;
    let store: TdValue = {};
    try {
      const parsed = JSON.parse(await readFile(this.file, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) store = parsed;
    } catch {
      store = {};
    }
    this.cached = store;
    return store;
  }

  /** `AccountBackgrounds.java:134-138`: el identificador elegido para un modo, vacío si la cuenta cambió. */
  async chosenId(owner: string, dark: boolean): Promise<string> {
    const store = await this.read();
    if (!owner || store.owner !== owner) return '';
    const row = store[dark ? 'dark' : 'light'];
    return row && typeof row === 'object' ? String(row.id ?? '') : '';
  }

  /** `AccountBackgrounds.java:113-125`: escribe un hueco, nombra la dueña y no toca el otro modo. */
  async put(owner: string, dark: boolean, row: TdValue | null): Promise<void> {
    if (!owner) return; // `:114`
    const store = { ...(await this.read()) };
    const key = dark ? 'dark' : 'light';
    if (row === null) delete store[key]; // `:118`
    else store[key] = row;
    store.owner = owner;
    this.cached = store;
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    await writeFile(this.file, JSON.stringify(store), { mode: 0o600 }); this.schedule?.(); // `NativeBridge.java:5508` escribe y `:5509` llama a `schedule()` antes de contestar la fila.
  }

  /**
   * `AccountBackgrounds.java:141-149` publicado por `NativeSnapshot.java:545`: los dos huecos tal y como viajan en
   * el fotograma, vacíos si la cuenta no es esta. Es síncrono porque el bloque `appearance` de Android se arma
   * leyendo `SharedPreferences` sin esperar a nadie; aquí la tienda es un archivo, así que se publica lo ya leído y
   * la primera llamada que no tiene nada leído arranca la lectura y avisa por el `schedule()` del constructor —el
   * `schedule()` de `NativeBridge.java:127`— para que salga otro fotograma con los huecos puestos.
   */
  slots(owner: string): TdValue {
    const store = this.cached;
    if (store === undefined) {
      if (!this.warming) {
        this.warming = true;
        void this.read().finally(() => { this.warming = false; this.schedule?.(); });
      }
      return {};
    }
    const result: TdValue = {};
    if (!owner || store.owner !== owner) return result;
    for (const key of ['light', 'dark']) {
      const row = store[key];
      if (row && typeof row === 'object') result[key] = row;
    }
    return result;
  }

  /**
   * `TdSession.java:318`: el aviso trae la fila del modo que dice `for_dark_theme` y un `background` que puede ser
   * nulo. Nulo no es «no sé», es «sin fondo puesto», y por eso se guarda el centinela igual que Android guarda
   * `NO_DEFAULT_BACKGROUND` (`:55`). Aquí se proyecta la fila al oírla, no al publicarla: en Android `row` se llama
   * desde `rememberCloudBackgrounds` (`NativeBridge.java:5453`), y ese es el orden de abajo.
   */
  note(update: TdValue): void {
    this.heard.set(update.for_dark_theme === true, update.background && typeof update.background === 'object' ? update.background : null);
  }

  /** `TdSession.java:1412` (`defaultBackgroundKnown`): de un modo que nadie avisó no se toca su hueco (`NativeBridge.java:5444`). */
  known(dark: boolean): boolean { return this.heard.has(dark); }

  /**
   * `NativeBridge.java:5447-5458`: lo que el aviso dejó oído se pasa a la tienda, hueco por hueco. Un `live` nulo
   * produce la cadena vacía de `:5453`, y esa vacía es la que deja el hueco libre en `:5455`; una fila igual a la
   * guardada no se reescribe (`:5454`), que es lo que evita tocar el disco en cada aviso repetido. La comparación
   * se hace contra lo que había al entrar, no contra el `next` de la vuelta anterior, igual que `slot(stored,dark)`
   * de `:5454`. Lo que no viaja del puente es su `try` de `:5457`: proyectar un objeto de JavaScript no puede
   * fallar, así que aquí solo puede caerse la escritura del archivo, y esa caída se traga con el mismo `return`.
   */
  async absorb(owner: string): Promise<boolean> {
    if (!owner) return false; // `if(!currentAccount())return;` de `:5448`
    const stored = await this.read();
    let next: TdValue = { ...stored };
    let tocado = false;
    for (const dark of [false, true]) { // `new boolean[]{false,true}` de `:5451`
      if (!this.known(dark)) continue;
      const live = this.heard.get(dark);
      const row = live ? JSON.stringify(backgroundRow(live, String(live.id ?? ''))) : ''; // `:5453`
      if (row === this.slotOf(stored, dark)) continue; // `:5454`
      next = this.putSlot(next, owner, dark, row === '' ? null : JSON.parse(row)); // `:5455`
      tocado = true;
    }
    if (!tocado) return false; // `if(!next.equals(stored))` de `:5458`
    this.cached = next;
    try {
      await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
      await writeFile(this.file, JSON.stringify(next), { mode: 0o600 });
    } catch {
      return false;
    }
    return true;
  }

  /** `AccountBackgrounds.java:128-131`: el texto del hueco de un modo, cadena vacía si está libre. Compara textos, como `:5454`. */
  private slotOf(store: TdValue, dark: boolean): string {
    const row = store[dark ? 'dark' : 'light'];
    return row && typeof row === 'object' ? JSON.stringify(row) : '';
  }

  /** `AccountBackgrounds.java:113-125`: escribe un hueco sin tocar el otro y nombra a la dueña; la fila `null` lo deja libre (`:118`). */
  private putSlot(store: TdValue, owner: string, dark: boolean, row: TdValue | null): TdValue {
    if (!owner) return store; // `:114`
    const next: TdValue = { ...store };
    const key = dark ? 'dark' : 'light';
    if (row === null) delete next[key]; // `:118`
    else next[key] = row;
    next.owner = owner;
    return next;
  }
}
