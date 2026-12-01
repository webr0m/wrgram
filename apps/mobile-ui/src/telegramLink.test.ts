import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * `telegram.link` existe en Android como un router con cuadros de diálogo nativos (`NativeBridge.java:891-1010`) y
 * en Windows como un embudo MTProto que solo sabe entrar por invitación (`DesktopInviteLinks.cs`). La web tiene
 * TDLib delante, así que puede seguir a Android casi letra a letra. Esta prueba mide lo que separa un puerto
 * honesto de uno aparente: que las frases negadas sean las mismas, que los brazos sean los mismos, que ninguna
 * escritura se cuele sin la confirmación que en Android da el `Dialogs` y que al navegador no baje nada interno.
 *
 * Corre en `node`, sin DOM ni red: lo clavado aquí es el texto y la forma. El pintado de cada acción se ve en el
 * navegador con cuenta real.
 */
const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const JAVA = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';

const app = text('./App.tsx');
const bridge = text('./bridge.ts');
const contract = text('./contract.ts');
const links = text('../../api/src/telegram/web-links.ts');
const gateway = text('../../api/src/telegram/web-operations.ts');
const rpc = text('../../api/src/telegram/rpc.ts');
const native = text(`${JAVA}NativeBridge.java`);
const javaLinks = text(`${JAVA}TelegramLinks.java`);
const inviteLinks = text('../../desktop/src/WRGram.Desktop/DesktopInviteLinks.cs');

function literal(from: string, marker: string): string {
  const start = from.indexOf(marker);
  expect(start, marker).toBeGreaterThan(-1);
  const open = from.indexOf('"', start);
  const close = from.indexOf('"', open + 1);
  return from.slice(open + 1, close);
}

/** El literal de Java que está en la línea `marker`, leído de la fuente para que se vea cuándo se separa. */
const javaLiteral = (marker: string) => literal(native, marker);
/** El `public const string X = "…"` de `DesktopInviteLinks.cs`. */
const csharpLiteral = (name: string) => literal(inviteLinks, `public const string ${name} = "`);
/** El mismo texto escrito como cadena de una comilla, que es como está declarado en `web-links.ts`. */
const tsLiteral = (value: string) => `'${value}'`;

// El brazo entero, recortado entre su firma y el cierre de la función: todo lo que sigue mide ese texto.
const telegramLink = gateway.slice(indiceDe(gateway, 'async function telegramLink('), indiceDe(gateway, '/** `AccountSafetyPolicy.owner`', 0, 'cierre'));

describe('el enlace de Telegram de la web sigue a Android', () => {
  it('despacha los once brazos que Android reconoce', () => {
    const router = native.slice(indiceDe(native, 'private void handleTelegramLink'), indiceDe(native, 'sink.fail("Este enlace de Telegram no se puede abrir', 0, 'cierre'));
    const tipos = [...router.matchAll(/instanceof TdApi\.(InternalLinkType[A-Za-z]+)/g)].map(m => m[1][0].toLowerCase() + m[1].slice(1));
    expect(tipos).toHaveLength(11);
    for (const tipo of tipos) expect(links, tipo).toContain(`${tipo}:`);
    for (const key of [...links.matchAll(/(internalLinkType[A-Za-z]+): '/g)].map(m => m[1])) {
      expect(tipos, key).toContain(key);
    }
    // Ningún brazo se abre sin preguntar: `getInternalLinkType` es la única puerta, igual que en Android.
    expect(native).toContain('session.perform(new TdApi.GetInternalLinkType(link)');
    expect(telegramLink).toContain("{ _: 'getInternalLinkType', link }");
    expect(telegramLink).toContain('default: invalid(LINK_UNSUPPORTED);');
    expect(links).toContain(`export const LINK_UNSUPPORTED = ${tsLiteral(javaLiteral('sink.fail("Este enlace de Telegram no se puede abrir'))};`);
  });

  it('niega con las frases de Android, carácter a carácter', () => {
    const frases: Array<[string, string]> = [
      ['LINK_NOT_TELEGRAM', 'sink.fail("Solo se admiten enlaces de Telegram'],
      ['LINK_STALE', 'sink.fail("La cuenta cambió. Vuelve a intentarlo.'],
      ['LINK_UNPAID', 'sink.fail("Este enlace requiere un token de pago'],
      ['LINK_DRAFT', 'sink.fail("Este enlace incluye un borrador.'],
      ['LINK_BAD_USER', 'sink.fail("El enlace no contiene un usuario válido.'],
      ['LINK_BAD_BOT', 'sink.fail("El enlace no contiene un bot válido.'],
      ['LINK_NOT_BOT', 'sink.fail("El enlace no apunta a un bot.'],
      ['LINK_BAD_MESSAGE', 'sink.fail("El enlace de mensaje no es válido.'],
      ['LINK_NO_MESSAGE', 'sink.fail("No se encontró el mensaje o no tienes acceso'],
      ['LINK_BAD_STORY', 'sink.fail("El enlace no contiene una historia válida.'],
      ['LINK_BAD_BOOST', 'sink.fail("El enlace de impulso no es válido.'],
      ['LINK_NO_BOOST', 'sink.fail("Ese enlace de impulso no apunta a un chat accesible'],
      ['LINK_NOT_SUPER', 'sink.fail("Los impulsos solo existen en supergrupos'],
      ['LINK_UNKNOWN', 'static final String MEMBERSHIP_UNKNOWN = '],
    ];
    for (const [clave, marker] of frases) {
      expect(links, clave).toContain(`export const ${clave} = ${tsLiteral(javaLiteral(marker))};`);
    }
    // Windows ya decía «no es pagable en este host»; la web repite la frase cambiándole el host, y el resultado
    // sigue siendo una negativa: ningún enlace de cobro llega a escribir nada.
    expect(telegramLink).toContain('if (linkPaid(info)) invalid(LINK_PAID);');
    expect(links).toContain(csharpLiteral('Paid').replace(' en Windows ', ' en la web '));
    expect(links).toContain(csharpLiteral('Unknown'));
  });

  it('los techos vienen de `TelegramLinks.java` y de los `limit` del diálogo', () => {
    expect(javaLinks).toContain('value.length() > 2048');
    expect(links).toContain('export const LINK_URL = 2048;');
    expect(javaLinks).toContain('path.length() > 1024 || query != null && query.length() > 1024');
    expect(links).toContain('export const LINK_PATH = 1024;');
    expect(javaLinks).toContain('!"https".equals(scheme) || !("t.me".equals(host) || "telegram.me".equals(host) || "telegram.dog".equals(host))');
    expect(links).toContain("export const LINK_HOSTS = ['t.me', 'telegram.me', 'telegram.dog'];");
    // `TelegramLinks` rechaza userinfo y puerto explícito; `Uri.Port` de C# responde 443 aunque no venga, así que la
    // web compara contra el puerto del esquema en vez de confiar en el valor por defecto del analizador.
    expect(javaLinks).toContain('uri.getRawUserInfo() != null || uri.getPort() != -1');
    expect(links).toContain("host.includes('@') || host.includes(':')");
    expect(native).toContain('BridgePolicy.text(params,"url",2048)');
    expect(bridge).toContain("'message.link', 'telegram.link',");
    expect(native).toContain('NativeSnapshot.limit(info.title,120)');
    expect(links).toContain('export const LINK_TITLE = 120;');
    expect(native).toContain('NativeSnapshot.limit(chat.title==null?"":chat.title,180)');
    expect(links).toContain('export const LINK_BOOST_TITLE = 180;');
    expect(native).toContain('username.matches("[A-Za-z0-9_]{3,32}")');
    expect(links).toContain('/^[A-Za-z0-9_]{3,32}$/');
  });

  it('solo escribe después de la confirmación que en Android da el botón', () => {
    const preview = telegramLink.indexOf('if (!confirmed) return linkInvitePreview(info);');
    const botPreview = telegramLink.indexOf("if (!confirmed) return { action: 'bot_preview', title, parameter: parameter !== '' };");
    expect(preview).toBeGreaterThan(-1);
    expect(botPreview).toBeGreaterThan(-1);
    expect(preview).toBeLessThan(telegramLink.indexOf("'joinChatByInviteLink'"));
    expect(botPreview).toBeLessThan(telegramLink.indexOf("'sendBotStartMessage'"));
    // Las dos escrituras del router son exactamente las que Android esconde detrás de un diálogo.
    expect(native).toContain('setPositiveButton(action,(d,w)->joinConfirmedInvite(');
    expect(native).toContain('setPositiveButton("Abrir y enviar /start",(d,w)->session.perform(new TdApi.SendBotStartMessage');
    expect(native).toContain('setNegativeButton("Cancelar",(d,w)->sink.ok(null))');
    // Instalar el pack de un enlace también escribe; sin ese cuadro, la web se queda en enseñarlo.
    expect(telegramLink).not.toContain('changeStickerSet');
    expect(telegramLink).toContain("case 'sticker': {");
    expect(telegramLink).toContain("return { action: 'sticker', title: String(set.title ?? '') || name, installed: set.is_installed === true };");
    expect(telegramLink).not.toContain('createNewBot');
  });

  it('la pantalla tiene a dónde mandar cada acción que el puente puede devolver', () => {
    const pantalla = app.slice(indiceDe(app, 'function handleTelegramLinkResult'), indiceDe(app, 'function navigate(next:Page)', 0, 'cierre'));
    const explicitas = [...pantalla.matchAll(/case '([a-z_]+)':/g)].map(m => m[1]);
    const acciones = [...new Set([...telegramLink.matchAll(/action: '([a-z_]+)'/g)].map(m => m[1]))].sort();
    expect(acciones).toEqual(['boost', 'bot', 'bot_preview', 'chat', 'invite', 'join_declined', 'join_guard', 'message', 'request_sent', 'saved', 'search', 'settings', 'sticker', 'story']);
    // Cuatro viven del ramo por defecto («Abriendo título…» y a la conversación): el puente ya abrió el chat, igual
    // que en Android, donde esas acciones solo llaman a `session.open`.
    const ramo = ['chat', 'saved', 'bot', 'invite'];
    for (const accion of acciones) expect(explicitas.includes(accion) || ramo.includes(accion), accion).toBe(true);
    // Y el ramo no se usa para nada que escriba: las dos que confirman tienen su `case` propio.
    expect(explicitas).toContain('invite_preview');
    expect(explicitas).toContain('bot_preview');
    expect(links).toContain("action: 'invite_preview'");
  });

  it('el paso de confirmación repite el enlace con `confirmed` y dice lo mismo que Android', () => {
    expect(app).toContain("'telegram.link',{url,confirmed:true}");
    expect(app.match(/'telegram.link',\{url,confirmed:true\}/g)).toHaveLength(2);
    for (const frase of [
      'Se abrirá el chat con ',
      ' con su parámetro de enlace.',
      'Se enviará una solicitud de ingreso; los administradores deben aprobarla.',
      'Telegram registrará tu ingreso al confirmar.',
    ]) {
      expect(native, frase).toContain(frase);
      expect(app, frase).toContain(frase);
    }
    expect(native).toContain('.setTitle("Invitación a Telegram")');
    expect(app).toContain("'Invitación a Telegram'");
    expect(native).toContain('.setTitle("Abrir bot")');
    expect(app).toContain("'Abrir bot'");
    expect(native).toContain('info.createsJoinRequest?"Solicitar unirme":"Unirme"');
    expect(app).toContain("approval?'Solicitar unirme':'Unirme'");
    expect(app).toContain("'Abrir y enviar /start'");
    expect(contract).toContain('parameter?:boolean');
  });

  it('no baja al navegador ningún enlace interno ni identificador de TDLib', () => {
    // El `hash` de la invitación solo existe dentro del puente: entra como campo de la consulta a TDLib y nunca
    // sale en el objeto que recibe la pantalla.
    expect((telegramLink.match(/invite_link: invite/g) ?? []).length).toBe(2);
    expect(/return \{[^}]*invite_link/.test(telegramLink)).toBe(false);
    // Lo mismo con el resto del interno: el puente lee `start_parameter`, `chat_username` y compañía para actuar,
    // pero ninguna de esas claves sale hacia la pantalla.
    expect(/return \{[^}]*start_parameter/.test(telegramLink)).toBe(false);
    expect(/return \{[^}]*_username/.test(telegramLink)).toBe(false);
    const devuelto = (telegramLink.match(/return \{[^}]*\}/g) ?? []).join('\n');
    expect(devuelto).not.toMatch(/[a-z]+_[a-z]+:/);
    expect(devuelto).toContain("parameter: parameter !== ''");
    const dto = contract.slice(indiceDe(contract, 'export interface TelegramLinkResult'), indiceDe(contract, '\n', indiceDe(contract, 'export interface TelegramLinkResult'), 'cierre'));
    expect(dto).not.toContain('inviteLink');
    expect(dto.match(/:\s*(string|number|boolean)/g)!.length).toBeGreaterThanOrEqual(11);
    // El contrato del enlace es una línea plana de campos escalares: sin objetos anidados no hay dónde colar un id.
    expect((dto.match(/[{]/g) ?? []).length).toBe(1);
    expect(dto).not.toContain('TdValue');
    // El `hash` se queda en el puente de principio a fin: la pantalla solo manda `url` y `confirmed`.
    expect(app).toContain("'telegram.link',{url}");
    expect(app).not.toContain('hash:');
  });

  it('el método está registrado y la cuenta se re-lee en cada paso', () => {
    expect(rpc).toContain("case 'telegram.link': return session.webOperation(method, params);");
    // La lista ya no termina en `telegram.link` —la ronda CZ añadió detrás los cuatro verbos del acceso—, así que
    // lo que se comprueba es que los tres nombres siguen dentro de `WEB_METHODS` y no en otra constante del archivo.
    const web = rpc.slice(indiceDe(rpc, 'export const WEB_METHODS'), indiceDe(rpc, '] as const', 0, 'cierre'));
    expect(web).toContain("'chat.report', 'message.report', 'telegram.link',");
    expect(gateway).toContain("case 'telegram.link': return await telegramLink(context, params);");
    expect(native).toContain('if(!currentAccount()||session.selfId!=owner){sink.fail("La cuenta cambió. Vuelve a intentarlo.")');
    expect(telegramLink).toContain('const same = () => { if (context.selfId() !== owner) invalid(LINK_STALE); };');
    expect(telegramLink.match(/same\(\);/g)!.length).toBeGreaterThanOrEqual(20);
  });
});
