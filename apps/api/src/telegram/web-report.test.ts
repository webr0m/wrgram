import { describe, expect, it } from 'vitest';
import {
  newReportFlow, reportCandidates, reportConfirm, reportFlowBusy, reportFlowLive, reportKind, reportMessagesStep,
  reportOptionsStep, reportPicked, reportTextStep, reportTitle, takeReportText,
  REPORT_CANDIDATES, REPORT_CHOSEN, REPORT_FLOWS, REPORT_FLOW_TTL, REPORT_LABEL, REPORT_STEPS, REPORT_TEXT,
} from './web-report';

/**
 * El asistente de denuncia de Android (`ChatReportFlow.java`) vive en la interfaz nativa; en la web la máquina de
 * estados se quedó en el servidor y quien pulsa manda posiciones. Esta prueba mide las reglas que hacen que eso
 * siga siendo seguro: los topes copiados del puente, el filtrado de los candidatos, y que ningún identificador de
 * TDLib salga hacia el navegador.
 */
const row = (id: number, over: Record<string, unknown> = {}) => ({
  messageId: id, chatId: '100', sender: 'Ana', text: `Mensaje ${id}`, kind: 'text', web: { status: 'sent' }, ...over,
});

describe('los pasos de la denuncia', () => {
  it('solo conoce los cuatro que devuelve TDLib', () => {
    expect(['reportChatResultOk', 'reportChatResultMessagesRequired', 'reportChatResultTextRequired', 'reportChatResultOptionRequired']
      .map(kind => reportKind({ _: kind }))).toEqual(['done', 'messages', 'text', 'options']);
    expect(() => reportKind({ _: 'reportStoryResultOk' })).toThrow(/paso de denuncia no está disponible/);
    expect(() => reportKind({})).toThrow();
  });

  it('los detalles miden lo mismo que el cuadro de texto de Android', () => {
    expect([REPORT_TEXT, REPORT_LABEL, REPORT_CANDIDATES, REPORT_CHOSEN, REPORT_STEPS, REPORT_FLOWS, REPORT_FLOW_TTL])
      .toEqual([1024, 140, 50, 20, 20, 8, 280_000]);
  });

  it('el motivo pedido por Telegram se queda en bytes de tamaño razonable', () => {
    expect(takeReportText({ option_id: 'YQ==', is_optional: true })).toEqual({ option: 'YQ==', optional: true });
    expect(takeReportText({ option_id: '', is_optional: false })).toEqual({ option: '', optional: false });
    expect(() => takeReportText({ option_id: 'x'.repeat(4097) })).toThrow();
  });
});

describe('los mensajes que se ofertan como prueba', () => {
  it('descarta lo temporal, lo de servicio y lo que aún no salió', () => {
    const candidates = reportCandidates([
      row(1), row(2, { kind: 'temporary' }), row(3, { kind: 'service' }),
      row(4, { web: { status: 'pending' } }), row(5, { web: { status: 'failed' } }), row(6, { web: {} }),
    ]);
    expect(candidates.map(item => item.id)).toEqual([1, 6]);
  });

  it('etiqueta con el nombre y el texto, sin línea ni larguísimos, y sin texto lo dice', () => {
    const [only] = reportCandidates([row(9, { text: '  una   frase\n con   saltos  ' })]);
    expect(only.label).toBe('Ana: una frase con saltos');
    const [longest] = reportCandidates([row(10, { text: 'y'.repeat(400) })]);
    expect(longest.label).toHaveLength(REPORT_LABEL + 1); // HH: `ChatReportFlow.java:106` recorta la etiqueta con `NativeSnapshot.limit`.
    const [empty] = reportCandidates([row(11, { text: '' })]);
    expect(empty.label).toBe('Ana: (sin texto)');
    const [nameless] = reportCandidates([{ messageId: 12, chatId: '100', text: 'Sin remitente', kind: 'text' }]);
    expect(nameless.label).toBe('Sin remitente');
  });

  it('oferta los últimos cincuenta, en el orden en que se leyeron', () => {
    const many = Array.from({ length: 130 }, (_, index) => row(index + 1));
    const candidates = reportCandidates(many);
    expect(candidates).toHaveLength(REPORT_CANDIDATES);
    expect(candidates[0].id).toBe(81);
    expect(candidates.at(-1)?.id).toBe(130);
    expect(reportCandidates(many, 3).map(item => item.id)).toEqual([128, 129, 130]);
    expect(reportCandidates([])).toEqual([]);
  });

  it('nada entra en la oferta si el identificador no es un número', () => {
    expect(reportCandidates([
      { messageId: 0, text: 'cero', kind: 'text' }, { messageId: -3, text: 'negativo', kind: 'text' },
      { messageId: 1.5, text: 'quebrado', kind: 'text' }, { text: 'sin id', kind: 'text' },
      { messageId: Number.MAX_SAFE_INTEGER, text: 'enorme', kind: 'text' },
    ]).map(item => item.id)).toEqual([Number.MAX_SAFE_INTEGER]);
  });
});

describe('lo que el navegador puede responder', () => {
  const candidates = [{ id: 11, label: 'a' }, { id: 12, label: 'b' }, { id: 13, label: 'c' }];

  it('convierte posiciones en ids y repite ninguna dos veces', () => {
    expect(reportPicked(candidates, [2, 0, 2])).toEqual([13, 11]);
  });

  it('no acepta posiciones inventadas, vacías, pasadas de veinte ni de otro tipo', () => {
    for (const value of [[], [3], [-1], ['1'], [1.5], [null], 1, { 0: 1 }, Array.from({ length: 21 }, () => 0)]) {
      expect(() => reportPicked(candidates, value), JSON.stringify(value)).toThrow(/Elige entre 1 y 20 mensajes/);
    }
  });

  it('un paso caducado o de otra cuenta deja de existir', () => {
    const flow = newReportFlow('9', '100', false, []);
    expect(reportFlowLive(flow, '9')).toBe(true);
    expect(reportFlowLive(flow, '12')).toBe(false);
    expect(reportFlowLive(undefined, '9')).toBe(false);
    flow.expiresAt = Date.now() - 1;
    expect(reportFlowLive(flow, '9')).toBe(false);
  });

  it('el puesto libre solo se libera cuando caduca, y la cuenta ajena no lo ocupa', () => {
    const flows = new Map<string, any>();
    flows.set('uno', newReportFlow('9', '100', false, []));
    expect(reportFlowBusy(flows, '9')).toBe(true);
    expect(reportFlowBusy(flows, '12')).toBe(false);
    flows.set('dos', { ...newReportFlow('9', '100', false, []), expiresAt: Date.now() - 1 });
    expect(reportFlowBusy(flows, '12')).toBe(false);
    expect([...flows.keys()]).toEqual(['uno']);
  });
});

describe('la forma de cada paso', () => {
  it('la revisión nombra el modo y el chat, con el aviso de Android', () => {
    const flow = newReportFlow('9', '100', true, [7]);
    expect(reportConfirm(flow, 'tok', 'Sala')).toEqual({
      step: 'confirm', title: 'Denunciar mensaje · Sala', token: 'tok',
      text: expect.stringContaining('Telegram solicitará el motivo'),
    });
    expect(reportTitle(false, 'x')).toBe('Denunciar chat · x');
  });

  it('los motivos, los detalles y los mensajes salen con su token y sin bytes', () => {
    expect(reportOptionsStep({ title: 'Motivo', options: [{ index: 0, text: 'Spam' }], ids: ['YQ=='] }, 'tok'))
      .toEqual({ step: 'options', title: 'Motivo', options: [{ index: 0, text: 'Spam' }], token: 'tok' });
    expect(reportTextStep(true, 'tok')).toEqual({
      step: 'text', title: 'Detalles para Telegram', text: 'Detalles (opcional)', optional: true, token: 'tok',
    });
    expect(reportMessagesStep([{ id: 3, label: 'Ana: hola' }, { id: 4, label: 'Ana: adiós' }], 'tok')).toEqual({
      step: 'messages', title: 'Mensajes para denunciar · hasta 20', hint: 'Elige entre 1 y 20 mensajes.',
      messages: [{ index: 0, label: 'Ana: hola' }, { index: 1, label: 'Ana: adiós' }], token: 'tok',
    });
  });

  it('un flujo nuevo no ha pisado Telegram todavía', () => {
    expect(newReportFlow('9', '100', false, [])).toMatchObject({
      owner: '9', chat: '100', ids: [], option: '', details: '', options: [], candidates: [],
      pending: '', optional: false, steps: 0,
    });
  });
});
