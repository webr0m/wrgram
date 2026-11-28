import { TelegramGatewayError } from './tdlib';
import { recorta, type TdValue } from './web-text'; // HH: el rótulo de la fila elegida es lo que lee la persona
import { sponsoredOptions } from './web-sponsor';

/**
 * La denuncia de un chat o de un mensaje, en la orilla del navegador.
 *
 * En Android el asistente vive en la interfaz: `ChatReportFlow` encadena diálogos nativos y guarda en memoria el
 * `optionId` y los `messageIds` entre pasos. En la web no hay diálogo nativo que sostener esa memoria, así que la
 * máquina de estados se quedó en el servidor y el cliente solo responde qué pulsó la persona. Por eso los
 * identificadores opacos de Telegram (los `bytes` de un motivo) y los ids de los mensajes candidatos nunca bajan al
 * navegador: suben posiciones, y aquí se convierten. Un cliente no puede denunciar un mensaje que no esté en su
 * propia pantalla, ni con un motivo que Telegram no haya ofrecido.
 *
 * Los topes son los de Android, medidos en el mismo sitio: 280 segundos de vida (SystemClock en `alive()`), veinte
 * envíos como máximo (`if(++steps>20)`), 1024 caracteres de detalles (el `LengthFilter` del cuadro de texto), 140
 * de etiqueta, 50 candidatos y 20 mensajes elegidos.
 */
export const REPORT_FLOW_TTL = 280_000;
export const REPORT_STEPS = 20;
export const REPORT_TEXT = 1024;
export const REPORT_LABEL = 140;
export const REPORT_CANDIDATES = 50;
export const REPORT_CHOSEN = 20;
/** Una denuncia viva por cuenta deja el mapa casi vacío; el techo es higiene por si un cliente abandona el paso. */
export const REPORT_FLOWS = 8;

export const REPORT_ACCOUNT = 'La cuenta cambió. Vuelve a abrir el menú.';
export const REPORT_STALE = 'La cuenta cambió o la denuncia caducó. No continúes sin revisar su estado.';
export const REPORT_OPEN = 'Ya hay una denuncia abierta. Termínala o cancélala primero.';
export const REPORT_SECRET = 'Los chats secretos no se denuncian desde este flujo.';
export const REPORT_NO_CHAT = 'Telegram no permite denunciar este chat desde aquí.';
export const REPORT_NO_MESSAGE = 'Uno de los mensajes ya no se puede denunciar. Vuelve a seleccionarlo.';
export const REPORT_NO_CANDIDATES = 'No hay mensajes cargados para seleccionar. Abre el chat y vuelve a intentarlo.';
export const REPORT_HISTORY_MOVED = 'Abre la conversación y elige un mensaje para denunciarlo.';
export const REPORT_CHAT_CHANGED = 'La conversación cambió. No se inició la denuncia.';
export const REPORT_MANY_STEPS = 'La denuncia requiere demasiados pasos. Revisa su estado antes de repetirla.';
export const REPORT_PICK = 'Elige entre 1 y 20 mensajes.';
export const REPORT_NEED_TEXT = 'Telegram solicita detalles.';
export const REPORT_BAD_STEP = 'Este paso de denuncia no está disponible.';
export const REPORT_CLOSED = 'La denuncia ya se cerró. Vuelve a abrirla desde el chat.';
export const REPORT_REVIEW = 'Se enviará una denuncia a los moderadores de Telegram. Telegram solicitará el motivo, '
  + 'los detalles o los mensajes que hagan falta. Elegir un motivo puede cerrar la denuncia en el acto. '
  + 'No se bloquea a nadie ni se borra contenido automáticamente.';

export interface WebReportCandidate {
  id: number;
  label: string;
}

export interface WebReportFlow {
  owner: string;
  chat: string;
  messageMode: boolean;
  ids: number[];
  option: string;
  details: string;
  options: string[];
  candidates: WebReportCandidate[];
  /** Qué paso está esperando el servidor: un `text` fuera de su paso no vale. */
  pending: '' | 'options' | 'text' | 'messages';
  optional: boolean;
  steps: number;
  expiresAt: number;
}

/** El cuadro de revisión de Android: título según el modo y el mismo aviso antes de tocar Telegram. */
export function reportTitle(messageMode: boolean, title: string): string {
  return `${messageMode ? 'Denunciar mensaje' : 'Denunciar chat'} · ${title}`;
}

export function reportKind(result: TdValue): 'done' | 'options' | 'text' | 'messages' {
  switch (String(result._ ?? '')) {
    case 'reportChatResultOk': return 'done';
    case 'reportChatResultOptionRequired': return 'options';
    case 'reportChatResultTextRequired': return 'text';
    case 'reportChatResultMessagesRequired': return 'messages';
    default: throw new TelegramGatewayError(400, REPORT_BAD_STEP);
  }
}

/**
 * Los mensajes que aparecen en la pantalla y que Telegram acepta como prueba. Se descartan los temporales y los de
 * servicio (Android usa `MessageExtras.temporary` y exige `sendingState` nulo) y los que aún no salieron, que en la
 * web son los con estado «pending» o «failed». Quedan los últimos 50, que es la ventana que la persona ve.
 */
export function reportCandidates(messages: TdValue[], limit = REPORT_CANDIDATES): WebReportCandidate[] {
  const usable = messages.filter(message => {
    const number = Number(message.messageId ?? 0);
    const status = String(message.web?.status ?? '');
    const kind = String(message.kind ?? '');
    return Number.isSafeInteger(number) && number > 0 && status !== 'pending' && status !== 'failed'
      && kind !== 'temporary' && kind !== 'service';
  });
  const window = usable.slice(Math.max(0, usable.length - limit));
  return window.map(message => {
    const sender = String(message.sender ?? '');
    const body = String(message.text ?? '').replace(/\s+/g, ' ').trim();
    const label = `${sender ? `${sender}: ` : ''}${body || '(sin texto)'}`;
    return { id: Number(message.messageId), label: recorta(label, REPORT_LABEL) }; // `ChatReportFlow.java:106`
  });
}

/** Las posiciones que el navegador devuelve, convertidas en ids que esta servidor ya había ofertado. */
export function reportPicked(candidates: WebReportCandidate[], positions: unknown): number[] {
  if (!Array.isArray(positions) || positions.length > REPORT_CHOSEN) {
    throw new TelegramGatewayError(400, REPORT_PICK);
  }
  const chosen: number[] = [];
  for (const value of positions) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value >= candidates.length) {
      throw new TelegramGatewayError(400, REPORT_PICK);
    }
    const id = candidates[value].id;
    if (!chosen.includes(id)) chosen.push(id);
  }
  if (!chosen.length) throw new TelegramGatewayError(400, REPORT_PICK);
  return chosen;
}

export function reportFlowLive(flow: WebReportFlow | undefined, owner: string): flow is WebReportFlow {
  return !!flow && flow.owner === owner && flow.expiresAt > Date.now();
}

/** La única denuncia abierta de la sesión: Android bloquea la segunda con `reporting`, aquí caduca la vieja. */
export function reportFlowBusy(flows: Map<string, WebReportFlow>, owner: string): boolean {
  const now = Date.now();
  for (const [token, flow] of flows) {
    if (flow.expiresAt <= now) flows.delete(token);
    else if (flow.owner === owner) return true;
  }
  return false;
}

export function newReportFlow(owner: string, chat: string, messageMode: boolean, ids: number[]): WebReportFlow {
  return {
    owner, chat, messageMode, ids, option: '', details: '', options: [], candidates: [],
    pending: '', optional: false, steps: 0, expiresAt: Date.now() + REPORT_FLOW_TTL,
  };
}

export type WebReportStep =
  | { step: 'confirm'; title: string; text: string; token: string }
  | { step: 'options'; title: string; options: { index: number; text: string }[]; token: string }
  | { step: 'text'; title: string; text: string; optional: boolean; token: string }
  | { step: 'messages'; title: string; hint: string; messages: { index: number; label: string }[]; token: string };

export function reportConfirm(flow: WebReportFlow, token: string, title: string): WebReportStep {
  return { step: 'confirm', title: reportTitle(flow.messageMode, title), text: REPORT_REVIEW, token };
}

export function reportOptionsStep(step: ReturnType<typeof sponsoredOptions>, token: string): WebReportStep {
  return { step: 'options', title: step.title, options: step.options, token };
}

export function reportTextStep(optional: boolean, token: string): WebReportStep {
  return {
    step: 'text', title: 'Detalles para Telegram',
    text: optional ? 'Detalles (opcional)' : 'Detalles de la denuncia', optional, token,
  };
}

export function reportMessagesStep(candidates: WebReportCandidate[], token: string): WebReportStep {
  return {
    step: 'messages', title: 'Mensajes para denunciar · hasta 20', hint: REPORT_PICK, token,
    // La pantalla pinta y numera; el id de TDLib se queda aquí para no dar material a un cliente inventivo.
    messages: candidates.map((candidate, index) => ({ index, label: candidate.label })),
  };
}

/** El motivo que Telegram pidió se anota antes del siguiente envío: es un `bytes` opaco que no sale de aquí. */
export function takeReportText(result: TdValue): { option: string; optional: boolean } {
  const option = String(result.option_id ?? '');
  if (option.length > 4096) throw new TelegramGatewayError(400, REPORT_BAD_STEP);
  return { option, optional: result.is_optional === true };
}
