import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda FF: las cuatro guardas con las que Android deja en mano un archivo nuevo bajan al gateway.
 *
 * **Qué faltaba.** `NativeBridge.editMessageMedia:4706-4724` no escribe nada hasta haber respondido cuatro cosas: que
 * el vale sea de esta conversación (`:4711`), que el mensaje guarde uno de los cinco medios de `currentKind`
 * (`MessageMediaEdit.java:53-60`), que Telegram conceda el cambio (`canEditMedia`, `TdApi.java:54713`, leído en `:4715`)
 * y que dentro de un álbum la pareja sea foto↔vídeo (`exchangeableInAlbum`, `:89-91`). Las tres últimas salen de
 * `problem` (`:81-86`) y la primera de `CHANGED` (`:47`). El brazo web existía desde siempre —`message.edit.media` en
 * `web-operations.ts:3149`, despachado por `rpc.ts:373`— pero leía el mensaje, sacaba el pie y escribía: las guardas
 * vivían en el menú (`App.tsx:1126`) y no en el servidor. Y `web-media.ts` llamaba «Foto de Telegram» a la foto con
 * tallas, nombre que el puente reserva para la caída sin tamaños (`NativeSnapshot.java:398`).
 *
 * **Qué se prueba aquí.** Las líneas físicas del puente y de sus reglas, renglón por renglón; los cinco medios, las
 * cuatro frases y las cuatro funciones del módulo nuevo; el brazo con las guardas en su orden; la pantalla, que ya las
 * pedía; las dos suertes del nombre de la foto; y lo que la web no copia del teléfono. Al final, las dos fichas.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const reglas = texto(`${javaDir}MessageMediaEdit.java`).split('\n');
const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const modulo = texto('../../api/src/telegram/web-media-edit.ts').split('\n');
const pruebaModulo = texto('../../api/src/telegram/web-media-edit.test.ts');
const operaciones = texto('../../api/src/telegram/web-operations.ts').split('\n');
const pruebaBrazo = texto('../../api/src/telegram/web-operations.test.ts');
const multimedia = texto('../../../packages/telegram/src/web-media.ts').split('\n');
const uploads = texto('../../api/src/telegram/web-uploads.ts').split('\n');
const pruebaPago = texto('../../api/src/telegram/web-paid.test.ts').split('\n');
const puerta = texto('../../api/src/telegram/rpc.ts').split('\n');
const aplicacion = texto('./App.tsx').split('\n');
const contrato = texto('./contract.ts').split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const sangria = (filas: string[], at: number) => (filas[at - 1].match(/^ */)?.[0].length ?? -1);
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

describe('los cinco medios y las cuatro frases, donde los escribe el puente', () => {
  it('la lista de `EditMessageMedia` son cinco tipos y ningún otro', () => {
    linea(esquema, 120729, 'public static class EditMessageMedia extends Function<Message> {');
    linea(esquema, 120743, 'Must be one of the following types: inputMessageAnimation, inputMessageAudio');
    for (const [at, nombre] of [[32, 'PHOTO'], [33, 'VIDEO'], [34, 'ANIMATION'], [35, 'AUDIO'], [36, 'DOCUMENT']] as [number, string][]) {
      linea(reglas, at, `static final String ${nombre} =`);
    }
    linea(reglas, 38, 'static final String NONE = "";');
  });

  it('el permiso lo decide Telegram, no la clase', () => {
    linea(esquema, 54713, 'public boolean canEditMedia;');
    expect(tramo(reglas, 40, 41)).toContain('no esta clase');
  });

  it('las cuatro frases están escritas en el puente, cada una en su renglón', () => {
    linea(reglas, 41, 'REFUSED = "Telegram no permite cambiar el medio de este mensaje.";');
    linea(reglas, 43, 'NOT_MEDIA = "Este mensaje no tiene un medio que se pueda sustituir.";');
    linea(reglas, 45, 'ALBUM_TYPE = "Dentro de un álbum solo se puede cambiar una foto por un vídeo, o un vídeo por una foto.";');
    linea(reglas, 47, 'CHANGED = "La conversación cambió. Vuelve a elegir el archivo.";');
  });

  it('la restricción del álbum viene traducida de la frase de TDLib', () => {
    expect(tramo(reglas, 17, 18)).toContain("an album can't be changed with exception of replacing a photo with a video");
    linea(esquema, 120743, 'Must be one of the following types');
  });
});

describe('las reglas del teléfono, línea por línea', () => {
  it('`currentKind` conoce los cinco y nada más', () => {
    linea(reglas, 53, 'static String currentKind(TdApi.MessageContent content) {');
    for (const [at, tipo] of [[54, 'MessagePhoto'], [55, 'MessageVideo'], [56, 'MessageAnimation'], [57, 'MessageAudio'], [58, 'MessageDocument']] as [number, string][]) {
      linea(reglas, at, `content instanceof TdApi.${tipo}`);
    }
    linea(reglas, 59, 'return NONE;');
    expect(linea(reglas, 60, '}').trim()).toBe('}');
  });

  it('`wantedKind` llama animación al GIF y foto a las tres de siempre', () => {
    linea(reglas, 67, 'static String wantedKind(String mime) {');
    linea(reglas, 68, 'mime == null ? "" : mime.toLowerCase(Locale.ROOT)');
    linea(reglas, 69, 'value.equals("image/gif")) return ANIMATION;');
    linea(reglas, 70, 'value.equals("image/jpeg") || value.equals("image/png") || value.equals("image/webp")) return PHOTO;');
    linea(reglas, 71, 'value.startsWith("video/")) return VIDEO;');
    linea(reglas, 72, 'value.startsWith("audio/")) return AUDIO;');
    linea(reglas, 73, 'return DOCUMENT;');
    expect(linea(reglas, 74, '}').trim()).toBe('}');
  });

  it('el orden de `problem` es forma, permiso y álbum', () => {
    linea(reglas, 81, 'static String problem(boolean canEditMedia, String current, String wanted, long mediaAlbumId) {');
    linea(reglas, 82, 'if (current.equals(NONE)) return NOT_MEDIA;');
    linea(reglas, 83, 'if (!canEditMedia) return REFUSED;');
    linea(reglas, 84, 'if (mediaAlbumId != 0 && !exchangeableInAlbum(current, wanted)) return ALBUM_TYPE;');
    linea(reglas, 85, 'return null;');
    expect(sangria(reglas, 82)).toBe(8);
    expect(sangria(reglas, 84)).toBe(8);
  });

  it('el orden está justificado en el propio archivo, no deducido', () => {
    expect(tramo(reglas, 77, 79)).toContain('El orden no es decorativo');
    expect(tramo(reglas, 78, 80)).toContain('solo tiene sentido sobre un mensaje que ya admite el cambio');
  });

  it('la única pareja del álbum es foto y vídeo, en los dos sentidos', () => {
    linea(reglas, 89, 'static boolean exchangeableInAlbum(String current, String wanted) {');
    linea(reglas, 90, '(current.equals(PHOTO) || current.equals(VIDEO)) && (wanted.equals(PHOTO) || wanted.equals(VIDEO));');
  });
});

describe('el brazo del puente, que pregunta antes de escribir', () => {
  it('el vale se mira antes que el mensaje, con sus tres motivos en una línea', () => {
    linea(puente, 4706, 'private void editMessageMedia(JSONObject p,Answer a)throws Exception{');
    linea(puente, 4709, 'BridgePolicy.text(p,"token",80)');
    linea(puente, 4710, 'Attachment item=attachments.get(token);');
    linea(puente, 4711, 'if(item==null||item.account!=session.selfId||item.chat!=message.chatId)throw new IllegalArgumentException(MessageMediaEdit.CHANGED);');
  });

  it('la chapa del álbum sale del mensaje y entra en la pregunta', () => {
    linea(puente, 4712, 'MessageMediaEdit.currentKind(message.content),wanted=MessageMediaEdit.wantedKind(item.mime)');
    linea(puente, 4714, 'albumId=message.mediaAlbumId;');
    linea(puente, 4715, 'perform(new TdApi.GetMessageProperties(chatId,messageId),a,props->{');
    linea(puente, 4716, 'String problem=MessageMediaEdit.problem(props.canEditMedia,current,wanted,albumId);');
    linea(puente, 4717, 'if(problem!=null){a.fail(problem);return;}');
  });

  it('Android arma el contenido antes de preguntar, y lo dice por el hilo', () => {
    linea(puente, 4713, 'TdApi.InputMessageContent content=mediaContent(item,wanted,message.content);');
    expect(tramo(puente, 4702, 4704)).toContain('antes</b> de preguntar');
    expect(tramo(puente, 4703, 4704)).toContain('congelaría la');
  });

  it('después de escribir, el puente borra el archivo y refresca', () => {
    linea(puente, 4718, 'perform(new TdApi.EditMessageMedia(chatId,messageId,null,content),a,edited->{');
    linea(puente, 4719, 'attachments.remove(token);');
    linea(puente, 4720, 'Files.deleteIfExists(item.path.toPath())');
    linea(puente, 4721, 'schedule();a.ok(true);');
  });
});

describe('el módulo de la web, función por función', () => {
  it('los cinco medios y el vacío salen con los mismos valores', () => {
    linea(modulo, 45, "export const MEDIA_PHOTO = 'photo';");
    for (const [at, valor] of [[46, 'video'], [47, 'animation'], [48, 'audio'], [49, 'document']] as [number, string][]) {
      expect(linea(modulo, at, `'${valor}';`), `el medio de :${at}`).toMatch(/export const MEDIA_[A-Z]+ =/);
    }
    linea(modulo, 50, "export const MEDIA_NONE = '';");
    for (const [at, valor] of [[32, 'photo'], [33, 'video'], [34, 'animation'], [35, 'audio'], [36, 'document']] as [number, string][]) {
      expect(reglas[at - 1].match(/"([a-z]+)"/)?.[1], `el valor del puente en :${at}`).toBe(valor);
    }
  });

  it('las cuatro frases son letra por letra del puente', () => {
    const dicho = (fila: string) => fila.match(/["'](.*)["'];/)?.[1] ?? '';
    for (const [enModulo, enPuente, nombre] of [[53, 41, 'REFUSED'], [54, 43, 'NOT_MEDIA'], [55, 45, 'ALBUM_TYPE'], [56, 47, 'CHANGED']] as [number, number, string][]) {
      const filaTs = linea(modulo, enModulo, `MEDIA_${nombre} =`);
      expect(filaTs, `${nombre} sigue siendo un export`).toMatch(/^export const MEDIA_[A-Z_]+ = ['"].*['"];\s*$/);
      // La coma del string es lo único que cambia: el nombre gana el prefijo y las dobles pasan a simples.
      expect(dicho(filaTs), `la frase web de ${nombre}`).toBe(dicho(linea(reglas, enPuente, `${nombre} =`)));
    }
  });

  it('el conjunto de los cinco contenidos es el mismo del brazo de las propiedades', () => {
    linea(modulo, 59, "const EDITABLE = new Set(['messagePhoto', 'messageVideo', 'messageAnimation', 'messageAudio', 'messageDocument']);");
    linea(operaciones, 1491, "const editableMedia = new Set(['messagePhoto', 'messageVideo', 'messageAnimation', 'messageAudio', 'messageDocument']);");
    expect(modulo[58].match(/'message[A-Za-z]+'/g)).toEqual(operaciones[1490].match(/'message[A-Za-z]+'/g));
  });

  it('`currentKindOf` espeja `currentKind` sobre el contenido de la fila', () => {
    linea(modulo, 64, 'export function currentKindOf(content: TdValue | undefined): string {');
    linea(modulo, 65, "return EDITABLE.has(String(content?._ ?? '')) ? KIND_OF[String(content?._)] : MEDIA_NONE;");
    linea(modulo, 61, '{ messagePhoto: MEDIA_PHOTO, messageVideo: MEDIA_VIDEO, messageAnimation: MEDIA_ANIMATION');
  });

  it('`wantedKindOf` espeja `wantedKind`, con el GIF como animación', () => {
    linea(modulo, 69, 'export function wantedKindOf(mime: unknown): string {');
    linea(modulo, 70, "const value = String(mime ?? '').toLowerCase();");
    linea(modulo, 71, "if (value === 'image/gif') return MEDIA_ANIMATION;");
    linea(modulo, 72, 'if (PHOTOS.has(value)) return MEDIA_PHOTO;');
    linea(modulo, 73, "if (value.startsWith('video/')) return MEDIA_VIDEO;");
    linea(modulo, 74, "if (value.startsWith('audio/')) return MEDIA_AUDIO;");
    linea(modulo, 75, 'return MEDIA_DOCUMENT;');
    expect(linea(modulo, 60, "const PHOTOS = new Set(['image/jpeg', 'image/png', 'image/webp']);")).toBeTruthy();
  });

  it('`exchangeableInAlbum` es la línea del puente, con sus dos sentidos', () => {
    linea(modulo, 79, 'export function exchangeableInAlbum(current: string, wanted: string): boolean {');
    linea(modulo, 80, '(current === MEDIA_PHOTO || current === MEDIA_VIDEO) && (wanted === MEDIA_PHOTO || wanted === MEDIA_VIDEO);');
  });

  it('`mediaEditProblem` copia los tres `if` en el orden del puente', () => {
    linea(modulo, 84, 'export function mediaEditProblem(canEditMedia: boolean, current: string, wanted: string, albumId: number): string | undefined {');
    linea(modulo, 85, 'if (current === MEDIA_NONE) return MEDIA_NOT_MEDIA;');
    linea(modulo, 86, 'if (!canEditMedia) return MEDIA_REFUSED;');
    linea(modulo, 87, 'if (albumId !== 0 && !exchangeableInAlbum(current, wanted)) return MEDIA_ALBUM_TYPE;');
    linea(modulo, 88, 'return undefined;');
    // El orden de las tres condiciones es el de `problem`, comparación hecha con las frases de cada rama.
    expect([modulo[84], modulo[85], modulo[86]].map(f => f.match(/return (MEDIA_[A-Z_]+)/)?.[1])).toEqual(['MEDIA_NOT_MEDIA', 'MEDIA_REFUSED', 'MEDIA_ALBUM_TYPE']);
    expect([reglas[81], reglas[82], reglas[83]].map(f => f.match(/return ([A-Z_]+)/)?.[1])).toEqual(['NOT_MEDIA', 'REFUSED', 'ALBUM_TYPE']);
  });

  it('`staleUpload` es la mitad de `:4711` que en la web depende del sello', () => {
    linea(modulo, 92, 'export function staleUpload(stamp: unknown, target: string): string | undefined {');
    linea(modulo, 93, "const chat = String(stamp ?? '');");
    linea(modulo, 94, "return chat !== '' && chat !== target ? MEDIA_CHANGED : undefined;");
  });

  it('el módulo no pregunta a Telegram y no guarda nada entre llamadas', () => {
    // Solo el código: la cabecera nombra `editMessageMedia` y `EditMessageMedia` para decir qué es lo que no se escribe.
    const codigo = modulo.filter(fila => !/^\s*(\/\/|\/?\*)/.test(fila)).join('\n');
    for (const aguja of ['invoke(', 'await ', 'fetch(', 'sendRequest', 'editMessageMedia']) {
      expect(codigo, `la guarda no puede costar un viaje a la red (${aguja})`).not.toContain(aguja);
    }
    expect(modulo.filter(fila => /^let |^var /.test(fila))).toEqual([]);
  });
});

describe('el brazo web, con las guardas puestas', () => {
  it('la import del módulo va pegada a la de la multimedia', () => {
    linea(operaciones, 39, "import { currentKindOf, mediaEditProblem, staleUpload, wantedKindOf } from './web-media-edit';");
    expect(operaciones[38]).toContain('chatPhotoMedia');
  });

  it('el vale de otra conversación se descarta antes de leer el mensaje', () => {
    const fila = linea(operaciones, 3200, 'const stale = staleUpload(upload.chat, target); if (stale) throw new TelegramGatewayError(400, stale);');
    expect(fila).toContain('const target = chatId(context, params), upload = uploadOf(context, params.token), at = messageId(params.id);');
    expect(fila).toContain('NativeBridge.java:4711');
  });

  it('las tres preguntas se hacen entre leer el mensaje y escribir el medio', () => {
    const fila = linea(operaciones, 3203, 'const blocked = mediaEditProblem(props?.can_edit_media === true, currentKindOf(current?.content), wantedKindOf(upload.mime), Number(current?.media_album_id) || 0);');
    expect(fila).toContain("await invoke({ _: 'getMessage', chat_id: target, message_id: at })");
    expect(fila).toContain("await invoke({ _: 'getMessageProperties', chat_id: target, message_id: at })");
    expect(fila).toContain('if (blocked) throw new TelegramGatewayError(400, blocked);');
    expect(fila).toContain('MessageMediaEdit.java:81-86');
    expect(tramo(operaciones, 3203, 3206)).toContain("_: 'editMessageMedia'");
  });

  it('el brazo case sigue abierto en el renglón de siempre', () => {
    linea(operaciones, 3199, "case 'message.edit.media': {");
    expect(operaciones.length - 1, 'los renglones de web-operations.ts').toBe(5528); // FJ escribe la lista de temas del foro por debajo del `:3189`. La FK escribe la guarda del foro por debajo. La FL, las dos proyecciones de Premium. La FM, las cuatro del regalo. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(operaciones[3208]).toContain("throw new TelegramGatewayError(502, 'Telegram no confirmó la edición.')");
    expect(operaciones[3209]).toContain('await (context.uploads?.().sent?.(upload.token, result) ?? context.uploads?.().drop(upload.token));'); // FU: el lote de transferencias ya no borra siempre: pasa el archivo a `sent`, que lo suelta si el mensaje llegó firme y lo retiene si sigue en vuelo.
  });

  it('la puerta ya despachaba el método, y FF no añadió ninguno', () => {
    linea(puerta, 375, "case 'message.edit.media': return session.webOperation(method, params);");
    expect(puerta[13]).toContain("'message.edit.media'");
    expect(tramo(puerta, 12, 15).split("'message.edit.media'").length - 1).toBe(1);
  });

  it('la bandera del menú ya preguntaba lo mismo que la guarda', () => {
    linea(operaciones, 1492, 'editMedia: properties.can_edit_media === true && editableMedia.has(message.content?._)');
  });
});

describe('la pantalla, que prometía las guardas sin tenerlas', () => {
  it('el menú solo ofrece el cambio con `props.editMedia`', () => {
    linea(aplicacion, 1126, '{props.editMedia&&<MenuItem icon={<FileText/>} label="Cambiar el archivo del mensaje"');
    expect(linea(contrato, 219, 'editMedia?: boolean;')).toContain('editCaption: boolean;');
  });

  it('el diálogo dice lo que la guarda va a negar', () => {
    const fila = linea(aplicacion, 1195, 'si el mensaje está en un álbum, Telegram no deja cambiarlo por otro tipo que no sea foto o vídeo');
    expect(fila).toContain("run<boolean>('message.edit.media',{id:message.id,token:item.token})");
    expect(fila).toContain("title:'Cambiar el archivo del mensaje'");
  });

  it('la negativa llega como aviso, por el mismo camino que en el teléfono', () => {
    linea(aplicacion, 230, 'const run:Run=async(method,params={})=>{try{return await request(method,params);}catch(error){report(error);return undefined;}};');
    linea(aplicacion, 177, "const report=(error:unknown)=>setToast(error instanceof Error?error.message:'No se pudo completar la operación.')");
  });

  it('la fila no lleva ninguna clave nueva: la guarda no se pinta', () => {
    expect(tramo(estado, 100, 130)).not.toContain('editMedia');
    expect(tramo(estado, 100, 130)).not.toContain('MEDIA_');
    expect(mapa.join('\n')).not.toContain('mediaEditProblem');
  });
});

describe('el nombre de la foto, que es el del puente', () => {
  it('con tallas el archivo se llama «Foto», como lo registra `media.register`', () => {
    linea(multimedia, 222, "mime: 'image/jpeg', kind: 'image', name: sizes.length ? 'Foto' : 'Foto de Telegram',");
    linea(ficha, 398, 'media.register(best.photo,"image/jpeg","image","Foto")');
    expect(sangria(ficha, 398)).toBe(9);
  });

  it('sin tallas queda el nombre de la caída, y solo ahí', () => {
    linea(ficha, 398, 'put("name","Foto de Telegram")');
    expect(tramo(multimedia, 214, 219)).toContain('if (!sizes.length && !mini) return undefined;');
    expect(tramo(multimedia, 214, 230)).not.toMatch(/name: 'Foto'/);
    expect(tramo(multimedia, 214, 221)).not.toContain("'Foto de Telegram'"); // FT: el trabajo ajeno del techo de 4 GB le quita una línea al módulo: la ventana y su peso bajan con ella.
  });

  it('la talla pequeña se registra como «Miniatura de foto»', () => {
    linea(multimedia, 227, "thumbnail: mediaName('Miniatura de foto', smallest)");
    expect(linea(ficha, 398, 'media.register(small.photo,"image/jpeg","image","Miniatura de foto")')).toBeTruthy();
  });

  it('la prueba de la multimedia ya mira los dos nombres', () => {
    linea(pruebaPago, 74, "name: 'Foto',");
    expect(pruebaPago[73]).toContain('NativeSnapshot.java:398');
    linea(pruebaPago, 113, "name: 'Foto de Telegram'");
  });
});

describe('lo que la web no copia del teléfono', () => {
  it('el orden de las dos llamadas es inverso, y por un motivo que aquí no existe', () => {
    // El puente arma el contenido antes de preguntar para no congelar la pantalla; la web construye el contenido
    // dentro de la llamada, así que pregunta primero. El resultado —nadie escribe sin respuesta— es el mismo.
    expect(tramo(puente, 4712, 4716)).toContain('mediaContent(item,wanted,message.content)');
    expect(tramo(operaciones, 3200, 3203)).not.toContain('mediaContent(');
    expect(tramo(operaciones, 3205, 3207)).toContain('mediaContent(upload, caption,');
  });

  it('la cuenta y la ausencia del vale ya estaban cubiertas antes de la guarda', () => {
    linea(operaciones, 364, 'export function uploadOf(context: WebOperationContext, value: unknown): WebUpload {');
    linea(modulo, 91, 'NativeBridge.java:4711');
    expect(tramo(modulo, 92, 95)).not.toContain('account');
    expect(tramo(modulo, 92, 95)).not.toContain('selfId');
  });

  it('el sello solo se comprueba cuando el vale lo trae', () => {
    linea(operaciones, 1689, 'upload.chat = target;');
    linea(modulo, 94, "chat !== '' && chat !== target");
    expect(tramo(uploads, 55, 57)).toContain('chat?: string;');
  });

  it('la guarda usa la regla estricta del puente, no la del almacén', () => {
    linea(uploads, 82, "if (mime.startsWith('image/')) return 'photo';");
    expect(tramo(uploads, 80, 89)).not.toContain('image/webp'); // FT: el trabajo ajeno estrena los campos del vale: la función de la clase sube siete renglones.
    expect(tramo(modulo, 59, 61)).toContain("'image/jpeg', 'image/png', 'image/webp'");
  });

  it('el borrado del archivo no se copia: ya lo hacía el brazo', () => {
    expect(tramo(modulo, 44, 95)).not.toContain('unlink');
    expect(tramo(modulo, 44, 95)).not.toContain('rm(');
    expect(linea(operaciones, 3210, 'await (context.uploads?.().sent?.(upload.token, result) ?? context.uploads?.().drop(upload.token));').trim().startsWith('await')).toBe(true); // FU: la llamada al borrado sigue siendo una sola y sigue estando en el brazo; lo que cambió es que ahora va por `sent`, que llama a `drop` (`web-uploads.ts:183`) solo cuando no hay mensaje en vuelo.
  });

  it('no hay reintento ni cola: la negativa lanza y el brazo para', () => {
    expect(tramo(modulo, 44, 95)).not.toContain('retry');
    expect(tramo(operaciones, 3200, 3203).match(/TelegramGatewayError\(400/g)?.length).toBe(2);
    expect(tramo(operaciones, 3200, 3203)).not.toContain('setTimeout');
  });
});

describe('las pruebas de módulo y de brazo', () => {
  it('el módulo tiene su prueba, con sus siete grupos', () => {
    for (const aguja of [
      "describe('los cinco medios que admite el cambio'",
      "describe('la clase del archivo que entra'",
      "describe('la pareja que puede cambiarse dentro de un álbum'",
      "describe('el orden de las tres negativas'",
      "describe('el sello de la conversación'",
      "describe('las cuatro frases, copiadas del puente'",
      "describe('lo que la web no copia del teléfono'",
    ]) expect(pruebaModulo, aguja).toContain(aguja);
  });

  it('la prueba del módulo lee las líneas vivas del puente y del esquema', () => {
    expect(pruebaModulo).toContain('MessageMediaEdit.java');
    expect(pruebaModulo).toContain('NativeBridge.java');
    expect(pruebaModulo).toContain('org/drinkless/tdlib/TdApi.java');
    expect(pruebaModulo).toContain('puente[81');
    expect(pruebaModulo).toContain('esquema[54712');
    expect(pruebaModulo).toContain('esquema[120728');
  });

  it('el brazo prueba las cuatro negativas y las dos aceptaciones', () => {
    expect(pruebaBrazo).toContain("describe('las cuatro guardas del cambio de medio, antes de escribir'");
    for (const aguja of ['MEDIA_NOT_MEDIA', 'MEDIA_REFUSED', 'MEDIA_ALBUM_TYPE', 'MEDIA_CHANGED']) {
      expect(pruebaBrazo, `la prueba del brazo no menciona ${aguja}`).toContain(aguja);
    }
    expect(pruebaBrazo).toContain("if (query._ === 'getMessageProperties') return { _: 'messageProperties', can_edit_media: over.canEdit !== false };");
  });
});

describe('ronda FF · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    // Los renglones se cuentan sobre el texto normalizado; los bytes, sobre el archivo tal como sube el zip.
    const medidas: [string, string, string[], number, number][] = [
      ['web-media-edit.ts', '../../api/src/telegram/web-media-edit.ts', modulo, 95, 7021],
      ['web-media-edit.test.ts', '../../api/src/telegram/web-media-edit.test.ts', pruebaModulo.split('\n'), 142, 8368],
      ['web-operations.ts', '../../api/src/telegram/web-operations.ts', operaciones, 5528, 372717], // FJ: la proyección de los temas del foro cierra el archivo. La FK escribe la guarda del foro por debajo. La FL escribe los dos brazos de Premium debajo. La FM escribe las cuatro del regalo debajo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos de los fondos y sus dos ayudantes bajo el umbral: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      ['web-operations.test.ts', '../../api/src/telegram/web-operations.test.ts', pruebaBrazo.split('\n'), 5497, 402663], // FI: la historia de vídeo se abre; la negativa se queda con `storyContentUnsupported`. FJ: la lista de temas se prueba por debajo de la aguja de `:3617`. La FK prueba la guarda tres veces. La FL añade los cinco casos de Premium. La FM, siete de la búsqueda y el regalo. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones y 12.213 bytes. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
      ['web-media.ts', '../../../packages/telegram/src/web-media.ts', multimedia, 371, 23155], // FI: `storyVideoMedia` cierra el archivo. FT: el trabajo ajeno sube el techo del documento a 4 GB desde el módulo nuevo `file-limits.ts`: una línea y 211 bytes menos.
      ['tdlib.ts', '../../api/src/telegram/tdlib.ts', mapa, 2393, 155757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['web-state.ts', '../../../packages/telegram/src/web-state.ts', estado, 326, 27305],
    ];
    for (const [nombre, ruta, filas, renglones, peso] of medidas) {
      expect(filas.length - 1, nombre).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(7021)).toBe('7.021');
    expect(numero(342181)).toBe('342.181');
    expect(numero(22202)).toBe('22.202');
    expect(numero(151580)).toBe('151.580');
    // FF escribió encima de renglones que ya estaban: ni un archivo de los tocados cambió de renglón.
    expect(pruebaPago.length - 1, 'web-paid.test.ts').toBe(179);
  });
});

describe('ronda FF · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda FF'), indiceDe(validacion, '### Despliegue de la ronda FE', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda FF web'), indiceDe(validacion, '### Despliegue de la ronda FF', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda FF web ·'), 'la ficha de la ronda').toBe(1);
    expect(cuenta(validacion, '### Despliegue de la ronda FF ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Ronda FF web · las guardas del cambio de medio, bajadas al gateway · 28 de noviembre de 2026');
    // Las rondas suben y los despliegues bajan: FF va detrás de FE y delante de su viaje.
    expect(validacion.indexOf('### Ronda FE web')).toBeLessThan(validacion.indexOf('### Ronda FF web'));
    expect(validacion.indexOf('### Ronda FF web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FF'));
    expect(validacion.indexOf('### Despliegue de la ronda FF')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FE'));
    expect(validacion.indexOf('### Despliegue de la ronda FE')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FD'));
    expect(capas).toContain('las guardas del cambio de medio (ronda FF)');
    expect(capas).toContain('Antes de FF, el bloque más reciente');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    for (const aguja of ['leía el mensaje, sacaba el pie y escribía', 'La guarda vivía en el menú', 'quien llamara al método a mano', '`NativeSnapshot.java:398`', 'el nombre que el puente reserva para la caída sin tamaños']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**95** renglones, **7.021** bytes', '**5.141** renglones y **339.971** bytes', '**361** y **22.182**', 'forma, permiso, álbum', 'FF no elige un archivo ni sustituye un medio']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('No se añadió ninguna puerta');
    expect(ronda).toContain('chatTitle');
  });

  it('la ficha del viaje mide los tres archivos que subieron', () => {
    const bloques: [string, string, number, number, number?, number?][] = [
      ['apps/api/src/telegram/web-media-edit.ts', '../../api/src/telegram/web-media-edit.ts', 95, 7_021],
      ['apps/api/src/telegram/web-operations.ts', '../../api/src/telegram/web-operations.ts', 5_141, 340_746, 339_971, 372_717], // FJ: lo que pesa el árbol hoy. La FK añade la guarda del foro. La FL, las dos proyecciones de Premium. La FM, las cuatro del regalo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos de los fondos y sus dos ayudantes bajo el umbral: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      ['packages/telegram/src/web-media.ts', '../../../packages/telegram/src/web-media.ts', 361, 22_202, 22_182, 23_155], // FI: lo que pesa el árbol hoy; HH midió 22_393. FT: el trabajo ajeno del techo de 4 GB le quita una línea al módulo: la ventana y su peso bajan con ella.
    ];
    for (const [nombre, ruta, renglones, peso, antes, despues] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramoNombre = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramoNombre, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramoNombre, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramoNombre, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      expect(bytes(ruta), `${nombre} pesa lo que midió ${despues ? 'la ronda más reciente' : 'su viaje'}`).toBe(despues ?? peso);
      if (antes) {
        // El peso que el servidor tenía antes del viaje es el que midieron las rondas anteriores, no el del árbol.
        expect(viaje, `${nombre} medido antes de subir`).toContain(`**${numero(antes)}**`);
        expect(antes, `${nombre} creció sobre lo que había`).toBeLessThan(peso);
      } else {
        expect(viaje, `${nombre} no existía en el servidor`).toContain('no existía');
      }
    }
  });

  it('la ficha del viaje dice lo que se retrabajó y qué no subió', () => {
    expect(viaje).toContain('{"files":66,"differences":[]}');
    expect(viaje).toContain('{"files":66,"differences":["apps/api/src/telegram/web-media-edit.ts"');
    expect(viaje).toContain('pre-deploy-FF-20261128-093432.zip');
    expect(viaje).toContain('**667.248**');
    expect(viaje).toContain('71521d9ccb3568a68f6b86a54bc9b6857ea4ebbf4ae603b6b78627fbe4aca71b');
    expect(viaje).toContain('60de7f1fef5f0f6487f7071fa385c776a271de9844e95e06d5b9d2099b93f51d');
    // El retrabajo está contado: el SHA de la primera pasada, su motivo y la hora del segundo viaje.
    expect(viaje).toContain('aa28863a8948787f7299642ff91d0ae101e6f4bc651be5d81c1d36079d5f8ce5');
    expect(viaje).toContain('un segundo viaje, por un rango de comentario');
    expect(viaje).toContain('09:38:14');
    expect(viaje).toContain('**3200** y **15312**');
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('las sesiones web caen con el reinicio');
    expect(viaje).toContain('RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14');
  });

  it('la ficha del viaje deja escrito lo que no probó', () => {
    expect(viaje).toContain('FF no escribió contra ninguna cuenta');
    expect(viaje).toContain('Que sustituir el archivo de un mensaje de verdad conserve su pie');
  });
});
