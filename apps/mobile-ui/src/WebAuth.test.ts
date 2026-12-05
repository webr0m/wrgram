import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { State } from './contract';
import { WebAuth, switchWebLoginToPhone } from './WebAuth';

const state = (auth: string, extra = {}) => ({ auth, consent: true, access: { checked: true, allowed: true }, ...extra }) as State;
const run = <T,>() => Promise.resolve(true as T);
describe('acceso web directo a Telegram', () => {
  it('ofrece QR e instrucciones con alternativa de teléfono sin pedir edad o consentimiento previo', () => {
    const html = renderToStaticMarkup(createElement(WebAuth, { state: state('qr', { qrImage: 'data:image/png;base64,example' }), run }));
    expect(html).toContain('data:image/png;base64,example');
    expect(html).toContain('Ajustes → Dispositivos → Vincular dispositivo');
    expect(html).toContain('Iniciar sesión con número de teléfono');
    expect(html).toContain('WRGram mantiene tu sesión en su servidor');
    expect(html).not.toMatch(/checkbox|fecha de nacimiento|residencia|access.declare/);
  });
  it('ofrece teléfono internacional, código y 2FA con campos separados', () => {
    const phone = renderToStaticMarkup(createElement(WebAuth, { state: state('phone'), run, initialMode: 'phone' }));
    expect(phone).toContain('type="tel"'); expect(phone).toContain('+56 9 1234 5678'); expect(phone).toContain('Iniciar sesión con código QR');
    const code = renderToStaticMarkup(createElement(WebAuth, { state: state('code'), run }));
    expect(code).toContain('autoComplete="one-time-code"'); expect(code).toContain('Reenviar código');
    const password = renderToStaticMarkup(createElement(WebAuth, { state: state('password', { authHint: 'Pista de prueba', authRecoveryAvailable: true }), run }));
    expect(password).toContain('type="password"'); expect(password).toContain('Pista de prueba'); expect(password).toContain('¿Olvidaste la contraseña?');
  });
  it('cambia del QR al teléfono reiniciando solo un acceso pendiente', async () => {
    const send = vi.fn().mockResolvedValue(true);
    expect(await switchWebLoginToPhone(send, 'qr')).toBe(true);
    expect(send.mock.calls).toEqual([['logout', { onlyPending: true }], ['connect']]);
  });
  it('informa del público 17+ y mantiene los requisitos de registro enviados por Telegram', () => {
    const html=renderToStaticMarkup(createElement(WebAuth,{state:state('registration',{authMinAge:18,authTerms:'Condiciones recibidas de Telegram'}),run}));
    expect(html).toContain('17 años o más');expect(html).toContain('18');expect(html).toContain('años para registrarte en Telegram');
    expect(html).toContain('Condiciones recibidas de Telegram');expect(html).not.toMatch(/type="date"|access.declare/);
  });
  it('conserva la sesión cuando ya está autenticada o el servidor rechaza el cambio', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    expect(await switchWebLoginToPhone(send, 'ready')).toBe(false); expect(send).not.toHaveBeenCalled();
    expect(await switchWebLoginToPhone(send, 'qr')).toBe(false); expect(send).toHaveBeenCalledTimes(1);
    expect(await switchWebLoginToPhone(send, 'phone')).toBe(true); expect(send).toHaveBeenCalledTimes(1);
  });
});
