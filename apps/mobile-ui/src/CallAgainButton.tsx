import { Phone } from 'lucide-react';
import type { CallLogEntry } from './contract';

export function CallAgainButton({row,call,disabled=false}:{row:CallLogEntry;call(row:CallLogEntry):void;disabled?:boolean}) {
  if(row.group)return null;
  return <button type="button" className="icon-button call-again-button" aria-label={`Llamar por voz a ${row.title||'este contacto'}`} disabled={disabled} onClick={()=>call(row)}><Phone size={20}/></button>;
}
