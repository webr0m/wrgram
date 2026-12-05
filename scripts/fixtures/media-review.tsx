// androidTest only: actual MediaView, synthetic images supplied by WebViewClient, no Telegram session.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MediaView } from '../../apps/mobile-ui/src/MediaView';
import { acceptState } from '../../apps/mobile-ui/src/bridge';
import { EMPTY, type Media } from '../../apps/mobile-ui/src/contract';

acceptState({...EMPTY,selfId:'quality-review',platform:'web',online:true});
const mini='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdAAf/2Q==';
const avatar:Media={id:101,ready:false,kind:'image',mime:'image/jpeg',name:'Avatar de prueba',size:4000,minithumbnail:mini,variants:[{id:101,width:160,height:160,size:4000},{id:102,width:640,height:640,size:30000}]};
const photo:Media={id:203,ready:false,kind:'image',mime:'image/jpeg',name:'Foto de prueba',size:90000,minithumbnail:mini,variants:[{id:201,width:90,height:90,size:1000},{id:202,width:320,height:320,size:12000},{id:203,width:1280,height:1280,size:90000}]};
function Review(){
  const [cycle,setCycle]=useState(0),[width,setWidth]=useState(44);
  Object.assign(window,{mediaReview:{remount:()=>setCycle(value=>value+1),enlarge:()=>setWidth(120),shrink:()=>setWidth(44)}});
  return <div style={{padding:12}}>
    <span id="quality-avatar" style={{display:'block',width,height:width}}><MediaView key={'avatar:'+cycle} media={avatar} auto eager passive/></span>
    <span id="quality-photo" style={{display:'block',width:280,height:280}}><MediaView key={'photo:'+cycle} media={photo} auto eager passive/></span>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Review/>);
