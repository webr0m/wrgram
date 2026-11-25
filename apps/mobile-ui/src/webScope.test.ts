import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ui = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
const settings = ui('SettingsPage.tsx');
const app = ui('App.tsx');
const auth = app.slice(app.indexOf('function Auth('));
const line = (title: string) => settings.split('\n').filter(row => row.includes(`title="${title}"`));

const apartadas = ['Sesiones de Telegram', 'Notificaciones push', 'Sincronización de la agenda', 'Descargas multimedia', 'Uso de almacenamiento', 'Google Play'];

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

// El formulario de acceso ofrece verbos que el puente http no tiene entre los once nombres del rpc:
// los tres de abajo se ven en la web y, al pulsarlos, solo producen un error. Apartarlos es lo honesto.
describe('alcance del cliente web en el acceso', () => {
  it('declara la aguja una sola vez', () => {
    expect(auth.match(/const web=state\.platform==='web';/g)?.length).toBe(1);
  });
  it('declara también la plataforma en el alcance del panel de información', () => {
    const panel = app.slice(0, app.indexOf('function Auth('));
    expect(panel).toContain("const web=state.platform==='web';");
    expect(panel).toContain("{web?'El servidor de WRGram procesa tu historial para mostrarlo aquí.':'Conexión directa a Telegram.'}");
  });
  it.each([
    ['Reenviar código', "{!desktop&&!web&&(state.auth==='code'||state.auth==='emailCode')&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('auth.resend')}"],
    ['Iniciar sesión con QR', "{canQr&&!desktop&&!web&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}"],
    ['Vincular con QR en su lugar', "{!desktop&&!web&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}"],
  ])('aparta de la web el botón «%s»', (label, guard) => {
    expect(app.includes(guard), label).toBe(true);
  });
});
