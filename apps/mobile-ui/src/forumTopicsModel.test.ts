import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ForumTopicRows } from './ForumTopics';
import { forumTopicDate, loadForumTopics, mergeForumTopics, nextUnreadForumTopic, normalizeForumPage, normalizeForumTopics, visibleForumTopics } from './forumTopicsModel';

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

describe('navegación y páginas del foro',()=>{
  const topics=normalizeForumTopics([{id:1,name:'General',pinned:true,date:1},{id:2,name:'Diseño',unread:3,date:20},{id:3,name:'Archivo',closed:true,date:30},{id:4,name:'Soporte',unread:1,date:10}]);
  it('filtra no leídos y cerrados y busca ignorando acentos',()=>{
    expect(visibleForumTopics(topics,'','unread','telegram').map(t=>t.id)).toEqual([2,4]);
    expect(visibleForumTopics(topics,'','closed','telegram').map(t=>t.id)).toEqual([3]);
    expect(visibleForumTopics(topics,'diseno','all','telegram').map(t=>t.id)).toEqual([2]);
    expect(visibleForumTopics(topics,'','all','activity').map(t=>t.id)).toEqual([1,3,2,4]);
  });
  it('el siguiente no leído recorre circularmente sin elegir el tema actual',()=>{
    expect(nextUnreadForumTopic(topics,2)?.id).toBe(4);expect(nextUnreadForumTopic(topics,4)?.id).toBe(2);
    expect(nextUnreadForumTopic([topics[1]],2)).toBeUndefined();
  });
  it('conserva el cursor incluso cuando Telegram oculta todas las filas de una página',()=>{
    const page=normalizeForumPage({topics:[{info:{is_hidden:true}}],next:{offsetDate:10,offsetMessage:20,offsetTopic:4},rights:{create:false,manage:false,pin:false,delete:false},owned:[4,'5',-1],total:90});
    expect(page.topics).toEqual([]);expect(page.next?.offsetTopic).toBe(4);expect(page.rights?.create).toBe(false);expect(page.owned).toEqual([4,5]);
  });
  it('no duplica temas al cargar otra página y conserva sus datos más recientes',()=>{
    const result=mergeForumTopics(topics,[{...topics[1],unread:0},{id:9,name:'Nuevo',closed:false,general:false}]);
    expect(result.map(t=>t.id)).toEqual([1,2,3,4,9]);expect(result[1].unread).toBe(0);
    expect(normalizeForumPage(legacy).topics).toEqual(normalizeForumTopics(legacy));
    expect(normalizeForumPage({topics:[],next:{offsetDate:-1,offsetMessage:2,offsetTopic:1}}).next).toBeUndefined();
  });
  it('las filas mantienen botones accesibles y el tema seleccionado',()=>{
    const html=renderToStaticMarkup(createElement(ForumTopicRows,{topics,opening:0,selected:2,open:()=>{},menu:()=>{}}));
    expect(html).toContain('aria-current="true"');expect(html).toContain('Opciones de Diseño');expect(html).not.toContain('role="listitem"');
  });
});
