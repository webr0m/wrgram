import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { request, snapshot, subscribe } from './bridge';
import type { Media } from './contract';
import { MediaView } from './MediaView';
import './custom-emoji.css';
import { AnimationWorkQueue } from './animation-budget';
import { observeAnimation } from './animation-visibility';

type EmojiMedia = { media:Media; emoji?:string };
const cache = new Map<string, EmojiMedia>();
const pending = new Map<string, Promise<EmojiMedia>>();
const metadataQueue = new AnimationWorkQueue(4);
const wanted = new Map<string, number>();

function resolveEmoji(key:string,id:string) {
  const existing = pending.get(key);
  if (existing) return existing;
  const task = metadataQueue.run(() => snapshot().selfId+':'+id===key && (wanted.get(key) ?? 0) > 0
    ? request<EmojiMedia>('customEmoji.get', {id})
    : Promise.reject(new Error('La cuenta cambió.'))).then(result => {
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
  useEffect(()=>{setVisible(false);const node=host.current;if(!node)return;return observeAnimation(node,inView=>setVisible(inView));},[key]);
  const [loaded,setLoaded] = useState<{key:string;value:EmojiMedia}>();
  const resolved = media ? {media,emoji} : cache.get(key) ?? (loaded?.key === key ? loaded.value : undefined);
  useEffect(() => {
    if (!visible || media || cache.has(key)) return;
    let active = true;
    wanted.set(key,(wanted.get(key)??0)+1);
    void resolveEmoji(key,id).then(value => {
      if (active && value?.media) setLoaded({key,value});
    }).catch(() => {});
    return () => { active=false; const count=(wanted.get(key)??1)-1;if(count>0)wanted.set(key,count);else wanted.delete(key); };
  },[id,key,media,visible]);
  const fallback = <span aria-hidden="true">{resolved?.emoji || emoji || '✨'}</span>;
  return <span ref={host} className="custom-emoji" role="img" aria-label={alt} style={{width:size,height:size,fontSize:Math.round(size*.8)}}>
    {resolved ? <MediaView media={resolved.media} auto passive playInView={playInView} fallback={fallback}/> : fallback}
  </span>;
}
