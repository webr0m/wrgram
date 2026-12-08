import { useSyncExternalStore } from 'react';
import { readPreference, writePreference } from './devicePreferences';
import type { DownloadDisplay } from './downloadProgressModel';

const key='wrgram.download-display';
const listeners=new Set<()=>void>();
let selected:DownloadDisplay='both';
let edited=false;
const valid=(value:unknown):value is DownloadDisplay=>value==='percent'||value==='bytes'||value==='both';
const getSnapshot=()=>selected;
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
function apply(value:DownloadDisplay){if(selected===value)return;selected=value;for(const listener of listeners)listener();}

export function setDownloadDisplay(value:string){
  if(!valid(value))return;
  edited=true;apply(value);
  void writePreference(key,value).catch(()=>{});
}
void readPreference<unknown>(key).then(value=>{if(!edited&&valid(value))apply(value);}).catch(()=>{});
export const useDownloadDisplay=()=>useSyncExternalStore(subscribe,getSnapshot,()=> 'both' as const);
