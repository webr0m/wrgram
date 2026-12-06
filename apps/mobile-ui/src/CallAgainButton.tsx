import { Phone, Video } from 'lucide-react';
import type { CallLogEntry } from './contract';
import type { VoiceCallTarget } from './AndroidCallsPage';

export function CallAgainButton({row,call,disabled=false}:{row:CallLogEntry;call(target:VoiceCallTarget&{video?:boolean}):void;disabled?:boolean}) {
  if(row.group)return null;
  return <div className="call-actions"><button type="button" className="icon-button call-again-button" disabled={disabled} aria-label={`Llamar por voz a ${row.title||'este contacto'}`} onClick={()=>call({id:row.chatId,video:false})}><Phone size={20}/></button>{row.video?<button type="button" className="icon-button call-again-button" disabled={disabled} aria-label={`Llamar por vídeo a ${row.title||'este contacto'}`} onClick={()=>call({id:row.chatId,video:true})}><Video size={20}/></button>:null}</div>;
}
