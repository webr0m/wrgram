import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { TdValue } from './web-text';

/**
 * Los filtros de búsqueda guardados son preferencia de la persona, no dato de Telegram: Android los
 * conserva en `SharedPreferences` («search_filters», clave `slot.selfId`) y aquí viven en un JSON dentro
 * del directorio privado de la sesión, que es lo equivalente y lo único que la cookie de esa sesión lee.
 * Las reglas de forma las decide `web-operations.ts`; este módulo solo guarda y devuelve la lista.
 */
export class WebSearchFilterStore {
  private cached?: TdValue[];

  constructor(private readonly file: string) {}

  async list(): Promise<TdValue[]> {
    if (this.cached) return this.cached;
    let items: TdValue[] = [];
    try {
      const parsed = JSON.parse(await readFile(this.file, 'utf8'));
      if (Array.isArray(parsed)) items = parsed.filter((item: TdValue) => item && typeof item === 'object');
    } catch {
      // Un archivo ilegible es una lista vacía: la pantalla arranca sin filtros y al guardar lo reescribe.
    }
    this.cached = items;
    return items;
  }

  async replace(items: TdValue[]): Promise<void> {
    this.cached = items;
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    await writeFile(this.file, JSON.stringify(items), { mode: 0o600 });
  }
}
