import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, LoaderCircle, Phone, Plus, RefreshCw, Search, ShieldCheck, Video } from 'lucide-react';
import type { ActiveVoiceCall, Chat, Contact } from './contract';
import { CallLogPanel } from './CallLogPanel';
import { matchesCallName } from './callLogModel';
import { overlayCount } from './dialogs';
import './call-log.css';
import { CallAvatar } from './CallAvatar';

type Run = <T=unknown>(method:string,params?:Record<string,unknown>)=>Promise<T|undefined>;
export type VoiceCallTarget = { userId: string; video?: boolean } | { id: string; video?: boolean };
export async function launchVoiceCall(run: Run, target: VoiceCallTarget): Promise<void> {
  if (await run<boolean>('call.open', { ...target, video: false }) !== true) throw new Error('No se pudo abrir la llamada. Vuelve a intentarlo.');
}
export async function launchVideoCall(run: Run, target: VoiceCallTarget): Promise<void> {
  if (await run<boolean>('call.open', { ...target, video: true }) !== true) throw new Error('No se pudo iniciar la videollamada. Vuelve a intentarlo.');
}
export function callableContacts(contacts: Contact[], selfId: string): Contact[] {
  return contacts.filter(contact => !contact.bot && contact.id !== selfId);
}

export function AndroidCallsPage({run,ready,selfId,chats=[],activeCall}:{run:Run;ready:boolean;selfId:string;chats?:Chat[];activeCall?:ActiveVoiceCall}) {
  const [picking,setPicking]=useState(false),[query,setQuery]=useState('');
  const [contacts,setContacts]=useState<Contact[]>([]),[loading,setLoading]=useState(false);
  const [retry,setRetry]=useState(0),[loadError,setLoadError]=useState(''),[callError,setCallError]=useState('');
  const [calling,setCalling]=useState(false);
  const launching=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    if(!picking||!ready)return;
    let current=true;setLoading(true);setLoadError('');
    const timer=setTimeout(()=>{
      void run<Contact[]>(query.trim()?'contacts.search':'contacts.list',query.trim()?{query:query.trim()}:{}).then(result=>{
        if(!current)return;
        if(!result)throw new Error('No se pudieron cargar los contactos.');
        setContacts(callableContacts(result,selfId));
      }).catch(reason=>{if(current){setContacts([]);setLoadError(reason instanceof Error?reason.message:'No se pudieron cargar los contactos.');}}).finally(()=>{if(current)setLoading(false);});
    },query.trim()?250:0);
    return()=>{current=false;clearTimeout(timer);};
  },[picking,query,ready,selfId,retry]);
  useEffect(()=>{
    if(!picking)return;
    const back=(event:Event)=>{if(overlayCount())return;event.stopImmediatePropagation();setPicking(false);setQuery('');};
    window.addEventListener('wrgram:back',back,true);
    return()=>window.removeEventListener('wrgram:back',back,true);
  },[picking]);
  async function call(target:VoiceCallTarget,resume=false,video=false){
    if(launching.current||!ready)return;
    launching.current=true;setCalling(true);setCallError('');
    try{if(resume){if(await run<boolean>('call.open',{...target,resume:true,video})!==true)throw new Error('La llamada ya terminó.');}else if(video){await launchVideoCall(run,target);}else await launchVoiceCall(run,target);}
    catch(reason){if(alive.current)setCallError(reason instanceof Error?reason.message:'No se pudo abrir la llamada.');}
    finally{launching.current=false;if(alive.current)setCalling(false);}
  }
  if(!ready)return <p className="settings-note">Inicia sesión para hacer llamadas con Telegram.</p>;
  const visible=contacts.filter(contact=>matchesCallName(`${contact.name} ${contact.username}`,query)).slice(0,50);
  return <div className="android-calls-content">
    <div className="calls-overview"><div><span className="calls-eyebrow">TELEGRAM · VOZ</span><h2>{picking?'Elige a quién llamar':'Tus conversaciones, con voz'}</h2><p>{picking?'Busca entre tus contactos de Telegram.':'Inicia una llamada o retoma una conversación reciente.'}</p></div><button type="button" className="calls-new-button" disabled={calling} onClick={()=>{setPicking(!picking);setQuery('');setCallError('');}}>{picking?<ArrowLeft size={20}/>:<Plus size={20}/>}<span>{picking?'Ver historial':'Nueva llamada'}</span></button></div>
    {activeCall?.active&&<button type="button" className="calls-active-banner" disabled={calling} onClick={()=>void call({userId:activeCall.peer},true,activeCall.video)}><CallAvatar name={activeCall.name} photo={activeCall.photo}/><span><strong>{activeCall.name}</strong><small>{activeCall.status} · Volver a la llamada</small></span><ChevronRight size={20}/></button>}
    {callError&&<p className="settings-note settings-error" role="alert">{callError}</p>}
    {picking?<section className="call-log" aria-label="Elegir contacto para llamar">
      <label className="call-log-search"><Search size={18}/><input autoFocus aria-label="Buscar contacto para llamar" placeholder="Nombre o usuario de Telegram" maxLength={80} value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <p className="calls-picker-note">Elige voz o vídeo. El cliente pedirá los permisos del micrófono y la cámara si hacen falta.</p>
      {loading?<p className="settings-note" role="status"><LoaderCircle size={16} className="spin"/>Cargando contactos…</p>:loadError?<div role="alert"><p className="settings-note settings-error">{loadError}</p><button type="button" className="secondary" onClick={()=>setRetry(value=>value+1)}><RefreshCw size={16}/>Reintentar</button></div>:<ul className="call-log-list" aria-label="Contactos para llamar">{visible.map(contact=><li key={contact.id} className="call-log-row call-contact-row"><CallAvatar name={contact.name} photo={contact.photo}/><span className="call-log-body"><strong>{contact.name}</strong><small>{contact.username?`@${contact.username}`:'Contacto de Telegram'}</small></span><div className="call-actions"><button type="button" className="icon-button call-again-button" disabled={calling} aria-label={`Llamar por voz a ${contact.name}`} onClick={()=>void call({userId:contact.id})}><Phone size={20}/></button><button type="button" className="icon-button call-again-button" disabled={calling} aria-label={`Llamar por vídeo a ${contact.name}`} onClick={()=>void call({userId:contact.id},false,true)}><Video size={20}/></button></div></li>)}</ul>}
      {!loading&&!loadError&&!visible.length&&<p className="settings-note">No hay contactos disponibles para esta búsqueda.</p>}
      {!loading&&contacts.length>50&&<p className="settings-note">Se muestran hasta 50 personas. Escribe un nombre para buscar al resto.</p>}
    </section>:<CallLogPanel run={run} ready={ready} onCall={({id,userId,video})=>{if(id)void call({id},false,video ?? false);else if(userId)void call({userId},false,video ?? false)}} calling={calling} chats={chats}/>}
    <p className="calls-security-note"><ShieldCheck size={16}/><span>Compara los emojis de seguridad con tu contacto. Android negocia las claves localmente; el cliente web las delega en el gateway de WRGram.</span></p>
  </div>;
}
