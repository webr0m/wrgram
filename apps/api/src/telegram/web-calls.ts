import { TelegramGatewayError } from './tdlib';
import type { WebCallSummary, WebCallEvent } from '@wrgram/telegram';

type Td = Record<string, any>;
type Invoke = (query: Td) => Promise<Td>;
export type { WebCallSummary, WebCallEvent } from '@wrgram/telegram';
export const WEB_CALL_PROTOCOL = {_: 'callProtocol', udp_p2p:true, udp_reflector:true, min_layer:92, max_layer:92, library_versions:['13.0.0']};
const reject = (message:string,status=400):never => {throw new TelegramGatewayError(status,message);};
const client = (value:unknown) => typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)?value:reject('El motor de llamada no está vinculado a esta pestaña.');
const positive = (value:unknown) => typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)?value:reject('Contacto de llamada no válido.');

/** One leased browser owns the call. Keys/relay passwords NEVER go to SSE or the global snapshot. */
export class WebCalls {
  private current?:Td;
  private owner='';
  private opening=false;
  private target='';
  private generation=0;
  private lease?:ReturnType<typeof setTimeout>;
  private signals:string[]=[];
  private closed=false;
  private connectedAt=0;
  private videoUsed=false;
  constructor(private readonly invoke:Invoke,private readonly self:()=>string,private readonly emit:(event:WebCallEvent)=>void,private readonly name:(peer:string)=>string=()=> 'Contacto de Telegram') {}
  snapshot():WebCallSummary|null {
    const call=this.current;if(!call)return null;
    return {id:Number(call.id),peer:String(call.user_id),name:this.name(String(call.user_id)),outgoing:call.is_outgoing===true,video:call.is_video===true,
      state:String(call.state?._??'callStatePending'),received:call.state?.is_received===true,emojis:(call.state?.emojis??[]).filter((x:unknown)=>typeof x==='string').slice(0,4)};
  }
  private publish(){this.emit({type:'call',call:this.snapshot()});}
  private renew(milliseconds=35000){
    clearTimeout(this.lease);
    this.lease=setTimeout(()=>{void this.finish(true).catch(()=>undefined);},milliseconds);this.lease.unref();
  }
  update(call:Td){
    if(this.closed||!Number.isSafeInteger(call?.id)||call.id<=0)return;
    if(this.current&&this.current.id!==call.id){
      if(!call.is_outgoing&&call.state?._==='callStatePending')void this.discard(call.id,false,0,call.is_video===true).catch(()=>undefined);
      return;
    }
    if(!this.current){
      if(call.state?._!=='callStatePending')return;
      if(this.opening&&!call.is_outgoing){void this.discard(call.id,false,0,call.is_video===true).catch(()=>undefined);return;}
      if(call.is_outgoing&&(!this.opening||String(call.user_id)!==this.target))return;
      this.current=call;this.renew(call.is_outgoing?45000:60000);
    }else this.current=call;
    if(['callStateDiscarded','callStateError'].includes(call.state?._)){
      this.generation++;this.clear();this.publish();return;
    }
    this.publish();
  }
  signal(callId:number,data:unknown){
    if(this.closed||this.current?.id!==callId||!this.owner)return;
    const encoded=Buffer.isBuffer(data)?data.toString('base64'):typeof data==='string'?data:'';
    if(!encoded||encoded.length>90000||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return;
    // A short replay buffer bridges the ready/key request; ciphertext only, bounded per call.
    if(this.signals.length>=64)this.signals.shift();this.signals.push(encoded);
    this.emit({type:'callSignal',callId,data:encoded});
  }
  async operation(method:string,params:Record<string,unknown>):Promise<unknown>{
    if(this.closed)reject('La sesión de llamadas se cerró.',409);
    if(method==='call.capabilities')return {engine:'tgcalls-13',voice:true,video:true,group:false};
    const browser=client(params.clientId);
    if(method==='call.open'){
      if(params.engine!=='tgcalls-13')reject('Falta integrar el motor de medios de Telegram.');
      if(params.resume===true){if(!this.current||this.owner!==browser)reject('La llamada ya terminó.',409);return this.owned(browser);}
      if(this.opening||this.current)reject('Ya hay una llamada activa en esta sesión.',409);
      if(typeof params.video!=='boolean')reject('Indica si la llamada usará vídeo.');
      this.opening=true;this.owner=browser;this.target='';const epoch=++this.generation;
      try{
        let peer:string;
        if(params.userId!==undefined)peer=positive(params.userId);
        else {
          const chatId=positive(params.id);
          const chat=await this.invoke({_: 'getChat',chat_id:chatId});
          if(chat.type?._!=='chatTypePrivate')reject('Solo están disponibles las llamadas individuales.');
          peer=positive(String(chat.type.user_id));
        }
        if(peer===this.self())reject('No puedes llamarte a ti mismo.');
        const user=await this.invoke({_: 'getUser',user_id:peer});
        if(user.type?._==='userTypeBot'||user.type?._==='userTypeDeleted')reject('Esta cuenta no admite llamadas.');
        const info=await this.invoke({_: 'getUserFullInfo',user_id:peer});
        if(info.can_be_called!==true)reject('Este contacto no está disponible para llamadas.');
        if(this.closed||epoch!==this.generation)reject('La llamada se canceló.',409);
        this.target=peer;
        const result=await this.invoke({_: 'createCall',user_id:peer,protocol:WEB_CALL_PROTOCOL,is_video:params.video});
        if(this.closed||epoch!==this.generation){await this.discard(Number(result.id),true,0,params.video===true);reject('La llamada se canceló.',409);}
        if(!this.current)this.current={_: 'call',id:result.id,user_id:peer,is_outgoing:true,is_video:params.video,state:{_: 'callStatePending'}};
        this.renew();this.publish();return this.owned(browser);
      }catch(error){if(epoch===this.generation){this.clear();this.publish();}throw error;}
      finally{if(epoch===this.generation)this.opening=false;}
    }
    if(method==='call.state'){
      if(!this.current)return {call:null};
      if(!this.owner)return {call:this.snapshot()};
      return this.owned(browser);
    }
    if(!this.current||params.callId!==this.current.id)reject('La llamada ya terminó o cambió.',409);
    if(method==='call.accept'){
      if(params.engine!=='tgcalls-13')reject('Falta integrar el motor de medios de Telegram.');
      if(this.owner||this.current!.is_outgoing||this.current!.state?._!=='callStatePending')reject('La llamada ya fue atendida.',409);
      const id=this.current!.id,epoch=this.generation;
      this.owner=browser;this.renew();
      try{
        await this.invoke({_: 'acceptCall',call_id:id,protocol:WEB_CALL_PROTOCOL});
        if(this.closed||epoch!==this.generation||this.current?.id!==id)reject('La llamada se canceló.',409);
        return this.owned(browser);
      }
      catch(error){if(epoch===this.generation&&this.current?.id===id)await this.finish(true).catch(()=>undefined);throw error;}
    }
    if(this.owner&&this.owner!==browser)reject('La llamada pertenece a otra pestaña.',409);
    if(method==='call.end'){this.videoUsed ||= params.video===true;await this.finish(params.disconnected===true);return true;}
    // Authorization must not drain the replay buffer. Only call.state/open/accept deliver it.
    if(this.owner!==browser)reject('La llamada pertenece a otra pestaña.',409);
    if(method==='call.ping'){
      this.videoUsed ||= params.video===true;
      if(params.connected===true&&!this.connectedAt)this.connectedAt=Date.now();
      this.renew();return {call:this.snapshot()};
    }
    if(method==='call.signal'){
      if(this.current!.state?._!=='callStateReady')reject('La llamada aún no está preparada.',409);
      const data=params.data;
      if(typeof data!=='string'||data.length<4||data.length>90000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))reject('Señal de llamada no válida.');
      const bytes=Buffer.from(data as string,'base64');
      if(bytes.length>65536)reject('Señal de llamada demasiado grande.');
      await this.invoke({_: 'sendCallSignalingData',call_id:this.current!.id,data:bytes.toString('base64')});return true;
    }
    reject('Operación de llamada no disponible.');
  }
  private owned(browser:string){
    if(!this.current||this.owner!==browser)reject('La llamada pertenece a otra pestaña.',409);
    const ready=this.current!.state;
    return {call:this.snapshot(),...(ready?._==='callStateReady'?{ready:{
      protocol:ready.protocol,encryptionKey:Buffer.isBuffer(ready.encryption_key)?ready.encryption_key.toString('base64'):ready.encryption_key,
      allowP2p:ready.allow_p2p===true,customParameters:ready.custom_parameters??'',
      servers:(ready.servers??[]).filter((s:Td)=>s.type?._==='callServerTypeWebrtc').slice(0,32).map((s:Td)=>({
        ip:s.ip_address,ipv6:s.ipv6_address,port:s.port,username:s.type.username,password:s.type.password,turn:s.type.supports_turn===true,stun:s.type.supports_stun===true,
      })),signals:this.signals.splice(0),
    }}:{})};
  }
  private discard(id:number,disconnected:boolean,duration:number,video=false){return this.invoke({_: 'discardCall',call_id:id,is_disconnected:disconnected,invite_link:'',duration,is_video:video,connection_id:'0'});}
  private async finish(disconnected:boolean){
    const id=Number(this.current?.id),video=this.videoUsed||this.current?.is_video===true,duration=this.connectedAt?Math.floor((Date.now()-this.connectedAt)/1000):0;
    this.generation++;this.clear();this.publish();
    if(id>0)await this.discard(id,disconnected,duration,video);
  }
  private clear(){clearTimeout(this.lease);this.current=undefined;this.owner='';this.target='';this.opening=false;this.signals=[];this.connectedAt=0;this.videoUsed=false;}
  async close(){if(this.closed)return;this.closed=true;await this.finish(true);}
}
