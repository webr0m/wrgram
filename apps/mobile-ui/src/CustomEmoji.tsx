import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { request, snapshot, subscribe } from './bridge';
import type { Media } from './contract';
import { MediaView } from './MediaView';
import './custom-emoji.css';

type EmojiMedia = { media:Media; emoji?:string };
const cache = new Map<string, EmojiMedia>();
const pending = new Map<string, Promise<EmojiMedia>>();

function resolveEmoji(key:string,id:string) {
  const existing = pending.get(key);
  if (existing) return existing;
  const task = request<EmojiMedia>('customEmoji.get', {id}).then(result => {
    if (result?.media) {
      cache.set(key,result);
      if (cache.size > 512) cache.delete(cache.keys().next().value!);
    }
    return result;
  }).finally(() => pending.delete(key));
  pending.set(key,task);
  return task;
}

export function CustomEmoji({id,size=16,alt='Emoji personalizado',media,emoji,playInView=false}:{
  id:string; size?:number; alt?:string; media?:Media; emoji?:string; playInView?:boolean;
}) {
  const owner = useSyncExternalStore(subscribe,() => snapshot().selfId);
  const key = owner+':'+id; const host=useRef<HTMLSpanElement>(null); const [visible,setVisible]=useState(false);
  useEffect(()=>{const node=host.current;if(!node)return;if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'100px'});observer.observe(node);return()=>observer.disconnect();},[key]);
  const [loaded,setLoaded] = useState<{key:string;value:EmojiMedia}>();
  const resolved = media ? {media,emoji} : cache.get(key) ?? (loaded?.key === key ? loaded.value : undefined);
  useEffect(() => {
    if (!visible || media || cache.has(key)) return;
    let active = true;
    void resolveEmoji(key,id).then(value => {
      if (active && value?.media) setLoaded({key,value});
    }).catch(() => {});
    return () => { active=false; };
  },[id,key,media,visible]);
  const fallback = <span aria-hidden="true">{resolved?.emoji || emoji || '✨'}</span>;
  return <span ref={host} className="custom-emoji" role="img" aria-label={alt} style={{width:size,height:size,fontSize:Math.round(size*.8)}}>
    {resolved ? <MediaView media={resolved.media} auto passive playInView={playInView} fallback={fallback}/> : fallback}
  </span>;
}
