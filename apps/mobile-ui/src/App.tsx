import { Brand } from './Brand'; import { useScreenCapture } from './screenCapture'; import { WebAuth } from './WebAuth'; import { WebUploadProgress } from './WebUploadProgress';
import {WebCallOverlay} from './WebCallOverlay';
import { AndroidNavigation, AndroidStoryRail, AndroidInboxShortcuts, AndroidPageHeading, allowsInboxSwipe } from './AndroidShell'; import { useAndroidGestures } from './useAndroidGestures'; import { swipeOrigin, swipeFinish, allowsBubbleSwipe, type SwipeOrigin } from './androidTouch';
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type CSSProperties, type TouchEvent } from 'react';
import { ALargeSmall, Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, AtSign, BarChart3, Bell, BellOff, Bookmark, BookmarkPlus, Bot, CalendarDays, Camera, Check, CheckCheck, ChevronDown, ChevronRight, Clock, Code, Copy, EyeOff, FileText, Film, Forward, Gift, Image, Info, Italic, KeyRound, Languages, Link2, ListChecks, LoaderCircle, LockKeyhole, MapPin, MessageCircle, Mic, Moon, MoreHorizontal, Paperclip, Pencil, Phone, Pin, Plus, Puzzle, Quote, Radio, RefreshCw, Reply, Rocket, Rss, Search, Send, ShieldCheck, ShieldQuestion, SlidersHorizontal, Smile, Sparkles, Star, Strikethrough, Sun, Trash2, Underline, Undo2, UserPlus, UserRound, Users, Wifi, X, Zap } from 'lucide-react';
import { native, refreshInitialState, request, snapshot, subscribe } from './bridge'; import { adsHost, adsVisible } from './ads';
import { Modal, closeTopOverlay, overlayCount } from './dialogs';
import { SavedBrowser, SharedGallery } from './Collections';
import { Avatar, HistoryDateForm, InboxEmpty, InboxFooter, InboxLoading, InboxPane, QuickChats, VirtualChats } from './Inbox';
import { dayKey, filterChats, historyDate, messageTime as time } from './inboxModel';
import { bubbleDate, forwardLabel, forwardTarget, type JumpTarget } from './messageProvenance';
import { ReplyQuote } from './ReplyQuote';
import { ChatOptions, ChatOptionSection } from './ChatOptions'; import { AttachmentPanel, type PickedAttachment } from './AttachmentPanel'; import { useKeyboardAttachments } from './keyboardAttachments'; import { LIVE_DURATIONS, type LiveStart } from './liveLocation'; import { ShareInboxPanel, type ShareInPayload } from './ShareInboxPanel'; import { selectionQuote } from './quoteRules'; import { phonebookOperation } from './web-phonebook';
import { createReadReceiptFlow, readDateLabel, type ReadDateResult, type MessageViewersResult } from './readReceipts';
import { BOT_DROP_BODY, BOT_DROP_TITLE, type AccountProfile, type AccountSession, type ActiveStory, type AddBatch, type AddPermission, type AdminEvent, type ArchivedStory, type BotAccount, type BotDefaultRights, type BotPost, type BotPublished, type CatalogItem, type Chat, type ChatMembership, type ChatProfile, type ChatSender, type ChatSenders, type ChatUsername, type Contact, type ForumTopicInfo, type ForwardOrigin, type SavedFilter, type GlobalSearch, type GroupAdminRights, type GroupMember, type GroupMemberPage, type GroupPermissions, type GroupRoster, type InlineBatch, type Media, type Message, type OpenStory, type OwnedBot, type Properties, type ReactionOption, type PaidMessagesInfo, type RosterMember, type StarsPayment, type State, type StoryAlbum, type StoryAlbumStories, type StoryInteractions, type StoryReactions, type TelegramLinkResult } from './contract';
import { ADD_LIMITS, batchNotice, forwardNotice, outcomeLine, permissionLine } from './memberAdditions';
import { BAN_ACTIONS, banishConfirm, banishProblem, banishable, rosterLine } from './groupRoster';
import { Plugins } from './BetaPanels';

import { FormattedText, parseFormatting } from './formatting';
import { MAX_ENTITIES, MAX_LENGTH, COMPOSER_TYPES, activeMarks, editDraft, insertAt, matchTypedMarkdown, removeLink, setLink, toggleMark } from './richDraft';
import { RichComposer, type RichEditor } from './RichComposer';
import { useBotComposer } from './BotComposer'; import { ComposerIdentity, SenderAvatar, senderPhoto } from './ComposerIdentity';
import { botCommandEntities } from './botCommands';
import { chipTitle, citedMessage, draftPayload, keepsText, keptReply, lostReplyNotice, remoteReply, sameDraft } from './draftReply';
import type { DraftSaved } from './draftReply';
import type { TextEntity, TextEntityType } from './contract';
const SettingsPage=lazy(()=>import('./SettingsPage').then(module=>({default:module.SettingsPage}))); import { AppLockScreen } from './AppLockScreen'; import { StoryComposer } from './StoryComposer'; import { prepareStory, type StoryDraft } from './web-story';
import { QuickReplySend } from './BusinessPanels';
import { ProfileCopy, UserMenu } from './UserMenu';
import { MediaView } from './MediaView';
import { PeerProfile } from './PeerProfile';
import { ChatMuteControl } from './ChatMuteControl';
import { AutoDeleteSettings } from './AutoDeleteSettings';
import { CommunityInfoPanel } from './CommunityInfoPanel';
import { PhoneChangeSettings } from './PhoneChangeSettings';
import { joinable, membershipNotice } from './membership';
import { TRANSFER_STATE, candidates, community, eligible, exitNotice, rosterMethod, type Recipient } from './chatOwnership';
import { authors, bandNotice, bandOf, CHAT_SENDER, problem } from './messageSearch';
import { ReportAction } from './ReportAction';
import { MobileNavigation } from './MobileNavigation';
import { ForumTopics, TopicIcon } from './ForumTopics'; import { normalizeForumTopics } from './forumTopicsModel';
import { ChannelFeed } from './ChannelFeed';
import { SponsoredCard } from './SponsoredCard';
import { MessageContent, type MessageLanguageAction } from './MessageContent';
import { CommentThread } from './CommentThread';
import { JoinRequestsPanel } from './JoinRequestsPanel';
import { InviteLinksPanel } from './InviteLinksPanel';import { GroupStatsPanel } from './GroupStatsPanel';
import { SafetyBar, SafetyPanel } from './SafetyNotice';
import { UnsentActions } from './UnsentActions';
import { useShowMessageTranslation } from './messageTranslation';
import { useChatWallpaper, WallpaperSettings, WallpaperVideo } from './ChatWallpaper';
import { cloudBackgroundCss, cloudBackgroundFor } from './cloud-backgrounds';
import { LanguageSettings } from './LanguageSettings';
import { useLanguage } from './language';
import { ServiceMessage } from './ServiceMessage';
import { CustomEmoji } from './CustomEmoji';
import { AccountAvatarStatus, PremiumMark } from './PremiumMark';
import { EmojiStatusSettings } from './EmojiStatusSettings';
import { ChecklistComposer, PollComposer, ShareContactPicker, VoiceRecorder } from './BatchPanels';
import { BotKeyboard } from './BotKeyboard';
import { BoostsPanel } from './BoostsPanel';
import { GiftsPanel } from './GiftsPanel';
import './startup.css';
import { releaseNotesFor } from './releaseNotes';
import { dividerIndex, isNewMessage, newestIncomingId, scrollHistoryEnd, scrollMarkToTop, shouldMarkRead, visibleReadBoundary, unreadAnchor as firstUnreadId } from './unread';
import { arrangeTabs, matchesTab, tabSource, visibleTabId, type InboxTab } from './chatFilters';
import { canShowMessageReaders, completeInboxTabsSave } from './inboxUiPolicy';
import { InboxTabs } from './InboxTabs';
import { InboxTabBar } from './InboxTabBar';
import { readPreference, writePreference } from './devicePreferences';
import { starCount, starPeriod } from './starsModel';
import { decodeThemeLink, paletteCssVars, resolvePreset, resolveTheme, resolveThemeById, styleCssVars, themeContrastWarnings, THEME_PRESETS } from './themes';
import { UpdateProgress } from './UpdateProgress';
import { NO_ADMIN_RIGHTS, SANCTION_LABELS, demoteBody, liftBody, liftTitle } from './memberSanctions';
import './update-notice.css';
import './qr-login.css';
import './beta.css';

import { ReactionButton, ReactionSuite, reactionKey } from './ReactionSuite';
const Assistant=lazy(()=>import('./Panels').then(module=>({default:module.Assistant})));
const Picker=lazy(()=>import('./ExpressionPicker'));
const loadingPanel=<p className="panel-loading" role="status"><LoaderCircle size={17} className="spin"/> Cargando…</p>;

type Page = 'chats'|'plugins'|'settings'|'assistant'|'calls';
const CallsPanel=lazy(()=>import('./AndroidCallsPage').then(module=>({default:module.AndroidCallsPage})));
type Dialog = { title:string; body:ReactNode;onClose?:()=>void;live?:'user';className?:string };
type Run = <T=unknown>(method:string,params?:Record<string,unknown>)=>Promise<T|undefined>;
const SEARCH_FILTERS:[string,string][]=[['','Todos'],['photos','Fotos'],['videos','Vídeos'],['photoVideo','Foto y vídeo'],['documents','Archivos'],['audio','Audio'],['voice','Voz'],['videoNotes','Videomensajes'],['animations','GIF'],['links','Enlaces'],['polls','Encuestas'],['mentions','Menciones']];

type ConversationScope={accountId:string;chatId:string;topicId:number};
const conversationKey=({accountId,chatId,topicId}:ConversationScope)=>accountId+':'+chatId+':'+topicId;
// El puente entrega los resultados del más nuevo al más viejo, pero el panel del chat se lee hacia
// adelante: sin este orden los separadores de día y el ancla de mensajes nuevos se dibujaban al revés.
const chronological=(messages:Message[])=>[...messages].sort((a,b)=>a.date-b.date||Number(a.id)-Number(b.id));
function mergeSearchResults(previous:Message[],next:Message[]){
  return chronological([...new Map([...previous,...next].map(message=>[message.chatId+':'+message.id,message])).values()]);
}
const bytes=(size:number)=>size<1048576?`${Math.ceil(size/1024)} KB`:`${(size/1048576).toFixed(1)} MB`;
function IconButton({label,children,onClick,active=false,disabled=false,className=''}:{label:string;children:ReactNode;onClick():void;active?:boolean;disabled?:boolean;className?:string}){const {t}=useLanguage();return <button className={`icon-button ${active?'is-active':''} ${className}`.trim()} title={t(label)} aria-label={t(label)} onClick={onClick} disabled={disabled}>{children}</button>;}
function ChatTransition(){return <div className="chat-transition" role="status" aria-label="Abriendo conversación"><span className="chat-transition-halo" aria-hidden="true"><Brand/></span></div>;}


function ContactAvatar({contact}:{contact:Contact}){const initials=(contact.name||'C').slice(0,1).toUpperCase();return <span className="contact-avatar">{contact.photo?<MediaView media={contact.photo} auto eager passive fallback={initials}/>:initials}</span>;}
function ForwardOriginTag({origin,open}:{origin:ForwardOrigin;open(target:JumpTarget):void}){
  const target=forwardTarget(origin);
  const label=<><Forward size={12}/><span>{forwardLabel(origin)}</span></>;
  return target
    ?<button type="button" className="forward-origin is-navigable" onClick={()=>open(target)} title={target.messageId?'Abrir el mensaje original':'Abrir la conversación de origen'}>{label}</button>
    :<div className="forward-origin">{label}</div>;
}
function MenuItem({icon,label,onClick,danger=false}:{icon:ReactNode;label:string;onClick():void;danger?:boolean}){const {t}=useLanguage();return <button className={`menu-item ${danger?'text-danger':''}`} onClick={onClick}>{icon}<span>{t(label)}</span><ChevronRight size={15}/></button>;}
// Las dos confirmaciones de borrado y los cuatro avisos con los que Android termina la operación. En
// Windows el puente no tiene canal de `Toast`, así que los pinta la interfaz; el texto es idéntico en las
// dos plataformas y `rondaAC.test.ts` lo mide contra `TdSession.java` y `DesktopMessageDelete.cs`.
const DELETE_SELF_WARNING='El cambio se enviará a Telegram y no se puede deshacer. No se elimina para la otra persona.';
const DELETE_ALL_WARNING='También se eliminará para las demás personas. El cambio se enviará a Telegram y no se puede deshacer.';
const DELETED_ONE_ALL='Mensaje eliminado para todos.';
const DELETED_ONE_SELF='Mensaje eliminado para ti.';
const DELETED_MANY_ALL='Mensajes eliminados para todos.';
const DELETED_MANY_SELF='Mensajes eliminados para ti.';
export function deletedNotice(count:number,revoke:boolean){return count===1?(revoke?DELETED_ONE_ALL:DELETED_ONE_SELF):(revoke?DELETED_MANY_ALL:DELETED_MANY_SELF);}
function TranslateMessageOption({message,allowed,translate}:{message:Message;allowed:boolean;translate():void}){
  return useShowMessageTranslation(message,allowed)
    ? <MenuItem icon={<Languages/>} label="Traducir mensaje" onClick={translate}/>
    : null;
}
function UpdatePrompt({update,run,close}:{update:NonNullable<State['update']>;run:Run;close():void}){const notes=update.notes||releaseNotesFor(update.availableVersionCode);const act=(method:string)=>{void run(method).finally(()=>{if(method==='updates.open'||method==='updates.complete')close();});};return <div className="update-notice"><Modal title="Actualización de WRGram" close={close}><p>Google Play ofrece el código {update.availableVersionCode}; estás usando el {update.currentVersionCode}.</p><section className="update-notes"><strong>Novedades</strong><p>{notes||'Google Play no expone las notas de versión a la API de actualización. Abre la ficha para consultar las notas oficiales de esta pista.'}</p></section><UpdateProgress update={update}/><div className="modal-actions"><button className="secondary" onClick={()=>act('updates.open')}>Ver cambios en Google Play</button><button className="primary" disabled={!!update.starting||!!update.downloading||!!update.installing} onClick={()=>act(update.downloaded?'updates.complete':'updates.start')}>{update.downloaded?'Instalar actualización':update.downloading?'Descargando…':update.starting?'Esperando a Play…':'Actualizar ahora'}<ArrowRight size={16}/></button></div><button className="text-button" onClick={close}>Más tarde</button></Modal></div>;}

// El resumen del perfil se escribe al abrir el diálogo, pero la foto cambia con el diálogo ya abierto: cuando
// `account.photo.pick` (ronda AU) cuaja, el `.then` vuelve a llamar a `openProfile` desde el cierre del render
// del clic, y ese render trae la foto anterior. Leyéndola del almacén, el avatar pinta la recién publicada sin
// cerrar y reabrir. Es el mismo recurso de `MediaView` y del `liveChat` de `PeerProfile`.
function LiveProfileAvatar({name}:{name:string}){
  const photo=useSyncExternalStore(subscribe,()=>snapshot().profilePhoto);
  return <span className="settings-header-avatar">{photo?<MediaView media={photo} auto eager passive/>:(name||'W').slice(0,1).toUpperCase()}</span>;
}
export function App(){
  const { language, t }=useLanguage();
  useLayoutEffect(()=>{document.documentElement.lang=language;},[language]);
  const [languageAction,setLanguageAction]=useState<MessageLanguageAction & {account:string;chatId:string;id:string}>();
  const [tabPrefs,setTabPrefs]=useState<{owner:string;tabs:InboxTab[]}>();
  const [botAccess,setBotAccess]=useState<{scope:string;publish:boolean;configure:boolean;invite:boolean}>();
  const state=useSyncExternalStore(subscribe,snapshot);const [page,setPage]=useState<Page>('chats');const [query,setQuery]=useState('');const [filter,setFilter]=useState('all');const [menu,setMenu]=useState(false);const [details,setDetails]=useState(false);const [mobileChat,setMobileChat]=useState(state.active!=='0');const [toast,setToast]=useState('');const [dialog,updateDialog]=useState<Dialog>();const dialogRef=useRef<Dialog|undefined>(undefined);const storyQueue=useRef(Promise.resolve());const [story,setStory]=useState<StoryDraft|undefined>(undefined);const storyPicking=useRef(false);
  function setDialog(next:Dialog|undefined){
    const previous=dialogRef.current;
    dialogRef.current=next;
    if(previous?.onClose!==next?.onClose)previous?.onClose?.();
    updateDialog(next);
  }
  const [openReadReceipt]=useState(()=>createReadReceiptFlow<ReadDateResult|MessageViewersResult,Dialog>({
    scope:()=>({account:snapshot().selfId,chat:snapshot().active,topic:snapshot().topic?.id||0}),
    current:()=>dialogRef.current,
    show:setDialog,
    clear:()=>setDialog(undefined),
  }));
  useLayoutEffect(()=>{openReadReceipt.invalidate();},[state.selfId,state.active,state.topic?.id]);
  const [replyId,setReplyId]=useState('');const [replyQuote,setReplyQuote]=useState<{text:string;position:number}>();const [selected,setSelected]=useState<Set<string>>(new Set());const [silent,setSilent]=useState(false);const [format,setFormat]=useState(false);const [picker,setPicker]=useState(false);const [search,setSearch]=useState(false);const [searchQuery,setSearchQuery]=useState('');const [found,setFound]=useState<Message[]>();const [searchBusy,setSearchBusy]=useState(false);const [searchHasMore,setSearchHasMore]=useState(false);const [pinned,setPinned]=useState<Message>();const [chatProfile,setChatProfile]=useState<ChatProfile>();const [searchMode,setSearchMode]=useState<'chat'|'global'>('chat');const [searchFilter,setSearchFilter]=useState('');const [searchSender,setSearchSender]=useState('');const [since,setSince]=useState('');const [untilDay,setUntilDay]=useState('');const [globalFound,setGlobalFound]=useState<Message[]>([]);const [globalOffset,setGlobalOffset]=useState('');const [globalTotal,setGlobalTotal]=useState(0);const [savedFilters,setSavedFilters]=useState<SavedFilter[]>([]);const [highlight,setHighlight]=useState<Pick<Message,'id'|'chatId'>>();const [thread,setThread]=useState<Message>();const [requests,setRequests]=useState<Chat>();const [links,setLinks]=useState<Chat>();const [safety,setSafety]=useState<Chat>();const [statsChat,setStatsChat]=useState<Chat>();
  const highlightId=highlight?.chatId===state.active?highlight?.id:'';const [draft,setDraft]=useState('');const [draftEntities,setDraftEntities]=useState<TextEntity[]>([]);const draftFormats=useRef(new Map<string,TextEntity[]>());const [alphabetic,setAlphabetic]=useState(false);const drafts=useRef(new Map<string,string>());const draftReplies=useRef(new Map<string,string>());const draftTimers=useRef(new Map<string,ReturnType<typeof setTimeout>>());const field=useRef<RichEditor>(null);const [formatMarks,setFormatMarks]=useState<Set<TextEntityType>>(new Set());const history=useRef<HTMLDivElement>(null);const historyContents=useRef<HTMLDivElement>(null);const followLatest=useRef(true);const activeId=useRef(state.active);const lastAccount=useRef(state.selfId);const pinnedChat=useRef('');const pinnedTopic=useRef(0);const [jump,setJump]=useState(false);const jumpPending=useRef(false);const unreadAnchor=useRef(false);const olderPending=useRef<{scope:string;first?:string;height:number;top:number;started:number;loading:boolean}|undefined>(undefined);const [updateDismissed,setUpdateDismissed]=useState(0),[showUpdate,setShowUpdate]=useState(false);const [recording,setRecording]=useState(false);const [inlineBusy,setInlineBusy]=useState(false);const [forumVersion,setForumVersion]=useState(0);const readFloors=useRef(new Map<string,string>());const readTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const [quickChats,setQuickChats]=useState(false);useKeyboardAttachments(previewAttachment,error=>setToast(error instanceof Error?error.message:'No se pudo importar el contenido del teclado.'));
  const botComposer=useBotComposer({state,text:draft,entities:draftEntities,editor:field,change:applyDraft,confirm:(title,body,label,action)=>confirm(title,body,label,action),openUrl:url=>openUrl(url),onOpen:()=>{setPicker(false);setFormat(false);}});const sharePrefill=useRef<(text:string)=>void>(()=>{});
  const searchEpoch=useRef(0);
  // Reaplicar un filtro guardado puede no cambiar ningún criterio; sin este contador el efecto no se
  // dispara y el panel se queda vacío después de haber borrado los resultados anteriores.
  const [searchNonce,setSearchNonce]=useState(0);
  const swipe=useRef<SwipeOrigin|undefined>(undefined);
  const listSwipe=useRef<SwipeOrigin|undefined>(undefined);const tabSwipeGuard=useRef(0);
  const lastActive=useRef(state.active);const [previousChatId,setPreviousChatId]=useState('');
  useEffect(()=>{
    if(state.active===lastActive.current)return;
    const previous=lastActive.current;lastActive.current=state.active;
    if(state.active==='0'||previous==='0'||previous===state.active){setPreviousChatId('');return;}
    setPreviousChatId(previous);
  },[state.active]);
  const dateLookup=useRef(0);
  useEffect(()=>{const update=state.update;if(native&&state.platform!=='web'&&state.access.allowed&&update?.available&&update.availableVersionCode>0&&update.availableVersionCode!==updateDismissed)setShowUpdate(true);},[state.update?.available,state.update?.availableVersionCode,state.access.allowed,updateDismissed]);
  useEffect(()=>{if(!recording)return;setRecording(false);void run('voice.cancel');},[state.active]);
 const active=state.chats.find(chat=>chat.id===state.active);const web=state.platform==='web';const desktop=state.platform==='desktop';const android=state.platform==='android';const captureReady=useScreenCapture(android,page,state,mobileChat);useAndroidGestures(android&&state.ready&&state.access.allowed?state.selfId+'|'+state.active+'|'+page:'');const forumView=!desktop&&!!active?.isForum&&!state.topic?.id;const report=(error:unknown)=>setToast(error instanceof Error?error.message:'No se pudo completar la operación.');const inlineMatch=state.canSend&&state.active!=='0'?/^@([A-Za-z0-9_]{3,32})\s+([\s\S]*)$/.exec(draft.trim()):null;
 const botScope=state.selfId+'|'+state.active+'|'+(state.topic?.id||0);
 const canPublishAsBot=botAccess?.scope===botScope&&botAccess.publish;
 const canConfigureBot=botAccess?.scope===botScope&&botAccess.configure;
 const canCreateSubscription=botAccess?.scope===botScope&&botAccess.invite;
 // El silencio del compositor arranca con el defecto que la conversación tiene guardado, que es justo lo que
 // TDLib llama `default_disable_notification`; cambiar de chat lo vuelve a sembrar y el interruptor lo edita.
 useEffect(()=>{setSilent(active?.defaultSilent===true);},[state.active,active?.defaultSilent]);
 useEffect(()=>{
   if(!native||desktop||!state.ready||!state.online||!active?.supergroup||state.topic?.id){
     setBotAccess(undefined);return;
   }
   if(dialog)return;
   let current=true;
   const refresh=()=>{if(document.visibilityState==='visible')void request<{publish:boolean;configure:boolean;invite:boolean}>('bot.publish.available',{id:active.id})
     .then(result=>{if(current)setBotAccess({...result,scope:botScope});}).catch(()=>{if(current)setBotAccess(undefined);});};
   refresh();
   const timer=setInterval(refresh,45_000);
   document.addEventListener('visibilitychange',refresh);
   return()=>{current=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
 },[botScope,active?.supergroup,state.online,state.ready,dialog,desktop]);
 useEffect(()=>{
   if(!state.ready)return;
   let current=true;
   const owner=state.selfId;
   const load=native&&!desktop?request<InboxTab[]>('inbox.tabs'):readPreference<InboxTab[]>('wrgram.inbox-tabs:'+owner);
   void load.then(tabs=>{
     if(current)setTabPrefs(previous=>previous?.owner===owner?previous:{owner,tabs:tabs??[]});
   }).catch(()=>{});
   return()=>{current=false;};
 },[state.selfId,state.ready,desktop]);

 const draftScope={accountId:state.selfId,chatId:state.active,topicId:state.topic?.id||0};
 const draftKey=conversationKey(draftScope);
 const unreadCount=state.topic?.id?state.topic.unread:active?.unread;
 const serverRead=(state.topic?.id?state.topic.readInbox:active?.readInbox)||'0';
 const readFloor=Math.max(Number(serverRead),Number(readFloors.current.get(draftKey)||'0'));
 const remoteDraft=active?.type==='secret'?'':(draftScope.topicId?state.topic?.draft:active?.draft)??'';
 const remoteEntities=(draftScope.topicId?state.topic?.draftEntities:active?.draftEntities)??[];
 const remoteFormatKey=draftFormatKey(remoteEntities);
 const remoteCited=active?.type==='secret'?'':remoteReply(draftScope.topicId?state.topic:active);
 const reply=citedMessage(replyId,state.messages);
 const [systemDark,setSystemDark]=useState(()=>state.appearance.systemDark??(typeof window!=='undefined'&&window.matchMedia?.('(prefers-color-scheme: dark)').matches)??false);
 useEffect(()=>{if(state.appearance.systemDark!==undefined)setSystemDark(state.appearance.systemDark);},[state.appearance.systemDark]);
 useEffect(()=>{if(state.appearance.systemDark!==undefined)return;const media=typeof window!=='undefined'?window.matchMedia?.('(prefers-color-scheme: dark)'):undefined;if(!media)return;const update=()=>setSystemDark(media.matches);update();media.addEventListener?.('change',update);return()=>media.removeEventListener?.('change',update);},[state.appearance.systemDark]);
 const autoTheme=state.appearance.auto===true;
 const themeId=autoTheme?(systemDark?'night':'day'):state.appearance.theme;
 const customTheme=themeId==='custom'?state.appearance.custom:undefined;
 const theme=useMemo(()=>resolveTheme(themeId,customTheme),[themeId,customTheme]);
 const wallpaper=useChatWallpaper(state.selfId, state.active==='0' ? undefined : state.active);
 const chatThemeId=active?state.appearance.chatThemes?.[active.id]:undefined;
 const chatTheme=useMemo(()=>chatThemeId?resolveThemeById(chatThemeId,state.appearance.customThemes,state.appearance.custom):null,[chatThemeId,state.appearance.customThemes,state.appearance.custom]);
 useEffect(()=>{if(!desktop)return;void request('appearance',{chrome:{canvas:theme.palette.canvas,surface:theme.palette.surface,text:theme.palette.text,muted:theme.palette.muted,accent:theme.palette.accent,dark:theme.scheme==='dark'}}).catch(()=>{});},[desktop,theme.id,theme.custom,theme.scheme,theme.palette.canvas,theme.palette.surface,theme.palette.text,theme.palette.muted,theme.palette.accent]); useEffect(()=>{if(!adsHost(state.platform)||!state.access.allowed)return;void adsVisible(page==='chats'&&!mobileChat&&state.appearance.adsBanner!==false);},[page,mobileChat,state.access.allowed,state.platform,state.appearance.adsBanner]);
 const run:Run=async(method,params={})=>{try{return await request(method,params);}catch(error){report(error);return undefined;}};
 useEffect(()=>{const onThemeLink=(event:Event)=>{const detail=(event as CustomEvent<string>).detail;const decoded=decodeThemeLink(detail);if(!decoded.ok){setToast(decoded.error);return;}const imported=decoded.theme;const warnings=themeContrastWarnings(imported.palette);setDialog({title:`Tema “${imported.name}”`,body:<><p>Enlace de tema de WRGram{imported.author?` · ${imported.author}`:''}. Se guardará solo en este dispositivo; no modifica tu cuenta de Telegram.</p>{warnings.length>0?<div className="inline-warning"><Info size={15}/><span>{warnings.join(' ')}</span></div>:<p className="settings-note">Contraste de texto correcto.</p>}<div className="modal-actions"><button className="secondary" onClick={()=>setDialog(undefined)}>Ahora no</button><button className="primary" onClick={()=>{const list=[imported,...(state.appearance.customThemes??[]).filter(item=>item.id!==imported.id)].slice(0,20);void run('appearance',{theme:'custom',custom:imported,customThemes:list,...(imported.style?{font:imported.style.fontSize,fontFamily:imported.style.fontFamily,wallpaper:imported.style.wallpaper}:{})}).then(done=>{if(done!==undefined){setDialog(undefined);setToast(`Tema “${imported.name}” importado y aplicado.`);}});}}>Aplicar tema</button></div></>});};window.addEventListener('wrgram:theme-link',onThemeLink);return()=>window.removeEventListener('wrgram:theme-link',onThemeLink);},[state.appearance.customThemes]); useEffect(()=>{sharePrefill.current=text=>{navigate('chats');setMobileChat(true);applyDraft(text,[],text.length);};}); useEffect(()=>{const onShareIn=(event:Event)=>{const detail=(event as CustomEvent<ShareInPayload>).detail;if(!detail||typeof detail.text!=='string'||!Array.isArray(detail.items))return;setDialog({title:'Compartir en WRGram',body:<ShareInboxPanel payload={detail} run={run} close={()=>setDialog(undefined)} done={message=>{setDialog(undefined);setToast(message);}} prefill={text=>sharePrefill.current(text)}/>});};window.addEventListener('wrgram:share-in',onShareIn);return()=>window.removeEventListener('wrgram:share-in',onShareIn);},[]);
  const confirm=(title:string,text:string,label:string,action:()=>void,danger=false)=>setDialog({title,body:<><p>{text}</p><div className="modal-actions"><button className="secondary" onClick={()=>setDialog(undefined)}>Cancelar</button><button className={danger?'danger':'primary'} onClick={()=>{setDialog(undefined);action();}}>{label}</button></div></>});
  const loadFailed=(title:string,retry:()=>void)=>setDialog({title,body:<><p>Telegram no devolvió la información solicitada. Revisa la conexión e inténtalo de nuevo; no se ha modificado nada.</p><div className="modal-actions"><button className="secondary" onClick={()=>setDialog(undefined)}>Cerrar</button><button className="primary" onClick={retry}>Reintentar</button></div></>});
  const readReceiptTime=(seconds:number)=>`${historyDate(seconds)}, ${time(seconds)}`;
  function openStoryArchive(){openStoryAlbums();}
  function openStoryAlbums(){
    setDialog({title:'Álbumes de historias',body:<p>Consultando álbumes en Telegram…</p>});
    void run<StoryAlbum[]>('story.albums.list').then(albums=>{
      if(!albums){loadFailed('Álbumes de historias',openStoryAlbums);return;}
      const create=()=>setDialog({title:'Nuevo álbum de historias',body:<TextEntry label="Nombre del álbum · 1 a 12 caracteres" maximum={12} action="Crear álbum" submit={name=>confirm('Crear álbum',`Se creará el álbum “${name.trim()}” en tu cuenta de Telegram.`,'Crear álbum',()=>void run<StoryAlbum>('story.albums.create',{name:name.trim()}).then(created=>{if(created){setToast('Álbum creado.');openStoryAlbums();}}))}/>});
      const rename=(album:StoryAlbum)=>setDialog({title:'Renombrar álbum',body:<TextEntry label="Nombre del álbum · 1 a 12 caracteres" initial={album.name} maximum={12} action="Guardar nombre" submit={name=>confirm('Renombrar álbum',`El álbum pasará a llamarse “${name.trim()}” en Telegram.`,'Guardar nombre',()=>void run<StoryAlbum>('story.albums.rename',{albumId:album.id,name:name.trim()}).then(saved=>{if(saved){setToast('Álbum renombrado.');openStoryAlbums();}}))}/>});
      const remove=(album:StoryAlbum)=>confirm('Borrar álbum',`Se eliminará el álbum “${album.name}” de Telegram. Las historias no se eliminan de tu cuenta.`,'Borrar álbum',()=>void run<boolean>('story.albums.delete',{albumId:album.id}).then(deleted=>{if(deleted){setToast('Álbum eliminado.');openStoryAlbums();}}),true);
      const reorder=(album:StoryAlbum,delta:number)=>{const index=albums.findIndex(item=>item.id===album.id),target=index+delta;if(index<0||target<0||target>=albums.length)return;const next=[...albums];[next[index],next[target]]=[next[target],next[index]];void run<boolean>('story.albums.order',{albumIds:next.map(item=>item.id)}).then(saved=>{if(saved){setToast('Orden de álbumes actualizado.');openStoryAlbums();}});};
      setDialog({title:'Álbumes de historias',body:<><p className="settings-note">Organiza tus historias en álbumes privados de Telegram. Solo se muestran álbumes de esta cuenta; el contenido no se envía a servidores de WRGram.</p><div className="action-list"><button className="menu-item" onClick={create}><Plus/><span>Crear álbum</span><ChevronRight size={15}/></button>{albums.map((album,index)=><div className="session-item" key={album.id}><button className="contact-open" onClick={()=>openStoryAlbum(album)}><strong>{album.name}</strong><small>Abrir historias del álbum</small></button><div className="topic-actions"><button className="text-button" disabled={index===0} onClick={()=>reorder(album,-1)}><ArrowUp size={14}/>Subir</button><button className="text-button" disabled={index===albums.length-1} onClick={()=>reorder(album,1)}><ArrowDown size={14}/>Bajar</button><button className="text-button" onClick={()=>rename(album)}>Renombrar</button><button className="text-button text-danger" onClick={()=>remove(album)}>Borrar</button></div></div>)}</div>{albums.length===0&&<p className="settings-note">Tu cuenta aún no tiene álbumes. Crea uno para organizar historias.</p>}</>});
    });
  }
  function openStoryAlbum(album:StoryAlbum,offset=0,accumulated:ArchivedStory[]=[]){
    setDialog({title:album.name,body:<p>Consultando historias del álbum…</p>});
    void run<StoryAlbumStories>('story.albums.stories',{albumId:album.id,offset}).then(page=>{
      if(!page){loadFailed(album.name,()=>openStoryAlbum(album,offset,accumulated));return;}
      const stories=[...accumulated,...page.stories];
      const owner=(story:ArchivedStory):Chat=>state.chats.find(chat=>chat.id===story.chatId)??{id:story.chatId,title:album.name,preview:'',date:story.date,unread:0,marked:false,bot:false,type:'private',pinned:false,muted:false,archived:false,supported:true};
      const remove=(story:ArchivedStory)=>confirm('Quitar del álbum',`La historia saldrá del álbum “${album.name}”, pero seguirá existiendo en tu cuenta de Telegram.`,'Quitar del álbum',()=>void run<StoryAlbum>('story.albums.remove',{albumId:album.id,storyId:story.id}).then(saved=>{if(saved){setToast('Historia quitada del álbum.');openStoryAlbum(album);}}));
      const moveFirst=(story:ArchivedStory)=>{const index=stories.findIndex(item=>item.id===story.id);if(index<=0)return;const order=[story.id,...stories.slice(0,index).map(item=>item.id)];void run<StoryAlbum>('story.albums.story.order',{albumId:album.id,storyIds:order}).then(saved=>{if(saved){setToast('Orden del álbum actualizado.');openStoryAlbum(album);}});};
      setDialog({title:album.name,body:<><p className="settings-note">Historias guardadas en este álbum. Puedes abrirlas, moverlas al inicio o quitarlas; Telegram conserva el original.</p><div className="action-list">{stories.map((story,index)=><div className="session-item" key={story.id}><button className="contact-open" onClick={()=>showStory(owner(story),story.id)}><strong>{story.caption||'Historia'}</strong><small>{new Date(story.date*1000).toLocaleString('es')}</small></button><div className="topic-actions">{index>0&&<button className="text-button" onClick={()=>moveFirst(story)}>Mover al inicio</button>}<button className="text-button text-danger" onClick={()=>remove(story)}>Quitar del álbum</button></div></div>)}</div>{stories.length===0?<p className="settings-note">Este álbum no tiene historias visibles para tu cuenta.</p>:page.hasMore&&<button className="secondary full" onClick={()=>openStoryAlbum(album,page.nextOffset,stories)}>Cargar más historias</button>}</>});
    });
  }
  function saveStoryToAlbum(story:OpenStory,albums?:StoryAlbum[]){
    if(!albums){setDialog({title:'Guardar en álbum',body:<p>Consultando álbumes de Telegram…</p>});void run<StoryAlbum[]>('story.albums.list').then(list=>list?saveStoryToAlbum(story,list):loadFailed('Guardar en álbum',()=>saveStoryToAlbum(story)));return;}
    const add=(album:StoryAlbum)=>confirm('Guardar historia',`Se añadirá esta historia al álbum “${album.name}” de Telegram.`,'Guardar historia',()=>void run<StoryAlbum>('story.albums.add',{id:story.chatId,storyId:story.id,albumId:album.id}).then(saved=>{if(saved){setToast(`Historia guardada en ${saved.name}.`);openStoryAlbums();}}));
    const create=()=>setDialog({title:'Nuevo álbum',body:<TextEntry label="Nombre del álbum · 1 a 12 caracteres" maximum={12} action="Crear y añadir" submit={name=>void run<StoryAlbum>('story.albums.create',{name:name.trim()}).then(created=>{if(created)add(created);})}/>});
    setDialog({title:'Guardar en álbum',body:<><p className="settings-note">Elige un álbum de tu cuenta. Solo puedes organizar historias publicadas por esta cuenta; Telegram valida si la historia todavía admite guardarse.</p><div className="action-list">{albums.map(album=><button className="menu-item" key={album.id} onClick={()=>add(album)}><Archive/><span>{album.name}</span><ChevronRight size={15}/></button>)}</div>{albums.length===0&&<p className="settings-note">No hay álbumes todavía. Crea uno para guardar esta historia.</p>}<button className="secondary full" onClick={create}><Plus size={16}/>Crear álbum y añadir</button></>});
  }
  function showStory(chat:Chat,storyId:number,sharedMessageId?:string){
    const owner=snapshot().selfId;
    let current=true;
    let opened:OpenStory|undefined;
    const isCurrent=()=>current&&snapshot().selfId===owner;
    async function release(story:OpenStory){
      if(snapshot().selfId===owner)await run('story.close',{id:story.chatId,storyId:story.id});
    }
    function closeStory(){
      current=false;
      if(opened){void release(opened);opened=undefined;}
    }
    setDialog({title:'Abriendo historia…',body:<p>Telegram marcará esta historia como vista al abrirla.</p>,onClose:closeStory});
    const opening=storyQueue.current.then(async()=>{
      if(!isCurrent())return undefined;
      const story=sharedMessageId
        ? await run<OpenStory>('message.story.open',{id:sharedMessageId})
        : await run<OpenStory>('story.open',{id:chat.id,storyId});
      if(story&&!isCurrent()){await release(story);return undefined;}
      return story;
    });
    storyQueue.current=opening.then(()=>{},()=>{});
    void opening.then(story=>{
      if(!isCurrent()){if(story)void release(story);return;}
      if(!story){loadFailed('Historia',()=>showStory(chat,storyId,sharedMessageId));return;}
      opened=story;
      const editCaption=()=>{
        closeStory();
        setDialog({title:'Editar texto de historia',body:<TextEntry label="Texto" initial={story.caption} maximum={1024} action="Guardar cambios" multiline allowEmpty submit={caption=>void run<boolean>('story.edit.caption',{id:story.chatId,storyId:story.id,caption}).then(saved=>{if(saved){setDialog(undefined);setToast('Texto de historia actualizado.');}})}/>});
      };
      const toggleProfile=()=>{
        closeStory();
        confirm('Visibilidad después de caducar',story.isPostedToChatPage?'La historia dejará de mostrarse en tu perfil cuando caduque.':'La historia seguirá accesible en tu perfil después de caducar.','Continuar',()=>void run<boolean>('story.profile.toggle',{id:story.chatId,storyId:story.id,keep:!story.isPostedToChatPage}).then(changed=>{if(changed){setDialog(undefined);setToast('Visibilidad de la historia actualizada.');openStories(chat);}}));
      };
      const deleteStory=()=>{
        closeStory();
        confirm('¿Eliminar esta historia?','Telegram la quitará de tus historias. Esta acción no se puede deshacer.','Eliminar historia',()=>void run<boolean>('story.delete',{id:story.chatId,storyId:story.id}).then(deleted=>{if(deleted){setDialog(undefined);setToast('Historia eliminada en Telegram.');openStories(chat);}}),true);
      };
      const archiveStory=()=>{closeStory();saveStoryToAlbum(story);};
      void Promise.all([desktop?Promise.resolve(undefined):run<StoryReactions>('story.reactions'),story.canEdit?run<StoryInteractions>('story.interactions',{id:story.chatId,storyId:story.id}):Promise.resolve(undefined)]).then(([reactions,interactions])=>{
        if(!isCurrent())return;
        const react=(emoji?:string,customEmojiId?:string)=>void run<boolean>('story.react',{id:story.chatId,storyId:story.id,emoji:emoji||'',customEmojiId:customEmojiId||''}).then(done=>{if(done&&isCurrent()){setToast('Reacción enviada a la historia.');closeStory();showStory(chat,story.id,sharedMessageId);}});
        const options=reactions?[...reactions.top,...reactions.recent].filter((item,index,list)=>list.findIndex(other=>other.kind===item.kind&&(other.emoji||other.customEmojiId)===(item.emoji||item.customEmojiId))===index).slice(0,18):[];
        setDialog({title:sharedMessageId?'Historia compartida':'Historia de '+chat.title,body:<div className="story-viewer"><MediaView media={story.media} auto/><p>{story.caption}</p><small>Se marcó como vista en Telegram.</small>{reactions&&<div className="story-reactions"><strong>Reaccionar</strong><div className="reaction-picker">{options.map((option,index)=><button key={`${option.kind}:${option.customEmojiId||option.emoji}:${index}`} aria-label={`Reaccionar con ${option.emoji||'emoji personalizado'}`} title={option.needsPremium?'Requiere Telegram Premium':undefined} onClick={()=>react(option.emoji,option.customEmojiId)}>{option.customEmojiId?<CustomEmoji id={option.customEmojiId} size={18}/>:option.emoji}</button>)}{reactions.allowCustom&&<button className="reaction-all" aria-label="Emoji personalizado" onClick={()=>setDialog({title:'Reaccionar a la historia',body:<CustomReactionPicker run={run} pick={id=>react(undefined,id)}/>,onClose:closeStory})}>✨</button>}</div>{reactions.restriction&&<small>{reactions.restriction}</small>}</div>}{interactions&&<div className="story-views"><strong>Interacciones</strong><small>{interactions.total} vistas · {interactions.reactions} reacciones · {interactions.forwards} reenvíos</small><div className="action-list">{interactions.items.slice(0,30).map((item,index)=><div className="session-item" key={`${item.name}:${item.date}:${index}`}><strong>{item.name}</strong><small>{item.type==='view'?'Vista':item.type==='forward'?'Reenvío':'Repost'} · {new Date(item.date*1000).toLocaleString('es')}{item.emoji?` · ${item.emoji}`:''}</small></div>)}</div>{interactions.next&&<small>Hay más interacciones en Telegram; se muestran las primeras 50.</small>}</div>}<div className="action-list">{story.canEdit&&<MenuItem icon={<Pencil/>} label="Editar texto" onClick={editCaption} />}{story.canToggleProfile&&<MenuItem icon={<Bookmark/>} label={story.isPostedToChatPage?'Quitar del perfil al caducar':'Conservar en el perfil al caducar'} onClick={toggleProfile} />}{story.canArchive&&story.posterChatId===state.selfId&&<MenuItem icon={<Archive/>} label="Guardar en álbum" onClick={archiveStory} />}{story.canDelete&&<MenuItem icon={<Trash2/>} danger label="Eliminar historia" onClick={deleteStory} />}</div></div>,onClose:closeStory});
      });
    });
  }
  function openStories(chat:Chat,posted=false){const heading=posted?'Historias del perfil':'Historias activas';setDialog({title:heading,body:<p>Consultando historias de {chat.title}…</p>});void run<ActiveStory[]>('chat.stories',{id:chat.id,posted}).then(stories=>{if(!stories){loadFailed(heading,()=>openStories(chat,posted));return;}if(!stories.length){setDialog({title:'Sin historias visibles',body:<p>{chat.title} no tiene historias visibles para esta cuenta.</p>});return;}setDialog({title:`Historias de ${chat.title}`,body:<div className="action-list">{stories.map(story=><button className="menu-item" key={story.id} onClick={()=>showStory(chat,story.id)}><Image/><span>Historia · {new Date(story.date*1000).toLocaleString('es')}{story.closeFriends?' · Mejores amigos':''}{story.live?' · En vivo':''}</span><ChevronRight size={15}/></button>)}</div>});});}
  function openGroupMembers(chat:Chat){setDialog({title:`Administrar · ${chat.title}`,body:<GroupAdmin chat={chat} run={run} sanction={(member,restrict)=>openGroupSanction(chat,member,restrict)} promote={member=>openAdminRights(chat,member)} demote={member=>openDemote(chat,member)} unban={member=>openUnban(chat,member)} revenue={member=>openMemberRevenue(member)}/>});}
  // Los grupos básicos no pueden listarse con `GetSupergroupMembers`, así que añadir gente necesita su
  // propia entrada: sin ella el flujo de invitaciones quedaría cerrado justo donde Telegram lo ofrece.
  function openAddPeople(chat:Chat){setDialog({title:`Añadir personas · ${chat.title}`,body:<GroupAddPeople chat={chat} run={run} done={()=>setToast('Telegram respondió a la tanda de invitaciones.')}/>});}
  function openGroupRoster(chat:Chat){setDialog({title:`Miembros · ${chat.title}`,body:<GroupMemberRoster chat={chat} run={run} banish={member=>setDialog({title:`Expulsar a ${member.name}`,body:<MemberSanctionDialog member={member} restrict={false} basic send={(duration,deleteMessages)=>void run<boolean>('groups.member.ban',{id:chat.id,userId:member.id,duration,deleteMessages}).then(ok=>{if(ok){setToast(`${member.name} ya no está en el grupo.`);openGroupRoster(chat);}}).catch(report)}/>})}/>});}
  function openBoosts(chat:Chat){setDialog({title:`Impulsos · ${chat.title}`,body:<BoostsPanel chat={chat} chats={state.chats} openUrl={openUrl}/>});}
  function openGifts(chat:Chat){setDialog({title:`Regalos · ${chat.title}`,body:<GiftsPanel chat={chat} initial="send"/>});}
  function boostTarget(chatId:string,title:string,channel:boolean):Chat{return state.chats.find(other=>other.id===chatId)??{id:chatId,title:title||'Chat de Telegram',preview:'',date:0,unread:0,marked:false,bot:false,type:channel?'channel':'group',pinned:false,muted:false,archived:false,supported:false};}
  function openGroupSanction(chat:Chat,member:GroupMember,restrict:boolean){setDialog({title:restrict?'Restringir miembro':'Banear miembro',body:<MemberSanctionDialog member={member} restrict={restrict} send={(duration,deleteMessages)=>void run<boolean>(restrict?'groups.member.restrict':'groups.member.ban',{id:chat.id,userId:member.id,duration,deleteMessages}).then(done=>{if(done){setToast(restrict?'Miembro restringido en Telegram.':'Miembro baneado en Telegram.');openGroupMembers(chat);}})}/>});}
  function openAdminRights(chat:Chat,member:GroupMember){if(!member.adminRights)return;const editing=!!(member.canEditRights&&member.currentRights);setDialog({title:editing?`Editar permisos de ${member.name}`:`Promover a ${member.name}`,body:<AdminRightsEditor available={member.adminRights} initial={member.currentRights} editing={editing} save={rights=>void run<boolean>('groups.member.promote',{id:chat.id,userId:member.id,...rights}).then(done=>done&&openGroupMembers(chat))}/>});}
  function openDemote(chat:Chat,member:GroupMember){confirm(SANCTION_LABELS.demote,demoteBody(member.name),SANCTION_LABELS.removeRole,()=>void run<boolean>('groups.member.demote',{id:chat.id,userId:member.id}).then(done=>done&&openGroupMembers(chat)));}
  function openUnban(chat:Chat,member:GroupMember){const label=liftTitle(!!member.banned);confirm(label,liftBody(member.name),label,()=>void run<boolean>('groups.member.unban',{id:chat.id,userId:member.id}).then(done=>done&&openGroupMembers(chat)));}
  function openGroupPermissions(chat:Chat){setDialog({title:'Permisos del grupo',body:<p>Consultando los permisos predeterminados…</p>});void run<GroupPermissions>('groups.permissions.get',{id:chat.id}).then(value=>{if(!value){loadFailed('Permisos del grupo',()=>openGroupPermissions(chat));return;}setDialog({title:`Permisos · ${chat.title}`,body:<GroupPermissionsEditor initial={value} save={permissions=>void run<boolean>('groups.permissions.set',{id:chat.id,permissions}).then(saved=>{if(saved){setDialog(undefined);setToast('Permisos del grupo actualizados en Telegram.');}})}/> });});}
  function openPaidMedia(){if(!active||active.type!=='channel'){setToast('La multimedia de pago solo se publica en canales.');return;}setDialog({title:'Contenido de pago',body:<PaidMediaComposer run={run} close={()=>setDialog(undefined)} send={async(items,price,caption)=>{const formatted=parseFormatting(caption);const sent=await run<boolean>('send.paidMedia',{tokens:items.map(item=>item.token),starCount:price,text:formatted.text,entities:formatted.entities,reply:replyId||'0',silent});if(sent){setDialog(undefined);consumeReply();followLatest.current=true;setToast('Contenido de pago publicado en el canal.');}return sent;}}/>});}
  function openPaidMessages(chat:Chat){setDialog({title:'Mensajes de pago',body:<p>Consultando el precio de mensajes en Telegram…</p>});void run<PaidMessagesInfo>('chat.paidMessages.get',{id:chat.id}).then(value=>{if(!value){loadFailed('Mensajes de pago',()=>openPaidMessages(chat));return;}setDialog({title:`Mensajes de pago · ${chat.title}`,body:<PaidMessagesEditor initial={value.starCount} canEnable={value.canEnable} save={starCount=>void run<boolean>('chat.paidMessages.set',{id:chat.id,starCount}).then(saved=>{if(saved){setDialog(undefined);setToast('Precio de mensajes actualizado en Telegram.');}})}/>});});}
  function openMemberRevenue(member:GroupMember){setDialog({title:'Ingresos por mensajes',body:<p>Consultando con Telegram…</p>});void run<{starCount:number}>('stars.paidMessageRevenue',{userId:member.id}).then(value=>{if(!value){loadFailed('Ingresos por mensajes',()=>openMemberRevenue(member));return;}setDialog({title:`Ingresos por mensajes · ${member.name}`,body:<><p className="settings-note">Telegram reporta <strong>{value.starCount} Stars</strong> cobrados a {member.name} por los mensajes que pagó para enviar en chats con mensajes de pago.</p><p className="settings-note">Los retiros y la contabilidad detallada se administran desde Telegram oficial; WRGram solo consulta esta cifra.</p></>});});}
  function openSenders(chat:Chat){const owner=state.selfId,same=()=>snapshot().selfId===owner&&snapshot().active===chat.id;botComposer.close();setPicker(false);setDialog({title:'Escribir como',body:<p>Consultando con Telegram qué identidades pueden escribir en este chat…</p>});void run<ChatSenders>('chat.senders.get',{id:chat.id}).then(value=>{if(!same())return;if(!value){loadFailed('Remitentes disponibles',()=>openSenders(chat));return;}if(!value.canChoose||value.senders.length===0){setDialog({title:'Escribir como',body:<p className="settings-note">Telegram no ofrece en este chat más identidad que la cuenta conectada, así que aquí no hay nada que elegir.</p>});return;}setDialog({title:`Escribir como · ${chat.title}`,body:<ChatSenderList current={value.current} senders={value.senders} pick={async sender=>{if(!same())return false;const saved=await run<boolean>('chat.senders.set',{id:chat.id,kind:sender.kind,senderId:sender.id});if(!same())return false;if(saved){setDialog(undefined);setToast(sender.kind==='user'?'Ahora escribes con tu cuenta personal.':`Ahora escribes como “${sender.name}”.`);}return saved;}}/>});});}
  function openMyBots(){
    setDialog({title:'Mis bots',body:<OwnedBotsPanel openFather={async()=>{
      const result=await run<boolean|'chat'>('bot.father');
      if(result)setDialog(undefined);
      if(result==='chat'){navigate('chats');setMobileChat(true);}
    }}/>});
  }
  function openBotChat(chat:Chat){
    const owner=state.selfId;
    setDialog({title:'Publicar con un bot',body:<p>Comprobando los permisos del bot…</p>});
    void Promise.all([run<{publish:boolean}>('bot.publish.available',{id:chat.id}),run<BotAccount>('bot.status')]).then(([access,value])=>{
      const current=snapshot();
      if(current.selfId!==owner||current.active!==chat.id||current.topic?.id)return;
      if(!access?.publish||!value?.configured||!value.botUserId){
        setBotAccess(previous=>previous?.scope===botScope?{...previous,publish:false}:previous);
        setDialog(undefined);setToast('El bot configurado no puede publicar en este chat.');return;
      }
      setDialog({title:`Publicar con ${value.username?'@'+value.username:value.name}`,body:<ChatBotPanel chat={chat} account={value} run={run} web={web} done={message=>{setDialog(undefined);setToast(message);}}/>});});}
  function openBotSetup(chat:Chat){setDialog({title:`Configurar bot · ${chat.title}`,body:<ChatBotPicker chat={chat} run={run} web={web} manage={openMyBots} saved={name=>{setDialog(undefined);setToast(`Se guardó el token de ${name} cifrado${web?' en el servidor de WRGram':' en este teléfono'}.`);}}/>});}

  function transferWait(seconds:number){if(!Number.isFinite(seconds)||seconds<=0)return 'unos minutos';if(seconds>=86400)return `${Math.ceil(seconds/86400)} día(s)`;if(seconds>=3600)return `${Math.ceil(seconds/3600)} hora(s)`;return `${Math.max(1,Math.ceil(seconds/60))} minuto(s)`;}
  function openTransferOwnership(chat:Chat){
    const method=rosterMethod(chat);
    setDialog({title:'Transferir propiedad',body:<p>Consultando miembros y requisitos de Telegram…</p>});
    // Un grupo básico no tiene `GetSupergroupMembers`, pero sí tiene propiedad: `TransferChatOwnership`
    // se documenta «for basic groups, supergroups and channel chats only», así que su lista sale de
    // `groups.members.basic`. Antes se negaba aquí por dentro, no por regla de Telegram.
    void run<unknown>(method,{id:chat.id}).then(page=>{
      if(!page){loadFailed('Transferir propiedad',()=>openTransferOwnership(chat));return;}
      const choices=candidates(method,page).filter(eligible);
      setDialog({title:`Transferir propiedad · ${chat.title}`,body:<><p className="settings-note">Elige a quién entregarás la propiedad. Solo el propietario actual puede hacerlo; Telegram puede pedir tu contraseña de dos pasos. No se puede deshacer desde WRGram.</p>{choices.length?<div className="action-list">{choices.map(member=><button className="menu-item" key={member.id} onClick={()=>startTransfer(chat,member)}><Users/><span>{member.name}</span><small>{member.status??'Miembro'}</small></button>)}</div>:<p className="settings-note">Telegram no devolvió nadie a quien entregar la propiedad: la schema la excluye bots y cuentas eliminadas.</p>}</>});
    });
  }
  function startTransfer(chat:Chat,member:Recipient){
    confirm('Transferir la propiedad',`Vas a entregar la propiedad de “${chat.title}” a ${member.name}. Después podrías perder el control administrativo y Telegram no permite deshacerlo desde WRGram.`,'Continuar',()=>{
      setDialog({title:'Comprobando requisitos',body:<p>Consultando la sesión y la verificación en dos pasos…</p>});
      void run<{state:string;retryAfter:number}>('chat.transfer.check',{id:chat.id}).then(check=>{
        if(!check){setDialog(undefined);return;}
        if(check.state==='password'){askTransferPassword(chat,member);return;}
        if(check.state==='passwordTooFresh'||check.state==='sessionTooFresh'){setDialog({title:'Espera requerida',body:<p>Telegram exige esperar {transferWait(check.retryAfter)} antes de transferir la propiedad desde esta sesión.</p>});return;}
        if(check.state==='ok'){confirmTransfer(chat,member,'');return;}
        setDialog({title:'Transferencia no disponible',body:<p>Telegram no permite transferir la propiedad de este chat desde tu cuenta en este momento.</p>});
      });
    },true);
  }
  function askTransferPassword(chat:Chat,member:Recipient){
    setDialog({title:'Verificación en dos pasos',body:<><p className="settings-note">Tu cuenta tiene contraseña adicional. Se usará solo para esta solicitud y no se guardará en WRGram.</p><TextEntry secret label="Contraseña de dos pasos" maximum={256} action="Continuar" submit={password=>confirmTransfer(chat,member,password)}/></>});
  }
  function confirmTransfer(chat:Chat,member:Recipient,password:string){
    confirm('Confirmar transferencia',`“${chat.title}” pasará a ser propiedad de ${member.name}. Se aplicará inmediatamente en Telegram y no puede deshacerse desde WRGram.`,'Transferir propiedad',()=>{
      setDialog({title:'Transfiriendo propiedad',body:<p>Telegram está aplicando el cambio…</p>});
      void run<boolean>('chat.transfer',{id:chat.id,userId:member.id,password}).then(done=>{setDialog(undefined);if(done)setToast('Propiedad transferida. Telegram actualizará tus permisos.');});
    },true);
  }
  function openChatUsername(id:string,title:string){
    setDialog({title:'Nombre público',body:<p>Consultando el nombre público en Telegram…</p>});
    void run<ChatUsername>('chat.username',{id}).then(value=>{
      if(!value){loadFailed('Nombre público',()=>openChatUsername(id,title));return;}
      const active=value.active.length?value.active.map(name=>`@${name}`).join(', '):'Sin nombre público activo';
      setDialog({title:`Nombre público · ${title}`,body:<><p>{active}</p><TextEntry label="Nombre público · deja vacío para quitarlo" initial={value.editable||''} placeholder="nombre_del_canal" maximum={32} allowEmpty action="Continuar" submit={raw=>{const username=raw.trim().replace(/^@/,'');if(username&&!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(username)){setToast('Usa de 5 a 32 caracteres: letras, números o guion bajo, empezando por una letra.');return;}confirm('Cambiar nombre público',username?`El chat pasará a ser accesible como @${username} en Telegram si está disponible.`:'Se quitará el nombre público y los enlaces t.me actuales dejarán de funcionar.','Cambiar nombre',()=>void run<boolean>('chat.username.set',{id,username}).then(saved=>{if(saved){setDialog(undefined);setToast('Nombre público actualizado en Telegram.');void run('chats.more');}}));}}/><p className="settings-note">Visible y validado por Telegram. Al cambiarlo, el nombre anterior queda libre y los enlaces compartidos con él pueden dejar de funcionar.</p></>});
    });
  }
  function openAdminLog(chat:Chat){
    setDialog({title:'Actividad administrativa',body:<p>Consultando el registro de Telegram…</p>});
    void run<AdminEvent[]>('groups.events',{id:chat.id}).then(events=>{
      if(!events){loadFailed('Actividad administrativa',()=>openAdminLog(chat));return;}
      setDialog({title:`Actividad · ${chat.title}`,body:events.length?<><p className="settings-note">Eventos de las últimas 48 horas que Telegram permite ver a tu cuenta. Solo se muestran dentro de WRGram.</p><div className="admin-events">{events.map(event=><div className="admin-event" key={event.id}><span><strong>{event.title}</strong><small>{new Date(event.date*1000).toLocaleString('es',{dateStyle:'medium',timeStyle:'short'})}</small></span><p>{event.description}</p></div>)}</div></>:<p className="settings-note">Telegram no devolvió eventos recientes o tu cuenta no tiene acceso al registro de este chat.</p>});
    });
  }
  function openForumTopics(chat:Chat){
    if(!desktop){setDetails(false);setDialog(undefined);setSearch(false);navigate('chats');setMobileChat(true);if(snapshot().active===chat.id)void run('forum.close');else void run('chat.open',{id:chat.id});setForumVersion(value=>value+1);return;} const refresh=()=>{setForumVersion(value=>value+1);void run<ForumTopicInfo[]>('forum.topics',{id:chat.id}).then(value=>{if(value===undefined)return;let topics:ForumTopicInfo[];try{topics=normalizeForumTopics(value);}catch(error){report(error);return;}const rename=(topic:ForumTopicInfo)=>setDialog({title:'Renombrar tema',body:<TextEntry label="Nombre del tema" initial={topic.name} maximum={128} action="Renombrar en Telegram" submit={name=>void run<boolean>('forum.rename',{id:chat.id,topicId:topic.id,name:name.trim()}).then(saved=>{if(saved){setToast('Tema renombrado.');refresh();}})}/>});setDialog({title:`Temas · ${chat.title}`,body:<><div className="action-list"><button className="menu-item" onClick={()=>setDialog({title:'Nuevo tema',body:<TextEntry label="Nombre del tema" maximum={128} action="Continuar" submit={name=>confirm('Crear tema',`Se creará “${name.trim()}” en este foro de Telegram.`,'Crear tema',()=>void run<ForumTopicInfo>('forum.create',{id:chat.id,name:name.trim()}).then(created=>{if(created){setToast('Tema creado.');refresh();}}))}/>})}><Plus/><span>Crear tema</span><ChevronRight size={15}/></button>{topics.filter(topic=>topic.pinned).length>1&&<button className="menu-item" onClick={()=>{const pinnedTopics=topics.filter(topic=>topic.pinned);const move=(index:number,delta:number)=>{const next=[...pinnedTopics];const target=index+delta;if(target<0||target>=next.length)return;[next[index],next[target]]=[next[target],next[index]];setDialog(undefined);void run<boolean>('forum.order',{id:chat.id,topicIds:next.map(item=>item.id)}).then(saved=>{if(saved){setToast('Orden de temas fijados actualizado.');refresh();}});};setDialog({title:'Reordenar temas fijados',body:<div className="action-list">{pinnedTopics.map((topic,index)=><div className="topic-row" key={topic.id}><span className="contact-open"><strong>{topic.name}</strong><small>Fijado · posición {index+1}</small></span><div className="topic-actions"><button className="text-button" disabled={index===0} onClick={()=>move(index,-1)}><ArrowUp size={14}/>Subir</button><button className="text-button" disabled={index===pinnedTopics.length-1} onClick={()=>move(index,1)}><ArrowDown size={14}/>Bajar</button></div></div>)}<p className="settings-note">Solo cambia el orden de los temas fijados en Telegram; no modifica los mensajes.</p></div>})}}><Pin/><span>Reordenar fijados</span><ChevronRight size={15}/></button>}{topics.map(topic=><div className="topic-row" key={topic.id}><button className="contact-open forum-legacy-topic-open" onClick={()=>{setDialog(undefined);void run('forum.open',{id:chat.id,topicId:topic.id});}}><TopicIcon topic={topic}/><span><strong>{topic.name}</strong><small>{topic.general?'Tema general':topic.closed?'Cerrado':'Abierto'}{topic.unread?` · ${topic.unread} sin leer`:''}{topic.lastText?` · ${topic.lastText}`:''}</small></span></button><div className="topic-actions"><button className="text-button" onClick={()=>void run<boolean>('forum.pin',{id:chat.id,topicId:topic.id,value:!topic.pinned}).then(saved=>{if(saved){setToast(topic.pinned?'Tema desfijado.':'Tema fijado.');refresh();}})}>{topic.pinned?'Desfijar':'Fijar'}</button><button className="text-button" onClick={()=>rename(topic)}>Renombrar</button>{!topic.general&&<button className="text-button" onClick={()=>void run<boolean>('forum.closed',{id:chat.id,topicId:topic.id,value:!topic.closed}).then(saved=>{if(saved){setToast(topic.closed?'Tema reabierto.':'Tema cerrado.');refresh();}})}>{topic.closed?'Reabrir':'Cerrar'}</button>}{!topic.general&&<button className="text-button text-danger" onClick={()=>confirm('Borrar tema',`Se eliminarán los mensajes de “${topic.name}” y el tema en Telegram. No se puede deshacer.`,'Borrar tema',()=>void run<boolean>('forum.delete',{id:chat.id,topicId:topic.id}).then(deleted=>{if(deleted){setToast('Tema eliminado.');refresh();}}),true)}>Borrar</button>}</div></div>)}</div>{topics.length===0&&<p className="settings-note">Este foro no tiene temas visibles para tu cuenta.</p>}<p className="settings-note">Cada tema es un hilo real de Telegram. Crear, cerrar o borrar temas requiere los permisos correspondientes en el foro.</p></>});});};
    refresh();
  }
  function createForumTopic(chat:Chat){
    setDialog({title:'Nuevo tema',body:<TextEntry label="Nombre del tema" maximum={128} action="Continuar" submit={name=>confirm('Crear tema',`Se creará “${name.trim()}” en este foro de Telegram.`,'Crear tema',()=>void run<ForumTopicInfo>('forum.create',{id:chat.id,name:name.trim()}).then(created=>{if(created){setDialog(undefined);setToast('Tema creado.');setForumVersion(value=>value+1);}}))}/>});
  }
  function openContacts(){
    void run<Contact[]>('contacts.list').then(contacts=>{
      if(!contacts)return;
      const openContact=(contact:Contact)=>{void run<Chat>('profile.contact',{id:contact.id}).then(peer=>{if(peer)showPeerProfile(peer);});};
      const createGroup=(selected:Contact[])=>setDialog({title:'Crear grupo',body:<TextEntry label="Nombre del grupo de Telegram" maximum={128} action="Continuar" submit={title=>confirm('Crear grupo de Telegram',`Se creará “${title.trim()}” con ${selected.map(contact=>contact.name).join(', ')}. Telegram intentará agregarlos como miembros.`,'Crear grupo',()=>{void run<{id:string;failedMembers:number}>('groups.create',{title,userIds:selected.map(contact=>contact.id)}).then(result=>{if(result){setDialog(undefined);navigate('chats');if(result.failedMembers)setToast(`${result.failedMembers} contacto(s) no se pudieron agregar al grupo.`);}});})}/>});
      setDialog({title:'Contactos y grupos',body:<><ContactPicker contacts={contacts} run={run} open={openContact} createGroup={createGroup}/><button className="secondary full" onClick={()=>void (web?phonebookOperation().then(picked=>picked&&run<{selected:number;matched:number}>('contacts.import',{contacts:picked.contacts})):run<{selected:number;matched:number}>('contacts.import')).then(result=>{if(result){setDialog(undefined);setToast(`${result.matched} de ${result.selected} contactos encontrados en Telegram.`);openContacts();}})}>{web?'Importar desde un archivo .vcf':'Importar desde la agenda de Android'}</button><p className="settings-note">{web?'El navegador lee el archivo que tú exportes de tu agenda; solo viajan los nombres y teléfonos de las fichas que elijas, y WRGram los escribe en Telegram con tu sesión.':'Pide permiso solo al tocar. Revisa los contactos y confirma antes de enviarlos a Telegram.'}</p></>});
    });
  }
  function startStarsPayment(message:Message){void run<StarsPayment>('payments.stars.prepare',{id:message.id}).then(payment=>payment&&setDialog({title:payment.subscription?'Revisar suscripción con Stars':'Revisar pago con Telegram Stars',body:<div className="stars-payment"><strong>{payment.title}</strong>{payment.description&&<p>{payment.description}</p>}<p>{payment.test?'Factura de prueba. ':''}Vendedor: {payment.seller}. Telegram solicita {payment.amount} Stars. No se inicia el cargo hasta que confirmes en el diálogo seguro de Telegram.</p><p>Saldo de tu cuenta: {starCount(payment.balance)} Stars.{payment.balance<payment.amount?' Este importe supera tu saldo: Telegram rechazará el cargo hasta que recargues en Telegram oficial.':''}</p>{payment.subscription&&<p>Es una suscripción recurrente: Telegram volverá a cobrar {payment.amount} Stars cada {starPeriod(payment.period)} hasta que la canceles. Se administra en Ajustes · Telegram Stars · Suscripciones.</p>}<button className="primary full" onClick={()=>void run<boolean>('payments.stars.confirm',{token:payment.token}).then(paid=>{setDialog(undefined);if(paid)setToast('Telegram confirmó el pago con Stars.');})}>Continuar a confirmación<ArrowRight size={16}/></button></div>,onClose:()=>{void run('payments.stars.cancel',{token:payment.token});}}));}
  function openProfile(){void run<AccountProfile>('account.profile').then(profile=>{if(!profile)return;const username=profile.username?`@${profile.username}`:'Sin nombre de usuario público';setDialog({title:'Mi perfil de Telegram',body:<><div className="profile-summary"><AccountAvatarStatus size={20}><LiveProfileAvatar name={profile.firstName||state.name}/></AccountAvatarStatus><div><strong>{profile.firstName} {profile.lastName}</strong><small>{username}</small><small>ID de Telegram: {profile.id}</small></div></div><div className="action-list">{state.wallet?.premium&&<MenuItem icon={<Sparkles/>} label="Cambiar estado emoji" onClick={openEmoji}/>}{<MenuItem icon={<Image/>} label="Cambiar foto de perfil" onClick={()=>changeProfilePhoto()}/>}{profile.photoId!=="0"&&<MenuItem icon={<Trash2/>} label="Eliminar foto de perfil" onClick={()=>void run<boolean>('account.photo.delete').then(deleted=>deleted&&openProfile())}/>}<MenuItem icon={<Pencil/>} label="Editar nombre" onClick={()=>setDialog({title:'Editar nombre',body:<TextEntry label="Nombre" initial={profile.firstName} maximum={64} action="Guardar nombre" submit={firstName=>void run('account.name',{firstName,lastName:profile.lastName}).then(saved=>saved!==undefined&&openProfile())}/>})}/><MenuItem icon={<FileText/>} label="Editar biografía" onClick={()=>setDialog({title:'Editar biografía',body:<TextEntry label="Biografía · hasta 140 caracteres" initial={profile.bio} maximum={140} action="Guardar biografía" multiline submit={bio=>void run('account.bio',{bio}).then(saved=>saved!==undefined&&openProfile())}/>})}/><MenuItem icon={<Users/>} label="Editar nombre de usuario público" onClick={()=>setDialog({title:'Cambiar nombre de usuario',body:<TextEntry label="Público en Telegram · deja vacío para quitarlo" initial={profile.username} placeholder="nombre_usuario" maximum={32} allowEmpty action="Continuar" submit={value=>confirm('Cambiar nombre público','Este nombre permite que otras personas encuentren tu cuenta en Telegram. Los nombres disponibles los valida Telegram.','Cambiar nombre',()=>void run('account.username',{username:value}).then(saved=>saved!==undefined&&openProfile()))}/>} )}/>{!android&&<MenuItem icon={<ShieldCheck/>} label="Administrar sesiones" onClick={openSessions}/>}<MenuItem icon={<Phone/>} label="Cambiar número de teléfono" onClick={()=>setDialog({title:'Cambiar número de teléfono',body:<PhoneChangeSettings run={run} ready={state.ready} current={profile.phoneNumber}/>})}/></div><p className="settings-note">Los cambios se guardan directamente en Telegram. El nombre público es visible y se valida del lado de Telegram; WRGram no comparte estos datos con sus servidores.</p></>});});}
  function openSessions(){setDialog({title:'Sesiones activas',body:<p>Consultando las sesiones de Telegram…</p>});void run<AccountSession[]>('account.sessions').then(items=>{if(!items){loadFailed('Sesiones activas',openSessions);return;}setDialog({title:'Sesiones activas',body:<><p>Dispositivos con acceso a esta cuenta. Al cerrar una sesión remota, Telegram revocará su acceso.</p><div className="action-list">{items.map(item=><div className="session-item" key={item.id}><strong>{item.device}{item.current?' · Este dispositivo':''}</strong><small>{[item.version,item.platform,item.location].filter(Boolean).join(' · ')}</small>{item.ip&&<small>IP: {item.ip}</small>}{!item.current&&<button className="text-button" onClick={()=>confirm('Cerrar esta sesión','El dispositivo perderá el acceso a tu cuenta de Telegram.','Cerrar sesión',()=>void run('account.session.revoke',{id:item.id}).then(result=>result!==undefined&&openSessions()),true)}>Cerrar sesión</button>}</div>)}</div></>});});}
  function openEmoji(){setDialog({title:state.wallet?.premium?'Estado emoji':'Packs de emojis',body:<EmojiStatusSettings initial={state.wallet?.premium?'status':'featured'}/>});}
  function userMenuBody(){return <UserMenu state={state} run={run} desktop={desktop} openDataFolder={()=>{setDialog(undefined);void run('native.settings');}} openProfile={openProfile} openEmoji={openEmoji} openContacts={openContacts} openStory={kind=>{setDialog(undefined);if(!web){void run<boolean>(kind==='video'?'story.create.video':'story.create.photo').then(published=>published&&setToast('Historia publicada en Telegram.'));return;}if(story||storyPicking.current){setToast('Ya hay una historia en preparación.');return;}storyPicking.current=true;void prepareStory(kind).then(draft=>{if(draft)setStory(draft);}).catch(report).finally(()=>{storyPicking.current=false;});}} openArchive={openStoryArchive} openSessions={openSessions} openSettings={()=>{setDialog(undefined);navigate('settings');}} openPlugins={()=>{setDialog(undefined);navigate('plugins');}} openAssistant={()=>{setDialog(undefined);navigate('assistant');}} openSaved={()=>{setDialog(undefined);openSaved();}} addAccount={()=>{setDialog(undefined);void run('accounts.add');}} openLink={()=>{setDialog(undefined);openTelegramLinkDialog();}} openUrl={openUrl} openUser={openUser} logout={()=>confirm('Cerrar sesión','Se revocará esta sesión real. No elimina tu cuenta ni tus mensajes.','Cerrar sesión',()=>void run('logout'),true)}/>;}
function openUserMenu(){setDialog({title:state.name||'Cuenta de Telegram',body:null,live:'user'});}
function openTelegramLinkDialog(){
  setDialog({title:'Abrir enlace de Telegram',body:<><p>Abre chats, mensajes, invitaciones, historias y otros enlaces de Telegram dentro de WRGram.</p><TextEntry label="Enlace" placeholder="https://t.me/… o tg://…" maximum={2048} action="Abrir enlace" submit={url=>{void run<TelegramLinkResult>('telegram.link',{url}).then(result=>handleTelegramLinkResult(result,url));}}/></>});
}
function handleTelegramLinkResult(result:TelegramLinkResult|boolean|undefined,url='',again?:(confirmed:boolean)=>void){
  if(!result||typeof result!=='object'||!result.action)return;
  setDialog(undefined);
  switch(result.action){
    case 'managed_bot_created': return;
    case 'settings': navigate('settings');return;
    case 'search': navigate('chats');setToast('Busca el chat o mensaje desde la barra de búsqueda.');return;
    case 'subscription_active': setToast('Suscripción activa. Busca el canal en tu lista de chats.');return;
    case 'request_sent': setToast(membershipNotice('request'));return;
    case 'join_guard': setToast(membershipNotice('guard',result.opened===true));return;
    case 'join_declined': setToast(membershipNotice('declined'));return;
    case 'story': {
      if(!result.chatId||!result.storyId)return;
      const owner=snapshot().chats.find(chat=>chat.id===result.chatId)??{id:result.chatId,title:result.title||'Historia de Telegram',preview:'',date:0,unread:0,marked:false,bot:false,type:'private',pinned:false,muted:false,archived:false,supported:true};
      navigate('chats');setMobileChat(true);showStory(owner,result.storyId);return;
    }
    case 'boost':
      if(result.chatId){navigate('chats');setMobileChat(true);openBoosts(boostTarget(result.chatId,result.title||'',result.channel===true));}
      return;
    case 'sticker': setToast('Pack de stickers «'+(result.title||'Telegram')+'» disponible en Telegram.');return;
    case 'message':
      if(result.messageId){setHighlight({id:result.messageId,chatId:result.chatId||snapshot().active});jumpPending.current=true;followLatest.current=false;}
      setToast('Mensaje enlazado abierto en su conversación.');
      break;
    case 'link': if(state.platform==='web'&&result.url&&/^https?:\/\//i.test(result.url)){setDialog({title:'Abrir enlace web',body:<><p>El enlace se abrirá fuera de WRGram.</p><a className="primary" href={result.url} target="_blank" rel="noopener noreferrer">Abrir en el navegador</a></>});return;}setToast('Enlace abierto en el navegador.');return;
    case 'membership': setToast(membershipNotice(result.state||'unknown',result.opened===true));return;
    // Windows no tiene el cuadro nativo de Android, así que la invitación se enseña antes de escribir y se vuelve a
    // pedir con `confirmed`: con `url`, `telegram.link`; con `again`, la tarjeta de un mensaje por su número.
    case 'invite_preview': {
      if(!url&&!again)return;
      const approval=result.approval===true;
      confirm('Invitación a Telegram',`${result.title||'este chat'}${result.members?` · ${result.members} miembros`:''}. ${approval?'Se enviará una solicitud de ingreso; los administradores deben aprobarla.':'Telegram registrará tu ingreso al confirmar.'}`,approval?'Solicitar unirme':'Unirme',()=>{if(again)again(true);else void run<TelegramLinkResult>('telegram.link',{url,confirmed:true}).then(answer=>handleTelegramLinkResult(answer));});
      return;
    }
    // El `/start` de un bot también escribe en Telegram, así que el puente lo ofrece antes de enviarlo: la misma
    // frase del `Dialogs` de Android (`NativeBridge.java:934`) y el mismo botón.
    case 'bot_preview': {
      if(!url&&!again)return;
      confirm('Abrir bot',`Se abrirá el chat con ${result.title||'este bot'} y se enviará /start${result.parameter?' con su parámetro de enlace.':'.'}`,'Abrir y enviar /start',()=>{if(again)again(true);else void run<TelegramLinkResult>('telegram.link',{url,confirmed:true}).then(answer=>handleTelegramLinkResult(answer));});
      return;
    }
    default: setToast(result.title?'Abriendo '+result.title+'…':'Enlace de Telegram abierto.');
  }
  navigate('chats');setMobileChat(true);
}
function navigate(next:Page){setPage(next);setMenu(false);setPicker(false);setMobileChat(false);if(next==='assistant')void run('assistant.status');}
  useLayoutEffect(()=>{const root=document.documentElement;const font=theme.style?.fontSize??state.appearance.font;root.dataset.theme=theme.id;root.dataset.scheme=theme.scheme;root.dataset.font=theme.style?.fontFamily??(state.appearance.fontFamily||'system');root.dataset.wallpaper=theme.style?.wallpaper??(state.appearance.wallpaper||'none');root.style.colorScheme=theme.scheme;for(const [name,value] of Object.entries(paletteCssVars(theme.palette)))root.style.setProperty(name,value);for(const [name,value] of Object.entries(styleCssVars(theme.style??{fontFamily:'system',fontSize:font,wallpaper:'none',radius:11,blur:0})))root.style.setProperty(name,value);root.style.fontSize=`${font}px`;root.style.setProperty('--font-size',`${font}px`);root.style.setProperty('--ui-scale',String(font/16));const cloud=cloudBackgroundCss(cloudBackgroundFor(state.appearance.accountBackgrounds,theme.scheme==='dark'));if(cloud){root.dataset.cloudBackground='on';root.style.setProperty('--cloud-background',cloud);}else{delete root.dataset.cloudBackground;root.style.removeProperty('--cloud-background');}},[theme,state.appearance.font,state.appearance.fontFamily,state.appearance.wallpaper,state.appearance.accountBackgrounds?.dark?.css,state.appearance.accountBackgrounds?.light?.css]);
  useLayoutEffect(()=>{
    if(lastAccount.current===state.selfId)return;
    lastAccount.current=state.selfId;
    for(const timer of draftTimers.current.values())clearTimeout(timer);
    draftTimers.current.clear();drafts.current.clear();draftFormats.current.clear();draftReplies.current.clear();readFloors.current.clear();
    setReplyId('');setDialog(undefined);setQuickChats(false);setQuery('');setFilter('all');
  },[state.selfId]);
  useEffect(()=>()=>{for(const timer of draftTimers.current.values())clearTimeout(timer);},[]);
  useEffect(()=>{
    const local=drafts.current.get(draftKey);
    const localReply=draftReplies.current.has(draftKey)?draftReplies.current.get(draftKey)??'':remoteCited;
    if(local!==undefined&&!draftTimers.current.has(draftKey)&&sameDraft(
      {text:local,format:draftFormatKey(draftFormats.current.get(draftKey)??[]),reply:localReply},
      {text:remoteDraft,format:remoteFormatKey,reply:remoteCited})){
      drafts.current.delete(draftKey);
      draftFormats.current.delete(draftKey);
      draftReplies.current.delete(draftKey);
    }
    if(!drafts.current.has(draftKey)){
      setDraft(remoteDraft);
      setDraftEntities(remoteEntities);
    }
    if(!draftReplies.current.has(draftKey))setReplyId(remoteCited);
  },[draftKey,remoteDraft,remoteFormatKey,remoteCited]);
 useLayoutEffect(()=>{setDraft(drafts.current.get(draftKey)??remoteDraft);setDraftEntities(draftFormats.current.get(draftKey)??remoteEntities);setPicker(false);setReplyId(draftReplies.current.get(draftKey)??remoteCited);setSelected(new Set());setSearch(false);setFound(undefined);setGlobalFound([]);setGlobalOffset('');setSearchQuery('');setSearchFilter('');setSearchSender('');setSince('');setUntilDay('');setSearchMode('chat');const opening=unreadCount!==0&&(firstUnreadId({messages:state.messages,anchor:state.history.anchor,readInbox:readFloor,unread:unreadCount})>0||(unreadCount??0)>0);unreadAnchor.current=!jumpPending.current&&opening;followLatest.current=!jumpPending.current&&!opening;if(activeId.current!==state.active&&state.active!=='0'){setMobileChat(true);setPage('chats');}activeId.current=state.active;},[draftKey]);
 useLayoutEffect(()=>{readFloors.current.set(draftKey,String(readFloor));},[draftKey,readFloor]);
 function scheduleRead(){
  clearTimeout(readTimer.current);
  if((!native&&!import.meta.env.DEV)||!state.ready||!active||page!=='chats'||search||!history.current||(!desktop&&!mobileChat))return;
  readTimer.current=setTimeout(()=>{
    const host=history.current,current=snapshot();
    if(!host||document.visibilityState!=='visible'||current.selfId!==state.selfId||current.active!==state.active||current.topic?.id!==state.topic?.id||current.history.loading||unreadAnchor.current||jumpPending.current||overlayCount())return;
    if(desktop){
      const atBottom=host.scrollHeight-host.scrollTop-host.clientHeight<=8;
      if(shouldMarkRead({latest:state.history.latest,atBottom,newestIncoming:newestIncomingId(current.messages),readInbox:readFloor}))void run('chat.read');
      return;
    }
    const bounds=host.getBoundingClientRect();
    const first=firstUnreadId({messages:current.messages,anchor:current.history.anchor,readInbox:readFloor,unread:unreadCount});
    if(!first)return;
    const rows=[...host.querySelectorAll<HTMLElement>('[data-history-incoming]')];
    const seen=visibleReadBoundary(rows.map(row=>({id:row.dataset.historyIncoming||'',top:row.getBoundingClientRect().top,bottom:row.getBoundingClientRect().bottom})),first,bounds.top,bounds.bottom);
    if(seen)void run('chat.read',{...draftScope,messageId:seen});
  },550);
 }
 useEffect(()=>{scheduleRead();return()=>clearTimeout(readTimer.current);},[draftKey,state.messages,state.history.loading,state.history.latest,readFloor,unreadCount,search,page,mobileChat,desktop,state.ready,dialog,quickChats]);
  useEffect(()=>{if(state.notice)setToast(state.notice);},[state.notice]);useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),6500);return()=>clearTimeout(timer);},[toast]);
 useEffect(()=>{const onInline=(event:Event)=>{const detail=(event as CustomEvent<{username:string;query:string}>).detail;if(!detail||!/^[A-Za-z0-9_]{3,32}$/.test(detail.username))return;setPage('chats');setMobileChat(true);changeDraft(`@${detail.username}${detail.query?` ${detail.query}`:''} `);field.current?.focus();};window.addEventListener('wrgram:inline-query',onInline);return()=>window.removeEventListener('wrgram:inline-query',onInline);},[state.active]);
 // El toque de un aviso del navegador (`public/sw.js` → `web-push.ts`) trae el chat y, si el sobre lo conocía, el mensaje:
 // el mismo salto que hace una cita respondida, porque un aviso es un puntero, no una página nueva.
 useEffect(()=>{const onPushOpen=(event:Event)=>{const detail=(event as CustomEvent<{chatId?:string;message?:string}>).detail;if(!detail||!/^-?\d{1,20}$/.test(String(detail.chatId??'')))return;void openOrigin({chatId:String(detail.chatId),...(detail.message?{messageId:String(detail.message)}:{})});};window.addEventListener('wrgram:chat-open',onPushOpen);return()=>window.removeEventListener('wrgram:chat-open',onPushOpen);},[state.active]);
 useLayoutEffect(()=>{
  const host=history.current;
  if(!host||host.clientHeight===0||found||search||state.history.loading||jumpPending.current)return;
  if(unreadAnchor.current){
    const derived=unreadCount===0?0:firstUnreadId({messages:state.messages,anchor:state.history.anchor,readInbox:readFloor,unread:unreadCount});
    const mark=derived>0?host.querySelector<HTMLElement>('.new-messages-divider'):null;
    if(mark){
      unreadAnchor.current=false;
      scrollMarkToTop(host,mark);
      followLatest.current=host.scrollHeight-host.scrollTop-host.clientHeight<=8;
      setJump(!followLatest.current);
      return;
    }
    if((unreadCount??0)>0||!state.messages.length)return;
    unreadAnchor.current=false;followLatest.current=true;
  }
  if(followLatest.current&&state.history.latest){scrollHistoryEnd(host);setJump(false);}
 },[draftKey,state.messages,state.history.loading,state.history.latest,state.history.anchor,readFloor,unreadCount,mobileChat,page,search,found]);
 useLayoutEffect(()=>{
  const host=history.current,contents=historyContents.current;
  if(!host||!contents||search||state.history.loading||!state.history.latest||typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(()=>{
    if(host.clientHeight===0||!followLatest.current||unreadAnchor.current||jumpPending.current)return;
    scrollHistoryEnd(host);
    setJump(false);
  });
  observer.observe(host);
  observer.observe(contents);
  return ()=>observer.disconnect();
 },[draftKey,mobileChat,page,search,state.history.loading,state.history.latest]);
 useEffect(()=>{const back=()=>{if(closeTopOverlay())return;if(picker)setPicker(false);else if(search)setSearch(false);else if(details)setDetails(false);else if(page!=='chats')setPage('chats');else if(snapshot().topic?.id){void run('forum.close');}else if(mobileChat){setMobileChat(false);void run('chat.close');}else void run('app.background');};window.addEventListener('wrgram:back',back);return()=>window.removeEventListener('wrgram:back',back);},[picker,search,details,page,mobileChat]);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.isComposing)return;
      if(!overlayCount()&&state.ready&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault();setQuickChats(true);
      }else if(event.key==='Escape'&&!overlayCount()){
        setPicker(false);setMenu(false);setSearch(false);setDetails(false);
      }
    };
    document.addEventListener('keydown',key);
    return()=>document.removeEventListener('keydown',key);
  },[state.ready]);
  const searchBand=bandOf(since,untilDay);
  const searchProblem=problem(searchSender,searchBand.from,searchBand.to,active,undefined,desktop?'peer':'numeric');
  const searchAuthors=authors([...state.messages,...(found??[])],desktop?'u'+state.selfId:state.selfId??'');
  useLayoutEffect(()=>{
    const epoch=++searchEpoch.current;
    const text=searchQuery.trim();
    const who=searchSender!==''||searchBand.from!==0||searchBand.to!==0;
    const canSearch=search&&searchProblem===null&&searchBand.notice===''&&(!!searchFilter||who||text.length>=(searchMode==='global'?2:1));
    setFound(undefined);setSearchHasMore(false);setGlobalFound([]);setGlobalOffset('');setGlobalTotal(0);
    setSearchBusy(canSearch);
    if(!canSearch)return;
    const current=()=>searchEpoch.current===epoch;
    const timer=setTimeout(()=>{
      const params={query:text,filter:searchFilter,...(searchMode==='chat'?{sender:searchSender,from:searchBand.from,until:searchBand.to}:{})};
      const task=searchMode==='chat'
        ? request<{messages:Message[];next:boolean}>('messages.search',{...params,page:true}).then(result=>{
            if(current()){setFound(chronological(result.messages));setSearchHasMore(result.next);}
          })
        : request<GlobalSearch>('messages.search',{...params,global:true}).then(result=>{
            if(current()){setGlobalFound(result.messages);setGlobalOffset(result.nextOffset||'');setGlobalTotal(result.total);}
          });
      void task.catch(error=>{if(current())report(error);}).finally(()=>{if(current())setSearchBusy(false);});
    },350);
    return()=>{clearTimeout(timer);searchEpoch.current++;};
  },[search,searchQuery,searchFilter,searchSender,since,untilDay,state.active,state.topic?.id,state.selfId,searchMode,searchNonce]);
 useEffect(()=>{if(!highlight)return;let cancelled=false;let timer:ReturnType<typeof setTimeout>|undefined;const deadline=Date.now()+20000;const scan=()=>{if(cancelled)return;const row=history.current?.querySelector<HTMLElement>('.message-row.highlight, .service-row.highlight');if(row){jumpPending.current=false;row.scrollIntoView({block:'center'});timer=setTimeout(()=>{if(!cancelled)setHighlight(undefined);},4500);return;}if(Date.now()<deadline)timer=setTimeout(scan,200);else {jumpPending.current=false;setHighlight(undefined);}};scan();return()=>{cancelled=true;if(timer!==undefined)clearTimeout(timer);};},[highlight,highlightId,state.messages]);
  function loadMoreGlobal(){
    if(!globalOffset||searchBusy)return;
    const epoch=searchEpoch.current;
    setSearchBusy(true);
    void request<GlobalSearch>('messages.search',{query:searchQuery.trim(),global:true,filter:searchFilter,offset:globalOffset}).then(result=>{
      if(searchEpoch.current!==epoch)return;
      setGlobalFound(previous=>mergeSearchResults(previous,result.messages));
      setGlobalOffset(result.nextOffset===globalOffset?'':result.nextOffset||'');setGlobalTotal(result.total);
    }).catch(error=>{if(searchEpoch.current===epoch)report(error);}).finally(()=>{if(searchEpoch.current===epoch)setSearchBusy(false);});
  }
  function loadMoreChat(){
    if(!found||!searchHasMore||searchBusy)return;
    const epoch=searchEpoch.current;
    setSearchBusy(true);
    void request<{messages:Message[];next:boolean}>('messages.search.more',{query:searchQuery.trim(),filter:searchFilter,sender:searchSender,from:searchBand.from,until:searchBand.to}).then(result=>{
      if(searchEpoch.current!==epoch)return;
      setFound(previous=>mergeSearchResults(previous??[],result.messages));setSearchHasMore(result.next);
    }).catch(error=>{if(searchEpoch.current===epoch)report(error);}).finally(()=>{if(searchEpoch.current===epoch)setSearchBusy(false);});
  }
  useLayoutEffect(()=>{
    const pending=olderPending.current;
    const view=history.current;
    if(!pending)return;
    if(!view||search||pending.scope!==draftKey){olderPending.current=undefined;return;}
    const first=state.messages[0]?.id;
    const prepended=first!==pending.first;
    if(prepended){
      view.scrollTop=pending.top+view.scrollHeight-pending.height;
      pending.first=first;pending.top=view.scrollTop;pending.height=view.scrollHeight;
    }
    if(state.history.loading)pending.loading=true;
    else if(prepended||pending.loading||state.history.end||state.history.error)olderPending.current=undefined;
  },[draftKey,search,state.messages,state.history.loading,state.history.end,state.history.error]);
  function loadOlder(){
    if(search||state.history.loading||state.history.end||jumpPending.current)return;
    const current=olderPending.current;
    if(current&&Date.now()-current.started<27000)return;
    const view=history.current;
    if(!view)return;
    const pending={scope:draftKey,first:state.messages[0]?.id,height:view.scrollHeight,top:view.scrollTop,started:Date.now(),loading:false};
    olderPending.current=pending;followLatest.current=false;
    void run<boolean>('history.older').then(result=>{if(!result&&olderPending.current===pending)olderPending.current=undefined;});
  }
 function jumpToLatest(){
  followLatest.current=true;
  if(!state.history.latest){void run('history.refresh');return;}
  const host=history.current;if(!host)return;
  scrollHistoryEnd(host);setJump(false);
 }
 useEffect(()=>{if(!state.ready||state.active==='0'){setPinned(undefined);return;}if(pinnedChat.current!==state.active||pinnedTopic.current!==(state.topic?.id||0)){pinnedChat.current=state.active;pinnedTopic.current=state.topic?.id||0;setPinned(undefined);}let cancelled=false;request<Message|null>('chat.pinned').then(message=>{if(!cancelled)setPinned(message||undefined);}).catch(()=>{});return()=>{cancelled=true;};},[state.active,state.ready,state.messages.length,state.topic?.id]);
 useEffect(()=>{if(!search||!state.ready)return;let cancelled=false;request<SavedFilter[]>('search.filters.list').then(list=>{if(!cancelled)setSavedFilters(list??[]);}).catch(()=>{});return()=>{cancelled=true;};},[search,state.ready]);
 async function applySavedFilter(item:SavedFilter){
   if(item.chatId&&item.chatId!=='0'&&item.chatId!==state.active){
     const opened=await run<boolean>('chat.open',{id:item.chatId});
     if(!opened){setToast('No se pudo abrir la conversación guardada en el filtro.');return;}
     navigate('chats');setMobileChat(true);
   }
   // Cambiar de conversación cierra el panel de búsqueda, así que hay que volver a abrirlo: si no,
   // el filtro guardado se aplica a escondidas y la pantalla sigue mostrando el historial completo.
   setSearch(true);
   setSearchMode(item.mode==='global'?'global':'chat');
   setSearchQuery(item.query);setSearchFilter(item.filter);
   // Un filtro guardado solo recuerda texto, tipo y alcance: si no se limpian, el autor y las fechas
   // de la búsqueda anterior seguirían recortando resultados que el nombre del filtro no promete.
   setSearchSender('');setSince('');setUntilDay('');
   setFound(undefined);setSearchHasMore(false);setGlobalFound([]);setGlobalOffset('');setGlobalTotal(0);
   setSearchNonce(value=>value+1);
 }
 function saveCurrentSearch(){
   if(!searchQuery.trim()&&searchFilter==='')return;
   setDialog({title:'Guardar búsqueda',body:<TextEntry label={web?'Nombre del filtro guardado (en tu cuenta de WRGram)':'Nombre del filtro guardado (solo en este dispositivo)'} maximum={32} action="Guardar filtro" submit={name=>{
     const clean=name.trim();
     setDialog(undefined);
     if(!clean)return;
     void run<SavedFilter[]>('search.filters.save',{name:clean,query:searchQuery.trim(),filter:searchFilter,mode:searchMode,...(searchMode==='chat'&&active?{chatId:active.id}:{})}).then(list=>{if(list){setSavedFilters(list);setToast('Búsqueda guardada.');}});
   }}/>});
 }
 useEffect(()=>{setChatProfile(undefined);if(!details||!active)return;let cancelled=false;request<ChatProfile|null>('chat.profile',{id:active.id}).then(value=>{if(!cancelled)setChatProfile(value||undefined);}).catch(()=>{});return()=>{cancelled=true;};},[details,state.active,active?.type]);
  async function openSearchResult(message:Pick<Message,'id'|'chatId'|'forumTopicId'>){
    setSearch(false);setSearchQuery('');setSearchFilter('');setSearchSender('');setSince('');setUntilDay('');setSearchMode('chat');
    jumpPending.current=true;followLatest.current=false;setHighlight(message);
    const result=await run<boolean>('chat.open',{id:message.chatId,messageId:message.id,...(message.forumTopicId?{topicId:message.forumTopicId}:{})});
    if(!result){jumpPending.current=false;setHighlight(undefined);return false;}
    navigate('chats');setMobileChat(true);
    return true;
  }
  async function openOrigin(target:JumpTarget){
    if(target.messageId){await openSearchResult({chatId:target.chatId,id:target.messageId});return;}
    if(await run<boolean>('chat.open',{id:target.chatId})){navigate('chats');setMobileChat(true);}
  }
  function openHistoryDate(chat:Chat){
    const lookup=++dateLookup.current;
    setDialog({title:'Ir a una fecha',onClose:()=>{dateLookup.current++;},body:<HistoryDateForm find={async at=>{
      const id=await request<string|null>('history.byDate',{id:chat.id,at});
      const current=snapshot();
      if(dateLookup.current!==lookup||current.selfId!==state.selfId||current.active!==chat.id||current.topic?.id)return false;
      if(!id)throw new Error('No hay mensajes hasta el final de ese día.');
      setDialog(undefined);
      return openSearchResult({id,chatId:chat.id});
    }}/>});
  }
 function openMessageLink(message:Message){const ask=(confirmed:boolean)=>run<TelegramLinkResult|boolean>('message.link',{id:message.id,confirmed});void ask(false).then(answer=>handleTelegramLinkResult(answer,'',confirmed=>{void ask(confirmed).then(reply=>handleTelegramLinkResult(reply));}));}
 function refreshPinned(){void run<Message|null>('chat.pinned').then(message=>setPinned(message||undefined));}
 function openPinned(){if(!active)return;setDialog({title:'Mensajes fijados',body:<PinnedList run={run} close={()=>setDialog(undefined)} jump={message=>{setDialog(undefined);openSearchResult(message);}} changed={refreshPinned}/>});}
 function openComposeOptions(){botComposer.close();setPicker(false);
  setDialog({title:'Escritura y envío',className:'android-compose-modal',body:<div className="action-list">
    <button type="button" className="menu-item" disabled={!state.canSend} onClick={openAttachments}><Paperclip/><span>Adjuntar archivo, foto o álbum</span><ChevronRight size={15}/></button>
    <MenuItem icon={<ALargeSmall/>} label={format?'Ocultar formato del texto':'Formato del texto'} onClick={()=>{setDialog(undefined);setFormat(!format);}}/>
    <MenuItem icon={silent?<Bell/>:<BellOff/>} label={silent?'Desactivar envío silencioso':'Enviar sin notificación'} onClick={()=>{setDialog(undefined);setSilent(!silent);}}/>
    <button type="button" className="menu-item" disabled={!draft.trim()||!state.canSend||state.sending||active?.type==='secret'} onClick={openSchedule}><Clock/><span>Programar mensaje</span><ChevronRight size={15}/></button>
  </div>});
 }
 function openUrl(url:string){void run<TelegramLinkResult|boolean>('link.open',{url}).then(result=>handleTelegramLinkResult(result,url));}
 function openUser(userId:string){void run('contacts.open',{id:userId});}
 function openTag(tag:string){setSearch(true);setSearchMode('chat');setSearchFilter('');setFound(undefined);setGlobalFound([]);setGlobalOffset('');setSearchQuery(tag);}
 function sendCommand(message:Message,command:string){const text=command.trim();if(!text)return;if(!state.ready||!state.canSend||state.sending){void run('clipboard.copy',{text});setToast('Comando copiado: este chat no permite enviar mensajes.');return;}const perform=()=>void run<boolean>('send.text',{text,reply:active&&active.type==='group'?message.id:'0',acknowledge:state.uncertain,silent}).then(sent=>{if(sent){followLatest.current=true;if(!state.history.latest)void run('history.refresh');}});if(state.uncertain)confirm('Comprueba el envío anterior','Podría haber llegado aunque venciera la espera. Revisa el historial para evitar duplicados.','Enviar de todas formas',perform);else perform();}
  function cancelDraftTimer(key:string){
    clearTimeout(draftTimers.current.get(key));draftTimers.current.delete(key);
  }
  function persistDraft(scope:ConversationScope,value:string,entities:TextEntity[],cited:string){
    const key=conversationKey(scope);
    cancelDraftTimer(key);
    draftTimers.current.set(key,setTimeout(()=>{
      draftTimers.current.delete(key);
      if(snapshot().selfId!==scope.accountId)return;
      void request<DraftSaved>('draft.set',{...scope,...draftPayload(value,entities,cited)}).then(answer=>{
        // Telegram pudo haber tirado solo la cita: la chapa se va con su explicación y el texto queda.
        const note=answer?lostReplyNotice(answer):'';
        if(!note||keptReply(answer)!=='')return;
        draftReplies.current.set(key,'');
        const current=snapshot();
        if(conversationKey({accountId:current.selfId,chatId:current.active,topicId:current.topic?.id||0})===key)setReplyId('');
        setToast(note);
      }).catch(()=>{});
    },900));
  }
  /**
   * A quién responde es parte del borrador, no un adorno del compositor: se guarda junto al texto
   * para que la cita sobreviva al cambiar de chat, a otro dispositivo y a un cierre de la app.
   */
  function chooseReply(target?:Message,quote?:NonNullable<Message['replyQuote']>){
    draftReplies.current.set(draftKey,target?.id??'');
    setReplyId(target?.id??'');setReplyQuote(target?quote:undefined);
    if(keepsText(draft)&&active&&active.type!=='secret')persistDraft(draftScope,draft,draftEntities,target?.id??'');
  }
  /** Un envío consume la cita: la chapa se va y se guarda el borrador sin ella a la próxima tecla. */
  function consumeReply(){
    draftReplies.current.set(draftKey,'');
    setReplyId('');setReplyQuote(undefined);
  }
  function changeDraft(value:string,caret?:number,entities=editDraft(draft,value,draftEntities,caret)){if(!state.canSend)return;
    entities=botCommandEntities(value,entities,active?.bot===true||active?.type==='group');
    setDraft(value);
    setDraftEntities(entities);
    drafts.current.set(draftKey,value);
    draftFormats.current.set(draftKey,entities);
    if((!native&&!import.meta.env.DEV)||!state.ready||!active)return;
    void run('typing',{active:!!value.trim()});
    if(active.type!=='secret')persistDraft(draftScope,value,entities,replyId);
  }
  /** Escritura en el modelo + selección donde el modelo la quiere: el DOM todavía muestra el texto viejo. */
  function applyDraft(value:string,entities:TextEntity[],start:number,end=start){
    changeDraft(value,start,entities);
    field.current?.select(start,end);
  }
  /** Lo que trae el compositor: reancla las marcas y, si un marcador acaba de cerrarse, lo convierte. */
  function typeDraft(value:string,caret:number){
    const typed=matchTypedMarkdown(value,editDraft(draft,value,draftEntities,caret),caret);
    if(!typed){changeDraft(value,caret);return;}
    applyDraft(typed.text,typed.entities,typed.caret);
  }

  function insertExpression(emoji:string,customId?:string){
    const {start,end}=field.current?.selection()??{start:draft.length,end:draft.length};
    const next=draft.slice(0,start)+emoji+draft.slice(end);
    if(next.length>MAX_LENGTH){setToast('Alcanzaste el límite del mensaje.');return;}
    const entities=insertAt(draftEntities,start,end,emoji.length,customId);
    if(entities.length>MAX_ENTITIES){setToast('Telegram admite hasta 100 elementos de formato por mensaje.');return;}
    applyDraft(next,entities,start+emoji.length);
    // El selector no devuelve el foco: la selección se mueve sin reabrir el teclado del sistema.
  }


 function showPeerProfile(chat?:Chat,message?:Message,parent?:Chat){
  if(!chat&&!message)return;
  const openConversation=(peer:Chat)=>{setDialog(undefined);open(peer);};
  const openRelated=(method:string,id:string,from:Chat)=>{void run<Chat>(method,{id}).then(peer=>{if(peer)showPeerProfile(peer,undefined,from);});};
  setDialog({title:'Perfil de Telegram',className:'profile-modal',body:<PeerProfile key={chat?.id??message?.id} initial={chat} message={message?{id:message.id,chatId:message.chatId}:undefined}
    openChat={openConversation} openUrl={openUrl} jump={jumpFromCollection} menu={chatMenu} stories={openStories} manage={openGroupMembers} boosts={openBoosts} gifts={openGifts} forum={openForumTopics}
    openPeer={(id,from)=>openRelated('profile.peer',id,from)} openMember={(id,from)=>openRelated('profile.contact',id,from)}
    advanced={!desktop&&chat?.id===state.active?(peer=>{if(peer.id!==state.active)return;setDialog(undefined);chatInfo(peer);}):undefined}
    ownId={state.selfId} changeContact={(peer,remove)=>{
      const action=()=>void run<boolean>(remove?'contacts.remove':'contacts.add',{id:peer.id}).then(done=>{if(done)showPeerProfile({...peer,isContact:!remove},undefined,parent);});
      if(remove)confirm('Quitar de contactos','Telegram quitará esta persona de tu lista de contactos.','Quitar',action,true);else action();
    }} changeBlock={(peer,blocked)=>{
      const label=blocked?'Desbloquear':'Bloquear';
      confirm(label+' a '+peer.title,blocked?'Esta persona podrá volver a contactarte según tus ajustes de privacidad.':'Telegram impedirá que esta persona te escriba o te llame desde esta cuenta.',label,
        ()=>void run<boolean>('profile.block',{id:peer.id,value:!blocked}).then(done=>{if(done)showPeerProfile(peer,undefined,parent);}),!blocked);
    }} back={parent?()=>showPeerProfile(parent):undefined}/>});
 }
 function open(chat:Chat){jumpPending.current=false;setHighlight(undefined);void run<boolean>('chat.open',{id:chat.id}).then(result=>{if(result){navigate('chats');setMobileChat(true);}});}
 function openFromList(chat:Chat){if(Date.now()-tabSwipeGuard.current<700)return;open(chat);}
 function chooseFromBar(key:string){if(Date.now()-tabSwipeGuard.current<700)return;chooseFilter(key);}
  function openSavedHistory(){setDialog(undefined);jumpPending.current=false;setHighlight(undefined);void run<boolean>('chat.saved').then(result=>{if(result){navigate('chats');setMobileChat(true);}});}
  function jumpFromCollection(message:Message){
    setDialog(undefined);
    void openSearchResult(message);
  }
  function openSaved(){
    if(!state.ready)return;
    setDialog({title:'Mensajes guardados',body:<SavedBrowser key={state.selfId} openAll={openSavedHistory} jump={jumpFromCollection} openUrl={openUrl}/>});
  }
  function openGallery(chat:Chat){
    setDialog({title:'Multimedia compartida',body:<SharedGallery key={state.selfId+':'+chat.id} chat={chat} jump={jumpFromCollection} openUrl={openUrl}/>});
  }
  function chooseFilter(key:string){
    setFilter(key);setMenu(false);
  }
  function manageInboxTabs(){
    setMenu(false);
    const managerDialog:Dialog={title:'Administrar pestañas',className:'tabs-manager-modal',body:<InboxTabs initial={tabs} folders={state.folders} save={async next=>{
      const owner=state.selfId;
      if(snapshot().selfId!==owner)return false;
      let saved:InboxTab[]|undefined;
      if(native&&!desktop)saved=await run<InboxTab[]>('inbox.tabs.set',{tabs:next});
      else{
        try{await writePreference('wrgram.inbox-tabs:'+owner,next);saved=next;}
        catch(error){report(error);}
      }
      if(!saved||snapshot().selfId!==owner)return false;
      const arranged=arrangeTabs(state.folders,saved);
      const chosen=visibleTabId(filter,arranged);
      chooseFilter(chosen);
      return completeInboxTabsSave(dialogRef.current,managerDialog,snapshot().selfId===owner,()=>setTabPrefs({owner,tabs:saved}),()=>setDialog(undefined));
    }}/>};
    setDialog(managerDialog);
  }
   function createCommunity(kind:'supergroup'|'forum'|'channel'){const label=kind==='channel'?'canal':kind==='forum'?'foro':'supergrupo';const finish=(title:string,description:string,result:{id:string})=>{void run('chat.open',{id:result.id}).then(opened=>{if(opened!==undefined){navigate('chats');setMobileChat(true);void run('chats.more');}});setDialog({title:`${label.charAt(0).toUpperCase()+label.slice(1)} creado`,body:<><p>“{title}” ya existe en Telegram{description?` con la descripción indicada`:''}. No se invitó a nadie ni se publicó contenido.</p><p className="settings-note">Puedes configurar un nombre público para compartirlo con t.me. Solo se aplica si Telegram confirma que está disponible.</p><div className="modal-actions"><button className="secondary" onClick={()=>setDialog(undefined)}>Ahora no</button><button className="primary" onClick={()=>openChatUsername(result.id,title)}>Configurar nombre público</button></div></>});};setDialog({title:`Crear ${label}`,body:<><p>Telegram creará un espacio nuevo en tu cuenta. No se invitará a nadie ni se publicarán mensajes automáticamente. {kind==='channel'?'El canal se crea privado.':'El espacio se crea privado.'} Su enlace y audiencia se gestionan después desde Telegram.</p><TextEntry label={`Nombre del ${label}`} maximum={128} action="Continuar" submit={title=>setDialog({title:`Descripción del ${label}`,body:<><p className="settings-note">Opcional. Telegram puede mostrarla en la información del chat; puedes cambiarla después.</p><TextEntry label="Descripción · vacío para omitir" maximum={255} allowEmpty multiline action="Revisar creación" submit={description=>confirm(`Crear ${label}`,`Se creará “${title.trim()}”${description.trim()?` con una descripción de ${description.trim().length} caracteres`:''} en Telegram. No se invitará a miembros automáticamente.`,'Crear',()=>{void run<{id:string}>('groups.createSuper',{title:title.trim(),description:description.trim(),kind}).then(result=>{if(result)finish(title.trim(),description.trim(),result);});})}/></>})}/></>});}
   function newChat(mode:unknown=false){const secret=mode===true;setDialog({title:secret?'Nuevo chat secreto':'Nueva conversación',body:<><p>{secret?'Crea una sesión E2EE en este dispositivo. La otra persona debe aceptar; compara después la clave por un canal de confianza.':'Abre un usuario o bot por su nombre público de Telegram.'}</p><TextEntry label="Nombre de usuario público" placeholder="@usuario" maximum={33} action={secret?'Crear chat secreto':'Abrir en Telegram'} submit={username=>void run(secret?'chat.secret':'chat.find',{username}).then(result=>{if(result!==undefined){setDialog(undefined);navigate('chats');setMobileChat(true);}})}/>{!secret&&<div className="action-list"><button className="menu-item" onClick={()=>createCommunity('supergroup')}><Users/><span>Crear supergrupo</span><ChevronRight size={15}/></button><button className="menu-item" onClick={()=>createCommunity('forum')}><MessageCircle/><span>Crear foro</span><ChevronRight size={15}/></button><button className="menu-item" onClick={()=>createCommunity('channel')}><Send/><span>Crear canal privado</span><ChevronRight size={15}/></button><button className="text-button" onClick={()=>newChat(true)}><LockKeyhole size={16}/>Crear un chat secreto</button></div>}</>});}
  function chatInfo(chat:Chat){if(desktop)return;if(chat.type!=='secret'){setDetails(!details);return;}setDialog({title:'Seguridad del chat secreto',body:<><p>Estado: {chat.secretState==='ready'?'E2EE listo':chat.secretState==='closed'?'Cerrado':'Esperando a la otra persona'}. Solo existe en los dispositivos de este chat, no en la nube de Telegram.</p><p>Compara estos 32 bytes con la otra persona por un canal de confianza. Si no coinciden, no compartas información sensible.</p><pre className="secret-fingerprint">{chat.fingerprint||'La clave todavía no está disponible.'}</pre><p>El contenido temporal aún no se abre desde esta beta. No se exporta multimedia del chat secreto.</p></>});}
  function send(scheduleAt:0|number|'online'=0,repeatPeriod=0){
    if(!draft.trim()||state.sending||!state.canSend)return;
    if(draftEntities.length>MAX_ENTITIES){setToast('Telegram admite hasta 100 elementos de formato por mensaje.');return;}
    if(scheduleAt&&active?.type==='secret'){setToast('Los chats secretos no admiten mensajes programados.');return;}
    const value=draft;
    const sameConversation=()=>{
      const current=snapshot();
      return conversationKey({accountId:current.selfId,chatId:current.active,topicId:current.topic?.id||0})===draftKey;
    };
    const perform=async()=>{
      if(!sameConversation()){setToast('La conversación cambió. No se envió el mensaje.');return;}
      const scheduledDraft=draftTimers.current.has(draftKey);
      cancelDraftTimer(draftKey);
      const sent=await run<boolean>('send.text',{...draftScope,text:draft,entities:draftEntities,reply:replyId||'0',...(replyQuote&&replyId?{quote:replyQuote}:{}),acknowledge:state.uncertain,silent,...(repeatPeriod?{repeatPeriod}:{}),...(scheduleAt?(scheduleAt==='online'?{schedule:'online'}:{schedule:scheduleAt}):{})});
      const current=snapshot();
      if(current.selfId!==draftScope.accountId)return;
      const local=drafts.current.get(draftKey);
      const sameText=local===value&&draftFormats.current.get(draftKey)===draftEntities;
      if(!sent){
        if(scheduledDraft&&sameText)persistDraft(draftScope,value,draftEntities,replyId);
        return;
      }
      if(local===undefined||sameText){
        drafts.current.set(draftKey,'');
        draftFormats.current.set(draftKey,[]);
        if(sameConversation()){setDraft('');setDraftEntities([]);consumeReply();}
      }
      if(!sameConversation())return;
      followLatest.current=true;
      if(!scheduleAt&&!current.history.latest)void run('history.refresh');
      if(scheduleAt==='online')setToast('Telegram enviará el mensaje en cuanto el destinatario se conecte.');
      else if(scheduleAt)setToast('Mensaje programado para '+new Date(scheduleAt*1000).toLocaleString('es',{dateStyle:'medium',timeStyle:'short'})+'.');
    };
    if(state.uncertain)confirm('Comprueba el envío anterior','Podría haber llegado aunque venciera la espera. Revisa el historial para evitar duplicados.','Enviar de todas formas',()=>void perform());
    else void perform();
  }
 function openSchedule(){if(!draft.trim()||state.sending||!state.canSend)return;if(active?.type==='secret'){setToast('Los chats secretos no admiten mensajes programados.');return;}setDialog({title:'Programar mensaje',body:<ScheduleDialog whenOnline={active?.type==='private'&&!desktop} allowRepeat={!desktop&&state.wallet?.premium===true} send={(at,repeat)=>{setDialog(undefined);void send(at,repeat);}}/>});}
 function openScheduled(chat:Chat){
   if(chat.id!==state.active){setToast('Abre la conversación para administrar sus mensajes programados.');return;}
   setDialog({title:'Mensajes programados',body:<p>Consultando en Telegram…</p>});
   void run<Message[]>('scheduled.list',{id:chat.id}).then(messages=>{
     if(!messages){loadFailed('Mensajes programados',()=>openScheduled(chat));return;}
     const refresh=()=>openScheduled(chat);
     const sendNow=(message:Message)=>confirm('Enviar ahora',`Telegram enviará este mensaje a ${chat.title} inmediatamente.`,'Enviar ahora',()=>void run<boolean>('scheduled.sendNow',{id:chat.id,messageId:message.id}).then(done=>{if(done){setToast('Telegram envió el mensaje programado.');refresh();}}));
     const reschedule=(message:Message)=>setDialog({title:'Cambiar hora de envío',body:<ScheduleDialog action="Guardar nueva hora" whenOnline={!desktop&&chat.type==='private'} send={at=>{setDialog(undefined);void run<boolean>('scheduled.reschedule',at==='online'?{id:chat.id,messageId:message.id,online:true}:{id:chat.id,messageId:message.id,at}).then(done=>{if(done){setToast(at==='online'?'Se enviará cuando el destinatario se conecte.':'Hora de envío actualizada.');refresh();}});}}/>});
     const remove=(message:Message)=>confirm('Eliminar mensaje programado','Se eliminará de los mensajes programados de Telegram. No se enviará.','Eliminar',()=>void run<boolean>('scheduled.delete',{id:chat.id,messageId:message.id}).then(done=>{if(done){setToast('Mensaje programado eliminado.');refresh();}}),true);
     setDialog({title:`Programados · ${chat.title}`,body:messages.length?<div className="action-list">{messages.map(message=><div className="session-item" key={message.id}><strong>{message.text.slice(0,160)||'Contenido multimedia'}</strong><small>{message.scheduledAt?new Date(message.scheduledAt*1000).toLocaleString('es'):message.scheduledOnline?'Cuando se conecte':'Sin fecha'}</small>{message.scheduledRepeat&&<small>{scheduleRepeats.find(([period])=>period===message.repeatPeriod)?.[1]||'Recurrente'} · cambia su hora en Telegram</small>}<div className="scheduled-actions">{!message.scheduledRepeat&&<><button className="text-button" onClick={()=>sendNow(message)}>Enviar ahora</button><button className="text-button" onClick={()=>reschedule(message)}>Cambiar hora</button></>}<button className="text-button danger-text" onClick={()=>remove(message)}>Eliminar</button></div></div>)}<p className="settings-note">Acciones reales de Telegram. Los álbumes cambian de hora como grupo.</p></div>:<p className="settings-note">No hay mensajes programados en esta conversación.</p>});
   });
 }
 async function searchInline(bot:string,term:string){if(inlineBusy||!state.canSend)return;setInlineBusy(true);try{const batch=await run<InlineBatch>('bot.inline.query',{bot,query:term.trim()});if(batch)setDialog({title:`Resultados de @${batch.bot}`,body:<InlineQueryResults batch={batch} run={run} sent={()=>{setDialog(undefined);changeDraft('');if(!state.history.latest)void run('history.refresh');}}/>});}finally{setInlineBusy(false);}}
  function openChatTheme(chat:Chat){
    const current=state.appearance.chatThemes?.[chat.id]??'';
    const choose=(id:string)=>{const map={...(state.appearance.chatThemes??{})};if(id)map[chat.id]=id;else delete map[chat.id];void run('appearance',{chatThemes:map}).then(done=>{if(done!==undefined){setDialog(undefined);setToast(id?`Tema aplicado a “${chat.title}” en este dispositivo.`:'Este chat vuelve al tema global.');}});};
    const presetRows=THEME_PRESETS.map(item=>{const palette=resolvePreset(item);return <button type="button" className={`menu-item ${current===item.id?'selected':''}`} key={item.id} onClick={()=>choose(item.id)}><span className="theme-preset-swatch" style={{background:palette.canvas,borderColor:palette.accent}}><i style={{background:palette.accent}}/><i style={{background:palette.outgoing}}/></span><span>{item.name}</span>{current===item.id?<Check size={16}/>:<span className="theme-preset-scheme">{item.scheme==='dark'?'Oscuro':'Claro'}</span>}</button>;});
    const savedRows=(state.appearance.customThemes??[]).map(item=><button type="button" className={`menu-item ${current===item.id?'selected':''}`} key={item.id} onClick={()=>choose(item.id)}><span className="theme-preset-swatch" style={{background:item.palette.canvas,borderColor:item.palette.accent}}><i style={{background:item.palette.accent}}/><i style={{background:item.palette.outgoing}}/></span><span>{item.name}</span>{current===item.id&&<Check size={16}/>}</button>);
    setDialog({title:`Tema de “${chat.title}”`,body:<><p className="settings-note">Los colores y el fondo de esta conversación se guardan en este dispositivo.</p><WallpaperSettings key={chat.id} owner={state.selfId} chat={chat.id}/><div className="action-list"><button type="button" className={`menu-item ${current?'':'selected'}`} onClick={()=>choose('')}><span>Tema global</span>{!current&&<Check size={16}/>}</button>{presetRows}{savedRows}</div></>});
  }
  function subscriptionInvite(chat:Chat){
    setDialog({title:'Enlace de suscripción',body:<><p>Crea un enlace para acceder a {chat.title} por una cuota de Telegram Stars cada 30 días.</p><TextEntry label="Nombre del enlace (opcional)" maximum={32} allowEmpty action="Continuar" submit={name=>{
      setDialog({title:'Precio de la suscripción',body:<TextEntry key="subscription-price" label="Stars cada 30 días" maximum={10} action="Revisar y crear" submit={value=>{
        const amount=Number(value);
        if(!/^\d+$/.test(value.trim())||!Number.isSafeInteger(amount)||amount<1||amount>2147483647){setToast('Ingresa un número entero de Stars mayor que cero.');return;}
        void run<{link:string}|false>('chat.subscription.create',{id:chat.id,name,amount}).then(result=>{
          if(!result)return;
          setDialog({title:'Enlace de suscripción creado',body:<><p>{amount} Stars cada 30 días</p><p style={{overflowWrap:'anywhere'}}>{result.link}</p><button className="primary" onClick={()=>void run<boolean>('clipboard.copy',{text:result.link}).then(copied=>{if(copied)setToast('Enlace copiado.');})}>Copiar enlace</button></>});
        });
      }}/>});
    }}/></>});
  }
  /** El puente confirma en un diálogo nativo y contesta qué dijo Telegram: aquí solo se traduce. */
  async function membership(method:'chat.join'|'chat.leave',chat:Chat){
    const answer=await run<ChatMembership>(method,{id:chat.id});
    if(!answer)return;
    // Salir siendo propietaria tiene una respuesta extra: el puente puede preguntar si se prefiere
    // elegir heredero antes. Ahí se abre el selector de traspaso en lugar de avisar con una frase.
    if(answer.state===TRANSFER_STATE){openTransferOwnership(chat);return;}
    const text=answer.owner?exitNotice(answer.when,answer.successor):membershipNotice(answer.state,answer.opened);
    if(text)setToast(text);
  }
  function chatMenu(chat:Chat){
    if(desktop){
      const act=(method:string,value:boolean)=>{void run(method,{id:chat.id,value});setDialog(undefined);};
      setDialog({title:chat.title,className:'chat-options-modal',body:<div><ChatOptions key={state.selfId+':'+chat.id} quick={<>
        <MenuItem icon={<Moon/>} label="Tema de este chat" onClick={()=>openChatTheme(chat)}/>
        {/* Fijar la conversación es la misma orden y la misma etiqueta en las dos capas; aquí no hay
            `Dialog.Flags.pinned` que dudar, el host escribe la marca en la fila al confirmar. */}
        <MenuItem icon={<Pin/>} label={chat.pinned?'Desfijar conversación':'Fijar conversación'} onClick={()=>act('chat.pin',!chat.pinned)}/>
        <MenuItem icon={<BellOff/>} label={chat.muted?'Activar notificaciones':'Silenciar notificaciones'} onClick={()=>act('chat.mute',!chat.muted)}/>
      </>}>
        <ChatOptionSection id="messages" title="Mensajes" description="Lectura, archivo y temporizador" icon={<MessageCircle/>}>
        {/* El borrado automático (ronda BN), en el mismo hueco que ocupa en la rama de Android de abajo y con su misma
            guarda de forma: el puente de Windows ya contesta las dos órdenes, lo que faltaba era la puerta. La
            confirmación no se repite aquí —la levanta el host en su ventana, como con el rename de la ronda AW—, y el
            `canChange` que sale de la lectura es lo que apaga los botones del panel cuando el chat no admite
            temporizador. */}
        {chat.type!=='secret'&&<MenuItem icon={<Clock/>} label="Borrado automático" onClick={()=>setDialog({title:'Borrado automático · '+chat.title,body:<AutoDeleteSettings key={state.selfId+':'+chat.id} chatId={chat.id} run={run} ready={state.ready}/>})}/>}
        {/* Archivar y marcar como no leído son las dos escrituras de lista que faltaban en Windows, y la
            etiqueta es la misma de la rama de Android: `chat.archive` recibe el valor nuevo, no la orden. */}
        <MenuItem icon={<Archive/>} label={chat.archived?'Desarchivar':'Archivar conversación'} onClick={()=>act('chat.archive',!chat.archived)}/>
        <MenuItem icon={<MessageCircle/>} label={chat.marked?'Quitar marca de no leído':'Marcar como no leído'} onClick={()=>act('chat.unread',!chat.marked)}/>
        {chat.id===state.active&&<MenuItem icon={<CheckCheck/>} label="Marcar como leído" onClick={()=>{void run('chat.read');setDialog(undefined);}}/>}
        {chat.id===state.active&&chat.type!=='secret'&&<MenuItem icon={<Clock/>} label="Mensajes programados" onClick={()=>openScheduled(chat)}/>}
        </ChatOptionSection>
        <ChatOptionSection id="community" title="Comunidad" description="Nombre, foto y enlace público" icon={<Pencil/>}>
        {/* La ficha de la comunidad vuelve a Windows en el mismo hueco del menú que ocupa en Android y con la
            misma guarda de forma: el host ya tiene las dos peticiones, lo que faltaba era el sitio para pedirlas. */}
        {community(chat)&&<MenuItem icon={<Pencil/>} label="Nombre y descripción" onClick={()=>setDialog({title:'Información · '+chat.title,body:<CommunityInfoPanel key={state.selfId+':'+chat.id} chatId={chat.id} run={run} ready={state.ready}/>})}/>}
        {/* La foto de la comunidad (ronda BD). Windows escribe la nueva con el mismo par de pasos que la foto de la
            cuenta —selector, recuadro de 640, cuadro de confirmar—, así que aquí solo hace falta la puerta. Quitarla
            no: el host no tiene cómo mandar el vacío que MTProto pide, y ofrecer el botón sería prometer un brazo
            que se cae en la última línea. La guarda es `!desktop`, la misma de las otras tres entradas que Android
            atiende solos. */}
        {community(chat)&&<MenuItem icon={<Image/>} label="Cambiar foto de la comunidad" onClick={()=>{setDialog(undefined);changeChatPhoto(chat);}}/>}
        {/* El nombre público de la comunidad (ronda BC). La caja, el cuadro de confirmar y el aviso de los enlaces
            rotos ya estaban escritos para Android en `openChatUsername`, y el puente de Windows contestaba las dos
            órdenes desde esta ronda; lo que faltaba era la puerta, porque el panel lateral donde Android la pone
            (`App.tsx:1295`) corta antes de llegar en escritorio. La guarda es `isSupergroupOrChannel`, no `community`: en
            MTProto el nombre vive en el peer de canal, así que un grupo básico no tiene ni de dónde leerlo. */}
        {(chat.supergroup===true||chat.type==='channel')&&<MenuItem icon={<Link2/>} label="Nombre público del chat" onClick={()=>{setDialog(undefined);openChatUsername(chat.id,chat.title);}}/>}
        </ChatOptionSection>
        <ChatOptionSection id="people" title="Personas e invitaciones" description="Miembros, permisos y solicitudes" icon={<Users/>}>
        {/* Las dos listas de miembros vuelven a Windows por esta hoja, que es su única puerta en el
            escritorio: el panel lateral lo abre `chatInfo` y esa rama corta en Windows, y la ficha de la
            persona pide `chat.profile`, que el puente todavía no responde. Las guardas son las mismas del
            panel de Android, así que el básico se lee entero y el supergrupo o canal se paga por páginas. */}
        {chat.type==='group'&&chat.supergroup!==true&&<MenuItem icon={<Users/>} label="Ver miembros" onClick={()=>{setDialog(undefined);openGroupRoster(chat);}}/>}
        {/* La firma de invitación (ronda BB). Esta hoja es la única puerta del escritorio y estaba vacía: el
            puente ya respondía las dos preguntas desde la ronda P y Windows las contesta desde esta ronda, pero
            la guarda era la misma del panel de Android, así que en Windows nadie podía pedir lo que sí se podía
            hacer. Ver miembros, luego añadir, luego administrar: el mismo orden de las otras dos hojas. */}
        {(chat.type==='group'||chat.supergroup===true||chat.type==='channel')&&<MenuItem icon={<UserPlus/>} label="Añadir personas" onClick={()=>{setDialog(undefined);openAddPeople(chat);}}/>}
        {(chat.supergroup===true||chat.type==='channel')&&<MenuItem icon={<ShieldCheck/>} label="Administrar miembros" onClick={()=>{setDialog(undefined);openGroupMembers(chat);}}/>}
        {/* Los permisos predeterminados (ronda BE). Android los pone en el panel lateral (`:1272`), y ese panel no
            abre en Windows porque `chatInfo` corta en la `:807`; el puente de Windows ya contesta las dos órdenes, así
            que lo que faltaba era la puerta. La guarda es la de `groupPermissions` (`NativeBridge.java:1912`): un
            grupo básico no tiene tabla que editar, y en MTProto la bandera vive en el peer de canal. */}
        {(chat.supergroup===true||chat.type==='channel')&&<MenuItem icon={<ShieldQuestion/>} label="Permisos predeterminados" onClick={()=>{setDialog(undefined);openGroupPermissions(chat);}}/>}{(chat.supergroup===true||chat.type==='channel')&&<MenuItem icon={<BarChart3/>} label="Estadísticas" onClick={()=>{setDialog(undefined);setStatsChat(chat);}}/>}
        {/* El enlace suelto (ronda BQ). La rama de Android de esta misma hoja lo ofrece desde siempre y el puente de
            Windows lo contestaba ya de palabra —la familia C03 entera está en la lista del puente desde la ronda A—,
            pero aquí no había puerta: la orden caía en el rechazo genérico. Crea sin formulario, con nombre fijo, siete
            días y sin límite, y lo enseña en la caja de la ventana del host. La guarda es la forma de
            `NativeBridge.java:1906`, la misma pareja del bloque de abajo. */}
        {(chat.supergroup===true||chat.type==='group'||chat.type==='channel')&&<MenuItem icon={<Link2/>} label="Crear enlace de invitación" onClick={()=>{void run('chat.invite',{id:chat.id});setDialog(undefined);}}/>}
        {/* La gestión de enlaces (ronda BF). Las dos entradas de Android —el menú (`:911`) y el panel lateral
            (`:1139`)— están tapadas con `!desktop`, y aquí no llegaba ninguna: las cuatro órdenes viven en la lista del
            puente desde la ronda A y el puente de Windows las contesta desde esta ronda, así que lo único que faltaba
            era la puerta. La guarda es la forma de `NativeBridge.java:3641`, más ancha que la de permisos de arriba: el
            enlace exportado también existe en un grupo básico, porque `chatFull.exported_invite` lo publica igual que
            el de canal. */}
        {(chat.supergroup===true||chat.type==='group'||chat.type==='channel')&&<MenuItem icon={<KeyRound/>} label="Mis enlaces de invitación" onClick={()=>{setDialog(undefined);setLinks(chat);}}/>}
        {/* La cola de solicitudes (ronda BG). Misma forma de guarda que arriba, y por el mismo motivo:
            `joinRequests` (`NativeBridge.java:3561`) y `answerJoinRequest` (`:3611`) cortan en cualquier otra
            forma de chat, y en MTProto la cola vive en el `PeerChannel` o en el `PeerChat`. El escritorio no
            pone el número en el rótulo porque `TL.Chat` y `TL.Channel` no publican ninguna cifra pendiente —solo
            el `full info`—, así que la cifra la dice el propio panel al consultar Telegram. */}
        {(chat.supergroup===true||chat.type==='group'||chat.type==='channel')&&<MenuItem icon={<UserPlus/>} label="Solicitudes de ingreso" onClick={()=>{setDialog(undefined);setRequests(chat);}}/>}
        </ChatOptionSection>
        {/* La bandeja de programados vuelve a Windows con sus cuatro peticiones conectadas. La guarda es la
            misma de la rama de Android: solo se administra la conversación abierta, y un secreto no programa. */}
        <ChatOptionSection id="membership" title="Participación" description="Unirte o salir de la comunidad" icon={<UserRound/>}>
        {/* En Windows no hay `Dialogs` nativo que pregunte antes de escribir, así que la confirmación se hace aquí. */}
        {community(chat)&&(joinable(chat)?<MenuItem icon={<Plus/>} label={chat.type==='channel'?'Unirse al canal':'Unirse al grupo'} onClick={()=>{setDialog(undefined);confirm('Unirse a la comunidad',`Al unirte, “${chat.title}” vuelve a tu lista de conversaciones en esta cuenta. Si la comunidad pide aprobación, Telegram dejará la solicitud pendiente.`,'Unirse',()=>void membership('chat.join',chat));}}/>:<MenuItem icon={<X/>} label={chat.type==='channel'?'Salir del canal':'Salir del grupo'} onClick={()=>{setDialog(undefined);confirm('Salir de la comunidad',`Dejarás de recibir los mensajes de “${chat.title}” en esta cuenta. El historial se queda en tus otros dispositivos y puedes volver con un enlace de invitación.`,'Salir',()=>void membership('chat.leave',chat),true);}}/>)}
        </ChatOptionSection>
      </ChatOptions></div>});return;
    }
    const action=(method:string,value:boolean)=>{void run(method,{id:chat.id,value});setDialog(undefined);};
    setDialog({title:chat.title,className:'chat-options-modal',body:<div><ChatOptions key={state.selfId+':'+chat.id} quick={<>
      <MenuItem icon={<Moon/>} label="Tema de este chat" onClick={()=>openChatTheme(chat)}/>
      <MenuItem icon={<Pin/>} label={chat.pinned?'Desfijar conversación':'Fijar conversación'} onClick={()=>action('chat.pin',!chat.pinned)}/>
      <ChatMuteControl chat={chat} run={run} menu changed={()=>setDialog(undefined)}/>
    </>}>
      <ChatOptionSection id="messages" title="Mensajes" description="Fijados, programados y lectura" icon={<MessageCircle/>}>
      {android&&chat.id===state.active&&<><MenuItem icon={<Search/>} label="Buscar mensajes" onClick={()=>{setDialog(undefined);setSearch(true);}}/>{chat.type!=='secret'&&<MenuItem icon={<Image/>} label="Multimedia compartida" onClick={()=>openGallery(chat)}/>}{!chat.isForum&&chat.type!=='secret'&&<MenuItem icon={<CalendarDays/>} label="Ir a una fecha" onClick={()=>openHistoryDate(chat)}/>}{previousChatId&&<MenuItem icon={<Undo2/>} label="Volver al chat anterior" onClick={()=>{setDialog(undefined);void run('chat.open',{id:previousChatId});}}/>}{chat.id===state.selfId&&<MenuItem icon={<Bookmark/>} label="Ver Guardados por origen" onClick={openSaved}/>}</>}
      {chat.id===state.active&&<MenuItem icon={<ListChecks/>} label="Mensajes fijados" onClick={openPinned}/>}
      {chat.id===state.active&&!desktop&&chat.type!=='secret'&&<MenuItem icon={<Clock/>} label="Mensajes programados" onClick={()=>openScheduled(chat)}/>}
      <MenuItem icon={<Archive/>} label={chat.archived?'Desarchivar':'Archivar conversación'} onClick={()=>action('chat.archive',!chat.archived)}/>
      <MenuItem icon={<MessageCircle/>} label={chat.marked?'Quitar marca de no leído':'Marcar como no leído'} onClick={()=>action('chat.unread',!chat.marked)}/>
      {chat.id===state.active&&<MenuItem icon={<CheckCheck/>} label="Marcar como leído" onClick={()=>{void run('chat.read');setDialog(undefined);}}/>}
      </ChatOptionSection>
      <ChatOptionSection id="privacy" title="Privacidad y seguridad" description="Temporizador, señales y denuncias" icon={<ShieldCheck/>}>
      {chat.canReport&&chat.type!=='secret'&&<ReportAction id={chat.id} run={run}/>}
      {chat.type!=='secret'&&<MenuItem icon={<Clock/>} label="Borrado automático" onClick={()=>setDialog({title:'Borrado automático · '+chat.title,body:<AutoDeleteSettings key={state.selfId+':'+chat.id} chatId={chat.id} run={run} ready={state.ready}/>})}/>}
      {!desktop&&chat.type!=='secret'&&<MenuItem icon={<ShieldQuestion/>} label="Señales de seguridad" onClick={()=>{setDialog(undefined);setSafety(chat);}}/>}
      </ChatOptionSection>
      <ChatOptionSection id="community" title="Comunidad y bots" description="Información, foto y configuración" icon={<Pencil/>}>
      {chat.id===state.active&&canConfigureBot&&<MenuItem icon={<Bot/>} label="Configurar bot" onClick={()=>openBotSetup(chat)}/>}
      {(chat.supergroup===true||chat.type==='group'||chat.type==='channel')&&<MenuItem icon={<Pencil/>} label="Nombre y descripción" onClick={()=>setDialog({title:'Información · '+chat.title,body:<CommunityInfoPanel key={state.selfId+':'+chat.id} chatId={chat.id} run={run} ready={state.ready}/>})}/>}
      {/* Las dos órdenes de la foto de la comunidad, con las guardas de Android: la forma primero, porque
          `SetChatPhoto` solo sirve en básicos, supergrupos y canales, y `chat.photo` en la segunda, porque sin
          imagen no hay nada que quitar y el puente respondería `false` sin abrir el diálogo. El puente confirma
          en su `Dialogs` nativo; aquí no se repite la pregunta. */}
      {community(chat)&&<MenuItem icon={<Image/>} label="Cambiar foto de la comunidad" onClick={()=>{setDialog(undefined);changeChatPhoto(chat);}}/>}
      {community(chat)&&chat.photo&&<MenuItem icon={<Trash2/>} label="Quitar foto de la comunidad" onClick={()=>{setDialog(undefined);void run<boolean>('chat.photo.delete',{id:chat.id});}}/>}
      </ChatOptionSection>
      <ChatOptionSection id="people" title="Personas e invitaciones" description="Miembros, enlaces y solicitudes" icon={<Users/>}>
      {chat.type==='group'&&chat.supergroup!==true&&<MenuItem icon={<Users/>} label="Ver miembros" onClick={()=>{setDialog(undefined);openGroupRoster(chat);}}/>}
      {(chat.type==='group'||chat.supergroup===true||chat.type==='channel')&&<MenuItem icon={<UserPlus/>} label="Añadir personas" onClick={()=>{setDialog(undefined);openAddPeople(chat);}}/>}
      {(chat.supergroup===true||chat.type==='group'||chat.type==='channel')&&<MenuItem icon={<Link2/>} label="Crear enlace de invitación" onClick={()=>{void run('chat.invite',{id:chat.id});setDialog(undefined);}}/>}
      {!desktop&&(chat.supergroup===true||chat.type==='group'||chat.type==='channel')&&<MenuItem icon={<KeyRound/>} label="Mis enlaces de invitación" onClick={()=>{setDialog(undefined);setLinks(chat);}}/>}
      {(chat.requests||chat.supergroup===true||chat.type==='group'||chat.type==='channel')&&<MenuItem icon={<UserPlus/>} label={chat.requests?`Solicitudes de ingreso (${chat.requests})`:'Solicitudes de ingreso'} onClick={()=>{setDialog(undefined);setRequests(chat);}}/>}
      </ChatOptionSection>
      <ChatOptionSection id="administration" title="Administración" description="Suscripciones, propiedad y participación" icon={<SlidersHorizontal/>}>
      {chat.id===state.active&&canCreateSubscription&&<MenuItem icon={<Zap/>} label="Crear enlace de suscripción con Stars" onClick={()=>subscriptionInvite(chat)}/>}
      {community(chat)&&<MenuItem icon={<ArrowRight/>} label="Transferir propiedad" onClick={()=>{setDialog(undefined);openTransferOwnership(chat);}}/>}
      {(chat.type==='group'||chat.type==='channel')&&<>
        {joinable(chat)&&<MenuItem icon={<Plus/>} label={chat.type==='channel'?'Unirse al canal':'Unirse al grupo'} onClick={()=>{setDialog(undefined);void membership('chat.join',chat);}}/>}
        {!joinable(chat)&&<MenuItem icon={<X/>} label={chat.type==='channel'?'Salir del canal':'Salir del grupo'} onClick={()=>{setDialog(undefined);void membership('chat.leave',chat);}}/>}
      </>}
      </ChatOptionSection>
    </ChatOptions></div>});
  }
 function toggleSelected(message:Message){setSelected(previous=>{const next=new Set(previous);if(next.has(message.id))next.delete(message.id);else next.add(message.id);return next;});}
 function bubbleSwipeStart(event:TouchEvent){swipe.current=allowsBubbleSwipe(event.target)?swipeOrigin(event.touches):undefined;}
 function bubbleSwipeEnd(message:Message,event:TouchEvent){
   const start=swipe.current;swipe.current=undefined;
   if(!start||selected.size>0||message.status==='pending'||message.status==='failed')return;
   const touch=swipeFinish(start,event.touches,event.changedTouches);if(!touch)return;
   const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
   if(Math.abs(dx)<72||Math.abs(dx)<Math.abs(dy)*1.8)return;
   const action=dx>0?state.appearance.gestures?.right||'menu':state.appearance.gestures?.left||'reply';
   if(action==='none')return;
   void bubbleGesture(message,action);
 }
 function listSwipeStart(event:TouchEvent){listSwipe.current=undefined;if(!allowsInboxSwipe(event.target))return;listSwipe.current=swipeOrigin(event.touches);}
 function listSwipeEnd(event:TouchEvent){
   const start=listSwipe.current;listSwipe.current=undefined;
   if(!start)return;
   const touch=swipeFinish(start,event.touches,event.changedTouches);if(!touch)return;
   const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
   if(Math.abs(dx)<72||Math.abs(dx)<Math.abs(dy)*1.8)return;
   event.preventDefault();
   tabSwipeGuard.current=Date.now();
   const index=visibleTabs.findIndex(tab=>tab.id===visibleFilter);
   if(index<0)return;
   const next=dx<0?visibleTabs[index+1]:visibleTabs[index-1];
   if(next)chooseFilter(next.id);
 }
 async function bubbleGesture(message:Message,action:string){
   if(action==='menu'){void messageMenu(message);return;}
   if(action==='reply'){chooseReply(message);field.current?.focus();return;}
   if(action==='copy'){void run('message.copy',{id:message.id}).then(done=>{if(done)setToast('Texto copiado.');});return;}
   if(action==='select'){toggleSelected(message);return;}
   if(action==='forward'){
     const props=await run<Properties>('message.properties',{id:message.id});
     if(!props?.forward){setToast('Telegram no permite reenviar este mensaje.');return;}
     setDialog({title:'Reenviar mensaje',body:<ForwardDialog chats={state.chats.filter(chat=>chat.supported)} ids={[message.id]} single={message} copyable={props.copyContent} whenOnline={!desktop} run={run} close={()=>setDialog(undefined)} done={()=>{setDialog(undefined);setToast('Mensaje reenviado.');}}/>});
   }
 }
 async function selectionForward(){const ids=[...selected].sort((a,b)=>a.length-b.length||a.localeCompare(b));const props=await Promise.all(ids.map(id=>run<Properties>('message.properties',{id})));const allowed=ids.map((id,index)=>({id,properties:props[index]})).filter(entry=>entry.properties?.forward);if(!allowed.length){setToast('Telegram no permite reenviar los mensajes seleccionados.');return;}const copyable=allowed.every(entry=>entry.properties?.copyContent);setDialog({title:`Reenviar ${allowed.length} mensaje(s)`,body:<ForwardDialog chats={state.chats.filter(chat=>chat.supported)} ids={allowed.map(entry=>entry.id)} copyable={copyable} whenOnline={!desktop} run={run} close={()=>setDialog(undefined)} done={count=>{setSelected(new Set());setDialog(undefined);setToast(`${count} mensaje(s) reenviados.`);}}/>});}
 // Las dos opciones de borrado son las mismas en Android y en Windows: lo que cambia es solo si existe la
 // petición, y eso lo dice `message.properties` del host de cada plataforma.
 function deleteMessage(message:Message,revoke:boolean){void run<boolean>('message.delete',{id:message.id,revoke}).then(deleted=>{if(deleted&&desktop)setToast(deletedNotice(1,revoke));});}
 function deleteItems(message:Message,props:Properties){return <>{props.deleteSelf&&<MenuItem icon={<Trash2/>} label="Eliminar solo para mí" danger onClick={()=>confirm('Eliminar mensaje',DELETE_SELF_WARNING,'Eliminar',()=>deleteMessage(message,false),true)}/>}{props.deleteAll&&<MenuItem icon={<Trash2/>} label="Eliminar para todos" danger onClick={()=>confirm('Eliminar para todos',DELETE_ALL_WARNING,'Eliminar para todos',()=>deleteMessage(message,true),true)}/>}</>;}
 // Entrar en la selección es el único camino de escritorio hacia el lote: aquí no hay gesto de arrastre con
 // el dedo, y sin la fila abierta la barra de acciones nunca aparece.
 function selectItem(message:Message){return <MenuItem icon={<CheckCheck/>} label="Seleccionar mensajes" onClick={()=>{setSelected(new Set([message.id]));setDialog(undefined);}}/>;}
 // Reenviar es el mismo menú en las dos capas; lo único que cambia es si la fila se puede reenviar, y eso lo
 // dice `message.properties` del host de cada plataforma: `canBeForwarded` en Android, las dos banderas
 // `noforwards` de la fila y del chat en Windows.
 // Fijar también es el mismo item y la misma etiqueta en las dos capas desde la ronda AF: Android lo saca de
 // `messageProperties.canBePinned` y Windows de la forma del chat y sus derechos de administrador, pero la
 // orden —`message.pin` sin `value`— y el aviso posterior (leer de nuevo el ancla) son idénticos.
 function forwardItem(message:Message,props:Properties){return props.forward&&<MenuItem icon={<Forward/>} label="Reenviar a…" onClick={()=>setDialog({title:'Reenviar mensaje',body:<ForwardDialog chats={state.chats.filter(chat=>chat.supported)} ids={[message.id]} single={message} copyable={props.copyContent} whenOnline={!desktop} run={run} close={()=>setDialog(undefined)} done={()=>{setDialog(undefined);setToast('Mensaje reenviado.');}}/>})}/>;}
 async function selectionDelete(){const ids=[...selected];const props=await Promise.all(ids.map(id=>run<Properties>('message.properties',{id})));const items=ids.map((id,index)=>({id,props:props[index]})).filter(item=>item.props?.deleteSelf||item.props?.deleteAll);if(!items.length){setToast('Telegram no permite eliminar los mensajes seleccionados.');return;}const all=items.length===ids.length&&items.every(item=>item.props?.deleteAll);const self=items.every(item=>item.props?.deleteSelf);const remove=(revoke:boolean)=>{setDialog(undefined);void run<boolean>('messages.delete',{ids:items.map(item=>item.id),revoke}).then(deleted=>{if(!deleted)return;setSelected(new Set());if(desktop)setToast(deletedNotice(items.length,revoke));});};setDialog({title:`Eliminar ${items.length} mensaje(s)`,body:<><p>{items.length<ids.length?`Telegram no permite eliminar ${ids.length-items.length} mensaje(s) de la selección. `:''}El cambio se enviará a Telegram y no se puede deshacer.</p><div className="modal-actions"><button className="secondary" onClick={()=>setDialog(undefined)}>Cancelar</button>{self&&<button className="danger" onClick={()=>remove(false)}>Solo para mí</button>}{all&&<button className="danger" onClick={()=>remove(true)}>Para todos</button>}</div></>});}
 function activateMessageLanguage(message:Message,kind:MessageLanguageAction['kind']){
   setDialog(undefined);
   setLanguageAction({kind,account:state.selfId,chatId:message.chatId,id:message.id});
 }
 function openAlbumCaptions(message:Message){setDialog({title:'Álbum',body:<p>Consultando los elementos del álbum en Telegram…</p>});void run<{id:string;text:string}[]>('message.album',{id:message.id}).then(items=>{if(!items||items.length<2){setDialog(undefined);return;}setDialog({title:`Textos del álbum (${items.length})`,body:<div className="action-list">{items.map((item,index)=><button className="menu-item" key={item.id} onClick={()=>editAlbumCaption(message,item,index)}><Image size={18}/><span>{item.text||`Elemento ${index+1} sin texto`}</span><Pencil size={15}/></button>)}</div>});});}
 function editAlbumCaption(message:Message,item:{id:string;text:string},index:number){setDialog({title:`Texto del elemento ${index+1}`,body:<TextEntry label="Texto del archivo" initial={item.text} maximum={1024} allowEmpty action="Guardar en Telegram" multiline submit={caption=>{const value=parseFormatting(caption);void run<boolean>('message.edit.caption',{id:item.id,caption:value.text,entities:value.entities}).then(saved=>{if(saved)openAlbumCaptions(message);});}}/>});}
 function paidReaction(message:Message){setDialog({title:'Reacción de pago',body:<PaidReactionPicker pick={count=>{void run('message.react.paid',{id:message.id,count:String(count)});setDialog(undefined);}}/>});}
 function showReadReceipts(message:Message){
   const viewers=active?.type==='group';
   const title=viewers?'Lectores del mensaje':'Hora de lectura';
   openReadReceipt(
     ()=>viewers?run<MessageViewersResult>('message.viewers',{id:message.id}):run<ReadDateResult>('message.readDate',{id:message.id}),
     {title,body:<p>Consultando en Telegram…</p>},
     result=>{
       if('viewers' in result){
         const rows=result.viewers;
         return {title:`Lectores (${rows.length})`,body:<div role="status" aria-live="polite">{rows.length?<div className="read-receipt-list" tabIndex={0} role="list" aria-label="Lectores del mensaje">{rows.map(row=><div className="read-receipt-row" role="listitem" key={row.id}><span>{row.name}</span><time>{readReceiptTime(row.date)}</time></div>)}</div>:<p>Nadie ha abierto el mensaje todavía.</p>}</div>};
       }
       return {title:'Hora de lectura',body:<p role="status" aria-live="polite">{readDateLabel(result,readReceiptTime)}</p>};
     },
     retry=>loadFailed(title,retry),
   );
 }
 async function messageMenu(message:Message){
   if(message.status==='pending'||message.status==='failed')return;
   // Las dos caras de editar, en un solo sitio: en Android las pintaba el menú y en Windows no existían, así que
   // el puente podía tener `messages.editMessage` conectado y la pantalla seguir sin ofrecerlo. El diálogo cierra
   // al confirmar, como el resto de las órdenes de la ventana.
   const editEntries=(props:Properties)=><>
     {props.edit&&<MenuItem icon={<Pencil/>} label="Editar texto" onClick={()=>setDialog({title:'Editar mensaje',body:<TextEntry label="Nuevo texto" initial={message.text} maximum={4096} action="Guardar en Telegram" multiline submit={text=>{const value=parseFormatting(text);void run<boolean>('message.edit',{id:message.id,text:value.text,entities:value.entities}).then(saved=>{if(saved)setDialog(undefined);});}}/>})}/>}
     {props.editCaption&&<MenuItem icon={<Pencil/>} label="Editar texto del archivo" onClick={()=>setDialog({title:'Editar texto del archivo',body:<TextEntry label="Texto del archivo" initial={props.caption} maximum={1024} allowEmpty action="Guardar en Telegram" multiline submit={caption=>{const value=parseFormatting(caption);void run<boolean>('message.edit.caption',{id:message.id,caption:value.text,entities:value.entities}).then(saved=>{if(saved)setDialog(undefined);});}}/>})}/>}
     {/* La tercera cara de editar: el medio. La cablean las dos capas, y la puerta es `canEditMedia` en Android
          —lo decide Telegram— y la clase real del adjunto en Windows, que es lo que la conversión vio en la fila. */}
     {props.editMedia&&<MenuItem icon={<FileText/>} label="Cambiar el archivo del mensaje" onClick={()=>replaceMessageMedia(message,props)}/>}
   </>;
   // La banda de reacciones es una sola desde la ronda BX: lo que decide si se pinta es `message.properties`, que
   // en las dos capas trae las fichas que Telegram ofrece menos las ya puestas. Antes estaba escrita dos veces y la
   // de Windows no existía, así que el puente pudo tener el brazo conectado sin que la pantalla lo enseñara.
   // Las dos banderas apagadas del host (`paid`, `allowCustom`) sí distinguen: en Windows no hay cartera de Stars
   // ni buscador de emoji personalizado, y la banda sale sin las dos fichas del cajón.
   const reactionBar=(props:Properties,act:(method:string,params?:Record<string,unknown>)=>void)=>{
     const reactWith=(option:ReactionOption)=>{if(option.kind==='custom'){act('message.react.custom',{emoji:option.customEmojiId});return;}act('message.react',{emoji:option.emoji});};
     return <div className="reaction-picker">
       {props.reactions.slice(0,8).map(option=><ReactionButton key={reactionKey(option)} option={option} pick={reactWith}/>)}
       {props.paid&&<button className="reaction-all reaction-paid" aria-label="Reacción de pago con Stars" title="Reacción de pago con Stars" onClick={()=>paidReaction(message)}>⭐</button>}
       {props.allowCustom&&<button className="reaction-all" aria-label="Emoji personalizado Premium" title="Emoji personalizado Premium" onClick={()=>setDialog({title:'Emoji personalizado',body:<CustomReactionPicker run={run} pick={id=>act('message.react.custom',{emoji:id})}/>})}>✨</button>}
       <button className="reaction-all" aria-label="Ver todas las reacciones" title="Ver todas las reacciones" onClick={()=>setDialog({title:'Reaccionar con un emoji',body:<ReactionSuite options={props.reactions} pick={reactWith}/>})}>+</button>
     </div>;
   };
   if(desktop){
     const owner=state.selfId,topic=state.topic?.id||0;
     const props=await run<Properties>('message.properties',{id:message.id});
     if(!props||snapshot().selfId!==owner||snapshot().active!==message.chatId||(snapshot().topic?.id||0)!==topic)return;
     const act=(method:string,params:Record<string,unknown>={})=>{void run(method,{id:message.id,...params});setDialog(undefined);};
     setDialog({title:'Opciones del mensaje',body:<>
       {props.reactions.length>0&&reactionBar(props,act)}
       <div className="action-list">
       <MenuItem icon={<Reply/>} label="Responder" onClick={()=>{chooseReply(message);setDialog(undefined);field.current?.focus();}}/>
       {props.copy&&<MenuItem icon={<Copy/>} label="Copiar texto" onClick={()=>act('message.copy')}/>}
       <MenuItem icon={<Zap/>} label="Respuestas rápidas" onClick={()=>setDialog({title:'Respuestas rápidas',body:<QuickReplySend run={run} done={()=>{setDialog(undefined);field.current?.focus();}}/>})}/>
       {message.transcribable&&<MenuItem icon={<Mic/>} label="Transcribir" onClick={()=>activateMessageLanguage(message,'transcribe')}/>}
       <TranslateMessageOption message={message} allowed={active?.type!=='secret'} translate={()=>activateMessageLanguage(message,'translate')}/>
       {message.outgoing&&active?.type==='private'&&<MenuItem icon={<CheckCheck/>} label="Hora de lectura" onClick={()=>void showReadReceipts(message)}/>}
       {canShowMessageReaders(message.outgoing,active,desktop)&&<MenuItem icon={<CheckCheck/>} label="Lectores" onClick={()=>void showReadReceipts(message)}/>}
       {props&&forwardItem(message,props)}
       {editEntries(props)}
       {message.albumId&&<MenuItem icon={<Image/>} label="Editar textos del álbum" onClick={()=>openAlbumCaptions(message)}/>}
       {props.pin&&<MenuItem icon={<Pin/>} label="Fijar mensaje para mí" onClick={()=>void run('message.pin',{id:message.id}).then(done=>{if(done){refreshPinned();setDialog(undefined);}})}/>}
       {props&&deleteItems(message,props)}
       {selectItem(message)}
     </div></>});return;
   }
   const owner=state.selfId,topic=state.topic?.id;
   const props=await run<Properties>('message.properties',{id:message.id});
   if(!props||snapshot().selfId!==owner||snapshot().active!==message.chatId||snapshot().topic?.id!==topic)return;
   const act=(method:string,params:Record<string,unknown>={})=>{void run(method,{id:message.id,...params});setDialog(undefined);};
   setDialog({title:'Opciones del mensaje',body:<>
     {reactionBar(props,act)}
     <div className="action-list">
       {props.reply&&<MenuItem icon={<Reply/>} label="Responder" onClick={()=>{chooseReply(message,active?.type!=='secret'?selectionQuote(message.text,window.getSelection()):undefined);window.getSelection()?.removeAllRanges();setDialog(undefined);field.current?.focus();}}/>}
       {message.thread?.canOpen&&<MenuItem icon={<MessageCircle/>} label={message.thread.comments>1?`${message.thread.comments} comentarios`:'Ver comentarios'} onClick={()=>{setDialog(undefined);setThread(message);}}/>}
       {props.copy&&<MenuItem icon={<Copy/>} label="Copiar texto" onClick={()=>act('message.copy')}/>}
       <MenuItem icon={<Zap/>} label="Respuestas rápidas" onClick={()=>setDialog({title:'Respuestas rápidas',body:<QuickReplySend run={run} done={()=>{setDialog(undefined);field.current?.focus();}}/>})}/>
       {forwardItem(message,props)}
       {editEntries(props)}
       {message.checklist&&message.checklist.canAdd&&<MenuItem icon={<ListChecks/>} label="Añadir tareas a la lista" onClick={()=>setDialog({title:'Añadir tareas a la lista',body:<ChecklistComposer adding initial={message.checklist} action="Añadir a la lista" close={()=>setDialog(undefined)} send={async draft=>{const done=await run<boolean>('checklist.add',{id:message.id,tasks:draft.tasks});if(done)setToast('Tareas añadidas a la lista.');return done;}}/>})}/>}
       {message.checklist&&props.editChecklist&&<MenuItem icon={<Pencil/>} label="Editar lista de tareas" onClick={()=>setDialog({title:'Editar lista de tareas',body:<ChecklistComposer initial={message.checklist} action="Guardar en Telegram" close={()=>setDialog(undefined)} send={async draft=>{const saved=await run<boolean>('checklist.edit',{id:message.id,title:draft.title,tasks:draft.tasks,othersCanAdd:draft.othersCanAdd,othersCanDone:draft.othersCanDone});if(saved)setToast('Lista de tareas actualizada.');return saved;}}/>})}/>}
       {message.albumId&&<MenuItem icon={<Image/>} label="Editar textos del álbum" onClick={()=>openAlbumCaptions(message)}/>}
       {props.pin&&<MenuItem icon={<Pin/>} label="Fijar mensaje para mí" onClick={()=>void run('message.pin',{id:message.id}).then(done=>{if(done){refreshPinned();setDialog(undefined);}})}/>}
       {props.transcribe&&<MenuItem icon={<Mic/>} label="Transcribir" onClick={()=>activateMessageLanguage(message,'transcribe')}/>}
       {props.canBePaid&&message.paidMedia?.locked&&<MenuItem icon={<LockKeyhole/>} label={`Desbloquear por ${message.paidMedia.starCount} ⭐`} onClick={()=>{setDialog(undefined);startStarsPayment(message);}}/>}
       <TranslateMessageOption message={message} allowed={active?.type!=='secret'} translate={()=>activateMessageLanguage(message,'translate')}/>
       {message.outgoing&&active?.type==='private'&&<MenuItem icon={<CheckCheck/>} label="Hora de lectura" onClick={()=>void showReadReceipts(message)}/>}
       {canShowMessageReaders(message.outgoing,active,false)&&<MenuItem icon={<CheckCheck/>} label="Lectores" onClick={()=>void showReadReceipts(message)}/>}
       {props.report&&<ReportAction id={message.id} message chatId={message.chatId} run={run}/>}
       {deleteItems(message,props)}
       {selectItem(message)}
     </div>
   </>});
 }
 function selectedMedia(item:CatalogItem){setDialog({title:'Enviar a esta conversación',body:<>{item.media&&<MediaView media={item.media} auto/>}{item.preview&&<img className="gif-preview" src={item.preview} alt=""/>}<p>{item.label} · {item.preview?'Se descargará desde WRGram y se enviará como GIF.':'Contenido real de Telegram.'}</p><button className="primary full" disabled={!state.canSend||state.sending} onClick={()=>void run<boolean>('send.catalog',{key:item.key,reply:replyId||'0'}).then(sent=>{if(sent){setDialog(undefined);setPicker(false);consumeReply();followLatest.current=true;}})}>Enviar {item.label}<Send size={18}/></button></>});}
 function previewAttachment(item:PickedAttachment,photo=false,kind=''){const gif=kind==='gif'||item.mime==='image/gif'||item.name.toLowerCase().endsWith('.gif');const owner=state.selfId,chat=state.active,topic=state.topic?.id||0;let sending=false,closed=false;const same=()=>snapshot().selfId===owner&&snapshot().active===chat&&(snapshot().topic?.id||0)===topic;const discard=()=>void request('attachment.discard',{token:item.token}).catch(()=>{});const send=async()=>{if(sending||closed)return;if(!same()||!snapshot().canSend){setToast('La cuenta, conversación o permisos cambiaron. Vuelve a elegir el adjunto.');return;}sending=true;try{const sent=await run<boolean>('send.attachment',{token:item.token,reply:replyId||'0',silent});if(sent&&!closed){setDialog(undefined);if(same()){consumeReply();followLatest.current=true;}}}finally{sending=false;if(closed)discard();}};setDialog({title:gif?'Enviar GIF':photo?'Enviar foto':'Enviar archivo',body:<><div className="attachment-preview">{item.thumbnail?<img className="attachment-confirm-photo" src={item.thumbnail} alt="Foto seleccionada"/>:photo?<Camera size={36}/>:<FileText size={36}/>}<h3>{item.name}</h3><span>{bytes(item.size)}</span></div><p>{gif?'Telegram lo guarda como animación y lo reproduce dentro de la burbuja, no como un archivo que hay que abrir. ':''}Se envía solo al confirmar{silent?', sin notificación':''}. Límite: {state.wallet?.premium?'4 GB':'2 GB'}.</p><button className="primary full" disabled={state.sending} onClick={()=>void send()}>Enviar {gif?'GIF':photo?'foto':'archivo'}<Send size={18}/></button></>,onClose:()=>{closed=true;if(!sending)discard();}});} function attach(method:'attachment.pick'|'attachment.camera'='attachment.pick',kind=''){const owner=state.selfId,chat=state.active,topic=state.topic?.id||0;void run<PickedAttachment>(method,kind?{kind}:{}).then(item=>{if(!item)return;if(snapshot().selfId!==owner||snapshot().active!==chat||(snapshot().topic?.id||0)!==topic){void request('attachment.discard',{token:item.token}).catch(()=>{});return;}previewAttachment(item,method==='attachment.camera'||kind==='photo',kind);});}
 function replaceMessageMedia(message:Message,props:Properties){const owner=state.selfId,chat=state.active,topic=state.topic?.id||0;void run<PickedAttachment>('attachment.pick',{}).then(item=>{if(!item)return;const same=()=>snapshot().selfId===owner&&snapshot().active===chat&&(snapshot().topic?.id||0)===topic;const discard=()=>void request('attachment.discard',{token:item.token}).catch(()=>{});if(!same()){discard();return;}let saving=false;setDialog({title:'Cambiar el archivo del mensaje',body:<><div className="attachment-preview">{item.thumbnail?<img className="attachment-confirm-photo" src={item.thumbnail} alt="Foto seleccionada"/>:<FileText size={36}/>}<h3>{item.name}</h3><span>{bytes(item.size)}</span></div><p>{props.caption?`Se conservará el texto «${props.caption}».`:'El mensaje no tiene texto que conservar.'} El archivo se sustituye solo al confirmar; si el mensaje está en un álbum, Telegram no deja cambiarlo por otro tipo que no sea foto o vídeo. Límite: {state.wallet?.premium?'4 GB':'2 GB'}.</p><button className="primary full" disabled={state.sending} onClick={()=>{saving=true;void run<boolean>('message.edit.media',{id:message.id,token:item.token}).then(saved=>{if(saved){setDialog(undefined);setToast('Archivo del mensaje sustituido.');}});}}>Cambiar el archivo<Send size={18}/></button></>,onClose:()=>{if(!saving)discard();}});});}
 function attachAlbum(){void run<{token:string;name:string;size:number}[]>('attachment.album').then(items=>{if(!items?.length)return;const discard=()=>items.forEach(item=>void run('attachment.discard',{token:item.token}));setDialog({title:`Enviar álbum de ${items.length} fotos`,body:<><div className="album-preview">{items.map(item=><div key={item.token}><Image size={22}/><span>{item.name}</span><small>{bytes(item.size)}</small></div>)}</div><p>Se enviarán como un solo álbum de Telegram{silent?', sin notificación':''}. Solo al confirmar.</p><button className="primary full" disabled={state.sending} onClick={()=>void run<boolean>('send.album',{tokens:items.map(item=>item.token),reply:replyId||'0',silent}).then(sent=>{if(sent){setDialog(undefined);consumeReply();followLatest.current=true;}})}>Enviar álbum<Send size={18}/></button></>,onClose:discard});});}
 function attachVideoNote(){void run<{token:string;name:string;size:number;duration:number;length:number}>('attachment.videoNote').then(item=>{if(!item)return;setDialog({title:'Enviar videomensaje',body:<><div className="attachment-preview"><Camera size={36}/><h3>Videomensaje</h3><span>{item.duration} s · {item.length} px · {bytes(item.size)}</span></div><p>Telegram lo muestra en burbuja circular y recorta al centro si el vídeo no es cuadrado. Máximo 60 s y 640 px por lado. Solo se envía al confirmar.</p><button className="primary full" onClick={()=>void run<boolean>('send.attachment',{token:item.token,reply:replyId||'0',silent}).then(sent=>sent&&setDialog(undefined))}>Enviar videomensaje<Send size={18}/></button></>,onClose:()=>void run('attachment.discard',{token:item.token})});});}
 function recordVideoNote(){void run<{token:string;name:string;size:number;duration:number;length:number}>('attachment.videoNote.record').then(item=>{if(!item)return;setDialog({title:'Enviar videomensaje',body:<><div className="attachment-preview"><Camera size={36}/><h3>Videomensaje grabado</h3><span>{item.duration} s · {item.length} px · {bytes(item.size)}</span></div><p>Grabado con la cámara del dispositivo. Telegram lo muestra en burbuja circular. Solo se envía al confirmar.</p><button className="primary full" onClick={()=>void run<boolean>('send.attachment',{token:item.token,reply:replyId||'0',silent}).then(sent=>sent&&setDialog(undefined))}>Enviar videomensaje<Send size={18}/></button></>,onClose:()=>void run('attachment.discard',{token:item.token})});});}
  function changeProfilePhoto(){if(!web){void run<boolean>('account.photo.pick').then(saved=>saved&&openProfile());return;}void run<PickedAttachment>('attachment.pick',{kind:'photo'}).then(item=>{if(!item)return;const token=item.token;setDialog({title:'Cambiar foto de perfil',body:<><div className="attachment-preview"><Image size={36}/><h3>{item.name}</h3><span>{bytes(item.size)}</span></div><p>La foto se publica en tu perfil de Telegram. WRGram no guarda una copia en el servidor: se envía al publicar y se descarta de la cola de subida.</p><button className="primary full" disabled={state.sending} onClick={()=>void run<boolean>('account.photo.pick',{token}).then(saved=>saved&&setDialog(undefined))}>Publicar foto</button></>,onClose:()=>void run('attachment.discard',{token})});});}
  function changeChatPhoto(chat:Chat){if(!web){void run<boolean>('chat.photo.pick',{ id: chat.id });return;}void run<PickedAttachment>('attachment.pick',{kind:'photo'}).then(item=>{if(!item)return;const token=item.token;setDialog({title:'Cambiar foto de la comunidad',body:<><div className="attachment-preview"><Image size={36}/><h3>{item.name}</h3><span>{bytes(item.size)}</span></div><p>La nueva foto la verán todas las personas del chat. Solo se publica al confirmar.</p><button className="primary full" disabled={state.sending} onClick={()=>void run<boolean>('chat.photo.pick',{id:chat.id,token}).then(saved=>saved&&setDialog(undefined))}>Establecer foto</button></>,onClose:()=>void run('attachment.discard',{token})});});}
function openPoll(){setDialog({title:'Crear encuesta',body:<PollComposer desktop={desktop} images={active!==undefined&&community(active)} pick={async()=>{const item=await run<PickedAttachment>('attachment.pick',{kind:'photo'});return item?.token??null;}} drop={token=>void request('attachment.discard',{token}).catch(()=>{})} close={()=>setDialog(undefined)} send={async draft=>{const sent=await run<boolean>('poll.send',{...draft,reply:replyId||'0',silent});if(sent){consumeReply();followLatest.current=true;}return sent;}}/>});}
 function openChecklist(){if(!state.canSend||state.sending)return;if(active?.type==='secret'){setToast('Los chats secretos no admiten listas de tareas.');return;}if(active?.type==='channel'){setToast('Los canales no admiten listas de tareas.');return;}setDialog({title:'Crear lista de tareas',body:<ChecklistComposer close={()=>setDialog(undefined)} send={async draft=>{const sent=await run<boolean>('checklist.send',{title:draft.title,tasks:draft.tasks,othersCanAdd:draft.othersCanAdd,othersCanDone:draft.othersCanDone,reply:replyId||'0',silent});if(sent){consumeReply();followLatest.current=true;}return sent;}}/>});}
 function openShareContact(){setDialog({title:'Compartir contacto',body:<ShareContactPicker run={run} close={()=>setDialog(undefined)} pick={contact=>setDialog({title:'Compartir contacto',body:<><p>Se compartirá “{contact.name}” con su número de teléfono en esta conversación{silent?', sin notificación':''}.</p><div className="modal-actions"><button className="secondary" onClick={()=>setDialog(undefined)}>Cancelar</button><button className="primary" disabled={state.sending} onClick={()=>void run<boolean>('share.contact',{id:contact.id,reply:replyId||'0',silent}).then(sent=>{if(sent){setDialog(undefined);consumeReply();setToast('Contacto compartido.');}})}>Compartir contacto</button></div></>})}/>});}
 function shareLocationNow(){setDialog({title:'Compartir ubicación',body:<><p>{web?'El navegador pedirá permiso para leer tu ubicación y solo viajan las coordenadas del fijado. No se comparte en segundo plano.':'Android pedirá permiso y mostrará una confirmación con la ubicación reciente antes de enviarla. No se comparte en segundo plano.'}</p><div className="modal-actions"><button className="secondary" onClick={()=>setDialog(undefined)}>Cancelar</button><button className="primary" onClick={()=>void run<boolean>('share.location',{reply:replyId||'0',silent}).then(sent=>{setDialog(undefined);if(sent){consumeReply();setToast('Ubicación enviada.');}})}>Continuar</button></div></>});} function openLiveLocation(){setDialog({title:'Ubicación en directo',body:<><p>{web?'Elige cuánto tiempo se va a compartir tu ubicación. El navegador pedirá permiso y leerá un fijado fresco al empezar; se corta al cerrar la página.':'Elige cuánto tiempo se va a compartir tu ubicación. Android pedirá permiso y mostrará una confirmación con la ubicación reciente antes de enviarla; la renueva mientras la app esté abierta.'}</p><div className="action-list">{LIVE_DURATIONS.map(item=><button className="menu-item" key={item.period} onClick={()=>startLiveLocation(item.period)}><MapPin/><span>{item.label}</span></button>)}</div></>});} function startLiveLocation(period:number){setDialog(undefined);void run<LiveStart>('location.live.start',{period,reply:replyId||'0',silent}).then(started=>{if(!started)return;consumeReply();setToast('Ubicación en directo compartida.');});}
 function recordVoice(){if(!state.canSend||state.sending||recording)return;void run<boolean>('voice.start').then(started=>{if(started)setRecording(true);});}
 function setDefaultSilent(chat:Chat,value:boolean){void run<boolean>('chat.defaultSilent',{id:chat.id,value}).then(saved=>{if(!saved)return;setToast(value?'Los mensajes de esta conversación salen sin notificación por defecto.':'Los mensajes de esta conversación vuelven a avisar por defecto.');});}
 function openAttachments(){setDialog({title:'Adjuntar a la conversación',className:'attachment-modal',body:<AttachmentPanel desktop={desktop} close={()=>setDialog(undefined)} camera={()=>{setDialog(undefined);attach('attachment.camera');}} picker={()=>{setDialog(undefined);attach();}} prepared={item=>previewAttachment(item,true)}><ChatOptionSection id="files" title="Fotos y archivos" description="Documentos, GIF y álbumes" icon={<FileText/>}><MenuItem icon={<FileText/>} label="Archivo o foto" onClick={()=>{setDialog(undefined);attach();}}/><MenuItem icon={<Film/>} label="GIF del dispositivo" onClick={()=>{setDialog(undefined);attach('attachment.pick','gif');}}/><MenuItem icon={<Image/>} label="Álbum de fotos (2–10)" onClick={()=>{setDialog(undefined);attachAlbum();}}/>{!desktop&&active?.type==='channel'&&<MenuItem icon={<LockKeyhole/>} label="Publicar contenido de pago" onClick={()=>{setDialog(undefined);openPaidMedia();}}/>}</ChatOptionSection><ChatOptionSection id="record" title="Grabar" description="Voz, cámara y videomensajes" icon={<Mic/>}>{!desktop&&<><MenuItem icon={<Camera/>} label="Tomar foto" onClick={()=>{setDialog(undefined);attach('attachment.camera');}}/><MenuItem icon={<Mic/>} label="Nota de voz" onClick={()=>{setDialog(undefined);recordVoice();}}/><MenuItem icon={<Camera/>} label="Grabar videomensaje" onClick={()=>{setDialog(undefined);recordVideoNote();}}/><MenuItem icon={<Camera/>} label="Videomensaje desde archivo" onClick={()=>{setDialog(undefined);attachVideoNote();}}/></>}</ChatOptionSection><ChatOptionSection id="share" title="Compartir" description="Contactos y ubicación" icon={<UserRound/>}><MenuItem icon={<UserRound/>} label="Compartir contacto" onClick={()=>{setDialog(undefined);openShareContact();}}/>{!desktop&&<MenuItem icon={<MapPin/>} label="Compartir ubicación" onClick={()=>{setDialog(undefined);shareLocationNow();}}/>}{!desktop&&<MenuItem icon={<Radio/>} label="Ubicación en directo" onClick={()=>{setDialog(undefined);openLiveLocation();}}/>}</ChatOptionSection><ChatOptionSection id="organize" title="Organizar" description="Encuestas y listas de tareas" icon={<ListChecks/>}><MenuItem icon={<ListChecks/>} label="Crear encuesta" onClick={()=>{setDialog(undefined);openPoll();}}/>{!desktop&&<MenuItem icon={<ListChecks/>} label="Crear lista de tareas" onClick={()=>{setDialog(undefined);openChecklist();}}/>}</ChatOptionSection><ChatOptionSection id="send" title="Texto y envío" description="Formato, silencio y programación" icon={<Clock/>}><MenuItem icon={<ALargeSmall/>} label={format?'Ocultar formato del texto':'Formato del texto'} onClick={()=>{setDialog(undefined);setFormat(!format);}}/><MenuItem icon={silent?<BellOff/>:<Bell/>} label={silent?'Desactivar envío silencioso':'Enviar sin notificación'} onClick={()=>{setDialog(undefined);setSilent(!silent);}}/><MenuItem icon={active?.defaultSilent?<BellOff/>:<Bell/>} label={active?.defaultSilent?'Quitar el silencio por defecto':'Enviar sin notificación por defecto'} onClick={()=>{if(!active||!state.canSend){setDialog(undefined);return;}setDefaultSilent(active,!active.defaultSilent);}}/><MenuItem icon={<Clock/>} label="Programar mensaje" onClick={()=>{setDialog(undefined);openSchedule();}}/></ChatOptionSection></AttachmentPanel>});}
 function toggleFormat(type:TextEntityType){const area=field.current;if(!area)return;const {start,end}=area.selection();const entities=toggleMark(draft,draftEntities,type,start,end);if(entities.length>MAX_ENTITIES){setToast('Telegram admite hasta 100 elementos de formato por mensaje.');return;}applyDraft(draft,entities,Math.min(start,end),Math.max(start,end));}
 function pickLink(){const area=field.current;if(!area)return;const {start,end}=area.selection();if(activeMarks(draftEntities,start,end).has('link')){applyDraft(draft,removeLink(draftEntities,start,end),start,end);return;}const label=draft.slice(start,end)||'texto';setDialog({title:'Insertar enlace',body:<TextEntry label="Dirección web o enlace de Telegram" placeholder="https://" maximum={2048} action="Insertar enlace" submit={raw=>{const url=raw.trim();if(!/^(https?:\/\/|tg:\/\/)/i.test(url)){setToast('Usa un enlace https://, http:// o tg://.');return;}const value=draft.slice(0,start)+label+draft.slice(end);const entities=setLink(value,draftEntities,start,start+label.length,url);if(entities.length>MAX_ENTITIES){setToast('Telegram admite hasta 100 elementos de formato por mensaje.');return;}setDialog(undefined);area.focus();applyDraft(value,entities,start,start+label.length);}}/>});}
  const inboxChats=useMemo(()=>state.chats.filter(chat=>chat.inList!==false),[state.chats]);
  const tabs=useMemo(()=>arrangeTabs(state.folders,tabPrefs?.owner===state.selfId?tabPrefs.tabs:[]),[state.folders,tabPrefs,state.selfId]);
  const visibleFilter=visibleTabId(filter,tabs);
  const archived=visibleFilter==='archive';
  const visibleTabs=useMemo(()=>{
    const items=tabs.filter(tab=>!tab.hidden);
    if(archived)items.push({id:'archive',name:'Archivados',icon:'archive'});
    return items;
  },[tabs,archived]);
  const rules=tabs.find(tab=>tab.id===visibleFilter)?.rules;
  const source=tabSource(visibleFilter,tabs,state.folders);
  const nativeList=useRef<{owner:string;source:string}>(undefined);
  const [listFailure,setListFailure]=useState<{owner:string;source:string}>();
  const [listRetry,setListRetry]=useState(0);
  const listReady=state.chatList===undefined||state.chatList===source;
  const listFailed=!listReady&&listFailure?.owner===state.selfId&&listFailure.source===source;
  useEffect(()=>{
    if(filter!==visibleFilter)setFilter(visibleFilter);
    if(!state.ready)return;
    if(nativeList.current?.owner!==state.selfId)nativeList.current={owner:state.selfId,source:state.chatList??'main'};
    if(nativeList.current.source===source)return;
    setListFailure(undefined);
    const selection={owner:state.selfId,source},previous=nativeList.current;
    nativeList.current=selection;
    void request('chats.list',{list:source}).catch(error=>{
      if(nativeList.current===selection){
        nativeList.current=previous;
        setListFailure(selection);
        report(error);
      }
    });
  },[filter,visibleFilter,source,state.ready,state.selfId,state.chatList,listRetry]);
  const chats=useMemo(()=>listReady?filterChats(rules?inboxChats.filter(chat=>matchesTab(chat,rules)):inboxChats,
    rules?(source==='main'?'all':source):visibleFilter,query,alphabetic):[],[inboxChats,rules,source,visibleFilter,query,alphabetic,listReady]);
  const unreadChats=useMemo(()=>inboxChats.filter(chat=>chat.unread>0||chat.marked).length,[inboxChats]);
  const displayed=found??state.messages;
  const initialHistoryLoading=!displayed.length&&!search&&(state.history.loading||state.history.initialRetry);
  const anchor=search||unreadCount===0?0:firstUnreadId({messages:displayed,anchor:state.history.anchor,readInbox:readFloor,unread:unreadCount});
  const isNew=(message:Message)=>anchor>0&&isNewMessage(message,anchor,readFloor);
  const newDivider=dividerIndex(displayed,anchor);
  const albumSizes=useMemo(()=>{
    const sizes=new Map<string,number>();
    for(const item of displayed)if(item.albumId)sizes.set(item.albumId,(sizes.get(item.albumId)||0)+1);
    return sizes;
  },[displayed]);
  const historyDays=useMemo(()=>displayed.map(message=>message.date>0?dayKey(new Date(message.date*1000)):''),[displayed]);
  const rowHeight=Math.max(state.appearance.compact?(android?70:62):(android?84:72),Math.ceil((theme.style?.fontSize??state.appearance.font)*2.6+15));
  if(native&&!state.access.checked)return <div className="startup-page">
    <div className="startup-loading">
      <Brand/>
      {state.startupError
        ? <><p role="alert">{state.startupError}</p><button type="button" className="primary" onClick={()=>void refreshInitialState()}>Reintentar</button></>
        : <p role="status">Iniciando WRGram…</p>}
    </div>
  </div>;
  if(web&&!state.ready)return <div data-platform="web" className="web-login-page"><WebAuth state={state} run={run}/>{toast&&<div className="toast" role="status">{toast}</div>}</div>;
  return <div data-platform={state.platform} className={`workspace ${mobileChat?'mobile-conversation':''} ${state.appearance.compact?'compact':''} ${state.appearance.navigation==='side'?'nav-side':''}`}>
  {web&&<WebUploadProgress/>}{!native&&<div className="preview-banner">{import.meta.env.DEV&&location.search.includes('preview')?'Vista de diseño · datos sintéticos · sin cuenta conectada':'Vista de interfaz · conecta tu cuenta desde Android'}<ShieldCheck size={13}/></div>}{native&&state.platform!=='web'&&(state.update?.starting||state.update?.downloading||state.update?.downloaded)&&<button type="button" className="update-status-banner" onClick={()=>setShowUpdate(true)}>{state.update.downloaded?'Actualización descargada · Instalar':state.update.downloading?'Descargando actualización de Google Play…':'Conectando con Google Play…'}<ArrowRight size={16}/></button>}
  <nav className="rail" aria-label={t('Navegación principal')}><Brand/><div className="rail-main"><IconButton active={page==='chats'} label="Mensajes" onClick={()=>navigate('chats')}><MessageCircle/></IconButton><IconButton label="Mensajes guardados" onClick={openSaved}><Bookmark/></IconButton>{!desktop&&<IconButton active={page==='plugins'} label="Complementos" onClick={()=>navigate('plugins')}><Puzzle/></IconButton>}{!desktop&&<IconButton active={page==='assistant'} label="WR IA" onClick={()=>navigate('assistant')}><Sparkles/></IconButton>}</div><div className="rail-bottom"><IconButton label="Día / Noche" onClick={()=>void run('appearance',{theme:theme.scheme==='dark'?'day':'night',auto:false})}>{theme.scheme==='dark'?<Sun/>:<Moon/>}</IconButton><button type="button" className="profile-initial profile-menu-trigger" disabled={!state.ready} aria-label="Abrir menú de usuario" onClick={openUserMenu}>{state.name[0]||'W'}</button></div></nav>
 {page==='chats'&&!captureReady?loadingPanel:page==='chats'?<><aside className="conversation-list" onTouchStart={listSwipeStart} onTouchMove={event=>{if(event.touches.length!==1)listSwipe.current=undefined;}} onTouchCancel={()=>{listSwipe.current=undefined;}} onTouchEnd={listSwipeEnd}><header className="list-header"><div><h1 className="inbox-brand"><Brand/>WRGram</h1><span className="connection"><i className={state.online?'online':''}/>{state.ready?(state.online?'Conectado':state.connection):'Tu espacio, conectado'}</span></div><div className="inbox-actions">{android&&<button type="button" className="android-profile-trigger" aria-label="Abrir menú de usuario" disabled={!state.ready} onClick={openUserMenu}>{state.profilePhoto?<MediaView media={state.profilePhoto} auto eager passive/>:(state.name[0]||'W')}</button>}<IconButton label="Mensajes guardados" disabled={!state.ready} onClick={openSaved}><Bookmark/></IconButton><IconButton label={filter==='archive'?'Volver a todos los chats':'Ver archivados'} disabled={!state.ready} active={filter==='archive'} onClick={()=>{setQuery('');chooseFilter(filter==='archive'?'all':'archive');}}><Archive/></IconButton><IconButton label="Más opciones" active={menu} onClick={()=>setMenu(!menu)}><MoreHorizontal/></IconButton></div></header>
  {menu&&<div className="list-menu popover">{!desktop&&<MenuItem icon={<Plus/>} label="Nueva conversación o canal" onClick={()=>{newChat();setMenu(false);}}/>}{!desktop&&<MenuItem icon={<LockKeyhole/>} label="Nuevo chat secreto" onClick={()=>{newChat(true);setMenu(false);}}/>}<MenuItem icon={<Bookmark/>} label="Mensajes guardados" onClick={()=>{openSaved();setMenu(false);}}/><MenuItem icon={<Rss/>} label="Feed de canales" onClick={()=>{setMenu(false);setDialog({title:'Feed de canales',body:<ChannelFeed key={state.selfId} owner={state.selfId} run={run} open={entry=>{setDialog(undefined);void openSearchResult({id:entry.messageId,chatId:entry.chatId});}}/>});}}/><MenuItem icon={<Archive/>} label="Archivados" onClick={()=>chooseFilter('archive')}/><MenuItem icon={<SlidersHorizontal/>} label="Administrar pestañas" onClick={manageInboxTabs}/><MenuItem icon={<RefreshCw/>} label="Actualizar" onClick={()=>{void run('retry');setMenu(false);}}/><MenuItem icon={<ChevronDown/>} label={alphabetic?'Ordenar por actividad':'Ordenar A–Z'} onClick={()=>{setAlphabetic(!alphabetic);setMenu(false);}}/></div>}
   <div className="inbox-search"><label className="chat-search"><Search size={18}/><input aria-label={t('Buscar chats')} placeholder={t('Buscar chats')} value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing&&state.ready&&query.trim().length>=2){event.preventDefault();setQuickChats(true);}}}/></label>{query&&<IconButton label="Limpiar filtro" onClick={()=>setQuery('')}><X size={15}/></IconButton>}<IconButton className="inbox-shortcut" label={query.trim()?"Buscar en Telegram":"Abrir acceso rápido (Ctrl o Cmd + K)"} disabled={!state.ready} onClick={()=>setQuickChats(true)}><Zap/></IconButton></div>
   {android&&!archived&&!query&&<AndroidStoryRail chats={inboxChats} open={openStories} t={t}/>}
   <InboxTabBar tabs={visibleTabs} active={visibleFilter} unread={archived?0:unreadChats} choose={chooseFromBar} manage={manageInboxTabs}/>
   {android&&state.ready&&<AndroidInboxShortcuts archived={archived} saved={openSaved} archive={()=>{setQuery('');chooseFilter(archived?'all':'archive');}} t={t}/>}
   <InboxPane animate={!android} owner={state.selfId} tab={visibleFilter} index={visibleTabs.findIndex(tab=>tab.id===visibleFilter)} waiting={!listReady}>
     {!listReady?<InboxLoading failed={listFailed} retry={()=>setListRetry(value=>value+1)}/>
       :chats.length>0?<VirtualChats chats={chats} active={state.active}
         resetKey={state.selfId+'|'+visibleFilter+'|'+query+'|'+alphabetic} rowHeight={rowHeight} select={openFromList} menu={chatMenu}/>
       :<InboxEmpty busy={state.chatsBusy} query={query} archived={archived}
         search={state.ready&&query.trim().length>=2?()=>setQuickChats(true):undefined}/>}
   </InboxPane>
   {state.ready&&listReady&&<InboxFooter count={chats.length} busy={state.chatsBusy} end={state.chatsEnd===true} more={()=>void run('chats.more')} create={desktop?undefined:newChat}/>}</aside>
  <main className="chat-main" data-chat-wallpaper={wallpaper.url?'media':wallpaper.pattern} style={chatTheme?{...paletteCssVars(chatTheme.palette),...(chatTheme.style?styleCssVars(chatTheme.style):{})} as CSSProperties:undefined}>{wallpaper.url&&(desktop||mobileChat)&&<div className="chat-wallpaper" aria-hidden="true">{wallpaper.kind==='video'?<WallpaperVideo url={wallpaper.url}/>:<img src={wallpaper.url} alt=""/>}</div>}{!state.ready?<Auth state={state} run={run}/>:active?<><header className="chat-header"><IconButton label={state.topic?.id?"Volver a temas":"Volver a mensajes"} onClick={()=>{if(state.topic?.id){void run('forum.close');return;}setMobileChat(false);void run('chat.close');}}><ArrowLeft/></IconButton><button className="chat-person" aria-label={`Ver perfil de ${active.title}`} onClick={()=>showPeerProfile(active)}><Avatar chat={active}/><span><strong>{active.type==='secret'&&<LockKeyhole size={14}/>} {active.title}<PremiumMark premium={active.premium} status={active.emojiStatus}/></strong><small>{state.typing||(active.bot?'bot':active.type==='channel'?'Canal de Telegram':active.type==='secret'?`Secreto E2EE · ${active.secretState==='ready'?'listo':active.secretState==='closed'?'cerrado':'esperando'}`:active.type==='group'?(active.isForum?'Foro de Telegram':'Grupo de Telegram'):'Conversación privada')}</small></span></button><div className="chat-header-actions">{!desktop&&previousChatId&&<IconButton className="chat-secondary-action" label="Volver al chat anterior" onClick={()=>void run('chat.open',{id:previousChatId})}><Undo2 size={18}/></IconButton>}{active.id===(desktop?'u'+state.selfId:state.selfId)&&<IconButton className="chat-secondary-action" label="Ver Guardados por origen" onClick={openSaved}><Bookmark/></IconButton>}{active.type!=='secret'&&<IconButton className="chat-secondary-action" label="Multimedia compartida" onClick={()=>openGallery(active)}><Image/></IconButton>}{!active.isForum&&active.type!=='secret'&&<IconButton className="chat-secondary-action" label="Ir a una fecha" onClick={()=>openHistoryDate(active)}><CalendarDays/></IconButton>}{<IconButton label="Buscar mensajes" active={search} onClick={()=>setSearch(!search)}><Search/></IconButton>}{!desktop&&<IconButton className="chat-info-button" label="Información del chat" onClick={()=>showPeerProfile(active)}><Info/></IconButton>}<IconButton label="Opciones del chat" onClick={()=>chatMenu(active)}><MoreHorizontal/></IconButton></div></header>
  {(web||android)&&active.type==='private'&&!active.bot&&active.id!==state.selfId&&<div className="web-call-chat-actions" role="toolbar" aria-label="Llamar al contacto"><button type="button" onClick={()=>void run('call.open',{id:active.id,video:false})}>Llamar por voz</button><button type="button" onClick={()=>void run('call.open',{id:active.id,video:true})}>Videollamada</button></div>}
  {active.notice&&<SafetyBar chat={active} open={()=>setSafety(active)}/>}
 {desktop&&state.topic?.id?<div className="topic-bar"><button type="button" className="topic-back" onClick={()=>void run('forum.close')}><X size={14}/>Todos los temas</button><strong><MessageCircle size={13}/>{state.topic.name}</strong>{state.topic.closed&&<small>Cerrado</small>}<button type="button" className="text-button" onClick={()=>openForumTopics(active)}>Cambiar tema</button></div>:null}
 {pinned&&!forumView&&<div className="pinned-bar"><Pin size={14}/><button type="button" className="pinned-jump" onClick={()=>void openSearchResult(pinned)}><strong>Mensaje fijado</strong><span>{pinned.text||'Contenido multimedia'}</span></button>{!desktop&&<IconButton label="Ver todos los mensajes fijados" onClick={openPinned}><ListChecks size={14}/></IconButton>}<IconButton label="Desfijar mensaje" onClick={()=>void run('message.pin',{id:pinned.id,value:false}).then(done=>{if(done)refreshPinned();})}><X size={14}/></IconButton></div>}
 {search&&<div className="message-search"><Search size={18}/><input autoFocus aria-label="Buscar mensajes en Telegram" placeholder={searchMode==='global'?'Buscar en todo Telegram':'Buscar en este chat'} value={searchQuery} maxLength={100} onChange={event=>setSearchQuery(event.target.value)}/><button type="button" className={`search-scope ${searchMode==='global'?'active':''}`} aria-pressed={searchMode==='global'} onClick={()=>{setSearchMode(searchMode==='global'?'chat':'global');if(searchFilter==='mentions')setSearchFilter('');if(searchMode==='chat'){setSearchSender('');setSince('');setUntilDay('');}}}>{searchMode==='global'?'Todo Telegram':'Este chat'}</button><div className="search-filters" role="toolbar" aria-label="Filtros de búsqueda">{SEARCH_FILTERS.filter(([key])=>searchMode!=='global'||key!=='mentions').map(([key,label])=><button key={key||'all'} type="button" className={`search-filter ${searchFilter===key?'active':''}`} aria-pressed={searchFilter===key} onClick={()=>{setSearchFilter(searchFilter===key?'':key);setFound(undefined);setGlobalFound([]);setGlobalOffset('');}}>{label}</button>)}<button type="button" className="search-filter search-filter-save" title="Guardar búsqueda actual" aria-label="Guardar búsqueda actual" disabled={!searchQuery.trim()&&searchFilter===''||searchBusy} onClick={saveCurrentSearch}><BookmarkPlus size={14}/>Guardar</button></div>{searchBusy?<LoaderCircle size={18} className="spin"/>:<small>{searchMode==='global'&&(searchQuery.trim().length>=2||searchFilter)?`${globalFound.length}${globalOffset?'+':''}${globalTotal>0?` de ~${globalTotal}`:''} resultados`:found?`${found.length} resultados${searchHasMore?'+':''}`:''}</small>}<IconButton label="Cerrar búsqueda" onClick={()=>{setSearch(false);setFound(undefined);setGlobalFound([]);}}><X size={18}/></IconButton></div>}{search&&searchMode==='chat'&&<div className="search-who" role="toolbar" aria-label="Filtrar la búsqueda por autor y fechas"><span className="search-who-label">De</span><button type="button" className={searchSender===''?'search-author active':'search-author'} aria-pressed={searchSender===''} onClick={()=>setSearchSender('')}>Todos</button>{searchAuthors.map(chip=><button type="button" key={chip.id} className={searchSender===chip.id?'search-author active':'search-author'} aria-pressed={searchSender===chip.id} onClick={()=>setSearchSender(searchSender===chip.id?'':chip.id)}>{chip.label}</button>)}{active?.type==='channel'&&<button type="button" className={searchSender===CHAT_SENDER?'search-author active':'search-author'} aria-pressed={searchSender===CHAT_SENDER} onClick={()=>setSearchSender(searchSender===CHAT_SENDER?'':CHAT_SENDER)}>Publicaciones del canal</button>}<label className="search-date"><span>Desde</span><input type="date" aria-label="Buscar mensajes desde esta fecha" value={since} onChange={event=>setSince(event.target.value)}/></label><label className="search-date"><span>Hasta</span><input type="date" aria-label="Buscar mensajes hasta esta fecha" value={untilDay} onChange={event=>setUntilDay(event.target.value)}/></label>{(searchSender!==''||since!==''||untilDay!=='')&&<button type="button" className="search-author clear" onClick={()=>{setSearchSender('');setSince('');setUntilDay('');}}>Quitar autor y fechas</button>}</div>}{search&&searchMode==='chat'&&(searchBand.notice!==''||searchProblem!==null)&&<p className="inline-warning search-band-warning"><Info size={14}/><span>{searchBand.notice||searchProblem}</span></p>}{search&&searchMode==='chat'&&searchProblem===null&&searchBand.notice===''&&(searchSender!==''||searchBand.from!==0||searchBand.to!==0)&&<p className="settings-note">Filtro de Telegram: {bandNotice(searchSender,searchBand.from,searchBand.to,active,searchAuthors)}.</p>}{search&&savedFilters.length>0&&<div className="saved-filters" role="toolbar" aria-label="Filtros de búsqueda guardados">{savedFilters.map(item=><span key={item.id} className="saved-filter-chip"><button type="button" onClick={()=>void applySavedFilter(item)}>{item.name}</button><button type="button" aria-label={'Quitar '+item.name} onClick={()=>void run<SavedFilter[]>('search.filters.delete',{id:item.id}).then(list=>{if(list)setSavedFilters(list);})}><X size={12}/></button></span>)}</div>}{state.error&&<div className="inline-warning"><Info size={16}/><span>{state.error}</span><button onClick={()=>void run('error.clear')}>Cerrar</button></div>}
 {!desktop&&active.isForum&&!search&&<ForumTopics key={state.selfId+'|'+active.id} chat={active} run={run} version={forumVersion} accountId={state.selfId} activeTopic={state.topic} manage={()=>openForumTopics(active)} create={()=>createForumTopic(active)}/>} {forumView&&!search?null:search&&searchMode==='global'&&(searchQuery.trim().length>=2||searchFilter)?<div className="global-results">{globalFound.map(message=><button type="button" className="global-result" key={`${message.chatId}:${message.id}`} onClick={()=>openSearchResult(message)}><span className="global-result-head"><strong>{message.chatTitle||'Conversación'}</strong><small>{time(message.date)}</small></span><span className="global-result-sender">{message.sender}</span><span className="global-result-text">{message.text||'Contenido multimedia'}</span></button>)}{!searchBusy&&globalFound.length===0&&<p className="settings-note">No encontramos mensajes con ese texto o filtro.</p>}{globalOffset&&<button className="secondary full" type="button" disabled={searchBusy} onClick={loadMoreGlobal}>{searchBusy?'Buscando…':'Cargar más resultados'}</button>}</div>:<div className={`message-history ${initialHistoryLoading?'initial-history-loading':''}`} ref={history} onWheel={event=>{if(event.deltaY<0)followLatest.current=false;}} onTouchMove={()=>{followLatest.current=false;}} onPointerDown={event=>{if(event.target===event.currentTarget)followLatest.current=false;}} onKeyDown={event=>{if(['ArrowUp','PageUp','Home'].includes(event.key))followLatest.current=false;}} onScroll={()=>{const view=history.current;if(view&&view.clientHeight>0){const pending=olderPending.current;if(pending?.scope===draftKey&&pending.height===view.scrollHeight)pending.top=view.scrollTop;const distance=view.scrollHeight-view.scrollTop-view.clientHeight;const atBottom=distance<=8;if(atBottom&&state.history.latest&&!unreadAnchor.current&&!jumpPending.current)followLatest.current=true;setJump(!atBottom);scheduleRead();if(view.scrollTop<80&&!followLatest.current)loadOlder();if(!search&&distance<8&&!state.history.latest&&!state.history.loading&&!jumpPending.current)void run('history.newer');}}}><div ref={historyContents}><div className="history-top"><button className="quiet-button" disabled={search||state.history.loading||state.history.end} onClick={loadOlder}>{state.history.loading?<><LoaderCircle size={14} className="spin"/> Actualizando…</>:state.history.end?t('Inicio del historial'):t('Cargar mensajes anteriores')}</button>{state.history.error&&<button className="history-error" onClick={()=>void run('history.refresh')}>{state.history.error} · Reintentar</button>}{found&&searchHasMore&&<button className="quiet-button" disabled={searchBusy} onClick={loadMoreChat}>{searchBusy?'Buscando…':'Más resultados de búsqueda'}</button>}</div>
    {displayed.map((message,i)=><Fragment key={message.id}>{historyDays[i]&&historyDays[i]!==historyDays[i-1]&&<div className="history-date" role="separator" aria-label={historyDate(message.date)}>{historyDate(message.date)}</div>}{i===newDivider&&<div className="new-messages-divider" role="separator" aria-label={t('Mensajes nuevos')}><span>{t('Mensajes nuevos')}</span></div>}{message.service?<ServiceMessage message={message} time={time(message.date)} highlighted={message.id===highlightId} menu={()=>void messageMenu(message)} jump={message.service.messageId?()=>openSearchResult({...message,id:message.service?.messageId||message.id}):undefined}/>:<div data-history-incoming={!message.outgoing&&message.status!=='pending'&&message.status!=='failed'?message.id:undefined} className={`message-row ${message.outgoing?'outgoing':''} ${i>0&&displayed[i-1].outgoing===message.outgoing&&displayed[i-1].sender===message.sender?'grouped':''} ${message.albumId&&(albumSizes.get(message.albumId)||0)>1?(i>0&&displayed[i-1].albumId===message.albumId?'same-album':'album-start'):''} ${selected.has(message.id)?'selected':''} ${message.id===highlightId?'highlight':''} ${isNew(message)?'is-new':''}`}>{selected.size>0&&message.status!=='pending'&&message.status!=='failed'&&<button className="message-select" aria-pressed={selected.has(message.id)} aria-label={selected.has(message.id)?'Quitar de la selección':'Seleccionar mensaje'} onClick={()=>toggleSelected(message)}>{selected.has(message.id)&&<Check size={13}/>}</button>}<article className="bubble" onContextMenu={e=>{e.preventDefault();swipe.current=undefined;void messageMenu(message);}} onTouchStart={bubbleSwipeStart} onTouchMove={event=>{if(event.touches.length!==1)swipe.current=undefined;}} onTouchCancel={()=>{swipe.current=undefined;}} onTouchEnd={event=>bubbleSwipeEnd(message,event)}><button className="message-more" aria-label="Opciones del mensaje" onClick={()=>void messageMenu(message)}><ChevronDown size={15}/></button>{!message.outgoing&&active.type==='group'&&<button type="button" className="sender-name sender-profile" onClick={()=>showPeerProfile(undefined,message)} aria-label={`Ver perfil de ${message.sender}`}>{message.senderPhoto&&<span className="sender-photo"><MediaView media={message.senderPhoto} auto eager passive/></span>}{message.sender}<PremiumMark premium={message.senderPremium} status={message.senderEmojiStatus} size={14}/></button>}{message.forward&&<ForwardOriginTag origin={message.forward} open={target=>void openOrigin(target)}/>}{message.reply&&<ReplyQuote author={message.replyAuthor} text={message.reply} group={active.type!=='private'} to={message.replyTo} quote={message.replyQuote} jump={target=>void openOrigin(target)}/>}<MessageContent key={state.selfId+':'+message.chatId+':'+message.id} allowTranslation={active.type!=='secret'} languageAction={languageAction?.account===state.selfId&&languageAction.chatId===message.chatId&&languageAction.id===message.id?languageAction:undefined} message={message} openStory={()=>showStory(active,0,message.id)} openLink={()=>openMessageLink(message)} openUrl={openUrl} openUser={openUser} openTag={openTag} openCommand={command=>sendCommand(message,command)} payStars={()=>startStarsPayment(message)} run={run}/>{message.thread?.canOpen&&<button type="button" className="thread-chip" onClick={()=>setThread(message)} title={t('Ver la conversación de este mensaje')}><MessageCircle size={12}/><span>{message.thread.comments===1?t('1 comentario'):`${message.thread.comments} ${t('comentarios')}`}</span></button>}{message.inlineKeyboard&&<BotKeyboard rows={message.inlineKeyboard} messageId={message.id} keyboard={false} chats={state.chats} chatsBusy={state.chatsBusy} run={run} openUrl={openUrl}/>}{message.reactions.length>0&&<div className="reactions">{message.reactions.map((reaction,index)=>{const chip=<>{reaction.kind==='custom'&&reaction.customEmojiId?<CustomEmoji id={reaction.customEmojiId} size={16}/>:reaction.emoji}<span>{reaction.count}</span></>;const key=`${reaction.kind||'emoji'}:${reaction.customEmojiId||reaction.emoji}:${index}`;const look=`${reaction.chosen?'chosen':''} ${reaction.kind==='paid'?'reaction-paid':''}`;return <button key={key} className={look} aria-label={reaction.kind==='paid'?`${reaction.count} Stars en reacciones de pago`:reaction.kind==='custom'?`Emoji personalizado, ${reaction.count} reacciones`:`${reaction.emoji}, ${reaction.count} reacciones`} title={reaction.kind==='paid'?'Reacción de pago en Telegram Stars':reaction.kind==='custom'?'Emoji personalizado de Telegram Premium':undefined} onClick={()=>{if(reaction.kind==='paid'){paidReaction(message);return;}if(reaction.kind==='custom')void run('message.react.custom',{id:message.id,emoji:reaction.customEmojiId,remove:reaction.chosen});else void run('message.react',{id:message.id,emoji:reaction.emoji,remove:reaction.chosen});}}>{chip}</button>;})}</div>}<span className="message-meta">{message.albumId&&(albumSizes.get(message.albumId)||0)>1&&(i===0||displayed[i-1].albumId!==message.albumId)&&<span className="album-badge" title="Álbum recibido"><Image size={11}/>Álbum · {albumSizes.get(message.albumId)}</span>}{message.scheduledAt?<span className="scheduled-badge" title={new Date(message.scheduledAt*1000).toLocaleString('es')}><Clock size={12}/>Programado</span>:message.edited&&'editado · '}{time(bubbleDate(message))}{message.status==='pending'?<LoaderCircle size={13} className="spin"/>:message.status==='read'?<CheckCheck size={15}/>:message.status==='sent'?<Check size={15}/>:message.status==='failed'?<span>Sin confirmar</span>:null}</span>{!desktop&&message.unsent&&<UnsentActions message={message} accountId={state.selfId}/>}</article></div>}</Fragment>)}
   {!search&&!state.history.latest&&<div className="history-top"><button type="button" className="quiet-button" disabled={state.history.loading} onClick={()=>void run('history.newer')}>Cargar mensajes siguientes</button></div>}
   {!found&&state.history.latest&&(state.sponsored||[]).slice(0,1).map(ad=><SponsoredCard key={`${ad.chatId}:${ad.id}`} ad={ad} openUrl={openUrl}/>)}{state.sponsoredError&&<div className="inline-warning" role="status"><span>{state.sponsoredError} Los mensajes del chat siguen disponibles.</span><button onClick={()=>void run('sponsored.retry')}>Reintentar</button></div>}
  {displayed.length===0&&!state.history.loading&&!initialHistoryLoading&&<div className="chat-empty"><LockKeyhole size={26}/><h3>Este espacio es tuyo</h3><p>{found?'No encontramos mensajes con ese texto.':'Escribe el primer mensaje o actualiza el historial.'}</p></div>}</div></div>}{initialHistoryLoading&&!forumView&&<ChatTransition/>}
    {!(forumView&&!search)&&<div className="compose-area">{(jump||!state.history.latest)&&<button className="jump-button" aria-label="Ir al último mensaje" onClick={jumpToLatest}><ArrowDown size={21}/></button>}{format&&<div className="format-toolbar" role="toolbar" aria-label="Formato del mensaje"><button type="button" title="Negrita" aria-pressed={formatMarks.has('bold')} onMouseDown={event=>event.preventDefault()} onClick={()=>toggleFormat('bold')}><strong>B</strong></button><button type="button" title="Cursiva" aria-pressed={formatMarks.has('italic')} onMouseDown={event=>event.preventDefault()} onClick={()=>toggleFormat('italic')}><Italic size={16}/></button><button type="button" title="Subrayado" aria-pressed={formatMarks.has('underline')} onMouseDown={event=>event.preventDefault()} onClick={()=>toggleFormat('underline')}><Underline size={16}/></button><button type="button" title="Tachado" aria-pressed={formatMarks.has('strikethrough')} onMouseDown={event=>event.preventDefault()} onClick={()=>toggleFormat('strikethrough')}><Strikethrough size={16}/></button><button type="button" title="Código" aria-pressed={formatMarks.has('code')} onMouseDown={event=>event.preventDefault()} onClick={()=>toggleFormat('code')}><Code size={16}/></button><button type="button" title="Cita" aria-pressed={formatMarks.has('blockquote')} onMouseDown={event=>event.preventDefault()} onClick={()=>toggleFormat('blockquote')}><Quote size={16}/></button><button type="button" title="Spoiler" aria-pressed={formatMarks.has('spoiler')} onMouseDown={event=>event.preventDefault()} onClick={()=>toggleFormat('spoiler')}><EyeOff size={16}/></button><button type="button" title="Enlace" aria-pressed={formatMarks.has('link')} onMouseDown={event=>event.preventDefault()} onClick={pickLink}><Link2 size={16}/></button></div>}{selected.size>0&&<div className="selection-bar" role="toolbar" aria-label="Acciones de mensajes seleccionados"><span><CheckCheck size={16}/>{selected.size} seleccionado{selected.size===1?'':'s'}</span><button type="button" onClick={()=>void selectionForward()}><Forward size={17}/>Reenviar</button><button type="button" onClick={()=>void selectionDelete()}><Trash2 size={17}/>Eliminar</button><IconButton label="Cancelar selección" onClick={()=>setSelected(new Set())}><X size={17}/></IconButton></div>}{state.botKeyboard&&<BotKeyboard rows={state.botKeyboard.rows} messageId={state.botKeyboard.messageId} keyboard chats={state.chats} chatsBusy={state.chatsBusy} run={run} openUrl={openUrl}/>}{replyId&&<div className="compose-reply"><Reply size={19}/><span><strong>{t(chipTitle(reply))}</strong>{reply&&<small dir="auto">{(replyQuote?.text??reply.text).slice(0,100)}</small>}{!reply&&<small>{t('El mensaje sigue citiado en Telegram; WRGram no inventa su texto.')}</small>}</span><IconButton label="Cancelar respuesta" onClick={()=>chooseReply(undefined)}><X size={17}/></IconButton></div>}
  {recording&&<VoiceRecorder run={run} replyId={replyId||'0'} silent={silent} autoStopped={state.voiceAutoStopped===true} done={()=>setRecording(false)}/>}{!desktop&&inlineMatch&&<div className="inline-hint"><span><Search size={12}/>Consulta inline a @{inlineMatch[1]}</span><button type="button" className="text-button" disabled={inlineBusy} onClick={()=>void searchInline(inlineMatch[1],inlineMatch[2])}>{inlineBusy?<LoaderCircle className="spin" size={14}/>:'Buscar resultados'}</button></div>}{canPublishAsBot&&<div className="sender-bar">{canPublishAsBot&&<button type="button" className="sender-chip" onClick={()=>openBotChat(active)}><Bot size={13}/><span>Publicar con un bot</span><ChevronDown size={13}/></button>}</div>}{botComposer.tools}<div className={`composer ${draft.trim()?'has-draft':'is-empty'}`}><ComposerIdentity chat={active} state={state} open={()=>openSenders(active)}/>{!desktop&&<IconButton label="Emojis, GIF y stickers" active={picker} onClick={()=>{if(!picker){botComposer.close();field.current?.blur();}setPicker(!picker);}}><Smile/></IconButton>}{botComposer.controls}<IconButton className="composer-format" label="Formato del texto" active={format} onClick={()=>setFormat(!format)}><ALargeSmall/></IconButton><RichComposer ref={field} label={t('Escribir mensaje')} disabled={!state.canSend} placeholder={state.canSend?(state.topic?.id?`Escribir en “${state.topic.name}”…`:active.isForum?t('Escribe en el tema general…'):t('Escribe un mensaje…')):!state.online?'Reconectando con Telegram…':active.type==='channel'?'Canal de solo lectura…':'Sin permiso para enviar en este chat'} text={draft} entities={draftEntities} enterSends={state.appearance.enter} onKeyDown={botComposer.onKeyDown} onEdit={typeDraft} onSend={()=>void send()} onSelection={setFormatMarks} onBlur={()=>native&&void run('typing',{active:false})}/>{android&&<IconButton className="android-compose-more" label="Opciones de escritura y envío" onClick={openComposeOptions}><Plus/></IconButton>}{!desktop&&<IconButton className="composer-voice" label="Grabar nota de voz" disabled={!state.canSend||state.sending||recording} onClick={recordVoice}><Mic/></IconButton>}<IconButton className="composer-attach" label="Adjuntar archivo, foto o álbum" disabled={!state.canSend} onClick={openAttachments}><Paperclip/></IconButton><IconButton className="composer-option" label={silent?'Desactivar envío silencioso':'Enviar sin notificación'} active={silent} disabled={!state.canSend} onClick={()=>setSilent(!silent)}>{silent?<BellOff/>:<Bell/>}</IconButton><IconButton className="composer-option" label="Programar mensaje" disabled={!draft.trim()||!state.canSend||state.sending||active.type==='secret'} onClick={openSchedule}><Clock/></IconButton><button className="send-button" aria-label="Enviar mensaje" disabled={!draft.trim()||!state.canSend||state.sending} onClick={()=>void send()}>{state.sending?<LoaderCircle size={21} className="spin"/>:<Send size={21}/>}</button></div>
  {draftEntities.some(entity=>entity.type==='customEmoji')&&<div className="draft-emoji-preview" aria-label="Emojis Premium del borrador">{draftEntities.filter(entity=>entity.type==='customEmoji').map(entity=><CustomEmoji key={entity.offset} id={entity.customEmojiId!} emoji={draft.slice(entity.offset,entity.offset+entity.length)} size={21} playInView/>)}</div>}
  <div className="compose-footnote"><span><LockKeyhole size={10}/>{active.type==='secret'?'Secreto E2EE · compara la clave':'Telegram cloud · apps aisladas'}</span><span>{draft.length>3800?`${draft.length}/4096`:'Ctrl + Enter para enviar'}</span>{silent&&<span className="silent-note"><BellOff size={10}/>Sin notificación</span>}{!state.online&&<button type="button" className="text-button" onClick={()=>void run('retry')}>Reconectar</button>}</div>{picker&&<Suspense fallback={loadingPanel}><Picker ready={state.ready} premium={active.type!=='secret'&&state.wallet?.premium===true} canSendMedia={state.canSend&&active.canSendExpressions!==false} giphyNative={!web} close={()=>setPicker(false)} selectEmoji={insertExpression} select={selectedMedia}/></Suspense>}</div>}
  </>:mobileChat?<ChatTransition/>:<div className="welcome-space"><div className="welcome-mark"><Brand/></div><span className="eyebrow">TU ESPACIO, CONECTADO</span><h2>Buenas conversaciones.<br/><em>Sin ruido alrededor.</em></h2><p>Selecciona un chat para seguir donde lo dejaste.<br/>Telegram real. Una experiencia más tuya.</p><div className="welcome-shortcuts">{!desktop&&<button onClick={newChat}><Pencil size={19}/><span>Nueva conversación</span><ArrowRight size={16}/></button>}<button onClick={openSaved}><Bookmark size={19}/><span>Mensajes guardados</span><ArrowRight size={16}/></button></div><span className="welcome-private"><ShieldCheck size={14}/> Tus mensajes no se comparten con WR IA</span></div>}</main>
 {page==='chats'&&details&&active&&<aside className="details-panel"><header><h2>Información</h2><IconButton label="Cerrar información" onClick={()=>setDetails(false)}><X size={20}/></IconButton></header><Avatar chat={active} large/><h2>{active.title}</h2><p>{active.type==='group'?'Grupo de Telegram':active.bot?'Bot':'Conversación privada'}</p>{chatProfile&&(chatProfile.username||chatProfile.bio)&&<div className="detail-profile">{chatProfile.username&&<div className="account-profile-row"><span className="account-profile-icon"><AtSign size={15}/></span><span className="account-profile-value"><small>Nombre de usuario</small><strong><a className="text-link text-mention" href={`https://t.me/${chatProfile.username}`} onClick={event=>{event.preventDefault();openUrl(`https://t.me/${chatProfile.username}`);}}>@{chatProfile.username}</a></strong></span><ProfileCopy run={run} value={`@${chatProfile.username}`} label="el nombre de usuario"/></div>}{chatProfile.bio&&<div className="account-profile-row"><span className="account-profile-icon"><FileText size={15}/></span><span className="account-profile-value"><small>Biografía</small><strong className="account-profile-bio"><FormattedText text={chatProfile.bio} entities={chatProfile.bioEntities} openUrl={openUrl} openUser={openUser}/></strong></span><ProfileCopy run={run} value={chatProfile.bio} label="la biografía"/></div>}</div>}<div className="detail-actions"><button onClick={()=>void run('chat.mute',{id:active.id,value:!active.muted})}>{active.muted?<BellOff/>:<Bell/>}<span>{active.muted?'Activar sonido':'Silenciar'}</span></button><button onClick={()=>{setSearch(true);setDetails(false);}}><Search/><span>Buscar</span></button><button onClick={()=>chatMenu(active)}><MoreHorizontal/><span>Más</span></button></div><div className="settings-group">{active.type!=="secret"&&<MenuItem icon={<Image/>} label={active.activeStories?`Historias activas (${active.activeStories})`:"Historias activas"} onClick={()=>openStories(active)}/>}{active.type==="private"&&!active.bot&&<MenuItem icon={<Users/>} label={active.isContact?"Quitar de contactos":"Añadir a contactos"} onClick={()=>active.isContact?confirm("Quitar contacto","Se quitará esta persona de tus contactos de Telegram.","Quitar",()=>void run("contacts.remove",{id:active.id}),true):void run("contacts.add",{id:active.id})}/>}{active.type==="group"&&active.supergroup!==true&&<MenuItem icon={<Users/>} label="Ver miembros" onClick={()=>openGroupRoster(active)}/>}{(active.type==="group"||active.supergroup===true||active.type==="channel")&&<MenuItem icon={<UserPlus/>} label="Añadir personas" onClick={()=>openAddPeople(active)}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<ShieldCheck/>} label="Administrar miembros" onClick={()=>openGroupMembers(active)}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<SlidersHorizontal/>} label="Permisos predeterminados" onClick={()=>openGroupPermissions(active)}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<Link2/>} label="Nombre público del chat" onClick={()=>openChatUsername(active.id,active.title)}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<FileText/>} label="Registro de actividad" onClick={()=>openAdminLog(active)}/>}{!desktop&&(active.requests||active.supergroup===true||active.type==="channel")&&<MenuItem icon={<UserPlus/>} label={active.requests?`Solicitudes de ingreso (${active.requests})`:'Solicitudes de ingreso'} onClick={()=>{setDetails(false);setRequests(active);}}/>}{!desktop&&active.type!=="secret"&&<MenuItem icon={<ShieldQuestion/>} label="Señales de seguridad" onClick={()=>{setDetails(false);setSafety(active);}}/>}{!desktop&&(active.supergroup===true||active.type==="group"||active.type==="channel")&&<MenuItem icon={<KeyRound/>} label="Mis enlaces de invitación" onClick={()=>{setDetails(false);setLinks(active);}}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<Languages/>} label={active.translatable?"Dejar de traducir este chat":"Traducir mensajes de este chat"} onClick={()=>void run("chat.translatable",{id:active.id,value:!active.translatable})}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<Languages/>} label={active.automaticTranslation?"Desactivar traducción automática":"Activar traducción automática"} onClick={()=>void run("chat.autotranslate",{id:active.id,value:!active.automaticTranslation})}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<Rocket/>} label="Impulsos del chat" onClick={()=>openBoosts(active)}/>}{(active.supergroup===true||active.type==="channel")&&<MenuItem icon={<Star/>} label="Mensajes de pago" onClick={()=>openPaidMessages(active)}/>}{active.type!=="secret"&&!active.bot&&<MenuItem icon={<Gift/>} label="Regalos de Stars" onClick={()=>openGifts(active)}/>}{active.isForum&&<MenuItem icon={<MessageCircle/>} label="Temas del foro" onClick={()=>openForumTopics(active)}/>}{community(active)&&<MenuItem icon={<ArrowRight/>} label="Transferir propiedad" onClick={()=>openTransferOwnership(active)}/>}<MenuItem icon={<FileText/>} label="Nota privada del chat" onClick={()=>void run<{text:string}>('notes.read').then(value=>value&&setDialog({title:'Nota privada del chat',body:<TextEntry label="Cifrada, solo en este dispositivo" initial={value.text} maximum={10000} action="Guardar nota local" multiline submit={text=>void run('notes.write',{text}).then(result=>result!==undefined&&setDialog(undefined))}/>}))}/><MenuItem icon={<Image/>} label="Multimedia compartida" onClick={()=>void run<Message[]>('messages.search',{query:'',filter:'photoVideo'}).then(result=>{if(result){setSearchMode('chat');setSearchFilter('photoVideo');setSearchQuery('');setFound(chronological(result));setGlobalFound([]);setSearch(true);setDetails(false);}})}/><MenuItem icon={<CheckCheck/>} label="Marcar como leído" onClick={()=>void run('chat.read')}/></div><div className="detail-privacy"><ShieldCheck size={20}/><h3>Tu conversación, protegida</h3><p>{web?'El servidor de WRGram procesa tu historial para mostrarlo aquí.':'Conexión directa a Telegram.'} Los chats cloud no tienen cifrado de extremo a extremo. Los complementos no reciben este historial.</p></div></aside>}</>:page==='calls'?<main className="feature-page android-calls-page"><AndroidPageHeading title={t('Llamadas')} back={()=>navigate('chats')}/><Suspense fallback={loadingPanel}><CallsPanel key={state.selfId} ready={state.ready} selfId={state.selfId} run={run} chats={state.chats} activeCall={state.call}/></Suspense></main>:page==='plugins'?<Plugins state={state} grant={(plugin,value)=>confirm(value?'Activar complemento':'Revocar permiso',value?plugin==='notes'?'Leer y escribir notas locales cifradas por cuenta/chat. No lee mensajes ni envía datos.':'Solo prepara texto en el borrador. No lee el historial ni pulsa Enviar.':'Revoca el acceso y conserva las notas existentes hasta que las borres.','Confirmar',()=>void run('plugin.permission',{plugin,value}))} openBot={newChat} openUrl={openUrl}/>:page==='settings'?<Suspense fallback={loadingPanel}><SettingsPage openAssistant={()=>navigate('assistant')} state={state} run={run} openProfile={openUserMenu} openSessions={openSessions} openBots={openMyBots} openUrl={openUrl} back={()=>navigate('chats')} logout={()=>confirm('Cerrar sesión','Se revocará esta sesión real. No elimina tu cuenta ni tus mensajes.','Cerrar sesión',()=>void run('logout'),true)} clearNotes={()=>confirm('Borrar notas locales','Se borrarán las notas por chat de esta cuenta, no sus mensajes. No se puede deshacer.','Borrar notas',()=>void run('notes.clear'),true)}/></Suspense>:<Suspense fallback={loadingPanel}><Assistant state={state} run={run}/></Suspense>}
  {android?<AndroidNavigation page={page} side={state.appearance.navigation==='side'} unread={unreadChats} navigate={navigate} t={t}/>:<MobileNavigation page={page} side={state.appearance.navigation==='side'} unread={unreadChats} accountOpen={dialog?.live==='user'} navigate={navigate} openAccount={openUserMenu} t={t}
    account={<AccountAvatarStatus size={13}><span className="mobile-account-avatar">{state.profilePhoto?<MediaView media={state.profilePhoto} auto eager passive/>:(state.name[0]||<Brand/>)}</span></AccountAvatarStatus>}/>}
  {web&&<WebCallOverlay/>}{web&&<AppLockScreen/>}{toast&&<div className="toast" role="status"><Info size={18}/><span>{toast}</span><IconButton label="Cerrar aviso" onClick={()=>setToast('')}><X size={16}/></IconButton></div>}{story&&<StoryComposer draft={story} send={request} close={()=>setStory(undefined)} done={message=>{setStory(undefined);setToast(message);}}/>}{quickChats&&state.ready&&<Modal title="Acceso rápido a chats" close={()=>setQuickChats(false)}><QuickChats key={state.selfId} chats={inboxChats} initialQuery={query} saved={()=>{setQuickChats(false);openSaved();}} archive={()=>{setQuickChats(false);navigate('chats');setQuery('');chooseFilter('archive');}} open={chat=>{setQuickChats(false);open(chat);}}/></Modal>}{dialog&&<Modal title={dialog.title} className={dialog.className} close={()=>setDialog(undefined)}><Suspense fallback={loadingPanel}>{dialog.live==='user'?userMenuBody():dialog.body}</Suspense></Modal>}{thread&&<CommentThread root={thread} close={()=>setThread(undefined)} openMessage={(chatId,messageId)=>{setThread(undefined);void openOrigin({chatId,messageId});}}/>}{requests&&<JoinRequestsPanel chat={requests} accountId={state.selfId} ask={confirm} close={()=>setRequests(undefined)}/>}
      {links&&<InviteLinksPanel chat={links} accountId={state.selfId} close={()=>setLinks(undefined)}/>}{statsChat&&<GroupStatsPanel chat={statsChat} close={()=>setStatsChat(undefined)}/>}{safety&&<SafetyPanel chat={safety} accountId={state.selfId} run={run} close={()=>setSafety(undefined)}/>}{showUpdate&&state.update?.available&&<UpdatePrompt update={state.update} run={run} close={()=>{setUpdateDismissed(state.update?.availableVersionCode||0);setShowUpdate(false);}}/>}
 </div>;
}

function PinnedList({run,close,jump,changed}:{run:Run;close():void;jump(message:Message):void;changed():void}){
  const [items,setItems]=useState<Message[]>();const [busy,setBusy]=useState('');const [notice,setNotice]=useState('');const runRef=useRef(run);runRef.current=run;
  useEffect(()=>{let current=true;void runRef.current<Message[]>('pinned.list').then(result=>{if(!current)return;if(result)setItems(result);else setNotice('No se pudieron cargar los mensajes fijados.');});return()=>{current=false;};},[]);
  async function unpin(message:Message){if(busy)return;setBusy(message.id);setNotice('');const done=await run('message.pin',{id:message.id,value:false});if(done){setItems(current=>(current||[]).filter(item=>item.id!==message.id));changed();}else setNotice('Telegram no confirmó que el mensaje se desfijara.');setBusy('');}
  return <div className="pinned-list">{notice&&<p className="settings-note" role="status">{notice}</p>}{items===undefined?<p className="settings-note"><LoaderCircle className="spin" size={15}/> Consultando los mensajes fijados…</p>:items.length===0?<p className="settings-note">No hay mensajes fijados en esta conversación.</p>:items.map(message=><div className="pinned-row" key={message.id}><button type="button" className="pinned-row-main" onClick={()=>jump(message)}><span className="pinned-row-head"><strong>{message.sender||'Mensaje'}</strong><small>{time(message.date)}</small></span><span className="pinned-row-text">{message.text||'Contenido multimedia'}</span></button><IconButton label="Desfijar mensaje" disabled={!!busy} onClick={()=>void unpin(message)}>{busy===message.id?<LoaderCircle className="spin" size={15}/>:<X size={15}/>}</IconButton></div>)}<div className="modal-actions"><button className="secondary" onClick={close}>Cerrar</button></div></div>;
}

function TextEntry({label,placeholder='',initial='',maximum,action,multiline=false,allowEmpty=false,secret=false,submit}:{label:string;placeholder?:string;initial?:string;maximum:number;action:string;multiline?:boolean;allowEmpty?:boolean;secret?:boolean;submit(text:string):void}){const [value,setValue]=useState(initial);return <form onSubmit={event=>{event.preventDefault();submit(value);}}><label className="field-label">{label}{multiline?<textarea className="large-input" value={value} maxLength={maximum} onChange={event=>setValue(event.target.value)}/>:<input autoFocus type={secret?'password':'text'} autoComplete={secret?'current-password':undefined} value={value} placeholder={placeholder} maxLength={maximum} onChange={event=>setValue(event.target.value)}/>}</label><button className="primary full" disabled={!multiline&&!allowEmpty&&!value.trim()}>{action}<ArrowRight size={17}/></button></form>;}
function InlineQueryResults({batch,run,sent}:{batch:InlineBatch;run:Run;sent():void}){
  const [current,setCurrent]=useState(batch),[busy,setBusy]=useState(''),[notice,setNotice]=useState('');
  async function more(){if(busy)return;setBusy('more');setNotice('');try{const next=await run<InlineBatch>('bot.inline.more',{token:current.token});if(next)setCurrent(next);else setNotice('No se pudieron cargar más resultados.');}finally{setBusy('');}}
  async function send(index:number){if(busy)return;setBusy(`send:${index}`);setNotice('');try{const value=await run<boolean>('bot.inline.send',{token:current.token,index});if(value)sent();else setNotice('No se pudo enviar el resultado.');}finally{setBusy('');}}
  return <div className="inline-query-results"><p className="settings-note">Consulta «{current.query||'sin texto'}» para este chat. Nada se envía hasta que elijas un resultado.</p>{current.results.length?<div className="inline-result-list">{current.results.map(item=><button className="inline-result-item" type="button" key={`${current.token}:${item.index}`} disabled={!!busy} onClick={()=>void send(item.index)}>{item.media&&<MediaView media={item.media} auto={item.media.kind==='image'||item.media.kind==='sticker'}/>}<span><strong>{item.title}</strong>{item.description?<small>{item.description}</small>:null}</span>{busy===`send:${item.index}`&&<LoaderCircle className="spin" size={15}/>}</button>)}</div>:<p className="settings-note">El bot no devolvió resultados para esta consulta.</p>}{current.hasMore&&<button className="secondary inline-more" disabled={!!busy} onClick={()=>void more()}>{busy==='more'&&<LoaderCircle className="spin" size={15}/>}Cargar más resultados</button>}{notice&&<p className="settings-note" role="status">{notice}</p>}</div>;
}

function PaidReactionPicker({pick}:{pick(count:number):void}){
  const [count,setCount]=useState(5);
  return <div className="paid-reaction-picker"><p className="settings-note">La reacción usa Stars de tu saldo de Telegram. WRGram no procesa el cobro; Telegram pedirá una confirmación final antes de gastarlos.</p><div className="paid-amounts">{[1,5,10,25,50].map(value=><button type="button" className={count===value?'selected':''} key={value} onClick={()=>setCount(value)}>{value} ⭐</button>)}</div><label className="field-label">Otra cantidad<input inputMode="numeric" value={String(count)} maxLength={6} onChange={event=>{const value=Number(event.target.value.replace(/\D/g,''));setCount(Number.isFinite(value)?Math.min(100000,value):0);}}/></label><button className="primary" disabled={count<1} onClick={()=>pick(count)}>Reaccionar con {count} ⭐</button></div>;
}

function CustomReactionPicker({run,pick}:{run:Run;pick(id:string):void}){
  const [query,setQuery]=useState(''),[items,setItems]=useState<{id:string;emoji:string;media?:Media}[]>(),[busy,setBusy]=useState(false),[premium,setPremium]=useState<boolean>();
  useEffect(()=>{let current=true;request<{premium:boolean}>('premium.state').then(value=>{if(current)setPremium(!!value?.premium);}).catch(()=>{if(current)setPremium(false);});return()=>{current=false;};},[]);
  async function search(){if(busy)return;setBusy(true);try{const value=await run<{id:string;emoji:string;media?:Media}[]>('customEmoji.search',{query:query.trim()});setItems(value||[]);}finally{setBusy(false);}}
  return <div className="custom-emoji-picker"><p className="settings-note">{premium===undefined?'Comprobando Telegram Premium…':premium?'Telegram Premium activo. Elige un emoji personalizado.':'Esta cuenta no tiene Telegram Premium; Telegram rechazará la reacción personalizada.'}</p><form className="chat-search" onSubmit={event=>{event.preventDefault();void search();}}><Search size={16}/><input aria-label="Buscar emojis personalizados" placeholder="Busca un emoji personalizado" value={query} maxLength={64} onChange={event=>setQuery(event.target.value)}/><button type="submit" className="text-button" disabled={busy}>{busy?<LoaderCircle className="spin" size={14}/>:'Buscar'}</button></form>{items&&(items.length?<div className="emoji-grid custom-emoji-grid">{items.map(item=><button type="button" aria-label={`Elegir ${item.emoji||item.id}`} key={item.id} onClick={()=>pick(item.id)}><CustomEmoji {...item} size={30} playInView/></button>)}</div>:<p className="settings-note">No se encontraron emojis personalizados.</p>)}</div>;
}

function ForwardDialog({chats,ids,single,copyable,whenOnline,run,close,done}:{chats:Chat[];ids:string[];single?:Message;copyable:boolean;whenOnline:boolean;run:Run;close():void;done(count:number):void}){
  const [target,setTarget]=useState<Chat>(),[copy,setCopy]=useState(false),[removeCaption,setRemoveCaption]=useState(false),[silent,setSilent]=useState(false),[schedule,setSchedule]=useState<number|'online'>(0),[busy,setBusy]=useState(false),[filter,setFilter]=useState(''),[pickSchedule,setPickSchedule]=useState(false);
  if(!target)return <div className="forward-list"><label className="chat-search"><Search size={16}/><input aria-label="Filtrar conversaciones" placeholder="Filtrar conversaciones" value={filter} onChange={event=>setFilter(event.target.value)}/></label>{chats.filter(chat=>!filter.trim()||chat.title.toLowerCase().includes(filter.trim().toLowerCase())).map(chat=><button key={chat.id} onClick={()=>setTarget(chat)}><Avatar chat={chat}/>{chat.title}<ChevronRight size={16}/></button>)}{!chats.length&&<p className="settings-note">No hay conversaciones disponibles para reenviar.</p>}</div>;
  if(pickSchedule)return <div><ScheduleDialog action="Usar esta hora" whenOnline={target.type==='private'&&whenOnline} send={at=>{setSchedule(at);setPickSchedule(false);}}/><button className="secondary full" onClick={()=>setPickSchedule(false)}>Cancelar</button></div>;
  const send=()=>{setBusy(true);const params={to:target.id,sendCopy:copy,removeCaption:copy&&removeCaption,silent,schedule:schedule==='online'?'online':schedule};const call=single?run<boolean>('message.forward',{id:single.id,...params}):run<boolean>('messages.forward',{ids,...params});void call.then(sent=>{if(sent)done(ids.length);}).finally(()=>setBusy(false));};
  return <div className="forward-options"><p>Destino: <strong>{target.title}</strong></p><label className="toggle-row"><span><strong>Ocultar remitente</strong><small>Envía una copia sin enlace al mensaje original.</small></span><input type="checkbox" checked={copy} disabled={!copyable} onChange={event=>setCopy(event.target.checked)}/><span className="switch" aria-hidden="true"/></label>{copy&&<label className="toggle-row"><span><strong>Quitar texto</strong><small>Elimina el pie de foto de la copia.</small></span><input type="checkbox" checked={removeCaption} onChange={event=>setRemoveCaption(event.target.checked)}/><span className="switch" aria-hidden="true"/></label>}<label className="toggle-row"><span><strong>Sin notificación</strong><small>El destino no recibirá aviso sonoro.</small></span><input type="checkbox" checked={silent} onChange={event=>setSilent(event.target.checked)}/><span className="switch" aria-hidden="true"/></label><div className="forward-schedule"><button type="button" className={schedule?'':'secondary'} onClick={()=>setSchedule(0)}>Enviar ahora</button><button type="button" className={schedule?'secondary':''} onClick={()=>setPickSchedule(true)}>{schedule==='online'?'Cuando se conecte':schedule?new Date(schedule*1000).toLocaleString('es'):'Programar…'}</button></div><div className="modal-actions"><button className="secondary" disabled={busy} onClick={close}>Cancelar</button><button className="secondary" disabled={busy} onClick={()=>setTarget(undefined)}>Cambiar destino</button><button className="primary" disabled={busy} onClick={send}>{busy?'Reenviando…':'Reenviar'}</button></div></div>;
}
const scheduleRepeats = [[0,'No repetir'],[86400,'Cada día'],[604800,'Cada semana'],[1209600,'Cada dos semanas'],[2592000,'Cada 30 días'],[7862400,'Cada 91 días'],[15724800,'Cada 182 días'],[31536000,'Cada 365 días']] as const;
function ScheduleDialog({send,action='Programar mensaje',whenOnline=false,allowRepeat=false}:{send(at:number|'online',repeat?:number):void;action?:string;whenOnline?:boolean;allowRepeat?:boolean}){
  const now=Date.now();
  const local=(date:Date)=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  const tomorrow=new Date(now);tomorrow.setDate(tomorrow.getDate()+1);tomorrow.setHours(9,0,0,0);if(tomorrow.getTime()<=now+300000)tomorrow.setDate(tomorrow.getDate()+1);
  const [value,setValue]=useState(()=>local(new Date(now+3600000)));
  const [repeat,setRepeat]=useState(0);
  const chosen=value?new Date(value).getTime():0;
  const valid=chosen>now+60000&&chosen<=now+367*86400000;
  return <div className="schedule-dialog">
    <p className="settings-note">Elige cuándo debe enviarlo Telegram. Si cierras WRGram, el mensaje seguirá programado en tu cuenta.</p>
    <div className="action-list">
      {whenOnline&&!repeat&&<button type="button" className="menu-item" onClick={()=>send('online')}><Wifi/><span>Cuando se conecte el destinatario</span><small>Se envía al abrir Telegram</small></button>}
      <button type="button" className="menu-item" onClick={()=>send(Math.floor((now+30*60000)/1000),repeat)}><Clock/><span>En 30 minutos</span><small>{new Date(now+30*60000).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'})}</small></button>
      <button type="button" className="menu-item" onClick={()=>send(Math.floor((now+3600000)/1000),repeat)}><Clock/><span>En 1 hora</span><small>{new Date(now+3600000).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'})}</small></button>
      <button type="button" className="menu-item" onClick={()=>send(Math.floor(tomorrow.getTime()/1000),repeat)}><Clock/><span>Mañana a las 09:00</span><small>{tomorrow.toLocaleDateString('es',{day:'numeric',month:'short'})}</small></button>
    </div>
    <form onSubmit={event=>{event.preventDefault();if(valid)send(Math.floor(chosen/1000),repeat);}}>
      <label className="field-label">Fecha y hora local<input type="datetime-local" min={local(new Date(now+60000))} max={local(new Date(now+367*86400000))} value={value} onChange={event=>setValue(event.target.value)} required/></label>
      {allowRepeat&&<label className="field-label">Repetir<select value={repeat} onChange={event=>setRepeat(Number(event.target.value))}>{scheduleRepeats.map(([period,label])=><option key={period} value={period}>{label}</option>)}</select></label>}
      <button className="primary full" disabled={!valid}>{action}<Clock size={17}/></button>
    </form>
    {/* La última frase solo se dice cuando la opción está en la pantalla: en Windows no hay petición que espere
        a «estar en línea» —la ronda AD la negó y la AJ la sigue negando— y en grupo tampoco, así que explicar
        dónde funciona sería describir un botón que quien mira no ve. */}
    <p className="settings-note">Límite de Telegram: hasta 367 días. Los chats secretos no admiten mensajes programados.{whenOnline&&' «Cuando se conecte» solo funciona con chats privados.'}</p>
  </div>;
}
const ADMIN_RIGHT_LABELS:[keyof GroupAdminRights,string][]=[['canChangeInfo','Cambiar información del grupo'],['canPostMessages','Publicar mensajes del canal'],['canEditMessages','Editar mensajes de otras personas'],['canDeleteMessages','Eliminar mensajes de otras personas'],['canInviteUsers','Invitar miembros'],['canRestrictMembers','Restringir y quitar baneos'],['canPinMessages','Fijar mensajes'],['canManageTopics','Administrar temas del foro'],['canPromoteMembers','Promover otros administradores'],['canManageVideoChats','Administrar videollamadas'],['canPostStories','Publicar historias del chat'],['canEditStories','Editar historias del chat'],['canDeleteStories','Eliminar historias de otras personas'],['canManageDirectMessages','Administrar mensajes directos del canal'],['canManageTags','Cambiar etiquetas de miembros'],['canSendWelcomeMessages','Enviar mensajes de bienvenida']];
const MEMBER_FILTERS:[string,string][]=[['recent','Recientes'],['administrators','Administradores'],['restricted','Restringidos'],['banned','Baneados'],['bots','Bots'],['contacts','Contactos']];
/**
 * Añadir gente a un grupo es la única acción de miembros cuyo resultado no es un sí o no: Telegram
 * contesta persona por persona y puede negarse sin motivo. El permiso se lee antes de ofrecer nada, y
 * el informe final separa «añadido», «no añadido» y «sin confirmar» en lugar de fundarlos.
 */
function GroupAddPeople({chat,run,done,showSeats=true}:{chat:Chat;run:Run;done():void;showSeats?:boolean}){
  const [info,setInfo]=useState<AddPermission|null>(null);
  const [people,setPeople]=useState<Contact[]>([]);
  const [picked,setPicked]=useState<string[]>([]);
  const [forward,setForward]=useState(0);
  const [report,setReport]=useState<AddBatch|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let current=true;
    setInfo(null);setPicked([]);setReport(null);setError('');
    void Promise.all([run<AddPermission>('groups.add.info',{id:chat.id}),run<Contact[]>('contacts.list')]).then(([permission,contacts])=>{
      if(!current||!permission)return;
      setInfo(permission);
      // Los bots se administran en su propio panel; aquí solo entran personas.
      setPeople((contacts||[]).filter(item=>!item.bot));
    }).catch(reason=>{if(current)setError(reason instanceof Error?reason.message:'Telegram no respondió a la consulta de permisos.');});
    return()=>{current=false;};
  },[chat.id,run]);
  // Perder el informe al cambiar de estado sería esconder el resultado de una tanda ya ejecutada,
  // así que el informe acompaña también al aviso de permiso y al de error.
  const reportView=report&&<div className="group-add-report" role="status"><p>{batchNotice(report)}</p><ul>{report.results.map(item=><li key={item.id}>{outcomeLine(item)}</li>)}</ul></div>;
  if(error)return <div className="group-add"><p className="inline-warning" role="status"><span>{error}</span></p>{reportView}</div>;
  if(!info)return null;
  if(!info.allowed)return <div className="group-add"><p className="settings-note" role="status">{info.reason}</p>{reportView}</div>;
  async function send(){
    if(!picked.length||busy)return;
    setBusy(true);setError('');setReport(null);
    try{
      const answer=await run<AddBatch>('groups.member.add',{id:chat.id,userIds:picked,forwardLimit:String(forward)});
      if(answer){
        setReport(answer);setPicked([]);done();
        // El recuento de huecos era cierto antes de la tanda; volver a consultarlo evita ofrecer
        // «añade 20» cuando Telegram ya solo admite los que quedan.
        const fresh=await run<AddPermission>('groups.add.info',{id:chat.id});if(fresh)setInfo(fresh);
      }
    }catch(reason){setError(reason instanceof Error?reason.message:'Telegram no completó la tanda.');}
    finally{setBusy(false);}
  }
  return <div className="group-add">
    {showSeats&&<p className="settings-note">{permissionLine('',info.remaining)}</p>}
    <div className="group-add-people" role="group" aria-label="Personas que puedes añadir">{people.map(item=><button type="button" key={item.id} className={picked.includes(item.id)?'selected':''} aria-pressed={picked.includes(item.id)} disabled={!picked.includes(item.id)&&picked.length>=ADD_LIMITS.batch} onClick={()=>setPicked(current=>current.includes(item.id)?current.filter(id=>id!==item.id):[...current,item.id])}>{item.name}</button>)}</div>
    {info.forward&&<label className="group-add-forward"><span>Mensajes anteriores que verá</span><input type="number" min={0} max={ADD_LIMITS.forward} value={forward} aria-label="Mensajes anteriores que verá la persona añadida" onChange={event=>setForward(Math.max(0,Math.min(ADD_LIMITS.forward,Math.floor(Number(event.target.value)||0))))}/></label>}
    {info.forward&&forward>0&&<p className="settings-note">{forwardNotice(forward)}</p>}
    <button className="primary full" disabled={!picked.length||busy} onClick={()=>void send()}>{busy?'Añadiendo en Telegram…':`Añadir ${picked.length} ${picked.length===1?'persona':'personas'}`}</button>
    {reportView}
  </div>;
}
/**
 * La lista de un grupo básico, dicha por Telegram y no por la memoria de la tanda anterior: el básico
 * conserva a quien se fue, así que el panel separa «devueltos», «siguen dentro» y «huecos libres».
 */
function GroupMemberRoster({chat,run,banish}:{chat:Chat;run:Run;banish(member:RosterMember):void}){
  const [query,setQuery]=useState('');
  const [roster,setRoster]=useState<GroupRoster|null>(null);
  const [error,setError]=useState('');
  const [version,setVersion]=useState(0);
  const runRef=useRef(run);runRef.current=run;
  useEffect(()=>{
    let current=true;setError('');
    const timer=setTimeout(()=>{void runRef.current<GroupRoster>('groups.members.basic',{id:chat.id,query:query.trim()}).then(value=>{if(current&&value)setRoster(value);}).catch(reason=>{if(current)setError(reason instanceof Error?reason.message:'Telegram no devolvió la lista de este grupo.');});},200);
    return()=>{current=false;clearTimeout(timer);};
  },[chat.id,query,version]);
  return <div className="group-roster">
    <label className="chat-search"><Search size={16}/><input aria-label="Buscar en la lista del grupo" placeholder="Nombre o @usuario" value={query} maxLength={80} onChange={event=>setQuery(event.target.value)}/></label>
    {error&&<p className="inline-warning" role="status"><span>{error}</span></p>}
    {roster&&<>
      <p className="settings-note" role="status">{roster.note}</p>
      <p className="settings-note">{roster.order}</p>
      <div className="action-list">{roster.members.map(member=><div className="session-item" key={member.id}><strong>{rosterLine(member)}</strong>{member.username&&<small>{member.username}</small>}{member.invitedByName&&<small>Invitado por {member.invitedByName}</small>}{roster.manage&&banishable(member)&&<button type="button" onClick={()=>banish(member)}>Expulsar</button>}{!banishable(member)&&!member.self&&<small>{banishProblem(member)}</small>}</div>)}</div>
      {!roster.members.length&&<p className="settings-note">Ninguna persona de la lista coincide con «{query.trim()}».</p>}
      {roster.shown<roster.listed&&<p className="settings-note">Se muestran {roster.shown} de {roster.listed}: la lista de un básico no se pagina, cabe entera.</p>}
      <p className="settings-note">{roster.scope}</p>
      {!roster.manage&&<p className="inline-warning" role="status"><span>{BAN_ACTIONS.noRight}</span></p>}
      <p className="settings-note">{permissionLine('',roster.remaining)}</p>
    </>}
    <GroupAddPeople chat={chat} run={run} showSeats={false} done={()=>setVersion(value=>value+1)}/>
  </div>;
}
function GroupAdmin({chat,run,sanction,promote,demote,unban,revenue}:{chat:Chat;run:Run;sanction(member:GroupMember,restrict:boolean):void;promote(member:GroupMember):void;demote(member:GroupMember):void;unban(member:GroupMember):void;revenue(member:GroupMember):void}){
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('recent'),[items,setItems]=useState<GroupMember[]>([]),[nextOffset,setNextOffset]=useState(0),[hasMore,setHasMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[version,setVersion]=useState(0);
  const runRef=useRef(run);runRef.current=run;
  useEffect(()=>{let current=true;setBusy(true);setHasMore(false);setError('');const timer=setTimeout(()=>{void runRef.current<GroupMemberPage>('groups.members.page',{id:chat.id,query:query.trim(),filter,offset:0,limit:50}).then(page=>{if(!current||!page)return;setItems(page.members);setNextOffset(page.nextOffset);setHasMore(page.hasMore);}).catch(reason=>{if(current)setError(reason instanceof Error?reason.message:'Telegram no devolvió la lista de este chat.');}).finally(()=>{if(current)setBusy(false);});},200);return()=>{current=false;clearTimeout(timer);};},[chat.id,query,filter,version]);
  const more=()=>{setBusy(true);void run<GroupMemberPage>('groups.members.page',{id:chat.id,query:query.trim(),filter,offset:nextOffset,limit:50}).then(page=>{if(!page)return;setItems(current=>{const seen=new Set(current.map(item=>item.id));return [...current,...page.members.filter(item=>!seen.has(item.id))];});setNextOffset(page.nextOffset);setHasMore(page.hasMore);}).catch(reason=>setError(reason instanceof Error?reason.message:'Telegram no devolvió la lista de este chat.')).finally(()=>setBusy(false));};
  return <div className="group-admin"><label className="chat-search"><Search size={16}/><input aria-label="Buscar miembros" placeholder="Buscar por nombre o username" value={query} maxLength={80} onChange={event=>setQuery(event.target.value)}/>{busy&&<LoaderCircle className="spin" size={16}/>}</label><div className="segmented member-filters" role="group" aria-label="Filtrar miembros">{MEMBER_FILTERS.map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} className={filter===id?'selected':''} onClick={()=>setFilter(id)}>{label}</button>)}</div>{error&&<p className="inline-warning" role="status"><span>{error}</span></p>}<p className="settings-note">Telegram valida tus permisos en cada acción. La búsqueda consulta el servidor; los filtros paginan de 50 en 50.</p><div className="action-list">{items.map(member=><div className="session-item" key={member.id}><strong>{member.name}{member.bot?' · Bot':''}</strong><small>{member.status}{(member.until??0)>0?` · hasta ${new Date((member.until??0)*1000).toLocaleDateString('es')}`:''}</small><div className="topic-actions">{!member.bot&&<button className="text-button" onClick={()=>revenue(member)}>Ingresos</button>}{/* Las seis escrituras tienen brazo en Windows desde la ronda AZ, así que la lista se pinta igual en las dos capas. */}
{member.canRestrict&&<button className="text-button" onClick={()=>sanction(member,true)}>{SANCTION_LABELS.restrict}</button>}{member.canBan&&<button className="text-button text-danger" onClick={()=>sanction(member,false)}>{SANCTION_LABELS.ban}</button>}{member.canEditRights&&<button className="text-button" onClick={()=>promote(member)}>Editar permisos</button>}{member.canPromote&&<button className="text-button" onClick={()=>promote(member)}>Promover</button>}{member.canDemote&&<button className="text-button" onClick={()=>demote(member)}>{SANCTION_LABELS.demote}</button>}{member.canUnban&&<button className="text-button" onClick={()=>unban(member)}>{liftTitle(!!member.banned)}</button>}</div></div>)}</div>{!items.length&&!busy&&<p className="settings-note">Sin miembros para este filtro o búsqueda.</p>}{hasMore&&<button className="secondary full" disabled={busy} onClick={more}>Cargar más miembros</button>}<GroupAddPeople chat={chat} run={run} done={()=>setVersion(value=>value+1)}/><button className="text-button" onClick={()=>setVersion(value=>value+1)}>Actualizar lista</button></div>;
}
function MemberSanctionDialog({member,restrict,basic=false,send}:{member:{name:string};restrict:boolean;basic?:boolean;send(duration:number,deleteMessages:boolean):void}){
  const [duration,setDuration]=useState(3600),[deleteMessages,setDeleteMessages]=useState(false);
  // En un básico no se ofrece plazo: la schema corta `bannedUntilDate` a 0, y prometer una fecha que
  // Telegram va a tirar es peor que no ofrecer el campo.
  const note=basic?`${banishConfirm(member.name,deleteMessages)} ${BAN_ACTIONS.noDuration}`:`${restrict?`Se impedirá que ${member.name} envíe mensajes, pero seguirá leyendo el chat.`:`Se expulsará a ${member.name} de este grupo o canal.`} La duración la aplica Telegram; puedes elegir hasta 366 días o permanente.`;
  return <div className="group-permissions-editor"><p className="settings-note">{note}</p>{!basic&&<label className="field-label">Duración<select value={duration} onChange={event=>setDuration(Number(event.target.value))}><option value={3600}>1 hora</option><option value={86400}>24 horas</option><option value={604800}>7 días</option><option value={2592000}>30 días</option><option value={0}>Permanente</option></select></label>}<label className="toggle-row"><span><strong>Borrar todos sus mensajes</strong><small>{basic?BAN_ACTIONS.revokeOn:'Telegram borrará todos los mensajes que esta persona envió en este chat. Requiere permiso para borrar mensajes y no está disponible en canales.'}</small></span><input type="checkbox" checked={deleteMessages} onChange={event=>setDeleteMessages(event.target.checked)}/><span className="switch" aria-hidden="true"/></label><button className="primary full" onClick={()=>send(basic?0:duration,deleteMessages)}>{basic?'Revisar expulsión':restrict?'Revisar restricción':'Revisar baneo'}</button></div>;
}
function PaidMediaComposer({run,close,send}:{run:Run;close():void;send(items:{token:string;name:string;size:number}[],price:number,caption:string):Promise<boolean|undefined>}){
  const [items,setItems]=useState<{token:string;name:string;size:number}[]>([]),[price,setPrice]=useState(25),[caption,setCaption]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const ledger=useRef<{token:string;name:string;size:number}[]>([]);ledger.current=items;
  const runRef=useRef(run);runRef.current=run;
  useEffect(()=>()=>{for(const item of ledger.current)void runRef.current('attachment.discard',{token:item.token});},[]);
  const pick=()=>{if(busy||items.length>=10)return;setBusy(true);setNotice('');void run<{token:string;name:string;size:number}>('attachment.pick').then(item=>{setBusy(false);if(!item||items.some(current=>current.token===item.token))return;setItems(current=>[...current,item]);});};
  return <div className="paid-media-composer">
    <p className="settings-note">Publica fotos o vídeos que solo se abren al pagar con Telegram Stars. Elige entre 1 y 10 archivos; el cobro, la entrega y la vista previa bloqueada los procesa Telegram.</p>
    <div className="paid-media-picks">{items.map(item=><div className="paid-media-pick" key={item.token}><FileText size={18}/><span><strong>{item.name}</strong><small>{bytes(item.size)}</small></span><IconButton label={`Quitar ${item.name}`} onClick={()=>{setItems(current=>current.filter(rest=>rest.token!==item.token));void run('attachment.discard',{token:item.token});}}><X size={14}/></IconButton></div>)}</div>
    <button className="secondary full" disabled={busy||items.length>=10} onClick={pick}>{busy?<>Abriendo el selector…<LoaderCircle className="spin" size={15}/></>:items.length?`Agregar otro archivo (${items.length}/10)`:'Elegir fotos o vídeos'}</button>
    <label className="field-label">Precio por desbloquear<select value={price} onChange={event=>setPrice(Number(event.target.value))}>{[1,5,10,25,50,100,250,500,1000,2500].map(value=><option key={value} value={value}>{value} ⭐</option>)}</select></label>
    <label className="field-label">Texto opcional<textarea className="large-input" value={caption} maxLength={1024} onChange={event=>setCaption(event.target.value)}/></label>
    {notice&&<p className="settings-note" role="status">{notice}</p>}
    <button className="primary full" disabled={!items.length||busy} onClick={()=>{setBusy(true);setNotice('');void send(items,price,caption).then(sent=>{if(sent)close();else{setBusy(false);setNotice('Telegram rechazó la publicación. Revisa el precio y que el canal tenga activada la función de contenido de pago.');}});}}>Publicar contenido de pago</button>
    <p className="settings-note">Antes de publicar, WRGram te muestra el importe exacto y pide confirmación. Telegram valida la función de contenido de pago del canal al enviar.</p>
  </div>;
}
function PaidMessagesEditor({initial,canEnable,save}:{initial:number;canEnable:boolean;save(starCount:number):void}){
  const [price,setPrice]=useState(initial);
  const options=[...new Set([0,1,2,5,10,25,50,100,250,500,1000,2500,initial])];
  return <div className="group-permissions-editor">
    <p className="settings-note">Cada mensaje que envíe un miembro sin permisos de administrador costará el precio elegido en Stars. Telegram cobra al remitente y acredita la parte del chat; el máximo lo fija Telegram. {canEnable?'':'Tu cuenta no puede cambiar el precio de este chat ahora mismo.'}</p>
    <label className="field-label">Precio por mensaje<select value={price} disabled={!canEnable} onChange={event=>setPrice(Number(event.target.value))}>{options.map(value=><option key={value} value={value}>{value===0?'Desactivado (0 ⭐)':`${value} ⭐`}</option>)}</select></label>
    <button className="primary full" disabled={!canEnable||price===initial} onClick={()=>save(price)}>Revisar cambio</button>
  </div>;
}
function AdminRightsEditor({available,initial,editing,save}:{available:GroupAdminRights;initial?:GroupAdminRights;editing:boolean;save(rights:GroupAdminRights):void}){
  const [rights,setRights]=useState<GroupAdminRights>(()=>{const value={...NO_ADMIN_RIGHTS};for(const [key] of ADMIN_RIGHT_LABELS)value[key]=!!(available[key]&&initial?.[key]);return value;});
  const fields=ADMIN_RIGHT_LABELS.filter(([key])=>available[key]),any=fields.some(([key])=>rights[key]);
  return <div className="group-permissions-editor"><p className="settings-note">{editing?'Ajusta las facultades actuales. Al guardar, Telegram reemplaza el conjunto completo por lo seleccionado; los permisos que no puedas delegar no se muestran y Telegram puede rechazar el cambio.':'Selecciona solo las facultades necesarias.'} La lista se limita a los permisos que Telegram te permite delegar; Telegram vuelve a validarlos al guardar.</p>{fields.map(([key,label])=><label className="toggle-row" key={key}><span><strong>{label}</strong><small>Este permiso se concederá en Telegram</small></span><input type="checkbox" checked={rights[key]} onChange={event=>setRights(current=>({...current,[key]:event.target.checked}))}/><span className="switch" aria-hidden="true"/></label>)}<button className="primary full" disabled={!any} onClick={()=>save(rights)}>{editing?'Revisar cambios':'Revisar promoción'}</button></div>;
}
function ContactPicker({contacts,run,open,createGroup}:{contacts:Contact[];run:Run;open(contact:Contact):void;createGroup(selected:Contact[]):void}){
  const [query,setQuery]=useState(''),[items,setItems]=useState(contacts),[selected,setSelected]=useState<Set<string>>(new Set());
  useEffect(()=>{if(!query.trim()){setItems(contacts);return;}let current=true;const timer=setTimeout(()=>{void run<Contact[]>('contacts.search',{query:query.trim()}).then(result=>{if(current&&result)setItems(result);});},250);return()=>{current=false;clearTimeout(timer);};},[query]);
  return <div className="contacts-panel"><label className="chat-search"><Search size={17}/><input aria-label="Buscar contactos de Telegram" placeholder="Buscar contactos" value={query} onChange={event=>{setQuery(event.target.value);setSelected(new Set());}}/></label>{items.length===0?<p className="settings-note">No hay contactos que coincidan. La búsqueda solo consulta los contactos de Telegram, no la agenda del teléfono.</p>:<div className="contact-results">{items.map(contact=><div className="contact-row" key={contact.id}><input type="checkbox" aria-label={`Seleccionar ${contact.name}`} checked={selected.has(contact.id)} disabled={contact.bot} onChange={event=>setSelected(previous=>{const next=new Set(previous);if(event.target.checked)next.add(contact.id);else next.delete(contact.id);return next;})}/><button type="button" className="chat-row-avatar" aria-label={`Ver perfil de ${contact.name}`} onClick={()=>open(contact)}><ContactAvatar contact={contact}/></button><button type="button" className="contact-open" onClick={()=>open(contact)}><strong>{contact.name}</strong><small>{contact.username?`@${contact.username}`:contact.bot?'Bot':'Contacto'}</small></button></div>)}</div>}<button className="primary full" disabled={!selected.size} onClick={()=>createGroup(items.filter(contact=>selected.has(contact.id)))}><Users size={17}/>Crear grupo con {selected.size} contacto(s)</button><p className="settings-note">Se agregan solo contactos seleccionados; crear un grupo envía invitaciones mediante Telegram.</p></div>;
}
const GROUP_PERMISSION_FIELDS:[keyof GroupPermissions,string,string][]=[['canSendBasicMessages','Mensajes y enlaces','Texto, contactos, facturas, ubicaciones y lugares'],['canSendPhotos','Fotos','Enviar imágenes'],['canSendVideos','Videos','Enviar videos'],['canSendAudios','Música y audio','Enviar archivos de música'],['canSendVoiceNotes','Notas de voz','Enviar audios grabados'],['canSendVideoNotes','Videomensajes','Enviar videos circulares'],['canSendDocuments','Archivos','Enviar documentos'],['canSendPolls','Encuestas','Crear encuestas y listas'],['canSendOtherMessages','Stickers y GIF','Enviar stickers, GIF y usar bots inline'],['canAddLinkPreviews','Vistas previas','Mostrar previews de enlaces'],['canReactToMessages','Reacciones','Reaccionar a mensajes'],['canInviteUsers','Invitar miembros','Agregar miembros al grupo'],['canPinMessages','Fijar mensajes','Fijar mensajes en el grupo'],['canChangeInfo','Editar información','Cambiar nombre, foto y descripción'],['canCreateTopics','Crear temas','Administrar temas del foro'],['canEditTag','Editar etiquetas','Cambiar etiqueta personal']];
function ChatSenderList({current,senders,pick}:{current?:ChatSender;senders:ChatSender[];pick(sender:ChatSender):Promise<boolean|undefined>}){
  const [busy,setBusy]=useState('');const [notice,setNotice]=useState('');
  async function choose(sender:ChatSender){if(busy)return;const key=`${sender.kind}:${sender.id}`;setBusy(key);setNotice('');const saved=await pick(sender);setBusy('');if(saved===undefined)setNotice('Telegram no confirmó el cambio: sigue activo el remitente anterior.');}
  return <div className="sender-list"><p className="settings-note">Elige con qué canal propio o con tu cuenta personal escribes este chat. Se aplica a los mensajes que envíes a partir de ahora, en Telegram y en cualquier otra app.</p>{notice&&<div className="inline-warning" role="status"><Info size={15}/><span>{notice}</span></div>}{senders.map(sender=>{const key=`${sender.kind}:${sender.id}`,isCurrent=!!current&&current.kind===sender.kind&&current.id===sender.id;return <button key={key} type="button" className={`sender-row ${isCurrent?'current':''}`} disabled={sender.premium||!!busy} aria-pressed={isCurrent||undefined} onClick={()=>void choose(sender)}><SenderAvatar name={sender.name} photo={senderPhoto(sender,snapshot())}/><span className="sender-text"><strong>{sender.name}</strong><small>{sender.kind==='user'?'Cuenta personal conectada':'Canal propio'}</small></span>{sender.premium&&<span className="sender-flag">Requiere Premium</span>}{isCurrent?<Check size={16}/>:busy===key?<LoaderCircle size={16} className="spin"/>:null}</button>;})}</div>;
}
function OwnedBotsPanel({openFather}:{openFather():Promise<void>}){
  const [bots,setBots]=useState<OwnedBot[]>();
  const [error,setError]=useState(false);
  const [opening,setOpening]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let mounted=true;
    setError(false);
    void request<OwnedBot[]>('chat.bot.owned').then(value=>{if(mounted)setBots(value);}).catch(()=>{if(mounted)setError(true);});
    return()=>{mounted=false;};
  },[retry]);
  return <div className="sender-list">
    <p className="settings-note">Consulta los bots que pertenecen a tu cuenta. En el BotFather oficial puedes crearlos y cambiar su perfil, permisos y configuración.</p>
    <button type="button" className="primary full" disabled={opening} onClick={()=>{setOpening(true);void openFather().finally(()=>setOpening(false));}}>{opening?<LoaderCircle className="spin" size={16}/>:<Bot size={16}/>} Abrir BotFather</button>
    {error?<p role="status">Telegram no devolvió la lista. <button type="button" className="text-button" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></p>
      : !bots?<p role="status"><LoaderCircle className="spin" size={15}/> Cargando bots…</p>
      : !bots.length?<p className="settings-note">Esta cuenta todavía no tiene bots propios.</p>
      : <ul className="owned-bots">{bots.map(bot=><li key={bot.id}><Bot size={18}/><span><strong>{bot.name||'Bot de Telegram'}</strong>{bot.username&&<small>@{bot.username}</small>}</span></li>)}</ul>}
  </div>;
}
function ChatBotPicker({chat,run,web,saved,manage}:{chat:Chat;run:Run;web:boolean;saved(name:string):void;manage():void}){
  const [bots,setBots]=useState<GroupMember[]>();const [available,setAvailable]=useState<GroupAdminRights>();const [failed,setFailed]=useState(false);const [adding,setAdding]=useState(false);const [picked,setPicked]=useState<GroupMember>();const [token,setToken]=useState('');const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');const [tick,setTick]=useState(0);
  useEffect(()=>{let current=true;setBots(undefined);setFailed(false);void run<GroupMember[]>('groups.members',{id:chat.id}).then(value=>{if(!current)return;if(!value){setFailed(true);return;}setBots(value.filter(member=>member.bot));setAvailable(value.find(member=>member.adminRights)?.adminRights);});return()=>{current=false;};},[chat.id,run,tick]);
  async function store(){const value=token.trim();if(!picked||!value||busy)return;setBusy(true);setNotice('');const stored=await run<BotAccount>('bot.save',{botUserId:picked.id,token:value});setBusy(false);if(stored&&stored.configured){saved(stored.username?'@'+stored.username:stored.name||'el bot');return;}setNotice('Telegram no confirmó que ese token pertenezca a este bot. No se guardó nada y puedes reintentar con otro token.');setToken('');}
  if(adding)return <ChatBotAdder chat={chat} available={available??NO_ADMIN_RIGHTS} run={run} done={()=>{setAdding(false);setTick(value=>value+1);}}/>;
  if(picked)return <div className="bot-token-form"><p className="settings-note">Vas a guardar el token de <strong>{picked.name}</strong> para “{chat.title}”. WRGram lo cifra con la clave de esta cuenta {web?'en el servidor de WRGram':'en tu teléfono'}, no lo vuelve a mostrar y solo lo envía a api.telegram.org.</p><label className="field-label">Token de @BotFather<input autoComplete="off" autoCorrect="off" spellCheck={false} type="password" value={token} onChange={event=>setToken(event.target.value)} disabled={busy} maxLength={128}/></label>{notice&&<div className="inline-warning" role="status"><Info size={15}/><span>{notice}</span></div>}<div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>{setPicked(undefined);setToken('');setNotice('');}}>Elegir otro bot</button><button type="button" className="primary" disabled={busy||!token.trim()} onClick={()=>void store()}>{busy?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}{busy?'Verificando con Telegram':'Verificar y guardar'}</button></div></div>;
  if(failed)return <p className="settings-note">Telegram solo lista los bots de un grupo o canal si tu cuenta es administradora allí. Con un bot ya configurado puedes seguir publicando; para ver los bots del chat y añadir nuevos hace falta un puesto administrativo.</p>;
  if(!bots)return <p>Consultando los bots que ya son miembros de este chat…</p>;
  const delegable=!!available&&Object.values(available).some(Boolean);
  return <div className="sender-list"><p className="settings-note">Estos son los bots del chat. Elige el tuyo y pega el token que te dio @BotFather: la Bot API solo publica si ese bot es administrador de este grupo o canal.</p>{!bots.length&&<p className="settings-note">Ningún bot es miembro todavía de «{chat.title}».</p>}<MenuItem icon={<Bot/>} label="Mis bots en Telegram" onClick={manage}/>{bots.map(member=>{const admin=member.admin===true;return <button key={member.id} type="button" className="sender-row" disabled={busy} onClick={()=>setPicked(member)}><span className="sender-mark"><Bot size={16}/></span><span className="sender-text"><strong>{member.name}</strong><small>{member.status}</small></span>{!admin&&<span className="sender-flag">Requiere ser administrador</span>}{busy?null:<ChevronRight size={16}/>}</button>;})}{delegable&&<button type="button" className="secondary full" disabled={busy} onClick={()=>setAdding(true)}><Plus size={16}/>Añadir un bot propio como administrador</button>}{!delegable&&<p className="settings-note">Telegram no concede a esta cuenta permiso para promover administradores en este chat, así que WRGram no puede añadir bots con rol. Pídeselo a un administrador del chat.</p>}</div>;
}
function ChatBotAdder({chat,available,run,done}:{chat:Chat;available:GroupAdminRights;run:Run;done():void}){
  const [bots,setBots]=useState<OwnedBot[]>();const [failed,setFailed]=useState(false);const [picked,setPicked]=useState<OwnedBot>();const [defaults,setDefaults]=useState<GroupAdminRights>();const [notice,setNotice]=useState('');const [busy,setBusy]=useState(false);
  useEffect(()=>{let current=true;setBots(undefined);setFailed(false);void run<OwnedBot[]>('chat.bot.owned').then(value=>{if(!current)return;if(!value){setFailed(true);return;}setBots(value.filter(bot=>bot.canJoinGroups));});return()=>{current=false;};},[run]);
  useEffect(()=>{if(!picked)return;let current=true;setDefaults(undefined);const channel=chat.type==='channel';void run<BotDefaultRights>('chat.bot.defaults',{botUserId:picked.id,channel}).then(value=>{if(!current)return;setDefaults(value&&value.known?(channel?value.channel:value.group)??NO_ADMIN_RIGHTS:NO_ADMIN_RIGHTS);});return()=>{current=false;};},[picked,chat.type,run]);
  async function grant(rights:GroupAdminRights){if(busy||!picked)return;setBusy(true);setNotice('');const applied=await run<boolean>('chat.bot.add',{id:chat.id,botUserId:picked.id,...rights});setBusy(false);
    if(applied===undefined){setNotice('Telegram no confirmó el cambio. Revisa la lista de miembros antes de repetirlo.');return;}
    if(applied===false){setNotice('Cancelaste la confirmación nativa. No se cambió nada en Telegram.');return;}
    done();}
  const label=(bot:OwnedBot)=>bot.username?'@'+bot.username:bot.name||'un bot de esta cuenta';
  if(picked){
    if(!defaults)return <p>Consultando los permisos que {label(picked)} declara por defecto…</p>;
    return <div className="sender-list"><p className="settings-note">{label(picked)} se añadirá a «{chat.title}» con los permisos que elijas. Telegram rellena la selección con los valores que su dueño dejó en @BotFather y solo puedes conceder los que tú también tienes.</p>{notice&&<div className="inline-warning" role="status"><Info size={15}/><span>{notice}</span></div>}{busy&&<p>Telegram está aplicando el cambio…</p>}<AdminRightsEditor available={available} initial={defaults} editing={false} save={rights=>void grant(rights)}/><button type="button" className="text-button" disabled={busy} onClick={()=>{setPicked(undefined);setDefaults(undefined);setNotice('');}}>Elegir otro bot</button></div>;
  }
  if(failed)return <p className="settings-note">Telegram no devolvió los bots de esta cuenta. La Bot API y @BotFather siguen siendo la referencia para crear un bot o recuperarle el token.</p>;
  if(!bots)return <p>Consultando los bots que pertenecen a esta cuenta…</p>;
  if(!bots.length)return <p className="settings-note">Esta cuenta no tiene bots que puedan unirse a grupos. Créoalo primero en @BotFather y activa «Add to groups» si quieres publicarlo aquí.</p>;
  return <div className="sender-list"><p className="settings-note">Bots propiedad de esta cuenta. Al elegir uno, Telegram indica los permisos que ese bot acepta por defecto en este tipo de chat.</p>{notice&&<div className="inline-warning" role="status"><Info size={15}/><span>{notice}</span></div>}{bots.map(bot=><div className="session-item" key={bot.id}><strong>{label(bot)}</strong>{!bot.owned&&<small>Bot gestionado, no creado por esta cuenta</small>}<div className="topic-actions"><button type="button" className="text-button" disabled={busy} onClick={()=>{setPicked(bot);setNotice('');}}>Añadir con permisos</button></div></div>)}</div>;
}
function ChatBotPanel({chat,account,run,web,done}:{chat:Chat;account:BotAccount;run:Run;web:boolean;done(message:string):void}){
  const [text,setText]=useState('');const [silent,setSilent]=useState(false);const [preview,setPreview]=useState(true);
  const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');const [tuning,setTuning]=useState(false);const [forgetting,setForgetting]=useState(false);const [dropping,setDropping]=useState('');
  const [posts,setPosts]=useState<BotPost[]>();const [postsFailed,setPostsFailed]=useState(false);const [tick,setTick]=useState(0);const [editing,setEditing]=useState<BotPost>();const [rowBusy,setRowBusy]=useState('');
  const label=account.username?'@'+account.username:account.name||'el bot';
  useEffect(()=>{let current=true;setPosts(undefined);setPostsFailed(false);void run<BotPost[]>('bot.posts',{id:chat.id}).then(value=>{if(!current)return;if(!value){setPostsFailed(true);return;}setPosts(value);});return()=>{current=false;};},[chat.id,run,tick]);
  function refreshed(message:string){setNotice(message);setDropping('');setTick(value=>value+1);} function drop(post:BotPost){if(!web){void act(post,'delete');return;}setNotice('');setDropping(current=>current===post.id?'':post.id);} // Android pregunta el borrado en su `Dialogs` nativo (`NativeBridge.java:2805`) y por eso su brazo puede devolver «cancelado»; la web no tiene diálogo de puente, así que la confirmación vive dentro de la fila con las mismas dos frases y el brazo solo devuelve `true` o falla.
  async function publish(){const body=text.trim();if(!body||busy)return;const formatted=parseFormatting(body);setBusy(true);setNotice('');
    if(editing){const saved=await run<boolean>('bot.edit',{id:chat.id,messageId:editing.id,text:formatted.text,entities:formatted.entities,preview});setBusy(false);if(saved){setEditing(undefined);setText('');refreshed('La Bot API reemplazó el texto de esa publicación.');return;}setNotice('La Bot API no confirmó la edición. Revisa la publicación antes de reintentar.');return;}
    const sent=await run<BotPublished>('bot.publish',{id:chat.id,text:formatted.text,entities:formatted.entities,silent,preview});setBusy(false);
    if(sent){setText('');refreshed(`Publicado en “${chat.title}” mediante ${label}.`);return;}setNotice('La Bot API no confirmó la publicación. Revisa el chat antes de reintentar: el texto podría haberse enviado igual.');}
  async function act(post:BotPost,action:'pin'|'unpin'|'delete'){if(busy||rowBusy)return;setRowBusy(`${post.id}:${action}`);setNotice('');
    const ok=action==='pin'?await run<boolean>('bot.pin',{id:chat.id,messageId:post.id,silent}):action==='unpin'?await run<boolean>('bot.unpin',{id:chat.id,messageId:post.id}):await run<boolean>('bot.delete',{id:chat.id,messageId:post.id});
    setRowBusy('');
    if(ok===undefined){setNotice(action==='delete'?'La Bot API no confirmó el borrado. Revisa el chat antes de repetirlo.':'La Bot API no confirmó el fijado. Revisa la cabecera del chat antes de repetirlo.');return;}
    if(ok===false){setNotice('Cancelaste la confirmación nativa. No se cambió nada en el chat.');return;}
    if(action==='delete'&&editing?.id===post.id){setEditing(undefined);setText('');}
    refreshed(action==='delete'?'La Bot API borró esa publicación del chat.':action==='pin'?'Esa publicación quedó fijada en la cabecera del chat.':'Se quitó el fijado de esa publicación.');}
  async function withdraw(){if(busy||!account.botUserId)return;setBusy(true);setNotice('');
    const gone=await run<boolean>('chat.bot.remove',{id:chat.id,botUserId:account.botUserId});setBusy(false);
    if(gone===undefined){setNotice('Telegram no confirmó la salida del bot. Revisa la lista de miembros antes de repetirla.');return;}
    if(gone===false){setNotice('Cancelaste la confirmación nativa. No se cambió nada en Telegram.');return;}
    done(`${label} dejó de ser administrador y salió de “${chat.title}”. Conserva lo ya publicado y el token sigue cifrado${web?' en el servidor de WRGram':' en este teléfono'}.`);}
  async function forget(){if(busy)return;setBusy(true);setNotice('');const gone=await run<boolean>('bot.forget');setBusy(false);setForgetting(false);if(gone){done(web?'Se olvidó el token del bot del servidor de WRGram.':'Se olvidó el token del bot en este teléfono.');return;}setNotice('No se pudo borrar el token guardado.');}
  return <div className="bot-panel"><p className="settings-note">Publicando como {label} en “{chat.title}”. El mensaje lo firma el bot, no tu cuenta, y Telegram lo sirve como un mensaje normal del bot.</p>{notice&&<div className="inline-warning" role="status"><Info size={15}/><span>{notice}</span></div>}
    {editing&&<div className="bot-editing"><strong>Editando una publicación existente</strong><p><FormattedText text={editing.text} entities={editing.entities}/></p><small>Escribe el texto nuevo: la Bot API lo sustituye por completo y el formato anterior no se copia al campo.</small></div>}
    <label className="field-label">{editing?'Texto nuevo de la publicación':'Texto de la publicación'}<textarea rows={4} maxLength={4096} value={text} onChange={event=>setText(event.target.value)} disabled={busy} spellCheck={false}/></label>
    <p className="settings-note">Admite marcas de formato: <code>**negrita**</code>, <code>__cursiva__</code>, <code>~~tachado~~</code>, <code>||spoiler||</code>, <code>`código`</code>, un bloque entre tres acentos graves y <code>[texto](https://enlace)</code>.</p>
    <label className="toggle-row"><span><strong>Sin notificación</strong><small>{editing?'La Bot API no admite cambiar el aviso al editar una publicación.':'El chat no recibe aviso sonoro cuando llega la publicación.'}</small></span><input type="checkbox" checked={silent} disabled={!!editing||busy} onChange={event=>setSilent(event.target.checked)}/><span className="switch" aria-hidden="true"/></label>
    <label className="toggle-row"><span><strong>Vista previa del enlace</strong><small>Desactivada, la Bot API oculta la miniatura del primer enlace.</small></span><input type="checkbox" checked={preview} disabled={busy} onChange={event=>setPreview(event.target.checked)}/><span className="switch" aria-hidden="true"/></label>
    <div className="modal-actions">{editing&&<button type="button" className="secondary" disabled={busy} onClick={()=>{setEditing(undefined);setText('');setNotice('');}}>Cancelar edición</button>}<button type="button" className="primary" disabled={busy||!text.trim()} onClick={()=>void publish()}>{busy?<LoaderCircle size={16} className="spin"/>:<Send size={16}/>}{editing?'Guardar cambios':'Publicar con el bot'}</button></div>
    <div className="bot-tuning"><button type="button" className="text-button" disabled={busy} onClick={()=>{setTuning(value=>!value);setForgetting(false);}}>{tuning?'Ocultar opciones del bot':'Opciones del bot'}</button>{tuning&&<div className="bot-tuning-actions">{account.botUserId&&<button type="button" className="text-button text-danger" disabled={busy} onClick={()=>void withdraw()}><X size={15}/>Quitar {label} del chat</button>}{forgetting?<><button type="button" className="secondary" disabled={busy} onClick={()=>setForgetting(false)}>Cancelar</button><button type="button" className="danger" disabled={busy} onClick={()=>void forget()}>{busy?<LoaderCircle size={16} className="spin"/>:<Trash2 size={16}/>}Olvidar el token</button></>:<button type="button" className="text-button text-danger" disabled={busy} onClick={()=>setForgetting(true)}><Trash2 size={15}/>{web?'Olvidar el token del servidor':'Olvidar el token en este teléfono'}</button>}<p className="settings-note">Quitar del chat baja al bot de administrador y lo saca: conserva lo ya publicado y puedes volver a añadirlo con permisos. Banear en Miembros es lo que borra su historial. Olvidar el token solo borra el secreto guardado {web?'en el servidor de WRGram, no en tu navegador':'en este teléfono'} y no afecta a Telegram.</p></div>}</div>
    <div className="bot-posts"><p className="settings-note">Últimas publicaciones de texto de {label} en este chat, leídas desde Telegram. Sobre ellas puedes editar, fijar, desfijar o borrar.</p>{postsFailed&&<p className="settings-note">Telegram no devolvió las publicaciones del bot: tu cuenta necesita acceso al historial de este chat. Mientras tanto, publicar sigue funcionando igual.</p>}{!postsFailed&&!posts&&<p className="settings-note">Consultando las publicaciones de {label}…</p>}{posts&&!posts.length&&<p className="settings-note">{label} todavía no tiene mensajes de texto en «{chat.title}».</p>}{(posts||[]).map(post=><div className="bot-post" key={post.id}><p className="bot-post-text"><FormattedText text={post.text} entities={post.entities}/>{post.pinned&&<span className="bot-post-flag"><Pin size={11}/>Fijado</span>}</p><small>{new Date(post.date*1000).toLocaleString('es',{dateStyle:'medium',timeStyle:'short'})}</small><div className="topic-actions"><button type="button" className="text-button" disabled={busy||!!rowBusy} onClick={()=>{setEditing(post);setText('');setNotice('');}}><Pencil size={13}/>Editar</button>{post.pinned?<button type="button" className="text-button" disabled={busy||!!rowBusy} onClick={()=>void act(post,'unpin')}>Desfijar</button>:<button type="button" className="text-button" disabled={busy||!!rowBusy} onClick={()=>void act(post,'pin')}><Pin size={13}/>Fijar</button>}{dropping===post.id&&web?<span className="bot-drop-ask"><small><strong>{BOT_DROP_TITLE}</strong> {BOT_DROP_BODY}</small><button type="button" className="secondary" disabled={busy||!!rowBusy} onClick={()=>setDropping('')}>Cancelar</button><button type="button" className="danger" disabled={busy||!!rowBusy} onClick={()=>void act(post,'delete')}><Trash2 size={13}/>Borrar</button></span>:<button type="button" className="text-button text-danger" disabled={busy||!!rowBusy} onClick={()=>drop(post)}><Trash2 size={13}/>Borrar</button>}{rowBusy.startsWith(`${post.id}:`)&&<LoaderCircle size={14} className="spin"/>}</div></div>)}</div></div>;
}
function GroupPermissionsEditor({initial,save}:{initial:GroupPermissions;save(value:GroupPermissions):void}){const [value,setValue]=useState(initial);return <div className="group-permissions-editor"><p className="settings-note">Controla las reglas predeterminadas de los miembros normales. No cambia administradores ni concede derechos de administrador.</p>{GROUP_PERMISSION_FIELDS.map(([key,label,description])=><label className="toggle-row" key={key}><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={value[key]} onChange={event=>setValue(current=>({...current,[key]:event.target.checked}))}/><span className="switch" aria-hidden="true"/></label>)}<button className="primary full" onClick={()=>save(value)}>Guardar permisos en Telegram</button></div>;}

 function Auth({state,run}:{state:State;run:Run}){
  const {t}=useLanguage();
  const [value,setValue]=useState(''),[consent,setConsent]=useState(false),[first,setFirst]=useState(''),[last,setLast]=useState(''),[stage,setStage]=useState<'password'|'recover'>('password'),[recoverCode,setRecoverCode]=useState(''),[newPassword,setNewPassword]=useState(''),[hint,setHint]=useState(''),[accounts,setAccounts]=useState<{slot:string;name:string;ready:boolean;active:boolean}[]>([]);
  useEffect(()=>{setValue('');setFirst('');setLast('');setStage('password');setRecoverCode('');setNewPassword('');setHint('');},[state.auth]);
  useEffect(()=>{void run<{slot:string;name:string;ready:boolean;active:boolean}[]>('accounts.list').then(value=>value&&setAccounts(value));},[state.selfId,state.ready]);const desktop=state.platform==='desktop';
  const web=state.platform==='web';
  const previous=accounts.find(account=>account.ready&&!account.active);
  const title=state.auth==='phone'?'Tu número de teléfono':state.auth==='code'?'Revisa tu Telegram':state.auth==='email'?'Tu correo electrónico':state.auth==='emailCode'?'Revisa tu correo':state.auth==='registration'?'Completa tu perfil':state.auth==='password'?'Un paso más para entrar':state.auth==='qr'?'Conecta con código QR':'Todo tu Telegram. Más tuyo.';
  const caption=state.auth==='code'?'Introduce el código que te envió Telegram. No lo compartas con nadie.':state.auth==='email'?'Telegram enviará un código a este correo para confirmar que es tuyo.':state.auth==='emailCode'?`Introduce el código enviado a ${state.authEmailPattern||'tu correo'}. No lo compartas con nadie.`:state.auth==='registration'?'Es tu primera vez en Telegram: acepta los términos y escribe tu nombre para crear la cuenta.':state.auth==='password'?'Introduce tu contraseña de verificación en dos pasos.':state.auth==='qr'?'Abre Telegram en tu otro dispositivo: Ajustes → Dispositivos → Vincular dispositivo y escanea este código.':state.auth==='phone'?'Usa tu número o vincula la cuenta escaneando un QR desde otro Telegram.':'Tus conversaciones de siempre, en un espacio diseñado para ti. Cliente independiente, no oficial.';
  const canQr=['phone','code','email','emailCode','password','registration'].includes(state.auth);
  function send(event:React.FormEvent){event.preventDefault();const input=value;setValue('');void run('authenticate',{value:input});}
  function recover(){setStage('recover');void run('auth.recover.request');}
  function resetRecovery(event:React.FormEvent){event.preventDefault();void run('auth.recover.reset',{code:recoverCode,password:newPassword,hint});}
  return <div className="auth-screen">{previous&&<button type="button" className="auth-close" onClick={()=>void run('accounts.switch',{slot:previous.slot})}><ArrowLeft size={15}/>Volver a {previous.name||'mi cuenta'}</button>}<div className="auth-decoration"><span/><span/><span/></div><div className="auth-card"><Brand/><span className="eyebrow">BIENVENIDO A WRGRAM</span><h2>{t(title)}</h2><p>{t(caption)}</p>{!state.consent||state.auth==='closed'||state.auth==='welcome'?<><label className="consent-check"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/><span>{web?'Acepto iniciar una sesión real de Telegram en el servidor de WRGram.':'Acepto iniciar una sesión real de Telegram en este dispositivo.'}</span></label><button className="primary full" disabled={!consent||!native} onClick={()=>void run('connect')}>Continuar con Telegram<ArrowRight size={18}/></button></>:state.auth==='qr'?<div className="qr-login"><div className="qr-frame">{state.qrImage?<img src={state.qrImage} alt="Código QR temporal de inicio de sesión de Telegram"/>:<LoaderCircle className="spin"/>}</div><p>Este QR es temporal. Solo escanéalo desde Telegram oficial en un dispositivo que controles. No compartas una captura ni el enlace.</p><button className="text-button" onClick={()=>void run('logout')}>Cancelar acceso</button></div>:(state.auth==='password'&&stage==='recover')?<form className="auth-recovery" onSubmit={resetRecovery}><p className="auth-hint">Te enviamos un código{state.authRecoveryPattern?` a ${state.authRecoveryPattern}`:''}. Escribe el código, una contraseña nueva y una pista opcional.</p><label className="field-label">Código de recuperación<input autoComplete="off" autoCorrect="off" spellCheck={false} type="text" inputMode="numeric" value={recoverCode} onChange={event=>setRecoverCode(event.target.value)} disabled={state.busy} maxLength={32}/></label><label className="field-label">Nueva contraseña 2FA<input autoComplete="new-password" autoCorrect="off" spellCheck={false} type="password" value={newPassword} onChange={event=>setNewPassword(event.target.value)} disabled={state.busy} maxLength={256}/></label><label className="field-label">Pista (opcional)<input autoComplete="off" type="text" value={hint} onChange={event=>setHint(event.target.value)} disabled={state.busy} maxLength={64}/></label><button className="primary full" disabled={state.busy||!recoverCode.trim()||!newPassword}>{state.busy?<LoaderCircle className="spin" size={18}/>:<>Guardar contraseña<ArrowRight size={18}/></>}</button><button type="button" className="text-button" disabled={state.busy} onClick={()=>setStage('password')}>Volver a la contraseña</button></form>:['phone','code','email','emailCode','password'].includes(state.auth)?<form onSubmit={send}><label className="field-label">{state.auth==='phone'?'Teléfono con prefijo internacional':state.auth==='code'?'Código de acceso':state.auth==='email'?'Correo electrónico':state.auth==='emailCode'?'Código recibido por correo':'Contraseña 2FA'}<input autoComplete="off" autoCorrect="off" spellCheck={false} type={state.auth==='password'?'password':state.auth==='phone'?'tel':state.auth==='email'?'email':'text'} inputMode={state.auth==='code'||state.auth==='emailCode'?'numeric':state.auth==='email'?'email':undefined} placeholder={state.auth==='phone'?'+56 9 1234 5678':state.auth==='code'?'Código recibido':state.auth==='email'?'tu@correo.com':state.auth==='emailCode'?'Código del correo':'Tu contraseña'} value={value} onChange={event=>setValue(event.target.value)} disabled={state.busy} maxLength={state.auth==='password'?256:state.auth==='email'?254:32}/></label>{state.auth==='password'&&state.authHint&&<p className="auth-hint">Pista: {state.authHint}</p>}{state.auth==='emailCode'&&state.authCodeLength?<p className="auth-hint">El código tiene {state.authCodeLength} caracteres.</p>:null}<button className="primary full" disabled={state.busy||!value.trim()}>{state.busy?<LoaderCircle className="spin" size={18}/>:<>Continuar<ArrowRight size={18}/></>}</button>{!desktop&&state.auth==='password'&&state.authRecoveryAvailable&&<button type="button" className="text-button" disabled={state.busy} onClick={recover}>Recuperar contraseña por correo</button>}{!desktop&&(state.auth==='code'||state.auth==='emailCode')&&<button type="button" className="text-button" disabled={state.busy} onClick={()=>void run('auth.resend')}>Reenviar código</button>}{canQr&&!desktop&&<button type="button" className="text-button" disabled={state.busy} onClick={()=>void run('authenticate.qr')}>Iniciar sesión con QR</button>}<button type="button" className="text-button" onClick={()=>void run('logout')}>Cancelar acceso</button></form>:state.auth==='registration'?<form onSubmit={event=>{event.preventDefault();void run('auth.register',{firstName:first,lastName:last});}}><label className="field-label">Nombre<input autoComplete="given-name" type="text" value={first} onChange={event=>setFirst(event.target.value)} disabled={state.busy} maxLength={64}/></label><label className="field-label">Apellido (opcional)<input autoComplete="family-name" type="text" value={last} onChange={event=>setLast(event.target.value)} disabled={state.busy} maxLength={64}/></label>{state.authTerms&&<details className="auth-terms"><summary>Términos de servicio de Telegram</summary><p>{state.authTerms}</p></details>}{state.authMinAge?<p className="auth-hint">Debes tener al menos {state.authMinAge} años para registrarte.</p>:null}<button className="primary full" disabled={state.busy||!first.trim()}>{state.busy?<LoaderCircle className="spin" size={18}/>:<>Crear cuenta<ArrowRight size={18}/></>}</button>{!desktop&&<button type="button" className="text-button" disabled={state.busy} onClick={()=>void run('authenticate.qr')}>Vincular con QR en su lugar</button>}<button type="button" className="text-button" onClick={()=>void run('logout')}>Cancelar acceso</button></form>:<div className="connecting"><LoaderCircle className="spin"/>Preparando conexión segura…<button className="text-button" onClick={()=>void run('logout')}>Cancelar</button></div>}{state.notice&&<p className="auth-hint" role="status">{state.notice}</p>}{state.error&&<p className="auth-error" role="alert">{state.error}</p>}<LanguageSettings/><div className="auth-trust"><ShieldCheck size={17}/><span>{web?<>La sesión se guarda cifrada en el servidor de WRGram.<br/>El servidor se conecta a Telegram por ti.</>:<>Sesión cifrada en tu dispositivo.<br/>Conexión directa a Telegram, sin intermediarios.</>}</span></div></div><footer>WRGram {state.version} · 17 años o más · No afiliado a Telegram</footer></div>;}

/**
 * La huella del formato del borrador. Van todas las marcas que el compositor escribe, no solo los
 * emojis: si no, un negrita local se parecería a un borrador sin formato y la copia local se
 * descartaría antes de que Telegram la confirmara.
 */
function draftFormatKey(entities:TextEntity[]) {
  return entities.filter(entity=>COMPOSER_TYPES.has(entity.type)).map(entity=>`${entity.type}:${entity.offset}:${entity.length}:${entity.url??''}:${entity.customEmojiId??''}`).join('|');
}
