import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {BrowserCalls} from './web-calls';
let host:BrowserCalls|undefined;
beforeEach(()=>{
  vi.stubGlobal('window',{isSecureContext:true,addEventListener:vi.fn(),removeEventListener:vi.fn()});
  vi.stubGlobal('RTCPeerConnection',class {});
});
afterEach(()=>{host?.close();host=undefined;vi.unstubAllGlobals();vi.useRealTimers();});
function media(){
  const audio={kind:'audio',stop:vi.fn()},video={kind:'video',stop:vi.fn()};
  return {audio,video,stream:{getTracks:()=>[audio,video],getAudioTracks:()=>[audio],getVideoTracks:()=>[video]}};
}
const call={id:7,peer:'50',name:'Prueba',outgoing:true,video:true,state:'callStatePending',received:false,emojis:[]};
function setup(getUserMedia:()=>Promise<unknown>){
  vi.stubGlobal('navigator',{mediaDevices:{getUserMedia:vi.fn(getUserMedia)}});
  const rpc=vi.fn(async(method:string):Promise<unknown>=>method==='call.capabilities'?{engine:'tgcalls-13'}:{call});
  host=new BrowserCalls(rpc);return {host,rpc};
}
describe('consent and browser-call capture lifecycle',()=>{
  it('does not ring Telegram after a permission denial',async()=>{
    const {host,rpc}=setup(async()=>{throw new DOMException('Denied','NotAllowedError');});
    await expect(host.open({userId:'50',video:true})).rejects.toThrow();
    expect(rpc.mock.calls.map(([method])=>method)).toEqual(['call.capabilities']);
    expect(host.snapshot().error).toContain('Permiso');
  });
  it('obtains consent before creating a call; hangup stops all tracks',async()=>{
    const {stream,audio,video}=media(),{host,rpc}=setup(async()=>stream);
    await expect(host.open({userId:'50',video:true})).resolves.toBe(true);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith(expect.objectContaining({video:expect.any(Object)}));
    expect(rpc.mock.calls.map(([method])=>method)).toEqual(['call.capabilities','call.open']);
    await host.end();expect(audio.stop).toHaveBeenCalled();expect(video.stop).toHaveBeenCalled();
    expect(host.snapshot().call).toBeNull();expect(rpc).toHaveBeenLastCalledWith('call.end',expect.objectContaining({callId:7}));
  });
  it('a cancelled permission prompt releases late tracks without ringing',async()=>{
    const {stream,audio,video}=media();let resolve!:(value:unknown)=>void;
    const {host,rpc}=setup(()=>new Promise(done=>{resolve=done;}));
    const opening=host.open({userId:'50',video:true});await vi.waitFor(()=>expect(resolve).toBeTypeOf('function'));
    await host.end();resolve(stream);await expect(opening).rejects.toThrow('canceló');
    expect(audio.stop).toHaveBeenCalled();expect(video.stop).toHaveBeenCalled();
    expect(rpc.mock.calls.map(([method])=>method)).toEqual(['call.capabilities']);
  });
  it('incoming notifications never acquire a camera or microphone automatically',()=>{
    const {host}=setup(async()=>{throw new Error('Should not capture');});
    host.event({type:'call',call:{...call,outgoing:false}});
    expect(host.snapshot().call?.id).toBe(7);expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
  });
  it('a call answered in another tab does not expose an unusable media overlay',()=>{
    const {host}=setup(async()=>{throw new Error('Should not capture');});
    host.event({type:'call',call:{...call,outgoing:false,state:'callStateReady'}});
    expect(host.snapshot().call).toBeNull();expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
  });
  it('page teardown stops capture and sends a best-effort discard',async()=>{
    const {stream,audio,video}=media(),{host,rpc}=setup(async()=>stream);
    await host.open({userId:'50',video:true});host.close();
    expect(audio.stop).toHaveBeenCalled();expect(video.stop).toHaveBeenCalled();
    expect(rpc).toHaveBeenLastCalledWith('call.end',expect.objectContaining({callId:7}));
  });
  it('cancelling a capabilities request never opens a late permission prompt',async()=>{
    const {stream}=media(),{host,rpc}=setup(async()=>stream);
    let resolveCapabilities!:(value:unknown)=>void;
    rpc.mockImplementationOnce(()=>new Promise(resolve=>{resolveCapabilities=resolve;}));
    const opening=host.open({userId:'50',video:true});
    const rejected=expect(opening).rejects.toThrow('canceló');
    await host.end();resolveCapabilities({engine:'tgcalls-13'});await rejected;
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    expect(rpc.mock.calls.map(([method])=>method)).toEqual(['call.capabilities']);
  });
  it('a stale accepting prompt cannot release the capture of a new call',async()=>{
    const old=media(),current=media();let resolveCapture!:(value:unknown)=>void;let captures=0;
    const {host}=setup(()=>++captures===1?new Promise(resolve=>{resolveCapture=resolve;}):Promise.resolve(current.stream));
    host.event({type:'call',call:{...call,outgoing:false}});
    const accepting=host.accept();
    await vi.waitFor(()=>expect(resolveCapture).toBeTypeOf('function'));
    await host.end();
    await host.open({userId:'50',video:true});
    resolveCapture(old.stream);await accepting;
    expect(old.audio.stop).toHaveBeenCalled();
    expect(current.audio.stop).not.toHaveBeenCalled();
    expect(host.snapshot().call?.id).toBe(7);
  });
  it('permission denial keeps the incoming call available to retry or reject',async()=>{
    const {host,rpc}=setup(async()=>{throw new DOMException('Denied','NotAllowedError');});
    host.event({type:'call',call:{...call,outgoing:false}});
    await host.accept();
    expect(host.snapshot()).toMatchObject({busy:false,call:{id:7,outgoing:false}});
    expect(host.snapshot().error).toContain('Permiso');
    expect(rpc).not.toHaveBeenCalled();
    await host.end();expect(rpc).toHaveBeenCalledWith('call.end',expect.objectContaining({callId:7}));
  });
  it('discards an owned call immediately if media setup fails',async()=>{
    const {stream,audio}=media(),{host,rpc}=setup(async()=>stream);
    rpc.mockImplementation(async(method:string)=>method==='call.capabilities'?{engine:'tgcalls-13'}:{
      call,ready:{protocol:{library_versions:['incompatible']}},
    });
    await expect(host.open({userId:'50',video:true})).rejects.toThrow('incompatible');
    expect(audio.stop).toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith('call.end',expect.objectContaining({callId:7,disconnected:true}));
  });
  it('a late heartbeat cannot stop the replacement call',async()=>{
    vi.useFakeTimers();
    const old=media(),current=media();let captures=0,resolvePing!:(value:unknown)=>void;
    const {host,rpc}=setup(async()=>++captures===1?old.stream:current.stream);
    rpc.mockImplementation(async(method:string)=>method==='call.capabilities'?{engine:'tgcalls-13'}:
      method==='call.ping'?new Promise(resolve=>{resolvePing=resolve;}):{call});
    await host.open({userId:'50',video:true});
    await vi.advanceTimersByTimeAsync(10000);
    await host.end();await host.open({userId:'50',video:true});
    resolvePing({call:null});await Promise.resolve();await Promise.resolve();
    expect(current.audio.stop).not.toHaveBeenCalled();
    expect(host.snapshot().call?.id).toBe(7);
  });
  it('a late failed state request cannot stop the replacement call',async()=>{
    const old=media(),current=media();let captures=0,rejectState!:(error:Error)=>void;
    const {host,rpc}=setup(async()=>++captures===1?old.stream:current.stream);
    rpc.mockImplementation(async(method:string)=>method==='call.capabilities'?{engine:'tgcalls-13'}:
      method==='call.state'?new Promise((_resolve,reject)=>{rejectState=reject;}):{call});
    await host.open({userId:'50',video:true});
    host.event({type:'call',call:{...call,state:'callStateReady'}});
    await host.end();await host.open({userId:'50',video:true});
    rejectState(new Error('stale state'));
    await vi.waitFor(()=>expect(host.snapshot().error).not.toBe('stale state'));
    // Drain the request and its error handler before inspecting the new capture.
    for(let i=0;i<10;i++)await Promise.resolve();
    expect(current.audio.stop).not.toHaveBeenCalled();
    expect(host.snapshot().call?.id).toBe(7);
  });
});
