import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda FC: la chapa del álbum y su lista de textos bajan por fin al gateway.
 *
 * **Qué faltaba.** `NativeSnapshot.java:157` escribe `albumId` y `App.tsx:1159` y `:1169` montan sobre esa clave el menú
 * «Editar textos del álbum», pero `apps/api/src/telegram/tdlib.ts` no leía `media_album_id` nunca y
 * `packages/telegram/src/web-state.ts` no declaraba la clave: con una sesión real el menú no salía, aunque
 * `contract.ts:159` y `preview.ts:1040-1052` lo llevaban escrito desde la ronda AM. Y el brazo que sí existía en
 * `web-operations.ts:2553-2566` hacía el trabajo al revés que `NativeBridge.album:4066-4071`: gastaba las dos ventanas
 * de historia antes de mirar el mensaje, juntaba en un `Map` sin orden, respondía filas proyectadas en vez de las
 * parejas `{id,text}` que la pantalla declara y solo conocía dos de las cuatro negativas del puente.
 *
 * **Qué se prueba aquí.** La línea del puente y su `long` del esquema, los cuatro renglones de `album:4066-4071` con sus
 * dos ventanas, su `TreeMap` y sus frases, el módulo nuevo pieza por pieza, la fila que ahora lleva la chapa, la
 * pantalla que ya la pedía, y las dos cosas que la web no copia del teléfono: el mensaje que en Android está en memoria
 * y la guarda de temporalidad que el puente pone después de escribirla.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const politica = texto(`${javaDir}BridgePolicy.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const modulo = texto('../../api/src/telegram/web-album.ts').split('\n');
const operaciones = texto('../../api/src/telegram/web-operations.ts').split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const puerta = texto('../../api/src/telegram/rpc.ts').split('\n');
const aplicacion = texto('./App.tsx').split('\n');
const contrato = texto('../../mobile-ui/src/contract.ts').split('\n');
const indice = texto('../../mobile-ui/src/preview.ts').split('\n');
const pruebas = texto('../../api/src/telegram/web-album.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
// Los literales "…" de un tramo de Java, en el orden en que aparecen escritos.
const literales = (cuerpo: string) => (cuerpo.match(/"([^"\\]*)"/g) ?? []).map(t => t.slice(1, -1));
// Los literales '…' de las constantes del módulo, con su nombre.
const constantes = (nombre: string) => {
  const fila = modulo.find(f => f.startsWith(`export const ${nombre} =`));
  expect(fila, `el módulo ya no exporta ${nombre}`).toBeTruthy();
  return String(fila?.match(/'([^']*)'/)?.[1]);
};

describe('la chapa, escrita donde la escribe el puente', () => {
  it('cero es no tener álbum, y el identificador viaja en texto', () => {
    linea(ficha, 157, 'if(message.mediaAlbumId!=0)data.put("albumId",String.valueOf(message.mediaAlbumId));');
    expect(literales(linea(ficha, 157, 'data.put("albumId"'))).toContain('albumId');
  });

  it('la misma fila y la misma razón que el autor de al lado', () => {
    linea(ficha, 155, '.put("authorId",String.valueOf(TdSession.senderId(message.senderId)))');
    linea(ficha, 153, 'no sobrevive a un double de JSON');
  });

  it('el esquema lo declara long y su comentario acota qué se agrupa', () => {
    linea(esquema, 48003, 'public long mediaAlbumId;');
    linea(esquema, 48001, 'Only audios, documents, photos and videos can be grouped together in albums.');
  });

  it('el puente la escribe antes de su guarda de temporalidad', () => {
    linea(ficha, 166, 'boolean temporary=MessageExtras.temporary(message);');
    linea(ficha, 170, 'if(!temporary){');
    expect(tramo(ficha, 170, 172)).toContain('TdApi.MessageInvoice');
    // La chapa cae fuera de ese bloque: en el teléfono un miembro en cuenta atrás sigue ofreciendo el menú.
    expect(tramo(ficha, 157, 169)).not.toContain('if(!temporary){');
  });

  it('el módulo lee la chapa con las dos formas que trae la sesión web', () => {
    linea(modulo, 50, 'const album = idText(message?.media_album_id);');
    linea(modulo, 51, "return album === '' || album === '0' ? undefined : album;");
    linea(modulo, 45, 'const idText = (value: unknown): string => typeof value === \'string\'');
  });
});

describe('la lista, tal como la arma el puente', () => {
  it('despacho, política y puerta: el método ya estaba nombrado', () => {
    linea(puente, 775, 'case "message.album":album(message(p),a);break;');
    expect(linea(politica, 24, '"message.album"')).toContain('"draft.set"');
    linea(puerta, 293, "'message.album'");
    linea(puerta, 293, "case 'message.album': return session.webOperation(method, params);");
  });

  it('la firma del método: el mensaje llega resuelto desde el resolutor', () => {
    linea(puente, 4066, 'private void album(TdApi.Message message,Answer a){');
    linea(puente, 4069, 'long chat=message.chatId,album=message.mediaAlbumId;');
    expect(tramo(puente, 4066, 4071)).not.toContain('GetMessage(');
  });

  it('las dos ventanas del puente son de diez, retrocediendo nueve', () => {
    const cuerpo = linea(puente, 4070, 'new TdApi.GetChatHistory(chat,message.id,-9,10,false)');
    expect(cuerpo).toContain('new TdApi.GetChatHistory(chat,message.id,0,10,false)');
    linea(modulo, 37, 'export const ALBUM_BACK = -9;');
    linea(modulo, 38, 'export const ALBUM_PAGE = 10;');
    expect(linea(modulo, 90, 'offset: ALBUM_BACK, limit: ALBUM_PAGE')).toContain("from_message_id: mid");
    expect(linea(modulo, 91, 'offset: 0, limit: ALBUM_PAGE')).toContain("'getChatHistory'");
  });

  it('la junta es un TreeMap y addAlbum filtra por chapa y descarta huecos', () => {
    expect(linea(puente, 4070, 'Map<Long,TdApi.Message> found=new java.util.TreeMap<>();')).toContain('addAlbum(found,newer.messages,album)');
    expect(tramo(puente, 4070, 4070)).toContain('addAlbum(found,older.messages,album)');
    linea(puente, 4072, 'if(item!=null&&item.mediaAlbumId==album)found.put(item.id,item);');
    linea(modulo, 62, 'if (item && albumIdOf(item) === album) found.set(idText(item.id), item);');
    linea(modulo, 64, '.sort((a, b) => Number(a[0]) - Number(b[0]))');
  });

  it('la respuesta son parejas id/texto con el pie del caption del puente', () => {
    expect(linea(puente, 4070, 'object("id",String.valueOf(item.id),"text",dto.caption(item))')).toContain('items.put(');
    linea(ficha, 481, 'String caption(TdApi.Message message){');
    expect(tramo(ficha, 505, 509).match(/caption/g)?.length).toBe(5);
    linea(ficha, 505, 'if(content instanceof TdApi.MessagePhoto)return ((TdApi.MessagePhoto)content).caption;');
    linea(modulo, 74, 'return rows.map(item => ({ id: idText(item.id), text:');
    expect(linea(modulo, 75, "String(item.content?.caption?.text ?? '')")).toContain('ALBUM_TEMPORAL');
  });

  it('las cuatro negativas del módulo son literales del puente', () => {
    const cuerpoJava = tramo(puente, 4066, 4071);
    linea(puente, 4067, 'if(message==null){a.fail("El mensaje ya no está disponible.");return;}');
    linea(puente, 4068, 'if(message.mediaAlbumId==0){a.fail("Este mensaje no pertenece a un álbum.");return;}');
    expect(cuerpoJava).toContain('No se encontraron los elementos del álbum.');
    expect(cuerpoJava).toContain('No se pudo consultar el álbum.');
    for (const nombre of ['ALBUM_GONE', 'ALBUM_NO_ALBUM', 'ALBUM_MISSING', 'ALBUM_FAILED']) {
      expect(literales(cuerpoJava), `la frase de ${nombre} no está escrita en el puente`).toContain(constantes(nombre));
    }
  });

  it('la orilla de dos piezas y el catch, también en el módulo', () => {
    expect(linea(puente, 4070, 'if(items.length()<2){a.fail("No se encontraron los elementos del álbum.");return;}')).toContain('catch(Exception ignored)');
    linea(modulo, 40, 'export const ALBUM_MIN = 2;');
    linea(modulo, 94, 'catch { throw new TelegramGatewayError(502, ALBUM_FAILED); }');
    linea(modulo, 95, 'if (items.length < ALBUM_MIN) throw new TelegramGatewayError(404, ALBUM_MISSING);');
  });
});

describe('el brazo del gateway', () => {
  it('delega en el módulo y no vuelve a proyectar filas', () => {
    expect(linea(operaciones, 2, "import { loadAlbum } from './web-album';")).toContain('NativeBridge.java:4066-4071');
    linea(operaciones, 2590, "case 'message.album': {");
    linea(operaciones, 2601, 'const target = chatId(context, params), mid = messageId(params.id);');
    linea(operaciones, 2602, 'return await loadAlbum(invoke, target, mid);');
    const cuerpo = tramo(operaciones, 2553, 2566);
    for (const aguja of ['projectMessages', 'getChatHistory', 'media_album_id', 'TelegramGatewayError']) {
      expect(cuerpo, `el brazo sigue teniendo ${aguja} en vez de delegar`).not.toContain(aguja);
    }
  });

  it('el mensaje se pide antes que las dos tandas, que es de donde sale la chapa', () => {
    expect(modulo.join('\n').indexOf("invoke({ _: 'getMessage'")).toBeLessThan(modulo.join('\n').indexOf("'getChatHistory'"));
    linea(modulo, 85, "const message = await invoke({ _: 'getMessage', chat_id: target, message_id: mid });");
    linea(modulo, 86, "if (!message || message._ !== 'message') throw new TelegramGatewayError(404, ALBUM_GONE);");
    linea(modulo, 88, "if (!album) throw new TelegramGatewayError(400, ALBUM_NO_ALBUM);");
  });

  it('el módulo no guarda nada entre llamadas', () => {
    expect(modulo.filter(fila => /^let |^var |^const CACHE|globalThis/.test(fila))).toEqual([]);
    expect(modulo.join('\n')).not.toContain('fetch(');
    expect(modulo.join('\n')).not.toContain('sendRequest');
  });
});

describe('la fila y la pantalla', () => {
  it('tdlib lee la chapa y la vuelca dentro del bolso web', () => {
    linea(mapa, 21, "import { albumIdOf } from './web-album';");
    linea(mapa, 314, 'const album = albumIdOf(message);');
    const emision = linea(mapa, 345, '...(album ? { albumId: album } : {})');
    expect(emision).toContain('web: temporal ? {} :');
    expect(emision).toContain('...(preview ? { preview } : {})');
    linea(estado, 129, 'albumId?: string;');
  });

  it('el índice de la fila la copia entera, sin campo nuevo en `messageRow`', () => {
    expect(tramo(estado, 235, 242)).toContain('...message.web');
    expect(tramo(estado, 235, 242)).toContain('id: String(message.messageId)');
    expect(tramo(estado, 235, 242)).not.toContain('albumId');
  });

  it('la pantalla la pedía con su forma exacta desde hacía rondas', () => {
    linea(contrato, 159, 'albumId?:string');
    expect(linea(aplicacion, 1097, "run<{id:string;text:string}[]>('message.album',{id:message.id})")).toContain('items.length<2');
    expect(tramo(aplicacion, 1098, 1098)).toContain('Elemento ${index+1} sin texto');
    linea(aplicacion, 1098, "run<boolean>('message.edit.caption',{id:item.id");
  });

  it('los dos menús y el recuento de piezas salen de la misma clave', () => {
    linea(aplicacion, 1159, 'message.albumId&&<MenuItem icon={<Image/>} label="Editar textos del álbum"');
    linea(aplicacion, 1180, 'message.albumId&&<MenuItem icon={<Image/>} label="Editar textos del álbum"');
    expect(tramo(aplicacion, 1250, 1253)).toContain('if(item.albumId)sizes.set(item.albumId,(sizes.get(item.albumId)||0)+1)');
    expect(linea(aplicacion, 1289, 'className="album-badge"')).toContain('Álbum · {albumSizes.get(message.albumId)}');
    expect(aplicacion[1290]).toContain("'album-start'");
  });

  it('el índice simulado ya ordenaba por id como el TreeMap y ya cortaba en dos', () => {
    expect(tramo(indice, 1040, 1052)).toContain('function desktopMessageAlbum');
    expect(tramo(indice, 1040, 1052)).toContain('.sort((a, b) => Number(a.id) - Number(b.id))');
    expect(tramo(indice, 1040, 1052)).toContain('if (items.length < ALBUM_MIN) throw new Error(ALBUM_REFUSALS.noItems);');
    linea(indice, 850, "gone: 'El mensaje ya no está disponible.',");
    linea(indice, 851, "noAlbum: 'Este mensaje no pertenece a un álbum.',");
    linea(indice, 855, 'const ALBUM_MIN = 2;');
  });
});

describe('lo que la web no copia del teléfono', () => {
  it('la chapa no baja en una fila temporal, aunque el puente la escriba antes de su guarda', () => {
    expect(linea(mapa, 345, 'web: temporal ? {} :')).toContain('...(album ? { albumId: album } : {})');
    expect(modulo.join('\n')).not.toContain('temporal ?');
    // La reserva del puente sí baja, pieza por pieza, que es donde `caption:482` la aplica.
    linea(ficha, 482, '"Contenido temporal · ábrelo en Telegram oficial"');
    expect(constantes('ALBUM_TEMPORAL')).toBe('Contenido temporal · ábrelo en Telegram oficial');
    expect(linea(modulo, 74, 'id: idText(item.id), text:')).toContain('item.self_destruct_type != null || item.ephemeral_content != null');
  });

  it('la rama de mensaje de servicio del caption no aplica a un álbum', () => {
    linea(ficha, 483, 'String service=ServiceMessages.text(message,session);if(service!=null)return service;');
    expect(tramo(modulo, 73, 76)).not.toContain('ServiceMessages');
    expect(tramo(modulo, 73, 76)).not.toContain('Regalo de Telegram');
  });

  it('el puente lee de su memoria y la sesión web pregunta a Telegram una vez más', () => {
    expect(tramo(puente, 4066, 4069)).toContain('long chat=message.chatId,album=message.mediaAlbumId;');
    expect(tramo(modulo, 84, 92)).toContain("invoke({ _: 'getMessage'");
    expect(tramo(modulo, 78, 83)).toContain('guarda, así que lo pide primero');
  });
});

describe('ronda FC · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    // Los renglones se cuentan sobre el texto normalizado; los bytes, sobre el archivo tal como sube el zip.
    const medidas: [string, string, string[], number, number][] = [
      ['web-album.ts', '../../api/src/telegram/web-album.ts', modulo, 97, 6814],
      ['web-album.test.ts', '../../api/src/telegram/web-album.test.ts', pruebas.split('\n'), 161, 8954],
      ['tdlib.ts', '../../api/src/telegram/tdlib.ts', mapa, 2393, 155757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      // FF añadió dos guardas en `:3150` y `:3153` sin mover ningún renglón: la aguja sigue en 5.141, el peso subió.
      ['web-operations.ts', '../../api/src/telegram/web-operations.ts', operaciones, 5528, 372717], // FJ: la proyección de los temas del foro se añade al final del archivo. La FK escribe la guarda del foro por debajo. La FL escribe las dos proyecciones de Premium debajo. La FM escribe las cuatro del regalo por debajo de esas dos. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos y sus dos ayudantes: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      ['web-state.ts', '../../../packages/telegram/src/web-state.ts', estado, 326, 27305],
    ];
    for (const [nombre, ruta, filas, renglones, peso] of medidas) {
      expect(filas.length - 1, nombre).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(151580)).toBe('151.580');
    expect(numero(6814)).toBe('6.814');
    // El brazo nuevo ocupa exactamente el mismo tramo que el viejo: cinco renglones de código menos, once de registro.
    expect(tramo(operaciones, 2553, 2566).split('\n')).toHaveLength(14);
  });

  it('las dos claves de la fila que FC dejó pendientes ya bajan', () => {
    const interfaz = tramo(estado, 100, 130);
    const emision = linea(mapa, 345, '...(album ? { albumId: album } : {})');
    // La FD bajó `paidMedia` y la FE `gift` e `invoice`: las dos que FC dejó sin proyectar ya viajan con la fila.
    for (const clave of ['gift', 'invoice']) {
      expect(emision, `${clave} ya se proyecta en la fila web`).toContain(`...(${clave} ? { ${clave} } : {})`);
      expect(interfaz, `${clave} ya se declara en WebMessage`).toContain(`${clave}?:`);
    }
    expect(linea(estado, 129, 'gift?:')).toContain('NativeSnapshot.java:182');
    expect(linea(estado, 129, 'invoice?:')).toContain('NativeSnapshot.java:171');
    // Las cuatro que ya bajaban cuando se escribió esta ficha, con sus cuatro renglones de `tdlib.ts`.
    for (const aguja of ['...(thread ? { thread } : {})', '...(forward ? { forward } : {})', '...(preview ? { preview } : {})', '...(album ? { albumId: album } : {})']) {
      expect(emision, `la fila dejó de volcar ${aguja}`).toContain(aguja);
    }
    expect(linea(estado, 129, 'albumId?: string;')).toContain('NativeSnapshot.java:157');
    expect(tramo(ficha, 150, 172)).toContain('data.put("albumId"');
  });

  it('la prueba de módulo existe y cubre la junta con sus cuatro negativas', () => {
    expect(pruebas).toContain("describe('la chapa de la fila, que es `NativeSnapshot.java:157`'");
    expect(pruebas).toContain("describe('la junta de las dos ventanas, con su `TreeMap`'");
    expect(pruebas).toContain("describe('las parejas que recorre `App.tsx:1097`'");
    expect(pruebas).toContain("describe('la lectura, con sus cuatro negativas'");
    expect(pruebas).toContain('offset: -9, limit: 10');
    expect(pruebas).toContain('_: \'getMessage\'');
  });
});

describe('ronda FC · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda FC'), indiceDe(validacion, '### Despliegue de la ronda FB', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda FC web'), indiceDe(validacion, '### Despliegue de la ronda FC', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda FC web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda FC web · la chapa del álbum, bajada al gateway · 28 de noviembre de 2026');
    // Las rondas suben y los despliegues bajan: FC va detrás de FB y delante de su viaje.
    expect(validacion.indexOf('### Ronda FB web')).toBeLessThan(validacion.indexOf('### Ronda FC web'));
    expect(validacion.indexOf('### Ronda FC web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FC'));
    expect(validacion.indexOf('### Despliegue de la ronda FC')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FB'));
    expect(capas).toContain('Antes de FD, el bloque más reciente sube al gateway la chapa del álbum (ronda FC):');
    expect(capas).toContain('Antes de FC, el bloque más reciente sube al gateway la tarjeta del eslabón (ronda FB):');
    expect(capas).toContain('De las cuatro claves que FB dejó pendientes baja `albumId`');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(plan).toContain('FC baja al gateway la chapa del álbum y su lista de textos');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    // El brazo viejo, leído del respaldo tomado antes del viaje: orden, junta, forma y negativas.
    for (const aguja of ['**5141** renglones y **339.526** bytes', '`context.projectMessages` en `:2563`', '**3** viajes', 'un `Map<number, any>` de `:2561-2562`', '`pre-deploy-FB-20261128-065157.zip` (**653.152**)']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**97** renglones, **6.814** bytes', '**161** renglones, **8.954** bytes', 'dos ventanas de **10** fotos', '`ALBUM_BACK:37` (**-9**)', '`ALBUM_MIN:40` (**2**)', 'las cuatro frases']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    expect(ronda).toContain('la cuarta de las seis claves que dejó la ronda EZ');
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('las cuatro guardas de `MessageMediaEdit.java:81-91`');
  });

  it('la ficha del viaje mide los cuatro archivos que subieron', () => {
    expect(cuenta(validacion, '### Despliegue de la ronda FC ·'), 'la ficha del viaje').toBe(1);
    const bloques: [string, string, number, number, number, number?][] = [
      ['apps/api/src/telegram/web-album.ts', '../../api/src/telegram/web-album.ts', 97, 6_814, 6_814],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 149_133, 149_000, 155_757], // FR: el aviso oído y su publicación escriben encima de `:652`, `:1434` y `:2113`: 888 bytes y ni un renglón. FS: el fix ajeno suma trece bytes al mapa sin abrirle renglón. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['apps/api/src/telegram/web-operations.ts', '../../api/src/telegram/web-operations.ts', 5141, 339_971, 339_526, 372717], // FJ: lo que pesa el árbol hoy desde la lista de temas del foro. La FK añade la guarda del foro. La FL, las dos proyecciones de Premium. La FM, las cuatro del regalo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos de los fondos y sus dos ayudantes bajo el umbral: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 25_770, 25_496, 27_305],
    ];
    for (const [nombre, ruta, renglones, peso, antes, raiz] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramoNombre = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramoNombre, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramoNombre, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramoNombre, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      expect(bytes(ruta), `${nombre} pesa ${raiz ? 'lo que mide el árbol hoy' : 'lo que subió'}`).toBe(raiz ?? peso);
      if (antes !== peso) {
        // El estado que dejó FB, medido en el servidor antes del viaje, y el crecimiento de FC encima.
        expect(viaje, `${nombre} con su estado anterior`).toContain(`**${numero(antes)}**`);
        expect(peso, `${nombre} creció sobre lo que midió FB`).toBeGreaterThan(antes);
      }
    }
    expect(viaje).toContain('web-album.ts` **no existía**');
  });

  it('la ficha del viaje dice lo que subió, lo que no y cómo se midió', () => {
    expect(viaje).toContain('{"files":62,"differences":[]}');
    expect(viaje).toContain('pre-deploy-FC-20261128-072330.zip');
    expect(viaje).toContain('**656.071**');
    expect(viaje).toContain('af6699ded6cfc3d99d50a76ecdd14a8b7310eb7882a410ca93756c9300b8d6ec');
    expect(viaje).toContain('System.IO.Compression.ZipFile');
    // La única corrección del viaje fue una cita: `addAlbum` cierra el método en `:4072`, no en `:4071`.
    expect(viaje).toContain('un retrabajo, de cita y no de código');
    expect(viaje).toContain('NativeBridge.java:4072');
    expect(viaje).toContain('cero deriva al cerrar');
    expect(viaje).toContain('**10340** y **15792**');
    expect(viaje).toContain('127.0.0.1:8788');
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('mismo nombre y el mismo hash que publicaron ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA y FB');
    expect(viaje).toContain('22933875869a455bf58a9ccd68e8bc7b1d491eb35a66e5b058404b8d6e955ba8');
    expect(viaje).toContain('51bc0facf4e60b9e49faeb566277c5d7b427e48cb779c697931c0dd4763e18e3');
    expect(viaje).toContain('2d0b106591a38e14b191c3111a398dad5f603709538e20670094f2bbd293aa70');
  });
});
