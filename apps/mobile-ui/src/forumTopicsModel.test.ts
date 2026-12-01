import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ForumTopicRows } from './ForumTopics';
import { forumTopicDate, loadForumTopics, normalizeForumTopics } from './forumTopicsModel';

const legacy = { _: 'forumTopics', topics: [
  { info: { forum_topic_id: 1, name: 'General', is_general: true }, unread_count: 2, is_pinned: true, last_message: { date: 1764000900, is_outgoing: true, content: { text: { text: 'Vista previa' } } } },
  { info: { forum_topic_id: 9, name: 'Archivo', is_closed: true }, last_message: { date: 'invalid' } },
  { info: { forum_topic_id: 10, name: 'Oculto', is_hidden: true } },
] };

describe('temas de gateways actuales y anteriores', () => {
  it('reproduce la envoltura de producción y pinta filas sin desmontar el árbol', () => {
    const topics = normalizeForumTopics(legacy);
    expect(topics).toEqual([
      { id: 1, name: 'General', general: true, closed: false, pinned: true, unread: 2, date: 1764000900, lastText: 'Vista previa', lastSender: 'Tú' },
      { id: 9, name: 'Archivo', general: false, closed: true, pinned: false, unread: 0 },
    ]);
    const html = renderToStaticMarkup(createElement(ForumTopicRows, { topics, opening: 0, open: () => {} }));
    expect(html).toContain('General'); expect(html).toContain('Vista previa'); expect(html).toContain('Tema cerrado');
    expect(html).not.toContain('Oculto'); expect(html).not.toContain('Invalid Date');
  });
  it('acepta el DTO actual, quita duplicados y descarta fechas e iconos inválidos', () => {
    expect(normalizeForumTopics([{ id: 5, name: 'Fotos', unread: 3, iconEmoji: '123', date: Infinity }, { id: 5, name: 'Duplicado' }, null, { id: -1 }]))
      .toEqual([{ id: 5, name: 'Fotos', unread: 3, iconEmoji: '123', general: false, closed: false, pinned: false }]);
    expect(normalizeForumTopics([])).toEqual([]);
    expect(normalizeForumTopics({ topics: [{ info: { is_hidden: true } }] })).toEqual([]);
    for (const date of [NaN, Infinity, -1, 0, 1.5, 'ayer', 253402300800]) expect(forumTopicDate(date)).toBeUndefined();
  });
  it('distingue un fallo de protocolo de un foro vacío', () => {
    for (const data of [undefined, null, {}, { topics: {} }, { topics: [null, { name: 'sin ID' }] }]) expect(() => normalizeForumTopics(data)).toThrow('No se pudo cargar');
  });
  it('informa errores de red y permite una nueva carga', async () => {
    const receive = vi.fn();
    const run = vi.fn().mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValueOnce(legacy);
    loadForumTopics(run, '42', receive);
    await vi.waitFor(() => expect(receive).toHaveBeenCalledWith({ error: 'Sin conexión' }));
    loadForumTopics(run, '42', receive);
    await vi.waitFor(() => expect(receive).toHaveBeenLastCalledWith({ topics: normalizeForumTopics(legacy) }));
    expect(run).toHaveBeenCalledWith('forum.topics', { id: '42' });
  });
  it('ignora respuestas antiguas después de navegar o recargar', async () => {
    let resolve!: (value: unknown) => void;
    const pending = new Promise(resolvePromise => { resolve = resolvePromise; });
    const receive = vi.fn();
    const cancel = loadForumTopics(() => pending as never, 'anterior', receive);
    await Promise.resolve(); cancel(); resolve(legacy);
    await new Promise(done => setTimeout(done, 0));
    expect(receive).not.toHaveBeenCalled();
  });
});
