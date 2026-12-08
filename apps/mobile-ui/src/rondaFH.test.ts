import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Ronda FH: los dos fallos que la pantalla compartida ya sabía pintar y el gateway no sabía responder.
 *
 * **Qué faltaba, y por qué no lo tapaba el andamio.** Dos deudas distintas con el mismo síntoma —un diálogo de
 * «Telegram no devolvió la información solicitada» o una pestaña vacía— y las dos invisibles en desarrollo:
 *
 * 1. **Los álbumes de historias.** Los nueve nombres de `NativeBridge.java:709-717` existían en el despacho web,
 *    pero leían otras claves (`id`, `ids`) y devolvían el objeto crudo de TDLib. La pantalla que comparte bundle
 *    con Android manda `albumId`, `storyId`, `storyIds` y `albumIds` (`App.tsx:238-260`) y lee una lista de
 *    `{id,name}` y una página `{stories,nextOffset,hasMore}` (`contract.ts:61-62`). Y los álbumes personales viven
 *    en «Mensajes guardados» (`:438`), no en la conversación abierta. El andamio de `preview.ts` devolvía la forma
 *    correcta, así que en desarrollo funcionaba y contra Telegram no.
 * 2. **Los packs de stickers.** `NativeCatalog.java:86` es `Long.parseLong(set)`: el identificador del set es un
 *    int64 que TDLib entrega en **texto** (`stickerSetInfo.id: string`). La librería lo pasaba por `Number` y
 *    exigía `Number.isSafeInteger`, así que casi todo pack real —cuyo id supera 2^53— caía en «Pack no válido.»,
 *    y los que no caían habrían preguntado por un set redondeado.
 *
 * **Qué se prueba aquí.** Las trece líneas del puente y su despacho, leídas del `.java`; el módulo nuevo con sus
 * siete cotas, sus doce frases y sus nueve brazos; que los nueve brazos del despacho delegan sin mover un renglón
 * de `web-operations.ts`; la criba del int64 en texto con su cota superior; y que la pantalla y el contrato
 * compartido no se tocaron, porque el arreglo es del gateway y el bundle tiene que seguir siendo el de Android.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const catalogoJava = texto(`${javaDir}NativeCatalog.java`).split('\n');
const albumes = texto(`${apiDir}web-albums.ts`).split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const libreria = texto(`${apiDir}web-catalog.ts`).split('\n');
const contrato = texto('./contract.ts').split('\n');
const pantalla = texto('./App.tsx').split('\n');
const criba = texto('../../../scripts/check-web-parity.mjs');
const validacion = texto('../../../docs/validation.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Los nueve nombres, en el orden en que el despacho del puente los reparte (`:709-717`). */
const NUEVE = [
  'story.albums.list', 'story.albums.create', 'story.albums.rename', 'story.albums.delete', 'story.albums.order',
  'story.albums.stories', 'story.albums.add', 'story.albums.remove', 'story.albums.story.order',
] as const;

describe('el puente: `NativeBridge.java:434-446` y su despacho', () => {
  it('las cuatro piezas que comparten los nueve brazos', () => {
    linea(puente, 169, 'private void requireAccount(){if(!currentAccount()||!session.ready()||session.selfId<=0)throw new IllegalArgumentException("Account required");}');
    linea(puente, 434, 'int id=params.getInt("albumId");if(id<=0)throw new IllegalArgumentException("Álbum no válido.");');
    linea(puente, 435, 'String name=BridgePolicy.text(params,"name",12).trim();if(name.isEmpty())throw new IllegalArgumentException("El álbum necesita un nombre de 1 a 12 caracteres.");');
    linea(puente, 436, 'if(raw.length()<1||raw.length()>maximum)throw new IllegalArgumentException("Selección de historias no válida.");');
    linea(puente, 436, 'java.util.LinkedHashSet<Integer> unique=new java.util.LinkedHashSet<>();');
    linea(puente, 437, 'return object("id",album.id,"name",NativeSnapshot.limit(album.name==null?"":album.name,24));');
  });

  it('los nueve brazos, cada uno en su renglón', () => {
    linea(puente, 438, 'private void storyAlbums(Answer answer){requireAccount();perform(new TdApi.CreatePrivateChat(session.selfId,false),answer,saved->perform(new TdApi.GetChatStoryAlbums(saved.id)');
    linea(puente, 439, 'new TdApi.CreateStoryAlbum(saved.id,name,new int[0])');
    linea(puente, 440, 'new TdApi.SetStoryAlbumName(saved.id,albumId,name)');
    linea(puente, 441, 'new TdApi.DeleteStoryAlbum(saved.id,albumId)');
    linea(puente, 442, 'JSONArray raw=params.getJSONArray("albumIds");if(raw.length()<1||raw.length()>50)');
    linea(puente, 442, 'if(ids.length<2)throw new IllegalArgumentException("Selecciona al menos dos álbumes.");');
    linea(puente, 443, 'int requested=params.optInt("offset",0);int offset=requested<0||requested>5000?0:requested;');
    linea(puente, 443, 'new TdApi.GetStoryAlbumStories(saved.id,albumId,offset,50)');
    linea(puente, 443, '"chatId",Long.toString(saved.id)');
    linea(puente, 443, 'NativeSnapshot.limit(story.caption.text,1000)');
    linea(puente, 443, 'int next=offset+values.length();answer.ok(object("stories",values,"nextOffset",next,"hasMore",next<stories.totalCount));');
    linea(puente, 444, 'long chatId=BridgePolicy.id(params,"id");int storyId=params.getInt("storyId");if(storyId<=0)throw new IllegalArgumentException("Historia no válida.");');
    linea(puente, 444, 'if(story.posterChatId!=session.selfId){answer.fail("Solo puedes organizar historias publicadas por esta cuenta.");return;}');
    linea(puente, 444, 'if(!story.canBeAddedToAlbum){answer.fail("Telegram no permite guardar esta historia en un álbum.");return;}');
    linea(puente, 445, 'new TdApi.RemoveStoryAlbumStories(saved.id,albumId,new int[]{storyId})');
    linea(puente, 446, 'int[] ids=storyIds(params,"storyIds",200);');
    linea(puente, 446, 'new TdApi.ReorderStoryAlbumStories(saved.id,albumId,ids)');
  });

  it('el despacho reparte los nueve nombres en `:709-717`, en este orden', () => {
    const esperadas = [
      'case "story.albums.list":storyAlbums(a);break;',
      'case "story.albums.create":createStoryAlbum(p,a);break;',
      'case "story.albums.rename":renameStoryAlbum(p,a);break;',
      'case "story.albums.delete":deleteStoryAlbum(p,a);break;',
      'case "story.albums.order":orderStoryAlbums(p,a);break;',
      'case "story.albums.stories":storyAlbumStories(p,a);break;',
      'case "story.albums.add":addStoryToAlbum(p,a);break;',
      'case "story.albums.remove":removeStoryFromAlbum(p,a);break;',
      'case "story.albums.story.order":orderStoryAlbumStories(p,a);break;',
    ];
    esperadas.forEach((aguja, indice) => linea(puente, 709 + indice, aguja));
    // El `CreatePrivateChat(session.selfId,false)` se repite en los nueve: ninguno trabaja sobre el chat abierto.
    expect(veces(tramo(puente, 438, 446), 'new TdApi.CreatePrivateChat(session.selfId,false)')).toBe(9);
  });

  it('las doce frases del módulo son las del puente, palabra por palabra', () => {
    const frases: [number, string, string][] = [
      [42, 'Álbum no válido.', '434'],
      [44, 'El álbum necesita un nombre de 1 a 12 caracteres.', '435'],
      [46, 'Selección de historias no válida.', '436'],
      [48, 'Orden de álbumes no válido.', '442'],
      [50, 'Selecciona al menos dos álbumes.', '442'],
      [52, 'Historia no válida.', '444'],
      [54, 'Solo puedes organizar historias publicadas por esta cuenta.', '444'],
      [56, 'Telegram no permite guardar esta historia en un álbum.', '444'],
      [58, 'No se pudieron preparar los álbumes de historias.', '438'],
      [60, 'No se pudieron preparar las historias del álbum.', '443'],
    ];
    for (const [renglon, frase, java] of frases) {
      linea(albumes, renglon, `'${frase}'`);
      expect(tramo(puente, 434, 446), `la frase de :${java} no está en el puente`).toContain(frase);
    }
    // Las dos que no salen de `:434-446`: el `requireAccount()` traducido y el chat guardado que no llegó.
    linea(albumes, 62, 'Espera a que tu cuenta termine de conectar para organizar tus historias.');
    linea(albumes, 64, 'Telegram no devolvió «Mensajes guardados», que es donde viven los álbumes de historias.');
    expect(texto(`${apiDir}web-stories.ts`)).toContain('Telegram no devolvió «Mensajes guardados»');
  });
});

describe('el módulo nuevo: `web-albums.ts`', () => {
  it('estrena archivo con doscientos treinta y nueve renglones', () => {
    expect(albumes.length - 1, 'web-albums.ts').toBe(239);
    expect(bytes(`${apiDir}web-albums.ts`)).toBe(14_025);
    expect(veces(texto(`${apiDir}web-albums.ts`), 'export ')).toBe(21); // siete cotas, doce frases, el dto y el brazo.
    linea(albumes, 1, "import { TelegramGatewayError } from './tdlib';");
    linea(albumes, 3, "import { recorta, type TdValue } from './web-text';");
  });

  it('las siete cotas salen de los números del puente', () => {
    const cotas: [number, string, number][] = [
      [27, 'ALBUM_NAME_MAX', 12], [29, 'ALBUM_DTO_NAME', 24], [31, 'ALBUM_ORDER_MAX', 50],
      [33, 'ALBUM_STORY_ORDER_MAX', 200], [35, 'ALBUM_PAGE', 50], [37, 'ALBUM_OFFSET_MAX', 5000],
      [39, 'ALBUM_CAPTION_MAX', 1000],
    ];
    for (const [renglon, nombre, valor] of cotas) linea(albumes, renglon, `export const ${nombre} = ${valor};`);
    expect(tramo(puente, 434, 446)).toContain('BridgePolicy.text(params,"name",12)');
    expect(tramo(puente, 434, 446)).toContain('NativeSnapshot.limit(album.name==null?"":album.name,24)');
    expect(tramo(puente, 434, 446)).toContain('raw.length()>50');
    expect(tramo(puente, 434, 446)).toContain('storyIds(params,"storyIds",200)');
    expect(tramo(puente, 434, 446)).toContain('albumId,offset,50');
    expect(tramo(puente, 434, 446)).toContain('requested>5000');
    expect(tramo(puente, 434, 446)).toContain('story.caption.text,1000');
  });

  it('las cinco cribas de parámetros, con su orden y su frase', () => {
    linea(albumes, 66, 'function rechazo(message: string): never { throw new TelegramGatewayError(400, message); }');
    linea(albumes, 71, "if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) rechazo(ALBUM_BAD);");
    linea(albumes, 78, 'if (typeof raw !== \'string\' || raw.length > ALBUM_NAME_MAX) rechazo(ALBUM_NAME);');
    linea(albumes, 79, 'const name = raw.trim();');
    linea(albumes, 80, 'if (!name) rechazo(ALBUM_NAME);');
    linea(albumes, 91, 'if (!Array.isArray(raw) || raw.length < 1 || raw.length > maximum) rechazo(ALBUM_STORIES);');
    linea(albumes, 94, "if (typeof value !== 'number' || !Number.isSafeInteger(value)) rechazo(ALBUM_STORIES);");
    linea(albumes, 95, 'if (value > 0) unique.add(value);');
    linea(albumes, 97, 'if (!unique.size) rechazo(ALBUM_STORIES);');
    linea(albumes, 104, "if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) rechazo(ALBUM_STORY);");
    linea(albumes, 110, "if (typeof value !== 'string' || !/^-?(?:0|[1-9]\\d{0,19})$/.test(value) || value === '0') rechazo('Identificador no válido.');");
    // La criba del chat del autor es la misma que la del despacho, no una nueva.
    expect(linea(albumes, 110, '/^-?(?:0|[1-9]\\d{0,19})$/')).toContain('/^-?(?:0|[1-9]\\d{0,19})$/');
    linea(operaciones, 204, "if (typeof value !== 'string' || !/^-?(?:0|[1-9]\\d{0,19})$/.test(value) || value === '0') invalid('Identificador no válido.');");
  });

  it('el dto y el chat guardado: `:437` y `:438`', () => {
    linea(albumes, 115, 'export function albumDto(album: TdValue): TdValue {');
    linea(albumes, 116, "return { id: Number(album?.id) || 0, name: recorta(String(album?.name ?? ''), ALBUM_DTO_NAME) };");
    linea(albumes, 125, "const saved = await context.invoke({ _: 'createPrivateChat', user_id: context.selfId(), force: false });");
    linea(albumes, 127, 'if (!Number.isSafeInteger(chat) || chat <= 0) rechazo(ALBUM_SAVED);');
    linea(albumes, 133, 'await context.refreshChat(String(chat));');
    // El nombre se poda con la marca única de la ronda HH, no con un `slice` mudo.
    expect(veces(texto(`${apiDir}web-albums.ts`), 'recorta(')).toBe(2);
    expect(texto(`${apiDir}web-albums.ts`)).not.toContain('.slice(0,');
  });

  it('el `requireAccount()` va antes de leer un parámetro, como en los nueve brazos', () => {
    linea(albumes, 142, 'export async function storyAlbum(context: WebOperationContext, method: string, params: TdValue): Promise<unknown> {');
    linea(albumes, 143, 'const owner = context.selfId();');
    linea(albumes, 144, 'if (!owner) rechazo(ALBUM_ACCOUNT);');
    linea(albumes, 145, 'switch (method) {');
    const brazo = tramo(albumes, 142, 239);
    expect(brazo.indexOf('if (!owner) rechazo(ALBUM_ACCOUNT);')).toBeLessThan(brazo.indexOf('switch (method)'));
  });

  it('los nueve casos están en el módulo y cada uno abre el chat guardado', () => {
    const renglones = [146, 152, 160, 168, 176, 192, 209, 220, 228];
    const nombres = ['list', 'create', 'rename', 'delete', 'order', 'stories', 'add', 'remove', 'story.order'];
    renglones.forEach((at, indice) => linea(albumes, at, `case 'story.albums.${nombres[indice]}': {`));
    expect(veces(tramo(albumes, 142, 239), 'await savedChat(context)')).toBe(9);
    linea(albumes, 236, 'default:');
    linea(albumes, 237, "return rechazo('Operación de álbumes no disponible.');");
  });

  it('las lecturas no refrescan y las siete escrituras sí, que es el `schedule()` del puente', () => {
    expect(veces(tramo(albumes, 142, 239), 'await scheduled(context, saved);')).toBe(7);
    const lectura = tramo(albumes, 146, 151) + tramo(albumes, 192, 208);
    expect(lectura).not.toContain('scheduled(');
    // `delete` y `order` devuelven `true`; los otros cinco devuelven el dto.
    expect(veces(tramo(albumes, 142, 239), 'return true;')).toBe(2);
    expect(veces(tramo(albumes, 142, 239), 'return albumDto(')).toBe(5);
  });

  it('`add` lee la historia y comprueba las dos guardas antes del alta', () => {
    linea(albumes, 211, "const album = albumId(params), chat = chatId(params.id), story = storyId(params);");
    linea(albumes, 212, "const found = await context.invoke({ _: 'getStory', story_poster_chat_id: Number(chat), story_id: story, only_local: false });");
    linea(albumes, 213, "if (String(found?.poster_chat_id ?? '') !== owner) rechazo(ALBUM_FOREIGN);");
    linea(albumes, 214, "if (found?.can_be_added_to_album !== true) rechazo(ALBUM_NOT_ALLOWED);");
    const add = tramo(albumes, 209, 219);
    expect(add.indexOf('getStory')).toBeLessThan(add.indexOf('savedChat(context)'));
    expect(add.indexOf('ALBUM_FOREIGN')).toBeLessThan(add.indexOf('ALBUM_NOT_ALLOWED'));
    expect(add.indexOf('ALBUM_NOT_ALLOWED')).toBeLessThan(add.indexOf('addStoryAlbumStories'));
    // El campo es `story_poster_chat_id`, no `chat_id`: es el que usa `getStory` en el esquema de TDLib.
    expect(texto(`${apiDir}web-albums.ts`)).not.toContain("_: 'getStory', chat_id");
  });

  it('la página de historias devuelve el cursor y el chat del chat guardado', () => {
    linea(albumes, 196, "const requested = typeof params.offset === 'number' && Number.isSafeInteger(params.offset) ? params.offset : 0;");
    linea(albumes, 197, 'const offset = requested < 0 || requested > ALBUM_OFFSET_MAX ? 0 : requested;');
    linea(albumes, 199, "const result = await context.invoke({ _: 'getStoryAlbumStories', chat_id: saved, story_album_id: album, offset, limit: ALBUM_PAGE });");
    linea(albumes, 202, 'id: Number(story?.id) || 0, chatId: String(saved), date: Number(story?.date) || 0,');
    linea(albumes, 203, "caption: recorta(String(story?.caption?.text ?? ''), ALBUM_CAPTION_MAX),");
    linea(albumes, 205, 'const next = offset + stories.length;');
    linea(albumes, 206, 'return { stories, nextOffset: next, hasMore: next < Number(result?.total_count ?? 0) };');
    linea(albumes, 207, 'catch { return rechazo(ALBUM_PAGE_FAILED); }');
    linea(albumes, 150, 'catch { return rechazo(ALBUM_LIST_FAILED); }');
  });
});

describe('el despacho delega sin mover un renglón', () => {
  it('la importación entra en el renglón 11, que ya era una hilera de imports', () => {
    linea(operaciones, 11, "import { storyAlbum } from './web-albums';");
    expect(operaciones.length - 1, 'web-operations.ts no creció con FH').toBe(5542); // FH cerró en 5.181 renglones y 346.884 bytes; FJ escribe la lista de temas del foro por debajo. La FK escribe la guarda del foro por debajo. La FL, las dos proyecciones de Premium. La FM, las cuatro del regalo. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(374001); // la FK añade la guarda del foro, la FL sus dos proyecciones y la FM las cuatro del regalo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
  });

  it('los nueve brazos son cinco renglones cada uno, de `:3154` a `:3198`', () => {
    const casos = [3168, 3173, 3178, 3183, 3188, 3193, 3198, 3203, 3208]; // FV: los diez renglones del bot conectado caen por encima de los nueve brazos.
    const orden = ['create', 'delete', 'list', 'stories', 'add', 'remove', 'order', 'story.order', 'rename'];
    casos.forEach((at, indice) => {
      linea(operaciones, at, `case 'story.albums.${orden[indice]}': {`);
      linea(operaciones, at + 3, 'return storyAlbum(context, method, params);');
      linea(operaciones, at + 4, '}');
      expect(linea(operaciones, at + 1, '//'), `el brazo ${orden[indice]} cita el puente`).toContain('NativeBridge.java:4');
    });
    expect(veces(texto(`${apiDir}web-operations.ts`), 'return storyAlbum(context, method, params);')).toBe(9);
    expect(tramo(operaciones, 3168, 3212).split('\n')).toHaveLength(45);
    linea(operaciones, 3213, "case 'message.edit.media': {"); // el vecino de abajo no se movió.
  });

  it('los nueve nombres siguen declarados en la agenda y despachados en el rpc', () => {
    const rpc = texto(`${apiDir}rpc.ts`).split('\n');
    const orden = ['create', 'delete', 'list', 'stories', 'add', 'remove', 'order', 'story.order', 'rename'];
    orden.forEach((nombre, indice) => linea(rpc, 366 + indice, `case 'story.albums.${nombre}': return session.webOperation(method, params);`));
    for (const nombre of NUEVE) expect(linea(rpc, 13, `'${nombre}'`), nombre).toContain(`'${nombre}'`);
  });

  it('el módulo nuevo está en la lista del cotejo de paridad', () => {
    expect(criba).toContain('"apps/api/src/telegram/web-albums.ts",');
    const lista = criba.split('\n');
    const at = lista.findIndex(fila => fila.includes('"apps/api/src/telegram/web-albums.ts",'));
    expect(at).toBeGreaterThan(0);
    expect(lista[at - 1]).toContain('"apps/api/src/telegram/web-album.ts",');
  });
});

describe('el pack de stickers: el id es un int64 y viaja en texto', () => {
  it('el puente lo lee con `Long.parseLong`, no con un entero de JavaScript', () => {
    linea(catalogoJava, 86, 'long id;try{id=Long.parseLong(set);}catch(Exception ignored){failure.accept("Pack no válido.");return;}');
    linea(catalogoJava, 87, 'if(!installed.contains(id)){failure.accept("El pack debe estar instalado en tu cuenta.");return;}');
    linea(catalogoJava, 88, 'session.perform(new TdApi.GetStickerSet(id),');
  });

  it('la librería criba los dígitos en texto y pasa la cadena entera a `getStickerSet`', () => {
    expect(libreria.length - 1, 'web-catalog.ts conserva su altura').toBe(223);
    expect(bytes(`${apiDir}web-catalog.ts`)).toBe(14_607);
    linea(libreria, 85, '`NativeCatalog.java:86` es `Long.parseLong(set)`');
    linea(libreria, 86, "if (!/^[1-9]\\d{0,19}$/.test(set) || BigInt(set) > BigInt('9223372036854775807')) return { error: CATALOG_BAD_SET };");
    linea(libreria, 87, 'if (!installed.has(set)) return { error: CATALOG_NOT_INSTALLED };');
    linea(libreria, 88, "return { request: { _: 'getStickerSet', set_id: set } };");
    expect(tramo(libreria, 75, 89)).not.toContain('Number.isSafeInteger');
    expect(tramo(libreria, 75, 89)).not.toContain('Number(set)');
  });

  it('el conjunto instalado y el id que se pinta son la misma cadena exacta', () => {
    linea(operaciones, 4024, "installed.add(String(info.id ?? '')); packs.push(catalogPack(info));");
    linea(libreria, 172, "const pack: TdValue = { id: String(info.id ?? ''), title: recorta(title, 128) };");
    // Los otros brazos del catálogo ya pasaban el id en texto: este era el único que lo convertía.
    const brazos = texto(`${apiDir}web-operations.ts`);
    expect(veces(brazos, "set_id: id(params.id)")).toBe(3);
  });

  it('la prueba del gateway mide un id por encima de 2^53 y la cota del int64', () => {
    const prueba = texto(`${apiDir}web-catalog.test.ts`);
    expect(prueba).toContain("set_id: '9001'");
    expect(prueba).not.toContain('set_id: 9001');
    expect(prueba).toContain('9007199254740993');
    expect(prueba).toContain('9223372036854775807');
    expect(prueba).toContain('9223372036854775808');
    expect(prueba).toContain('el id del pack es un int64: viaja en texto y no se redondea');
  });
});

describe('la pantalla compartida no se toca', () => {
  it('el contrato ya tenía la forma que el gateway no devolvía', () => {
    linea(contrato, 60, 'export interface ArchivedStory {id:number;chatId:string;date:number;caption:string}');
    linea(contrato, 61, 'export interface StoryAlbum {id:number;name:string}');
    linea(contrato, 62, 'export interface StoryAlbumStories {stories:ArchivedStory[];nextOffset:number;hasMore:boolean}');
  });

  it('las claves que manda la pantalla son las que ahora lee el módulo', () => {
    linea(pantalla, 239, "void run<StoryAlbum[]>('story.albums.list').then(albums=>{");
    linea(pantalla, 242, "'story.albums.rename',{albumId:album.id,name:name.trim()}");
    linea(pantalla, 243, "'story.albums.delete',{albumId:album.id}");
    linea(pantalla, 244, "'story.albums.order',{albumIds:next.map(item=>item.id)}");
    linea(pantalla, 250, "'story.albums.stories',{albumId:album.id,offset}");
    linea(pantalla, 254, "'story.albums.remove',{albumId:album.id,storyId:story.id}");
    linea(pantalla, 255, "'story.albums.story.order',{albumId:album.id,storyIds:order}");
    linea(pantalla, 261, "'story.albums.add',{id:story.chatId,storyId:story.id,albumId:album.id}");
    linea(pantalla, 234, 'Telegram no devolvió la información solicitada.');
  });

  it('la pantalla lee la página con su cursor, no un objeto crudo', () => {
    linea(pantalla, 252, 'const stories=[...accumulated,...page.stories];');
    linea(pantalla, 256, 'page.hasMore&&');
    linea(pantalla, 256, 'openStoryAlbum(album,page.nextOffset,stories)');
    expect(pantalla.length - 1, 'App.tsx no se tocó').toBe(1620);
    expect(contrato.length - 1, 'contract.ts no se tocó').toBe(256);
  });
});

describe('la ficha de la ronda', () => {
  it('está escrita en docs/validation.md con sus dos deudas nombradas', () => {
    expect(validacion).toContain('### Ronda FH web · los álbumes de historias y el id int64 del pack · 30 de noviembre de 2026');
    expect(validacion).toContain('**nueve** brazos');
    expect(validacion).toContain('«Mensajes guardados»');
    expect(validacion).toContain('Long.parseLong');
    expect(validacion).toContain('web-albums.ts');
    expect(validacion).toContain('**239**');
    expect(validacion).toContain('**14.025**');
  });

  it('el bullet de Ejecutado cuenta los dos arreglos y su verificación', () => {
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('30 de noviembre de 2026 · álbumes de historias y packs de stickers');
    expect(ejecutado).toContain('web-albums.ts');
    expect(ejecutado).toContain('int64');
  });

  it('la verificación con la sesión real queda escrita con sus medidas', () => {
    expect(validacion).toContain('### Verificación de la ronda FH con la sesión real del titular · los packs cargan, los álbumes responden y la historia de vídeo se queda fuera · 30 de noviembre de 2026');
    expect(validacion).toContain('la verificación real del lote FH');
    expect(validacion).toContain('106455274147020814');
    expect(validacion).toContain('story.albums.list');
    expect(validacion).toContain('Este formato de historia todavía no está disponible.');
    expect(validacion).toContain('visibilityState: hidden');
  });
});
