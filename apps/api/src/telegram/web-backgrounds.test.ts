import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebBackgroundSlotStore } from './web-backgrounds';

/**
 * Ronda FR: la tienda de los dos huecos oye el aviso que Telegram manda y publica lo que oyó.
 *
 * **Qué pasaba.** La FP espejó la tienda (`AccountBackgrounds.java:113-157`) pero dejó el aviso fuera: el mapa de
 * `tdlib.ts` no tenía caso para `updateDefaultBackground`, así que `slots()` no tenía consumidor y la marca de
 * «puesto» solo la conocía WRGram. Android guarda la fila en `TdSession.java:318` (con `NO_DEFAULT_BACKGROUND`
 * de centinela cuando `background` viene nulo), `NativeBridge.java:127` oye ese `emit("appearance")` y llama a
 * `rememberCloudBackgrounds` (`:5447-5458`), y `NativeSnapshot.java:545` publica los dos huecos dentro del bloque
 * `appearance` —que es de donde los lee `App.tsx:468`—.
 *
 * **Qué se prueba aquí.** Ninguna prueba abre sesión ni le pide nada a Telegram: la fila la fabrica este archivo y
 * la tienda escribe bajo un directorio temporal, como el directorio privado de una sesión.
 */

const porBorrar: string[] = [];
const ruta = async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'wrgram-fondos-'));
  porBorrar.push(raiz);
  return join(raiz, 'backgrounds.json');
};

afterEach(async () => {
  await Promise.all(porBorrar.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

const fondo = (id: number, name: string, dark: boolean, color = 0x0a141e) => ({
  _: 'background', id, name, is_default: false, is_dark: dark,
  type: { _: 'backgroundTypeFill', fill: { _: 'backgroundFillSolid', color } },
});

describe('el aviso oído: `TdSession.java:318`', () => {
  it('de un modo que nadie avisó no se sabe nada', async () => {
    const tienda = new WebBackgroundSlotStore(await ruta());
    expect(tienda.known(false), '`defaultBackgroundKnown` de `TdSession.java:1412`').toBe(false);
    expect(tienda.known(true)).toBe(false);
    expect(await tienda.absorb('42')).toBe(false);
  });

  it('el aviso guarda la fila del modo que dice `for_dark_theme` y deja el otro sin oír', async () => {
    const tienda = new WebBackgroundSlotStore(await ruta());
    tienda.note({ _: 'updateDefaultBackground', for_dark_theme: true, background: fondo(7, 'Noche', true) });
    expect(tienda.known(true), '`defaultBackgrounds.put(update.forDarkTheme, …)` de `:318`').toBe(true);
    expect(tienda.known(false), 'el modo claro nunca se avisó').toBe(false);
  });

  it('un `background` nulo es «sin fondo puesto», no «no sé»', async () => {
    const archivo = await ruta();
    const tienda = new WebBackgroundSlotStore(archivo);
    tienda.note({ _: 'updateDefaultBackground', for_dark_theme: false, background: fondo(7, 'Noche', false) });
    expect(await tienda.absorb('42')).toBe(true);
    tienda.note({ _: 'updateDefaultBackground', for_dark_theme: false });
    expect(tienda.known(false), 'el centinela de `NO_DEFAULT_BACKGROUND` (`TdSession.java:55`)').toBe(true);
    expect(await tienda.absorb('42')).toBe(true);
    expect(JSON.parse(await readFile(archivo, 'utf8'))).toEqual({ owner: '42' }); // `row.isEmpty()?null` de `NativeBridge.java:5455`
  });
});

describe('lo oído pasado a la tienda: `NativeBridge.java:5447-5458`', () => {
  it('escribe la fila proyectada, con su dueña dentro, y solo del modo oído', async () => {
    const archivo = await ruta();
    const tienda = new WebBackgroundSlotStore(archivo);
    tienda.note({ _: 'updateDefaultBackground', for_dark_theme: false, background: fondo(7, 'Noche', true, 0xff0000) });
    expect(await tienda.absorb('42')).toBe(true);
    const guardado = JSON.parse(await readFile(archivo, 'utf8'));
    expect(Object.keys(guardado).sort(), 'el hueco claro escrito y el oscuro intacto').toEqual(['light', 'owner']);
    expect(guardado.light, 'la misma fila de siete claves que devuelve la lectura').toEqual({
      id: '7', name: 'Noche', dark: true, stock: false, selected: true, kind: 'fill', css: '#ff0000',
    });
    expect(guardado.light.selected, '`AccountBackgrounds.java:5453` proyecta con `String.valueOf(live.id)` como elegido').toBe(true);
  });

  it('un aviso repetido no vuelve a tocar el disco', async () => {
    const archivo = await ruta();
    const tienda = new WebBackgroundSlotStore(archivo);
    tienda.note({ _: 'updateDefaultBackground', for_dark_theme: true, background: fondo(9, 'Igual', true) });
    expect(await tienda.absorb('42')).toBe(true);
    const escrito = await readFile(archivo, 'utf8');
    expect(await tienda.absorb('42'), '`if(row.equals(slot(stored,dark)))continue` de `:5454` con su `if(!next.equals(stored))` de `:5458`').toBe(false);
    expect(await readFile(archivo, 'utf8')).toBe(escrito);
  });

  it('sin cuenta no se escribe nada', async () => {
    const archivo = await ruta();
    const tienda = new WebBackgroundSlotStore(archivo);
    tienda.note({ _: 'updateDefaultBackground', for_dark_theme: false, background: fondo(7, 'Noche', false) });
    expect(await tienda.absorb(''), '`if(!currentAccount())return;` de `:5448`').toBe(false);
    await expect(readFile(archivo, 'utf8')).rejects.toThrow();
  });

  it('la fila que trae el aviso reemplaza a la del puesto hecho aquí', async () => {
    const archivo = await ruta();
    const tienda = new WebBackgroundSlotStore(archivo);
    await tienda.put('42', false, { id: '3', name: 'Puesto por WRGram', dark: false, stock: false, selected: true, kind: 'fill', css: '#000000' });
    tienda.note({ _: 'updateDefaultBackground', for_dark_theme: false, background: fondo(11, 'Cambiado en el móvil', false) });
    expect(await tienda.absorb('42')).toBe(true);
    expect(JSON.parse(await readFile(archivo, 'utf8')).light.id).toBe('11');
  });
});

describe('los huecos publicados: `NativeSnapshot.java:545`', () => {
  it('son síncronos, como la lectura de preferencias de Android', async () => {
    const archivo = await ruta();
    const llena = new WebBackgroundSlotStore(archivo);
    await llena.put('42', false, { id: '3', name: 'Claro', dark: false, stock: false, selected: true, kind: 'fill', css: '#ffffff' });
    await llena.put('42', true, { id: '9', name: 'Oscuro', dark: true, stock: false, selected: true, kind: 'fill', css: '#000000' });
    const tienda = new WebBackgroundSlotStore(archivo);
    expect(tienda.slots('42'), 'el fotograma no puede esperar a la lectura del archivo').toEqual({});
    await new Promise(resolve => setTimeout(resolve, 30));
    const publicados = tienda.slots('42');
    expect(Object.keys(publicados).sort()).toEqual(['dark', 'light']);
    expect(publicados.light?.css).toBe('#ffffff');
    expect(publicados.dark?.name).toBe('Oscuro');
  });

  it('la lectura que cae avisa por el `schedule()`, y una sola vez', async () => {
    const archivo = await ruta();
    await new WebBackgroundSlotStore(archivo).put('42', true, { id: '9', name: 'Oscuro', dark: true, stock: false, selected: true, kind: 'fill', css: '#000000' });
    let avisos = 0;
    const tienda = new WebBackgroundSlotStore(archivo, () => { avisos++; });
    expect(tienda.slots('42')).toEqual({});
    tienda.slots('42');
    tienda.slots('42');
    await new Promise(resolve => setTimeout(resolve, 60));
    expect(avisos, 'el `schedule()` de `NativeBridge.java:127`, no un fotograma por cada fotograma pedido').toBe(1);
    expect(Object.keys(tienda.slots('42'))).toEqual(['dark']);
  });

  it('el hueco de otra cuenta no se pinta en esta', async () => {
    const archivo = await ruta();
    await new WebBackgroundSlotStore(archivo).put('42', false, { id: '3', name: 'Claro', dark: false, stock: false, selected: true, kind: 'fill', css: '#ffffff' });
    const tienda = new WebBackgroundSlotStore(archivo);
    expect(tienda.slots('43'), '`AccountBackgrounds.java:143`').toEqual({});
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(tienda.slots('43'), 'y sigue vacío cuando la lectura cae').toEqual({});
    expect(tienda.slots('42').light?.id).toBe('3');
  });

  it('un archivo ilegible se publica vacío, sin romper el fotograma', async () => {
    const archivo = await ruta();
    await writeFileBasura(archivo);
    const tienda = new WebBackgroundSlotStore(archivo);
    expect(tienda.slots('42')).toEqual({});
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(tienda.slots('42'), '`AccountBackgrounds.java:151-157`: leer mal es no tener nada puesto').toEqual({});
  });

  it('poner un fondo desde la pantalla también re-publica, como `NativeBridge.java:5509`', async () => {
    const archivo = await ruta();
    let avisos = 0;
    const tienda = new WebBackgroundSlotStore(archivo, () => { avisos++; });
    await tienda.put('42', false, { id: '3', name: 'Claro', dark: false, stock: false, selected: true, kind: 'fill', css: '#ffffff' });
    expect(avisos).toBe(1);
    expect(tienda.slots('42').light?.id).toBe('3');
  });
});

async function writeFileBasura(path: string) {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path, '{esto no es json', { mode: 0o600 });
}
