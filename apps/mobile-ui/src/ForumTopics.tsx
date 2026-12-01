import { useEffect, useState } from 'react';
import { ChevronRight, Hash, LoaderCircle, LockKeyhole, MessageCircle, MoreHorizontal, Pencil, Pin, Search } from 'lucide-react';
import type { Chat, ForumTopicInfo } from './contract';
import { CustomEmoji } from './CustomEmoji';
import { forumTopicDate, loadForumTopics, type ForumTopicsResult } from './forumTopicsModel';
import './forum-topics.css';

type Run = <T = unknown>(method: string, params?: Record<string, unknown>) => Promise<T | undefined>;
const dateText = (date: Date) => {
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' }).format(date)
    : new Intl.DateTimeFormat('es', { day: '2-digit', month: '2-digit' }).format(date);
};

export function ForumTopicRows({ topics, opening, open }: { topics: ForumTopicInfo[]; opening: number; open(topic: ForumTopicInfo): void }) {
  return <div className="forum-topic-list" role="list">
    {topics.map(topic => {
      const color = topic.iconColor ? `#${topic.iconColor.toString(16).padStart(6, '0')}` : undefined;
      const count = topic.unread ?? 0, date = forumTopicDate(topic.date);
      return <button type="button" role="listitem" key={topic.id} className={`forum-topic-row ${topic.closed ? 'closed' : ''} ${count > 0 ? 'unread' : ''}`} disabled={opening === topic.id} onClick={() => open(topic)}>
        <span className={`forum-topic-icon ${color ? 'colored' : ''}`} style={color ? { background: color } : undefined} aria-hidden="true">{topic.iconEmoji ? <CustomEmoji id={topic.iconEmoji} size={22} alt={topic.name}/> : <Hash size={19}/>}</span>
        <span className="forum-topic-body"><span className="forum-topic-title"><strong>{topic.name}</strong>{topic.pinned && <Pin size={12} className="forum-topic-pin" aria-label="Fijado"/>}{topic.closed && <LockKeyhole size={12} className="forum-topic-lock" aria-label="Cerrado"/>}</span><small>{topic.lastSender ? `${topic.lastSender}: ` : ''}{topic.lastText || (topic.closed ? 'Tema cerrado' : 'Sin mensajes todavía')}</small></span>
        <span className="forum-topic-side">{opening === topic.id ? <LoaderCircle className="spin" size={15}/> : <>{date && <time dateTime={date.toISOString()}>{dateText(date)}</time>}{count > 0 ? <b>{count > 99 ? '99+' : count}</b> : <ChevronRight size={14}/>}</>}</span>
      </button>;
    })}
  </div>;
}

export function ForumTopics({ chat, run, version, manage, create }: { chat: Chat; run: Run; version: number; manage(): void; create(): void }) {
  const [result, setResult] = useState<ForumTopicsResult & { key: string }>();
  const [query, setQuery] = useState(''), [attempt, setAttempt] = useState(0);
  const [opening, setOpening] = useState(0), [openError, setOpenError] = useState('');
  const key = `${chat.id}:${version}:${attempt}`;
  const current = result?.key === key ? result : undefined;
  const topics = current?.topics ?? [], busy = !current, error = current?.error;
  useEffect(() => loadForumTopics(run, chat.id, value => setResult({ ...value, key })), [chat.id, version, attempt]);
  async function open(topic: ForumTopicInfo) {
    if (opening) return;
    setOpening(topic.id); setOpenError('');
    try {
      const answer = await run('forum.open', { id: chat.id, topicId: topic.id });
      if (!answer) setOpenError('No se pudo abrir este tema. Vuelve a seleccionarlo.');
    } catch { setOpenError('No se pudo abrir este tema. Vuelve a seleccionarlo.'); }
    finally { setOpening(0); }
  }
  // Keep Telegram's order within the pinned and unpinned groups.
  const ordered = [...topics].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  const needle = query.trim().toLocaleLowerCase();
  const filtered = needle ? ordered.filter(topic => `${topic.name} ${topic.lastText ?? ''}`.toLocaleLowerCase().includes(needle)) : ordered;
  const unread = topics.reduce((total, topic) => total + (topic.unread ?? 0), 0);
  return <><section className="forum-topics" aria-label={`Temas de ${chat.title}`}>
    <header className="forum-topics-head"><div><strong>Temas</strong><small>{busy ? 'Cargando temas…' : error ? 'Lista no disponible' : `${topics.length === 1 ? '1 tema' : `${topics.length} temas`}${unread > 0 ? ` · ${unread} sin leer` : ''}`}</small></div><div className="forum-topics-tools"><button type="button" className="icon-button" aria-label="Administrar temas" title="Administrar temas" onClick={manage}><MoreHorizontal size={19}/></button></div></header>
    <label className="forum-topics-search"><Search size={16}/><input aria-label="Buscar temas del foro" placeholder="Buscar temas" value={query} maxLength={100} onChange={event => setQuery(event.target.value)}/>{busy && <LoaderCircle className="spin" size={15}/>}</label>
    {error ? <div className="forum-topics-empty" role="alert"><MessageCircle size={28}/><h4>No se pudieron cargar los temas</h4><p>{error}</p><button type="button" className="secondary" onClick={() => setAttempt(value => value + 1)}>Reintentar</button></div> : <ForumTopicRows topics={filtered} opening={opening} open={topic => void open(topic)}/>}
    {openError && <p className="forum-topics-open-error" role="alert">{openError}</p>}
    {!busy && !error && filtered.length === 0 && <div className="forum-topics-empty"><MessageCircle size={28}/><h4>{query.trim() ? 'Sin coincidencias' : 'Sin temas todavía'}</h4><p>{query.trim() ? 'Prueba otro nombre o revisa la búsqueda.' : 'Crea el primer tema para organizar este foro.'}</p></div>}
    <p className="forum-topics-note">Temas reales de Telegram. Los temas fijados aparecen primero.</p>
  </section>
  <button type="button" className="forum-topics-fab" aria-label="Crear tema" title="Crear tema" onClick={create}><Pencil size={21}/></button>
  </>;
}
