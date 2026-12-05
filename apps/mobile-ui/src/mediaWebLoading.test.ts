import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EMPTY, type Media } from './contract';

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
}));
vi.mock('./bridge', () => ({
  native: false,
  mediaUrl: (id: number) => `https://web.wrgram.test/api/v1/telegram/media/${id}`,
  request: vi.fn(),
  subscribe: vi.fn(),
  snapshot: () => ({ ...EMPTY, selfId: '1', platform: 'web', mediaReady: [] }),
}));
vi.mock('./TgsSticker', () => ({ TgsSticker: () => 'TGS animation' }));

const { MediaView } = await import('./MediaView');

const avatar: Media = {
  id: 78, ready: false, kind: 'image', mime: 'image/jpeg', name: 'Ana', size: 60000,
  width: 600, height: 600, downloadLimit: 8 * 1024 * 1024,
  minithumbnail: 'data:image/jpeg;base64,/9j/AA==',
  thumbnail: { id: 77, ready: false, kind: 'image', mime: 'image/jpeg', name: 'Miniatura del chat', size: 5000, width: 100, height: 100 },
  variants: [{ id: 77, width: 100, height: 100, size: 5000 }, { id: 78, width: 600, height: 600, size: 60000 }],
};

describe('las miniaturas del navegador se descargan pidéndolas', () => {
  it('espera a medir el hueco antes de solicitar una talla de Telegram', () => {
    const html = renderToStaticMarkup(createElement(MediaView, { media: avatar, eager: true, passive: true }));
    expect(html).not.toContain('https://web.wrgram.test/api/v1/telegram/media/77');
    expect(html).toContain('<img src="data:image/jpeg;base64');
  });
  it('deja la miniatura como relleno hasta que la talla nítida decodifica', () => {
    const html = renderToStaticMarkup(createElement(MediaView, { media: {...avatar,variants:undefined}, eager: true, passive: true }));
    expect(html).toContain('media-lqip');
    expect(html).toContain('background-image:url(');
    expect(html).not.toContain('media-sharp');
  });
  it('un avatar sin ninguna talla útil conserva la miniatura embebida', () => {
    const onlyMini: Media = { id: 0, ready: false, kind: 'image', mime: 'image/jpeg', name: 'Ana', size: 0, minithumbnail: 'data:image/jpeg;base64,/9j/AA==' };
    const html = renderToStaticMarkup(createElement(MediaView, { media: onlyMini, eager: true, passive: true }));
    expect(html).toContain('media-minithumbnail');
    expect(html).toContain('src="data:image/jpeg;base64,/9j/AA=="');
  });
  it('no fuerza la foto completa por un hueco pequeño', () => {
    const html = renderToStaticMarkup(createElement(MediaView, { media: avatar, eager: true }));
    expect(html).not.toContain('/media/77');
    expect(html).not.toContain('/media/78');
  });
});
