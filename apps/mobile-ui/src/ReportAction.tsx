import { useEffect, useRef, useState } from 'react';
import { Flag, LoaderCircle } from 'lucide-react';
import { snapshot } from './bridge';

type Run=<T=unknown>(method:string,params?:Record<string,unknown>)=>Promise<T|undefined>;
/**
 * Los pasos que el puente puede pedir. Cada uno lleva el token con el que el servidor reconoce su flujo: la
 * revisión antes de escribir, los motivos que publica Telegram, los detalles que pide y los mensajes que ofrece
 * como prueba. Lo ofertado son posiciones, nunca un identificador que alguien pueda reescribir en la consola.
 */
type Step=
  |{token:string;step:'confirm';title:string;text:string}
  |{token:string;step:'options';title:string;options:{index:number;text:string}[]}
  |{token:string;step:'text';title:string;text:string;optional:boolean}
  |{token:string;step:'messages';title:string;hint:string;messages:{index:number;label:string}[]};
/** El paso de `sponsored.report` llegó antes de la máquina de estados y no trae `step`: se responde igual. */
type Paso=Step|{token:string;title?:string;options:{index:number;text:string}[]};
type Response=Paso|boolean|{hidden?:boolean;reported?:boolean};
export function ReportAction({id,message=false,sponsored=false,chatId,run}:{id:string;message?:boolean;sponsored?:boolean;chatId?:string;run:Run}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [step,setStep]=useState<Paso>();
  const [details,setDetails]=useState(''),[picked,setPicked]=useState<number[]>([]);
  const alive=useRef(true),pending=useRef(false);
  const account=useRef(snapshot().selfId);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  async function report(extra:Record<string,unknown>={}) {
    if(pending.current)return;
    const owner=account.current;
    if(snapshot().selfId!==owner){setError('La cuenta cambió. Vuelve a abrir el menú.');return;}
    pending.current=true;setBusy(true);setError('');setNotice('');
    try {
      const done=await run<Response>(sponsored?'sponsored.report':message?'message.report':'chat.report',{id,accountId:owner,...(step?{token:step.token}:{}),...extra,...(message||sponsored?{chatId}:{})});
      if(!alive.current||snapshot().selfId!==owner)return;
      if(done&&typeof done==='object'&&'token'in done){setStep(done);setDetails('');setPicked([]);return;}
      setStep(undefined);
      if(done===undefined)throw new Error('No se confirmó la denuncia. Comprueba su estado antes de repetirla.');
      const verdict=typeof done==='object'?done:{hidden:false,reported:done===true};
      if(verdict.hidden)setNotice('Telegram confirmó que los mensajes patrocinados están ocultos.');
      else if(verdict.reported)setNotice('Telegram confirmó la recepción de la denuncia.');
    } catch(reason) {
      // Un paso rechazado se cierra: seguir ofreciendo botones de un flujo que el servidor ya tiró sería mentir.
      if(alive.current){setError(reason instanceof Error?reason.message:'No se pudo tramitar la denuncia.');setStep(undefined);}
    } finally {
      pending.current=false;if(alive.current)setBusy(false);
    }
  }
  const title=step?.title??(sponsored?'Opciones del anuncio':'Opciones de la denuncia');
  return <><button type="button" className="menu-item text-danger" disabled={busy} onClick={()=>void report()}>{busy?<LoaderCircle className="spin" size={19}/>:<Flag size={19}/>}<span>{sponsored?'Opciones y denuncia del anuncio…':message?'Denunciar mensaje…':'Denunciar chat…'}</span></button>
    {step&&<div className="report-step" role="group" aria-label={title}>
      {step.title&&<small>{step.title}</small>}
      {'step'in step&&step.step==='confirm'&&<>
        <p className="report-note">{step.text}</p>
        <div className="report-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>void report({cancel:true})}>Cancelar</button>
        <button type="button" disabled={busy} onClick={()=>void report({confirm:true})}>Continuar con la denuncia</button></div>
      </>}
      {'options'in step&&<div className="report-choices">{step.options.map(option=><button type="button" key={option.index} disabled={busy} onClick={()=>void report({option:option.index})}>{option.text}</button>)}</div>}
      {'step'in step&&step.step==='text'&&<>
        <input aria-label={step.text} placeholder={step.text} value={details} maxLength={1024} disabled={busy} onChange={event=>setDetails(event.target.value)}/>
        <div className="report-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>void report({cancel:true})}>Cancelar</button>
        <button type="button" disabled={busy||!step.optional&&!details.trim()} onClick={()=>void report({text:details})}>Enviar denuncia</button></div>
      </>}
      {'step'in step&&step.step==='messages'&&<>
        <div className="report-pick">{step.messages.map(item=><label key={item.index}>
          <input type="checkbox" checked={picked.includes(item.index)} disabled={busy||!picked.includes(item.index)&&picked.length>=20}
            onChange={event=>setPicked(list=>event.target.checked?[...new Set([...list,item.index])].slice(0,20):list.filter(one=>one!==item.index))}/>
          <span>{item.label}</span></label>)}</div>
        <small>{step.hint}</small>
        <div className="report-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>void report({cancel:true})}>Cancelar</button>
        <button type="button" disabled={busy||!picked.length||picked.length>20} onClick={()=>void report({messages:picked})}>Denunciar seleccionados</button></div>
      </>}
    </div>}
    {notice&&<p className="settings-note" role="status">{notice}</p>}{error&&<p className="settings-note settings-error" role="alert">{error}</p>}</>;
}
