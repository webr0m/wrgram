import { Grid2X2, List, LoaderCircle } from 'lucide-react';

export function ComposerBotControls({commands,expanded,menu,busy,toggle,launch}:{commands:boolean;expanded:boolean;menu?:string;busy:boolean;toggle():void;launch():void}) {
  if(!commands&&!menu)return null;
  return <div className="composer-bot-controls">
    {commands&&<button type="button" className="icon-button composer-commands" aria-label="Comandos del chat" aria-haspopup="listbox" aria-expanded={expanded} title="Comandos" onMouseDown={event=>event.preventDefault()} onClick={toggle}><List size={20}/></button>}
    {menu&&<button type="button" className="icon-button composer-miniapp" aria-label={menu} title={menu} disabled={busy} onClick={launch}>{busy?<LoaderCircle size={20} className="spin"/>:<Grid2X2 size={20}/>}</button>}
  </div>;
}
