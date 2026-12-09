import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, FileText, LoaderCircle, ShieldCheck, X, Zap } from 'lucide-react';
import { request } from './bridge';
import { useDialog } from './dialogs';
import type { BuiltInAppCard, Media, MiniAppLaunch, State } from './contract';
import { BUILT_IN_APPS } from './builtInApps';
import { MediaView } from './MediaView';
import './own-apps.css';

export function AppDetail({app,busy,error,back,launch}:{app:{name:string};busy:boolean;error:string;back():void;launch(chat?:boolean):void}){
  const ref=useRef<HTMLElement>(null);
  useDialog(ref,()=>{if(!busy)back();});
  return <div className="modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)back();}}>
    <section ref={ref} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-label={`Abrir ${app.name}`}><header><h2>{app.name}</h2><button className="icon-button" aria-label="Cancelar" onClick={back} disabled={busy}><X/></button></header>{error&&<p className="auth-error" role="alert">{error}</p>}<div className="modal-actions"><button className="secondary" disabled={busy} onClick={()=>void launch(true)}>Abrir chat del bot</button><button className="primary" disabled={busy} onClick={()=>void launch()}>{busy?<LoaderCircle className="spin" aria-label="Abriendo Mini App"/>:'Abrir con mi cuenta'}</button><a className="text-button" href="https://wrgram.webrom.cc/android/privacy/index.html#mini-apps" target="_blank" rel="noreferrer">Política de privacidad</a></div></section>
  </div>;
}

export function Plugins({state,grant,openBot,openUrl}:{state:State;grant(plugin:string,value:boolean):void;openBot():void;openUrl(url:string):void}){
  const [selected,setSelected]=useState<string>();const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [photos,setPhotos]=useState<Record<string,Media>>({});
  const app=BUILT_IN_APPS.find(item=>item.id===selected);
  useEffect(()=>{setPhotos({});if(!state.ready)return;let cancelled=false;for(const item of BUILT_IN_APPS)void request<BuiltInAppCard>('apps.profile',{app:item.id}).then(profile=>{if(!cancelled&&profile.photo)setPhotos(old=>({...old,[item.id]:profile.photo!}));}).catch(()=>{});return()=>{cancelled=true;};},[state.selfId,state.ready]);
  async function launch(chat=false){if(!app||busy)return;setBusy(true);setError('');try{const answer=await request<Partial<MiniAppLaunch>>(chat?'apps.chat':'apps.open',{app:app.id});if(!chat&&answer?.action==='link'&&answer.url)openUrl(answer.url);setSelected(undefined);}catch(reason){setError(reason instanceof Error?reason.message:'No se pudo abrir la app.');}finally{setBusy(false);}}
     return <main className="feature-page own-apps"><header className="page-heading"><span className="section-icon"><Bot/></span><div><span className="eyebrow">APPS PROPIAS · INCLUIDAS</span><h1>Tus herramientas.<br/><em>Dentro de WRGram.</em></h1><p>Las seis apps del desarrollador vienen de fábrica. Sin instalación adicional ni WRGram Premium.</p></div><span className="pill">{state.version}</span></header>
    <div className="feature-content"><section className="premium-banner"><ShieldCheck size={32}/><div><h2>Permisos bajo tu control.</h2><p>No se comparten otros chats ni se añaden bots a grupos automáticamente.</p></div></section><div className="plugin-grid">{BUILT_IN_APPS.map(item=><article className="plugin-card" key={item.id}><div className="plugin-card-top"><span className="plugin-icon">{photos[item.id]?<MediaView media={photos[item.id]} auto/>:<img src={`./bots/${item.id}.jpg`} alt={`Foto pública de ${item.name}`} width={48} height={48}/>}</span><span className="status-pill enabled">Incluida</span></div><h3>{item.name}</h3><p>{item.description}</p><small>@{item.username}</small><button className="secondary" disabled={!state.ready} onClick={()=>{setSelected(item.id);setError('');}}>Abrir Mini App<ArrowRight size={15}/></button></article>)}</div>
     <div className="honest-note"><ShieldCheck size={18}/><p>Apps propias incluidas por defecto. No hay conectores premium operativos ni cobros de WRGram. Sus servicios se ejecutan en sus servidores; para abrir una Mini App, Telegram debe ofrecerla en el perfil, el menú o un botón de ese bot. Sin permisos administrativos automáticos.</p></div>
    <h2>Herramientas locales</h2><div className="plugin-grid">{[{id:'notes',name:'Notas privadas',description:'Cifradas en tu dispositivo, separadas por cuenta y conversación.',icon:<FileText/>},{id:'replies',name:'Respuestas rápidas',description:'Solo preparan un borrador. Tú confirmas el envío.',icon:<Zap/>}].map(item=><article className="plugin-card" key={item.id}><span className="plugin-icon">{item.icon}</span><h3>{item.name}</h3><p>{item.description}</p><button className="secondary" disabled={!state.ready} onClick={()=>grant(item.id,!state.permissions[item.id as 'notes'|'replies'])}>{state.permissions[item.id as 'notes'|'replies']?'Revocar permiso':'Activar con permisos'}</button></article>)}</div><button className="text-button" onClick={openBot}>Abrir otro bot por @usuario<ArrowRight size={16}/></button></div>
     {app&&<AppDetail app={app} busy={busy} error={error} back={()=>setSelected(undefined)} launch={launch}/>}
  </main>;
}

