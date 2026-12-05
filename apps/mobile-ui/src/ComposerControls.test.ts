import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ComposerBotControls } from './ComposerBotControls';
import { ComposerIdentity, SenderAvatar, senderPhoto } from './ComposerIdentity';
import { EMPTY, type Chat, type Media } from './contract';

const photo=(id:number):Media=>({id,ready:false,mime:'image/jpeg',kind:'image',name:'Foto',size:400});
const group:Chat={id:'-100',title:'Grupo',type:'group',preview:'',date:0,unread:0,marked:false,bot:false,pinned:false,muted:false,archived:false,supported:true,senderKind:'user',senderId:'9',senderName:'Tú'};
const render=(props:Parameters<typeof ComposerBotControls>[0])=>renderToStaticMarkup(createElement(ComposerBotControls,props));
const controls={commands:true,expanded:false,busy:false,toggle:vi.fn(),launch:vi.fn()};

describe('controles integrados en el compositor',()=>{
  it('presenta comandos como un icono accesible, sin crear otra fila con texto',()=>{
    const html=render(controls);
    expect(html).toContain('aria-label="Comandos del chat"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('>Comandos<');
    expect(render({...controls,expanded:true})).toContain('aria-expanded="true"');
  });
  it('conserva el acceso a la Mini App aunque no haya comandos',()=>{
    expect(render({...controls,commands:false})).toBe('');
    const html=render({...controls,commands:false,menu:'Abrir la tienda',busy:true});
    expect(html).toContain('aria-label="Abrir la tienda"');expect(html).toContain('disabled=""');
    expect(html).not.toContain('Comandos del chat');
  });
  it('abre las acciones correspondientes sin alterar el foco del editor al pulsar comandos',()=>{
    const tree=ComposerBotControls({...controls,menu:'Mini App'})!;
    const [command,miniapp]=tree.props.children;
    const preventDefault=vi.fn();command.props.onMouseDown({preventDefault});command.props.onClick();miniapp.props.onClick();
    expect(preventDefault).toHaveBeenCalledOnce();expect(controls.toggle).toHaveBeenCalledOnce();expect(controls.launch).toHaveBeenCalledOnce();
  });
  it('solo ofrece identidad cuando Telegram la anuncia en el chat',()=>{
    const state={...EMPTY,selfId:'9',chats:[group]};
    expect(renderToStaticMarkup(createElement(ComposerIdentity,{chat:{...group,senderKind:undefined},state,open:vi.fn()}))).toBe('');
    const html=renderToStaticMarkup(createElement(ComposerIdentity,{chat:group,state,open:vi.fn()}));
    expect(html).toContain('class="composer-identity"');expect(html).toContain('aria-haspopup="dialog"');expect(html).toContain('Escribir como: Tú. Cambiar identidad');
  });
  it('usa la miniatura ofrecida por Telegram y permite el respaldo del canal ya cargado',()=>{
    const channel={...group,id:'-70',type:'channel',photo:photo(7)};
    const state={selfId:'9',profilePhoto:photo(9),chats:[channel]};
    expect(senderPhoto({kind:'chat',id:'-70',photo:photo(12)},state)?.id).toBe(12);
    expect(senderPhoto({kind:'chat',id:'-70'},state)?.id).toBe(7);
    expect(senderPhoto({kind:'user',id:'9'},state)?.id).toBe(9);
    expect(senderPhoto({kind:'user',id:'10'},state)).toBeUndefined();
    expect(senderPhoto({kind:'chat',id:'-80'},state)).toBeUndefined();
  });
  it('mantiene iniciales legibles cuando la identidad no tiene foto',()=>{
    expect(renderToStaticMarkup(createElement(SenderAvatar,{name:'Canal de noticias'}))).toContain('>CD</span>');
    expect(renderToStaticMarkup(createElement(SenderAvatar,{name:'😀 Canal'}))).toContain('>😀C</span>');
  });
});
