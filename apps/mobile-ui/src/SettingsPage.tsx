import { useEffect, useRef, useState } from 'react';
import { AndroidSettingsIndex } from './AndroidShell';
import { Activity, ArrowLeft, ArrowRight, Bell, Bot, Briefcase, Check, Crown, Download, FileText, Gift, KeyRound, LoaderCircle, LockKeyhole, LogOut, Megaphone, Pause, Phone, Play, Plus, RefreshCw, Search, ShieldCheck, Smile, Star, Sun, Users, X } from 'lucide-react';
import { native } from './bridge';
import type { AdsReward, AdsStatus } from './ads';
import { overlayCount } from './dialogs';
import type { Chat, Contact, ContactSync, PasswordState, PrivacySetting, SecurityStatus, State } from './contract';
import { releaseNotesFor } from './releaseNotes';
import { ProxySettings, StickerPacks, StorageSettings } from './BatchPanels';
import { StarsWallet } from './StarsPanels';
import { DownloadRules, DownloadsQueue } from './DownloadsPanels'; import { DownloadDisplaySettings } from './DownloadProgress';
import { BusinessSettings } from './BusinessPanels';
import { PremiumPanel } from './PremiumPanels';
import { GiftsPanel } from './GiftsPanel';
import { starCount } from './starsModel';
import { AppearanceSettings } from './AppearanceSettings';
import { LanguageSettings, TranslationSettings } from './LanguageSettings';
import { useLanguage } from './language';
import { FolderLinks } from './FolderLinks';
import './settings-tgx.css'; import { transferSize } from './transferSize';
import { PwaPanel } from './PwaPanel'; import { UpdateProgress } from './UpdateProgress';
import { MediaView } from './MediaView';
import { EmojiStatusSettings } from './EmojiStatusSettings';
import { BlockedSettings } from './BlockedSettings';
import { NotificationScopesPanel } from './NotificationScopesPanel';
import { SponsoredSettings } from './SponsoredSettings';
import { AutoDeleteSettings } from './AutoDeleteSettings';
import { RecoveryEmailSettings } from './RecoveryEmailSettings';
import { SettingsPrivacyLink } from './SettingsPrivacyLink';import { CallLogPanel } from './CallLogPanel';
type Run=<T=unknown>(method:string,params?:Record<string,unknown>)=>Promise<T|undefined>;
interface Account {slot:string;name:string;ready:boolean;active:boolean}
interface PushStatus {configured:boolean;missing?:string;enabled:boolean;permission:boolean;provider?:string;registered:boolean;status:string;publicKey?:string}
interface DownloadStatus {paused:boolean;totalCount:number;totalSize:number;downloadedSize:number}
const sizeText=transferSize;

function Section({icon,title,description,children}:{icon:React.ReactNode;title:string;description:string;children:React.ReactNode}){const {t}=useLanguage();return <section className="settings-group"><header className="settings-group-heading"><span className="setting-icon">{icon}</span><span><strong>{t(title)}</strong><small>{t(description)}</small></span></header>{children}</section>;}
function Toggle({label,description,checked,disabled=false,change}:{label:string;description:string;checked:boolean;disabled?:boolean;change(value:boolean):void}){return <label className={`toggle-row ${disabled?'is-disabled':''}`}><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={checked} disabled={disabled} onChange={event=>change(event.target.checked)}/><span className="switch" aria-hidden="true"/></label>;}
interface FolderInfo{id:number;title:string;shareable:boolean;hasLinks:boolean}
type FolderDraft={id:number;title:string;shareable:boolean;includeContacts:boolean;includeNonContacts:boolean;includeBots:boolean;includeGroups:boolean;includeChannels:boolean;excludeMuted:boolean;excludeRead:boolean;excludeArchived:boolean;included:string[];excluded:string[];pinned:string[]};
const emptyFolder:FolderDraft={id:0,title:'',shareable:false,includeContacts:true,includeNonContacts:true,includeBots:true,includeGroups:true,includeChannels:true,excludeMuted:false,excludeRead:false,excludeArchived:false,included:[],excluded:[],pinned:[]};
type FolderList='included'|'excluded'|'pinned';
const FOLDER_LISTS:[FolderList,string][]=[['included','Incluir'],['excluded','Excluir'],['pinned','Fijar']];
function FolderSettings({run,ready,chats}:{run:Run;ready:boolean;chats:Chat[]}){
  const [managingLinks,setManagingLinks]=useState(false);
  const [folders,setFolders]=useState<FolderInfo[]>([]),[draft,setDraft]=useState<FolderDraft>(),[pick,setPick]=useState(''),[link,setLink]=useState(''),[join,setJoin]=useState(''),[busy,setBusy]=useState(false),[confirming,setConfirming]=useState(false),[list,setList]=useState<FolderList>('included'),[tags,setTags]=useState<boolean>(),[count,setCount]=useState<number>();
  const load=()=>void run<FolderInfo[]>('folders.list').then(value=>value&&setFolders(value));
  useEffect(()=>{
    if(!(native&&ready))return;
    load();
    void run<{enabled:boolean}>('chat.folderTags').then(state=>state&&setTags(state.enabled));
  },[ready]);
  function create(){setManagingLinks(false);setLink('');setConfirming(false);setPick('');setCount(undefined);setList('included');setDraft({...emptyFolder});}
  function edit(folder:FolderInfo){setManagingLinks(false);setLink('');setConfirming(false);setPick('');setCount(undefined);setList('included');setBusy(true);void run<FolderDraft>('folders.get',{id:folder.id}).then(value=>{if(value)setDraft({...value,included:value.included??[],excluded:value.excluded??[],pinned:value.pinned??[]});return run<{count:number}>('chat.folderCount',{id:folder.id}).then(total=>setCount(total?.count));}).finally(()=>setBusy(false));}
  function toggleChat(id:string){setDraft(current=>current&&{...current,[list]:current[list].includes(id)?current[list].filter(value=>value!==id):[...current[list],id]});}
  function toggleTags(value:boolean){setBusy(true);void run<{enabled:boolean}>('chat.folderTags',{enabled:value}).then(state=>state&&setTags(state.enabled)).finally(()=>setBusy(false));}
  function save(){if(!draft||!draft.title.trim())return;setBusy(true);void run('folders.save',draft).then(done=>{if(done!==undefined){setDraft(undefined);load();}}).finally(()=>setBusy(false));}
  function remove(){if(!draft)return;if(!confirming){setConfirming(true);return;}setBusy(true);void run('folders.delete',{id:draft.id}).then(done=>{if(done){setDraft(undefined);load();}}).finally(()=>setBusy(false));}
  function share(){if(!draft||draft.id===0)return;setBusy(true);void run<{link:string;name:string}|false>('folders.link',{id:draft.id,name:draft.title.trim()}).then(value=>{if(value){setLink(value.link);setManagingLinks(false);}}).finally(()=>setBusy(false));}
  function joinFolder(){if(!join.trim())return;setBusy(true);void run('folders.join',{link:join.trim()}).then(done=>{if(done){setJoin('');load();}}).finally(()=>setBusy(false));}
  if(!ready)return <p className="settings-note">Inicia sesión para administrar las carpetas reales de Telegram.</p>;
  if(draft)return <div className="folder-editor">
    <label className="folder-field"><span>Nombre (máx. 12)</span><input maxLength={12} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
    <div className="folder-toggles">{([['includeContacts','Contactos'],['includeNonContacts','No contactos'],['includeGroups','Grupos'],['includeChannels','Canales'],['includeBots','Bots'],['excludeMuted','Ocultar silenciados'],['excludeRead','Ocultar leídos'],['excludeArchived','Ocultar archivados']] as [keyof FolderDraft,string][]).map(([key,label])=><label key={key} className="folder-toggle"><input type="checkbox" checked={!!draft[key]} onChange={event=>setDraft({...draft,[key]:event.target.checked})}/><span>{label}</span></label>)}</div>
    <div className="folder-chats"><div className="folder-chats-head"><strong>{list==='included'?`Chats incluidos (${draft.included.length})`:list==='excluded'?`Chats excluidos (${draft.excluded.length})`:`Chats fijados (${draft.pinned.length})`}</strong><input placeholder="Filtrar chats" value={pick} onChange={event=>setPick(event.target.value)}/></div>
    <div className="segmented folder-lists" role="group" aria-label="Lista de chats de la carpeta">{FOLDER_LISTS.map(([key,label])=><button type="button" key={key} aria-pressed={list===key} className={list===key?'selected':''} disabled={busy} onClick={()=>setList(key)}>{label}</button>)}</div>
    <div className="folder-chat-list">{chats.filter(chat=>!pick.trim()||chat.title.toLowerCase().includes(pick.trim().toLowerCase())).slice(0,120).map(chat=><label key={chat.id} className="folder-chat"><input type="checkbox" checked={draft[list].includes(chat.id)} onChange={()=>toggleChat(chat.id)}/><span>{chat.title}</span></label>)}</div>
    {count!==undefined&&count>0&&<p className="settings-note" role="status">La versión guardada de esta carpeta muestra {count} chats hoy.</p>}
    </div>
    {draft.id>0&&<div className="settings-actions"><button className="secondary" disabled={busy} onClick={share}>Crear enlace para compartir</button>{confirming?<button className="danger" disabled={busy} onClick={remove}>Confirmar eliminación</button>:<button className="secondary" disabled={busy} onClick={remove}>Eliminar carpeta</button>}</div>}
    {link&&<div className="folder-link"><input readOnly value={link} onFocus={event=>event.currentTarget.select()}/><button className="secondary" onClick={()=>void run('clipboard.copy',{text:link})}>Copiar</button></div>}
    {draft.id>0&&<button type="button" className="secondary" disabled={busy} aria-expanded={managingLinks} onClick={()=>setManagingLinks(!managingLinks)}>{managingLinks?'Ocultar enlaces':'Administrar enlaces existentes'}</button>}
    {draft.id>0&&managingLinks&&<FolderLinks key={draft.id} id={draft.id} run={run}/>}
    <div className="settings-actions"><button className="primary" disabled={busy||!draft.title.trim()} onClick={save}>{draft.id===0?'Crear carpeta':'Guardar cambios'}</button><button className="secondary" disabled={busy} onClick={()=>setDraft(undefined)}>Cancelar</button></div>
  </div>;
  return <div className="folder-admin"><Toggle label="Etiquetas de carpetas" description={tags===undefined?'Consultando Telegram…':'Muestra la etiqueta de cada carpeta sobre la lista de chats; requiere Telegram Premium.'} checked={!!tags} disabled={busy||tags===undefined} change={toggleTags}/><div className="settings-options">{folders.map(folder=><button key={folder.id} className="settings-option" disabled={busy} onClick={()=>edit(folder)}><span className="settings-option-icon"><FolderIcon/></span><span><strong>{folder.title}</strong><small>{folder.shareable?'Compartible por enlace':'Privada'}{folder.hasLinks?' · con enlaces activos':''}</small></span><ArrowRight size={17}/></button>)}{!folders.length&&<p className="settings-note">Aún no hay carpetas en esta cuenta.</p>}</div><div className="settings-actions"><button className="primary" disabled={busy} onClick={create}><Plus size={16}/>Nueva carpeta</button></div><div className="folder-join"><input placeholder="t.me/addlist/…" value={join} onChange={event=>setJoin(event.target.value)}/><button className="secondary" disabled={busy||!join.trim()} onClick={joinFolder}>Añadir carpeta por enlace</button></div></div>;
}
function FolderIcon(){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>;}
const privacyLabels:Record<string,string>={status:'Estado en línea',profilePhoto:'Foto de perfil',phone:'Número de teléfono',bio:'Biografía',birthdate:'Cumpleaños',forwards:'Enlace al reenviar',calls:'Llamadas',voiceMessages:'Voz y videomensajes',invites:'Invitaciones a grupos',findPhone:'Encontrado por teléfono',p2p:'Llamadas entre iguales',noPaidMessages:'Mensajes sin pago',savedMusic:'Música en el perfil',starGiftsAutoSave:'Guardar regalos en el perfil'};
function PasswordSettings({run,ready}:{run:Run;ready:boolean}){
  const [value,setValue]=useState<PasswordState>(),[current,setCurrent]=useState(''),[next,setNext]=useState(''),[repeat,setRepeat]=useState(''),[hint,setHint]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirming,setConfirming]=useState(false);
  const load=()=>{if(!ready)return;setBusy(true);setError('');void run<PasswordState>('password.state').then(state=>{if(state)setValue(state);else setError('No se pudo consultar la contraseña de dos pasos.');}).finally(()=>setBusy(false));};
  useEffect(()=>{load();},[ready]);
  function change(remove=false){
    if(!remove&&next!==repeat){setError('La nueva contraseña y su repetición no coinciden.');return;}
    setBusy(true);setError('');
    void run<PasswordState>('password.set',{current,next:remove?'':next,hint,confirmRemove:remove}).then(state=>{
      if(state){setValue(state);setCurrent('');setNext('');setRepeat('');setHint('');setConfirming(false);}
    }).catch(failure=>setError(failure instanceof Error?failure.message:'No se pudo cambiar la contraseña.')).finally(()=>setBusy(false));
  }
  if(!ready)return <p className="settings-note">Inicia sesión para administrar la contraseña de dos pasos de Telegram.</p>;
  if(!value)return <p className="settings-note">{busy?'Consultando Telegram…':error||'Sin datos de la contraseña de dos pasos.'}</p>;
  return <div className="password-admin">
    <p className="settings-note">{value.hasPassword?`Contraseña de dos pasos activa.${value.hint?` Pista: ${value.hint}`:''}`:'Esta cuenta no tiene contraseña de dos pasos.'}{value.hasRecoveryEmail?' Tiene un correo de recuperación configurado.':''}{value.pendingReset?` Podrá restablecerse el ${new Date(value.pendingReset*1000).toLocaleString('es')}.`:''}</p>
    <label className="field-label">Contraseña actual<input type="password" autoComplete="current-password" maxLength={256} value={current} onChange={event=>setCurrent(event.target.value)}/></label>
    <label className="field-label">Nueva contraseña<input type="password" autoComplete="new-password" maxLength={256} value={next} onChange={event=>setNext(event.target.value)}/></label>
    <label className="field-label">Repite la nueva contraseña<input type="password" autoComplete="new-password" maxLength={256} value={repeat} onChange={event=>setRepeat(event.target.value)}/></label>
    <label className="field-label">Pista (opcional)<input maxLength={64} value={hint} onChange={event=>setHint(event.target.value)}/></label>
    {error&&<p className="settings-note settings-error">{error}</p>}
    <div className="settings-actions"><button className="primary" disabled={busy||!next.trim()} onClick={()=>change(false)}>{busy?<LoaderCircle className="spin" size={16}/>:<KeyRound size={16}/>}{value.hasPassword?'Cambiar contraseña':'Establecer contraseña'}</button>{value.hasPassword&&(confirming?<button className="danger" disabled={busy} onClick={()=>change(true)}>Confirmar: quitar contraseña</button>:<button className="secondary" disabled={busy} onClick={()=>setConfirming(true)}>Quitar contraseña</button>)}</div>
    {confirming&&<p className="settings-note" role="alert">Se desactivará la verificación en dos pasos.</p>}
  </div>;
}
function PrivacySettings({run,ready}:{run:Run;ready:boolean}){
  const [items,setItems]=useState<PrivacySetting[]>([]),[busy,setBusy]=useState(false),[open,setOpen]=useState(''),[allow,setAllow]=useState<string[]>([]),[restrict,setRestrict]=useState<string[]>([]),[query,setQuery]=useState(''),[found,setFound]=useState<Contact[]>([]),[contacts,setContacts]=useState<Contact[]>([]),[saving,setSaving]=useState(false),[failed,setFailed]=useState(false),[error,setError]=useState('');
  const alive=useRef(true);
  function load(){
    setFailed(false);
    setError('');
    void Promise.all([run<PrivacySetting[]>('privacy.get'),run<Contact[]>('contacts.list')]).then(([settings,people])=>{
      if(!alive.current)return;
      if(settings)setItems(settings);else setFailed(true);
      if(people)setContacts(people);
    });
  }
  useEffect(()=>{alive.current=true;if(!ready||(!native&&!import.meta.env.DEV))return;load();return()=>{alive.current=false;};},[ready]);
  useEffect(()=>{if(!open||!query.trim()){setFound([]);return;}let current=true;const timer=setTimeout(()=>{void run<Contact[]>('contacts.search',{query:query.trim()}).then(result=>{if(current&&result)setFound(result);});},220);return()=>{current=false;clearTimeout(timer);};},[open,query]);
  function change(key:string,value:string){const item=items.find(entry=>entry.key===key);if(!item)return;const allow=value==='everyone'?[]:item.allowUsers||[],restrict=value==='nobody'?[]:item.restrictUsers||[];setBusy(true);setError('');void run<boolean>('privacy.set',{key,value,allowUsers:allow,restrictUsers:restrict}).then(done=>{if(done)setItems(list=>list.map(entry=>entry.key===key?{...entry,value,allowUsers:allow,restrictUsers:restrict}:entry));else setError(`Telegram no cambió «${privacyLabels[key]||key}». El ajuste queda como estaba.`);}).finally(()=>setBusy(false));}
  function edit(item:PrivacySetting){setOpen(item.key);setAllow(item.allowUsers||[]);setRestrict(item.restrictUsers||[]);setQuery('');setFound([]);setError('');}
  function save(){const item=items.find(value=>value.key===open);if(!item)return;if(item.value==='custom'){setBusy(false);return;}const allowed=item.value==='everyone'?[]:allow,restricted=item.value==='nobody'?[]:restrict;setSaving(true);setError('');void run<boolean>('privacy.set',{key:open,value:item.value,allowUsers:allowed,restrictUsers:restricted}).then(done=>{if(done){setItems(list=>list.map(value=>value.key===open?{...value,allowUsers:allowed,restrictUsers:restricted}:value));setOpen('');}else setError(`Telegram no guardó las excepciones de «${privacyLabels[open]||open}». No se cambió nada.`);}).finally(()=>setSaving(false));}
  const name=(id:string)=>contacts.find(contact=>contact.id===id)?.name||found.find(contact=>contact.id===id)?.name||`Usuario ${id}`;
  if(!ready)return <p className="settings-note">Inicia sesión para leer y cambiar la privacidad real de Telegram.</p>;
  if(!items.length)return failed?<><p className="settings-note settings-error" role="alert">Telegram no devolvió tus ajustes de privacidad ni tus contactos. No se ha cambiado nada.</p><div className="settings-actions"><button className="secondary" onClick={load}>Reintentar</button></div></>:<p className="settings-note">Consultando tus ajustes de privacidad en Telegram…</p>;
  return <div className="privacy-grid">
    {error&&<p className="settings-note settings-error" role="alert">{error}</p>}
    {items.map(item=><div key={item.key} className="privacy-block">
      <div className="privacy-row"><span>{privacyLabels[item.key]||item.key}</span><select aria-label={privacyLabels[item.key]||item.key} value={item.value==='custom'?'':item.value} disabled={busy} onChange={event=>{if(event.target.value)change(item.key,event.target.value);}}><option value="" disabled>Personalizado</option><option value="everyone">Todos</option><option value="contacts">Mis contactos</option><option value="nobody">Nadie</option></select><button type="button" className="text-button" onClick={()=>edit(item)}>Excepciones{(item.allowUsers?.length||0)+(item.restrictUsers?.length||0)?` (${(item.allowUsers?.length||0)+(item.restrictUsers?.length||0)})`:''}</button></div>
      {open===item.key&&<div className="privacy-exceptions">
        {(item.value==='everyone'||item.value==='contacts')&&<div className="exception-group"><strong>Restringir a</strong>{restrict.length?restrict.map(id=><span className="exception-chip" key={id}>{name(id)}<button type="button" aria-label="Quitar excepción" onClick={()=>setRestrict(list=>list.filter(value=>value!==id))}><X size={13}/></button></span>):<small>Nadie restringido.</small>}</div>}
        {(item.value==='contacts'||item.value==='nobody')&&<div className="exception-group"><strong>Permitir a</strong>{allow.length?allow.map(id=><span className="exception-chip" key={id}>{name(id)}<button type="button" aria-label="Quitar excepción" onClick={()=>setAllow(list=>list.filter(value=>value!==id))}><X size={13}/></button></span>):<small>Nadie añadido.</small>}</div>}
        <label className="chat-search"><Search size={16}/><input aria-label="Buscar contacto para excepciones" placeholder="Buscar contacto" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        {found.filter(contact=>!allow.includes(contact.id)&&!restrict.includes(contact.id)).map(contact=><div className="session-item" key={contact.id}><strong>{contact.name}</strong><small>@{contact.username||contact.id}</small><div className="scheduled-actions">{item.value!=='nobody'&&<button className="text-button" onClick={()=>setRestrict(list=>[...list,contact.id])}>Restringir</button>}{item.value!=='everyone'&&<button className="text-button" onClick={()=>setAllow(list=>[...list,contact.id])}>Permitir</button>}</div></div>)}
        {item.value==='custom'&&<p className="settings-note" role="status">Reglas combinadas: edítalas desde Telegram oficial.</p>}
        {item.preserved?.length?<p className="settings-note">Reglas no editables conservadas: {item.preserved.join(', ')}.</p>:null}
        <div className="modal-actions"><button className="secondary" onClick={()=>setOpen('')}>Cancelar</button><button className="primary" disabled={saving||item.value==='custom'} onClick={save}>{saving?'Guardando…':'Guardar excepciones'}</button></div>
      </div>}
    </div>)}
  </div>;
}
const LOCK_DELAYS:[number,string][]=[[0,'Inmediatamente'],[30,'30 s'],[60,'1 min'],[300,'5 min']];
function SecuritySettings({run,status,web}:{run:Run;status:SecurityStatus;web:boolean}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[creando,setCreando]=useState<''|'on'|'off'>(''),[code,setCode]=useState('');
  const enabled=!!status?.enabled,available=!!status?.available;
  function change<T=unknown>(method:string,params?:Record<string,unknown>){setBusy(true);setError('');void run<T>(method,params).then(done=>{if(done!==undefined&&method==='security.lock')setCreando('');}).catch((reason)=>setError(reason instanceof Error&&reason.message?reason.message:'No se completó la verificación del dispositivo; el cambio no se aplicó.')).finally(()=>setBusy(false));}
  return <div className="app-lock-settings">
    <Toggle label="Pedir desbloqueo al volver" description={!available&&!web?'Configura un PIN, patrón o contraseña en Android':web?'Código de 4 a 8 cifras':'Autenticación del dispositivo'} checked={enabled} disabled={(!native&&!web)||(!available&&!web)||busy} change={value=>{if(web){setCode('');setError('');setCreando(value?'on':'off');return;}change('security.lock',{enabled:value});}}/>{creando&&<div className="lock-code-form"><label>{creando==='on'?'Nuevo código de desbloqueo, de cuatro a ocho cifras':'Escribe tu código para poder quitar el bloqueo'}<input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={code} onChange={event=>setCode(event.target.value.replace(/[^0-9]/g,''))}/></label><div className="settings-actions"><button className="secondary" disabled={busy} onClick={()=>{setCreando('');setCode('');}}>Cancelar</button><button className="primary" disabled={busy||code.length<4} onClick={()=>void change('security.lock',{enabled:creando==='on',code})}>{creando==='on'?'Activar bloqueo':'Quitar bloqueo'}</button></div></div>}
    {enabled&&available&&<>
      <div className="setting-row"><span>Bloquear después de</span><div className="segmented lock-delay">{LOCK_DELAYS.map(([seconds,label])=><button type="button" key={seconds} className={(status.lockAfter??0)===seconds?'selected':''} disabled={busy} onClick={()=>change('security.timeout',{seconds})}>{label}</button>)}</div></div>
      <div className="settings-actions"><button className="secondary" disabled={busy} onClick={()=>change('security.lockNow')}><LockKeyhole size={16}/>Bloquear ahora</button></div>
    </>}
    {error&&<p className="settings-note settings-error" role="alert">{error}</p>}
  </div>;
}
// La superficie de AdMob es del teléfono: `AdsSurface` vive en `ShellActivity` y en la web el gateway responde
// `null`. Por eso la sección entera sólo se ofrece en Android, igual que las cuatro del almacén de preferencias.
function AdsSettings({run,appearance}:{run:Run;appearance:State['appearance']}){
  const [status,setStatus]=useState<AdsStatus>(),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  function load(){void run<AdsStatus>('ads.status').then(value=>value&&setStatus(value));}
  useEffect(()=>{load();},[]);
  function banner(value:boolean){setBusy(true);void run('appearance',{adsBanner:value}).then(done=>{if(done!==undefined)setStatus(current=>current?{...current,banner:value&&current.consent==='ready'}:current);}).finally(()=>setBusy(false));}
  function reward(){setBusy(true);setNotice('');void run<AdsReward>('ads.rewarded').then(value=>{if(!value)return;setStatus(current=>current?{...current,adFreeUntil:value.adFreeUntil}:current);setNotice(value.earned?'Anuncio visto: WRGram no mostrará anuncios durante media hora.':'El anuncio se cerró sin premio: la pausa no se activó.');}).catch(()=>{}).finally(()=>setBusy(false));}
  // Google exige un vínculo de revocación dentro de la app: es este botón, que reabre el formulario europeo y
  // devuelve el estado nuevo. Si `run` no devuelve nada, el aviso ya lo puso el aparato y aquí no se inventa éxito.
  function privacy(){setBusy(true);setNotice('');void run<AdsStatus>('ads.privacy').then(value=>{if(!value)return;setStatus(value);setNotice('Formulario cerrado: el consentimiento que figura arriba es el que quedó vigente.');}).finally(()=>setBusy(false));}
  const paused=!!status&&status.adFreeUntil>Date.now();
  const minutes=paused?Math.ceil((status!.adFreeUntil-Date.now())/60_000):0;
  return <div className="app-lock-settings">
    <Toggle label="Banner en la lista de chats" description="Una franja publicitaria debajo de tus conversaciones. No se muestra dentro de un chat ni en ninguna otra pantalla." checked={appearance.adsBanner!==false} disabled={!native||busy} change={banner}/>
    <p className="settings-note" role="status">{!status?'Consultando el estado de los anuncios…':status.consent==='pending'?'Google aún no respondió al formulario de consentimiento.':status.consent==='required'?'Sin consentimiento de Google no se pide ningún anuncio.':paused?`Anuncios en pausa: vuelven en ${minutes} min.`:status.banner?'Banner activo en la lista de chats.':'Banner listo; aparece cuando vuelvas a la lista de chats.'}</p>
    <div className="settings-data-grid settings-diagnostics"><div><strong>SDK de anuncios</strong><small>{status?.configured?'Google AdMob':'Por consultar'}</small></div><div><strong>Consentimiento</strong><small>{status?({ready:'Concedido',required:'Pendiente de formulario',pending:'Consultando'})[status.consent]:'—'}</small></div><div><strong>Personalización</strong><small>La decide el formulario de Google: la app se declara 17+</small></div><div><strong>Pausa por anuncio</strong><small>{paused?`${minutes} min restantes`:'30 min al ver uno'}</small></div></div>
    <div className="settings-actions"><button className="primary" disabled={!native||busy} onClick={reward}><Play size={16}/>{busy?'Abriendo el anuncio…':'Ver un anuncio y pausar 30 minutos'}</button><button className="text-button" disabled={!native||busy} onClick={privacy}>Revocar o cambiar el consentimiento</button><button className="text-button" disabled={!native||busy} onClick={load}>Actualizar estado</button></div>
    <p className="settings-note">¿Ya respondiste al formulario de Google y quieres cambiarlo o retirarlo? «Revocar o cambiar el consentimiento» lo abre otra vez, con las mismas tres lenguas en que está publicado.</p>
    {notice&&<p className="settings-note" role="status">{notice}</p>}
  </div>;
}
export function SettingsPage({state,run,logout,clearNotes,openProfile,openBots,openUrl,back,openAssistant,openSessions}:{state:State;run:Run;logout():void;clearNotes():void;openProfile():void;openBots():void;openUrl(url:string):void;back():void;openAssistant?():void;openSessions?():void}){
  const { t }=useLanguage();
  const [accounts,setAccounts]=useState<Account[]>([]),[push,setPush]=useState<PushStatus>(),[downloads,setDownloads]=useState<DownloadStatus>(),[contactSync,setContactSync]=useState<ContactSync|undefined>(state.contactsSync),[working,setWorking]=useState(false),[diagnostic,setDiagnostic]=useState(''),[scopes,setScopes]=useState(false);
  const [category,setCategory]=useState('');
  const [privacyTab,setPrivacyTab]=useState<'visibility'|'access'|'data'>('visibility');
  const settingsHeading=useRef<HTMLHeadingElement>(null);
  const categoryVisited=useRef(false);
  useEffect(()=>{
    if(categoryVisited.current||category)settingsHeading.current?.focus();
    if(!category)return;
    categoryVisited.current=true;
    function backToIndex(event:Event){
      if(overlayCount())return;
      event.stopImmediatePropagation();setCategory('');
    }
    window.addEventListener('wrgram:back',backToIndex,true);
    return()=>window.removeEventListener('wrgram:back',backToIndex,true);
  },[category]);
  const update=state.update;
  // Android pone el retrato del proveedor dentro del fotograma completo (`NativeSnapshot.java:44`), así que ahí manda
  // `state.notifications`. En la web el retrato fiel es el que `web-push.ts` mezcla con el permiso real del navegador,
  // y el fotograma del gateway viene de la última orden: ahí manda lo que contestó `notifications.status`.
  const notification=state.platform==='web'?push??state.notifications:state.notifications??push;
  const mediaReady=state.mediaReady?.length||0,mediaLoading=state.mediaLoading?.length||0,mediaFailed=state.mediaFailed?.length||0;
  const webView=(navigator.userAgent.match(/Chrome\/([\d.]+)/)||[])[1]||'No detectado';
  // El cliente web instala su propio puerto, así que `native` también es verdadero aquí. Las cuatro secciones de
  // Ajustes que hablan con el almacén de preferencias de Android no tienen a quién preguntar en la web: se quitan,
  // no se fingen. (Los otros tres nombres del host —`composer.focus`, `inbox.tabs`, `inbox.tabs.set`— no viven en
  // Ajustes y se resuelven con `null` en el puerto.) La aguja es la plataforma del host, no `native`, que ya no la
  // distingue. Descargas vuelve desde la ronda DI: las cuatro cifras de la cola las da Telegram con `updateFileDownloads`.
  // Push vuelve desde la ronda EH: el permiso y la suscripción los tiene el navegador y la firma del sobre el gateway,
  // así que la sección se pinta en los dos aparatos con su frase y su proveedor propios.
  const hostOnly=state.platform==='web';
  const refresh=()=>{void run<Account[]>('accounts.list').then(value=>value&&setAccounts(value));void run<PushStatus>('notifications.status').then(value=>value&&setPush(value));void run<DownloadStatus>('downloads.status').then(value=>value&&setDownloads(value));void run<ContactSync>('contacts.sync.status').then(value=>value&&setContactSync(value));};
  useEffect(()=>{if(native&&['account','notifications','contacts','storage'].includes(category))refresh();},[state.selfId,category]);
  useEffect(()=>{setContactSync(state.contactsSync);},[state.contactsSync]);
  function accountAction(slot?:string){setWorking(true);void run(slot?'accounts.switch':'accounts.add',slot?{slot}:{}).finally(()=>setWorking(false));}
  function removeAccount(slot:string){setWorking(true);void run<boolean>('accounts.remove',{slot}).then(done=>{if(done)refresh();}).finally(()=>setWorking(false));}
  function notificationAction(enabled:boolean){setWorking(true);void run(enabled?'notifications.enable':'notifications.disable').then(refresh).finally(()=>setWorking(false));}
  function contactSyncAction(enabled:boolean){setWorking(true);void run<ContactSync>('contacts.sync.set',{value:enabled}).then(value=>{if(value)setContactSync(value);}).finally(()=>setWorking(false));}
  function contactSyncRun(){setWorking(true);void run<ContactSync>('contacts.sync.now').then(value=>{if(value)setContactSync(value);}).finally(()=>setWorking(false));}
  const visibilitySection=<Section icon={<ShieldCheck/>} title="Quién puede verte y contactarte" description="Estos ajustes se leen y se cambian en tu cuenta real de Telegram."><PrivacySettings run={run} ready={state.ready}/></Section>;
  // La casa única de la segunda puerta de la privacidad (ronda BI): el panel de bloqueados también se abre desde el
  // escritorio, así que su frase no puede vivir en dos sitios.
  const blockedSection=<Section icon={<ShieldCheck/>} title="Remitentes bloqueados" description="Consulta los bloqueos de esta cuenta y desbloquea con confirmación."><BlockedSettings key={state.selfId} run={run} ready={state.ready}/></Section>;
  // La tercera puerta de la privacidad (ronda BN): el temporizador predeterminado de los chats nuevos. En el móvil
  // vivía escrito dentro de la pestaña de Visibilidad; ahora lo llama también la rama de escritorio, y por eso pasa a
  // ser una constante —la misma casa única que `visibilitySection` y `blockedSection`— para que las dos ramas no
  // puedan decir frases distintas sobre el mismo ajuste.
  const autoDeleteSection=<Section icon={<ShieldCheck/>} title="Borrado automático en chats nuevos" description="Temporizador predeterminado guardado en Telegram."><AutoDeleteSettings key={state.selfId} run={run} ready={state.ready}/></Section>;
  if(state.platform==='desktop') return <main className="feature-page settings-page"><header className="settings-page-heading"><div><button className="settings-back" onClick={back}><ArrowLeft size={15}/>Volver a chats</button><span className="eyebrow">EDICIÓN DE ESCRITORIO · BETA</span><h1>Ajustes</h1><p>{state.name||'Telegram'} · WRGram {state.version}</p></div><span className="settings-header-avatar">{state.profilePhoto?<MediaView media={state.profilePhoto} auto eager/>:(state.name||'W').slice(0,1).toUpperCase()}</span></header><div className="settings-content settings-tgx-content"><PwaPanel/>
    <h3 className="settings-label">CUENTA</h3><Section icon={<Users/>} title="Sesión de Telegram" description="Cuenta de este equipo"><div className="settings-data-grid settings-diagnostics"><div><strong>Estado</strong><small>{state.ready?(state.online?'En línea':'Conectada sin red'):'Sin iniciar sesión'}</small></div><div><strong>Cuenta</strong><small>{state.ready?state.name||'Conectada':'Sin autenticar'}</small></div></div><div className="settings-actions"><button className="secondary" disabled={!native||working} onClick={()=>{setWorking(true);void run('retry').then(()=>setDiagnostic('Se solicitó una nueva conexión a Telegram.')).finally(()=>setWorking(false));}}>{working?<LoaderCircle className="spin" size={16}/>:<RefreshCw size={16}/>}Reconectar</button>{!hostOnly&&<button className="secondary" disabled={!native} onClick={()=>void run('native.settings')}>Abrir carpeta de datos</button>}</div></Section>

    <h3 className="settings-label">PRIVACIDAD</h3>{visibilitySection}{blockedSection}{autoDeleteSection}

    <h3 className="settings-label">{t('Apariencia')}</h3><Section icon={<Sun/>} title="Tema, tipografía y fondo" description="Se aplican a toda la interfaz y se guardan en este equipo."><LanguageSettings/><AppearanceSettings state={state} run={run}/><DownloadDisplaySettings/></Section>

    <h3 className="settings-label">DIAGNÓSTICO</h3><Section icon={<Activity/>} title="Estado de la app" description="Contadores locales"><div className="settings-data-grid settings-diagnostics"><div><strong>Conexión</strong><small>{state.online?'En línea':state.connection||'Sin conexión'}</small></div><div><strong>Cuenta</strong><small>{state.ready?state.name||'Conectada':'Sin iniciar sesión'}</small></div><div><strong>Miniaturas listas</strong><small>{mediaReady}</small></div><div><strong>Descargando</strong><small>{mediaLoading}</small></div><div><strong>Con error</strong><small>{mediaFailed}</small></div><div><strong>WebView</strong><small>{webView}</small></div></div><div className="settings-actions"><button className="secondary" disabled={!native||mediaFailed===0} onClick={()=>{setWorking(true);void run<number>('media.retry').then(count=>{if(count!==undefined)setDiagnostic(count?`Se reintentaron ${count} archivos.`:'No hay descargas fallidas.');}).finally(()=>setWorking(false));}}>{working?<LoaderCircle className="spin" size={16}/>:<RefreshCw size={16}/>}Reintentar descargas</button></div>{diagnostic&&<p className="settings-note" role="status">{diagnostic}</p>}</Section>

    <SettingsPrivacyLink/>

    <h3 className="settings-label">SESIÓN</h3><Section icon={<LogOut/>} title="Cerrar sesión" description="Revoca esta sesión local; no elimina tu cuenta ni tus mensajes.">{state.ready?<button className="settings-option settings-logout" onClick={logout}><span className="settings-option-icon"><LogOut size={18}/></span><span><strong>Cerrar sesión de Telegram</strong><small>Solo esta cuenta, en este equipo</small></span><ArrowRight size={17}/></button>:<p className="settings-note">No hay una sesión activa en este equipo.</p>}</Section>
  </div></main>;
  const categories=[
    {id:'advertising',title:'Publicidad patrocinada',description:'Desactivar patrocinados con Telegram Premium',icon:<ShieldCheck/>,body:<Section icon={<ShieldCheck/>} title="Publicidad patrocinada de Telegram" description="Control oficial de los anuncios de tu cuenta."><SponsoredSettings key={state.selfId} run={run} ready={state.ready}/></Section>},
    {id:'language',title:'Idioma',description:'Idioma de la aplicación',icon:<FileText/>,body:<Section icon={<FileText/>} title="Idioma" description="Idioma de la aplicación"><LanguageSettings/><TranslationSettings/></Section>},
    // Los anuncios de WRGram no son los patrocinados de Telegram: son la superficie de AdMob del teléfono, así que
    // la sección sólo existe donde hay SDK que mandar. En la web y en el escritorio ni se ofrece la puerta.
    ...(state.platform==='android'?[{id:'ads',title:'Anuncios de WRGram',description:'Banner de la lista, consentimiento y pausa recompensada',icon:<Megaphone/>,body:<Section icon={<Megaphone/>} title="Anuncios de WRGram" description="Sostienen el cliente sin vender tus mensajes: Google los sirve, WRGram no lee tu historial para elegirlos."><AdsSettings run={run} appearance={state.appearance}/></Section>}]:[]),
    {id:'account',title:state.platform==='android'?'Cuentas y dispositivos':'Cuenta y sesiones',description:state.platform==='android'?'Cuentas, dispositivos conectados y cierre de sesión':'Cambiar de cuenta, estado emoji y cerrar sesión',icon:<Users/>,body:<>
      {!hostOnly&&<Section icon={<Users/>} title="Sesiones de Telegram" description="Hasta tres cuentas"><div className="settings-options">{accounts.map((account,index)=><div className="settings-account-row" key={account.slot}><button className="settings-option" disabled={working||account.active} onClick={()=>accountAction(account.slot)}><span className="settings-option-icon"><Users size={18}/></span><span><strong>{account.name||`Cuenta ${index+1}`}</strong><small>{account.ready?'Conectada':'Sin autenticar'}{account.active?' · Activa':''}</small></span>{account.active?<Check size={17}/>:<ArrowRight size={17}/>}</button>{!account.ready&&!account.active&&<button className="settings-account-remove" disabled={working} aria-label={`Quitar ${account.name||`cuenta ${index+1}`}`} title="Quitar cuenta sin iniciar sesión" onClick={()=>removeAccount(account.slot)}><X size={16}/></button>}</div>)}<button className="settings-option" disabled={!native||working||(accounts.length>=3&&accounts.every(account=>account.ready))} onClick={()=>accountAction()}><span className="settings-option-icon"><Plus size={18}/></span><span><strong>Añadir cuenta</strong><small>{accounts.length>=3&&accounts.every(account=>account.ready)?'Quita una cuenta sin sesión para añadir otra':'Hasta tres cuentas en este dispositivo'}</small></span><ArrowRight size={17}/></button></div></Section>}
    {state.platform==='android'&&openSessions&&<button type="button" className="settings-option" disabled={!state.ready} onClick={openSessions}><span className="settings-option-icon"><ShieldCheck size={18}/></span><span><strong>Dispositivos conectados</strong><small>Consulta y administra las sesiones de Telegram</small></span><ArrowRight size={17}/></button>}{state.platform!=='android'&&<Section icon={<Smile/>} title="Estado emoji" description="Explora packs y elige qué emoji aparece en tu perfil de Telegram."><EmojiStatusSettings/></Section>}
      {state.ready&&<button className="settings-option" type="button" onClick={openBots}><span className="settings-option-icon"><Bot size={18}/></span><span><strong>Mis bots</strong><small>Crea y administra bots con BotFather</small></span><ArrowRight size={17}/></button>}
      {state.ready&&<button className="settings-option settings-logout" onClick={logout}><span className="settings-option-icon"><LogOut size={18}/></span><span><strong>Cerrar sesión</strong><small>Solo cierra esta cuenta en este dispositivo</small></span><ArrowRight size={17}/></button>}
    </>},
    {id:'premium',title:'Telegram Premium',description:state.ready?(state.wallet?.premium?'Suscripción activa · ventajas, límites y códigos':'Sin Premium activo · ventajas, límites y códigos'):'Ventajas, límites, planes y códigos de regalo',icon:<Crown/>,body:<>
      <Section icon={<Crown/>} title="Telegram Premium" description="Estado real de tu cuenta, ventajas, límites, planes y canje de códigos de regalo."><PremiumPanel state={state}/></Section>
    </>},
    {id:'stars',title:'Telegram Stars',description:state.ready?`Saldo, movimientos y suscripciones · ${starCount(state.wallet?.stars||0)} Stars`:'Saldo, movimientos, suscripciones e ingresos',icon:<Star/>,body:<>
      <Section icon={<Star/>} title="Cartera de Stars" description="Saldo real de tu cuenta, historial, suscripciones, paquetes e ingresos."><StarsWallet state={state} openUrl={openUrl}/></Section>
      {state.ready&&<Section icon={<Gift/>} title="Regalos de Stars" description="Regalos que ha recibido tu cuenta: guardar, fijar, mejorar, cambiar por Stars o eliminar."><GiftsPanel/></Section>}
    </>},
    {id:'business',title:'Telegram Business',description:'Respuestas rápidas, saludo, ausencia, horario, enlaces y bot',icon:<Briefcase/>,body:<>
      <Section icon={<Briefcase/>} title="Telegram Business" description="Respuestas rápidas, saludo y ausencia, horario, ubicación, página de inicio, enlaces de chat y bot conectado."><BusinessSettings run={run} ready={state.ready}/></Section>
    </>},
    {id:'privacy',title:'Privacidad y seguridad',description:'Visibilidad, bloqueo, verificación y datos locales',icon:<ShieldCheck/>,body:<>
      <nav className="settings-subnav" aria-label="Privacidad y seguridad">{([['visibility','Visibilidad'],['access','Acceso'],['data','Datos locales']] as const).map(([id,label])=><button type="button" aria-pressed={privacyTab===id} key={id} onClick={()=>setPrivacyTab(id)}>{label}</button>)}</nav>
      {privacyTab==='visibility'&&blockedSection}
      {privacyTab==='visibility'&&autoDeleteSection}
      {privacyTab==='access'&&<Section icon={<KeyRound/>} title="Correo de recuperación" description="Añade, cambia y verifica el correo de la contraseña de dos pasos."><RecoveryEmailSettings key={state.selfId} run={run} ready={state.ready}/></Section>}
      {privacyTab==='visibility'?visibilitySection:privacyTab==='access'?<>
        <Section icon={<LockKeyhole/>} title="Bloqueo de la app" description={state.platform==='web'?'Código local':'Autenticación de Android'}><SecuritySettings run={run} status={state.security} web={state.platform==='web'}/></Section>
        <Section icon={<KeyRound/>} title="Contraseña de dos pasos" description="Verificación de Telegram"><PasswordSettings run={run} ready={state.ready}/></Section>
      </>:<Section icon={<ShieldCheck/>} title="Tus datos y sesiones" description="Datos de este dispositivo">
        <div className="settings-options">
          <button className="settings-option" onClick={clearNotes}><span className="settings-option-icon"><FileText size={18}/></span><span><strong>Borrar notas privadas</strong><small>Solo las notas locales de esta cuenta</small></span><ArrowRight size={17}/></button>
          <button className="settings-option" onClick={()=>{if(hostOnly){void run<{action?:string;url?:string}>('access.privacy').then(answer=>{if(answer&&answer.action==='link'&&answer.url)openUrl(answer.url);});return;}void run('native.settings');}}><span className="settings-option-icon"><LockKeyhole size={18}/></span><span><strong>{hostOnly?'Política de privacidad y acceso':'Privacidad y soporte'}</strong><small>Política, condiciones y licencias</small></span><ArrowRight size={17}/></button>
        </div>
      </Section>}
    </>},
    {id:'appearance',title:'Apariencia',description:'Temas, tipografía y fondo',icon:<Sun/>,body:<>
      <Section icon={<Sun/>} title="Tema, tipografía y fondo" description="Se aplican a toda la interfaz y se guardan en este dispositivo."><AppearanceSettings state={state} run={run}/></Section>
    </>},
    {id:'chats',title:'Chats y carpetas',description:'Carpetas y packs de stickers',icon:<FolderIcon/>,body:<>
      <Section icon={<FolderIcon/>} title="Carpetas de Telegram" description="Crea, edita, elimina y comparte carpetas reales de tu cuenta."><FolderSettings run={run} ready={state.ready} chats={state.chats}/></Section>
      <Section icon={<Smile/>} title="Packs de stickers" description="Packs de tu cuenta"><StickerPacks run={run}/></Section>
    </>},
    {id:'notifications',title:'Notificaciones',description:'Avisos de Telegram y estado del servicio',icon:<Bell/>,body:<>
      <Section icon={<Bell/>} title="Notificaciones push" description="Avisos opcionales">
        <p className="settings-note" role="status">{!notification?'Consultando estado…':!notification.configured?notification.missing||'Push no disponible en esta instalación.':!notification.enabled?'Desactivadas':!notification.permission?'Permiso pendiente':notification.registered?'Activas · dispositivo registrado':'Registro pendiente'}</p>
        {notification?.status&&<p className="settings-note" role="status">{notification.status}</p>}
        {notification?.configured&&<div className="settings-actions"><button className={notification.enabled?'secondary':'primary'} disabled={!native||working||!state.ready} onClick={()=>notificationAction(!notification.enabled)}>{working?<LoaderCircle className="spin" size={17}/>:null}{notification.enabled?(hostOnly?'Desactivar avisos':'Desactivar push'):(hostOnly?'Activar avisos con permiso':'Activar push con permiso')}</button>{notification.enabled&&<button className="text-button" onClick={refresh}>Actualizar estado</button>}</div>}
      </Section>
      <Section icon={<Bell/>} title="Ajustes por tipo de chat" description="Silencio, sonido y vista previa">{!native?<p className="settings-note settings-unavailable">Inicia sesión para cambiar estos ajustes.</p>:<><div className="settings-actions"><button className="secondary" disabled={!state.ready||working} onClick={()=>setScopes(true)}><Bell size={15}/>Ver ajustes de notificación de Telegram</button></div>{scopes&&<NotificationScopesPanel close={()=>setScopes(false)}/>}</>}</Section>
    </>},
    {id:'contacts',title:'Agenda y contactos',description:'Sincronización y coincidencias',icon:<Users/>,body:<>
      {!hostOnly&&<Section icon={<Users/>} title="Sincronización de la agenda" description="Contactos de Telegram"><Toggle label="Sincronización automática" description="Envía nombres y teléfonos a Telegram en segundo plano" checked={!!contactSync?.enabled} disabled={!native||!state.ready||working} change={contactSyncAction}/><div className="settings-data-grid settings-diagnostics"><div><strong>Estado</strong><small>{contactSync?.running?'Sincronizando…':contactSync?.enabled?'Activa':'Desactivada'}</small></div><div><strong>Última comprobación</strong><small>{contactSync?.last?new Date(contactSync.last*1000).toLocaleString('es',{dateStyle:'medium',timeStyle:'short'}):'Nunca'}</small></div><div><strong>Coincidencias en Telegram</strong><small>{contactSync?.matched??0}</small></div><div><strong>Contactos enviados</strong><small>{contactSync?.imported??0}</small></div></div>{contactSync?.skipped&&<p className="settings-note" role="status">La agenda no cambió; no se reenvió nada.</p>}{contactSync?.error&&<p className="settings-note" role="alert">{contactSync.error}</p>}<div className="settings-actions"><button className="secondary" disabled={!native||!state.ready||!contactSync?.enabled||working||contactSync?.running} onClick={contactSyncRun}>{working?<LoaderCircle className="spin" size={16}/>:<RefreshCw size={16}/>}Sincronizar ahora</button><button className="text-button" disabled={!native||working} onClick={refresh}>Actualizar estado</button></div></Section>}
    </>},
    {id:'calls',title:'Registro de llamadas',description:'Llamadas y videollamadas',icon:<Phone/>,body:<Section icon={<Phone/>} title="Registro de llamadas" description="Historial de esta cuenta"><CallLogPanel key={state.selfId} run={run} ready={state.ready}/></Section>},
    {id:'storage',title:'Datos y almacenamiento',description:'Descargas, caché y proxy',icon:<Download/>,body:<><Section icon={<Download/>} title="Progreso de descarga" description="Porcentaje, tamaño o ambos, con actualización en tiempo real."><DownloadDisplaySettings/></Section>
      <Section icon={<Download/>} title="Descargas multimedia" description="Cola y descarga automática">
        {hostOnly&&<div className="settings-data-grid"><div><strong>Descarga por archivo</strong><small>Hasta 4 GB, con o sin Premium</small></div><div><strong>Subida por archivo</strong><small>{state.wallet?.premium?'Hasta 4 GB · Telegram Premium':'Hasta 2 GB · Cuenta normal'}</small></div></div>}
        {!hostOnly&&<div className="settings-data-grid"><div><strong>Fotos y audios</strong><small>Hasta 128 MB por descarga</small></div><div><strong>Videos</strong><small>Hasta 512 MB</small></div><div><strong>Otros archivos</strong><small>Hasta 32 MB en esta versión</small></div></div>}
        <div className="settings-data-grid settings-diagnostics"><div><strong>Estado</strong><small>{downloads?.paused?'En pausa':'Activas'}</small></div><div><strong>Archivos en cola</strong><small>{downloads?.totalCount??0}</small></div><div><strong>Progreso total</strong><small>{sizeText(downloads?.downloadedSize||0)} de {sizeText(downloads?.totalSize||0)}</small></div></div>
        <div className="settings-actions"><button className={downloads?.paused?'primary':'secondary'} disabled={!native||!state.ready||working} onClick={()=>{setWorking(true);void run<boolean>('downloads.pause',{value:!downloads?.paused}).then(ok=>ok&&refresh()).finally(()=>setWorking(false));}}>{working?<LoaderCircle className="spin" size={16}/>:downloads?.paused?<Play size={16}/>:<Pause size={16}/>}{downloads?.paused?'Reanudar descargas':'Pausar descargas'}</button><button className="text-button" disabled={!native||!state.ready||working} onClick={refresh}>Actualizar estado</button></div>
        <DownloadsQueue run={run} ready={!!native&&state.ready} web={hostOnly}/><DownloadRules run={run} ready={!!native&&state.ready}/>
      </Section>
      {!hostOnly&&<Section icon={<Download/>} title="Uso de almacenamiento" description="Administra la caché de esta cuenta."><StorageSettings key={state.selfId} run={run} ready={!!native&&state.ready}/></Section>}
      <Section icon={<ShieldCheck/>} title="Proxy de Telegram" description="Conecta mediante SOCKS5, MTProto o HTTP administrado por TDLib."><ProxySettings run={run}/></Section>
    </>},
    {id:'about',title:'Soporte y actualizaciones',description:hostOnly?'Diagnóstico y versión':'Diagnóstico, Google Play y versión',icon:<Activity/>,body:<>
      <Section icon={<Activity/>} title="Estado de la app" description="Conexión y miniaturas">
        <div className="settings-data-grid settings-diagnostics"><div><strong>Conexión</strong><small>{state.online?'En línea':state.connection||'Sin conexión'}</small></div><div><strong>Cuenta</strong><small>{state.ready?state.name||'Conectada':'Sin iniciar sesión'}</small></div><div><strong>Miniaturas listas</strong><small>{mediaReady}</small></div><div><strong>Descargando</strong><small>{mediaLoading}</small></div><div><strong>Con error</strong><small>{mediaFailed}</small></div><div><strong>WebView</strong><small>{webView}</small></div></div>
        <div className="settings-actions"><button className="secondary" disabled={!native||mediaFailed===0} onClick={()=>{setWorking(true);void run<number>('media.retry').then(count=>{if(count!==undefined)setDiagnostic(count?`Se reintentaron ${count} miniaturas.`: 'No hay miniaturas fallidas.');}).finally(()=>setWorking(false));}}>{working?<LoaderCircle className="spin" size={16}/>:<RefreshCw size={16}/>}Reintentar miniaturas</button><button className="secondary" disabled={!native||!state.ready} onClick={()=>{setWorking(true);void run('retry').then(()=>setDiagnostic('Se solicitó una nueva conexión a Telegram.')).finally(()=>setWorking(false));}}>Reconectar</button></div>
        {diagnostic&&<p className="settings-note" role="status">{diagnostic}</p>}
      </Section>
      {!hostOnly&&<Section icon={<RefreshCw/>} title="Google Play" description="Versión y actualizaciones"><p className="settings-note" role="status">{!update?.supported?'Actualizaciones: requiere instalación desde Google Play':update.checking?'Consultando Google Play…':update.available?`Disponible el código ${update.availableVersionCode}; usas el ${update.currentVersionCode}.`:update.error||`Sin actualizaciones · ${state.version}`}</p><div className="settings-actions"><button className="secondary" disabled={!native||!update?.supported||!!update?.checking} onClick={()=>void run('updates.check')}>{update?.checking?<LoaderCircle className="spin" size={16}/>:<RefreshCw size={16}/>}Buscar actualizaciones</button>{update?.available&&!update.downloaded&&<button className="primary" onClick={()=>void run('updates.start')}>Actualizar<ArrowRight size={16}/></button>}{update?.downloaded&&<button className="primary" onClick={()=>void run('updates.complete')}>Instalar<ArrowRight size={16}/></button>}</div>{update?.available&&<button className="text-button" onClick={()=>void run('updates.open')}>Ver notas oficiales en Google Play</button>}{update?.available&&<details><summary>Novedades</summary><p className="settings-note">{releaseNotesFor(update.availableVersionCode)||'Consulta la ficha oficial en Google Play.'}</p></details>}</Section>}

    <UpdateProgress update={update}/>
      <Section icon={<Bot/>} title="Cliente independiente" description={`Versión ${state.version}`}><button className="text-button" onClick={()=>openUrl('https://wrgram.webrom.cc/android/privacy/index.html#ajustes')}>Información y límites</button></Section>
    </>}
  ];
  const selected=categories.find(item=>item.id===category);
  return <main className="feature-page settings-page"><header className="settings-page-heading"><div><button className="settings-back" onClick={selected?()=>setCategory(''):back}><ArrowLeft size={15}/>{t(selected?'Todos los ajustes':'Volver a chats')}</button><span className="eyebrow">TU CUENTA · TU DISPOSITIVO</span><h1 ref={settingsHeading} tabIndex={-1}>{t(selected?.title||'Ajustes')}</h1><p>{state.name||'Telegram'} · WRGram {state.version}</p></div><button className="settings-header-avatar" disabled={!state.ready} aria-label={state.platform==='android'?'Ver mi perfil de Telegram':'Abrir menú de usuario'} onClick={openProfile}>{state.profilePhoto?<MediaView media={state.profilePhoto} auto eager/>:(state.name||'W').slice(0,1).toUpperCase()}</button></header><div className="settings-content settings-tgx-content"><PwaPanel/>
    {selected?selected.body:state.platform==='android'?<AndroidSettingsIndex items={categories} choose={setCategory} name={state.name} avatar={state.profilePhoto?<MediaView media={state.profilePhoto} auto eager passive/>:(state.name||'W').slice(0,1)} profile={openProfile} assistant={openAssistant} t={t}/>:<nav className="settings-index" aria-label={t('Secciones de ajustes')}>{categories.map(item=><button type="button" className="settings-option settings-index-item" key={item.id} onClick={()=>setCategory(item.id)}><span className="settings-option-icon">{item.icon}</span><span><strong>{t(item.title)}</strong><small>{t(item.description)}</small></span><ArrowRight size={17}/></button>)}</nav>}
    <SettingsPrivacyLink/>
  </div></main>;
}
