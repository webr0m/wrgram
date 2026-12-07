import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WEB_STICKER_LIMIT, chatPhotoMedia, messagePhotoMedia, stickerMedia, type WebMedia } from '@wrgram/telegram';
import { WebImageStore } from './web-images';

/**
 * La ronda VI no sube un brazo nuevo: cierra la fuga de la lista blanca. `/media/:id` solo sirve el id que una
 * proyección dio de alta (`WebImageStore.allowed`), y la web daba de alta en cuatro sitios mientras el puente llama
 * a `media.register` en treinta. El censo del 28 de noviembre sobre el registro del miniPC midió 2.455 peticiones
 * rebotadas con 404 contra 18 servidas completas, y 254 de los 272 identificadores pedidos no se sirvió nunca: los
 * ids llegaban a la pestaña en respuestas que nadie registraba —el `senderPhoto` de la fila, el `rich` de la página,
 * las baldosas del catálogo, las teclas del teclado del bot, los regalos, las historias—.
 *
 * El arreglo es el borde. Android registra en cada proyección porque no tiene una salida común; la web sí la tiene,
 * y es la línea por donde sale el JSON de una respuesta.
 */

const lectura = (relativa: string) => readFileSync(fileURLToPath(new URL(relativa, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const imagenes = lectura('./web-images.ts');
const mapa = lectura('./tdlib.ts');
const rutas = lectura('./routes.ts');
const java = (file: string) => lectura(`../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/${file}`);
const torre = lectura('../../../../docs/web-tdlib.md');
const plan = lectura('../../../../docs/superpowers/plans/2026-11-25-web-parity.md');
const valid = lectura('../../../../docs/validation.md');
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

async function puerta() {
  const directory = await mkdtemp(join(tmpdir(), 'wrgram-vi-'));
  directories.push(directory);
  const llamadas = vi.fn(async (query: Record<string, unknown>) => ({ _: 'file', id: query.file_id, size: 1_200, local: { is_downloading_completed: true, path: join(directory, String(query.file_id)) } }));
  const store = new WebImageStore(directory, llamadas as never);
  // Autorizar es que la puerta conozca el id: `prepare` lo pregunta a TDLib; sin darlo de alta, rebate 404.
  const servible = async (id: number) => {
    try { await store.prepare(id); return true; } catch (error) { return (error as { statusCode?: number }).statusCode !== 404; };
  };
  const pedido = () => llamadas.mock.calls.map(call => Number((call[0] as { file_id: number }).file_id));
  return { store, llamadas, servible, pedido };
}

const foto = (id: number, extra: Record<string, unknown> = {}): WebMedia =>
  ({ id, ready: false, mime: 'image/jpeg', kind: 'image', name: 'Foto del remitente', size: 1_200, ...extra }) as WebMedia;

describe('el borde registra lo que la proyección anunció', () => {
  it('lo que ninguna proyección nombró sigue siendo un 404', async () => {
    const { store, servible, pedido } = await puerta();
    expect(await servible(900), 'un id que no salió de ninguna proyección no se sirve').toBe(false);
    expect(pedido(), 'y ni siquiera se le pregunta a Telegram').toEqual([]);
    store.rememberTree({ tiles: [{ media: foto(901) }] });
    expect(await servible(901)).toBe(true);
    expect(pedido()).toEqual([901]);
  });

  it('a cualquier profundidad: el panel, sus filas y la baldosa de cada fila', async () => {
    const { store, servible } = await puerta();
    const encontradas = store.rememberTree({
      paneles: [{ filas: [{ izquierda: { media: foto(11) } }, { derecha: { media: foto(12) } }] }],
      pie: { anididado: { otra: foto(13) } },
    });
    expect(encontradas).toBe(3);
    for (const id of [11, 12, 13]) expect(await servible(id), `el id ${id} quedó fuera`).toBe(true);
  });

  it('la fila del mensaje: la adjunta, la chapa del remitente y la miniatura del eslabón', async () => {
    const { store, servible } = await puerta();
    // Las dos builder reales de la proyección, para que la prueba mida la forma que de verdad sale de `mapTdMessage`.
    const adjunta = messagePhotoMedia({ content: { _: 'messagePhoto', photo: { sizes: [
      { width: 90, height: 60, photo: { id: 21, size: 100 } }, { width: 320, height: 240, photo: { id: 22, size: 400 } }] } } });
    const chapa = chatPhotoMedia({ photo: { small: { id: 23 }, big: { id: 24 } } });
    expect(adjunta?.id).toBe(22);
    expect(chapa?.id).toBe(24);
    store.rememberTree({ id: '400/9', media: adjunta, senderPhoto: chapa, preview: { title: 'Un eslabón', site: 'x', description: '', photo: foto(25) } });
    for (const id of [22, 23, 24, 25]) expect(await servible(id), `la fila dejó fuera el ${id}`).toBe(true);
  });

  it('un `File` crudo de TDLib no es multimedia: le falta la clase, el mime y el nombre', async () => {
    const { store, servible } = await puerta();
    store.rememberTree({ file: { id: 31, size: 900, local: { is_downloading_completed: false } }, otra: { _: 'photoSize', photo: { id: 32, size: 10 } } });
    for (const id of [31, 32]) expect(await servible(id), `el borde dio de alta un archivo que ninguna vista anunció`).toBe(false);
  });

  it('un sticker animado entra con el techo que anunció la proyección', async () => {
    const { store } = await puerta();
    const tgs = stickerMedia({ format: { _: 'stickerFormatTgs' }, emoji: '🐙', sticker: { id: 41, size: 900 }, thumbnail: { sizes: [{ width: 100, height: 100, photo: { id: 42, size: 90 } }] } });
    expect(tgs?.kind).toBe('sticker');
    store.rememberTree({ pack: { stickers: [{ media: tgs }] } });
    expect(store.docInfo(41)).toMatchObject({ limit: WEB_STICKER_LIMIT });
    expect(store.docInfo(42), 'la miniatura estática no es un documento').toBeUndefined();
  });

  it('la foto se lleva su miniatura y sus tallas, y el borde no baja por claves que la interfaz no lee', async () => {
    const { store, servible } = await puerta();
    store.rememberTree({ hoja: { media: foto(51, { thumbnail: foto(52), variants: [{ id: 53, width: 90, height: 60, size: 100 }], inventada: foto(54) }) } });
    for (const id of [51, 52, 53]) expect(await servible(id), `el ${id} debía viajar con su original`).toBe(true);
    expect(await servible(54), 'una clave que `WebMedia` no declara no autoriza nada').toBe(false);
  });

  it('el techo de identificadores sigue siendo el de Android y lo anunciado conserva lease', async () => {
    const { store, servible } = await puerta();
    store.rememberTree({ lote: Array.from({ length: 4001 }, (_, index) => ({ media: foto(index + 100) })) });
    // La pila sale por el final, así que el cuatro mil uno entra el primero y es el primero que expulsa el techo.
    expect((store as unknown as { allowed: Set<number> }).allowed.has(4100)).toBe(false);
    expect(await servible(4100), 'el id expulsado sigue anunciado por esta publicación').toBe(true);
    expect(await servible(100), 'el último en entrar es el que queda').toBe(true);
    expect(await servible(101)).toBe(true);
  });

  it('el recorrido se corta en veinte mil nodos y no vuelve sobre uno ya caminado', async () => {
    const { store, servible } = await puerta();
    const grande: Record<string, unknown> = { items: Array.from({ length: 30_000 }, (_, index) => (index === 0 || index === 29_999 ? { media: foto(index === 0 ? 61 : 62) } : { relleno: index })) };
    expect(store.rememberTree(grande)).toBe(1);
    expect(await servible(62), 'el último entra antes: la pila sale por el final').toBe(true);
    expect(await servible(61), 'el primero se queda fuera del techo').toBe(false);
    const ciclico: Record<string, unknown> = { media: foto(63) };
    ciclico.self = ciclico;
    expect(store.rememberTree(ciclico), 'un ciclo no dispara el recorrido').toBe(1);
  });

  it('el borde no duplica un id que la proyección ya había dado de alta', async () => {
    const { store, servible, llamadas } = await puerta();
    store.remember(foto(71));
    expect(store.rememberTree({ hoja: { media: foto(71), otra: foto(72) } })).toBe(2);
    expect(await servible(71)).toBe(true);
    expect(await servible(72)).toBe(true);
    expect(llamadas.mock.calls.length).toBeGreaterThan(0);
  });
});

describe('el espejo, medido contra el puente', () => {
  it('el registro de Android incluye el helper de avatares y la web conserva sus cuatro bordes', () => {
    const llamadas = (fuente: string) => (fuente.match(/(?:media|store)\.register\(/g) ?? []).length;
    expect(llamadas(java('NativeSnapshot.java'))).toBe(20);
    expect(llamadas(java('AvatarPhoto.java'))).toBe(1);
    expect(llamadas(java('NativeBridge.java'))).toBe(6);
    expect(llamadas(java('ConversationAdapter.java'))).toBe(1);
    expect(llamadas(java('NativeMediaStore.java')), 'la definición no es una llamada').toBe(0);
    expect(llamadas(java('NativeSnapshot.java')) + llamadas(java('AvatarPhoto.java')) + llamadas(java('NativeBridge.java')) + llamadas(java('ConversationAdapter.java'))).toBe(28);
    // La web registra una vez por respuesta, y esa vez cubre las proyecciones que el puente recorre a mano.
    expect(cuenta(mapa, 'this.images().remember('), 'los cuatro sitios que ya estaban siguen ahí').toBe(4);
  });

  it('la forma que pide el borde es la que escribe `NativeMediaStore.register`', () => {
    expect(java('NativeMediaStore.java')).toContain('synchronized JSONObject register(TdApi.File original,String mime,String kind,String name)throws Exception{');
    expect(java('NativeMediaStore.java')).toContain('while(known.size()>4000)');
    expect(imagenes).toContain("const MEDIA_KINDS = new Set(['image', 'video', 'audio', 'file', 'sticker']);");
    expect(imagenes).toContain("return Number.isInteger(node.id) && Number(node.id) > 0 && typeof node.mime === 'string' && typeof node.name === 'string'");
    expect(imagenes).toContain('const TREE_NODES = 20_000;');
  });
});

describe('el borde está donde sale la respuesta', () => {
  const rutasFilas = filas(rutas);
  const mapaFilas = filas(mapa);

  it('la puerta del rpc registra antes de serializar', () => {
    linea(rutasFilas, 374, 'const value = await handleRpc(session, method, params);');
    linea(rutasFilas, 378, 'session.publishMedia(value);');
    expect(linea(rutasFilas, 379, 'return JSON.parse(rpcBody(id, value));'), 'se responde lo que se registró, no una segunda lectura').not.toContain('handleRpc');
  });

  it('la sesión expone el registro y el fotograma del SSE pasa por él', () => {
    const borde = linea(mapaFilas, 649, 'publishMedia(value: unknown): void {');
    expect(borde).toContain('NativeMediaStore.java:56');
    expect(borde).toContain('advertiseReadyIds');
    const fotograma = linea(mapaFilas, 652, 'this.images().rememberTree(state);');
    expect(fotograma, 'el fotograma se recorre entero, con su chapa y su bloque rico').not.toContain('for (const chat of state.chats)');
    expect(fotograma).toContain('mediaReady: this.images().readyIds()');
  });

  it('las cuatro llamadas que ya estaban siguen cubriendo lo que sale por otra vía', () => {
    linea(mapaFilas, 659, 'this.images().remember(message.media);');
    expect(linea(mapaFilas, 660, 'this.images().remember(message.preview?.photo);')).toContain('NativeSnapshot.java:464');
    linea(mapaFilas, 2173, 'this.rememberMedia(row);');
    linea(mapaFilas, 2293, 'publishImages: items => { for (const item of items) this.images().remember(item); },');
  });

  it('ninguna respuesta sale por un borde que no registre', () => {
    expect(cuenta(rutas, 'await handleRpc(session, method, params)'), 'la única llamada al despacho va seguida del registro').toBe(1);
    expect(cuenta(rutas, 'session.publishMedia(value);'), 'el registro, una vez').toBe(1);
  });
});

describe('ronda VI · la documentación, medida contra el archivo que describe', () => {
  it('la torre cede el turno a la ronda que acaba de subir', () => {
    expect(torre).toContain('Antes de VII, el bloque más reciente sube al gateway el registro de archivos en el borde de la respuesta (ronda VI).');
    expect(torre).toContain('Antes de VI, el bloque más reciente sube al gateway la proyección con la que Android serializa los impulsos (ronda V).');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(valid).toContain('### Ronda VI web · la lista blanca se llena en la puerta, no en la proyección · 28 de noviembre de 2026');
  });

  it('la ficha de la ronda está donde se lee, sin duplicado y en su orden', () => {
    expect(cuenta(valid, '### Ronda VI web ·'), 'la ficha de la ronda').toBe(1);
    expect(valid.indexOf('### Ronda V web')).toBeLessThan(valid.indexOf('### Ronda VI web'));
    expect(cuenta(valid, '### Despliegue de la ronda VI ·'), 'la ficha del viaje').toBeLessThanOrEqual(1);
  });

  it('la ficha de la ronda trae sus medidas y su frase de cuenta real', () => {
    const bloque = valid.split('### Ronda VI web ·')[1]?.split('\n### ')[0] ?? '';
    for (const aguja of ['**20_000**'.replace('_', ''), 'rondaVI.test.ts', 'Nada contra una cuenta real', '`senderPhoto`', '`allowed`', 'RPC=354']) {
      expect(bloque, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    expect(bloque).toContain(numero(2_455));
    expect(bloque).toContain(numero(151_580));
  });

  it('la línea del portón que copia la torre es la que el portón imprime', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../../../scripts/check-web-parity.mjs', import.meta.url))], { encoding: 'utf8' });
    const [linea] = salida.split('\n').filter(l => l.startsWith('Paridad web:'));
    // La ronda VI no añadió ni un nombre ni una llamada: cerró una fuga dentro de los brazos que ya existían.
    expect(linea).toContain('RPC=363, navegador=26, sesión=2, host-null=5, invocados-literales=329, pendientes=13, nombrados-sin-brazo=14');
    expect(linea).toContain('835 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // FK: el `getSupergroup` de la guarda del foro. La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    expect(torre).toContain('**804 llamadas en 40 archivos (448 tipos, 278 verbos de 1076)**');
  });
});
