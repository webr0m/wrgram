import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EF: el acceso por QR del cliente web.
 *
 * **Qué faltaba.** La pantalla ya tenía el panel montado —`App.tsx:1606` pinta `.qr-login` con su `state.qrImage`
 * y su aviso de caducidad— pero el botón estaba trabado con `!web` y el gateway no tenía verbo: el paso
 * `authorizationStateWaitOtherDeviceConfirmation` caía en `unsupported` porque no había con qué dibujar el
 * `link` que TDLib entrega. Android lo resuelve en el aparato (`QrCodeImage.java:18-21`), y el comentario de ese
 * archivo dice por qué no se manda la cadena cruda: «the raw URI is never sent to JavaScript or logs».
 *
 * **Qué se prueba aquí.** En Android son cuatro piezas: el brazo del puente (`NativeBridge.java:528`), su sitio en
 * la lista de métodos (`BridgePolicy.java:25`), el cuerpo con sus dos guardas y su 408 (`TdSession.java:584-589`)
 * y el fotograma, que llama `qr` al paso (`NativeSnapshot.java:19`) y pone solo el PNG (`NativeSnapshot.java:24`).
 * Del lado web, el viaje completo: la declaración y el brazo (`rpc.ts:13` y `rpc.ts:140`), la orden con su guarda
 * (`tdlib.ts:603`), el paso dibujado (`tdlib.ts:1399-1402`), la caducidad del fotograma (`tdlib.ts:1104`), la
 * proyección al estado (`tdlib.ts:1034`), las claves del contrato (`web-protocol.ts:14`, `web-protocol.ts:33`,
 * `web-state.ts:152` y `web-state.ts:164`), el frame del stream (`httpPort.ts:133`) y los dos botones sin traba
 * (`App.tsx:1606`). El dibujante en sí se criba en `apps/api/src/telegram/web-qr.test.ts`.
 *
 * Lo que no viaja, y se comprueba para que no se cuele: Windows sigue negándose (`TelegramService.cs:128`, y por
 * eso `desktopScope.ts:101` lo lista), la lista de otras cuentas locales de `TdSession.java:587` no tiene
 * equivalente en el navegador —una sesión por cookie—, y `other_user_ids` sale vacío. Tampoco viaja la cadena
 * cruda del enlace: sale del proceso en forma de píxeles, igual que en Android.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const permitido = rows(`${javaDir}BridgePolicy.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const fotograma = rows(`${javaDir}NativeSnapshot.java`);
const dibujante = rows(`${javaDir}QrCodeImage.java`);
const agenda = rows('../../api/src/telegram/rpc.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const contrato = rows('../../../packages/telegram/src/web-protocol.ts');
const modelo = rows('../../../packages/telegram/src/web-state.ts');
const borde = rows('./httpPort.ts');
const pantalla = rows('./App.tsx').join('\n');
const alcance = rows('./desktopScope.ts');

function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('ronda EF · el modelo android', () => {
  it('el puente pide el QR después de exigir el consentimiento', () => {
    linea(puente, 528, 'case "authenticate.qr":if(!session.consent())throw new IllegalArgumentException();session.requestQrAuthentication();a.ok(true);break;');
    linea(permitido, 25, '"authenticate.qr"');
  });
  it('el cuerpo solo corre mientras se espera teléfono, código o contraseña', () => {
    linea(sesion, 589, 'void requestQrAuthentication(){');
    linea(sesion, 591, 'AuthorizationStateWaitPhoneNumber||authorization instanceof TdApi.AuthorizationStateWaitCode||authorization instanceof TdApi.AuthorizationStateWaitPassword');
    linea(sesion, 591, 'El QR solo se puede solicitar durante el inicio de sesión.');
    linea(sesion, 594, 'Telegram no confirmó la solicitud QR. Puedes seguir con teléfono y código.');
  });
  it('el fotograma llama «qr» al paso y solo manda el PNG', () => {
    linea(fotograma, 19, 'AuthorizationStateWaitOtherDeviceConfirmation)auth="qr"');
    linea(fotograma, 24, 'data.put("qrImage",QrCodeImage.dataUri(');
    expect(fotograma.join('\n')).not.toContain('put("qrLink"');
  });
  it('el dibujante del aparato no deja salir la cadena cruda', () => {
    linea(dibujante, 18, 'if(value==null||!value.startsWith("tg://login?")||value.length()>2048)throw new IllegalArgumentException');
    linea(dibujante, 21, '"data:image/png;base64,"');
  });
});

describe('ronda EF · el gateway', () => {
  it('el nombre está declarado y tiene un solo brazo', () => {
    linea(agenda, 14, "'authenticate.qr',");
    linea(agenda, 154, "case 'authenticate.qr': await session.loginQr(); return session.stateSnapshot();");
    expect(agenda.filter(fila => fila.includes("case 'authenticate.qr'")).length).toBe(1);
  });
  it('la orden reproduce las dos guardas de Android', () => {
    const cuerpo = mapa[651 - 1];
    expect(cuerpo).toContain("if (paso !== 'phone' && paso !== 'code' && paso !== 'password') throw new TelegramGatewayError(409, 'El QR solo se puede solicitar durante el inicio de sesión.');");
    expect(cuerpo).toContain("Telegram no confirmó la solicitud QR. Puedes seguir con teléfono y código.");
    expect(cuerpo).toContain("{ _: 'requestQrCodeAuthentication', other_user_ids: [] }");
  });
  it('el paso se llama qr y se dibuja dentro del proceso', () => {
    linea(mapa, 1578, "case 'authorizationStateWaitOtherDeviceConfirmation': {");
    linea(mapa, 1580, 'const qr = qrLoginImage(state.link);');
    linea(mapa, 1581, "this.setAuth({ step: 'qr', ...(qr ? { qrImage: qr } : { unsupportedReason:");
    expect(mapa.join('\n')).not.toContain('case \'authorizationStateWaitOtherDeviceConfirmation\': { this.setAuth({ step: \'unsupported\'');
  });
  it('el fotograma caduca con el paso y llega al estado', () => {
    linea(mapa, 1183, "if (patch.step && patch.step !== 'qr') delete next.qrImage;");
    linea(mapa, 1107, "...(event.auth.qrImage === undefined ? {} : { qrImage: event.auth.qrImage }),");
  });
});

describe('ronda EF · el viaje hasta la pantalla', () => {
  it('el contrato declara el paso y la imagen', () => {
    linea(contrato, 18, "| 'qr';");
    linea(contrato, 39, 'qrImage?: string;');
  });
  it('el estado y su paquete de autenticación llevan la clave', () => {
    linea(modelo, 191, 'authMinAge?: number; qrImage?: string;');
    linea(modelo, 220, "'authMinAge' | 'qrImage'>");
  });
  it('el stream traduce el frame auth y borra el fotograma viejo', () => {
    linea(borde, 176, "auth?: { step?: string; qrImage?: string }");
    linea(borde, 180, "state: { auth: event.auth.step, qrImage: event.auth.qrImage ?? '' }");
  });
  it('los dos botones volvieron y el panel pinta la imagen', () => {
    expect(pantalla).toContain("{canQr&&!desktop&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}>Iniciar sesión con QR");
    expect(pantalla).toContain("{!desktop&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}>Vincular con QR en su lugar");
    expect(pantalla).toContain('<div className="qr-frame">{state.qrImage?<img src={state.qrImage}');
    expect(pantalla).not.toContain("&&!web&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}");
  });
});

describe('ronda EF · lo que no se finge', () => {
  it('Windows reutiliza la PWA compartida sin un segundo puente QR', () => {
    linea(alcance, 96, "methods: ['authenticate.qr', 'auth.resend', 'accounts.add', 'accounts.switch']");
    const policy = rows('../../desktop/src/WRGram.Desktop/DesktopPolicy.cs');
    const window = rows('../../desktop/src/WRGram.Desktop/MainWindow.xaml.cs');
    expect(policy.join('\n')).toContain('AppAddress = "https://wrgram.webrom.cc/app/"');
    expect(window.join('\n')).toContain('core.Navigate(DesktopPolicy.AppAddress)');
    expect(window.join('\n')).not.toContain('TelegramService');
    expect(window.join('\n')).not.toContain('BridgeException');
  });
  it('el enlace crudo no sale del gateway', () => {
    expect(rows('../../api/src/telegram/web-qr.ts').join('\n')).toContain('link.startsWith(LOGIN_PREFIX)');
    // Lo único que se guarda del estado de Telegram es lo que `qrLoginImage` devuelve: la línea del `setAuth` no
    // lleva `state.link`, y sin esa foto la pantalla no tendría con qué abrir sesión en otro aparato.
    expect(linea(mapa, 1581, "this.setAuth({ step: 'qr',")).not.toContain('state.link');
  });
});
