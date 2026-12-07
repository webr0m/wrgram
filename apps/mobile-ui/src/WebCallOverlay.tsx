import {useEffect,useRef,useSyncExternalStore} from 'react';
import {useDialog} from './dialogs';
import {browserCalls,callView,subscribeCalls,type BrowserCalls,type CallView} from './web-calls';
import './web-call.css';
function Stream({stream,muted,label}:{stream?:MediaStream;muted?:boolean;label:string}){
  const ref=useRef<HTMLVideoElement>(null),button=useRef<HTMLButtonElement>(null);
  useEffect(()=>{const video=ref.current;if(!video)return;video.srcObject=stream??null;
    void video.play().catch(()=>{if(button.current)button.current.hidden=false;});
    return()=>{video.pause();video.srcObject=null;};},[stream]);
  return <div className="web-call-stream"><video ref={ref} autoPlay playsInline muted={muted} aria-label={label}/><button ref={button} type="button" hidden onClick={()=>{void ref.current?.play().then(()=>{if(button.current)button.current.hidden=true;});}}>Reproducir audio y vídeo</button></div>;
}
function CallDialog({view,host}:{view:CallView;host:BrowserCalls}){
  const ref=useRef<HTMLElement>(null);
  const close=()=>{if(view.call||view.busy)void host.end();else host.dismiss();};
  useDialog(ref,close);
  const incoming=view.call&&!view.call.outgoing&&view.call.state==='callStatePending';
  return <section ref={ref} tabIndex={-1} className="web-call-overlay" role="dialog" aria-modal="true" aria-label="Llamada de Telegram">
    <h2>{view.call?.name??'Llamada de Telegram'}</h2><p role="status">{view.status}</p>
    {view.error&&<p role="alert">{view.error}</p>}
    {view.remote&&<Stream stream={view.remote} label="Audio y vídeo del contacto"/>}
    {view.local&&<Stream stream={view.local} muted label="Vista previa de tu cámara y micrófono"/>}
    {!!view.call?.emojis?.length&&<p className="web-call-emojis" aria-label="Emojis para verificar la clave">{view.call!.emojis.join(' ')}<small>Compara estos emojis con tu contacto.</small></p>}
    <div className="web-call-controls">
      {incoming&&<><button type="button" disabled={view.busy} onClick={()=>void host.accept(false)}>Responder con voz</button><button type="button" disabled={view.busy} onClick={()=>void host.accept(true)}>Responder con vídeo</button></>}
      {view.connected&&<><button type="button" onClick={()=>host.mute()}>{view.muted?'Activar micrófono':'Silenciar'}</button><button type="button" onClick={()=>void host.camera()}>{view.video?'Apagar cámara':'Activar cámara'}</button></>}
      {view.call||view.busy?<button type="button" className="web-call-end" onClick={()=>void host.end()}>{incoming?'Rechazar':view.busy?'Cancelar':'Colgar'}</button>:<button type="button" onClick={()=>host.dismiss()}>Cerrar</button>}
    </div>
    <small>Los medios usan WebRTC cifrado. El gateway de WRGram gestiona las claves de la cuenta; no ofrece cifrado frente al propio gateway. Las llamadas entrantes requieren la aplicación abierta.</small>
  </section>;
}
export function WebCallOverlay(){
  const view=useSyncExternalStore(subscribeCalls,callView,callView),host=browserCalls();
  if(!host||(!view.call&&!view.busy&&!view.error))return null;
  return <CallDialog view={view} host={host}/>;
}
