import { unlink } from 'node:fs/promises';
import { join } from 'node:path';

/** Product audience is 17+. Telegram's own terms and registration requirements still apply. */
export const PRODUCT_MINIMUM_AGE = 17;
export const AGE_LINKS = { terms: 'https://telegram.org/tos', privacy: 'https://wrgram.webrom.cc/android/privacy/' } as const;
/** Older clients can finish bootstrap; these names never replace session authentication. */
export const AGE_ALLOWED_METHODS = new Set(['state', 'access.countries', 'access.declare', 'access.terms', 'access.privacy', 'app.background']);
export const AGE_REFUSALS = { gate: 'Necesitas una sesión de WRGram para continuar.' } as const;
export interface AgeState { checked: true; allowed: boolean; blocked: boolean; expiresAt: number }
export function accessCountries(): {code:string;name:string}[] { return []; }
const available = ():AgeState => ({checked:true,allowed:true,blocked:false,expiresAt:0});

/** Retired declaration store. No birth date or residence is read, validated or persisted. */
export class WebAgeStore {
  constructor(private readonly file: string) {}
  async load(): Promise<void> { await unlink(this.file).catch(() => {}); }
  current(): null { return null; }
  allowed(_now = Date.now()): boolean { return true; }
  blocked(_now = Date.now()): boolean { return false; }
  state(_now = Date.now()): AgeState { return available(); }
  async declare(_params: Record<string, unknown>, _now = Date.now()): Promise<AgeState> { return available(); }
}
/** Only the retired receipt is cleaned up; Telegram session files are untouched. */
export function ageAccessFile(directory: string): string { return join(directory, 'age-access.v1.json'); }
export function ageGranted(session: object | null): boolean { return session !== null; }
export function ageStateOf(session: object | null): AgeState | undefined { return session === null ? undefined : available(); }
