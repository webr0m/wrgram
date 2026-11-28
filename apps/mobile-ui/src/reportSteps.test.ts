import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * La denuncia de un chat o de un mensaje existe en Android como asistente nativo (`ChatReportFlow.java`): cuadros
 * de diálogo que el sistema opera y que retienen en memoria el motivo en `bytes` y los ids de los mensajes. En la
 * web no hay ventana nativa, así que la máquina de estados se movió al puente y `ReportAction.tsx` pinta el paso
 * que el servidor pidió. Esta prueba mide que las dos orillas sigan diciendo lo mismo: los mismos topes, los
 * mismos textos y ninguna cifra de TDLib viajando escrita por el cliente.
 *
 * Corre en `node`, sin DOM: lo pinned es la forma del componente, y lo único que valida el pintado real es una
 * pasada por el navegador con cuenta real.
 */
const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const JAVA = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';

const ui = text('./ReportAction.tsx');
const gateway = text('../../api/src/telegram/web-operations.ts');
const model = text('../../api/src/telegram/web-report.ts');
const flow = text(`${JAVA}ChatReportFlow.java`);
const policy = text(`${JAVA}ReportPolicy.java`);
const styles = ['./style.css', './visual-polish.css', './audit-fixes.css'].map(path => text(path)).join('\n');

/** Los literales del asistente nativo, para no copiarlos a mano y que se vea cuándo se separan. */
function javaLiteral(marker: string): string {
  const start = flow.indexOf(marker);
  expect(start, marker).toBeGreaterThan(-1);
  const open = flow.indexOf('"', start);
  const close = flow.indexOf('"', open + 1);
  return flow.slice(open + 1, close);
}

describe('la denuncia web sigue al asistente de Android', () => {
  it('los cuatro pasos del puente tienen su fila en la interfaz', () => {
    for (const step of ['confirm', 'options', 'text', 'messages']) {
      expect(model, step).toContain(`step: '${step}'`);
      expect(ui, step).toContain(`step:'${step}'`);
    }
    expect(ui).toContain("type Step=");
    expect(ui).toContain("if(done&&typeof done==='object'&&'token'in done)");
    // Cada continuación lleva el token del flujo: sin él, el puente abriría una denuncia nueva.
    expect(ui).toContain('...(step?{token:step.token}:{})');
  });

  it('cada botón manda el parámetro que el puente sabe leer', () => {
    for (const param of ['confirm:true', 'option:option.index', 'text:details', 'messages:picked', 'cancel:true']) {
      expect(ui, param).toContain(param);
    }
    for (const arm of ["params.confirm !== undefined", "params.option !== undefined", "params.text !== undefined", "params.messages !== undefined", "params.cancel, false"]) {
      expect(gateway, arm).toContain(arm);
    }
    expect(gateway).toContain("case 'chat.report': return await reportStepFlow(context, params, false);");
    expect(gateway).toContain("case 'message.report': return await reportStepFlow(context, params, true);");
  });

  it('los topes son los del puente nativo, leídos del mismo sitio', () => {
    expect(flow).toContain('SystemClock.elapsedRealtime()-started>280_000');
    expect(model).toContain('export const REPORT_FLOW_TTL = 280_000;');
    expect(flow).toContain('if(++steps>20)');
    expect(model).toContain('export const REPORT_STEPS = 20;');
    expect(flow).toContain('new InputFilter.LengthFilter(1024)');
    expect(model).toContain('export const REPORT_TEXT = 1024;');
    expect(ui).toContain('maxLength={1024}');
    expect(flow).toContain('NativeSnapshot.limit(session.senderName(message.senderId)+": "+TdSession.text(message,session),140)');
    expect(model).toContain('export const REPORT_LABEL = 140;');
    expect(flow).toContain('if(candidates.size()>50)');
    expect(model).toContain('export const REPORT_CANDIDATES = 50;');
    expect(flow).toContain('if(chosen.isEmpty()||chosen.size()>20)');
    expect(model).toContain('export const REPORT_CHOSEN = 20;');
    expect(ui).toContain('slice(0,20)');
    expect(ui).toContain('disabled={busy||!picked.length||picked.length>20}');
  });

  it('los textos que ve la persona son los del diálogo nativo', () => {
    for (const marker of ['setPositiveButton("Continuar con la denuncia"', '"Cancelar"', 'setHint(step.isOptional?"Detalles (opcional)":"Detalles de la denuncia"', '"Enviar denuncia"', '.setTitle("Mensajes para denunciar · hasta 20"', '"Denunciar seleccionados"', '"Detalles para Telegram"']) {
      expect(flow, marker).toContain(marker);
    }
    expect(ui).toContain(javaLiteral('setPositiveButton("Continuar con la denuncia"'));
    expect(ui).toContain(javaLiteral('"Enviar denuncia"'));
    expect(ui).toContain(javaLiteral('"Denunciar seleccionados"'));
    // En la web el texto del cuadro y el título de la lista los escribe el puente: la pantalla solo los pinta.
    for (const marker of ['setHint(step.isOptional?', '.setTitle("Detalles para Telegram"', '.setTitle("Mensajes para denunciar']) {
      expect(model, marker).toContain(javaLiteral(marker));
    }
    expect(model).toContain("title: 'Mensajes para denunciar · hasta 20'");
    expect(model).toContain("text: optional ? 'Detalles (opcional)' : 'Detalles de la denuncia'");
    expect(flow).toContain('Toast.makeText(context,"Elige entre 1 y 20 mensajes."');
    expect(model).toContain("export const REPORT_PICK = 'Elige entre 1 y 20 mensajes.';");
    expect(model).toContain("export const REPORT_OPEN = 'Ya hay una denuncia abierta. Termínala o cancélala primero.';");
    expect(flow).toContain('fail("La cuenta cambió o la denuncia caducó. No continúes sin revisar su estado.")');
    expect(model).toContain("export const REPORT_STALE = 'La cuenta cambió o la denuncia caducó. No continúes sin revisar su estado.';");
  });

  it('el paso siguiente lo decide Telegram, no la interfaz', () => {
    expect(model).toContain("case 'reportChatResultOk': return 'done';");
    expect(model).toContain("case 'reportChatResultMessagesRequired': return 'messages';");
    expect(model).toContain("case 'reportChatResultTextRequired': return 'text';");
    expect(model).toContain("case 'reportChatResultOptionRequired': return 'options';");
    expect(policy).toContain('if(result instanceof TdApi.ReportChatResultOk)return "done";');
    expect(gateway).toContain('switch (reportKind(result))');
    // Un paso desconocido se niega antes de prometer una continuación que no existe.
    expect(model).toContain('default: throw new TelegramGatewayError(400, REPORT_BAD_STEP);');
  });

  it('ningún identificador de TDLib baja al navegador', () => {
    expect(ui).not.toContain('optionId');
    expect(ui).not.toContain('.id');
    expect(model).toContain('messages: candidates.map((candidate, index) => ({ index, label: candidate.label }))');
    expect(gateway).toContain('flow.option = flow.options[integer(params.option, 0, flow.options.length - 1)];');
    expect(gateway).toContain('const picked = reportPicked(flow.candidates, params.messages);');
    expect(policy).toContain('if(option==null||option.id==null||option.id.length>4096');
    expect(model).toContain('if (option.length > 4096) throw new TelegramGatewayError(400, REPORT_BAD_STEP);');
  });

  it('la revisión y el bloqueo de un chat secreto salen antes de escribir', () => {
    expect(gateway).toContain("if (chat.type?._ === 'chatTypeSecret') invalid(REPORT_SECRET);");
    expect(gateway).toContain('if (ids.length) await reportChecked(context, target, ids);');
    expect(gateway).toContain('else if (chat.can_be_reported !== true) invalid(REPORT_NO_CHAT);');
    expect(flow).toContain('if(!chat.canBeReported)');
    expect(flow).toContain('if(!properties.canReportChat)');
    expect(gateway).toContain('if (properties.can_report_chat !== true) invalid(REPORT_NO_MESSAGE);');
    expect(flow).toContain('if(session.activeChat!=chatId)');
    expect(gateway).toContain('if (context.activeId() !== flow.chat)');
  });

  it('la interfaz no temporiza ni reintenta sola', () => {
    expect(ui).not.toMatch(/setInterval\(|setTimeout\(/);
    expect(gateway).not.toContain('setTimeout(');
  });

  it('cada clase nueva tiene su regla', () => {
    for (const cls of ['report-step', 'report-note', 'report-choices', 'report-actions', 'report-pick']) {
      expect(styles, cls).toContain(`.${cls}`);
    }
    expect(styles).not.toContain('.report-options');
    expect(ui).toContain('<div className="report-step"');
  });
});
