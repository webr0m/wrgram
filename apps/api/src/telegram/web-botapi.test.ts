import { describe, expect, it, vi } from 'vitest';
import {
  BOT_BAD_METHOD, BOT_BAD_TOKEN, BOT_CONNECT_MS, BOT_DESC_LIMIT, BOT_HOST, BOT_MAX_BYTES, BOT_READ_MS,
  BOT_REJECTED, BOT_TIMEOUT, BOT_TOKEN_REJECTED, BOT_UNAUTHORIZED, BOT_UNREACHABLE,
  botPath, botStatusProblem, callBotApi, safeDescription, validToken,
} from './web-botapi';

/**
 * El transporte de la Bot API se prueba con la ruta ya armada y el cuerpo ya serializado, que es exactamente lo
 * que `BotApi.java` entrega a su `HttpURLConnection` (`:56-64`): así el test juzga las negativas y el orden, no
 * el socket. Lo que el socket hace —no seguir redirecciones y recortar la respuesta— se mide por separado.
 */
const TOKEN = '123456789:AAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

describe('las tres formas que el puente exige antes de abrir el socket', () => {
  it('el token es un id de bot seguido de su secreto, y nada más', () => {
    expect(validToken(TOKEN)).toBe(true);
    expect(validToken('1:abcdefghijklmnopqrstuvwxyz12345')).toBe(true);
    expect(validToken('123456789:AAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/../../etc')).toBe(false);
    expect(validToken('sinDosPuntos')).toBe(false);
    expect(validToken('abc:AAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')).toBe(false);
    expect(validToken(TOKEN.slice(0, 5) + ':' + 'a'.repeat(24))).toBe(false);
    expect(validToken(undefined)).toBe(false);
    expect(validToken(12)).toBe(false);
  });
  it('la ruta la arma el puente y lleva el token dentro', () => {
    expect(botPath(TOKEN, 'sendMessage')).toBe(`/bot${TOKEN}/sendMessage`);
    expect(BOT_HOST).toBe('api.telegram.org');
  });
  it('los cuatro números del viaje son los de android', () => {
    expect(BOT_CONNECT_MS).toBe(10_000);
    expect(BOT_READ_MS).toBe(15_000);
    expect(BOT_MAX_BYTES).toBe(65_536);
    expect(BOT_DESC_LIMIT).toBe(200);
  });
});

describe('la descripción que devuelve Telegram', () => {
  it('sin texto, o en blanco, se queda con la frase genérica', () => {
    expect(safeDescription(undefined, TOKEN)).toBe(BOT_REJECTED);
    expect(safeDescription('   ', TOKEN)).toBe(BOT_REJECTED);
    expect(safeDescription(42, TOKEN)).toBe(BOT_REJECTED);
  });
  it('repite el token y no se le muestra', () => {
    expect(safeDescription(`Bad Request: wrong auth token ${TOKEN}`, TOKEN)).toBe(BOT_TOKEN_REJECTED);
    expect(safeDescription('Bad Request: wrong auth token', TOKEN)).toBe('Bad Request: wrong auth token');
  });
  it('corta a lo que la pantalla va a leer', () => {
    expect(safeDescription('e'.repeat(400), TOKEN)).toHaveLength(BOT_DESC_LIMIT);
  });
  it('el 401 tiene su frase y el resto lleva la cifra', () => {
    expect(botStatusProblem(401)).toBe(BOT_UNAUTHORIZED);
    expect(botStatusProblem(503)).toBe('La Bot API respondió 503.');
  });
});

describe('el orden de negativas de BotApi.call', () => {
  it('un token o un método malos no llegan al transporte', async () => {
    const viaje = vi.fn(async () => ({ status: 200, body: '{"ok":true,"result":{}}' }));
    const call = callBotApi(viaje);
    await expect(call('no-es-un-token', 'getMe', null)).resolves.toEqual({ error: BOT_BAD_TOKEN });
    await expect(call(TOKEN, 'get me', null)).resolves.toEqual({ error: BOT_BAD_METHOD });
    await expect(call(TOKEN, '', null)).resolves.toEqual({ error: BOT_BAD_METHOD });
    expect(viaje).not.toHaveBeenCalled();
  });
  it('sin payload viaja la ruta sola, y con payload viaja el json ya escrito', async () => {
    const vistas: [string, string | undefined][] = [];
    const call = callBotApi(async (path, body) => {
      vistas.push([path, body]);
      return { status: 200, body: JSON.stringify({ ok: true, result: { id: 123456789, username: 'sample_bot' } }) };
    });
    await expect(call(TOKEN, 'getMe', null)).resolves.toEqual({ result: { id: 123456789, username: 'sample_bot' } });
    await call(TOKEN, 'sendMessage', { chat_id: '100', text: 'hola' });
    expect(vistas[0]).toEqual([botPath(TOKEN, 'getMe'), undefined]);
    expect(vistas[1]).toEqual([botPath(TOKEN, 'sendMessage'), JSON.stringify({ chat_id: '100', text: 'hola' })]);
  });
  it('un ok:false sale como error suyo, no como resultado', async () => {
    const call = callBotApi(async () => ({ status: 200, body: JSON.stringify({ ok: false, description: 'Bad Request: chat not found' }) }));
    await expect(call(TOKEN, 'sendMessage', { chat_id: '100' })).resolves.toEqual({ error: 'Bad Request: chat not found' });
  });
  it('un 4xx sin cuerpo se traduce por su cifra', async () => {
    const call = callBotApi(async () => ({ status: 401, body: '' }));
    await expect(call(TOKEN, 'getMe', null)).resolves.toEqual({ error: BOT_UNAUTHORIZED });
  });
  it('un ok:true sin objeto resulta vacío, como el `optJSONObject` de android', async () => {
    const call = callBotApi(async () => ({ status: 200, body: '{"ok":true,"result":true}' }));
    await expect(call(TOKEN, 'deleteMessage', {})).resolves.toEqual({});
  });
  it('un cuerpo que no es json es el viaje fallido de :82', async () => {
    const call = callBotApi(async () => ({ status: 200, body: '<html>502 Bad Gateway</html>' }));
    await expect(call(TOKEN, 'getMe', null)).resolves.toEqual({ error: BOT_UNREACHABLE });
  });
  it('el plazo vencido se distingue del resto de fallos de red', async () => {
    const call = callBotApi(async () => { throw new Error(BOT_TIMEOUT); });
    await expect(call(TOKEN, 'getMe', null)).resolves.toEqual({ error: BOT_TIMEOUT });
    const otro = callBotApi(async () => { throw new Error('getaddrinfo ENOTFOUND'); });
    await expect(otro(TOKEN, 'getMe', null)).resolves.toEqual({ error: BOT_UNREACHABLE });
  });
});
