import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

const ui = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
const settings = ui('SettingsPage.tsx');
const app = ui('App.tsx');
const auth = app.slice(indiceDe(app, 'function Auth('));
const line = (title: string) => settings.split('\n').filter(row => row.includes(`title="${title}"`));

// Cuatro, no cinco: la ronda EH devolvió «Notificaciones push» porque el permiso y la suscripción los sabe el
// navegador y la firma del sobre el gateway —no le queda nada que preguntar al almacén de preferencias de Android—.
const apartadas = ['Sesiones de Telegram', 'Sincronización de la agenda', 'Uso de almacenamiento', 'Google Play'];

describe('alcance del cliente web en Ajustes', () => {
  it('declara la aguja una sola vez', () => {
    expect(settings.match(/const hostOnly=state\.platform==='web';/g)?.length).toBe(1);
  });
  it.each(apartadas)('aparta de la web la sección «%s»', title => {
    expect(line(title)).toHaveLength(1);
    expect(line(title)[0].trimStart().startsWith('{!hostOnly&&<Section')).toBe(true);
  });
  it('mantiene el aviso de silencio por tipo de chat también en la web', () => {
    expect(line('Ajustes por tipo de chat')[0]).toContain("(hostOnly||(!native&&!import.meta.env.DEV))?");
  });
  // El aviso lo lee alguien que está en la web, así que tiene que nombrarla: «notify.scopes» y
  // «notify.scope.save» sí existen en Android y ninguna de las dos está en la lista del puente http.
  it('el aviso le dice a la web que la web tampoco tiene transporte', () => {
    expect(line('Ajustes por tipo de chat')[0]).toContain('ni el host de escritorio ni el cliente web tienen transporte para leerlos ni escribirlos');
  });
});

// El formulario de acceso ofrece verbos que el puente http no tiene, y los que no tienen brazo se apartan de la
// web para que nadie pulse un botón que solo va a dar con un error. La ronda EF devolvió los dos del QR: el
// gateway dibuja el enlace de acceso y manda el PNG, así que ya no hace falta el andamiaje de Android.
describe('alcance del cliente web en el acceso', () => {
  it('declara la aguja una sola vez', () => {
    expect(auth.match(/const web=state\.platform==='web';/g)?.length).toBe(1);
  });
  it('declara también la plataforma en el alcance del panel de información', () => {
    const panel = app.slice(0, indiceDe(app, 'function Auth(', 0, 'cierre'));
    expect(panel).toContain("const web=state.platform==='web';");
    expect(panel).toContain("{web?'El servidor de WRGram procesa tu historial para mostrarlo aquí.':'Conexión directa a Telegram.'}");
  });
  it.each([
    ['Iniciar sesión con QR', "{canQr&&!desktop&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}"],
    ['Vincular con QR en su lugar', "{!desktop&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}"],
  ])('devuelve a la web el botón «%s»', (label, guard) => {
    expect(app.includes(guard), label).toBe(true);
    const trabada = guard.replace('{canQr&', '{canQr&&!web&').replace('{!desktop&', '{!desktop&&!web&');
    expect(app.includes(trabada), `${label} sigue sin la traba de la web`).toBe(false);
  });
  // La ronda EF trajo el QR de vuelta: el gateway dibuja el `link` que entrega TDLib y manda el PNG, así que la
  // pantalla ya no necesita el andamiaje de Android para pintarlo. El reenvío, devuelto en la CZ, sigue igual.
  it('el brazo del QR llama a la sesión una sola vez', () => {
    const rpc = readFileSync(new URL('../../api/src/telegram/rpc.ts', import.meta.url), 'utf8');
    expect(rpc.match(/case 'authenticate\.qr':/g)?.length).toBe(1);
    expect(rpc).toContain('await session.loginQr(); return session.stateSnapshot();');
  });
  it('devuelve el reenvío del código a la web, con su brazo medido', () => {
    const reenvio = "{!desktop&&(state.auth==='code'||state.auth==='emailCode')&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('auth.resend')}";
    expect(app.includes(reenvio), 'Reenviar código').toBe(true);
    expect(app.includes(reenvio.replace('{!desktop&', "{!desktop&&!web&"))).toBe(false);
    const rpc = readFileSync(new URL('../../api/src/telegram/rpc.ts', import.meta.url), 'utf8');
    expect(rpc.match(/case 'auth\.resend':/g)?.length).toBe(1);
    expect(rpc).toContain("session.loginResend()");
  });
});

// La ronda DI devuelve la sección de descargas a la web: las cuatro cifras de la cola las da Telegram con
// `UpdateFileDownloads` (`TdSession.java:313`) y los diez nombres tienen brazo en el puente http, así que ya no hay
// nada que fingir ni nada que preguntar al almacén de preferencias de Android. Lo que sigue siendo nativo es la
// rejilla de techos («Hasta 128 MB / 512 MB / 32 MB»): son los límites del cliente de Android, no los presets que
// Telegram responde para cada red, y en la web los números reales los enseña el propio panel de reglas.
describe('la cola de descargas vuelve a la web', () => {
  const fila = () => line('Descargas multimedia');
  it('se pinta sin la guarda del host', () => {
    expect(fila()).toHaveLength(1);
    expect(fila()[0].trimStart().startsWith('<Section icon={<Download/>} title="Descargas multimedia"')).toBe(true);
  });
  it('deja en Android la rejilla de techos y su frase', () => {
    expect(fila()[0]).toContain('{!hostOnly&&<div className="settings-data-grid"><div><strong>Fotos pequeñas</strong>');
    expect(fila()[0]).toContain("Hasta 32 MB en esta versión</small></div></div>}");
    expect(fila()[0]).toContain("!hostOnly?'El tamaño indicado arriba es el límite de esta versión, no el tamaño de tu cuenta de Telegram.':'El tamaño de cada descarga automática lo decide Telegram");
  });
  it('monta los dos paneles con la misma condición de listo', () => {
    expect(fila()[0]).toContain('<DownloadsQueue run={run} ready={!!native&&state.ready} web={hostOnly}/><DownloadRules run={run} ready={!!native&&state.ready}/>'); // FU: la cola recibe la marca de la plataforma (`web`), que es lo que el lote de transferencias usa para ofrecer bloques de 16 MiB en vez del viaje entero.
  });
  it.each([
    'downloads.status', 'downloads.pause', 'downloads.queue', 'downloads.presets', 'downloads.rules', 'downloads.rules.set',
    'downloads.item.pause', 'downloads.item.cancel', 'downloads.item.remove', 'downloads.item.add',
  ])('el nombre «%s» tiene un solo brazo y no está en la lista del host', method => {
    const rpc = readFileSync(new URL('../../api/src/telegram/rpc.ts', import.meta.url), 'utf8');
    expect(rpc.split('\n').filter(row => row.trim().startsWith(`case '${method}':`))).toHaveLength(1);
    expect(rpc.match(/const HOST_ONLY_METHODS = \[[^\]]*\]/)?.[0]).not.toContain(`'${method}'`);
  });
});

// La ronda EH devuelve la sección de push: `notifications.status` sale del gateway con la marca y las ventanas
// registradas, y `web-push.ts` le pega encima el permiso y la suscripción del navegador. Lo que cambia es la prosa
// —Firebase no existe en la web— y el origen de cada verdad, no el número de campos del retrato.
describe('el push vuelve a la web', () => {
  const fila = () => line('Notificaciones push');
  it('se pinta sin la guarda del host', () => {
    expect(fila()).toHaveLength(1);
    expect(fila()[0].trimStart().startsWith('<Section icon={<Bell/>} title="Notificaciones push"')).toBe(true);
  });
  it('cambia el proveedor por el navegador en la frase y en los botones', () => {
    expect(fila()[0]).toContain("hostOnly?'Avisos entregados por el navegador mediante Web Push.':'Notificaciones entregadas por Telegram mediante Firebase.'");
    expect(fila()[0]).toContain("hostOnly?'Activar avisos con permiso':'Activar push con permiso'");
    expect(fila()[0]).toContain('El aviso solo avisa: sus frases son fijas y nunca lleva el texto ni el remitente del mensaje.');
  });
  it.each([
    'Esta compilación no incluye proveedor de notificaciones, así que Telegram no registra este dispositivo para push.',
    'Opcionales; Android y Telegram controlan su entrega.',
    'No se muestran textos de mensajes en la pantalla de bloqueo.',
  ])('deja en Android la frase «%s»', frase => {
    expect(fila()[0]).toContain(`'${frase}'`);
  });
  it('manda la orden con el mismo botón en los dos aparatos', () => {
    expect(fila()[0]).toContain('disabled={!native||working||!state.ready} onClick={()=>notificationAction(!notification.enabled)}');
    expect(fila()[0]).toContain('{hostOnly&&notification&&<p className="settings-note">{notification.provider||\'Web Push\'}');
  });
  it('los tres nombres tienen un solo brazo y no están en la lista del host', () => {
    const rpc = readFileSync(new URL('../../api/src/telegram/rpc.ts', import.meta.url), 'utf8');
    for (const method of ['notifications.status', 'notifications.enable', 'notifications.disable']) {
      expect(rpc.split('\n').filter(row => row.trim().startsWith(`case '${method}':`)), method).toHaveLength(1);
      expect(rpc.match(/const HOST_ONLY_METHODS = \[[^\]]*\]/)?.[0], method).not.toContain(`'${method}'`);
    }
  });
  it('el puerto los resuelve en el equipo y despeja el memo al cerrar sesión', () => {
    const port = ui('httpPort.ts');
    expect(port).toContain('if (PUSH_METHODS.has(request.method)) {');
    expect(port).toContain('pushOperation(request.method, request.params, (m, p) => rpc(request.id, m, p), pushBrowser)');
    expect(port).toContain('clearPushNote()');
    expect(port).toContain('pushWatch = watchChatOpen()');
    expect(port).toContain('closeStream(); callaDuplex(); pushWatch?.();');
  });
});
