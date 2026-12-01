import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, LoaderCircle, Phone, Plus, RefreshCw, Search } from 'lucide-react';
import type { Contact } from './contract';
import { CallLogPanel } from './CallLogPanel';
import { matchesCallName } from './callLogModel';
import { overlayCount } from './dialogs';
import './call-log.css';

type Run = <T=unknown>(method:string,params?:Record<string,unknown>)=>Promise<T|undefined>;
export type VoiceCallTarget = { userId: string } | { id: string };
export async function launchVoiceCall(run: Run, target: VoiceCallTarget): Promise<void> {
  if (await run<boolean>('call.open', target) !== true) throw new Error('No se pudo abrir la llamada. Vuelve a intentarlo.');
}
export function callableContacts(contacts: Contact[], selfId: string): Contact[] {
  return contacts.filter(contact => !contact.bot && contact.id !== selfId);
}

export function AndroidCallsPage({run,ready,selfId}:{run:Run;ready:boolean;selfId:string}) {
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
  async function call(target:VoiceCallTarget){
    if(launching.current||!ready)return;
    launching.current=true;setCalling(true);setCallError('');
    try{await launchVoiceCall(run,target);}
    catch(reason){if(alive.current)setCallError(reason instanceof Error?reason.message:'No se pudo abrir la llamada.');}
    finally{launching.current=false;if(alive.current)setCalling(false);}
  }
  if(!ready)return <p className="settings-note">Inicia sesión para hacer llamadas con Telegram.</p>;
  const visible=contacts.filter(contact=>matchesCallName(`${contact.name} ${contact.username}`,query)).slice(0,50);
  return <div className="android-calls-content">
    <div className="call-log-tools"><button type="button" className={picking?'secondary':'primary'} disabled={calling} onClick={()=>{setPicking(!picking);setQuery('');setCallError('');}}>{picking?<ArrowLeft size={18}/>:<Plus size={18}/>} {picking?'Volver al historial':'Nueva llamada'}</button></div>
    {callError&&<p className="settings-note settings-error" role="alert">{callError}</p>}
    {picking?<section className="call-log" aria-label="Elegir contacto para llamar">
      <label className="call-log-search"><Search size={18}/><input autoFocus aria-label="Buscar contacto para llamar" placeholder="Nombre o usuario de Telegram" maxLength={80} value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <p className="settings-note">Elige una persona para iniciar una llamada de voz. Android pedirá acceso al micrófono si hace falta.</p>
      {loading?<p className="settings-note" role="status"><LoaderCircle size={16} className="spin"/>Cargando contactos…</p>:loadError?<div role="alert"><p className="settings-note settings-error">{loadError}</p><button type="button" className="secondary" onClick={()=>setRetry(value=>value+1)}><RefreshCw size={16}/>Reintentar</button></div>:<ul className="call-log-list" aria-label="Contactos para llamar">{visible.map(contact=><li key={contact.id} className="call-log-row"><span className="call-log-icon" aria-hidden="true">{(contact.name||'?').slice(0,1).toUpperCase()}</span><span className="call-log-body"><strong>{contact.name}</strong><small>{contact.username?`@${contact.username}`:'Contacto de Telegram'}</small></span><button type="button" className="icon-button" disabled={calling} aria-label={`Llamar por voz a ${contact.name}`} onClick={()=>void call({userId:contact.id})}><Phone size={20}/></button></li>)}</ul>}
      {!loading&&!loadError&&!visible.length&&<p className="settings-note">No hay contactos disponibles para esta búsqueda.</p>}
      {!loading&&contacts.length>50&&<p className="settings-note">Se muestran hasta 50 personas. Escribe un nombre para buscar al resto.</p>}
    </section>:<CallLogPanel run={run} ready={ready} onCall={row=>void call({id:row.chatId})} calling={calling}/>}
  </div>;
}
