import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AndroidCallsPage, callableContacts, launchVoiceCall } from './AndroidCallsPage';
import { CallAgainButton } from './CallAgainButton';
import type { CallLogEntry, Contact } from './contract';

const row: CallLogEntry={chatId:'42',messageId:'100',title:'Persona',label:'Llamada perdida',date:1,missed:true,video:false,group:false,duration:0};
describe('llamadas desde la pestaña Android',()=>{
  it('abre el motor nativo por contacto sin abrir un chat ni descargar su historial',async()=>{
    const run=vi.fn().mockResolvedValue(true);
    await launchVoiceCall(run,{userId:'42'});
    expect(run.mock.calls).toEqual([['call.open',{userId:'42'}]]);
  });
  it('vuelve a llamar por el chat del registro sin confundirlo con un ID de usuario',async()=>{
    const run=vi.fn().mockResolvedValue(true);
    await launchVoiceCall(run,{id:row.chatId});
    expect(run.mock.calls).toEqual([['call.open',{id:'42'}]]);
  });
  it('informa si el puente rechaza o no confirma la apertura',async()=>{
    for(const result of [false,undefined])await expect(launchVoiceCall(vi.fn().mockResolvedValue(result),{userId:'42'})).rejects.toThrow('No se pudo abrir');
    await expect(launchVoiceCall(vi.fn().mockRejectedValue(new Error('La cuenta cambió')),{userId:'42'})).rejects.toThrow('La cuenta cambió');
  });
  it('excluye los bots y la cuenta propia del selector',()=>{
    const person=(id:string,bot=false):Contact=>({id,bot,name:id,username:''});
    expect(callableContacts([person('1'),person('2',true),person('42')],'1').map(contact=>contact.id)).toEqual(['42']);
  });
  it('el historial privado permite llamar y las llamadas de grupo no se convierten en privadas',()=>{
    const call=vi.fn();
    const button=CallAgainButton({row,call})!;
    button.props.onClick();expect(call).toHaveBeenCalledWith(row);
    expect(renderToStaticMarkup(createElement(CallAgainButton,{row,call,disabled:true}))).toContain('disabled=""');
    expect(renderToStaticMarkup(createElement(CallAgainButton,{row:{...row,group:true},call}))).toBe('');
    expect(renderToStaticMarkup(createElement(CallAgainButton,{row:{...row,video:true},call}))).toContain('Llamar por voz a Persona');
  });
  it('ofrece nueva llamada al iniciar sesión y no permite llamar sin cuenta',()=>{
    const run=vi.fn();
    const signedIn=renderToStaticMarkup(createElement(AndroidCallsPage,{run,ready:true,selfId:'1'}));
    expect(signedIn).toContain('Nueva llamada');expect(signedIn).toContain('volver a llamar por voz');
    const signedOut=renderToStaticMarkup(createElement(AndroidCallsPage,{run,ready:false,selfId:'0'}));
    expect(signedOut).not.toContain('Nueva llamada');expect(signedOut).toContain('Inicia sesión');
    expect(run).not.toHaveBeenCalled();
  });
  it('ofrece volver a una llamada activa y muestra su estado real',()=>{
    const html=renderToStaticMarkup(createElement(AndroidCallsPage,{run:vi.fn(),ready:true,selfId:'1',activeCall:{active:true,peer:'42',name:'Contacto de prueba',status:'Reconectando audio…',connected:true}}));
    expect(html).toContain('calls-active-banner');expect(html).toContain('Reconectando audio…');expect(html).toContain('Volver a la llamada');
  });
});
