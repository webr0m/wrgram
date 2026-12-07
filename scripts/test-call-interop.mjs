// Isolated interoperability test: browser WebRTC <-> NTgCalls, synthetic media, NO Telegram account.
// Test-only tools: npm install --prefix .tmp/call-interop ntgcalls@3.0.5 playwright@1.58.2
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url),root=path.resolve(import.meta.dirname,'..');
if(!process.env.WRGRAM_CALL_WORKER){
  const log=path.join(root,'.tmp/call-interop-native.log'),fd=fs.openSync(log,'w');
  const child=spawn(process.execPath,[import.meta.filename],{cwd:root,env:{...process.env,WRGRAM_CALL_WORKER:'1'},stdio:['ignore',fd,fd,'ipc']});
  const result=await new Promise(resolve=>{
    const stop=()=>{try{if(process.platform==='win32')execFileSync('taskkill',['/F','/T','/PID',String(child.pid)],{stdio:'ignore'});else child.kill('SIGKILL');}catch{}};
    const timeout=setTimeout(()=>{stop();resolve(1);},120000);
    child.once('message',event=>{if(event?.passed===true){clearTimeout(timeout);stop();resolve(0);}});
    child.once('exit',code=>{clearTimeout(timeout);resolve(code??1);});
    child.once('error',()=>{clearTimeout(timeout);resolve(1);});
  });
  fs.closeSync(fd);process.stdout.write(fs.readFileSync(log,'utf8'));process.exit(result);
}
process.on('uncaughtException',error=>{console.error(error);process.exit(1);});
process.on('unhandledRejection',error=>{console.error(error);process.exit(1);});
const dependencies=createRequire(path.join(root,'.tmp/call-interop/package.json'));
const {chromium}=dependencies('playwright'),n=dependencies('ntgcalls');
function checksum(packet){let sum=0xffffffff;for(let i=0;i<packet.length;i++){sum^=i>=8&&i<12?0:packet[i];for(let b=0;b<8;b++)sum=(sum>>>1)^(sum&1?0x82f63b78:0);}return(sum^0xffffffff)>>>0;}
const {createServer}=await import(pathToFileURL(createRequire(path.join(root,'apps/mobile-ui/package.json')).resolve('vite')).href);
n.setLogLevel(n.LogLevel.SILENT);
const server=await createServer({root:path.join(root,'apps/mobile-ui'),server:{port:0,strictPort:false},logLevel:'error'});
await server.listen();
const origin=`http://localhost:${server.httpServer.address().port}`;
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
try{
  for(const {outgoing,videoCall} of [true,false].flatMap(outgoing=>[false,true].map(videoCall=>({outgoing,videoCall})))){
    const deadline=setTimeout(()=>{console.error('Interop deadline exceeded');process.exit(1);},60000);
    const context=await browser.newContext(),page=await context.newPage(),engine=new n.NTgCalls(),id=1234n,key=randomBytes(256);
    let audioFrames=0,videoFrames=0,nativeConnected=false,ready=false,feedReady=false,fromNative=0,toNative=0;
    let frameCallbacks=0;
    let nativeReadyResolve;const nativeReady=new Promise(resolve=>{nativeReadyResolve=resolve;});
    const checkNative=()=>{if(nativeConnected&&audioFrames>=10&&(!videoCall||videoFrames>=5))nativeReadyResolve();};
    const incoming=[],packets=[];let feedChain=Promise.resolve(),sendChain=Promise.resolve();
    engine.onConnectionChange((peer,info)=>{console.log('Native state',String(peer),info.state);if(String(peer)===String(id)&&info.state===n.ConnectionState.CONNECTED)nativeConnected=true;checkNative();});
    engine.onFrames((peer,mode,device,frames)=>{
      if(++frameCallbacks<=3)console.log('Native frames',String(peer),mode,device,frames.length);
      if(String(peer)!==String(id)||mode!==n.StreamMode.PLAYBACK)return;
      if(device===n.StreamDevice.SPEAKER||device===n.StreamDevice.MICROPHONE)audioFrames+=frames.filter(f=>f.data.some(b=>b!==0)).length;
      if(device===n.StreamDevice.CAMERA)videoFrames+=frames.length;
      checkNative();
    });
    engine.onSignalingData((peer,bytes)=>{
      if(++fromNative<5)console.log('Native signaling',typeof peer,String(peer),bytes.length);
      const packet=Buffer.from(bytes);packets.push({direction:'from-native',size:packet.length,type:packet[12],tag:packet.readUInt32BE(4),validCrc:packet.readUInt32LE(8)===checksum(packet),flags:packet[13],tsn:packet.length>=28&&packet[12]===0?packet.readUInt32BE(16):undefined,stream:packet.length>=28&&packet[12]===0?packet.readUInt16BE(20):undefined,ppid:packet.length>=28&&packet[12]===0?packet.readUInt32BE(24):undefined});
      if(String(peer)!==String(id))return;const base64=Buffer.from(bytes).toString('base64');
      if(!feedReady)incoming.push(base64);
      else void page.evaluate(b=>window.feed(b),base64).catch(()=>undefined);
    });
    await page.exposeFunction('nativeSignal',async base64=>{
      const packet=Buffer.from(base64,'base64');packets.push({direction:'to-native',size:packet.length,type:packet[12],ppid:packet.length>=28&&packet[12]===0?packet.readUInt32BE(24):undefined});
      toNative++;void engine.sendSignalingData(id,Array.from(packet)).catch(error=>console.error('Native signaling rejected',error.message));
    });
    await page.exposeFunction('nativeVideoFrames',()=>videoFrames);
    await page.route('**/call-interop-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated call interoperability test</title>'}));
    await page.goto(origin+'/call-interop-test');
    await engine.createP2pCall(id);
    const audio={mediaSource:n.MediaSource.EXTERNAL,sampleRate:48000,channelCount:2,input:'',keepOpen:true};
    const video={mediaSource:n.MediaSource.EXTERNAL,width:320,height:240,fps:15,input:'',keepOpen:true};
    await engine.setStreamSources(id,n.StreamMode.CAPTURE,{microphone:audio,...(videoCall?{camera:video}:{})});
    await engine.setStreamSources(id,n.StreamMode.PLAYBACK,{microphone:audio,camera:video});
    await engine.skipExchange(id,Array.from(key),!outgoing);
    await page.evaluate(async ({outgoing,videoCall,key})=>{
      const {CallCipher,callBytes,callBase64}=await import('/src/web-call-crypto.ts');
      const {CallSctp}=await import('/src/web-call-sctp.ts');
      const {CallMedia}=await import('/src/web-call-media.ts');
      window.interop={errors:[],messages:[],received:[],state:'new',remote:undefined,media:undefined};
      const fail=e=>window.interop.errors.push(String(e?.message??e??'SCTP closed'));
      const cipher=new CallCipher(callBytes(key),outgoing);
      let decode=Promise.resolve(),encode=Promise.resolve();
      const sctp=new CallSctp(bytes=>{void window.nativeSignal(callBase64(bytes)).catch(fail);},bytes=>{
        decode=decode.then(async()=>{const m=await cipher.decode(bytes);window.interop.messages.push(m?.['@type']??'cipher-rejected');if(m)await media.receive(m);}).catch(fail);
      },()=>fail('SCTP closed'));
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;document.body.append(canvas);
      const drawing=canvas.getContext('2d');let hue=0;
      const videoTimer=setInterval(()=>{drawing.fillStyle=`hsl(${hue++%360} 70% 50%)`;drawing.fillRect(0,0,320,240);},60);
      if(videoCall){const videoStream=canvas.captureStream(15);stream.addTrack(videoStream.getVideoTracks()[0]);}
      const media=new CallMedia(stream,[],outgoing,true,m=>{
        encode=encode.then(async()=>sctp.sendMessage(await cipher.encode(m))).catch(fail);
      },patch=>{Object.assign(window.interop,patch);});
      window.interop.media=media;window.interop.cipher=cipher;window.interop.sctp=sctp;
      window.feed=b=>{const bytes=callBytes(b);window.interop.received.push({type:bytes[12],connected:sctp.connected,length:new DataView(bytes.buffer).getUint16(14)});sctp.receive(bytes);};
      window.teardown=()=>{clearInterval(videoTimer);media.close();cipher.close();sctp.close();};
      sctp.start(outgoing);await media.start();
    },{outgoing,videoCall,key:key.toString('base64')});
    feedReady=true;
    for(const bytes of incoming)await page.evaluate(b=>window.feed(b),bytes);
    await engine.connectP2p(id,[],['13.0.0'],true,'{}');ready=true;
    const pcm=Buffer.alloc(3840),i420=Buffer.alloc(320*240*3/2,128);i420.fill(96,0,320*240);
    for(let i=0;i<1920;i++)pcm.writeInt16LE(Math.round(Math.sin(i/2*2*Math.PI*440/48000)*3000),i*2);
    let tick=0,feeding=false;
    const interval=setInterval(async()=>{
      if(!ready||feeding)return;feeding=true;
      try{
        await engine.sendExternalFrame(id,n.StreamDevice.MICROPHONE,Array.from(pcm),{absoluteCaptureTimestampMs:BigInt(Date.now())*1000n,rotation:n.VideoRotation.VIDEO_ROTATION_0,width:0,height:0});
        if(++tick%3===0&&videoCall)await engine.sendExternalFrame(id,n.StreamDevice.CAMERA,Array.from(i420),{absoluteCaptureTimestampMs:BigInt(Date.now())*1000n,rotation:n.VideoRotation.VIDEO_ROTATION_0,width:320,height:240});
      }catch{/* reported by frame/state checks */}finally{feeding=false;}
    },20);
    try{
      await page.waitForFunction(async(videoCall)=>{
        if(window.interop.errors.length)throw new Error(window.interop.errors.join('; '));
        const stats=await window.interop.media.peer.getStats();
        let audio=false,video=false;stats.forEach(s=>{if(s.type==='inbound-rtp'){if(s.kind==='audio'&&s.packetsReceived>10)audio=true;if(s.kind==='video'&&s.framesDecoded>5)video=true;}});
        return window.interop.state==='connected'&&audio&&(!videoCall||video);
      },videoCall,{timeout:Number(process.env.WRGRAM_CALL_TIMEOUT_MS)||45000});
      await Promise.race([nativeReady,new Promise((_,reject)=>setTimeout(()=>reject(new Error(`Native media missing: connected=${nativeConnected}, audio=${audioFrames}, video=${videoFrames}`)),10000))]);
      console.log(`PASS browser ${outgoing?'caller':'callee'} <-> NTgCalls 13.0.0: bidirectional ${videoCall?'audio/video':'audio'}; native audio=${audioFrames} video=${videoFrames}`);
      await page.evaluate(async(videoCall)=>{
        const media=window.interop.media;
        media.mute();if(!media.stream.getAudioTracks().every(t=>!t.enabled))throw new Error('Mute did not disable capture');
        media.mute();if(!media.stream.getAudioTracks().every(t=>t.enabled))throw new Error('Unmute did not restore capture');
        if(videoCall){const prior=media.stream.getVideoTracks()[0];await media.camera();if(prior.readyState!=='ended'||media.stream.getVideoTracks().length)throw new Error('Camera stayed active');}
        window.interop.videoBeforeToggle=await window.nativeVideoFrames();
        await media.camera();
        if(!media.stream.getVideoTracks().some(t=>t.readyState==='live'))throw new Error('Camera did not start');
      },videoCall);
      await page.waitForFunction(async()=>{
        if(window.interop.errors.length)throw new Error(window.interop.errors.join('; '));
        return await window.nativeVideoFrames()>=window.interop.videoBeforeToggle+5;
      },null,{timeout:15000});
      console.log('PASS camera activation/renegotiation delivers new video frames to NTgCalls');
      await page.evaluate(async()=>{
        const media=window.interop.media,prior=media.stream.getVideoTracks()[0];
        await media.camera();
        if(prior.readyState!=='ended'||media.stream.getVideoTracks().length)throw new Error('Camera stayed active after toggle');
        window.teardown();if(media.stream.getTracks().some(t=>t.readyState!=='ended'))throw new Error('Capture survived hangup');
      });
      console.log('PASS mute and hangup release all browser capture tracks');
    }catch(error){
      console.error({fromNative,toNative,nativeConnected,audioFrames,videoFrames,...(process.env.WRGRAM_TRACE_CALLS?{packets}:{})});
      console.error(JSON.stringify(await page.evaluate(async()=>{
        const stats=[];(await window.interop.media.peer.getStats()).forEach(s=>{if(['outbound-rtp','inbound-rtp'].includes(s.type))stats.push({type:s.type,kind:s.kind,packetsSent:s.packetsSent,packetsReceived:s.packetsReceived,framesEncoded:s.framesEncoded,framesDecoded:s.framesDecoded,ssrc:s.ssrc});});
        return {state:window.interop?.state,errors:window.interop?.errors,messages:window.interop?.messages,received:window.interop?.received,stats,transceivers:window.interop.media.peer.getTransceivers().map(t=>({mid:t.mid,direction:t.direction,current:t.currentDirection,kind:t.sender.track?.kind,ready:t.sender.track?.readyState})),signaling:window.interop?.media?.peer.signalingState};
      }),null,2));
      throw error;
    }finally{
      ready=false;feedReady=false;clearInterval(interval);await page.evaluate(()=>window.teardown?.()).catch(()=>undefined);
      // The Node addon has no explicit destroy and stop can deadlock with its TSFN frame callbacks.
      // The parent owns and terminates this isolated native process after the asserted scenarios.
      await context.close();
      clearTimeout(deadline);
    }
  }
  process.send?.({passed:true});
}finally{await browser.close();await server.close();}
process.exit(0); // NTgCalls' addon owns native threads until process teardown.
