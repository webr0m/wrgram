import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WebImageStore } from './web-images';
import { WebChatStore } from './web-store';
import { mapTdChat, mapTdMessage } from './tdlib';

/**
 * La ronda VIII cierra la deuda que la VII dejó escrita: «el corte de **20.000** nodos del recorrido, que deja fuera
 * lo que no cabe y no avisa». Medida sobre las proyecciones de verdad —`mapTdChat`/`mapTdMessage` alimentando
 * `WebChatStore` y su `project()`, el mismo fotograma que serializa `stateSnapshot`—, la cifra resultó inalcanzable:
 * el fotograma más grande que tiene sentido armar —mil chats, el doble de lo que una lista carga— camina **4.282**
 * nodos, la quinta parte del techo, porque el propio almacén se acota antes de esa escala (`MAX = 500` conversaciones
 * por lista en `tdlib.ts:1783`, `WINDOW_LIMIT = 300` mensajes en `web-store.ts:12`, y al corte le harían falta
 * **6.263** filas de lista para empezar a decidir). Lo que sí desborda a mil chats es la ventana de los **4.000**
 * identificadores de `allowed`, que es el techo del puente (`NativeMediaStore.java:58`) y que desde VII desaloja por
 * uso. El comentario de `TREE_NODES` prometía otra cosa —«una página de 200 chats … ronda los tres millar», escrito
 * en la VI sin medir—: doscientas filas de chat son seiscientos nodos. Estas pruebas dejan la cifra en su sitio y
 * vigilan quién paga el desalojo dentro de un fotograma.
 */

const lectura = (relativa: string) => readFileSync(fileURLToPath(new URL(relativa, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const imagenes = lectura('./web-images.ts');
const rutas = lectura('./routes.ts');
const mapa = lectura('./tdlib.ts');
const bodega = lectura('./web-store.ts');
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
const techo = Number((/const TREE_NODES = ([\d_]+);/.exec(imagenes)?.[1] ?? '0').replace(/_/g, ''));

const mini = 'AAECAwQFBgcICQoLDA0ODw==';
const file = (id: number) => ({ _: 'file', id, size: 220_000, expected_size: 220_000, local: { is_downloading_completed: false } });
const ladder = (base: number, tallas: number[]) => tallas.map((s, i) => ({ type: i === 0 ? 'photoSizeTypeSmall' : 'photoSizeTypeBig', width: s, height: s, photo: file(base + i) }));
const thumb = (id: number) => ({ _: 'thumbnail', format: 'thumbnailFormatJpeg', width: 200, height: 200, file: file(id) });

/** Cada fila pide sus identificadores y ninguno se repite entre escenarios: el censo del fotograma sale exacto. */
let siguiente = 10_000;
let siguienteMensaje = 100_000;
const usuario = (k: number) => ({ _: 'user', id: String(900 + k), type: { _: 'userTypeRegular' }, first_name: `Ana ${k}`, last_name: '', username: `ana${k}`, is_contact: true });

function chatTd(i: number) {
  const id = String(200 + i);
  const base = siguiente; siguiente += 12;
  return {
    _: 'chat', id, type: { _: 'chatTypePrivate', user_id: String(900 + i) }, title: `Ana ${i}`,
    // Cuatro tallas en la foto del chat: eso es lo que la fila guarda luego en `variants`.
    photo: { _: 'chatPhotoInfo', sizes: ladder(base, [160, 320, 640, 1080]), minithumbnail: { data: mini } },
    permissions: { _: 'chatPermissions', can_send_basic_messages: true },
    positions: [{ _: 'chatPosition', list: { _: 'chatListMain' }, order: String(1e15 - i), is_pinned: false }],
    last_message: {
      _: 'message', id: String(70 + i), chat_id: id, date: 1_764_000_000 + i, is_outgoing: i % 3 === 0,
      sender_id: { _: 'messageSenderUser', user_id: String(900 + i) },
      content: i % 4 === 0
        ? { _: 'messagePhoto', photo: { _: 'photo', sizes: ladder(base + 4, [90, 320, 800]), minithumbnail: { data: mini } } }
        : { _: 'messageText', text: { _: 'formattedText', text: `Mensaje ${i}` } },
    },
    unread_count: i % 5, last_read_inbox_message_id: String(69 + i), last_read_outbox_message_id: '0',
  };
}

/** Ocho clases de contenido, las que la proyección distingue, para que la ventana no se parezca a un solo tipo. */
function mensajeTd(i: number) {
  const base = siguiente; siguiente += 10;
  const clase = i % 8;
  const content = clase === 0 ? { _: 'messageText', text: { _: 'formattedText', text: `Texto ${i}` } }
    : clase === 1 ? { _: 'messagePhoto', caption: { text: { text: 'Pie' } }, photo: { _: 'photo', sizes: ladder(base, [90, 320, 1280, 2560]), minithumbnail: { data: mini } } }
      : clase === 2 ? { _: 'messageDocument', document: { _: 'document', file_name: `informe-${i}.pdf`, mime_type: 'application/pdf', thumbnail: thumb(base), file: file(base + 1) } }
        : clase === 3 ? { _: 'messageVideo', video: { _: 'video', file_name: `clip-${i}.mp4`, mime_type: 'video/mp4', duration: 12, thumbnail: thumb(base), minithumbnail: { data: mini }, video: file(base + 1) } }
          : clase === 4 ? { _: 'messageSticker', sticker: { _: 'sticker', emoji: '🥳', set: { _: 'stickerSetNameAndId', id: '1', name: 'pack' }, width: 512, height: 512, format: { _: 'stickerFormatWebp' }, thumbnail: thumb(base), sticker: file(base + 1) } }
            : clase === 5 ? { _: 'messageAnimation', animation: { _: 'animation', file_name: `gif-${i}.gif`, mime_type: 'video/mp4', width: 480, height: 480, thumbnail: thumb(base), minithumbnail: { data: mini }, animation: file(base + 1) } }
              : clase === 6 ? { _: 'messagePoll', poll: { _: 'poll', type: { _: 'pollTypeRegular', is_anonymous: true }, question: '¿Cuál?', options: [0, 1].map(o => ({ text: { text: `Opción ${o}` }, voter_count: o, is_chosen: false, media: o === 0 ? { _: 'pollMediaPhoto', photo: { _: 'photo', sizes: ladder(base, [90, 320]) } } : { _: 'pollMediaEmpty' } })), total_voter_count: 3, is_closed: false, is_multiple_choice: false } }
                : { _: 'messageText', text: { _: 'formattedText', text: 'con enlace' }, web_page: { _: 'webPage', url: 'https://webrom.cc', title: 'Webrom', photo: { _: 'photo', sizes: ladder(base, [320, 640]), minithumbnail: { data: mini } }, thumbnail: thumb(base) } };
  return {
    _: 'message', id: String(siguienteMensaje++), chat_id: '200', date: 1_764_100_000 + i, is_outgoing: i % 3 === 0,
    sender_id: { _: 'messageSenderUser', user_id: String(900 + (i % 9)) }, content, is_pinned: false,
  };
}

/** El fotograma de verdad: la lista, la ventana activa y `project()` —el mismo objeto que sale por `stateSnapshot`. */
function fotograma(nChats: number, nMensajes: number) {
  const store = new WebChatStore();
  store.setSelf('900', 'Yo');
  store.replaceChats(Array.from({ length: nChats }, (_, i) => mapTdChat(chatTd(i) as never, 'me', {
    user: () => usuario(i), supergroup: () => undefined, basicGroup: () => undefined, secret: () => undefined, senderName: () => '', stories: () => 0,
  } as never)), null);
  store.setActive('200');
  store.replaceMessages('200', Array.from({ length: nMensajes }, (_, i) => mapTdMessage(mensajeTd(i) as never, 'me', '900', undefined, undefined, usuario(0) as never)), null);
  return store.project() as unknown as Record<string, unknown>;
}

const KINDS = new Set(['image', 'video', 'audio', 'file', 'sticker']);
const esMedia = (v: unknown): boolean => {
  if (typeof v !== 'object' || v === null) return false;
  const n = v as Record<string, any>;
  return Number.isInteger(n.id) && n.id > 0 && typeof n.mime === 'string' && typeof n.name === 'string' && typeof n.kind === 'string' && KINDS.has(n.kind);
};
/**
 * Espejo de `rememberTree` sin techo: cuántos nodos hay que caminar y qué ids pedibles trae el valor. La diferencia
 * entre lo que cuenta aquí y lo que registra el almacén es lo que se lleva por delante cada una de las dos puertas.
 */
function espejo(raiz: unknown) {
  const pila: unknown[] = [raiz];
  const vistos = new Set<object>();
  const ids = new Set<number>();
  let nodos = 0;
  let medias = 0;
  while (pila.length > 0) {
    const nodo = pila.pop();
    if (typeof nodo !== 'object' || nodo === null || vistos.has(nodo)) continue;
    vistos.add(nodo); nodos += 1;
    if (esMedia(nodo)) {
      const m = nodo as Record<string, any>;
      medias += 1;
      for (const item of [m, m.thumbnail, ...(m.variants ?? [])]) if (Number.isInteger(item?.id) && item.id > 0) ids.add(item.id);
      continue;
    }
    for (const hijo of Array.isArray(nodo) ? nodo : Object.values(nodo)) pila.push(hijo);
  }
  return { nodos, ids, medias };
}
const puerta = () => new WebImageStore('/tmp', async () => ({}));
const altaDe = (store: WebImageStore) => (store as unknown as { allowed: Set<number> }).allowed;
/** Todo identificador pedible que cuelga de una fila: la foto, sus tallas, la miniatura y lo que traiga al lado. */
const idsDe = (fila: Record<string, any>) => {
  const s = new Set<number>();
  const pila: unknown[] = [fila];
  const vistos = new Set<object>();
  while (pila.length > 0) {
    const nodo = pila.pop();
    if (typeof nodo !== 'object' || nodo === null || vistos.has(nodo)) continue;
    vistos.add(nodo);
    if (esMedia(nodo)) {
      const m = nodo as Record<string, any>;
      for (const item of [m, m.thumbnail, ...(m.variants ?? [])]) if (Number.isInteger(item?.id) && item.id > 0) s.add(item.id);
      continue;
    }
    for (const hijo of Array.isArray(nodo) ? nodo : Object.values(nodo)) pila.push(hijo);
  }
  return s;
};

/** Uno por escenario: montar mil chats cuesta, y las pruebas siguientes solo leen. */
const marco = (() => {
  const cache = new Map<string, { state: Record<string, unknown>; mide: ReturnType<typeof espejo>; alta: Set<number> }>();
  return (nChats: number, nMensajes: number) => {
    const clave = `${nChats}x${nMensajes}`;
    let vivo = cache.get(clave);
    if (!vivo) {
      siguiente = 10_000; siguienteMensaje = 100_000;
      const state = fotograma(nChats, nMensajes);
      const mide = espejo(state);
      const store = puerta();
      store.rememberTree(state);
      vivo = { state, mide, alta: altaDe(store) };
      cache.set(clave, vivo);
    }
    return vivo;
  };
})();

describe('el techo de nodos, medido sobre la proyección de verdad', () => {
  it('forzar la lista al doble de su tope camina la quinta parte del techo', () => {
    expect(techo, 'la cifra del archivo').toBe(20_000);
    const { mide } = marco(1_000, 300);
    expect(mide.nodos, `el fotograma de mil chats camina ${numero(mide.nodos)} nodos`).toBe(4_282);
    expect(mide.nodos * 4, 'y queda lejos del corte').toBeLessThan(techo);
  });

  it('el recorrido no deja ni un nodo multimedia sin registrar', () => {
    const { state, mide } = marco(1_000, 300);
    // `rememberTree` devuelve cuántos nodos con forma de archivo encontró: si el techo mordiera, faltarían.
    expect(puerta().rememberTree(state), `los ${numero(mide.medias)} nodos multimedia pasan`).toBe(mide.medias);
  });

  it('cuesta tres nodos y cuatro identificadores por fila de chat', () => {
    const corto = marco(500, 300).mide;
    const largo = marco(1_000, 300).mide;
    expect((largo.nodos - corto.nodos) / 500, 'nodos por fila de chat').toBe(3);
    expect((largo.ids.size - corto.ids.size) / 500, 'ids por fila: la foto del chat trae cuatro tallas').toBe(4);
  });

  it('cuesta cuatro nodos por mensaje y nueve del estado base', () => {
    const sinVentana = marco(500, 0).mide;
    const conVentana = marco(500, 300).mide;
    expect(sinVentana.nodos, 'quinientas filas y ventana vacía').toBe(1_509);
    const porMensaje = (conVentana.nodos - sinVentana.nodos) / 300;
    expect(porMensaje, 'nodos por mensaje de la ventana').toBeGreaterThan(4);
    expect(porMensaje).toBeLessThan(4.3);
    expect(marco(1, 0).mide.nodos - 3, 'el estado vacío no es cero: trae las colecciones').toBe(9);
  });

  it('el corte necesitaría seis mil doscientas filas, doce veces lo que una lista carga', () => {
    linea(filas(mapa), 1783, '    const MAX = 500;');
    linea(filas(bodega), 12, 'const WINDOW_LIMIT = 300;');
    const filasParaCortar = Math.floor((techo - 9 - 300 * 4) / 3);
    expect(filasParaCortar, `harían falta ${numero(filasParaCortar)} filas`).toBeGreaterThan(6_000);
    expect(filasParaCortar / 500, 'y la lista se corta en quinientas').toBeGreaterThan(12);
  });
});

describe('la puerta que sí desborda es la ventana de los 4.000', () => {
  it('con la lista en su tope de página, el fotograma cabe entero', () => {
    const { mide, alta } = marco(500, 300);
    expect(numero(mide.ids.size), 'los identificadores de quinientas filas y su ventana').toBe(numero(2_338));
    expect(mide.ids.size).toBeLessThan(4_000);
    expect([...mide.ids].filter(id => !alta.has(id)), 'ninguno se quedó fuera').toHaveLength(0);
  });

  it('a mil chats pierde identificadores sin que el recorrido se corte', () => {
    const { state, mide, alta } = marco(1_000, 300);
    const fuera = [...mide.ids].filter(id => !alta.has(id));
    expect(mide.nodos, 'el techo de nodos sigue lejos: no fue él').toBeLessThan(techo / 4);
    expect(alta.size, 'la ventana del puente, llena').toBe(4_000);
    expect(fuera.length, 'lo que no cabe son ids, no nodos').toBe(338);
    const deVentana = new Set<number>((state.messages as Record<string, any>[]).flatMap(fila => [...idsDe(fila)]));
    const deLista = new Set<number>((state.chats as Record<string, any>[]).flatMap(fila => [...idsDe(fila)]));
    expect(fuera.filter(id => deLista.has(id)), 'la lista de conversaciones no pierde ni un identificador').toHaveLength(0);
    expect(fuera.every(id => deVentana.has(id)), 'los 338 que caen son todos de la ventana de mensajes').toBe(true);
  });

  it('dentro del fotograma paga la cola visible de la ventana, no la lista de la barra', () => {
    const { state, alta } = marco(500, 300);
    const cola = [...alta];
    const lista = (state.chats as Record<string, any>[]).slice(0, 3).flatMap(fila => [...idsDe(fila)]);
    const ventana = (state.messages as Record<string, any>[]).slice(-30).flatMap(fila => [...idsDe(fila)]);
    const posiciones = (ids: number[]) => {
      const ix = ids.map(id => cola.indexOf(id)).filter(i => i >= 0);
      return [Math.min(...ix), Math.max(...ix)] as const;
    };
    const [inicioV, finV] = posiciones(ventana);
    const [inicioL, finL] = posiciones(lista);
    expect(finL, 'las tres primeras filas de la lista cierran la cola: son las últimas desalojadas').toBe(cola.length - 1);
    expect(inicioV, 'la cola de mensajes visible abre la cola de desalojo: es la primera víctima').toBe(0);
    expect(finV, 'los ids de la ventana visible van delante de toda la lista').toBeLessThan(inicioL / 2);
  });

  it('y VII manda: el orden solo desempata a quien nunca se pidió', async () => {
    const { state } = marco(500, 300);
    const store = puerta();
    store.rememberTree(state);
    const cabecera = [...altaDe(store)][0];
    for (let vuelta = 0; vuelta < 40; vuelta += 1) store.rememberTree(state);
    expect(altaDe(store).size, 're-caminar el mismo fotograma no engorda la lista').toBe(2_338);
    expect([...altaDe(store)][0], 'ni mueve a nadie: el recorrido es determinista y el desempate, estable').toBe(cabecera);
    // Servir ese de la cabecera lo pasa al final, que es lo que decide de verdad quién se queda.
    await store.read(cabecera).catch(() => undefined);
    expect([...altaDe(store)][0], 'un archivo pedido sobrevive, aunque naciera primero').not.toBe(cabecera);
    expect(altaDe(store)).toContain(cabecera);
  });
});

describe('las agujas de la ronda', () => {
  it('el comentario del techo dice la medida y no una suposición', () => {
    expect(imagenes, 'la cifra que la VI escribió sin medir ya no está').not.toContain('ronda los tres millar');
    expect(imagenes).toContain('4.282');
    expect(imagenes).toContain('la ventana de los 4.000 de `allowed`');
    // Cuatro renglones de comentario y ni uno más: `touch` sigue siendo la cola de acceso.
    for (const n of [38, 39, 40, 41]) expect(filas(imagenes)[n - 1], `el comentario oculta el renglón ${n}`).toMatch(/^ \* \S/);
    linea(filas(imagenes), 42, ' */');
    linea(filas(imagenes), 43, 'const TREE_NODES = 20_000;');
    linea(filas(imagenes), 406, 'private touch(id: number): boolean {');
  });

  it('las tres puertas siguen en el borde de publicación', () => {
    linea(filas(rutas), 378, 'session.publishMedia(value);');
    linea(filas(rutas), 408, "session.publishMedia(event?.type === 'state' ? event.state : payload);");
    expect(cuenta(rutas, 'session.publishMedia('), 'dos: el rpc y el flujo vivo').toBe(2);
    linea(filas(mapa), 652, 'this.images().rememberTree(state);');
    expect(imagenes).toContain('if (!this.touch(item.id)) this.allowed.add(item.id);');
  });

  it('la torre, el plan y la ficha hablan de la ronda VIII', () => {
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(torre).toContain('el techo de nodos queda medido e inalcanzable (ronda VIII)');
    expect(valid).toContain('### Ronda VIII web · el techo de los 20.000 nodos, medido sobre la proyección · 29 de noviembre de 2026');
    expect(valid).toContain(numero(4_282));
  });
});
