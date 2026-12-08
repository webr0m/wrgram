import { transferSize } from './transferSize';

export type DownloadDisplay = 'percent' | 'bytes' | 'both';
export interface MediaDownloadProgress { id:number; downloaded:number; total:number }

const count=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>0?Math.min(Number.MAX_SAFE_INTEGER,Math.floor(value)):0;

/** Byte counters only. Never extrapolate progress from elapsed time. */
export function downloadProgress(downloaded:unknown,total:unknown,complete=false){
  const size=count(total),received=count(downloaded);
  const done=size>0?Math.min(received,size):received;
  const percent=complete?100:size>0?Math.min(99,Math.floor(done/size*100)):undefined;
  const preparing=!complete&&size>0&&done>=size;
  return {downloaded:done,total:size,percent,preparing};
}

export function downloadProgressText(downloaded:unknown,total:unknown,mode:DownloadDisplay,complete=false){
  const progress=downloadProgress(downloaded,total,complete);
  const percent=progress.percent===undefined?'Calculando…':`${progress.percent}%`;
  const bytes=progress.total>0?`${transferSize(progress.downloaded)} de ${transferSize(progress.total)}`:`${transferSize(progress.downloaded)} descargados`;
  return {...progress,primary:progress.preparing?'Preparando archivo…':mode==='bytes'?bytes:percent,secondary:mode==='both'?bytes:undefined,description:progress.preparing?`Preparando archivo · ${bytes}`:progress.percent===undefined?`Descargando · ${bytes} · tamaño total desconocido`:`Descargando · ${percent} · ${bytes}`};
}
