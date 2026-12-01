import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DR: la puerta de edad deja de ser cosa del teléfono.
 *
 * **Qué faltaba.** `NativeBridge.java:166` corta el puente entero mientras el recibo de edad no vale y `:120`
 * es la lista de lo único que se puede pedir sin él. La interfaz ya dibujaba la pantalla desde la beta 1
 * (`AgeGate.tsx`, probada en `beta.test.ts`), pero en la web la pantalla no llegaba a aparecer: el andamio
 * sintético nunca tiene sesión, `?preview=1` no instala puerto y el puerto real no sabía de qué iba el recibo.
 * Faltaban los cuatro brazos (`:499-506`), el muro en el despacho, la proyección del recibo y el sitio donde
 * la web lo guarda, que en Android es un archivo cifrado por aplicación y aquí no hay AndroidKeyStore.
 *
 * **Qué se prueba aquí.** Que las seis constantes de `AgePolicy.java` caen sobre su línea y que las treinta y
 * seis regiones adultas son las mismas, con los dos mínimos; que `AgeAccessStore.java:34-42` no deja pasar un
 * recibo torcido y lo mismo hace el almacén web; que el muro va justo después de exigir la sesión, como `:162`
 * y `:166`; que los cuatro brazos están en la agenda y en el despacho, y que `/rpc` es la única ruta que puede
 * pasar los seis de `:120`, porque las rutas de sesión no llevan verbo; que el recibo viaja en el cuerpo de
 * `/session` y el puerto lo entrega como evento de estado; y que la pantalla levanta la puerta con la propia
 * respuesta de `access.declare` (`:500` contesta `session.accessState()`) y no depende del stream.
 *
 * **Lo que no viaja.** El cifrado (`AgeAccessStore.java:51-53`, AES-GCM con clave de AndroidKeyStore): aquí el
 * recibo es un `0600` dentro del directorio `0700` de la sesión, el mismo arreglo de `web-settings.ts:29-33`.
 * El `scheduleAgeExpiry()` de `WrgramApplication.java:41`, que en Android despierta a la hora del vencimiento:
 * el muro web se mira en cada petición y no necesita reloj. `accessGranted()` de `ShellActivity.java:111`, que
 * reanuda lo que quedó esperando, y el `checkPlayUpdate()` del `:500`, que es de Play. Y los dos enlaces de
 * `:505-506`, que abren el navegador del teléfono solos: un puente no puede abrir ventanas por su cuenta, así
 * que los brazos web devuelven la dirección y la mueve `openUrl`.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = rows(`${javaDir}AgePolicy.java`);
const guardado = rows(`${javaDir}AgeAccessStore.java`);
const sesionJava = rows(`${javaDir}TdSession.java`);
const acceso = rows('../../api/src/telegram/web-access.ts');
const agenda = rows('../../api/src/telegram/rpc.ts');
const rutas = rows('../../api/src/telegram/routes.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const proyeccion = rows('../../api/src/telegram/web-store.ts');
const estado = rows('../../../packages/telegram/src/web-state.ts');
const protocolo = rows('../../../packages/telegram/src/web-protocol.ts');
const puenteWeb = rows('./httpPort.ts');
const AgeGate = rows('./AgeGate.tsx');
const aplicacion = rows('./App.tsx');
const borde = rows('../../edge/src/index.ts');
const puenteTexto = text('../../api/src/telegram/web-access.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = filas[at - 1];
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('la regla, copiada del archivo de Android', () => {
  it('las constantes caen sobre su línea', () => {
    linea(politica, 13, 'static final int REVISION = 1;');
    linea(politica, 14, 'static final long APPROVAL_MS = 30L * 24 * 60 * 60 * 1000;');
    linea(politica, 15, 'static final long DENIAL_MS = 24L * 60 * 60 * 1000;');
    linea(politica, 16, 'Locale.getISOCountries()');
    linea(politica, 26, 'return ADULT_REGIONS.contains(country) ? 18 : 13;');
    // `BridgePolicy.text(p,"country",2)` de `:500`: los cuatro techos son del puente, no de la pantalla.
    linea(puente, 500, 'BridgePolicy.text(p,"country",2)');
    linea(acceso, 45, 'export const AGE_REVISION = 1;');
    linea(acceso, 47, 'export const AGE_APPROVAL_MS = 30 * 24 * 60 * 60 * 1000;');
    linea(acceso, 49, 'export const AGE_DENIAL_MS = 24 * 60 * 60 * 1000;');
    linea(acceso, 51, "export const AGE_FIELDS = { country: 2, day: 2, month: 2, year: 4 } as const;");
    expect(puenteTexto).toContain("throw new Error('Residence required')");
    expect(puenteTexto).toContain("throw new Error('Invalid date')");
    expect(puenteTexto).toContain("throw new Error('Invalid text')");
  });
  it('las treinta y seis regiones adultas son las mismas, en el mismo orden', () => {
    const codes = (body: string) => [...body.matchAll(/'([A-Z]{2})'|"([A-Z]{2})"/g)].map(match => match[1] ?? match[2]);
    const java = codes(politica.slice(18, 22).join(' '));
    expect(java, 'AgePolicy.java:19-22').toHaveLength(36);
    expect(codes(acceso.slice(63, 69).join(' ')), 'web-access.ts:64-69').toEqual(java);
  });
  it('el archivo solo vale con sus cuatro claves y un cuerpo torcido nunca concede', () => {
    linea(guardado, 34, 'if (!file.exists() || file.length() < 28 || file.length() > 2048) return;');
    linea(guardado, 39, 'if (value.length() != 4 || !(value.get("eligible") instanceof Boolean)');
    linea(guardado, 42, 'if (AgePolicy.COUNTRIES.contains(candidate.country)) receipt = candidate;');
    linea(guardado, 43, 'Missing, damaged or inaccessible storage never grants access.');
    linea(guardado, 46, 'if (blocked()) throw new IllegalStateException("Declaration temporarily locked");');
    linea(acceso, 186, "if (Object.keys(value).length !== 4 || typeof value.eligible !== 'boolean' || typeof value.country !== 'string' ||");
    linea(acceso, 187, '!COUNTRIES.has(value.country)) return;');
    linea(acceso, 211, 'if (this.blocked(now)) throw new TelegramGatewayError(403, AGE_REFUSALS.locked);');
    // `AgeAccessStore.java:49` borra la marca antes de escribir y `:57` la pone al terminar. Aquí la decisión
    // entra en memoria antes del disco —el muro se mira en cada petición— y se deshace si el archivo no sale.
    linea(acceso, 236, 'this.receipt = previous;');
    expect(puenteTexto).toContain('if (info.size < 16 || info.size > 2048) return;');
  });
});

describe('el muro, en el sitio donde estaba', () => {
  it('exige la sesión y después el recibo, con los seis de la puerta delante', () => {
    linea(puente, 120, 'private static final Set<String> ACCESS_METHODS=new HashSet<>(Arrays.asList("state","access.countries","access.declare","access.terms","access.privacy","app.background"));');
    linea(puente, 166, 'if(!((WrgramApplication)activity.getApplication()).ageAccess().allowed()&&!ACCESS_METHODS.contains(method)){answer.fail("Completa primero la comprobación regional de edad y residencia.");return;}');
    linea(acceso, 61, "export const AGE_ALLOWED_METHODS = new Set(['state', 'access.countries', 'access.declare', 'access.terms', 'access.privacy', 'app.background']);");
    linea(agenda, 109, "if (!session) throw new RpcError('sin_sesion', 'No hay una sesión web activa.', 401);");
    expect(agenda[108]).toContain('if (!AGE_ALLOWED_METHODS.has(method) && !ageGranted(session))');
    expect(agenda[108]).toContain('throw new TelegramGatewayError(403, AGE_REFUSALS.gate)');
    // El orden es la prueba: el 401 de siempre no puede volverse 403 para quien no tiene sesión.
    expect(agenda[108].indexOf('sin_sesion')).toBeLessThan(agenda[108].indexOf('AGE_ALLOWED_METHODS'));
    expect(puenteTexto).toContain("gate: 'Completa primero la comprobación regional de edad y residencia.',");
    expect(puenteTexto).toContain("locked: 'La espera de 24 horas aún no termina.',");
    expect(puenteTexto).toContain("broken: 'Solicitud no válida o función no disponible.',");
  });
  it('la ruta corta el paso antes de tocar la sesión, y `/rpc` es la única que lleva verbo', () => {
    // `sessionFrom` (`routes.ts:97`) es el cuello único de las trece rutas que hay detrás: lista, historial,
    // bytes, subir archivo, stream y las cinco entradas de login. Solo `/rpc` sabe qué se pide, que es lo que
    // decide `NativeBridge.java:120`, así que es la única que le pasa el nombre al cuello.
    linea(rutas, 97, "async function sessionFrom(request: FastifyRequest, manager: TelegramSessionManager, reply: FastifyReply, method = '')");
    linea(rutas, 104, 'if (!AGE_ALLOWED_METHODS.has(method) && !ageGranted(session)) {');
    linea(rutas, 105, 'reply.code(403).send({ message: AGE_REFUSALS.gate });');
    expect(rutas.filter(fila => fila.includes('await sessionFrom(request, manager, reply);')).length).toBe(13);
    linea(rutas, 367, "const session = await sessionFrom(request, manager, reply, typeof body.method === 'string' ? body.method : '');");
  });
});

describe('los cuatro brazos', () => {
  it('cada `case` del puente tiene su línea y su nombre en la agenda web', () => {
    linea(puente, 499, 'case "access.countries":a.ok(session.accessCountries());break;');
    linea(puente, 500, 'case "access.declare":{String country=');
    linea(puente, 505, 'case "access.terms":ExternalLinks.open(activity,"https://telegram.org/tos"');
    linea(puente, 506, 'case "access.privacy":ExternalLinks.open(activity,"https://wrgram.webrom.cc/android/privacy/"');
    linea(agenda, 15, "'access.countries', 'access.declare', 'access.terms', 'access.privacy', 'account.phone.change', 'account.phone.check', 'account.phone.resend', 'message.emoji.play', 'storage.settings', 'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel', 'notifications.status', 'notifications.enable', 'notifications.disable', 'share.import', ] as const;");
    linea(agenda, 499, "case 'access.countries': return accessCountries();");
    linea(agenda, 500, "case 'access.declare': return session.declareAccess(params);");
    // Los dos enlaces: en el teléfono se abren solos, aquí viaja la dirección y la mueve la pantalla.
    linea(agenda, 501, "case 'access.terms': return { action: 'link', url: AGE_LINKS.terms };");
    linea(agenda, 502, "case 'access.privacy': return { action: 'link', url: AGE_LINKS.privacy };");
    linea(acceso, 53, "terms: 'https://telegram.org/tos', privacy: 'https://wrgram.webrom.cc/android/privacy/'");
    linea(borde, 117, 'const TG_METODOS = 354;');
  });
  it('el recibo vive con la sesión y se proyecta sin que nadie lo pida', () => {
    // `TdSession.java:120-121`: la sesión lee su propio almacén y arma el marco de cuatro campos.
    linea(sesionJava, 120, 'org.json.JSONObject accessState()throws org.json.JSONException');
    linea(sesionJava, 121, 'JSONArray accessCountries()throws Exception');
    linea(sesionJava, 122, 'AgeAccessStore ageStore(){return ((WrgramApplication)context).ageAccess();}');
    linea(mapa, 2137, 'age(): WebAgeStore { return this.ageStore ??= new WebAgeStore(ageAccessFile(this.dir)); }');
    linea(mapa, 2143, 'async declareAccess(params: Record<string, unknown>): Promise<unknown> {');
    linea(mapa, 2144, 'const next = await this.age().declare(params);');
    linea(mapa, 2105, 'this.pushState();');
    linea(mapa, 608, 'await mkdir(this.dir, { recursive: true, mode: 0o700 });');
    expect(mapa[607]).toContain('this.store.access = () => ageStateOf(this)!;'); // FS: el fix ajeno saca la lectura del estado de acceso a la función libre de `web-access.ts` (`ageStateOf`), que ya es la que usan las rutas; el recibo sigue cuelgado del mismo renglón del `open()`.
    expect(mapa[607]).toContain('await this.age().load();');
    linea(proyeccion, 68, 'access?: () => { checked: true; allowed: boolean; blocked: boolean; expiresAt: number };');
    linea(proyeccion, 471, 'sponsored: this.sponsored, sponsoredError: this.sponsoredError, access: this.access?.(),');
    // Sin almacén no hay puerta que mostrar: el marco viejo sigue valiendo para el andamio y para Windows.
    linea(estado, 274, 'access: input.access ?? { checked: true, allowed: true, blocked: false, expiresAt: 0 },');
  });
});

describe('la pantalla, servida por el puente web', () => {
  it('el recibo entra por `/session` y sale como evento de estado', () => {
    linea(protocolo, 48, 'access?: { checked: true; allowed: boolean; blocked: boolean; expiresAt: number };');
    linea(rutas, 149, 'const body: TelegramWebSessionResponse = { enabled: true, active: true, auth: session.authSnapshot(), access: ageStateOf(session) };');
    linea(rutas, 161, 'auth: existing.authSnapshot(), access: ageStateOf(existing) };');
    linea(rutas, 166, 'auth: session.authSnapshot(), access: ageStateOf(session) };');
    linea(puenteWeb, 195, 'const accessOf = (session: Record<string, unknown>) => {');
    linea(puenteWeb, 197, "return typeof access?.allowed === 'boolean' ? { access } : {};");
    linea(puenteWeb, 94, "deliver({ event: 'state', state: { consent: true, auth: step(session), ...accessOf(session) } });");
  });
  it('la puerta se levanta con su propia respuesta y los dos enlaces usan el navegador', () => {
    linea(AgeGate, 20, 'export function AgeGate({state,run,openUrl}:{state:State;run:Run;openUrl:(url:string)=>void}){');
    linea(AgeGate, 26, "const openDoc=(answer:{action?:string;url?:string}|undefined)=>{if(answer&&answer.action==='link'&&answer.url)openUrl(answer.url);};");
    linea(AgeGate, 28, "if(next&&typeof next.allowed==='boolean')acceptState({...snapshot(),access:{checked:true,allowed:next.allowed,blocked:next.blocked===true,expiresAt:Number(next.expiresAt)||0}});");
    expect(AgeGate[35]).toContain("run<{action?:string;url?:string}>('access.privacy').then(openDoc)");
    expect(AgeGate[35]).toContain("run<{action?:string;url?:string}>('access.terms').then(openDoc)");
    linea(aplicacion, 1265, 'if(native&&!state.access.allowed&&!web)return <AgeGate state={state} run={run} openUrl={openUrl}/>;'); // FS: la puerta ya no se levanta en la pestaña —el fix ajeno le quita la declaración regional al acceso web y deja `&&!web`—, así que esta aguja mide el brazo nativo y de escritorio, no la web.
    // La lista de países no se escribe a mano: sale del mismo orden español que arma `TdSession.java:121`.
    expect(puenteTexto).toContain("new Intl.DisplayNames('es', { type: 'region' })");
    expect(puenteTexto).toContain("new Intl.Collator('es')");
    expect(puenteTexto).toContain('export function accessCountries()');
  });
});
