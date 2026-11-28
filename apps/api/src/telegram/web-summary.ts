import { recorta, type TdValue } from './web-text';

/**
 * La línea con la que Android nombra el contenido cuando la fila no tiene pie de foto. En el puente vive repartida
 * en tres sitios: `MessageExtras.summary:14-35` —ubicación, lugar, contacto, emoji animado, los dos dados, juego,
 * historia y contenido ilegible—, `NativeSnapshot.caption:487` para el regalo y `TdSession.text:1406` para la
 * factura. Antes de esta ronda el catálogo conocía seis brazos con frases que el teléfono no escribe y dejaba caer
 * los otros seis —historia, ubicación en vivo, emoji animado, dado con apuesta, regalo y multimedia de pago— en
 * «Contenido no compatible todavía.», teniendo la tarjeta de la pantalla escrita desde la ronda CX. La multimedia
 * de pago sigue por `shown`: `NativeSnapshot.formatted:510` le pone el pie delante, como hace el catálogo.
 */

const str = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));

/** `MessageExtras.text:136`: la cadena suelta, con el techo de `NativeSnapshot.limit:552` y su punto suspensivo. */
const texto = (value: unknown, fallback: string): string => {
  const valor = str(value);
  return valor.trim() === '' ? fallback : recorta(valor, 2048);
};

/** `MessageExtras.result:135`: un dado que todavía no cayó no es un cero. */
const resultado = (value: unknown): string => {
  const numero = Number(value);
  return Number.isFinite(numero) && numero > 0 ? String(Math.trunc(numero)) : 'En curso';
};

/** `MessageExtras.contactName:137-140`: nombre y apellido, o la palabra suelta cuando no hay ninguno de los dos. */
export function contactName(contact: TdValue | undefined): string {
  if (!contact) return 'Contacto';
  return texto(`${texto(contact.first_name, '')} ${texto(contact.last_name, '')}`.trim(), 'Contacto');
}

/**
 * Los doce brazos del puente que la fila nombra, con sus frases letra por letra. El del juego pasa antes por
 * `NativeSnapshot.formatted:511`, que enseña el texto del juego y solo si no está vacío; el del regalo no mira el
 * suyo porque `caption:487` lo corta antes de llegar a `TdSession.text:1392`. La reserva es la frase con la que
 * `TdSession.text:1408` despide lo que ninguno de los dos nombra, y no se alcanza desde los casos del catálogo,
 * que llaman por tipo.
 */
export function summaryLine(content: TdValue | undefined, fallback = 'Contenido del mensaje no disponible'): string {
  if (!content || typeof content._ !== 'string') return fallback; // la guarda estrecha `content` para los doce brazos de debajo
  const kind = content._;
  if (kind === 'messageLocation') return 'Ubicación';
  if (kind === 'messageLiveLocation') return 'Ubicación en vivo';
  if (kind === 'messageVenue') return texto(content.venue?.title, 'Lugar');
  if (kind === 'messageContact') return `Contacto · ${contactName(content.contact)}`;
  if (kind === 'messageAnimatedEmoji') return texto(content.emoji, 'Emoji animado');
  if (kind === 'messageDice') return `${texto(content.emoji, '🎲')} · ${resultado(content.value)}`;
  if (kind === 'messageStakeDice') return `🎲 Dado con apuesta · ${resultado(content.value)}`;
  if (kind === 'messageGame') {
    const dicho = str(content.game?.text?.text);
    if (dicho.trim() !== '') return dicho;
    return texto(content.game?.title, 'Juego de Telegram');
  }
  if (kind === 'messageStory') return content.via_mention === true ? 'Mención en una historia' : 'Historia compartida';
  if (kind === 'messageUnsupported') return 'Esta versión de TDLib no puede leer el contenido de este mensaje.';
  if (kind === 'messageGift') return 'Regalo de Telegram';
  if (kind === 'messageInvoice') return 'Solicitud de pago';
  return fallback;
}
