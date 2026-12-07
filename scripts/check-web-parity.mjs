import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(resolve(root, path), 'utf8');
const rpc = read('apps/api/src/telegram/rpc.ts');
const list = name => [...(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`).exec(rpc)?.[1] ?? '').matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);
const methods = list('WEB_METHODS'), host = list('HOST_ONLY_METHODS');
const arms = [...rpc.matchAll(/(?:^[ \t]*|:[ \t]*)case '([a-zA-Z.]+)'/gm)].map(match => match[1]); // Dos `case` pueden compartir renglón: lo que cuenta es la etiqueta, no dónde empiece.
const operations = read('apps/api/src/telegram/web-operations.ts');
const operationArms = new Set([...operations.matchAll(/(?:^[ \t]*|:[ \t]*)case '([a-zA-Z.]+)'/gm)].map(match => match[1]));
const delegated = [...rpc.matchAll(/case '([a-zA-Z.]+)': return session\.webOperation/g)].map(match => match[1]);
const browser = [...read('apps/mobile-ui/src/web-browser.ts').matchAll(/new Set\(\[([^\]]+)\]/g)].flatMap(match => [...match[1].matchAll(/'([^']+)'/g)].map(item => item[1]));
const sessionRoutes = ['connect', 'logout'];
const all = new Set([...methods, ...browser, ...sessionRoutes, ...host]);
const android = new Set([...read('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/BridgePolicy.java').matchAll(/"([a-z][a-zA-Z.]+)"/g)].map(match => match[1]).filter(name => name !== 'method'));
const errors = [];
// WebRTC lives in the browser; Android has its own NTgCalls lifecycle, not these internal RPCs.
const webCallMethods = new Set(['call.capabilities', 'call.accept', 'call.state', 'call.signal', 'call.end', 'call.ping']);
if (new Set(methods).size !== methods.length) errors.push('Nombres RPC duplicados.');
if (JSON.stringify([...methods].sort()) !== JSON.stringify([...arms].sort())) errors.push('La lista RPC y sus brazos no coinciden.');
for (const name of delegated) if (name !== 'media.load' && !operationArms.has(name)) errors.push(`Sin integración TDLib: ${name}`);
for (const name of all) if (!android.has(name) && !webCallMethods.has(name)) errors.push(`Método no declarado por Android: ${name}`);
for (const name of webCallMethods) if (!methods.includes(name) || !read('apps/api/src/telegram/web-calls.ts').includes(`method==='${name}'`)) errors.push(`Ciclo de llamada web incompleto: ${name}`);
if (methods.some(name => host.includes(name) || browser.includes(name))) errors.push('Método declarado en más de un transporte.');
const promised = Number(/const TG_METODOS = (\d+)/.exec(read('apps/edge/src/index.ts'))?.[1]);
if (promised !== methods.length) errors.push('La salud del Worker promete una cantidad RPC distinta.');

// No aceptar nombres de funciones inventados en el adaptador nuevo.
const schema = read('apps/api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');
// La lista de archivos cotejados ya no es de buena fe: se barre `apps/api/src` y todo módulo que escriba una
// petición TDLib tiene que estar registrado. Antes de la ronda II eran trece archivos fuera de la lista —los
// setenta y nueve `_:` que escribían no los cotejaba nadie— y un verbo inventado allí habría salido verde.
const llamantes = [];
(function barrido(dir) {
  for (const entrada of readdirSync(resolve(root, dir), { withFileTypes: true })) {
    const ruta = `${dir}/${entrada.name}`;
    if (entrada.isDirectory()) barrido(ruta);
    else if (/\.ts$/.test(entrada.name) && !entrada.name.includes('.test.') && /_:\s*'/.test(read(ruta))) llamantes.push(ruta);
  }
})('apps/api/src');
const auditados = [
  "apps/api/src/telegram/tdlib.ts",
  "apps/api/src/telegram/web-account-safety.ts",
  "apps/api/src/telegram/web-album.ts",
  "apps/api/src/telegram/web-albums.ts",
  "apps/api/src/telegram/web-backgrounds.ts", // la FP registra el módulo que espeja `AccountBackgrounds.java`
  "apps/api/src/telegram/web-boosts.ts",
  "apps/api/src/telegram/web-botapi.ts",
  "apps/api/src/telegram/web-bots.ts",
  "apps/api/src/telegram/web-builtapps.ts",
  "apps/api/src/telegram/web-business.ts",
  "apps/api/src/telegram/web-cache.ts",
  "apps/api/src/telegram/web-calllog.ts",
  "apps/api/src/telegram/web-calls.ts",
  "apps/api/src/telegram/web-catalog.ts",
  "apps/api/src/telegram/web-contacts.ts",
  "apps/api/src/telegram/web-documents.ts",
  "apps/api/src/telegram/web-downloads.ts",
  "apps/api/src/telegram/web-extras.ts",
  "apps/api/src/telegram/web-feed.ts",
  "apps/api/src/telegram/web-gifts.ts",
  "apps/api/src/telegram/web-images.ts",
  "apps/api/src/telegram/web-invites.ts",
  "apps/api/src/telegram/web-joinrequests.ts",
  "apps/api/src/telegram/web-keyboard.ts",
  "apps/api/src/telegram/web-links.ts",
  "apps/api/src/telegram/web-members.ts",
  "apps/api/src/telegram/web-operations.ts",
  "apps/api/src/telegram/web-paid.ts",
  "apps/api/src/telegram/web-phone.ts",
  "apps/api/src/telegram/web-premium.ts",
  "apps/api/src/telegram/web-quote.ts",
  "apps/api/src/telegram/web-report.ts",
  "apps/api/src/telegram/web-safety.ts",
  "apps/api/src/telegram/web-scopes.ts", // la FN registra el módulo que espeja `ScopeSettings.java`
  "apps/api/src/telegram/web-service.ts",
  "apps/api/src/telegram/web-settings.ts",
  "apps/api/src/telegram/web-sponsor.ts",
  "apps/api/src/telegram/web-stars.ts",
  "apps/api/src/telegram/web-store.ts",
  "apps/api/src/telegram/web-stories.ts",
  "apps/api/src/telegram/web-text.ts",
  "apps/api/src/telegram/web-thread.ts",
  "apps/api/src/telegram/web-unsent.ts",
  "apps/api/src/telegram/web-uploads.ts"
];
for (const ruta of llamantes) if (!auditados.includes(ruta)) errors.push(`Módulo TDLib fuera de la lista del cotejo: ${ruta}`);
// El `_:` de una petición no basta con que exista en la schema: `{ _: 'chatPermissions' }` es un nombre válido y a
// la vez una orden que Telegram no conoce. Sólo la unión `$Function` del `d.ts` separa un tipo de un verbo, así que
// lo que va dentro de un `invoke(...)` se coteja contra ella y no contra la lista de tipos.
const renglones = schema.split('\n');
const cabecera = renglones.findIndex(linea => linea.startsWith('  export type $Function ='));
const funciones = new Set();
for (let i = cabecera + 1; i < renglones.length && /^\s*\|/.test(renglones[i]); i++) funciones.add(renglones[i].trim().slice(1).trim());
if (cabecera < 0 || !funciones.size) errors.push('La unión $Function de la schema no se leyó: el cotejo de verbos no puede correr.');
let llamadas = 0;
const tipos = new Set(), verbos = new Set(), sinVerbo = new Set(), sinCuerpo = new Set();
for (const file of auditados) {
  const cuerpo = read(file);
  llamadas += (cuerpo.match(/_:\s*'/g) ?? []).length;
  for (const match of cuerpo.matchAll(/\b[\w$.]*\.?invoke\s*(?:<[^(]*)?\(\s*\{\s*_: '([A-Za-z0-9]+)'/g)) { verbos.add(match[1]); if (!funciones.has(match[1])) sinVerbo.add(match[1]); }
  for (const name of new Set([...cuerpo.matchAll(/_:\s*'([A-Za-z0-9]+)'/g)].map(match => match[1]))) {
    tipos.add(name);
    if (!schema.includes(`export type ${name} =`) && !schema.includes(`export type ${name}$Input =`)) errors.push(`Tipo TDLib inexistente: ${name}`);
  }
  const tree = ts.createSourceFile(file, cuerpo, ts.ScriptTarget.Latest, true);
  function visit(node) {
    if (ts.isObjectLiteralExpression(node)) {
      const tag = node.properties.find(property => ts.isPropertyAssignment(property) && property.name.getText(tree) === '_' && ts.isStringLiteral(property.initializer));
      if (tag) {
        const name = tag.initializer.text;
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const body = new RegExp(`export type ${escaped}\\$Input = \\{([\\s\\S]*?)\\n  \\}`).exec(schema)?.[1]
          ?? new RegExp(`export type ${escaped} = \\{([\\s\\S]*?)\\n  \\}`).exec(schema)?.[1];
        if (!body) sinCuerpo.add(name); // Sin recorte no hay lista de campos que cotejar: el silencio aquí era un hueco, ahora es una cifra.
        else {
          const fields = new Set([...body.matchAll(/^\s*(?:readonly\s+)?([a-z_][a-z0-9_]*)\??:/gm)].map(match => match[1]));
          for (const property of node.properties) {
            if (ts.isSpreadAssignment(property) || !property.name) continue;
            const field = property.name.getText(tree).replace(/^['"]|['"]$/g, '');
            if (!fields.has(field)) errors.push(`Campo TDLib inexistente: ${name}.${field}`);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}
for (const name of [...sinVerbo].sort()) errors.push(`Orden TDLib inexistente: ${name}`);
for (const name of [...sinCuerpo].sort()) errors.push(`Tipo TDLib sin cuerpo en la schema: ${name}`);
const invoked = new Set();
const quoted = new Set();
function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.tsx?$/.test(entry.name) && !entry.name.includes('.test.')) {
      const body = readFileSync(path, 'utf8');
      for (const match of body.matchAll(/\b(?:request|run|sendRequest)(?:<[^(]*>)?\(\s*'([a-z][a-zA-Z0-9._]*)'/g)) invoked.add(match[1]);
      // Un método pedido con `a?'x.report':b?'y.report':'z.report'` nunca sale en la pasada de llamadas, pero el
      // puente lo recibe igual: toda cadena con forma de método que Android declara es una promesa del cliente.
      for (const match of body.matchAll(/'([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)'/g)) quoted.add(match[1]);
    }
  }
}
walk(resolve(root, 'apps/mobile-ui/src'));
const pending = [...invoked].filter(name => !all.has(name)).sort();
const named = [...quoted].filter(name => android.has(name) && !all.has(name)).sort();
// El revés de la pastilla: `BridgePolicy.java` declara cuatrocientos seis nombres y los dos cortes de arriba sólo
// miran los que la interfaz compartida nombra. Lo que Android tiene y nadie nombra desde la interfaz queda ciego
// (`business.bot.pause` y `business.bot.remove` son el caso), así que se cuenta aquí y `rondaFS.test.ts` fija a qué
// familia pertenece cada uno. `id` y `params` son cadenas de parámetro del propio `BridgePolicy`, no métodos: el mismo
// ruido que ya se descarta con `method` más arriba.
const artifacts = new Set(['id', 'params']);
const orphan = [...android].filter(name => !all.has(name) && !artifacts.has(name)).sort();
const report = {
  rpc: methods.length, browser: browser.length, sessionRoutes: sessionRoutes.length, hostOnlyNull: host.length,
  invokedLiteral: invoked.size, pendingLiteral: pending.length, pending, quotedGap: named.length, quotedGapList: named,
  androidNoArm: orphan.length, androidNoArmList: orphan,
  tdlibArchivos: auditados.length, tdlibLlamantes: llamantes.length, tdlibLlamadas: llamadas, tdlibTipos: tipos.size, tdlibVerbos: verbos.size, tdlibFunciones: funciones.size,
};
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
else console.log(`Paridad web: RPC=${report.rpc}, navegador=${report.browser}, sesión=${report.sessionRoutes}, host-null=${report.hostOnlyNull}, invocados-literales=${report.invokedLiteral}, pendientes=${report.pendingLiteral}, nombrados-sin-brazo=${report.quotedGap}, android-sin-brazo=${report.androidNoArm}. TDLib: ${report.tdlibLlamadas} llamadas en ${report.tdlibArchivos} archivos (${report.tdlibTipos} tipos, ${report.tdlibVerbos} verbos de ${report.tdlibFunciones}).`);
for (const name of named) console.error(`Método nombrado por la interfaz y sin brazos en el puente: ${name}`);
for (const error of errors) console.error(error);
// Los brazos que faltan se listan, pero lo que rompe el portón es la estructura: una lista RPC que no cuadra
// con sus brazos, un tipo TDLib inventado o un Worker que promete otra cifra.
if (errors.length) process.exitCode = 1;
