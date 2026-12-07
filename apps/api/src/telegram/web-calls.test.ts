import {describe,it,expect,vi,afterEach} from 'vitest';
import {WebCalls,WEB_CALL_PROTOCOL} from './web-calls';
const alice='a'.repeat(64),bob='b'.repeat(64);
const pending=(outgoing=false)=>({id:7,user_id:'50',is_outgoing:outgoing,is_video:true,state:{_: 'callStatePending'}});
const ready=()=>({...pending(),state:{_: 'callStateReady',protocol:WEB_CALL_PROTOCOL,encryption_key:Buffer.alloc(256,42).toString('base64'),allow_p2p:false,emojis:['🌻','🌞','🎉','💧'],servers:[{id:1,ip_address:'192.0.2.1',port:3478,type:{_: 'callServerTypeWebrtc',username:'secret-user',password:'secret-relay',supports_turn:true,supports_stun:true}}]}});
const managers:WebCalls[]=[];
afterEach(async()=>{for(const manager of managers.splice(0))await manager.close();vi.useRealTimers();});
function setup(){
  const invoke=vi.fn(async(q:Record<string,unknown>)=>q._==='getUser'?{type:{_: 'userTypeRegular'}}:q._==='getUserFullInfo'?{can_be_called:true}:q._==='createCall'?{id:7}:{});
  const events:unknown[]=[];const calls=new WebCalls(invoke,()=> '42',e=>events.push(e));managers.push(calls);return {calls,invoke,events};
}
describe('browser call ownership and Telegram lifecycle',()=>{
  it('never rings without a media engine and a bound client',async()=>{
    const {calls,invoke}=setup();
    await expect(calls.operation('call.open',{userId:'50',video:true})).rejects.toThrow();
    await expect(calls.operation('call.open',{userId:'50',video:true,clientId:alice})).rejects.toThrow('motor');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('checks peer and permissions before creating a real call',async()=>{
    const {calls,invoke}=setup();
    const result=await calls.operation('call.open',{userId:'50',video:true,clientId:alice,engine:'tgcalls-13'});
    expect(result).toMatchObject({call:{id:7,video:true,outgoing:true}});
    expect(invoke.mock.calls.map(([q])=>q._)).toEqual(['getUser','getUserFullInfo','createCall']);
    expect(invoke).toHaveBeenLastCalledWith({_: 'createCall',user_id:'50',protocol:WEB_CALL_PROTOCOL,is_video:true});
  });
  it('rejects self and duplicate calls before a second createCall',async()=>{
    const {calls,invoke}=setup();
    await expect(calls.operation('call.open',{userId:'42',video:false,clientId:alice,engine:'tgcalls-13'})).rejects.toThrow('ti mismo');
    await calls.operation('call.open',{userId:'50',video:false,clientId:alice,engine:'tgcalls-13'});
    await expect(calls.operation('call.open',{userId:'50',video:false,clientId:bob,engine:'tgcalls-13'})).rejects.toThrow('activa');
    expect(invoke.mock.calls.filter(([q])=>q._==='createCall')).toHaveLength(1);
  });
  it('only the first accepting tab can obtain keys, send signals, or hang up',async()=>{
    const {calls}=setup();calls.update(pending());
    await calls.operation('call.accept',{callId:7,clientId:alice,engine:'tgcalls-13'});
    calls.update(ready());
    expect(await calls.operation('call.state',{clientId:alice})).toMatchObject({ready:{encryptionKey:expect.any(String)}});
    for(const method of ['call.state','call.signal','call.end'])
      await expect(calls.operation(method,{clientId:bob,callId:7,data:'AAAA'})).rejects.toThrow('otra pestaña');
  });
  it('SSE and snapshots never contain keys or TURN credentials',async()=>{
    const {calls,events}=setup();calls.update(pending());
    await calls.operation('call.accept',{callId:7,clientId:alice,engine:'tgcalls-13'});calls.update(ready());
    const serialized=JSON.stringify({events,snapshot:calls.snapshot()});
    expect(serialized).not.toMatch(/encryption|secret-user|secret-relay|username|password/);
  });
  it('expires an abandoned owner and discards exactly once',async()=>{
    vi.useFakeTimers();const {calls,invoke}=setup();
    await calls.operation('call.open',{userId:'50',video:false,clientId:alice,engine:'tgcalls-13'});
    await vi.advanceTimersByTimeAsync(35001);
    expect(calls.snapshot()).toBeNull();
    expect(invoke.mock.calls.filter(([q])=>q._==='discardCall')).toHaveLength(1);
  });
  it('stale call IDs cannot terminate a replacement call',async()=>{
    const {calls,invoke}=setup();calls.update(pending());
    await expect(calls.operation('call.end',{callId:6,clientId:alice})).rejects.toThrow('cambió');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('forwards only bounded, owner-authenticated signaling',async()=>{
    const {calls,invoke}=setup();calls.update(pending());
    await calls.operation('call.accept',{callId:7,clientId:alice,engine:'tgcalls-13'});calls.update(ready());
    await expect(calls.operation('call.signal',{callId:7,clientId:alice,data:'!'})).rejects.toThrow('no válida');
    await calls.operation('call.signal',{callId:7,clientId:alice,data:'AAAA'});
    expect(invoke).toHaveBeenLastCalledWith({_: 'sendCallSignalingData',call_id:7,data:'AAAA'});
  });
  it('a late failed accept cannot discard a replacement call',async()=>{
    const {calls,invoke}=setup();calls.update(pending());
    let rejectAccept!:(error:Error)=>void;
    invoke.mockImplementationOnce(()=>new Promise((_resolve,reject)=>{rejectAccept=reject;}));
    const accepting=calls.operation('call.accept',{callId:7,clientId:alice,engine:'tgcalls-13'});
    const rejected=expect(accepting).rejects.toThrow('late accept');
    calls.update({...pending(),state:{_: 'callStateDiscarded'}});
    calls.update({...pending(),id:8});
    rejectAccept(new Error('late accept'));await rejected;
    expect(calls.snapshot()?.id).toBe(8);
    expect(invoke.mock.calls.filter(([q])=>q._==='discardCall')).toEqual([]);
  });
  it('a late successful accept never returns ownership of a replacement call',async()=>{
    const {calls,invoke}=setup();calls.update(pending());
    let resolveAccept!:(value:Record<string,unknown>)=>void;
    invoke.mockImplementationOnce(()=>new Promise(resolve=>{resolveAccept=resolve;}));
    const accepting=calls.operation('call.accept',{callId:7,clientId:alice,engine:'tgcalls-13'});
    const rejected=expect(accepting).rejects.toThrow('canceló');
    calls.update({...pending(),state:{_: 'callStateDiscarded'}});
    calls.update({...pending(),id:8});
    resolveAccept({});await rejected;
    expect(calls.snapshot()?.id).toBe(8);
  });
  it('rejects a second incoming video call without replacing the current call',async()=>{
    const {calls,invoke}=setup();calls.update(pending());
    calls.update({...pending(),id:8});
    await Promise.resolve();
    expect(calls.snapshot()?.id).toBe(7);
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({_: 'discardCall',call_id:8,is_video:true}));
  });
  it('heartbeats and outgoing signals do not consume undelivered incoming signaling',async()=>{
    const {calls}=setup();calls.update(pending());
    await calls.operation('call.accept',{callId:7,clientId:alice,engine:'tgcalls-13'});
    calls.update(ready());calls.signal(7,'AAAA');
    await calls.operation('call.ping',{callId:7,clientId:alice});
    await calls.operation('call.signal',{callId:7,clientId:alice,data:'AQID'});
    expect(await calls.operation('call.state',{clientId:alice})).toMatchObject({ready:{signals:['AAAA']}});
  });
  it('records video when a voice call enables its camera before hangup',async()=>{
    const {calls,invoke}=setup();
    await calls.operation('call.open',{userId:'50',video:false,clientId:alice,engine:'tgcalls-13'});
    await calls.operation('call.ping',{callId:7,clientId:alice,video:true});
    await calls.operation('call.end',{callId:7,clientId:alice,video:false});
    expect(invoke).toHaveBeenLastCalledWith(expect.objectContaining({_: 'discardCall',is_video:true}));
  });
});
