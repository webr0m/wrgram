import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSearchFilterStore } from './web-settings';

const porBorrar: string[] = [];
/** Cada test vive bajo un directorio temporal propio, como el directorio privado de una sesión. */
async function ruta(...partes: string[]) {
  const raiz = await mkdtemp(join(tmpdir(), 'wrgram-filtros-'));
  porBorrar.push(raiz);
  const archivo = join(raiz, ...partes);
  if (partes.length > 1) await mkdir(dirname(archivo), { recursive: true });
  return archivo;
}

afterEach(async () => {
  await Promise.all(porBorrar.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

describe('filtros de búsqueda guardados', () => {
  it('vuelven de un archivo de la sesión y se reescriben enteros', async () => {
    const archivo = await ruta('100', 'search-filters.json');
    const store = new WebSearchFilterStore(archivo);
    expect(await store.list()).toEqual([]);
    await store.replace([{ id: 'f1', name: 'Fotos', query: 'gato', filter: 'photos', mode: 'global' }]);
    expect(JSON.parse(await readFile(archivo, 'utf8'))).toEqual([{ id: 'f1', name: 'Fotos', query: 'gato', filter: 'photos', mode: 'global' }]);
    // Otra sesión sobre el mismo archivo: lo que hay en el disco, no lo que recuerde la primera.
    expect(await new WebSearchFilterStore(archivo).list()).toEqual([{ id: 'f1', name: 'Fotos', query: 'gato', filter: 'photos', mode: 'global' }]);
    await store.replace([]);
    expect(await new WebSearchFilterStore(archivo).list()).toEqual([]);
  });
  it('leen una vez y sirven la copia mientras no se cambie nada', async () => {
    const archivo = await ruta('200', 'search-filters.json');
    await writeFile(archivo, JSON.stringify([{ id: 'f1' }, { id: 'f2' }]), 'utf8');
    const store = new WebSearchFilterStore(archivo);
    expect((await store.list()).map(item => item.id)).toEqual(['f1', 'f2']);
    await writeFile(archivo, JSON.stringify([{ id: 'f3' }]), 'utf8');
    expect((await store.list()).map(item => item.id)).toEqual(['f1', 'f2']);
    await store.replace([{ id: 'f9' }]);
    expect((await store.list()).map(item => item.id)).toEqual(['f9']);
  });
  it('un archivo corrupto o con forma rara es una lista vacía', async () => {
    const roto = await ruta('300', 'search-filters.json');
    await writeFile(roto, '{ esto no es json', 'utf8');
    expect(await new WebSearchFilterStore(roto).list()).toEqual([]);
    const objeto = await ruta('400', 'search-filters.json');
    await writeFile(objeto, JSON.stringify({ id: 'f1' }), 'utf8');
    expect(await new WebSearchFilterStore(objeto).list()).toEqual([]);
    // Dentro de una lista solo viajan objetos: una cadena suelta no llega a la pantalla.
    const mezcla = await ruta('500', 'search-filters.json');
    await writeFile(mezcla, JSON.stringify([{ id: 'f1' }, 'nada', null]), 'utf8');
    expect(await new WebSearchFilterStore(mezcla).list()).toEqual([{ id: 'f1' }]);
    const ausente = await ruta('sin-directorio', 'search-filters.json');
    expect(await new WebSearchFilterStore(ausente).list()).toEqual([]);
  });
});
