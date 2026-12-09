import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EN: lo que Android hace con el teléfono, la web lo hace con el navegador o deja de contarlo.
 *
 * **Por qué esta ronda.** Copiar el árbol de Android era el error: hay funciones cuyo brazo existe porque hay un
 * aparato detrás. La agenda (`contacts.import`) se leía del `ContentResolver`; las notas del asistente salen del
 * puente; «Salir» oculta una actividad; la actualización la entrega Google Play y la notifica el `update` que el
 * gateway web no emite. Cada una de esas cuatro acabó o adaptada a lo que un navegador sí puede hacer (un `.vcf`,
 * `history.back`, ninguna puerta) o callada donde no había camino.
 *
 * **Qué se prueba aquí.** En dos direcciones, siempre contra el archivo de Android: que lo que la web afirma tiene
 * su equivalente medido en el puente (las líneas de `NativeBridge.java` y de `ContactSync.java` se leen, no se
 * recuerdan), y que lo que Android hace con una `Activity` no se ofrece en la web como si se hiciera igual. La
 * agenda es el caso más grande: el `.vcf` entra por `web-phonebook.ts`, la regla del número y el corte del nombre
 * se vuelven a aplicar en el gateway porque la entrada viene de un visitante, y la respuesta tiene que ser
 * `{selected, matched}` —el arreglo de identificadores que devolvía el brazo era una proyección distinta a la que
 * la pantalla muestra.
 *
 * **Lo que no se iguala a propósito.** `navigator.contacts` no existe en Safari, Firefox ni Chrome de escritorio,
 * así que no hay agenda que abrir: la web pide un archivo y lo dice. El `CELL` que manda en el `.vcf` es decisión
 * de esta hoja (Android normaliza y se queda con la primera fila, `ContactSync.read:57-60`), no un espejo. Y el
 * aviso de versión queda fuera de la web aunque `native` sea `true` ahí: `state.update` lo escribe el puente de
 * Android, y una pestaña no instala un APK.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const sincroniza = rows(`${javaDir}ContactSync.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const brazo = rows('../../api/src/telegram/web-operations.ts');
const regla = rows('../../api/src/telegram/web-contacts.ts');
const ruta = rows('../../api/src/telegram/rpc.ts');
const hoja = rows('./web-phonebook.ts');
const navegador = rows('./web-browser.ts');
const puerto = rows('./httpPort.ts');
const app = rows('./App.tsx');
const paneles = rows('./Panels.tsx');
const ajustes = rows('./SettingsPage.tsx');
// The retired age form is not part of the login flow.
const miniapp = rows('./BetaPanels.tsx');
const aspecto = rows('./AppearanceSettings.tsx');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('Android · la agenda es del teléfono', () => {
  it('el nombre entra por el despacho y el permiso por la actividad', () => {
    linea(puente, 575, 'case "contacts.import":importPhonebook(a);break;');
    linea(puente, 1812, 'Importar agenda a Telegram');
    linea(puente, 1812, 'activity.requestContactsImportPermission()');
    linea(puente, 1831, 'android.Manifest.permission.READ_CONTACTS');
  });
  it('el multiselector confirma antes de escribir en Telegram', () => {
    const confirmacion = linea(puente, 1829, 'Selecciona contactos para Telegram');
    expect(confirmacion).toContain('no a los servidores de WRGram');
    expect(confirmacion).toContain('new TdApi.ImportedContact(contact.phone,contact.first,contact.last,null)');
    expect(confirmacion).toContain('new TdApi.ImportContacts(');
    expect(confirmacion).toContain('object("selected",imported.size(),"matched",matched)');
    expect(confirmacion).toContain('if(id>0)matched++');
  });
  it('cancelar responde falso y no deja frase en pantalla', () => {
    expect(linea(puente, 1830, 'private void finishContactsImport(Answer answer,boolean imported,Object result)')).toContain('else answer.ok(false);');
    expect(linea(puente, 1812, 'finishContactsImport(answer,false,null)')).toBeTruthy();
  });
  it('qué ficha vale lo decide ContactSync, no el puente', () => {
    linea(sincroniza, 25, 'static final int MAX_CONTACTS = 200;');
    linea(sincroniza, 56, 'contacts.size()<MAX_CONTACTS');
    linea(sincroniza, 60, 'if(phone==null||contacts.containsKey(phone))continue;');
    expect(linea(sincroniza, 62, 'split("\\\\s+",2)')).toBeTruthy();
    expect(linea(sincroniza, 63, '"Contacto":NativeSnapshot.limit(parts[0],64)')).toBeTruthy();
    expect(linea(sincroniza, 64, 'NativeSnapshot.limit(parts[1],64)')).toBeTruthy();
    expect(linea(sincroniza, 76, "phone.startsWith(\"+\")&&phone.indexOf('+',1)<0&&digits.length()>=7&&digits.length()<=15")).toBeTruthy();
  });
});

describe('la web no tiene libreta: trae un archivo', () => {
  it('la hoja se llama desde el componente, no desde el puerto', () => {
    // `check-web-parity.mjs` rechaza cualquier verbo que Android no declare en `BridgePolicy`, así que la lectura del
    // `.vcf` no puede registrarse como método del puente: la llama la pantalla, como llama `assistantVoice`.
    expect(text('./web-browser.ts')).not.toContain('contacts.pick');
    expect(navegador.slice(4, 21).join('\n')).not.toContain('contacts.');
    linea(app, 411, 'web?phonebookOperation()');
    expect(linea(app, 13, "import { phonebookOperation } from './web-phonebook';")).toBeTruthy();
  });
  it('el techo de fichas y el corte del nombre son los mismos números', () => {
    const android = Number(/MAX_CONTACTS = (\d+)/.exec(linea(sincroniza, 25, 'MAX_CONTACTS'))?.[1]);
    const hojaLimite = Number(/PHONEBOOK_LIMIT = (\d+)/.exec(linea(hoja, 20, 'PHONEBOOK_LIMIT'))?.[1]);
    const gateway = Number(/CONTACTS_IMPORT_MAX = (\d+)/.exec(linea(regla, 19, 'CONTACTS_IMPORT_MAX'))?.[1]);
    const caracteres = Number(/CONTACT_NAME_LIMIT = (\d+)/.exec(linea(regla, 22, 'CONTACT_NAME_LIMIT'))?.[1]);
    expect([hojaLimite, gateway]).toEqual([android, android]);
    expect(caracteres).toBe(64);
  });
  it('el móvil manda por decisión de esta hoja y está dicho', () => {
    expect(hoja.join(String.fromCharCode(10))).toContain("(head.includes('CELL') ? cells : others)");
    expect(hoja.join(String.fromCharCode(10))).toContain('no porque Android haga la misma distinción');
  });
  it('cancelar, archivo raro y agenda vacía tienen su palabra', () => {
    expect(linea(hoja, 67, 'if (!file) return null;')).toBeTruthy();
    expect(linea(hoja, 68, 'PHONEBOOK_BAD_FILE')).toContain('.vcf');
    expect(linea(hoja, 70, 'PHONEBOOK_EMPTY')).toBeTruthy();
  });
});

describe('el gateway escribe con la sesión de la web', () => {
  it('la ruta del rpc llega al brazo y el brazo devuelve las dos claves', () => {
    linea(ruta, 299, "case 'contacts.import': return session.webOperation(method, params);");
    expect(linea(brazo, 2633, "case 'contacts.import':")).toBeTruthy();
    linea(brazo, 2634, 'importContacts(');
    linea(brazo, 2635, 'invalid(CONTACTS_IMPORT_EMPTY)');
    linea(brazo, 2636, "invoke({ _: 'importContacts', contacts })");
    expect(linea(brazo, 2637, '{ selected: contacts.length, matched: importMatched(result.user_ids ?? []) }')).toBeTruthy();
  });
  it('la regla del número se repite entero por entero', () => {
    const java = linea(sincroniza, 76, 'return phone.startsWith');
    const ts = linea(regla, 38, "value.startsWith('+')");
    // Las cuatro condiciones, escritas con espacios y comillas distintas, dan el mismo vector de verdades.
    const forma = (fila: string) => fila.replace(/\s+/g, '').replace(/length\(\)/g, 'length').replace(/'/g, '"');
    const pide = (fila: string) => ['startsWith("+")', "indexOf(\"+\",1)<0", 'digits.length>=7', 'digits.length<=15'].map(c => forma(fila).includes(c));
    expect(pide(java)).toEqual([true, true, true, true]);
    expect(pide(ts)).toEqual(pide(java));
    expect(regla.join('\n')).toMatch(/replace\(\/\[\^\+0-9\]\/g, ''\)/);
    linea(sincroniza, 74, 'raw.trim().replaceAll("[^+0-9]","")');
  });
  it('el nombre vacío se llama Contacto y se corta a 64 en los dos lados', () => {
    expect(linea(regla, 50, "'Contacto'")).toContain('CONTACT_NAME_LIMIT');
    expect(linea(regla, 51, 'CONTACT_NAME_LIMIT')).toContain('last_name');
  });
  it('nada se cuenta dos veces y el archivo no manda más de doscientas', () => {
    expect(linea(regla, 65, 'seen.has(contact.phone)')).toBeTruthy();
    expect(linea(regla, 68, 'rows.length === CONTACTS_IMPORT_MAX')).toBeTruthy();
  });
});

describe('verbos del navegador que Android resuelve con una Activity', () => {
  it('Salir sale de la app en vez de fingir un segundo plano', () => {
    linea(puente, 525, 'case "app.background":activity.moveTaskToBack(true);a.ok(true);break;');
    expect(linea(navegador, 9, "'app.background',")).toBeTruthy();
    linea(navegador, 48, "if (method === 'app.background') {");
    expect(linea(navegador, 53, 'history.back()')).toContain("location.assign('/')");
    linea(puerto, 64, 'if (BROWSER_METHODS.has(request.method))');
  });
  it('Llamar se ofrece en PWA/Android donde hay CallActivity y llamadas compartidas', () => {
    expect(puente.join('\n')).toContain('new Intent(activity,CallActivity.class)');
    expect(linea(app, 1285, "(web||android)&&active.type==='private'&&!active.bot&&active.id!==state.selfId")).toContain("run('call.open'");
  });
  it('las notas del asistente solo se piden al puente del teléfono', () => {
    expect(linea(paneles, 5, "state.platform!=='web'&&<button className=\"text-button\" onClick={()=>void run('native.assistant')}")).toBeTruthy();
  });
  it('varias cuentas siguen siendo del aparato', () => {
    expect(linea(ajustes, 209, '{!hostOnly&&<Section icon={<Users/>} title="Sesiones de Telegram"')).toBeTruthy();
  });
  it('los dos nombres están declarados en la política del puente', () => {
    expect(linea(politica, 13, 'METHODS.add("app.background")')).toBeTruthy();
    expect(linea(politica, 25, '"contacts.import"')).toBeTruthy();
  });
});

describe('la actualización de Google Play no llega a una pestaña', () => {
  it('el aviso de versión solo se arma fuera de la web', () => {
    // `native` es `true` en la web —el puerto se instala como `window.WRGramNative`—, así que lo que corta el aviso
    // de Play tiene que ser la plataforma, no la existencia del puente.
    expect(linea(app, 176, "if(native&&state.platform!=='web'&&state.access.allowed&&update?.available")).toBeTruthy();
    expect(linea(app, 1268, "native&&state.platform!=='web'&&(state.update?.starting")).toContain('update-status-banner');
  });
  it('la pantalla de ajustes ya no ofrecía Play en la web', () => {
    expect(linea(ajustes, 253, '{!hostOnly&&<Section icon={<RefreshCw/>} title="Google Play"')).toBeTruthy();
    expect(linea(ajustes, 251, "description:hostOnly?'Diagnóstico y versión'")).toBeTruthy();
  });
  it('el banner de interfaz sin puente sigue hablando de Android, y solo sale sin puente', () => {
    expect(linea(app, 1268, '{!native&&<div className="preview-banner">')).toContain('conecta tu cuenta desde Android');
  });
});

describe('las frases que nombraban Android', () => {
  it('cada pantalla web habla del navegador o del servidor', () => {
    expect(linea(app, 411, "'Importar desde un archivo .vcf'")).toContain("'El navegador lee el archivo que tú exportes de tu agenda;");
    expect(linea(app, 660, "web?'Nombre del filtro guardado (en tu cuenta de WRGram)'")).toBeTruthy();
    expect(linea(app, 1205, "web?'El navegador pedirá permiso para leer tu ubicación")).toBeTruthy();
    expect(linea(app, 1263, "Iniciando WRGram…")).toBeTruthy();
    expect(ajustes.join('\n')).toContain('<SettingsPrivacyLink/>');
    expect(app.join('\n')).not.toContain('<AgeGate');
    expect(miniapp.join('\n')).toContain('#mini-apps');
    const policy=readFileSync(new URL('../../web/public/android/privacy/index.html',import.meta.url),'utf8');
    expect(policy).toContain('en la web se usan los colores que ofrece el navegador');
    expect(linea(aspecto, 112, "description={state.platform==='web'?'Usa Día u Noche según el modo oscuro de tu sistema'")).toBeTruthy();
  });
});
