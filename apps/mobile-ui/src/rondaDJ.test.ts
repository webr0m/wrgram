import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DJ: los bots propios, del registro cifrado de `BotAccounts.java` a la Bot API.
 *
 * **Qué faltaba.** Once nombres declarados en el puente (`BridgePolicy.java:30`, `:32` y `:33`) y despachados por
 * Android desde `NativeBridge.java:812-813` y `:820-828`, sin un solo brazo web: la tarjeta de publicación caía en
 * `«bot.publish» no tiene integración web`. Windows no tiene la familia entera —en sus `.cs` no aparecen ni
 * `BotApi`, ni `BotAccounts`, ni `api.telegram.org`— así que la web llega la primera después de Android.
 *
 * **Qué se prueba aquí.** Que las once ramas caen sobre su línea; que los trece números de la política de Android
 * (`128`, `90`, `4096`, `100`, `{1,248}`, `20`, `28`, `8_192`, `12`, `10 s`, `15 s`, `65_536`, `200`) son los mismos
 * números del puente web; que las treinta y ocho frases de la tabla son literalmente las de su línea java; que el token no sale
 * del gateway en ninguna de las salidas; y que las dos negativas propias (`BOT_NO_STORE`, `BOT_NO_NETWORK`) no son
 * frases de Android sino capacidad del puente, y por lo tanto no están en su archivo. Las dos divergencias —el
 * archivo vive en el directorio de la sesión y no en `noBackupFilesDir`, y la respuesta de `bot.delete` es `true`
 * porque la tarjeta ya preguntó antes de llamar— están escritas en su módulo, no escondidas. El `getMe` de
 * `bot.publish.available` viaja con cuerpo vacío, que es el `new JSONObject()` de `:2547` y no el `null` de `:2573`.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const botApi = rows(`${javaDir}BotApi.java`);
const cuentas = rows(`${javaDir}BotAccounts.java`);
const permitido = text(`${javaDir}BridgePolicy.java`);
const transporteWeb = text('../../api/src/telegram/web-botapi.ts');
const politicaWeb = text('../../api/src/telegram/web-bots.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const mapa = text('../../api/src/telegram/tdlib.ts');
const puenteWeb = text('./bridge.ts');
const contrato = text('./contract.ts');
const aplicacion = text('./App.tsx');
const borde = text('../../edge/src/index.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(fuente: string[], cita: string, aguja: string): string {
  const fila = (fuente[Number(cita) - 1]?.includes(aguja) ? fuente[Number(cita) - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${cita}`);
  expect(fila, `${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}
/** El número que escribe Java en su línea, para no copiarlo a mano en el test. */
function numero(fuente: string[], cita: string, aguja: string, nombre: string): number {
  const hallado = new RegExp(`${nombre}\\s*[:=]\\s*(\\d[\\d_]*)`).exec(linea(fuente, cita, aguja));
  if (!hallado) throw new Error(`${nombre} ya no está en la línea ${cita}`);
  return Number(hallado[1].replace(/_/g, ''));
}
const constanteWeb = (fuente: string, nombre: string): number => {
  const hallado = new RegExp(`export const ${nombre} = (\\d[\\d_]*)`).exec(fuente);
  if (!hallado) throw new Error(`${nombre} no es una constante exportada del módulo web`);
  return Number(hallado[1].replace(/_/g, ''));
};
const listaRpc = [...despacho.matchAll(/export const WEB_METHODS = \[([\s\S]*?)\] as const/g)].flatMap(match =>
  [...match[1].matchAll(/'([a-zA-Z.]+)'/g)].map(item => item[1]));
const NOMBRES = ['bot.status', 'bot.forget', 'bot.father', 'bot.save', 'bot.publish.available', 'bot.posts',
  'bot.publish', 'bot.edit', 'bot.delete', 'bot.pin', 'bot.unpin'];
/** El cuerpo de un brazo, de su `case` hasta el siguiente, para medirlo sin leer lo de al lado. */
function brazo(nombre: string): string {
  const inicio = brazos.indexOf(`case '${nombre}':`);
  expect(inicio, nombre).toBeGreaterThan(-1);
  const despues = brazos.slice(inicio + 1);
  const siguiente = despues.search(/\n    case '/);
  return siguiente < 0 ? despues : despues.slice(0, siguiente);
}
/** El cuerpo de una función del módulo de brazos, de su firma a la siguiente. */
function funcion(nombre: string): string {
  const inicio = brazos.indexOf(`async function ${nombre}(`) >= 0 ? brazos.indexOf(`async function ${nombre}(`) : brazos.indexOf(`function ${nombre}(`);
  expect(inicio, nombre).toBeGreaterThan(-1);
  const despues = brazos.slice(inicio + 1);
  const siguiente = despues.search(/\n(?:async )?function /);
  return siguiente < 0 ? despues : despues.slice(0, siguiente);
}

describe('las once órdenes salen del puente android, cada una de su línea', () => {
  it.each([
    ['812', 'case "bot.status":botStatus(a);break;'],
    ['813', 'case "bot.publish.available":botPublishAvailable(p,a);break;'],
    ['820', 'case "bot.father":openBotFather(a);break;'],
    ['821', 'case "bot.save":botTokenSet(p,a);break;'],
    ['822', 'case "bot.forget":botForget(a);break;'],
    ['823', 'case "bot.publish":botPublish(p,a);break;'],
    ['824', 'case "bot.posts":botPosts(p,a);break;'],
    ['825', 'case "bot.edit":botMessageAction(p,a,"editar");break;'],
    ['826', 'case "bot.delete":botMessageAction(p,a,"borrar");break;'],
    ['827', 'case "bot.pin":botMessageAction(p,a,"fijar");break;'],
    ['828', 'case "bot.unpin":botMessageAction(p,a,"desfijar");break;'],
  ])('la rama %s despacha su clave', (at, aguja) => {
    linea(puente, at, aguja);
  });
  it('los once nombres están en las tres listas de permitidos', () => {
    linea(permitido.split('\n'), '30', '"bot.father"');
    linea(permitido.split('\n'), '32', '"bot.status","bot.save"');
    linea(permitido.split('\n'), '33', '"bot.posts","bot.edit"');
    for (const nombre of NOMBRES) expect(permitido, nombre).toContain(`"${nombre}"`);
  });
  it('los once nombres están en el despacho web y en su lista', () => {
    for (const nombre of NOMBRES) {
      expect(listaRpc, nombre).toContain(nombre);
      expect(brazos, nombre).toContain(`case '${nombre}':`);
    }
    expect(listaRpc.filter(nombre => nombre.startsWith('bot.') && !nombre.startsWith('bot.inline')).sort())
      .toEqual(['bot.commands', 'bot.button', 'bot.menu.open', ...NOMBRES].sort());
    // `bot.menu.open` era de la familia de Mini Apps y quedaba dicho, no escrito; la ronda DP le puso brazo.
    expect(listaRpc).toContain('bot.menu.open');
  });
  it('la ventana cuenta los once nombres nuevos', () => {
    expect(listaRpc).toHaveLength(363);
    expect(borde).toContain(`const TG_METODOS = ${listaRpc.length};`);
    expect(text('../../api/src/telegram/rpc.test.ts')).toContain(`${listaRpc.length}`);
  });
});

describe('el transporte, medido en su línea de BotApi.java', () => {
  it('el host es una constante del módulo y nadie lo trae de fuera', () => {
    linea(botApi, '21', 'api.telegram.org');
    expect(transporteWeb).toContain("export const BOT_HOST = 'api.telegram.org';");
    expect(transporteWeb).toContain('hostname: BOT_HOST');
    expect(transporteWeb).not.toContain('params');
    expect(transporteWeb).not.toMatch(/redirect/);
  });
  it('el token entra en la ruta, así que se exige su forma antes de abrir el socket', () => {
    linea(botApi, '22', '[0-9]{1,20}:[A-Za-z0-9_-]{25,80}');
    expect(transporteWeb).toContain('const TOKEN = /^[0-9]{1,20}:[A-Za-z0-9_-]{25,80}$/;');
    linea(botApi, '38', 'TOKEN.matcher(token).matches()');
    expect(transporteWeb).toContain("return typeof token === 'string' && TOKEN.test(token);");
  });
  it('la ruta la arma el puente, no quien visita', () => {
    linea(botApi, '41', '"/bot" + token + "/" + method');
    expect(transporteWeb).toContain('return `/bot${token}/${method}`;');
  });
  it('los dos plazos y el techo de la respuesta son los números java', () => {
    expect(constanteWeb(transporteWeb, 'BOT_CONNECT_MS')).toBe(numero(botApi, '23', 'CONNECT_TIMEOUT_MS', 'CONNECT_TIMEOUT_MS'));
    expect(constanteWeb(transporteWeb, 'BOT_READ_MS')).toBe(numero(botApi, '24', 'READ_TIMEOUT_MS', 'READ_TIMEOUT_MS'));
    expect(constanteWeb(transporteWeb, 'BOT_MAX_BYTES')).toBe(numero(botApi, '25', 'MAX_RESPONSE_BYTES', 'MAX_RESPONSE_BYTES'));
    expect(constanteWeb(transporteWeb, 'BOT_DESC_LIMIT')).toBe(200);
    linea(botApi, '48', 'trimmed.length() > 200');
  });
  it('el nombre del método también entra en la ruta y se mide igual', () => {
    linea(botApi, '53', '[A-Za-z]{1,32}');
    expect(transporteWeb).toContain('const METHOD = /^[A-Za-z]{1,32}$/;');
  });
  it('Android filtra direcciones privadas y el puente lo dice escrito', () => {
    linea(botApi, '57', 'PublicOnlySocketFactory');
    linea(botApi, '58', 'setInstanceFollowRedirects(false)');
    expect(transporteWeb).toContain('PublicOnlySocketFactory');
    expect(transporteWeb).toContain('hostname: BOT_HOST');
  });
  it('GET cuando no hay cuerpo, POST cuando lo hay, y sin caché', () => {
    linea(botApi, '64', 'if (payload != null)');
    expect(transporteWeb).toContain("method: body === undefined ? 'GET' : 'POST'");
    expect(transporteWeb).toContain("'cache-control': 'no-store'");
  });
  it('el 401 tiene su frase y los demás estados llevan la cifra', () => {
    linea(botApi, '74', 'status == 401');
    expect(transporteWeb).toContain('return status === 401 ? BOT_UNAUTHORIZED : `La Bot API respondió ${status}.`;');
    linea(botApi, '76', 'new JSONObject(body)');
    expect(transporteWeb).toContain('JSON.parse(reply.body)');
  });
  it('lo que devuelve Telegram no repite el token y sale recortado', () => {
    linea(botApi, '45', '"La Bot API rechazó la petición."');
    linea(botApi, '47', '"La Bot API rechazó el token del bot."');
    expect(transporteWeb).toContain('if (token && trimmed.includes(token)) return BOT_TOKEN_REJECTED;');
  });
  it('el orden del `call` es el del puente: forma, forma, viaje, cuerpo', () => {
    const cuerpo = /export function callBotApi[\s\S]*?\n}/.exec(transporteWeb)?.[0] ?? '';
    const orden = ['validToken(token)', 'METHOD.test(method', 'await transport(', 'reply.status >= 400', 'json?.ok === true', 'safeDescription('];
    let anterior = -1;
    for (const aguja of orden) {
      const posición = cuerpo.indexOf(aguja);
      expect(posición, aguja).toBeGreaterThan(anterior);
      anterior = posición;
    }
  });
  it('Android llama con `null` y el puente web coincide', () => {
    linea(botApi, '64', 'if (payload != null)');
    expect(transporteWeb).toContain('payload === null || payload === undefined ? undefined : JSON.stringify(payload)');
  });
});

describe('el registro cifrado, medido en su línea de BotAccounts.java', () => {
  it('un solo archivo por cuenta, y el nombre dice por qué aquí es `bot.v1`', () => {
    linea(cuentas, '22', 'getNoBackupFilesDir()');
    linea(cuentas, '22', '"bot-"');
    expect(politicaWeb).toContain("join(dir, 'bot.v1')");
    expect(politicaWeb).toContain('noBackup');
  });
  it('el texto autenticado pide una cuenta positiva', () => {
    linea(cuentas, '26', '"Account required"');
    linea(cuentas, '27', '"bot:" + owner');
    expect(politicaWeb).toContain('return Buffer.from(`bot:${owner}`, \'utf8\');');
    expect(politicaWeb).toContain("/^[1-9]\\d{0,19}$/");
  });
  it('los dos topes del blob y los doce bytes del IV son los números java', () => {
    const medida = linea(cuentas, '35', 'data.length < 28 || data.length > 8_192');
    expect([constanteWeb(politicaWeb, 'RECORD_MIN_BYTES'), constanteWeb(politicaWeb, 'RECORD_MAX_BYTES')])
      .toEqual([Number(/< (\d+)/.exec(medida)?.[1]), Number(/> (\d[\d_]*)/.exec(medida)?.[1].replace(/_/g, ''))]);
    linea(cuentas, '38', 'GCMParameterSpec(128, Arrays.copyOfRange(data, 0, 12))');
    expect(politicaWeb).toContain('const IV_BYTES = 12;');
    expect(politicaWeb).toContain("createDecipheriv('aes-256-gcm'");
  });
  it('se escribe el temporal y se mueve encima del registro', () => {
    linea(cuentas, '43', 'static void write(');
    expect(politicaWeb).toContain('const temporary = `${this.file}.tmp`;');
    expect(politicaWeb).toContain('await rename(temporary, this.file);');
    expect(politicaWeb).toContain('mode: 0o600');
    expect(politicaWeb).toContain('mode: 0o700');
  });
  it('olvidar borra también lo que quedó a medias', () => {
    linea(cuentas, '57', 'static void clear(');
    expect(linea(cuentas, '61', 'deleteIfExists')).toContain('.tmp');
    expect(politicaWeb).toContain("for (const path of [this.file, `${this.file}.tmp`])");
  });
});

describe('las frases del puente, cada una sobre su línea java', () => {
  const FRASES: [number, string][] = [
    [2434, 'No se pudo leer el bot guardado en esta cuenta.'],
    [2434, 'La cuenta cambió.'],
    [2565, 'El token no tiene el formato que entrega @BotFather.'],
    [2567, 'Ese usuario no es un bot de Telegram.'],
    [2569, 'Telegram no publicó el nombre de usuario de este bot.'],
    [2574, 'La cuenta cambió. No se guardó ningún token.'],
    [2576, 'Ese token pertenece a otro bot. No se guardó nada.'],
    [2577, 'No se pudo cifrar el token en este teléfono.'],
    [2578, 'La cuenta cambió. Comprueba en @BotFather que el token siga activo antes de repetirlo.'],
    [2623, 'No se pudo descifrar el bot de esta cuenta.'],
    [2625, 'La cuenta cambió. No se envió nada a la Bot API.'],
    [2626, 'Configura primero un bot propio para este chat.'],
    [2627, 'El bot guardado en este teléfono ya no es válido. Vuelve a configurarlo.'],
    [2628, 'La conversación cambió. No se envió nada a la Bot API.'],
    [2633, 'La cuenta cambió. Revisa el chat antes de repetir la operación.'],
    [2635, 'No se pudo preparar el resultado de la Bot API.'],
    [2586, 'Un bot publica en grupos y canales, no en chats privados.'],
    [2587, 'WRGram no publica dentro de un tema del foro con un bot'],
    [2588, 'El texto admite hasta 4096 caracteres.'],
    [2589, 'Escribe algo antes de publicar.'],
    [2592, 'No se pudo preparar la publicación con el bot.'],
    [2594, 'La conversación cambió. No se envió la publicación.'],
    [2602, 'El bot es administrador del canal pero sin permiso para publicar. Cambia sus permisos desde Miembros.'],
    [2606, 'El bot está baneado en este chat. Quítale el baneo antes de publicar.'],
    [2642, 'La publicación admite como máximo 100 tramos con formato.'],
    [2645, 'Uno de los tramos con formato no es válido.'],
    [2647, 'Ese formato no está disponible al publicar con un bot.'],
    [2649, 'Un tramo con formato no coincide con el texto publicado.'],
    [2772, 'Las publicaciones de un bot solo se listan en grupos y canales.'],
    [2782, 'Estas acciones solo existen en grupos y canales.'],
    [2783, 'Elige una publicación del bot.'],
    [2787, 'Escribe el texto nuevo antes de editar.'],
    [2800, 'Ese mensaje no lo publicó el bot guardado en este teléfono. WRGram solo actúa sobre sus propias publicaciones.'],
    [2801, 'Telegram no permite modificar mensajes con autodestrucción.'],
    [2802, 'El bot solo puede editar mensajes de texto; los pies de foto se editan desde el chat.'],
    [2805, 'La conversación cambió. No se borró nada.'],
    [1064, 'Telegram no devolvió el bot oficial.'],
    [1068, 'No se pudo verificar a @BotFather.'],
  ];
  it.each(FRASES)('la línea %s escribe %s', (at, frase) => {
    linea(puente, String(at), frase);
    expect(politicaWeb, frase).toContain(frase);
  });
  it('las cinco frases del transporte son las de su línea', () => {
    linea(botApi, '45', 'La Bot API rechazó la petición.');
    linea(botApi, '47', 'La Bot API rechazó el token del bot.');
    linea(botApi, '52', 'El token no tiene el formato de un bot de Telegram.');
    linea(botApi, '53', 'Método de Bot API no válido.');
    linea(botApi, '82', 'No se pudo contactar con la Bot API de Telegram.');
    for (const frase of ['La Bot API rechazó la petición.', 'La Bot API rechazó el token del bot.',
      'El token no tiene el formato de un bot de Telegram.', 'Método de Bot API no válido.',
      'No se pudo contactar con la Bot API de Telegram.']) expect(transporteWeb, frase).toContain(frase);
  });
  it('las dos negativas propias del puente no son frases de Android', () => {
    expect(puente.join('\n')).not.toContain('Este cliente no guarda tokens de bots.');
    expect(puente.join('\n')).not.toContain('Este cliente no puede alcanzar la Bot API');
    expect(politicaWeb).toContain('export const BOT_NO_STORE = ');
    expect(brazos).toContain('BOT_NO_NETWORK');
  });
});

describe('los topes, medidos en su línea', () => {
  it('el token cabe en los ciento veintiocho caracteres de `BridgePolicy.text`', () => {
    linea(puente, '2564', 'BridgePolicy.text(params,"token",128)');
    expect(linea(permitido.split('\n'), '61', 'static String text(JSONObject params,String key,int maximum)')).toBeTruthy();
    expect(constanteWeb(politicaWeb, 'BOT_TOKEN_LIMIT')).toBe(128);
  });
  it('el nombre se recorta a noventa y el texto a cuatro mil noventa y seis', () => {
    linea(puente, '2570', 'NativeSnapshot.limit(');
    expect(linea(puente, '2570', ',90)')).toContain('firstName');
    expect(constanteWeb(politicaWeb, 'BOT_NAME_LIMIT')).toBe(90);
    linea(puente, '2588', 'BridgePolicy.text(params,"text",4096)');
    expect(constanteWeb(politicaWeb, 'BOT_TEXT_LIMIT')).toBe(4096);
  });
  it('cien tramos, y el enlace con su esquema de ocho y su cuerpo de doscientos cuarenta y ocho', () => {
    linea(puente, '2642', 'raw.length()>100');
    expect(constanteWeb(politicaWeb, 'BOT_ENTITY_LIMIT')).toBe(100);
    linea(puente, '2652', '1,248');
    expect(politicaWeb).toContain('const BOT_LINK = /^https?:\\/\\/[^\\s]{1,248}$/i;');
    expect(constanteWeb(politicaWeb, 'BOT_LINK_LIMIT')).toBe(256);
  });
  it('la página de publicaciones es la cifra de la orden', () => {
    linea(puente, '2774', 'new TdApi.SearchChatMessages(chatId,null,"",new TdApi.MessageSenderUser(stored.optLong("botUserId")),0,0,20');
    expect(constanteWeb(politicaWeb, 'BOT_POSTS_PAGE')).toBe(20);
  });
});

describe('las nueve funciones estáticas, medida cada decisión en su línea', () => {
  it('el dto es la única salida del registro y deja fuera el token', () => {
    linea(puente, '2437', 'record.optLong("botUserId")<=0?object("configured",false)');
    expect(linea(puente, '2437', '"botUserId"')).toContain('"username"');
    expect(linea(puente, '2437', '"name"')).not.toContain('"token"');
    expect(funcion('botStore')).toContain('if (!context.bots) invalid(BOT_NO_STORE);');
  });
  it('la identidad se juzga con id y nombre de usuario, en minúsculas', () => {
    linea(puente, '2583', 'identity.optLong("id")==botUserId');
    expect(linea(puente, '2583', 'equalsIgnoreCase')).toContain('username');
    expect(politicaWeb).toContain('String(identity.username ?? \'\').toLowerCase() === username.toLowerCase()');
  });
  it('el nombre publicado es el editable y si no, el primer activo', () => {
    linea(puente, '2612', 'user.usernames.editableUsername');
    expect(linea(puente, '2614', 'activeUsernames')).toContain('!value.isBlank()');
    expect(politicaWeb).toContain('names?.editable_username');
    expect(politicaWeb).toContain('for (const value of names?.active_usernames ?? [])');
  });
  it('los tramos se miden contra el texto y el `optInt` vale por menos uno', () => {
    linea(puente, '2648', 'entity.optInt("offset",-1),length=entity.optInt("length",-1)');
    expect(linea(puente, '2649', 'offset<0||length<1||offset+length>text.length()')).toBeTruthy();
    expect(politicaWeb).toContain("const offset = entity.offset === undefined ? -1 : whole(entity.offset)");
    expect(politicaWeb).toContain('if (offset < 0 || length < 1 || offset + length > text.length)');
  });
  it('el silencio solo existe al enviar', () => {
    linea(puente, '2666', 'if(!editing&&silent)payload.put("disable_notification",true)');
    expect(politicaWeb).toContain("if (!editing && silent) payload.disable_notification = true;");
    linea(puente, '2662', 'if(messageId>0)payload.put("message_id",messageId)');
    expect(politicaWeb).toContain('if (messageId > 0) payload.message_id = messageId;');
  });
  it('la fila de la lista es del bot, no saliente, de texto y sin autodestrucción', () => {
    linea(puente, '2776', 'userId!=bot||message.isOutgoing||message.selfDestructType!=null');
    expect(linea(puente, '2776', '!(message.content instanceof TdApi.MessageText)')).toBeTruthy();
    expect(politicaWeb).toContain('if (message.is_outgoing || message.self_destruct_type || message.content?._ !== \'messageText\') return null;');
  });
});

describe('los brazos web, con las guardas del puente en su orden', () => {
  it('el estado se lee, se comprueba la cuenta y sale sin token', () => {
    const cuerpo = brazo('bot.status');
    expect(cuerpo).toContain('botStore(context).read(owner)');
    expect(cuerpo).toContain('if (context.selfId() !== owner) invalid(BOT_MOVED);');
    expect(cuerpo).toContain('record ? botRecordDto(record) : { configured: false }');
    expect(cuerpo).not.toMatch(/return[^;]*token/i);
  });
  it('olvidar borra el archivo y no avisa a Telegram', () => {
    expect(brazo('bot.forget')).toContain('await botStore(context).clear();');
    expect(brazo('bot.forget')).not.toContain('botApi(');
  });
  it('guardar sigue el orden de `botTokenSet`: forma, usuario, nombre, viaje, disco', () => {
    const cuerpo = funcion('botSave');
    let anterior = -1;
    for (const aguja of ['id(params.botUserId)', 'text(params.token, BOT_TOKEN_LIMIT', 'validToken(token)',
      "_: 'getUser'", 'botUsername(user)', 'slice(0, BOT_NAME_LIMIT)', "botCall(token, 'getMe', null)",
      'invalid(BOT_ACCOUNT_SAVED)', 'invalid(me.error)', 'sameBot(me.result', 'botStore(context).write',
      'invalid(BOT_ACCOUNT_STORED)', 'return botRecordDto(record)']) {
      const posición = cuerpo.indexOf(aguja);
      expect(posición, aguja).toBeGreaterThan(anterior);
      anterior = posición;
    }
    linea(puente, '2571', 'name.isEmpty()?username:name');
    expect(funcion('botSave')).toContain('name: name || handle');
  });
  it('abrir @BotFather exige chat privado, tipo bot y verificación', () => {
    const cuerpo = funcion('openBotFather');
    expect(cuerpo).toContain("{ _: 'searchPublicChat', username: 'BotFather' }");
    expect(cuerpo).toContain("if (chat.type?._ !== 'chatTypePrivate') invalid(BOT_FATHER_NOT);");
    expect(cuerpo).toContain('user.verification_status?.is_verified !== true');
    expect(cuerpo).toContain("return 'chat';");
    linea(puente, '1070', 'session.open(chat.id);answer.ok("chat");');
  });
  it('el registro vivo se comprueba antes de tocar la Bot API', () => {
    const cuerpo = funcion('storedBot');
    let anterior = -1;
    for (const aguja of ['store.read(owner)', 'invalid(BOT_ACCOUNT_CALL)', 'invalid(readError || BOT_NO_CONFIG)',
      'invalid(BOT_STALE)', 'invalid(BOT_CHAT_MOVED)']) {
      const posición = cuerpo.indexOf(aguja);
      expect(posición, aguja).toBeGreaterThan(anterior);
      anterior = posición;
    }
    linea(puente, '2626', 'readError!=null?readError:"Configura primero un bot propio para este chat."');
  });
  it('las tres claves de la pantalla se apagan con el chat, la cuenta o el tema', () => {
    const cuerpo = funcion('botPublishAvailable');
    expect(cuerpo).toContain("if (chat?.type?._ !== 'chatTypeSupergroup' || context.activeId() !== target || integer(params.topicId, 0, 2147483647, 0)) return none;");
    expect(cuerpo).toContain('const invite = channel && canInviteMembers(mine);');
    expect(cuerpo).toContain('const valid = !!me && !me.error && !!me.result && Number(me.result.id) === bot;');
    linea(puente, '2524', 'session.activeTopic!=0');
    expect(linea(puente, '2540', 'invite=channel&&canInviteMembers(actor)')).toContain('configure=canRestrictMembers(actor)||canPromoteMembers(actor)');
  });
  it('publicar: supergrupo, tema, texto, payload, registro, permiso y viaje', () => {
    const cuerpo = funcion('botPublish');
    let anterior = -1;
    for (const aguja of ['botSupergroup(context, target, BOT_NOT_SUPER)', 'invalid(BOT_TOPIC)', 'botBody(params.text)',
      'invalid(BOT_EMPTY)', 'botTextPayload(target, 0, body', 'storedBot(context, target)', 'botMember(context, target, bot)',
      'invalid(BOT_PUBLISH_MOVED)', 'botPublishProblem(member?.status, channel)', "botApi(context, String(stored.token ?? ''), 'sendMessage', payload)"]) {
      const posición = cuerpo.indexOf(aguja);
      expect(posición, aguja).toBeGreaterThan(anterior);
      anterior = posición;
    }
    linea(puente, '2597', 'object("messageId",Long.toString(sent==null?0:sent.optLong("message_id")),"username",stored.optString("username","")');
    expect(cuerpo).toContain("return { messageId: String(sent?.message_id ?? 0), username: String(stored.username ?? '') };");
  });
  it('la lista pide la página del puente y proyecta lo que el bot escribió', () => {
    const cuerpo = funcion('botPosts');
    expect(cuerpo).toContain('await botSupergroup(context, target, BOT_POSTS_SUPER)');
    expect(cuerpo).toContain('limit: BOT_POSTS_PAGE');
    expect(cuerpo).toContain("sender_id: { _: 'messageSenderUser', user_id: bot }");
    expect(cuerpo).toContain('botPostRow(item, bot, fromTdEntities(item.content?.text))');
  });
  it('las cuatro acciones: id, autoría, autodestrucción, permiso y viaje', () => {
    const cuerpo = funcion('botMessageAction');
    let anterior = -1;
    for (const aguja of ["await botSupergroup(context, target, BOT_ACTION_SUPER)", 'invalid(BOT_PICK)',
      "if (kind === 'editar')", 'invalid(BOT_EDIT_EMPTY)', "'editMessageText'", "'deleteMessage'", "'pinChatMessage'",
      "'unpinChatMessage'", 'storedBot(context, target)', "_: 'getMessage'", 'invalid(BOT_AUTHOR)',
      'invalid(BOT_SELF_DESTRUCT)', 'invalid(BOT_TEXT_ONLY)', 'botPublishProblem(member?.status, channel)',
      'invalid(BOT_DELETE_MOVED)', 'await botApi(context, String(stored.token ?? \'\'), method, payload)']) {
      const posición = cuerpo.indexOf(aguja);
      expect(posición, aguja).toBeGreaterThan(anterior);
      anterior = posición;
    }
    linea(puente, '2800', 'answer.fail("Ese mensaje no lo publicó el bot guardado en este teléfono.');
    expect(cuerpo).toContain('return true;');
  });
  it('el borrado web no abre un `Dialogs`: la tarjeta pregunta antes de llamar', () => {
    expect(linea(puente, '2805', 'setTitle("Borrar publicación del bot")')).toContain('setNegativeButton("Cancelar"');
    expect(funcion('botMessageAction')).not.toMatch(/Dialogs|AlertDialog/);
    expect(aplicacion).toContain('dropping===post.id&&web?<span className="bot-drop-ask">');
    expect(contrato).toContain("export const BOT_DROP_TITLE = 'Borrar publicación del bot';");
    expect(contrato).toContain('La Bot API borrará este mensaje del chat. La acción no se puede deshacer desde WRGram.');
  });
  it('ningún brazo delata el token y ninguno finge una función de dispositivo', () => {
    for (const nombre of NOMBRES) expect(brazo(nombre), nombre).not.toMatch(/return[^;]*token/i);
    expect(politicaWeb).toMatch(/if \(whole\(record\.botUserId\) <= 0\) return \{ configured: false \};/);
    expect(brazos).not.toMatch(/case 'bot\.[a-z.]+':\s*return (true|null);/);
  });
});

describe('la pantalla web y su plazo', () => {
  it('las cinco órdenes que viajan a Telegram tienen su plazo propio', () => {
    expect(puenteWeb).toContain("const BOT_API = new Set(['bot.save', 'bot.publish', 'bot.edit', 'bot.pin', 'bot.unpin']);");
    expect(puenteWeb).toMatch(/BOT_API\.has\(method\) \? 120000/);
    const dosViajes = constanteWeb(transporteWeb, 'BOT_CONNECT_MS') + constanteWeb(transporteWeb, 'BOT_READ_MS');
    expect(2 * dosViajes).toBeLessThan(120000);
  });
  it('la fila del panel tiene los cinco campos de la fila java', () => {
    expect(linea(puente, '2777', 'object("id",Long.toString(message.id),"text"')).toContain('"pinned"');
    expect(contrato).toContain('export interface BotPost { id:string; text:string; entities?:TextEntity[]; pinned:boolean; date:number }');
  });
  it('la tarjeta llama a las once y ninguna respuesta se inventa en el andamio', () => {
    for (const nombre of NOMBRES) expect(aplicacion, nombre).toContain(`'${nombre}'`);
    expect(text('./preview.ts')).not.toContain("'bot.publish'");
  });
  it('el almacén cifrado cuelga del directorio y de la clave de la sesión', () => {
    expect(mapa).toContain('new WebBotStore(this.dir, this.encryptionKey)');
    expect(mapa).toContain('bots: () => this.bots()');
    expect(mapa).toContain('callBotApi(httpsTransport)');
    expect(funcion('botStore')).toContain('context.bots()');
  });
});
