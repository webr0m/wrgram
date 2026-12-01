import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AndroidNavigation, AndroidSettingsIndex, AndroidStoryRail, findSettings } from './AndroidShell';
import type { Chat } from './contract';

const t = (text: string) => text;
const items = [
  { id: 'privacy', title: 'Privacidad y seguridad', description: 'Código y sesiones', icon: null },
  { id: 'appearance', title: 'Apariencia', description: 'Temas, tamaño y animación', icon: null },
  { id: 'future', title: 'Nueva opción', description: 'Función añadida después', icon: null },
];

describe('Android product navigation', () => {
  it('exposes real destinations and exactly one current page', () => {
    for (const page of ['chats', 'calls', 'plugins', 'assistant', 'settings'] as const) {
      const html = renderToStaticMarkup(createElement(AndroidNavigation, { page, unread: 123, side: false, navigate: () => {}, t }));
      expect(html.match(/<button /g)).toHaveLength(5);
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
      expect(html).toContain('aria-label="123 chats sin leer"');
      expect(html).toContain('>99+</b>');
      expect(html).toContain('aria-label="Chats (123)"');
      for (const label of ['Llamadas', 'Apps', 'WR IA', 'Ajustes']) expect(html).toContain(`aria-label="${label}"`);
    }
  });
  it('highlights WR IA in the side navigation', () => {
    const html = renderToStaticMarkup(createElement(AndroidNavigation, { page: 'assistant', unread: 0, side: true, navigate: () => {}, t }));
    expect(html).toContain('aria-label="WR IA" aria-current="page"');
    expect(html).not.toContain('<b ');
    expect(html).toContain('android-navigation-side');
  });
});

describe('Android settings discovery', () => {
  it('searches multiple words across title and description, ignoring accents', () => {
    expect(findSettings(items, '  TAMANO animacion ')).toEqual([items[1]]);
    expect(findSettings(items, 'privacidad codigo')).toEqual([items[0]]);
    expect(findSettings(items, '')).toEqual(items);
    expect(findSettings(items, 'inexistente')).toEqual([]);
  });
  it('keeps every setting reachable including future uncategorized entries', () => {
    const html = renderToStaticMarkup(createElement(AndroidSettingsIndex, { items, choose: () => {}, name: 'Prueba', avatar: 'P', profile: () => {}, t }));
    for (const item of items) expect(html).toContain(item.title);
    expect(html).toContain('Más opciones');
    expect(html).toContain('aria-label="Buscar ajustes"');
    expect(html).not.toContain('WR IA');
  });
});

describe('Android story strip', () => {
  const chat = (id: number, activeStories: number, type: Chat['type'] = 'private') => ({ id: String(id), title: `Chat ${id}`, activeStories, type }) as Chat;
  it('uses only available, non-secret stories, and bounds avatar work', () => {
    const chats = [chat(1, 0), chat(2, 3, 'secret'), ...Array.from({ length: 30 }, (_, i) => chat(i + 3, 1))];
    const html = renderToStaticMarkup(createElement(AndroidStoryRail, { chats, open: () => {}, t }));
    expect(html.match(/<button /g)).toHaveLength(20);
    expect(html).not.toContain('Ver historias de Chat 1"');
    expect(html).not.toContain('Ver historias de Chat 2"');
    expect(html).toContain('Ver historias de Chat 3"');
  });
  it('reserves no space when the account snapshot has no active stories', () => {
    expect(renderToStaticMarkup(createElement(AndroidStoryRail, { chats: [chat(1, 0)], open: () => {}, t }))).toBe('');
  });
});
