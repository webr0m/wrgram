import { describe, expect, it } from 'vitest';
import {
  CALL_LOG_BAD_OFFSET, CALL_LOG_MAX_OFFSET, callDuration, callDurationLabel, callLabel, callMatches,
  callMissed, callMore, callNormalize, callOffset, callPage, callParticipants, callRow, callTotal, callVideo, isCall,
} from './web-calllog';
import { TelegramGatewayError } from './tdlib';

/** `over` toca el contenido, que es donde viven la duración, el motivo y si era de vídeo. */
const voice = (over: Record<string, any> = {}) => ({
  _: 'message', id: 7, chat_id: '100', date: 1_700_000_000,
  content: { _: 'messageCall', is_video: false, duration: 42, discard_reason: { _: 'callDiscardReasonMissed' }, ...over },
});
const group = (over: Record<string, any> = {}) => ({
  _: 'message', id: 8, chat_id: '200', date: 1_700_000_500,
  content: { _: 'messageGroupCall', is_video: true, duration: 90, is_active: false, was_missed: false, other_participant_ids: [], ...over },
});

describe('la fila del registro de llamadas', () => {
  it('solo llama llamada a las dos familias que cuenta Telegram', () => {
    expect(isCall(voice().content)).toBe(true);
    expect(isCall(group().content)).toBe(true);
    expect(isCall({ _: 'messageText' })).toBe(false);
    expect(callMissed({ _: 'message', content: { _: 'messageText' } })).toBe(false);
    expect(callVideo({ _: 'message', content: { _: 'messageText' } })).toBe(false);
    expect(callDuration({ _: 'message', content: { _: 'messageText' } })).toBe(0);
  });

  it('una llamada uno a uno se pierde o se rechaza, y el grupo sólo sabe si no se contestó', () => {
    expect(callMissed(voice())).toBe(true);
    expect(callMissed(voice({ discard_reason: { _: 'callDiscardReasonDeclined' } }))).toBe(true);
    expect(callMissed(voice({ discard_reason: { _: 'callDiscardReasonDisconnected' } }))).toBe(false);
    expect(callMissed(voice({ discard_reason: { _: 'callDiscardReasonAccepted' } }))).toBe(false);
    expect(callMissed(group({ was_missed: true }))).toBe(true);
    expect(callMissed(group())).toBe(false);
  });

  it('la duración no existe antes de que alguien conteste', () => {
    expect(callDuration(voice({ duration: 0 }))).toBe(0);
    expect(callDuration(voice({ duration: -5 }))).toBe(0);
    expect(callDuration(voice({ duration: 42 }))).toBe(42);
  });

  it('la frase dicha es la misma que se lee dentro del chat', () => {
    expect(callLabel(voice())).toBe('Llamada perdida');
    expect(callLabel(voice({ discard_reason: { _: 'callDiscardReasonDeclined' } }))).toBe('Llamada rechazada');
    expect(callLabel(voice({ discard_reason: { _: 'callDiscardReasonDisconnected' } }))).toBe('Llamada interrumpida');
    expect(callLabel(voice({ discard_reason: { _: 'callDiscardReasonAccepted' }, duration: 95 }))).toBe('Llamada finalizada · 1 min 35 s');
    expect(callLabel(voice({ is_video: true, duration: 5, discard_reason: { _: 'callDiscardReasonAccepted' } }))).toBe('Videollamada finalizada · 5 s');
    expect(callLabel(group())).toBe('Videollamada finalizada · 1 min 30 s');
    expect(callLabel(group({ is_video: false, was_missed: true, duration: 0 }))).toBe('Llamada de voz perdida');
    expect(callLabel(group({ is_video: false, is_active: true, duration: 0 }))).toBe('Llamada de voz en curso');
    expect(callLabel({ _: 'message', content: { _: 'messageText' } })).toBe('');
    expect(callLabel(group(), 'Beto y Cinta')).toBe('Videollamada finalizada · 1 min 30 s · Otros participantes: Beto y Cinta');
  });

  it('el reloj lo dice como se lee', () => {
    expect(callDurationLabel(0)).toBe('0 s');
    expect(callDurationLabel(-3)).toBe('0 s');
    expect(callDurationLabel(59)).toBe('59 s');
    expect(callDurationLabel(61)).toBe('1 min 1 s');
    expect(callDurationLabel(3725)).toBe('1 h 2 min');
  });

  it('la fila lleva los identificadores en texto y los huecos vacíos', () => {
    expect(callRow(voice(), 'Ana', 'Llamada perdida')).toEqual({
      chatId: '100', messageId: '7', title: 'Ana', label: 'Llamada perdida',
      date: 1_700_000_000, missed: true, video: false, group: false, duration: 42,
    });
    expect(callRow(group(), 'Soporte', 'Videollamada finalizada · 1 min 30 s')).toMatchObject({ chatId: '200', messageId: '8', group: true, video: true, missed: false, duration: 90 });
  });
});

describe('el cursor y las cifras de la página', () => {
  it('un cursor vacío significa desde la última llamada', () => {
    expect(callOffset('')).toBe('');
    expect(callOffset(undefined)).toBe('');
    expect(callOffset(null)).toBe('');
    expect(callOffset('abc123')).toBe('abc123');
  });
  it('un cursor desproporcionado se rechaza con su nombre', () => {
    expect(() => callOffset('x'.repeat(CALL_LOG_MAX_OFFSET + 1))).toThrow(TelegramGatewayError);
    expect(() => callOffset('x'.repeat(CALL_LOG_MAX_OFFSET + 1))).toThrow(CALL_LOG_BAD_OFFSET);
  });
  it('solo el cursor dice si queda registro, aunque la página venga corta', () => {
    expect(callMore('')).toBe(false);
    expect(callMore(undefined)).toBe(false);
    expect(callMore(4)).toBe(false);
    expect(callMore('siguiente')).toBe(true);
  });
  it('un total que Telegram no sabe nunca se pinta negativo', () => {
    expect(callTotal(-1)).toBe(0);
    expect(callTotal(undefined)).toBe(0);
    expect(callTotal('7')).toBe(7);
    expect(callTotal(12)).toBe(12);
  });
  it('la página declara lo que ve y lo que hay', () => {
    const rows = [callRow(voice(), 'Ana', 'Llamada perdida')];
    expect(callPage(rows, 4, 40, 'cursor')).toEqual({ rows, fetched: 4, shown: 1, total: 40, nextOffset: 'cursor', more: true });
    expect(callPage([], 0, -1, '')).toMatchObject({ fetched: 0, shown: 0, total: 0, nextOffset: '', more: false });
  });
});

describe('el filtro por nombre', () => {
  it('los acentos, las mayúsculas y los espacios de sobra no cuentan', () => {
    expect(callNormalize('  José   Pérez ')).toBe('jose perez');
    expect(callMatches('Ana Pérez', 'ana')).toBe(true);
    expect(callMatches('Ana Pérez', 'PÉREZ')).toBe(true);
    expect(callMatches('Ángel', 'angel')).toBe(true);
    expect(callMatches('Ángel', 'ángel')).toBe(true);
    expect(callMatches('Beto', '')).toBe(true);
    expect(callMatches('Beto', '   ')).toBe(true);
    expect(callMatches('Beto', 'ana')).toBe(false);
    expect(callMatches(undefined as any, 'x')).toBe(false);
  });
});

describe('los demás participantes de una llamada de grupo', () => {
  it('tres nombres, el último con «y»', () => {
    expect(callParticipants([])).toBe('');
    expect(callParticipants(['', '   '])).toBe('');
    expect(callParticipants(['Ana'])).toBe('Ana');
    expect(callParticipants(['Ana', 'Beto'])).toBe('Ana y Beto');
    expect(callParticipants(['Ana', 'Beto', 'Cinta'])).toBe('Ana, Beto y Cinta');
  });
  it('lo que se repite no se cuenta dos veces y lo que sobra se corta', () => {
    expect(callParticipants(['Ana', 'Ana', 'Beto'])).toBe('Ana y Beto');
    expect(callParticipants(['Ana', 'Beto', 'Cinta', 'Damián'])).toBe('Ana, Beto y Cinta…');
  });
});
