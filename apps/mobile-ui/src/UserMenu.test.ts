import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY, type State } from './contract';
import { UserMenu } from './UserMenu';
import { SettingsPage } from './SettingsPage';

// The app is client-rendered; use each store's current snapshot for these markup checks.
vi.mock('react', async importOriginal => {
  const react = await importOriginal<typeof import('react')>();
  return { ...react, useSyncExternalStore: <T,>(subscribe: (notify: () => void) => () => void, getSnapshot: () => T, getServerSnapshot?: () => T) => react.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot ?? getSnapshot) };
});

const run = <T,>() => Promise.resolve(undefined as T | undefined);
const noop = () => {};
const account = (platform: State['platform'], premium = false): State => ({ ...EMPTY, platform, ready: true, name: 'Usuario de prueba', selfId: '42', wallet: { stars: 0, nanostars: 0, premium } });
const props = (platform: State['platform'], premium = false) => ({
  state: account(platform, premium), run, desktop: platform === 'desktop', openProfile: vi.fn(), openEmoji: noop,
  openContacts: noop, openStory: noop, openArchive: noop, openSessions: noop, openSettings: vi.fn(),
  openPlugins: noop, openAssistant: noop, openSaved: noop, addAccount: noop, openLink: noop, logout: noop,
});

describe('perfil Android separado de los ajustes generales', () => {
  it('la cuenta muestra el perfil y sus historias sin duplicar las secciones de configuración', () => {
    const html = renderToStaticMarkup(createElement(UserMenu, props('android', true)));
    expect(html).toContain('aria-label="Perfil de usuario"');
    expect(html).toContain('Usuario de prueba');
    expect(html).toContain('Editar mi perfil de Telegram');
    expect(html).toContain('Cambiar estado emoji');
    expect(html).toContain('Álbumes de historias');
    for (const item of ['Ajustes y privacidad', 'APLICACIONES', 'Contactos y grupos', 'Sesiones activas', 'Añadir cuenta', 'Cerrar sesión de Telegram', 'Mensajes guardados']) expect(html).not.toContain(item);
  });
  it('la cabecera de la cuenta abre la edición del perfil y no vuelve a abrir Ajustes', () => {
    const value = props('android');
    const tree = UserMenu(value);
    const header = tree.props.children[0];
    header.props.onClick();
    expect(value.openProfile).toHaveBeenCalledOnce();
    expect(value.openSettings).not.toHaveBeenCalled();
  });
  it('el acceso inferior conserva el índice general y distingue cuentas y dispositivos del perfil', () => {
    const html = renderToStaticMarkup(createElement(SettingsPage, {
      state: account('android'), run, logout: noop, clearNotes: noop, openProfile: noop,
      openBots: noop, openUrl: noop, back: noop, openSessions: noop,
    }));
    for (const item of ['Apariencia', 'Notificaciones', 'Privacidad y seguridad', 'Datos y almacenamiento', 'Cuentas y dispositivos']) expect(html).toContain(item);
    expect(html).toContain('Ver mi perfil de Telegram');
    expect(html).toContain('Nombre, foto y datos personales');
    expect(html).not.toContain('Perfil y opciones de tu cuenta');
  });
  it('mantiene el menú completo de la web y las opciones del escritorio', () => {
    const web = renderToStaticMarkup(createElement(UserMenu, props('web')));
    expect(web).toContain('Ajustes y privacidad'); expect(web).toContain('Contactos y grupos');
    const desktop = renderToStaticMarkup(createElement(UserMenu, props('desktop')));
    expect(desktop).toContain('Ajustes y apariencia'); expect(desktop).toContain('Mi perfil de Telegram');
  });
  it('no ofrece acciones del perfil sin sesión ni estado emoji Premium a una cuenta gratuita', () => {
    const signedOut = renderToStaticMarkup(createElement(UserMenu, { ...props('android'), state: { ...account('android'), ready: false } }));
    expect(signedOut).toContain('Inicia sesión'); expect(signedOut).not.toContain('Crear historia de foto');
    const free = renderToStaticMarkup(createElement(UserMenu, props('android')));
    expect(free).not.toContain('Cambiar estado emoji');
  });
});
