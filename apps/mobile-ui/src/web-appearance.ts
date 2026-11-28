import { EMPTY } from './contract'; import { deviceStore, type Espejo } from './deviceStore';
import { MAX_CUSTOM_THEMES, blend, isHexColor, presetById, sanitizeCustomTheme, type CustomTheme } from './themes';

type Appearance = typeof EMPTY.appearance;

/**
 * El tema, la letra y el fondo son del aparato: Android los escribe en `SharedPreferences` (archivo
 * «appearance», `NativeBridge.java:3137`) y los proyecta desde ahí (`NativeSnapshot.java:540`); Windows hace lo
 * propio con su archivo (`desktopScope.ts:54`). En el navegador los guarda el espejo del aparato (`deviceStore.ts`), que es
 * lo equivalente: se conservan entre visitas, no viajan al miniPC y otro equipo con la misma cuenta sigue teniendo
 * los suyos. Las reglas de forma son las del puente, con sus mismos límites (`:3138-3183`).
 */
export const APPEARANCE_METHODS = new Set(['appearance', 'appearance.systemPalette']);
const STORE_KEY = 'wrgram.appearance.v1';
// `NativeBridge.java:3138` acepta las veinte claves de `Palette.IDS`: las diecinueve preselecciones de `themes.ts`
// más `custom`, que es el tema que la persona pinta.
const isTheme = (id: unknown): boolean => id === 'custom' || presetById(id) !== undefined;
const FONT_FAMILIES = ['system', 'serif', 'mono', 'rounded'];
const WALLPAPERS = ['none', 'dots', 'grid', 'aurora'];
const GESTURE_ACTIONS = ['none', 'reply', 'menu', 'copy', 'forward', 'select'];
// `NativeBridge.java:3139` y `:3142-3164`: el tamaño de letra, los cuatro caracteres de la navegación y los dos
// topes del mapa por chat.
const FONT_MIN = 12;
const FONT_MAX = 24;
const CHAT_ID_MAX = 24;
const CHAT_THEME_MAX = 64;
const CHAT_THEMES = 100;
const CHAT_THEMES_BYTES = 8192;
const CUSTOM_BYTES = 16384;
const CUSTOM_THEMES_BYTES = 32768;
const REJECTED = 'Preferencia de aspecto no válida.';

const store = (): Espejo | null => deviceStore;
const text = (value: unknown, maximum: number): string => {
  if (typeof value !== 'string' || value.length > maximum) throw new Error(REJECTED);
  return value;
};
const flag = (value: unknown): boolean => {
  if (typeof value !== 'boolean') throw new Error(REJECTED);
  return value;
};

/** Lo mismo que `Palette.valid` (`Palette.java:77-95`) pero sobre el objeto ya parseado: `sanitizeCustomTheme`
 * rechaza nombre vacío, paleta incompleta o colores que no son hexadecimal. */
function customTheme(value: unknown): CustomTheme | null {
  if (value == null || typeof value !== 'object' || JSON.stringify(value).length > CUSTOM_BYTES) return null;
  return sanitizeCustomTheme(value);
}

function themeList(value: unknown): CustomTheme[] {
  if (value == null || !Array.isArray(value) || value.length > MAX_CUSTOM_THEMES) throw new Error(REJECTED);
  const list = value.map(item => customTheme(item));
  if (list.some(item => item === null) || JSON.stringify(value).length > CUSTOM_THEMES_BYTES) throw new Error(REJECTED);
  return list as CustomTheme[];
}

/** `NativeBridge.java:3155-3168`: hasta cien chats, claves de veinticuatro y temas de sesenta y cuatro. */
function chatThemeMap(value: unknown): Record<string, string> {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) throw new Error(REJECTED);
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > CHAT_THEMES || JSON.stringify(value).length > CHAT_THEMES_BYTES) throw new Error(REJECTED);
  for (const [chat, theme] of entries) {
    if (!chat || chat.length > CHAT_ID_MAX || typeof theme !== 'string' || !theme || theme.length > CHAT_THEME_MAX) throw new Error(REJECTED);
  }
  return Object.fromEntries(entries) as Record<string, string>;
}

/** `NativeBridge.java:3144-3154`: dos lados como máximo, cada uno con una de las seis acciones. */
function gestureSides(value: unknown): { left: string; right: string } | null {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error(REJECTED);
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 2) throw new Error(REJECTED);
  const sides: Record<string, string> = {};
  for (const [side, action] of entries) {
    if (side !== 'left' && side !== 'right' || typeof action !== 'string' || !GESTURE_ACTIONS.includes(action)) throw new Error(REJECTED);
    sides[side] = action;
  }
  return { left: sides.left ?? 'reply', right: sides.right ?? 'menu' };
}

/** El estado guardado, mezclado sobre los valores con los que arranca la interfaz —los mismos de
 * `NativeSnapshot.java:540`— y con el modo oscuro que el sistema está anunciando ahora. Se releé solo cuando
 * cambia el archivo: el corte del estado de escritura (`NativeBridge.java:750`) consulta esta función en cada
 * tecla y un `await` por tecla no cabe. */
let cachedRaw: string | null = null;
let cachedBase: Appearance | undefined;
export function storedAppearance(): Appearance {
  let raw: string | null;
  try { raw = store()?.getItem(STORE_KEY) ?? null; } catch { raw = null; }
  if (!cachedBase || raw !== cachedRaw) cachedBase = restore(raw);
  cachedRaw = raw;
  return { ...cachedBase, systemDark: systemNight() };
}

function restore(raw: string | null): Appearance {
  // `navigation` es la única clave que el contrato deja sin valor y `NativeSnapshot.java:540` siempre proyecta.
  const base: Appearance = { ...EMPTY.appearance, navigation: 'bar' };
  if (raw === null) return base;
  let saved: unknown;
  try { saved = JSON.parse(raw); } catch { saved = null; }
  // Un archivo escrito por otra versión no puede romper el arranque: lo que no pase la regla se tira y se
  // reescribe limpio, igual que el puente cuando su `getString` llega vacío.
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    try { return applyAppearance(base, saved as Record<string, unknown>); } catch { /* Tema por defecto. */ }
  }
  try { store()?.removeItem(STORE_KEY); } catch { /* Sin almacén no hay archivo que limpiar. */ }
  return base;
}

/** `NativeBridge.java:3136-3186` aplicado sobre lo que ya había: cada clave que llega reemplaza la suya y las
 * `null` la borran, que es lo que hacen los `edit.remove` del puente. */
export function applyAppearance(current: Appearance, params: Record<string, unknown>): Appearance {
  const next: Appearance = { ...current };
  if ('theme' in params) {
    const theme = text(params.theme, 20);
    if (!isTheme(theme)) throw new Error(REJECTED);
    next.theme = theme;
  }
  if ('font' in params) {
    const font = params.font;
    if (typeof font !== 'number' || !Number.isInteger(font) || font < FONT_MIN || font > FONT_MAX) throw new Error(REJECTED);
    next.font = font;
  }
  if ('fontFamily' in params) {
    const family = text(params.fontFamily, 12);
    if (!FONT_FAMILIES.includes(family)) throw new Error(REJECTED);
    next.fontFamily = family;
  }
  if ('wallpaper' in params) {
    const wallpaper = text(params.wallpaper, 12);
    if (!WALLPAPERS.includes(wallpaper)) throw new Error(REJECTED);
    next.wallpaper = wallpaper;
  }
  if ('navigation' in params) {
    const navigation = text(params.navigation, 4);
    if (navigation !== 'bar' && navigation !== 'side') throw new Error('Navegación no válida.');
    next.navigation = navigation;
  }
  for (const key of ['compact', 'typing', 'enter', 'auto'] as const) {
    if (key in params) next[key] = flag(params[key]);
  }
  if ('gestures' in params) {
    const gestures = gestureSides(params.gestures);
    if (gestures) next.gestures = gestures; else delete next.gestures;
  }
  if ('chatThemes' in params) {
    if (params.chatThemes == null) next.chatThemes = {}; else next.chatThemes = chatThemeMap(params.chatThemes);
  }
  if ('custom' in params) {
    const custom = customTheme(params.custom);
    if (params.custom != null && !custom) throw new Error(REJECTED);
    if (custom) next.custom = custom; else delete next.custom;
  }
  if ('customThemes' in params) {
    if (params.customThemes == null) next.customThemes = []; else next.customThemes = themeList(params.customThemes);
  }
  return next;
}

export async function appearanceOperation(method: string, params: Record<string, unknown>, notify?: (state: Record<string, unknown>) => void): Promise<unknown> {
  if (method === 'appearance.systemPalette') return systemPalette();
  const next = applyAppearance(storedAppearance(), params);
  try { store()?.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* Cuota llena: el tema manda igual durante esta visita. */ }
  notify?.({ appearance: next });
  return true;
}

/** Si el sistema está en modo oscuro, que es lo que `Palette.systemDark` responde en Android. */
export function systemNight(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/**
 * `ShellActivity.java:399` avisa al puente cuando el sistema cambia de modo y `NativeSnapshot.java:540` vuelve a
 * proyectar `systemDark` en el estado. Aquí no hay actividad que avise: lo escucha el propio navegador y entrega
 * el aspecto otra vez con el modo nuevo, que es lo que `App.tsx:218` espera para poder seguir al sistema.
 */
export function watchSystemTheme(deliver: (state: Record<string, unknown>) => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const update = () => deliver({ appearance: { ...storedAppearance(), systemDark: media.matches } });
  media.addEventListener?.('change', update);
  return () => media.removeEventListener?.('change', update);
}

/**
 * `NativeBridge.java:3188-3196` saca cinco colores de los recursos de Material You y exige Android 12: sin esa
 * API el puente se niega. Lo equivalente en el navegador son los colores de sistema de CSS Color 4 —`AccentColor`,
 * `Canvas`, `CanvasText`— que Windows, Android y macOS rellenan con el tema del equipo. Lo que ningún navegador
 * expone es el segundo tono del acento (`system_accent2_700`), así que la burbuja propia se mezcla con el fondo
 * usando `blend`, la misma derivación de `themes.ts:415`. Si el motor no conoce `AccentColor` queda la palabra
 * «accentcolor» sin resolver: se responde la negativa, como en Android con la API demasiado vieja.
 */
function systemPalette(): { scheme: 'dark' | 'light'; accent: string; canvas: string; text: string; outgoing: string } {
  const dark = systemNight();
  const accent = systemColor('AccentColor');
  const canvas = systemColor('Canvas');
  const ink = systemColor('CanvasText');
  if (!accent || !canvas || !ink) throw new Error('Este navegador no expone el color de acento del sistema.');
  return { scheme: dark ? 'dark' : 'light', accent, canvas, text: ink, outgoing: blend(accent, canvas, dark ? 0.5 : 0.78) };
}

/** El color de sistema resuelto a hexadecimal, o cadena vacía cuando el navegador no lo conoce. */
export function systemColor(name: string): string {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return '';
  const probe = document.createElement('span');
  probe.style.color = name;
  probe.setAttribute('hidden', '');
  document.body?.append(probe);
  try {
    const raw = getComputedStyle(probe).color ?? '';
    const triplet = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(raw);
    if (triplet) return `#${[triplet[1], triplet[2], triplet[3]].map(part => Number(part).toString(16).padStart(2, '0')).join('')}`;
    return isHexColor(raw) ? raw.toLowerCase() : '';
  } finally {
    probe.remove();
  }
}

// La hidratación se pide al cargar el módulo, como la de `language.ts:56`: así IndexedDB contesta antes de que la
// primera respuesta del puerto pregunte por el aspecto, y quien llega sin espejo lo recibe en el fotograma siguiente.
void deviceStore.getItem(STORE_KEY);
