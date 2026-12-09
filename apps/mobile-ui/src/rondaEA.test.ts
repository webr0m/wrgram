import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EA: WR IA por fin habla desde el navegador.
 *
 * **Qué faltaba.** `NativeBridge.java:882-884` resuelve `assistant.status`, `assistant.consent` y `assistant.send`
 * contra `AssistantController.java`, que escribe en `AssistantScreen.java` sin pasar por Telegram; la interfaz los
 * llama desde hace rondas (`Panels.tsx:5`, `App.tsx:467`) y Windows tiene quien los atienda (`desktopScope.ts:102`),
 * pero en la web nadie los resolvía: el `POST /v1/telegram/rpc` no los conoce, así que los tres nombres estaban
 * entre las veinte invocaciones literales fuera de todo transporte.
 *
 * **Qué se prueba aquí.** Que las cuatro palabras del estado del proveedor, los cinco rótulos de error, la ventana
 * de ocho turnos, los diez de la petición, los topes de cuatro mil y doce mil, las tres propuestas de ochenta y
 * cinco mil, el plazo de veinte segundos y el techo de ciento noventa y seis kilobytes son los mismos números en los
 * dos lados; que los seis campos del fotograma son los de `NativeSnapshot.java:42`; que la respuesta llega por el
 * estado y nunca por la llamada, igual que en el puente.
 *
 * **Lo que no viaja.** `native.assistant` (`NativeBridge.java:886`), que en Android abre un diálogo en la interfaz actual donde
 * viven las notas personales cifradas en `getNoBackupFilesDir()` (`AssistantNotes.java:18`): no hay superficie
 * compartida para ellas y `AssistantNotes.java:17` sella con su propio `AAD`. Ninguna nota, ningún identificador de
 * Telegram y ninguna conversación entran en el pedido, que es la promesa del comentario de `AssistantController.java:17`
 * y la de la pantalla. El historial no se guarda en el aparato: en Android lo pierde el proceso y en la web la recarga.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const control = rows(`${javaDir}AssistantController.java`);
const envio = rows(`${javaDir}AssistantPayload.java`);
const notas = rows(`${javaDir}AssistantNotes.java`);
const pantalla = rows(`${javaDir}AssistantScreen.java`);
const cascara = rows(`${javaDir}MainActivity.java`);
const fotos = rows(`${javaDir}NativeSnapshot.java`);
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const asistente = rows('./web-assistant.ts');
const navegador = rows('./web-browser.ts');
const puerto = rows('./httpPort.ts');
const contrato = text('./contract.ts');
const panel = text('./Panels.tsx');
const aplicacion = text('./App.tsx');
const servicio = rows('../../../apps/api/src/app.ts');
const borde = rows('../../../apps/edge/src/index.ts');
const operaciones = text('../../../apps/api/src/telegram/web-operations.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('la regla, copiada del archivo de Android', () => {
  it('los tres casos del despacho caen sobre su línea, y ninguno exige cuenta', () => {
    linea(puente, 882, 'case "assistant.status":if(p.has("option"))assistant.select(p.getString("option"));assistant.status();a.ok(true);break;');
    linea(puente, 883, 'case "assistant.consent":if(p.getBoolean("value"))assistant.consent=true;else assistant.revoke();');
    linea(puente, 884, 'case "assistant.send":a.ok(assistant.send(BridgePolicy.text(p,"text",4000)));break;');
    // Las tres ramas se saltan `requireAccount()`: el servicio no es de Telegram, sino de la app.
    for (const at of [882, 883, 884]) expect(puente[at - 1]).not.toContain('requireAccount');
    expect(politica[11]).toContain('"assistant.status"');
    expect(politica[11]).toContain('"assistant.consent"');
    expect(politica[11]).toContain('"assistant.send"');
    linea(politica, 61, 'static String text(JSONObject params,String key,int maximum)');
  });

  it('el estado arranca sin comprobar y las cuatro palabras son las cuatro', () => {
    linea(control, 28, 'String model = "", state = "Sin comprobar", error = "";');
    linea(control, 45, 'remoteState.equals("model-missing") || remoteState.equals("offline")');
    linea(control, 45, '!provider.equals(expectedProvider) || remoteModel.length() > 200');
    linea(asistente, 41, "const SIN_COMPROBAR = 'Sin comprobar';");
    linea(asistente, 61, "const ESTADOS = ['ready', 'not-configured', 'model-missing', 'offline'];");
    linea(asistente, 55, 'const MODELO_MAX = 200;');
    linea(asistente, 164, "dato.model.length > MODELO_MAX || dato.provider !== wriaOptionProvider(option)");
  });

  it('los cinco rótulos los escribe el controlador, no la pantalla', () => {
    linea(control, 47, '"Proveedor Groq disponible") : remoteState.equals("not-configured") ? "WR IA todavía no está configurada"');
    linea(control, 48, 'state = "Sin conexión al servicio de IA"');
    linea(control, 59, 'error = "Revisa el consentimiento y la instrucción propia."');
    linea(control, 79, 'error = "La generación no se confirmó. Tu instrucción no se ha borrado; no se reintentó ni se cambió de proveedor automáticamente."');
    linea(control, 95, 'error = "El servicio de IA tardó demasiado. Se canceló la espera y no se reintentó automáticamente."');
    linea(puente, 167, 'answer.fail("Solicitud no válida o función no disponible.")');
    for (const frase of ['Sin comprobar', 'Proveedor Groq disponible', 'WR IA todavía no está configurada', 'Proveedor no disponible',
      'Sin conexión al servicio de IA', 'No se pudo comprobar el servicio. Puedes volver a intentarlo.',
      'Revisa el consentimiento y la instrucción propia.', 'El servicio de IA tardó demasiado', 'La generación no se confirmó',
      'Solicitud no válida o función no disponible.']) {
      expect(text('./web-assistant.ts'), `falta el rótulo ${frase}`).toContain(frase);
    }
  });

  it('la ventana de ocho, los diez de la petición y los dos topes de turno', () => {
    linea(control, 53, 'prompt.trim().isEmpty() || prompt.length() > 4000');
    linea(control, 55, 'while (requestTurns.size() > 8) requestTurns.remove(0);');
    linea(control, 56, 'requestTurns.add(new AssistantPayload.Turn("user", prompt));');
    linea(control, 77, 'turns.clear(); turns.addAll(requestTurns);');
    linea(envio, 14, 'history.isEmpty() || history.size() > 10 || !history.get(history.size() - 1).role.equals("user")');
    linea(envio, 17, 'turn.content.trim().isEmpty() || turn.content.length() > (turn.role.equals("user") ? 4000 : 12000)');
    linea(asistente, 43, 'const PROMPT_MAX = 4000;');
    linea(asistente, 45, 'const VENTANA = 8;');
    linea(asistente, 47, 'const PETICION_MAX = 10;');
    linea(asistente, 49, 'const RESPUESTA_MAX = 12000;');
    linea(asistente, 114, 'if (!consent || turnos.length === 0 || turnos.length > PETICION_MAX) return false;');
    linea(asistente, 118, 'turno.content.length <= (turno.role === \'user\' ? PROMPT_MAX : RESPUESTA_MAX)');
  });

  it('la propuesta de nota: tres, título de ochenta y texto de cinco mil', () => {
    linea(control, 69, 'for (int i = 0; i < Math.min(3, candidates.length()); i++)');
    linea(control, 72, '.equals("prepare_personal_note") && !title.isEmpty() && title.length() <= 80 && !text.isEmpty() && text.length() <= 5000');
    linea(control, 75, 'if (message.trim().isEmpty() && safeProposals.isEmpty()) throw new IllegalStateException("Empty response");');
    linea(asistente, 51, 'const PROPUESTAS_MAX = 3;');
    linea(asistente, 52, 'const TITULO_MAX = 80;');
    linea(asistente, 53, 'const NOTA_MAX = 5000;');
    linea(asistente, 202, 'for (const item of (dato.proposals as unknown[]).slice(0, PROPUESTAS_MAX))');
    linea(asistente, 207, 'if (!title || title.length > TITULO_MAX || !text || text.length > NOTA_MAX) continue;');
    linea(asistente, 210, "if (!mensaje.trim() && validas.length === 0) throw new Error('Empty response');");
  });

  it('el viaje es el mismo viaje: sin redirecciones, con su plazo y su techo de bytes', () => {
    linea(control, 19, 'BASE = "https://wrgram.webrom.cc/api/v1/assistant"');
    linea(control, 100, 'new URL(BASE + (option.equals("free-pool") ? "/free-pool" : option.equals("qoder-efficient") ? "/qoder/efficient" : option.equals("qoder") ? "/qoder" : "") + path).openConnection()');
    linea(control, 101, 'setConnectTimeout(5000); request.setReadTimeout(15_000); request.setInstanceFollowRedirects(false)');
    linea(control, 102, 'setRequestProperty("Accept", "application/json"); request.setRequestProperty("Cache-Control", "no-store")');
    linea(control, 106, 'setRequestMethod("POST"); request.setDoOutput(true); request.setRequestProperty("Content-Type", "application/json")');
    linea(control, 110, 'if (code != 200) throw new IllegalStateException("Service unavailable")');
    linea(control, 113, 'if (bytes.size() + count > 196608) throw new IllegalStateException("Response limit")');
    linea(control, 92, 'if (generation != token || !busy) return;');
    linea(control, 96, '}, 20_000);');
    linea(asistente, 39, "const RAIZ = '/api/v1/assistant';");
    linea(asistente, 57, 'const CUERPO_MAX = 196608;');
    linea(asistente, 59, 'const PLAZO_MS = 20_000;');
    linea(asistente, 132, "body: cuerpo, credentials: 'omit', redirect: 'error', signal: senal,");
    linea(asistente, 134, "if (!respuesta.ok) throw new Error('Service unavailable');");
    linea(asistente, 136, "if (bytes.byteLength > CUERPO_MAX) throw new Error('Response limit');");
    // El servicio existe en los dos transportes que ya publica el proyecto.
    linea(borde, 163, "'/api/v1/assistant/status', '/api/v1/assistant/chat'");
    linea(servicio, 35, "'/v1/assistant/status', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }");
    linea(servicio, 39, "'/v1/assistant/chat', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }");
  });
});

describe('el transporte web y lo que se queda en el aparato', () => {
  it('los tres nombres viajan con las funciones del navegador, no con el rpc del miniPC', () => {
    linea(navegador, 2, "import { ASSISTANT_METHODS, assistantOperation } from './web-assistant';");
    linea(navegador, 20, "  'assistant.status', 'assistant.consent', 'assistant.send',");
    linea(navegador, 39, 'if (ASSISTANT_METHODS.has(method)) return await assistantOperation(method, params, notify);');
    linea(asistente, 227, "export const ASSISTANT_METHODS = new Set(['assistant.status', 'assistant.consent', 'assistant.send']);");
    linea(asistente, 239, "if (method === 'assistant.status') { comprobar(); return true; }");
    // El miniPC no los ha oído nunca, y no debe oírlos: no llevan sesión de Telegram.
    expect(operaciones).not.toContain('assistant.');
    expect(text('../../../apps/api/src/telegram/rpc.ts')).not.toContain('assistant.');
  });

  it('el fotograma de estado lleva los seis campos, los que proyecta el puente', () => {
    linea(fotos, 41, 'for(AssistantPayload.Turn turn:assistant.history())turns.put(new JSONObject().put("role",turn.role).put("content",turn.content))');
    linea(fotos, 42, 'data.put("assistant",new JSONObject().put("state",assistant.state).put("ready",assistant.ready).put("busy",assistant.busy)');
    linea(asistente, 90, 'state: estado, ready, busy, consent, error,');
    linea(asistente, 91, 'turns: turns.map(turno => ({ role: turno.role, content: turno.content })),');
    linea(asistente, 95, 'export const assistantFrame = (): Asistente => proyeccion();');
    linea(puerto, 218, "if (method === 'state' && !answer.error && answer.result && typeof answer.result === 'object')");
    expect(contrato).toContain("assistant: { state: 'Sin comprobar', ready: false, busy: false, consent: false, error: '', turns: [] }");
  });

  it('cerrar sesión tira la conversación, como el `assistant.clear()` del puente', () => {
    linea(puente, 533, 'case "logout":session.logOut();assistant.clear();a.ok(true);break;');
    linea(control, 85, 'generation++; HttpURLConnection current = connection; if (current != null) current.disconnect();');
    linea(control, 86, 'turns.clear(); proposals.clear(); consent = false; busy = false; error = ""; changed();');
    linea(control, 88, 'void revoke() { clear(); }');
    linea(asistente, 106, 'enVuelo?.abort();');
    linea(asistente, 108, 'turns = []; consent = false; busy = false; error = \'\';');
    linea(puerto, 104, 'probe = null; clearAssistant();');
    linea(asistente, 241, "if (params.value === true) { consent = true; pinta(); } else clearAssistant();");
  });

  it('la pantalla sigue pidiendo los tres nombres y la puerta de `busy` es la del controlador', () => {
    linea(control, 37, 'if (busy) return;');
    linea(cascara, 162, 'if (page.equals("assistant")) assistant.status();');
    linea(pantalla, 33, 'ui.button("Actualizar estado de WRIA", false, assistant::status)');
    linea(pantalla, 36, 'if (!checked) assistant.revoke()');
    linea(pantalla, 43, 'if (assistant.send(prompt.getText().toString()))');
    linea(pantalla, 48, 'assistant.clear(); ui.screen.assistantDraft = "";');
    linea(pantalla, 83, 'send.setEnabled(assistant.ready &&');
    linea(asistente, 154, 'if (busy) return;');
    linea(asistente, 182, 'if (busy || !ready || !consent || !texto.trim() || texto.length > PROMPT_MAX) return false;');
    expect(aplicacion).toContain("if(next==='assistant')void run('assistant.status');");
    for (const llamada of ["run('assistant.status')", "run('assistant.consent',{value:event.target.checked})",
      "run('assistant.send',{text})", "run('assistant.consent',{value:false})"]) {
      expect(panel, `falta ${llamada}`).toContain(llamada);
    }
  });

  it('las notas personales, `native.assistant` y el almacenamiento del aparato no viajan', () => {
    linea(puente, 886, 'case "native.assistant":AssistantNotesDialog.show(activity,assistant)');
    expect(politica[11]).toContain('"native.assistant"');
    linea(notas, 17, 'AAD = "wrgram.assistant.notes.v1"');
    linea(notas, 18, 'context.getNoBackupFilesDir(), "assistant-notes.v1.enc"');
    // La web no abre la pantalla nativa ni guarda nada: ni el historial, ni el consentimiento, ni las notas.
    expect(text('./web-browser.ts')).not.toContain('native.assistant');
    expect(text('./web-assistant.ts')).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text('./web-assistant.ts')).not.toMatch(/method:\s*'PUT'|method:\s*'DELETE'/);
  });
});
