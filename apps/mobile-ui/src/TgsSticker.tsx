import { useEffect, useRef, type ReactNode } from 'react';
import { mediaUrl, snapshot } from './bridge';
import { attachTgs } from './tgs-player';
import { observeAnimation } from './animation-visibility';

export function TgsSticker({id,onError,fallback}:{id:number;onError():void;fallback?:ReactNode}){
  const host=useRef<HTMLSpanElement>(null);
  const owner=snapshot().selfId;
  const error=useRef(onError);error.current=onError;
  useEffect(()=>{
    const node=host.current;if(!node)return;
    const canvas=node.querySelector('canvas');if(!canvas)return;
    const rect=node.getBoundingClientRect();
    // Small inline emoji do not need a 512px SVG tree per occurrence.
    const size=Math.max(32,Math.min(512,Math.ceil(Math.max(rect.width,rect.height,32)*Math.min(devicePixelRatio||1,2)/32)*32));
    const player=attachTgs({owner,id,size,canvas,url:mediaUrl(id),currentOwner:()=>snapshot().selfId,ready:()=>node.classList.add('is-ready'),fail:()=>error.current()});
    const stop=observeAnimation(node,(visible,moving)=>player.visibility(visible,moving));
    return()=>{stop();player.dispose();node.classList.remove('is-ready');};
  },[id,owner]);
  return <span className="tgs-sticker-animation" ref={host} role="img" aria-label="Sticker animado de Telegram"><canvas aria-hidden="true"/><span className="tgs-fallback">{fallback}</span></span>;
}
