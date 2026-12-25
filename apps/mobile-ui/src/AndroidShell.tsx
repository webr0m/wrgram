import { useMemo, useState, type ReactNode } from 'react';
import { Archive, ArrowLeft, Bookmark, ChevronRight, MessageCircle, Phone, Puzzle, Search, Settings, Sparkles, X } from 'lucide-react';
import type { NavigationPage } from './MobileNavigation';
import type { Chat } from './contract';
import { Avatar } from './Inbox';
export { allowsInboxSwipe } from './mobileGestures';

const destinations = [
  { id: 'chats', label: 'Chats', icon: MessageCircle },
  { id: 'calls', label: 'Llamadas', icon: Phone },
  { id: 'plugins', label: 'Apps', icon: Puzzle },
  { id: 'assistant', label: 'WR IA', icon: Sparkles },
  { id: 'settings', label: 'Ajustes', icon: Settings },
] as const;

export function AndroidNavigation({ page, unread, side, navigate, t }: {
  page: NavigationPage; unread: number; side: boolean; navigate(page: NavigationPage): void; t(text: string): string;
}) {
  return <nav className={`android-navigation ${side ? 'android-navigation-side' : ''}`} aria-label={t('Navegación principal')}>
    {destinations.map(({ id, label, icon: Icon }) => <button type="button" key={id}
      aria-label={id === 'chats' && unread > 0 ? `${t(label)} (${unread})` : t(label)} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
      <span className="android-navigation-icon"><Icon size={23}/>{id === 'chats' && unread > 0 && <b aria-label={`${unread} ${t('chats sin leer')}`}>{unread > 99 ? '99+' : unread}</b>}</span>
      <span>{t(label)}</span>
    </button>)}
  </nav>;
}

/** Uses the already loaded chat snapshot; no polling or extra story downloads. */
export function AndroidStoryRail({ chats, open, t }: { chats: Chat[]; open(chat: Chat): void; t(text: string): string }) {
  const stories = useMemo(() => chats.filter(chat => (chat.activeStories ?? 0) > 0 && chat.type !== 'secret').slice(0, 20), [chats]);
  if (!stories.length) return null;
  return <section className="android-stories" data-horizontal-scroll aria-label={t('Historias activas')}>
    {stories.map(chat => <button type="button" key={chat.id} onClick={() => open(chat)} aria-label={`${t('Ver historias de')} ${chat.title}`}>
      <span className="android-story-ring"><Avatar chat={chat}/></span><span>{chat.title}</span>
    </button>)}
  </section>;
}

export function AndroidInboxShortcuts({ archived, saved, archive, t }: { archived: boolean; saved(): void; archive(): void; t(text: string): string }) {
  return <div className="android-inbox-shortcuts">
    <button type="button" onClick={saved}><Bookmark size={17}/>{t('Guardados')}</button>
    <button type="button" onClick={archive} aria-pressed={archived}><Archive size={17}/>{t(archived ? 'Salir del archivo' : 'Archivados')}<ChevronRight size={15}/></button>
  </div>;
}

export interface SettingDestination { id: string; title: string; description: string; icon: ReactNode }
const settingGroups = [
  { title: 'Tu experiencia', ids: ['appearance', 'chats', 'notifications', 'language', 'ads'] },
  { title: 'Privacidad y dispositivo', ids: ['privacy', 'storage', 'account', 'contacts', 'calls'] },
  { title: 'Telegram', ids: ['premium', 'stars', 'business', 'advertising'] },
  { title: 'Ayuda', ids: ['about'] },
];
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();
export function findSettings<T extends SettingDestination>(items: readonly T[], query: string): T[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return items.filter(item => words.every(word => normalize(`${item.title} ${item.description}`).includes(word)));
}

export function AndroidSettingsIndex({ items, choose, name, avatar, profile, assistant, t }: {
  items: SettingDestination[]; choose(id: string): void; name: string; avatar: ReactNode; profile(): void; assistant?: () => void; t(text: string): string;
}) {
  const [query, setQuery] = useState('');
  const found = findSettings(items.map(item => ({ ...item, title: t(item.title), description: t(item.description) })), query);
  const known = new Set(settingGroups.flatMap(group => group.ids));
  const groups = [...settingGroups, { title: 'Más opciones', ids: items.filter(item => !known.has(item.id)).map(item => item.id) }];
  return <div className="android-settings-index">
    <button type="button" className="android-account-card" aria-label={t('Ver mi perfil de Telegram')} onClick={profile}>
      <span className="android-account-photo">{avatar}</span><span><strong>{name || t('Tu cuenta')}</strong><small>{t('Nombre, foto y datos personales')}</small></span><ChevronRight size={20}/>
    </button>
    <label className="android-settings-search"><Search size={20}/><input aria-label={t('Buscar ajustes')} placeholder={t('Buscar ajustes')} value={query} onChange={event => setQuery(event.target.value)}/>{query && <button type="button" aria-label={t('Limpiar búsqueda')} onClick={() => setQuery('')}><X size={18}/></button>}</label>
    <nav aria-label={t('Secciones de ajustes')}>
      {groups.map(group => {
        const entries = group.ids.flatMap(id => found.filter(item => item.id === id));
        return entries.length > 0 && <section className="android-settings-group" key={group.title}><h2>{t(group.title)}</h2>
          <div>{entries.map(item => <button type="button" key={item.id} onClick={() => choose(item.id)}>
            <span className="android-setting-icon" data-category={item.id}>{item.icon}</span><span><strong>{t(item.title)}</strong><small>{t(item.description)}</small></span><ChevronRight size={17}/>
          </button>)}</div>
        </section>;
      })}
    </nav>
    {!found.length && <p className="android-settings-empty" role="status">{t('No hay ajustes que coincidan con tu búsqueda.')}</p>}
    {!query && assistant && <button type="button" className="android-assistant-link" onClick={assistant}><Sparkles size={20}/><span><strong>WR IA</strong><small>{t('Asistente con tu autorización')}</small></span><ChevronRight size={17}/></button>}
  </div>;
}

export function AndroidPageHeading({ title, back, children }: { title: string; back(): void; children?: ReactNode }) {
  return <header className="android-page-heading"><button type="button" aria-label="Volver a chats" onClick={back}><ArrowLeft size={23}/></button><h1>{title}</h1>{children}</header>;
}
