import {describe,it,expect} from 'vitest';
import {CallCipher} from './web-call-crypto';
import {CallSctp} from './web-call-sctp';
describe('Telegram v3 encrypted signaling',()=>{
  it('roundtrips in both directions, rejects tampering and replay',async()=>{
    const key=crypto.getRandomValues(new Uint8Array(256)),a=new CallCipher(key,true),b=new CallCipher(key,false);
    try{
      const packet=await a.encode({'@type':'Candidates',candidates:[]});
      expect(await b.decode(packet)).toEqual({'@type':'Candidates',candidates:[]});
      expect(await b.decode(packet)).toBeUndefined();
      const bad=await b.encode({'@type':'MediaState',muted:true});bad[20]^=1;
      expect(await a.decode(bad)).toBeUndefined();
      expect(await a.decode(await b.encode({'@type':'MediaState',muted:false}))).toMatchObject({muted:false});
    }finally{a.close();b.close();}
  });
  it('rejects invalid keys and use after teardown',async()=>{
    expect(()=>new CallCipher(new Uint8Array(32),true)).toThrow('256');
    const cipher=new CallCipher(new Uint8Array(256),true);cipher.close();
    await expect(cipher.encode({})).rejects.toThrow('terminó');
  });
});
describe('SCTP signaling association',()=>{
  it('handshakes, reassembles fragmentation and suppresses retransmitted payloads',()=>{
    const ab:Uint8Array[]=[],ba:Uint8Array[]=[],got:Uint8Array[]=[];
    const fail=()=>{throw new Error('SCTP failed');};
    const a=new CallSctp(bytes=>ab.push(bytes),bytes=>got.push(bytes),fail),b=new CallSctp(bytes=>ba.push(bytes),bytes=>got.push(bytes),fail);
    const pump=()=>{for(let rounds=0;rounds<500&&(ab.length||ba.length);rounds++){if(ab.length)b.receive(ab.shift()!);if(ba.length)a.receive(ba.shift()!);}};
    try{
      b.start(false);a.start(true);pump();
      const bytes=crypto.getRandomValues(new Uint8Array(6000));a.sendMessage(bytes);
      const duplicate=ab[0].slice();pump();b.receive(duplicate);pump();
      expect(got).toHaveLength(1);expect(got[0]).toEqual(bytes);
      b.sendMessage(new Uint8Array([1,2,3]));pump();expect(got[1]).toEqual(new Uint8Array([1,2,3]));
    }finally{a.close();b.close();}
  });
});
