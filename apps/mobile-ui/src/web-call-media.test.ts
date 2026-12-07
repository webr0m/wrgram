import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {CallMedia} from './web-call-media';

function track(kind:string){
  return {kind,enabled:true,readyState:'live',stop:vi.fn()} as unknown as MediaStreamTrack;
}
function stream(initial:MediaStreamTrack[]){
  const tracks=[...initial];
  return {
    getTracks:()=>[...tracks],getAudioTracks:()=>tracks.filter(t=>t.kind==='audio'),getVideoTracks:()=>tracks.filter(t=>t.kind==='video'),
    addTrack:(t:MediaStreamTrack)=>tracks.push(t),removeTrack:(t:MediaStreamTrack)=>{const at=tracks.indexOf(t);if(at>=0)tracks.splice(at,1);},
  } as unknown as MediaStream;
}
let call:CallMedia;
beforeEach(()=>{
  vi.stubGlobal('MediaStream',class { constructor(public tracks:MediaStreamTrack[]){} getTracks(){return this.tracks;} });
  vi.stubGlobal('RTCPeerConnection',class {
    signalingState='have-local-offer';
    connectionState='new';
    close=vi.fn();
    addTransceiver=vi.fn(()=>({sender:{replaceTrack:vi.fn(async()=>{})}}));
  });
});
afterEach(()=>{call?.close();vi.unstubAllGlobals();});
describe('camera ownership and cleanup',()=>{
  it('coalesces repeated camera clicks while permission is pending',async()=>{
    let resolve!:(value:MediaStream)=>void;
    const capture=vi.fn(()=>new Promise<MediaStream>(done=>{resolve=done;}));
    vi.stubGlobal('navigator',{mediaDevices:{getUserMedia:capture}});
    const local=stream([track('audio')]),video=track('video');
    call=new CallMedia(local,[],false,true,vi.fn(),vi.fn());
    const first=call.camera(),second=call.camera();
    expect(capture).toHaveBeenCalledTimes(1);
    resolve(stream([video]));await Promise.all([first,second]);
    expect(local.getVideoTracks()).toEqual([video]);
    call.close();expect(video.stop).toHaveBeenCalled();
  });
  it('stops a removed camera even when replaceTrack rejects',async()=>{
    const video=track('video'),local=stream([track('audio'),video]);
    call=new CallMedia(local,[],false,true,vi.fn(),vi.fn());
    const replace=vi.fn(async()=>{throw new Error('replace failed');});
    (call as unknown as {senders:Map<string,unknown>}).senders.set('video',{replaceTrack:replace});
    await expect(call.camera()).rejects.toThrow('replace failed');
    expect(video.stop).toHaveBeenCalled();
    expect(local.getVideoTracks()).toEqual([]);
  });
  it('stops tracks delivered after hangup without attaching them',async()=>{
    let resolve!:(value:MediaStream)=>void;
    vi.stubGlobal('navigator',{mediaDevices:{getUserMedia:()=>new Promise<MediaStream>(done=>{resolve=done;})}});
    const local=stream([track('audio')]),video=track('video');
    call=new CallMedia(local,[],false,true,vi.fn(),vi.fn());
    const camera=call.camera();call.close();resolve(stream([video]));await camera;
    expect(video.stop).toHaveBeenCalled();
    expect(local.getVideoTracks()).toEqual([]);
  });
});
describe('signaling order and validation',()=>{
  const setup={'@type':'InitialSetup' as const,ufrag:'test',pwd:'testpassword',renomination:false,
    fingerprints:[{hash:'sha-256',setup:'actpass',fingerprint:Array(32).fill('AA').join(':')}]};
  it('processes an answer queued before InitialSetup even while an offer is pending',async()=>{
    call=new CallMedia(stream([track('audio')]),[],true,true,vi.fn(),vi.fn());
    const peer=call.peer as RTCPeerConnection & {setRemoteDescription:ReturnType<typeof vi.fn>};
    peer.setRemoteDescription=vi.fn(async()=>{});
    (call as unknown as {pending:unknown}).pending={exchangeId:'9',contents:[]};
    await call.receive({'@type':'NegotiateChannels',exchangeId:'9',contents:[]});
    expect(peer.setRemoteDescription).not.toHaveBeenCalled();
    await call.receive(setup);
    expect(peer.setRemoteDescription).toHaveBeenCalledWith(expect.objectContaining({type:'answer'}));
  });
  it('rejects newline injection in ICE candidates',async()=>{
    call=new CallMedia(stream([track('audio')]),[],true,true,vi.fn(),vi.fn());
    await expect(call.receive({'@type':'Candidates',candidates:[{sdpString:'candidate:x\r\na=malicious'}]})).rejects.toThrow('Candidato ICE');
  });
});
