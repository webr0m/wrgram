import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebImageStore } from './web-images';
import type { WebMedia } from '@wrgram/telegram';

/**
 * La ronda VII cierra las dos deudas que la VI dejó medidas y escritas. **Una**, la política de desalojo: el techo de
 * 4.000 identificadores ya era el del puente, pero no el criterio —`NativeMediaStore.known` es un `LinkedHashMap` de
 * orden de acceso (`NativeMediaStore.java:32`), así que su `known.get` del camino de servicio (`:94`, `:117`) salva la
 * entrada del corte de `:58`, mientras `WebImageStore.allowed` era un `Set` que desalojaba por orden de alta y enseñar
 * un archivo no lo movía. **Dos**, la tercera salida sin borde: el flujo vivo. `handleNewMessage` y `handleEdited`
 * anuncian `{ type: 'message', message, chat }` (`tdlib.ts:1637`, `:1651`) proyectados con `mapTdMessage`/`mapTdChat`,
 * y el fotograma que viaja con el aviso sale de `store.project()`, que solo trae la lista activa y la ventana del chat
 * activo (`web-store.ts:444-473`): lo que llega de un chat que no se está mirando se anuncia y no se registra nunca.
 *
 * El censo del 28 sobre el log completo del miniPC midió la firma de esa fuga: 718 peticiones posteriores al
 * despliegue de VI, 560 con 404, 52 ids servidos y **0** transiciones por identificador —cada id nacía con su destino
 * escrito, que es lo que descarta una ventana que oscila y señala un alta que nunca llegó a producirse.
 */

const lectura = (relativa: string) => readFileSync(fileURLToPath(new URL(relativa, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const imagenes = lectura('./web-images.ts');
const rutas = lectura('./routes.ts');
const mapa = lectura('./tdlib.ts');
const torre = lectura('../../../../docs/web-tdlib.md');
const plan = lectura('../../../../docs/superpowers/plans/2026-11-25-web-parity.md');
const valid = lectura('../../../../docs/validation.md');
const java = (file: string) => lectura(`../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/${file}`);
const filas = (texto: string) => texto.split('\n');
const linea = (fuente: string[], at: number, aguja: string) => {
  const fila = (fuente[at - 1]?.includes(aguja) ? fuente[at - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const cuenta = (texto: string, aguja: string) => texto.split(aguja).length - 1;
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const directories: string[] = [];
afterEach(async () => { for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true }); });

const foto = (id: number): WebMedia => ({ id, ready: false, mime: 'image/jpeg', kind: 'image', name: 'Foto del remitente', size: 1_200 }) as WebMedia;

/** Almacén con la puerta cerrada: `getFile` responde un archivo vacío, así que lo único que puede rechazar es la lista. */
async function puerta() {
  const directory = await mkdtemp(join(tmpdir(), 'wrgram-vii-'));
  directories.push(directory);
  const llamadas = vi.fn(async () => ({ _: 'file' }));
  const store = new WebImageStore(directory, llamadas as never);
  const alta = (id: number) => store.remember(foto(id));
  /** `prepare` solo rebota 404 cuando el identificador no está en `allowed`; con la lista, llega hasta TDLib. */
  const autorizado = async (id: number) => {
    try { await store.prepare(id); return true; } catch (error) { return (error as { statusCode?: number }).statusCode !== 404; }
  };
  return { store, llamadas, alta, autorizado };
}

describe('el desalojo es por uso, como el mapa de acceso del puente', () => {
  it('registrar de nuevo un id que ya estaba lo pasa al final de la cola', async () => {
    const { alta, autorizado } = await puerta();
    for (let id = 1; id <= 4_000; id += 1) alta(id);
    alta(1);
    alta(4_001);
    expect(await autorizado(4_001), 'el alta nueva entra').toBe(true);
    expect(await autorizado(1), 'el `put` repetido mueve, como `known.put` de `:57`').toBe(true);
    expect(await autorizado(2), 'el que cae es el menos usado, no el primero que se escribió').toBe(false);
  });

  it('leer un archivo lo salva del corte de los 4.000', async () => {
    const { store, alta, autorizado } = await puerta();
    for (let id = 1; id <= 4_000; id += 1) alta(id);
    // `read` pasa por la guarda antes de bajar a TDLib: es el `known.get` del `load` del puente (`:94`).
    await store.read(1).catch(() => undefined);
    alta(4_001);
    expect(await autorizado(1), 'lo que se pidió sigue autorizado aunque naciera primero').toBe(true);
    expect(await autorizado(2)).toBe(false);
  });

  it('la ventana sigue siendo de 4.000 y el corte va por la cabecera', async () => {
    const { alta, autorizado } = await puerta();
    for (let id = 1; id <= 4_060; id += 1) alta(id);
    for (let id = 1; id <= 60; id += 1) expect(await autorizado(id), `el ${id} ya salió de la ventana`).toBe(false);
    expect(await autorizado(61)).toBe(true);
    expect(await autorizado(4_060)).toBe(true);
  });

  it('lo que nunca se dio de alta sigue siendo un 404, se toque como se toque', async () => {
    const { store, autorizado } = await puerta();
    await store.read(9_999).catch(() => undefined);
    await store.prepare(9_999).catch(() => undefined);
    expect(await autorizado(9_999), 'tocar no registra: la única vía de entrada sigue siendo el borde').toBe(false);
  });

  it('la guarda del almacén dice los dos `known.get` y el `put` del puente', () => {
    const puente = java('NativeMediaStore.java');
    expect(puente).toContain('new LinkedHashMap<>(32,.75f,true)');
    expect(puente).toContain('TdApi.File file=known.get(id);if(file==null){failure.accept("Archivo no autorizado por esta vista.");return;}');
    expect(puente).toContain('session.mediaFile(known.get(id))');
    expect(puente).toContain('while(known.size()>4000){int id=known.keySet().iterator().next();known.remove(id);');
    expect(imagenes).toContain('private touch(id: number): boolean {');
    expect(imagenes).toContain('this.allowed.delete(id); this.allowed.add(id);');
    expect(cuenta(imagenes, '!this.authorize(id)')).toBe(3);
    // Los cinco `allowed.has` son la proyección de `readyIds`, el filtro de `advertiseReadyIds`, la rama rápida de
    // `authorize`, el propio `touch` y la lectura del `diagnose` (lote de diagnóstico del 404): solo `touch` mueve
    // la cola, y el quinto es un `has` que no autoriza nada —mirar una lista sigue sin salvar el archivo del corte.
    expect(cuenta(imagenes, 'this.allowed.has(id)')).toBe(5);
    expect(imagenes).toContain('if (!this.touch(item.id)) this.allowed.add(item.id);');
  });
});

describe('ronda VII · la documentación, medida contra el archivo que describe', () => {
  it('la torre cede el turno a la ronda que acaba de subir', () => {
    expect(torre).toContain('el criterio del desalojo y la puerta del flujo vivo (ronda VII)');
    expect(torre).toContain('Antes de VII, el bloque más reciente sube al gateway el registro de archivos en el borde de la respuesta (ronda VI).');
    expect(torre).toContain('Antes de VI, el bloque más reciente sube al gateway la proyección con la que Android serializa los impulsos (ronda V).');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('VII tampoco sube ningún método: cierra las dos deudas que la VI dejó medidas.');
    expect(valid).toContain('### Ronda VII web · la ventana desaloja por uso y el flujo vivo tiene su puerta · 29 de noviembre de 2026');
  });

  it('la ficha de la ronda dice lo que pesa cada archivo tocado', () => {
    const bloque = valid.split('### Ronda VII web ·')[1]?.split('\n### ')[0] ?? '';
    expect(bloque.length, 'la ficha existe').toBeGreaterThan(1_000);
    for (const aguja of ['**Nada contra una cuenta real**', 'no viajó al miniPC', '`touch`', 'routes.ts:413', 'web-images.ts:346-350']) {
      expect(bloque, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    expect(bloque).toContain(numero(23_712));
    expect(bloque).toContain(numero(22_432));
  });

  it('las citas de la ronda caen sobre la línea que afirman', () => {
    const rutasFilas = filas(rutas);
    linea(rutasFilas, 430, "'/v1/telegram/media/:fileId', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }");
    expect(linea(rutasFilas, 139, "app.get('/v1/telegram/session'"), 'la ruta de sesión sigue en su sitio: el registro se añadió después').toContain('app');
    const mapaFilas = filas(mapa);
    linea(mapaFilas, 1637, "this.emit({ type: 'message', message: liveMessage, chat: liveChat, edited: false, ...(replaces ? { replaces } : {}) });");
    linea(mapaFilas, 1651, "this.emit({ type: 'message', message: liveMessage, chat: liveChat, edited: true });");
  });
});

describe('la tercera puerta: el flujo vivo', () => {

  it('un aviso de un chat que el fotograma no proyecta autorizaba su archivo desde el borde', async () => {
    const { store, autorizado } = await puerta();
    const fotograma = { chats: [{ id: '10', photo: foto(410) }], messages: [], sponsored: [] };
    expect(store.rememberTree(fotograma)).toBe(1);
    const aviso = { type: 'message', message: { messageId: 7, chatId: '20', media: foto(777) }, chat: { id: '20', photo: foto(778) } };
    expect(await autorizado(777), 'el aviso aún no pasó por ninguna puerta').toBe(false);
    expect(store.rememberTree(aviso)).toBe(2);
    expect(await autorizado(777)).toBe(true);
    expect(await autorizado(778), 'la fila del chat también viaja en el aviso').toBe(true);
  });

  it('el SSE publica las leases del fotograma y registra los avisos', () => {
    const rutasFilas = filas(rutas);
    linea(rutasFilas, 402, 'const send = (payload: unknown) => {');
    linea(rutasFilas, 408, "session.publishMedia(event?.type === 'state' ? event.state : payload);");
    expect(linea(rutasFilas, 412, 'const unsubscribe = session.subscribe(send);'), 'el registro va antes de entregar el frame').not.toContain('raw.write');
    linea(mapa.split('\n'), 652, 'this.images().rememberTree(state);');
    expect(cuenta(rutas, 'session.publishMedia('), 'dos puertas: el rpc y el flujo').toBe(2);
    expect(cuenta(rutas, 'session.publishMedia(value);'), 'la aguja de la ronda VI sigue en su sitio').toBe(1);
  });
});
