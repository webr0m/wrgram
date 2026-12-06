import { Phone,PhoneMissed,Video } from 'lucide-react';
import type { CallLogEntry,Media } from './contract';
import { CallAvatar } from './CallAvatar';
import { CallAgainButton } from './CallAgainButton';

export function CallLogRow({row,photo,onCall,calling=false}:{row:CallLogEntry;photo?:Media;onCall?(target:{id?:string;userId?:string;video?:boolean}):void;calling?:boolean}) {
  const date=new Date(row.date*1000),valid=Number.isFinite(date.getTime());
  return <li className="call-log-row">
    <CallAvatar name={row.title||'Telegram'} photo={photo}/>
    <span className="call-log-body"><strong dir="auto">{row.title||'Chat de Telegram'}</strong><small dir="auto" className={row.missed?'call-missed':undefined}>{row.missed?<PhoneMissed size={13}/>:(row.video||row.group)?<Video size={13}/>:<Phone size={13}/>} {row.label}</small></span>
    {valid&&<time className="call-log-date" dateTime={date.toISOString()}>{date.toLocaleString('es',{dateStyle:'medium',timeStyle:'short'})}</time>}
    {onCall&&<CallAgainButton row={row} call={onCall} disabled={calling}/>}
  </li>;
}
