import {CallCipher,callBase64,callBytes} from './web-call-crypto';
import {CallSctp} from './web-call-sctp';
import {CallMedia,type CallMessage} from './web-call-media';
import {securityFrame} from './web-security';
export interface BrowserCall {id:number;peer:string;name:string;outgoing:boolean;video:boolean;state:string;received:boolean;emojis:string[]}
export interface CallView {call:BrowserCall|null;status:string;error:string;busy:boolean;connected:boolean;muted:boolean;video:boolean;remoteMuted:boolean;remoteVideo:boolean;local?:MediaStream;remote?:MediaStream}
interface Ready {encryptionKey:string;protocol:{library_versions:string[]};allowP2p:boolean;servers:{ip:string;ipv6:string;port:number;username:string;password:string;turn:boolean;stun:boolean}[];signals:string[];customParameters:string}
interface Answer {call:BrowserCall|null;ready?:Ready}
type Rpc = (method:string,params:Record<string,unknown>)=>Promise<unknown>;
const empty = ():CallView=>({call:null,status:'',error:'',busy:false,connected:false,muted:false,video:false,remoteMuted:false,remoteVideo:false});
let installed:BrowserCalls|undefined;
const listeners=new Set<()=>void>();
const notify=()=>{for(const listener of listeners)listener();};
const idle=empty();
export const callView=()=>installed?.snapshot()??idle;
export const subscribeCalls=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
export const browserCalls=()=>installed;
export class BrowserCalls {
  private view=empty();
  private readonly clientId=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  private media?:CallMedia;
  private cipher?:CallCipher;
  private sctp?:CallSctp;
  private stream?:MediaStream;
  private own=false;
  private videoUsed=false;
  private dead=false;
  private generation=0;
  private heartbeat?:ReturnType<typeof setInterval>;
  private watchdog?:ReturnType<typeof setTimeout>;
  private encode=Promise.resolve();
  private decode=Promise.resolve();
  private rawSend=Promise.resolve();
  private preparing?:Promise<void>;
  private queued:string[]=[];
  private readonly pageHide=()=>this.close();
  constructor(private readonly rpc:Rpc){
    installed?.close();installed=this;notify();if(typeof window!=='undefined')window.addEventListener?.('pagehide',this.pageHide);
  }
  snapshot(){return this.view;}
  private patch(patch:Partial<CallView>){if(this.dead)return;this.view={...this.view,...patch};notify();}
  private async request(method:string,params:Record<string,unknown>={}):Promise<Answer>{
    return await this.rpc(method,{...params,clientId:this.clientId,engine:'tgcalls-13'}) as Answer;
  }
  async open(params:Record<string,unknown>){
    if(params.resume===true){if(!this.view.call)throw new Error('La llamada ya terminó.');this.patch({});return true;}
    if(this.dead||this.view.call||this.view.busy||this.own)throw new Error('Ya hay una llamada en curso.');
    this.patch({busy:true,error:'',status:'Preparando micrófono y cámara…'});const generation=++this.generation;
    try{
      const capabilities=await this.request('call.capabilities') as unknown as {engine?:string};
      this.checkGeneration(generation);
      if(capabilities.engine!=='tgcalls-13')throw new Error('El servidor aún no tiene el motor de llamadas compatible.');
      await this.capture(params.video===true,generation);
      const answer=await this.request('call.open',{...params,video:params.video===true});
      if(this.dead||generation!==this.generation){if(answer.call)void this.request('call.end',{callId:answer.call.id}).catch(()=>undefined);return false;}
      this.own=true;this.patch({call:answer.call,busy:false,status:'Llamando…',video:params.video===true});this.watch();await this.prepare(answer);return true;
    }catch(error){if(generation===this.generation)this.fail(error);throw error;}
  }
  async accept(video=false){
    const call=this.view.call;if(!call||this.own||this.view.busy)return;
    this.patch({busy:true,error:''});const generation=++this.generation;
    try{
      await this.capture(video,generation);
      const answer=await this.request('call.accept',{callId:call.id});
      if(this.dead||generation!==this.generation){void this.request('call.end',{callId:call.id}).catch(()=>undefined);return;}
      this.own=true;this.patch({busy:false,call:answer.call,status:'Conectando…',video});this.watch();await this.prepare(answer);
    }catch(error){if(generation===this.generation){
      if(this.own)this.fail(error);
      else{this.release();this.patch({busy:false,error:message(error),local:undefined,video:false});}
    }}
  }
  private checkGeneration(generation:number){if(this.dead||generation!==this.generation)throw new Error('La llamada se canceló.');}
  private async capture(video:boolean,generation:number){
    this.checkGeneration(generation);
    if(securityFrame().locked)throw new Error('Desbloquea WRGram antes de iniciar una llamada.');
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection!=='function'||typeof CompressionStream!=='function'||typeof DecompressionStream!=='function'||!crypto.subtle)
      throw new Error('Este navegador no admite el motor de llamadas. Usa una versión actual de Chrome, Edge, Firefox o Safari.');
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:video?{width:{ideal:640},height:{ideal:480},frameRate:{ideal:15,max:30}}:false});
    if(this.dead||generation!==this.generation){stream.getTracks().forEach(t=>t.stop());throw new Error('La llamada se canceló.');}
    this.stream=stream;this.videoUsed ||= stream.getVideoTracks().length>0;this.patch({local:stream});
  }
  event(event:Record<string,unknown>){
    if(this.dead)return;
    if(event.type==='call'){
      const call=event.call as BrowserCall|null;
      if(!call){if(this.view.call||this.own)this.generation++;this.release();this.patch({...empty(),status:this.view.call?'Llamada finalizada':''});return;}
      if(!this.own&&!this.view.busy&&(call.outgoing||call.state!=='callStatePending')){this.patch({call:null,status:'Llamada atendida en otra pestaña'});return;}
      this.patch({call,status:call.state==='callStatePending'?(call.outgoing?(call.received?'Sonando…':'Llamando…'):'Llamada entrante · cámara apagada'):this.view.connected?'En llamada':'Conectando…'});
      if(this.own&&call.state==='callStateReady'){const epoch=this.generation;void this.refresh().catch(error=>{if(epoch===this.generation)this.fail(error);});}
    }else if(event.type==='callSignal'&&this.own&&this.view.call?.id===event.callId&&typeof event.data==='string'){
      if(this.sctp)this.sctp.receive(callBytes(event.data));
      else if(this.queued.length<64)this.queued.push(event.data);
      else this.fail(new Error('Demasiadas señales pendientes.'));
    }
  }
  private async refresh(){
    if(this.preparing)return this.preparing;
    const epoch=this.generation;
    const preparing=this.request('call.state').then(answer=>{
      if(!this.dead&&epoch===this.generation)return this.prepare(answer);
    }).finally(()=>{if(this.preparing===preparing)this.preparing=undefined;});
    this.preparing=preparing;return preparing;
  }
  private async prepare(answer:Answer){
    if(this.dead||!this.own||!answer.call||answer.call.id!==this.view.call?.id||!answer.ready||this.media)return;
    const ready=answer.ready,call=answer.call,epoch=this.generation;
    if(!Array.isArray(ready.protocol?.library_versions)||!ready.protocol.library_versions.includes('13.0.0'))throw new Error('El contacto usa un protocolo de llamada incompatible.');
    let parameters:Record<string,unknown>={};try{parameters=JSON.parse(ready.customParameters||'{}');}catch{/* optional server configuration */}
    const servers:RTCIceServer[]=[];
    for(const s of ready.servers){
      if(!Number.isInteger(s.port)||s.port<1||s.port>65535)continue;
      const hosts=[s.ip,s.ipv6].filter(Boolean).filter(h=>/^[a-zA-Z0-9.:-]+$/.test(h)).map(h=>h.includes(':')?`[${h}]`:h);
      const urls=hosts.flatMap(h=>[...(s.turn?[`turn:${h}:${s.port}`]:[]),...(s.stun&&ready.allowP2p?[`stun:${h}:${s.port}`]:[])]);
      if(urls.length)servers.push({urls,username:s.username,credential:s.password});
    }
    if(!ready.allowP2p&&!servers.some(s=>(Array.isArray(s.urls)?s.urls:[s.urls]).some(u=>u.startsWith('turn:'))))throw new Error('Telegram no ofreció un relay TURN compatible con este navegador.');
    if(!this.stream)throw new Error('El micrófono ya no está disponible.');
    const cipher=new CallCipher(callBytes(ready.encryptionKey),call.outgoing);this.cipher=cipher;
    const emitRaw=(bytes:Uint8Array)=>{
      if(this.dead||epoch!==this.generation)return;
      this.rawSend=this.rawSend.then(async()=>{if(!this.dead&&epoch===this.generation)await this.request('call.signal',{callId:call.id,data:callBase64(bytes)});}).catch(error=>{if(epoch===this.generation)this.fail(error);});
    };
    const decrypt=(bytes:Uint8Array)=>{
      this.decode=this.decode.then(async()=>{if(this.dead||epoch!==this.generation)return;const message=await cipher.decode(bytes);if(message&&!this.dead&&epoch===this.generation)await this.media?.receive(message as unknown as CallMessage);}).catch(error=>{if(epoch===this.generation)this.fail(error);});
    };
    const sctp=new CallSctp(emitRaw,decrypt,()=>this.fail(new Error('Se interrumpió la señalización de la llamada.')));this.sctp=sctp;
    const noSctp=parameters.network_signaling_nosctp===true;
    this.media=new CallMedia(this.stream,servers,call.outgoing,ready.allowP2p,message=>{
      this.encode=this.encode.then(async()=>{
        const bytes=await cipher.encode(message);if(this.dead||epoch!==this.generation)return;
        if(noSctp)emitRaw(bytes);else sctp.sendMessage(bytes);
      }).catch(error=>{if(epoch===this.generation)this.fail(error);});
    },patch=>{
      if(this.dead||epoch!==this.generation)return;
      if(patch.state==='failed'||patch.state==='closed'){this.fail(new Error('No se pudo mantener la conexión de audio y vídeo.'));return;}
      const {state,...media}=patch;
      this.videoUsed ||= media.video===true;
      this.patch({...media,...(state?{connected:state==='connected',status:state==='connected'?'En llamada':'Conectando…'}:{})});
      if(state==='connected')clearTimeout(this.watchdog);
    });
    // No-SCTP is a server-selected protocol option, never a user-supplied shortcut.
    if(noSctp){sctp.receive=decrypt;}else sctp.start(call.outgoing);
    for(const data of [...ready.signals,...this.queued.splice(0)])this.sctp.receive(callBytes(data));
    await this.media.start();
  }
  private watch(){
    clearInterval(this.heartbeat);clearTimeout(this.watchdog);
    const epoch=this.generation;
    this.watchdog=setTimeout(()=>this.fail(new Error('Telegram no completó la conexión de la llamada.')),60000);
    let pinging=false;
    this.heartbeat=setInterval(()=>{
      const call=this.view.call;if(!this.own||!call||pinging)return;pinging=true;
      void this.request('call.ping',{callId:call.id,connected:this.view.connected,video:this.videoUsed}).then(answer=>{if(this.dead||epoch!==this.generation)return;if(!answer.call){this.generation++;this.release();this.patch(empty());}else if(!this.media&&answer.call.state==='callStateReady')return this.refresh();}).catch(error=>{if(epoch===this.generation)this.fail(error);}).finally(()=>{pinging=false;});
    },10000);
  }
  mute(){this.media?.mute();}
  async camera(){try{await this.media?.camera();}catch(error){this.patch({error:message(error)});}}
  async end(){
    const id=this.view.call?.id,video=this.videoUsed,epoch=++this.generation;this.release();this.patch({...empty(),status:'Llamada finalizada'});
    if(id)try{await this.request('call.end',{callId:id,video});}catch(error){if(epoch===this.generation)this.patch({error:message(error)});}
  }
  private fail(error:unknown){
    const id=this.own?this.view.call?.id:undefined,video=this.videoUsed;this.generation++;this.release();
    this.patch({...empty(),error:message(error)});
    if(id)void this.request('call.end',{callId:id,video,disconnected:true}).catch(()=>undefined);
  }
  private release(){
    clearInterval(this.heartbeat);clearTimeout(this.watchdog);this.media?.close();this.media=undefined;this.cipher?.close();this.cipher=undefined;this.sctp?.close();this.sctp=undefined;
    this.stream?.getTracks().forEach(t=>t.stop());this.stream=undefined;this.own=false;this.videoUsed=false;this.queued=[];
    this.preparing=undefined;this.encode=Promise.resolve();this.decode=Promise.resolve();this.rawSend=Promise.resolve();
  }
  dismiss(){if(!this.view.call)this.patch(empty());}
  reset(){this.generation++;this.release();this.patch(empty());}
  close(){
    if(this.dead)return;const id=this.own?this.view.call?.id:undefined,video=this.videoUsed;
    this.dead=true;this.generation++;this.release();if(typeof window!=='undefined')window.removeEventListener?.('pagehide',this.pageHide);
    if(id)void this.request('call.end',{callId:id,video}).catch(()=>undefined);
    if(installed===this){installed=undefined;notify();}
  }
}
const message=(error:unknown)=>error instanceof Error?error.name==='NotAllowedError'?'Permiso de cámara o micrófono denegado. No se llamó al contacto.':error.message:'No se pudo completar la llamada.';
