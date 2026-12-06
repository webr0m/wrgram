import { useEffect, useRef } from 'react';
import { mediaUrl, snapshot } from './bridge';
import { readTgs } from './tgs';
import { tgsAnimations } from './tgs-cache';
import type { AnimationItem } from 'lottie-web/build/player/lottie_light';

export function TgsSticker({id,onError}:{id:number;onError():void}){
  const host=useRef<HTMLSpanElement>(null);
  const owner=snapshot().selfId;
  useEffect(()=>{
    const element=host.current;if(!element)return;const node:HTMLSpanElement=element;
    let disposed=false,started=false,inView=typeof IntersectionObserver==='undefined',animation:AnimationItem|undefined;
    const motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined;
    const sync=()=>{if(disposed)return;if(!started&&inView&&!document.hidden){started=true;void load();}if(!animation)return;if(motion?.matches)animation.goToAndStop(0,true);else if(inView&&!document.hidden)animation.play();else animation.pause();};
    async function load(){
      try{
        const data=await tgsAnimations.load(`${owner}:${id}`,async()=>{
          const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
          try{const response=await fetch(mediaUrl(id),{signal:controller.signal});if(!response.ok)throw new Error('No se pudo leer la animación');return await readTgs(new Uint8Array(await response.arrayBuffer()));}finally{clearTimeout(timeout);}
        });
        const {default:lottie}=await import('lottie-web/build/player/lottie_light');
        if(disposed||snapshot().selfId!==owner)return;
        animation=lottie.loadAnimation({container:node,renderer:'svg',loop:true,autoplay:false,animationData:data,rendererSettings:{preserveAspectRatio:'xMidYMid meet',progressiveLoad:true,hideOnTransparent:true,focusable:false}});
        animation.setSubframe(true);animation.addEventListener('DOMLoaded',()=>{if(!disposed){node.classList.add('is-ready');sync();}});sync();
      }catch{if(!disposed)onError();}
    }
    const observer=typeof IntersectionObserver==='undefined'?undefined:new IntersectionObserver(entries=>{inView=entries.some(entry=>entry.isIntersecting);sync();},{rootMargin:'40px'});
    observer?.observe(node);document.addEventListener('visibilitychange',sync);motion?.addEventListener('change',sync);sync();
    return()=>{disposed=true;observer?.disconnect();document.removeEventListener('visibilitychange',sync);motion?.removeEventListener('change',sync);animation?.destroy();node.classList.remove('is-ready');node.replaceChildren();};
  },[id,onError,owner]);
  return <span className="tgs-sticker-animation" ref={host} role="img" aria-label="Sticker animado de Telegram"/>;
}
