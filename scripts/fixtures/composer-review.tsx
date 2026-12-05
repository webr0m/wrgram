// androidTest fixture only. No account, Telegram connection or outgoing messages.
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { List, Mic, Plus, Smile } from 'lucide-react';
import { ComposerIdentity } from '../../apps/mobile-ui/src/ComposerIdentity';
import { useBotComposer } from '../../apps/mobile-ui/src/BotComposer';
import { RichComposer, type RichEditor } from '../../apps/mobile-ui/src/RichComposer';
import { acceptState } from '../../apps/mobile-ui/src/bridge';
import { closeTopOverlay } from '../../apps/mobile-ui/src/dialogs';
import { EMPTY, type Chat, type TextEntity } from '../../apps/mobile-ui/src/contract';

const group:Chat={id:'100',title:'Grupo de revisión',type:'group',senderKind:'user',senderId:'9',senderName:'Tú',preview:'',date:0,unread:0,marked:false,bot:false,pinned:false,muted:false,archived:false,supported:true};
const mini='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" rx="20" fill="#5288c1"/><circle cx="20" cy="15" r="6" fill="white"/><path d="M9 34a11 11 0 0 1 22 0" fill="white"/></svg>');
const state={...EMPTY,selfId:'9',active:'100',platform:'android' as const,ready:true,canSend:true,online:true,chats:[group],profilePhoto:{id:0,ready:true,kind:'image' as const,mime:'image/jpeg',name:'Avatar sintético',size:0,minithumbnail:mini}};
acceptState(state);
const theme={'--canvas':'#0e1621','--surface':'#17212b','--text':'#f5f5f5','--muted':'#90a2b5','--faint':'#778899','--accent':'#5288c1','--on-accent':'#fff','--selected':'#1c2b3b','--hover':'#243448','--line':'#293849','--font-size':'16px','--ui-scale':'1'} as Record<string,string>;
function Review(){
  const [text,setText]=useState(''),[entities,setEntities]=useState<TextEntity[]>([]),[identity,setIdentity]=useState(false);
  const field=useRef<RichEditor>(null);
  const bot=useBotComposer({state,text,entities,editor:field,change:(value,marks)=>{setText(value);setEntities(marks);},confirm:()=>{},openUrl:()=>{}});
  Object.assign(window,{composerReview:{back:closeTopOverlay,text:()=>text}});
  return <div className="workspace mobile-conversation" data-platform="android" style={{...theme,padding:0}}>
    <main className="chat-main" style={{width:'100%',minWidth:0,display:'flex',flexDirection:'column',justifyContent:'flex-end'}}>
      <p style={{padding:'12px',margin:'auto 0'}}>Compositor · revisión local</p>
      {identity&&<p role="status">Selector de identidad abierto</p>}
      <div className="compose-area">{bot.tools}<div className={`composer ${text?'has-draft':'is-empty'}`}>
        <ComposerIdentity chat={group} state={state} open={()=>{bot.close();setIdentity(true);}}/>
        <button type="button" className="icon-button" aria-label="Emojis"><Smile size={20}/></button>
        {bot.controls}
        <RichComposer ref={field} label="Escribir mensaje" placeholder="Escribe un mensaje…" text={text} entities={entities} enterSends={false} onKeyDown={bot.onKeyDown} onEdit={value=>setText(value)} onSend={()=>{}} onSelection={()=>{}} onBlur={()=>{}}/>
        <button type="button" className="icon-button android-compose-more" aria-label="Opciones"><Plus size={20}/></button>
        <button type="button" className="icon-button composer-voice" aria-label="Grabar nota de voz"><Mic size={20}/></button>
      </div><span className="compose-footnote"><List size={12}/> Datos sintéticos</span></div>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Review/>);
