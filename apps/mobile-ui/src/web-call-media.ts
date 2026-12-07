export type CallPayload = { id: number; name: string; clockrate: number; channels: number; parameters: Record<string,string>; feedbackTypes: {type:string;subtype:string}[] };
export type CallContent = { type: 'audio'|'video'; ssrc: string; ssrcGroups: {semantics:string;ssrcs:string[]}[]; payloadTypes: CallPayload[]; rtpExtensions:{id:number;uri:string}[] };
export type CallSetup = { '@type':'InitialSetup'; ufrag:string;pwd:string;renomination:boolean;fingerprints:{hash:string;setup:string;fingerprint:string}[] };
export type CallMessage = CallSetup | { '@type':'NegotiateChannels';exchangeId:string;contents:CallContent[] } | { '@type':'Candidates';candidates:{sdpString:string}[] } | { '@type':'MediaState';muted:boolean;videoState:string;videoRotation:number;screencastState:string;lowBattery:boolean };
type Section = { kind:string;mid:string;lines:string[] };
const value = (lines:string[],key:string) => lines.find(l=>l.startsWith(key))?.slice(key.length) ?? '';
function sections(sdp:string):Section[] {
  const result:Section[]=[];let current:Section|undefined;
  for(const line of sdp.split(/\r?\n/).filter(Boolean)){
    if(line.startsWith('m=')){current={kind:line.slice(2).split(' ')[0],mid:'',lines:[]};result.push(current);}
    if(current){current.lines.push(line);if(line.startsWith('a=mid:'))current.mid=line.slice(6);}
  }
  return result;
}
function codecs(section:Section): CallPayload[] {
  return section.lines.filter(l=>l.startsWith('a=rtpmap:')).map(line=>{
    const match=/^a=rtpmap:(\d+) ([^/]+)\/(\d+)(?:\/(\d+))?/.exec(line)!;
    const id=Number(match[1]),parameters:Record<string,string>={};
    for(const raw of value(section.lines,`a=fmtp:${id} `).split(';')){
      const at=raw.indexOf('=');
      if(at>0)parameters[raw.slice(0,at).trim()]=raw.slice(at+1).trim();
    }
    const feedbackTypes=section.lines.filter(l=>l.startsWith(`a=rtcp-fb:${id} `)).map(l=>{const [type,...rest]=l.slice(`a=rtcp-fb:${id} `.length).split(' ');return {type,subtype:rest.join(' ')};});
    return {id,name:match[2],clockrate:Number(match[3]),channels:Number(match[4]??(section.kind==='audio'?1:0)),parameters,feedbackTypes};
  });
}
function extensions(section:Section) {return section.lines.filter(l=>l.startsWith('a=extmap:')).map(l=>{const m=/^a=extmap:(\d+)(?:\/\w+)? (\S+)/.exec(l)!;return {id:Number(m[1]),uri:m[2]};});}
export function callSetup(sdp:string):CallSetup {
  const lines=sdp.split(/\r?\n/);
  const fingerprints=[...new Set(lines.filter(l=>l.startsWith('a=fingerprint:')))].map(l=>{const [hash,fingerprint]=l.slice(14).split(' ');return {hash,fingerprint,setup:value(lines,'a=setup:')};});
  if(!fingerprints.length)throw new Error('WebRTC no generó una huella DTLS.');
  return {'@type':'InitialSetup',ufrag:value(lines,'a=ice-ufrag:'),pwd:value(lines,'a=ice-pwd:'),renomination:false,fingerprints};
}
function content(section:Section,ssrc:string):CallContent {
  return {type:section.kind as 'audio'|'video',ssrc,
    ssrcGroups:section.lines.filter(l=>l.startsWith('a=ssrc-group:')).map(l=>{const [semantics,...ssrcs]=l.slice(13).split(' ');return {semantics,ssrcs};}),
    payloadTypes:codecs(section),rtpExtensions:extensions(section)};
}
export function callContents(sdp:string):{content:CallContent;mid:string}[] {
  return sections(sdp).filter(s=>['audio','video'].includes(s.kind)&&!s.lines.includes('a=recvonly')&&!s.lines.includes('a=inactive')).flatMap(s=>{
    const ssrc=/^a=ssrc:(\d+) /m.exec(s.lines.join('\n'))?.[1];return ssrc?[{content:content(s,ssrc),mid:s.mid}]:[];
  });
}
function clean(token:unknown,pattern:RegExp) {
  if(typeof token!=='string'||token.length>1024||!pattern.test(token))throw new Error('Señal multimedia no válida.');return token;
}
function mediaLines(mid:string,kind:string,source:CallContent|undefined,fallback:CallContent|undefined,direction:string,setup:CallSetup,answer:boolean) {
  const type=source??fallback;
  if(!type?.payloadTypes?.length)throw new Error('El contacto no ofreció un códec compatible.');
  const codecs=type.payloadTypes;
  if(codecs.length>64||type.rtpExtensions.length>32)throw new Error('Demasiados códecs de llamada.');
  const lines=[`m=${kind} 9 UDP/TLS/RTP/SAVPF ${codecs.map(p=>p.id).join(' ')}`,'c=IN IP4 0.0.0.0',`a=mid:${mid}`,'a=rtcp-mux','a=rtcp-rsize',`a=${direction}`,...transport(setup,answer)];
  for(const p of codecs){
    if(!Number.isInteger(p.id)||p.id<0||p.id>127||!Number.isInteger(p.clockrate)||p.clockrate<=0||!Number.isInteger(p.channels)||p.channels<0||p.channels>2)throw new Error('Códec de llamada no válido.');
    const name=clean(p.name,/^[A-Za-z0-9_-]+$/);
    lines.push(`a=rtpmap:${p.id} ${name}/${p.clockrate}${p.channels?'/'+p.channels:''}`);
    const params=Object.entries(p.parameters??{}).map(([k,v])=>`${clean(k,/^[\w-]+$/)}=${clean(String(v),/^[^\r\n;]+$/)}`).join(';');
    if(params)lines.push(`a=fmtp:${p.id} ${params}`);
    for(const fb of p.feedbackTypes??[])lines.push(`a=rtcp-fb:${p.id} ${clean(fb.type,/^[\w-]+$/)}${fb.subtype?' '+clean(fb.subtype,/^[\w -]+$/):''}`);
  }
  for(const ext of type.rtpExtensions){if(!Number.isInteger(ext.id)||ext.id<1||ext.id>255)throw new Error('Extensión RTP no válida.');lines.push(`a=extmap:${ext.id} ${clean(ext.uri,/^[^\s\r\n]+$/)}`);}
  if(source&&direction==='sendonly'){
    const all=new Set([clean(String(source.ssrc),/^\d{1,10}$/)]);
    for(const group of source.ssrcGroups??[]){const ids=group.ssrcs.map(n=>clean(String(n),/^\d{1,10}$/));ids.forEach(n=>all.add(n));lines.push(`a=ssrc-group:${clean(group.semantics,/^\w+$/)} ${ids.join(' ')}`);}
    for(const id of all)lines.push(`a=ssrc:${id} cname:telegram`,`a=ssrc:${id} msid:remote-${source.ssrc} track-${source.ssrc}`);
    lines.push(`a=msid:remote-${source.ssrc} track-${source.ssrc}`);
  }
  return lines;
}
function transport(setup:CallSetup,answer:boolean) {
  const lines=[`a=ice-ufrag:${clean(setup.ufrag,/^[A-Za-z0-9+/]+$/)}`,`a=ice-pwd:${clean(setup.pwd,/^[A-Za-z0-9+/]+$/)}`];
  if(!setup.fingerprints?.length||setup.fingerprints.length>4)throw new Error('Huella de llamada no válida.');
  for(const f of setup.fingerprints){
    const role=answer?(f.setup==='active'?'active':f.setup==='passive'?'passive':'passive'):'actpass';
    lines.push(`a=fingerprint:${clean(f.hash,/^sha-(?:256|384|512)$/)} ${clean(f.fingerprint,/^(?:[A-Fa-f0-9]{2}:){15,63}[A-Fa-f0-9]{2}$/)}`,`a=setup:${role}`);
  }
  return lines;
}
export class CallMedia {
  readonly peer:RTCPeerConnection;
  private senders=new Map<string,RTCRtpSender>();
  private localContents=new Map<string,{content:CallContent;mid:string}>();
  private remoteContents=new Map<string,CallContent>();
  private remoteMids=new Map<string,string>();
  private setup?:CallSetup;
  private pending?:{exchangeId:string;contents:CallContent[]};
  private exchange=crypto.getRandomValues(new Uint32Array(1))[0];
  private candidates:RTCIceCandidateInit[]=[];
  private queued:{exchangeId:string;contents:CallContent[]}[]=[];
  private channel?:RTCDataChannel;
  private closed=false;
  private makingOffer=false;
  private needsOffer=false;
  private serial=Promise.resolve();
  private videoTrack?:MediaStreamTrack;
  private audioTrack:MediaStreamTrack;
  private changingCamera=false;
  private disconnect?:ReturnType<typeof setTimeout>;
  constructor(readonly stream:MediaStream,iceServers:RTCIceServer[],private readonly outgoing:boolean,allowP2p:boolean,
    private readonly emit:(message:CallMessage)=>void,private readonly update:(patch:{state?:string;remote?:MediaStream;local?:MediaStream;muted?:boolean;video?:boolean;remoteMuted?:boolean;remoteVideo?:boolean})=>void){
    const audio=stream.getAudioTracks()[0];if(!audio)throw new Error('No hay micrófono disponible.');
    this.audioTrack=audio;this.videoTrack=stream.getVideoTracks()[0];
    this.peer=new RTCPeerConnection({iceServers,iceTransportPolicy:allowP2p?'all':'relay',bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'});
    this.peer.onicecandidate=e=>{if(e.candidate&&!this.closed)this.emit({'@type':'Candidates',candidates:[{sdpString:e.candidate.candidate}]});};
    this.peer.ontrack=e=>{this.update({remote:new MediaStream(this.peer.getReceivers().map(r=>r.track).filter(t=>t.readyState==='live'))});e.track.onunmute=()=>this.update({remote:new MediaStream(this.peer.getReceivers().map(r=>r.track).filter(t=>t.readyState==='live'))});};
    this.peer.onconnectionstatechange=()=>{
      clearTimeout(this.disconnect);this.update({state:this.peer.connectionState});
      if(this.peer.connectionState==='disconnected')this.disconnect=setTimeout(()=>this.update({state:'failed'}),20000);
    };
    this.peer.ondatachannel=e=>this.dataChannel(e.channel);
  }
  async start(){
    this.update({local:this.stream});
    if(this.outgoing){this.addOwnTracks();this.dataChannel(this.peer.createDataChannel('data'));await this.offer();}
  }
  private dataChannel(channel:RTCDataChannel){
    this.channel=channel;channel.onopen=()=>this.mediaState();
    channel.onmessage=e=>{
      if(typeof e.data!=='string'||e.data.length>4096)return;
      try{const m=JSON.parse(e.data);if(m['@type']==='MediaState')this.update({remoteMuted:m.muted===true,remoteVideo:m.videoState==='active'});}catch{/* ignore malformed control data */}
    };
  }
  private addOwnTracks(){
    for(const track of this.stream.getTracks())if(!this.senders.has(track.kind)){
      const t=this.peer.addTransceiver(track,{direction:'sendonly',streams:[this.stream]});this.senders.set(track.kind,t.sender);
    }
  }
  private mediaState(){
    if(this.channel?.readyState==='open')this.channel.send(JSON.stringify({'@type':'MediaState',muted:!this.audioTrack.enabled,videoState:this.videoTrack?.enabled?'active':'inactive',videoRotation:0,screencastState:'inactive',lowBattery:false}));
  }
  private announceSetup(){if(this.peer.localDescription?.sdp)this.emit(callSetup(this.peer.localDescription.sdp));}
  private async offer(){
    if(this.closed)return;
    if(this.makingOffer||this.pending||this.peer.signalingState!=='stable'){this.needsOffer=true;return;}
    this.needsOffer=false;
    this.makingOffer=true;
    try{
      await this.peer.setLocalDescription(await this.peer.createOffer());if(this.closed)return;
      const contents=callContents(this.peer.localDescription!.sdp);
      this.localContents=new Map(contents.map(c=>[c.content.ssrc,c]));
      const message={exchangeId:String(++this.exchange>>>0),contents:contents.map(c=>c.content)};
      this.pending=message;this.announceSetup();this.emit({'@type':'NegotiateChannels',...message});
    }finally{this.makingOffer=false;}
  }
  receive(message:CallMessage):Promise<void>{
    const next=this.serial.then(()=>this.process(message));
    this.serial=next.catch(()=>undefined);return next;
  }
  private async process(message:CallMessage){
    if(this.closed)return;
    if(message['@type']==='InitialSetup'){
      this.setup=message;
      // The remote answer can arrive before its ICE/DTLS setup. It must unblock our pending
      // offer; waiting for "no pending offer" here would deadlock the first negotiation.
      const index=this.pending?this.queued.findIndex(q=>String(q.exchangeId)===this.pending!.exchangeId):0;
      if(index>=0&&this.queued[index]){const [queued]=this.queued.splice(index,1);await this.process({'@type':'NegotiateChannels',...queued});}
      return;
    }
    if(message['@type']==='Candidates'){
      if(!Array.isArray(message.candidates)||message.candidates.length>64)throw new Error('Demasiados candidatos ICE.');
      for(const candidate of message.candidates){
        if(typeof candidate.sdpString!=='string'||candidate.sdpString.length>4096||/[\r\n]/.test(candidate.sdpString))throw new Error('Candidato ICE no válido.');
        const normalized=candidate.sdpString.replace(/^(candidate:\S+) 0 /,'$1 1 ');
        this.candidates.push({candidate:normalized,sdpMid:this.peer.remoteDescription?sections(this.peer.remoteDescription.sdp)[0]?.mid:undefined,sdpMLineIndex:0});
        if(this.candidates.length>256)throw new Error('Demasiados candidatos ICE.');
      }await this.flushCandidates();return;
    }
    if(message['@type']!=='NegotiateChannels')return;
    if(!Array.isArray(message.contents)||message.contents.length>3)throw new Error('Negociación de llamada no válida.');
    if(!this.setup){if(this.queued.length>=8)throw new Error('Demasiadas negociaciones de llamada.');this.queued.push(message);return;}
    const answer=this.pending?.exchangeId===String(message.exchangeId);
    if(!answer&&(this.pending||this.makingOffer)){if(this.queued.length>=8)throw new Error('Demasiadas negociaciones de llamada.');this.queued.push(message);return;}
    if(answer){
      if(this.peer.signalingState!=='have-local-offer')return;
      await this.peer.setRemoteDescription({type:'answer',sdp:this.sdp(message.contents,true)});
      this.pending=undefined;await this.flushCandidates();
    }else{
      await this.peer.setRemoteDescription({type:'offer',sdp:this.sdp(message.contents,false)});
      this.remoteContents=new Map(message.contents.map(c=>[c.ssrc,c]));
      await this.flushCandidates();await this.peer.setLocalDescription(await this.peer.createAnswer());if(this.closed)return;
      const local=sections(this.peer.localDescription!.sdp);
      const selected=message.contents.map(c=>{const section=local.find(s=>s.mid===this.remoteMids.get(c.ssrc));return section?{...content(section,c.ssrc),ssrcGroups:c.ssrcGroups}:c;});
      this.announceSetup();this.emit({'@type':'NegotiateChannels',exchangeId:String(message.exchangeId),contents:selected});
      this.addOwnTracks();await this.offer();
    }
    if(!this.pending&&this.queued.length){const queued=this.queued.shift()!;await this.process({'@type':'NegotiateChannels',...queued});}
    if(!this.pending&&!this.queued.length&&this.needsOffer)await this.offer();
  }
  private sdp(contents:CallContent[],answer:boolean){
    const setup=this.setup!,base=this.peer.localDescription?.sdp??this.peer.remoteDescription?.sdp??'';
    const previous=sections(base),lines:string[]=['v=0','o=- 1 1 IN IP4 0.0.0.0','s=-','t=0 0','a=msid-semantic: WMS *'];
    const blocks:{mid:string;lines:string[]}[]=[];
    const bySsrc=new Map(contents.map(c=>[String(c.ssrc),c]));
    for(const s of previous){
      if(s.kind==='application'){blocks.push({mid:s.mid,lines:[`m=application 9 UDP/DTLS/SCTP webrtc-datachannel`,'c=IN IP4 0.0.0.0',`a=mid:${s.mid}`,...transport(setup,answer),'a=sctp-port:5000','a=max-message-size:262144']});continue;}
      const own=[...this.localContents.values()].find(c=>c.mid===s.mid),remote=[...this.remoteMids.entries()].find(([,mid])=>mid===s.mid);
      const source=remote?(answer?this.remoteContents.get(remote[0]):bySsrc.get(remote[0])):undefined;
      const fallback=own?.content??(remote?this.remoteContents.get(remote[0]):undefined)??content(s,'0');
      const selected=own&&answer?bySsrc.get(own.content.ssrc):undefined;
      const direction=source?'sendonly':own?(answer&&!selected?'inactive':'recvonly'):'inactive';
      blocks.push({mid:s.mid,lines:mediaLines(s.mid,s.kind,source,selected??fallback,direction,setup,answer)});
    }
    if(!answer){
      for(const c of contents)if(!this.remoteMids.has(String(c.ssrc))){
        const mid=clean(String(c.ssrc),/^\d{1,10}$/);if(blocks.some(b=>b.mid===mid))throw new Error('Identificador RTP duplicado.');
        this.remoteMids.set(String(c.ssrc),mid);blocks.push({mid,lines:mediaLines(mid,clean(c.type,/^(?:audio|video)$/),c,undefined,'sendonly',setup,false)});
      }
      if(!blocks.some(b=>b.lines[0].startsWith('m=application')))blocks.push({mid:'data',lines:['m=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0','a=mid:data',...transport(setup,false),'a=sctp-port:5000','a=max-message-size:262144']});
    }
    lines.push(`a=group:BUNDLE ${blocks.map(b=>b.mid).join(' ')}`,...blocks.flatMap(b=>b.lines));
    return lines.join('\r\n')+'\r\n';
  }
  private async flushCandidates(){
    if(!this.peer.remoteDescription)return;
    const queued=this.candidates;this.candidates=[];
    for(const candidate of queued){candidate.sdpMid=sections(this.peer.remoteDescription.sdp)[0]?.mid;try{await this.peer.addIceCandidate(candidate);}catch{if(this.peer.connectionState!=='connected')throw new Error('WebRTC rechazó un candidato del contacto.');}}
  }
  mute(){this.audioTrack.enabled=!this.audioTrack.enabled;this.mediaState();this.update({muted:!this.audioTrack.enabled});}
  async camera(){
    if(this.closed||this.changingCamera)return;
    this.changingCamera=true;
    try{
      if(this.videoTrack){const prior=this.videoTrack;this.videoTrack=undefined;
        // Stop capture before awaiting WebRTC: a failed replaceTrack must not keep the camera on.
        this.stream.removeTrack(prior);prior.stop();await this.senders.get('video')?.replaceTrack(null);
      }
      else{
        const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:15,max:30}}});
        if(this.closed){acquired.getTracks().forEach(t=>t.stop());return;}
        const video=acquired.getVideoTracks()[0];
        acquired.getTracks().filter(t=>t!==video).forEach(t=>t.stop());
        if(!video)throw new Error('No hay cámara disponible.');
        this.videoTrack=video;this.stream.addTrack(video);
        try{
          if(this.senders.has('video'))await this.senders.get('video')!.replaceTrack(video);else this.addOwnTracks();
          await this.offer();
        }catch(error){this.stream.removeTrack(video);video.stop();if(this.videoTrack===video)this.videoTrack=undefined;throw error;}
      }
    }finally{
      this.changingCamera=false;
      if(!this.closed){this.update({local:new MediaStream(this.stream.getTracks()),video:!!this.videoTrack});this.mediaState();}
    }
  }
  close(){this.closed=true;clearTimeout(this.disconnect);this.peer.ontrack=null;this.peer.onicecandidate=null;this.peer.onconnectionstatechange=null;this.channel?.close();this.peer.close();this.stream.getTracks().forEach(t=>t.stop());this.candidates=[];this.queued=[];}
}
