import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

/**
 * Ronda DK: la nota de voz, del `MediaRecorder` de Android al micrófono del navegador.
 *
 * **Qué faltaba.** Tres nombres declarados en la lista de permitidos del puente (`BridgePolicy.java:26`) y
 * despachados por Android en `NativeBridge.java:863-865`, sin brazo en ninguna de las dos capas web: la grabadora
 * ya estaba montada (`BatchPanels.tsx:170-188`, llamada desde `App.tsx:1202`), pero el navegador no conocía la
 * familia y `voice.start` se resolvía contra el gateway, que no tiene micrófono. Windows sigue sin ella
 * (`desktopScope.ts:81`).
 *
 * **Qué se prueba aquí.** Que las tres ramas caen sobre su línea; que los siete números de la captura java —60 s,
 * 600 muestras, 100 ms, 100 barras, 31 niveles, 1024 bytes, 64 000 bit/s— son los mismos del módulo del navegador
 * y del gateway, leídos de su línea y no copiados a mano; que las seis frases con las que Android despacha sus
 * seis estados son literalmente las suyas, cada una cotejada contra su línea; que la onda viaja recortada y
 * saneada (`:4943`) y que la barra única en cero de `:4949` es el base64 de un byte y no un invento; y que las tres
 * divergencias —el permiso se mira al enviar y no al abrir el micrófono, la toma no se ata a una conversación del
 * servidor, y `voiceAutoStopped` llega como frame de estado en lugar de salir de la proyección— están escritas
 * donde se producen y no escondidas detrás de un `return true`.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const permitido = text(`${javaDir}BridgePolicy.java`);
const grabadora = text('./web-voice.ts');
const navegador = text('./web-browser.ts');
const puerto = text('./httpPort.ts');
const puenteWeb = text('./bridge.ts');
const aplicacion = text('./App.tsx');
const paneles = text('./BatchPanels.tsx');
const contrato = text('./contract.ts');
const ambito = text('./desktopScope.ts');
const subidas = text('../../api/src/telegram/web-uploads.ts');
const rutas = text('../../api/src/telegram/routes.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const NOMBRES = ['voice.start', 'voice.finish', 'voice.cancel'];

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(cita: string, aguja: string): string {
  const fila = puente[Number(cita) - 1];
  if (fila === undefined) throw new Error(`Falta la línea ${cita}`);
  expect(fila, `${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}
/** El entero que Java escribe justo detrás de su aguja, con sus guiones bajos, para no copiarlo a mano. */
function numeroJava(cita: string, aguja: string): number {
  const fila = linea(cita, aguja);
  const hallado = /^(\d[\d_]*)/.exec(fila.slice(fila.indexOf(aguja) + aguja.length));
  if (!hallado) throw new Error(`${aguja} no va seguida de un número en la línea ${cita}`);
  return Number(hallado[1].replace(/_/g, ''));
}
/** Lo mismo del lado web, donde la casa declara las constantes con `= valor`. */
function numeroWeb(fuente: string, nombre: string): number {
  const hallado = new RegExp(`${nombre} = (\\d[\\d_]*)`).exec(fuente);
  if (!hallado) throw new Error(`${nombre} no está declarada como constante numérica`);
  return Number(hallado[1].replace(/_/g, ''));
}
const criba = subidas.slice(subidas.indexOf('function details(')); // FU: la decisión de formato ya no vive dentro de `put`: el lote de transferencias la subió a `details`, que es la guarda que comparten el bloque y la petición suelta.

describe('las tres ramas del puente, cada una de su línea', () => {
  it.each([
    ['863', 'case "voice.start":startVoice(a);break;'],
    ['864', 'case "voice.finish":finishVoice(a);break;'],
    ['865', 'case "voice.cancel":cancelVoice(a);break;'],
  ])('la rama %s despacha su clave', (at, agujaDeRama) => {
    linea(at, agujaDeRama);
  });
  it('los tres nombres están permitidos por el puente y declarados como función del navegador', () => {
    expect(permitido).toContain('"voice.start","voice.finish","voice.cancel"');
    const bloque = /new Set\(\[([^\]]+)\]/.exec(navegador);
    if (!bloque) throw new Error('La lista de funciones del navegador cambió de forma');
    for (const nombre of NOMBRES) expect(bloque[1], nombre).toContain(`'${nombre}'`);
  });
  it('la grabadora va en su propio módulo y solo se carga al grabar', () => {
    expect(navegador).toContain("if (method.startsWith('voice.')) return await voice(method, notify);");
    expect(navegador).toContain("await import('./web-voice')");
    expect(grabadora).toContain("const UPLOAD_URL = '/api/v1/telegram/upload';");
  });
});

describe('la captura, medida en sus líneas de NativeBridge.java', () => {
  it('los siete números de la política son los mismos de los dos módulos web', () => {
    expect(numeroJava('104', 'voiceStartedAt>=')).toBe(1000 * numeroWeb(grabadora, 'VOICE_MAX_SECONDS'));
    expect(numeroJava('4950', 'Math.max(1,Math.min(')).toBe(numeroWeb(subidas, 'VOICE_MAX_SECONDS'));
    expect(numeroJava('104', 'voiceLevels.size()<')).toBe(numeroWeb(grabadora, 'VOICE_LEVELS'));
    expect(numeroJava('4940', 'postDelayed(voiceSampler,')).toBe(numeroWeb(grabadora, 'SAMPLE_MS'));
    expect(numeroJava('4944', 'int size=Math.min(')).toBe(numeroWeb(grabadora, 'VOICE_BARS'));
    expect(numeroJava('4944', 'Math.max(0,Math.min(')).toBe(31);
    expect(numeroJava('4944', 'int size=Math.min(')).toBe(numeroWeb(subidas, 'VOICE_WAVEFORM_BARS'));
    expect(numeroJava('4949', 'file.length()<')).toBe(numeroWeb(grabadora, 'VOICE_MIN_BYTES'));
    expect(numeroJava('4949', 'file.length()<')).toBe(numeroWeb(subidas, 'VOICE_MIN_BYTES'));
  });
  it('el grabador del navegador reproduce las tres decisiones de formato de Android', () => {
    linea('4939', 'setOutputFormat(android.media.MediaRecorder.OutputFormat.MPEG_4)');
    linea('4939', 'setAudioChannels(1)');
    expect(numeroJava('4939', 'setAudioEncodingBitRate(')).toBe(64000);
    expect(grabadora).toContain("'audio/mp4;codecs=mp4a.40.2'");
    expect(grabadora).toContain('channelCount: 1');
    expect(grabadora).toContain('audioBitsPerSecond: 64000');
  });
  it('la onda sale de la misma aritmética: pico por tramo, raíz y treinta y un niveles', () => {
    linea('4944', 'Math.max(0,Math.min(31,(int)Math.round(Math.sqrt(peak/32767.0)*31)))');
    linea('4944', 'to=Math.max(from+1,(i+1)*voiceLevels.size()/size)');
    expect(grabadora).toContain('Math.max(0, Math.min(31, Math.round(Math.sqrt(peak / 32767) * 31)))');
    expect(grabadora).toContain('const to = Math.max(from + 1, Math.floor((index + 1) * levels.length / size));');
  });
  it('el pico se lleva a la escala de un `short`, que es lo que responde `getMaxAmplitude`', () => {
    linea('104', 'recorder.getMaxAmplitude()');
    expect(grabadora).toContain('Math.abs(value - 128) * 256');
    expect(grabadora).toContain('Math.min(32767, peak)');
  });
  it('a los sesenta segundos se apaga el sensor pero la toma sigue en pie', () => {
    linea('104', 'voiceAutoStopped=true;stopVoiceRecorder();schedule();return;');
    expect(grabadora).toContain('notify?.({ voiceAutoStopped: true })');
    expect(grabadora).toContain('current.endedAt = Date.now();');
  });
});

describe('las seis frases de Android, cotejadas línea por línea', () => {
  it.each([
    ['4927', 'VOICE_BUSY', 'Ya hay una nota de voz en preparación.', grabadora],
    ['4929', 'VOICE_DENIED', 'Este chat no permite notas de voz.', subidas],
    ['4933', 'VOICE_DENIED_MIC', 'No se concedió permiso al micrófono. No se grabó ninguna nota.', grabadora],
    ['4941', 'VOICE_NO_START', 'No se pudo iniciar la grabación de voz.', grabadora],
    ['4946', 'VOICE_NONE', 'No hay una nota de voz en curso.', grabadora],
    ['4949', 'VOICE_EMPTY', 'La grabación quedó vacía. Inténtalo de nuevo.', subidas],
  ])('%s dice %s', (at, exportable, frase, fuente) => {
    linea(at, `"${frase}"`);
    expect(fuente, exportable).toContain(`export const ${exportable} = '${frase}';`);
  });
  it('el nombre y el contenedor proyectados son los de la fila de `:4950`', () => {
    linea('4951', 'item.name="Nota de voz.m4a"');
    linea('4951', 'item.mime="audio/mp4";item.voice=true');
    expect(grabadora).toContain("'audio/mp4': 'Nota de voz.m4a'");
  });
  it('el triple que devuelve la subida es el de `:4951`', () => {
    linea('4952', 'a.ok(object("token",token,"duration",duration,"size",item.size))');
    expect(grabadora).toContain('return { token: answer.token, duration, size: answer.size ?? blob.size };');
  });
  it('cancelar sin toma responde `false`, como el `a.ok(false)` de `:4953`', () => {
    linea('4954', 'if(voiceRecorder==null&&voiceFile==null){a.ok(false);return;}');
    expect(grabadora).toContain('if (!current) return false;');
  });
});

describe('el gateway no se fía de lo que declara la pestaña', () => {
  it('el contenedor se comprueba antes que el tamaño: un webm no gasta el viaje', () => {
    const contenedor = criba.indexOf('VOICE_BAD_CONTAINER'), minimo = criba.indexOf('VOICE_MIN_BYTES'); // FU: la tajada pinchada es la de `details`, no la de `put`: el lote partió la subida en dos rutas y la criba de formato subió de nivel.
    expect(contenedor).toBeGreaterThan(-1); expect(minimo, 'el envoltorio se niega antes de medir el cuerpo').toBeGreaterThan(contenedor);
    expect(subidas).toContain("const VOICE_MIME = /^audio\\/(ogg|mp4|m4a|x-m4a|mpeg|mp3)$/;"); expect(subidas.split('details(').length - 1).toBe(3); // FU: firma más los dos llamadores —el bloque en `:171` y la petición suelta en `:198`—: antes la guarda solo vivía dentro de `put`.
    expect(subidas).not.toContain('audio/webm');
  });
  it('la barra en cero de `:4949` es un byte, no una forma vacía', () => {
    linea('4950', 'if(waveform.length==0)waveform=new byte[]{0};');
    expect(subidas).toContain(`export const VOICE_SILENT_WAVEFORM = '${Buffer.from([0]).toString('base64')}';`);
  });
  it('la onda se rechaza antes de tocar TDLib: alfabeto, canónico y cien barras', () => {
    const cuerpo = subidas.slice(indiceDe(subidas, 'export function voiceWaveform'));
    expect(cuerpo).toContain('bars.length > VOICE_WAVEFORM_BARS');
    expect(cuerpo).toContain("throw new TelegramGatewayError(400, VOICE_BAD_WAVEFORM)");
    expect(cuerpo).toContain("bars.toString('base64') !== canonical");
    expect(subidas).toContain('waveform: voiceWaveform(input.waveform),');
  });
  it('la duración declarada se recorta al techo del puente', () => {
    expect(subidas).toContain('input.voice === true ? Math.min(dim(input.duration, 86400), VOICE_MAX_SECONDS)');
  });
  it('las dos cabeceras nuevas entran por la ruta de adjuntos con su tope', () => {
    expect(rutas).toContain("voice: headerText(headers['x-wrgram-voice'], 2) === '1'");
    expect(rutas).toContain("waveform: headerText(headers['x-wrgram-waveform'], 256)");
    expect(grabadora).toContain("'x-wrgram-voice': '1'");
    expect(grabadora).toContain("headers['x-wrgram-waveform'] = base64(bars)");
  });
});

describe('el contenido, en el orden de `sendAttachment`', () => {
  it('la rama java construye su nota con la duración y la forma del adjunto', () => {
    linea('5070', 'content=new TdApi.InputMessageVoiceNote(new TdApi.InputVoiceNote(new TdApi.InputFileLocal(item.path.getPath()),item.voiceDuration,item.waveform)');
  });
  it('el brazo web abre la misma clase con los dos campos recortados', () => {
    expect(brazos).toContain("case 'voiceNote': return { _: 'inputMessageVoiceNote', voice_note: { _: 'inputVoiceNote', voice_note: file, duration: clamp(duration, 1, 60), waveform: upload.waveform || VOICE_SILENT_WAVEFORM }");
  });
  it('la guarda de permisos va antes de construir el contenido y lee el chat de la sesión', () => {
    linea('5070', 'AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.VOICE_NOTE)');
    const envio = brazos.slice(indiceDe(brazos, "case 'send.attachment':"));
    const guarda = envio.indexOf('await noteGuard'), llamar = envio.indexOf('await invoke(');
    expect(guarda).toBeGreaterThan(-1);
    expect(llamar, 'la guarda corre antes de escribir').toBeGreaterThan(guarda);
    const cuerpo = brazos.slice(indiceDe(brazos, 'async function noteGuard'));
    expect(cuerpo).toContain("'can_send_voice_notes' : upload.kind === 'videoNote' ? 'can_send_video_notes' : 'can_send_other_messages'");
    expect(cuerpo).toContain('context.chatOf?.(target)');
    expect(cuerpo).toContain('if (permissions && permissions[field] !== true) invalid(denied);');
  });
});

describe('las capas tocadas, cada una en su línea', () => {
  it('el plazo de las dos órdenes que esperan a la persona es el del puente', () => {
    expect(puenteWeb).toContain("'share.location', 'location.live.start', 'voice.start', 'voice.finish',");
    expect(puenteWeb).toContain('USER_DRIVEN.has(method) ? 300000');
  });
  it('el corte viaja como frame de estado, porque el micrófono vive en la pestaña', () => {
    expect(puerto).toContain("browserOperation(request.method, request.params, state => deliver({ event: 'state', state }))");
    expect(contrato).toContain('export interface State { voiceAutoStopped?: boolean }');
    expect(aplicacion).toContain('autoStopped={state.voiceAutoStopped===true}');
  });
  it('la tarjeta sigue siendo la misma: graba, termina y cancela por el puente', () => {
    expect(paneles).toContain("run<{token:string}>('voice.finish')");
    expect(paneles).toContain("await run('voice.cancel')");
    expect(aplicacion).toContain("void run('voice.cancel')");
    expect(aplicacion).toContain("if(!state.canSend||state.sending||recording)return;void run<boolean>('voice.start')");
  });
});

describe('las tres divergencias, escritas donde se producen', () => {
  it('el permiso se mira al enviar: `startVoice` no pregunta permisos de chat', () => {
    linea('4929', 'chat.permissions.canSendVoiceNotes');
    expect(grabadora).not.toContain('can_send');
    expect(grabadora).toContain('Android lo mira dos veces');
  });
  it('la toma no se ata a una conversación del servidor: la ata el puente al cambiar de chat', () => {
    linea('4947', 'session.activeChat!=voiceChat');
    expect(grabadora).toContain('Android la ata');
    expect(aplicacion).toContain("if(!recording)return;setRecording(false);void run('voice.cancel');");
  });
  it('Windows sigue sin la familia, así que el hueco no se cerró devolviendo `true`', () => {
    expect(ambito).toContain("methods: ['voice.start', 'voice.finish', 'voice.cancel',");
    expect(grabadora).toContain("throw new Error('Función del navegador no disponible.');");
  });
});
