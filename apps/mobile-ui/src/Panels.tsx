import { useEffect, useState } from 'react';
import { ChevronRight, LoaderCircle, LockKeyhole, Mic, MicOff, RefreshCw, Sparkles, Volume2 } from 'lucide-react';
import type { State } from './contract';
import { assistantVoice, assistantVoiceFrame, onAssistantVoice, callaAssistantVoice } from './web-assistant-voice';
import { AssistantModels } from './AssistantModels';
import { wriaStatusLabel } from '../../../packages/assistant/src/options';
type Run=<T=unknown>(method:string,params?:Record<string,unknown>)=>Promise<T|undefined>;

export function Assistant({state,run}:{state:State;run:Run}){
  const [text,setText]=useState('');
  const [voz,setVoz]=useState(assistantVoiceFrame());
  const [aviso,setAviso]=useState('');
  useEffect(()=>onAssistantVoice(setVoz),[]);
  const di=(pedido:{enabled?:boolean;duplex?:boolean},fallo:string)=>{
    setAviso('');
    void assistantVoice(pedido).catch(error=>setAviso(error instanceof Error?error.message:fallo));
  };
  return <main className="feature-page assistant-page">
    <header className="simple-heading">
      <span className="pill"><Sparkles size={13}/>WR IA</span>
      <h1>Un poco de claridad.<br/><em>Un mundo de ideas.</em></h1>
      <p>Tu asistente independiente. Nunca lee tus conversaciones.</p>
    </header>
    <div className="assistant-content">
      <AssistantModels option={state.assistant.option} busy={state.assistant.busy} ready={state.assistant.ready}
        select={option=>{callaAssistantVoice();setText('');void run('assistant.status',{option});}}/>
      <div className="assistant-status">
        <span className="section-icon"><Sparkles/></span>
        <div>
          <strong>{wriaStatusLabel(state.assistant.state)}</strong>
          <p>{state.assistant.option==='free-pool'?'Conjunto gratuito':state.assistant.option==='qoder-efficient'?'Motor eficiente':state.assistant.option==='qoder'?'Motor alternativo':'Motor principal'} de WRIA · sin respaldo automático</p>
        </div>
        <button className="icon-button" aria-label="Actualizar estado de IA" onClick={()=>void run('assistant.status')}><RefreshCw size={18}/></button>
      </div>
      {state.assistant.turns.map((turn,i)=><div key={i} className={`assistant-turn ${turn.role}`}><strong>{turn.role==='user'?'Tú':'WR IA'}</strong><p>{turn.content}</p></div>)}
      <label className="consent-check">
        <input type="checkbox" checked={state.assistant.consent} onChange={event=>void run('assistant.consent',{value:event.target.checked})}/>
        <span>{state.assistant.option==='free-pool'?'Acepto enviar mis instrucciones e historial a uno de los servicios del conjunto gratuito, seleccionado automáticamente y descrito en la política de privacidad.':'Acepto enviar mis instrucciones y este historial de IA al servicio externo de WRIA descrito en la política de privacidad.'} No se adjuntan chats ni notas de Telegram.{state.platform==='web'?' El micrófono solo se abre si tú lo activas: el dictado se procesa mediante el servicio de WRIA descrito en esa política.':''}</span>
      </label>
      {state.platform==='web'&&(!state.assistant.option||state.assistant.option==='primary')&&<div className="assistant-voice">
        <div className="assistant-voice-row">
          <button type="button" className={`voice-toggle ${voz.live?'live':''}`} aria-pressed={voz.live} disabled={!state.assistant.ready||!state.assistant.consent} onClick={()=>di({enabled:!voz.live,duplex:voz.duplex},'El navegador no pudo abrir el micrófono.')}>
            {voz.live?<MicOff size={17}/>:<Mic size={17}/>}{voz.live?'Silenciar el micrófono':'Hablar con WR IA'}
          </button>
          <button type="button" className={`voice-mode ${voz.duplex?'duplex':''}`} aria-pressed={voz.duplex} disabled={!voz.live} onClick={()=>di({duplex:!voz.duplex},'El navegador no pudo cambiar el modo.')}>
            {voz.duplex?<Volume2 size={17}/>:<Mic size={17}/>} {voz.duplex?'Duplex: escucha mientras responde':'Por turnos: calla mientras responde'}
          </button>
        </div>
        {voz.live&&<div className="assistant-voice-live"><span className="voice-level"><i style={{width:`${Math.round(voz.level*100)}%`}}/></span><strong>{wriaStatusLabel(voz.phase)}</strong></div>}
        {voz.heard&&<p className="assistant-voice-heard"><span>Escuchado</span>{voz.heard}</p>}
        {voz.live&&!voz.voice&&<p className="assistant-voice-note">Este navegador no pone voz sintética: WR IA se lee en pantalla.</p>}
        {aviso&&<p className="auth-error">{wriaStatusLabel(aviso)}</p>}
      </div>}
      <textarea className="large-input" aria-label="Tu instrucción para WR IA" placeholder="¿Qué idea tienes en mente?" value={text} maxLength={4000} onChange={event=>setText(event.target.value)}/>
      <button className="primary full" disabled={!state.assistant.ready||!state.assistant.consent||state.assistant.busy||!text.trim()} onClick={()=>void run('assistant.send',{text})}>
        {state.assistant.busy?<LoaderCircle size={18} className="spin"/>:<Sparkles size={18}/>}Consultar WR IA
      </button>
      <button className="text-button" onClick={()=>{setText('');void run('assistant.consent',{value:false});}}>Revocar consentimiento y vaciar conversación</button>
      {state.platform!=='web'&&<button className="text-button" onClick={()=>void run('native.assistant')}>Notas personales y propuestas confirmadas<ChevronRight size={16}/></button>}
      {state.assistant.error&&<p className="auth-error">{wriaStatusLabel(state.assistant.error)}</p>}
      <div className="honest-note"><LockKeyhole size={17}/><p>{state.assistant.ready?'WR IA está disponible. Solo se envían tus instrucciones y el historial de este asistente con tu consentimiento.':'WR IA todavía no está disponible. Cuando el servicio esté configurado, podrás enviar tus instrucciones con tu consentimiento.'}</p></div>
    </div>
  </main>;
}
