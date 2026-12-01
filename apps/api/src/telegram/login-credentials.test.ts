import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeEmail, normalizePhone, requireCode, requireEmailCode, requirePassword } from './login-credentials';

/**
 * Ronda EJ · las credenciales de acceso se validan con la forma de Android, no con una propia.
 *
 * El puente tiene una sola puerta (`NativeBridge.java:527`) por la que entran el número, el código, el correo
 * y la contraseña, y dentro decide `TdSession.authenticate` (`:525-550`) con sus expresiones y sus frases. La web
 * tiene dos —`/v1/telegram/login/*` y el verbo `authenticate` del rpc—, así que la forma sale de un único sitio:
 * este archivo. Las pruebas leen el java, de modo que cambiar una palabra allí rompa aquí.
 */
const leido = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tdSessionJava = leido('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const bridgeJava = leido('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const frase = (marcador: string): string => {
  const linea = tdSessionJava.split('\n').find(row => row.includes(marcador) && row.includes('fail("'));
  if (!linea) throw new Error(`ninguna negativa de TdSession menciona ${marcador}`);
  return /fail\("([^"]+)"\)/.exec(linea)![1];
};
/** Lo que de verdad sale del validador: el mensaje y el código, no solo «lanzó algo». */
function rechazo(accion: () => unknown): { message: string; statusCode: number } {
  try {
    accion();
  } catch (error) {
    return { message: (error as Error).message, statusCode: (error as { statusCode?: number }).statusCode ?? 0 };
  }
  throw new Error('el validador aceptó lo que debía rechazar');
}

/** `String.matches` vale para toda la cadena, así que en JS hay que anclarla; las `\\` del literal java son `\` en la expresión. */
const expresionCorreo = () => new RegExp(`^${/email\.matches\("([^"]+)"\)/.exec(tdSessionJava)![1].replace(/\\\\/g, '\\')}$`);

describe('correo de acceso', () => {
  it('la expresión de la web es la del puente, carácter por carácter', () => {
    expect(expresionCorreo().source).toBe(/^[^@\s]{1,64}@[^@\s]{1,189}\.[A-Za-z]{2,24}$/.source);
  });

  it('acepta y rechaza lo mismo que Android sobre los mismos vectores', () => {
    const desdeJava = expresionCorreo();
    const casos = ['ana@dominio.com', 'Ana.Suarez+prueba@correo.universidad.edu.pe', 'a@b.co', `${'x'.repeat(64)}@dom.com`,
      `${'x'.repeat(65)}@dom.com`, `${'x'.repeat(189)}.com@dominio.es`, 'ana@@dominio.com', 'ana@dominio', 'ana@.com',
      'ana @dominio.com', 'ana@dominio.c', 'ana@dominio.co1', '', 'sin-arroba.com'];
    for (const caso of casos) {
      const recortado = caso.trim().toLowerCase();
      if (desdeJava.test(recortado)) expect(normalizeEmail(caso), caso).toBe(recortado);
      else expect(rechazo(() => normalizeEmail(caso)).message, caso).toBe(frase('una dirección de correo válida'));
    }
  });

  it('lo normaliza antes de entregarlo, como `TdSession.java:538`', () => {
    expect(normalizeEmail('  RoCio@Domínio.COM  ')).toBe('rocio@domínio.com');
    expect(normalizeEmail('ana@dominio.com')).toBe('ana@dominio.com');
    expect(rechazo(() => normalizeEmail(undefined)).statusCode).toBe(400);
    for (const value of [undefined, null, 42, {}, ['ana@dominio.com']]) {
      expect(rechazo(() => normalizeEmail(value))).toEqual({ message: frase('una dirección de correo válida'), statusCode: 400 });
    }
  });

  it('el código de correo exige solo no estar vacío, que es lo que exige el puente', () => {
    expect(requireEmailCode('  4KD92  ')).toBe('4KD92');
    expect(requireEmailCode('45213')).toBe('45213');
    for (const vacio of ['', '   ', '\t']) expect(rechazo(() => requireEmailCode(vacio)).message).toBe(frase('Escribe el código que recibiste por correo'));
  });

  /** `BridgePolicy.java:61` con el 256 de `NativeBridge.java:527`: el puente no deja pasar un texto más largo, y la web tampoco. */
  it('el techo de largo es el del puente', () => {
    expect(bridgeJava).toContain('session.authenticate(BridgePolicy.text(p,"value",256))');
    expect(bridgeJava).toContain('BridgePolicy.text(p,"password",256)');
    expect(requireEmailCode('K'.repeat(256))).toBe('K'.repeat(256));
    expect(rechazo(() => requireEmailCode('K'.repeat(257))).message).toBe('El código no tiene un formato válido.');
    expect(rechazo(() => requirePassword('ñ'.repeat(257))).message).toBe('Escribe tu contraseña de verificación en dos pasos.');
    expect(rechazo(() => requireEmailCode(7)).message).toBe(frase('Escribe el código que recibiste por correo'));
  });

  it('las otras dos credenciales siguen su propia forma, no la del correo', () => {
    expect(normalizePhone('+34 600 11 22 22')).toBe('+34600112222');
    expect(rechazo(() => normalizePhone('rocio@dominio.com')).message).toBe(frase('prefijo internacional'));
    expect(requireCode(' 4KD-92 ')).toBe('4KD-92');
    expect(rechazo(() => requireCode('')).message).toBe('El código no tiene un formato válido.');
    // El correo aceptaría un código corto, pero un código de SMS no es un correo: cada paso tiene su puerta.
    expect(rechazo(() => normalizeEmail('45213')).message).toBe(frase('una dirección de correo válida'));
  });
});
