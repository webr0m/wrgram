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
    expect(run.mock.calls).toEqual([['call.open',{userId:'42',video:false}]]);
  });
  it('vuelve a llamar por el chat del registro sin confundirlo con un ID de usuario',async()=>{
    const run=vi.fn().mockResolvedValue(true);
    await launchVoiceCall(run,{id:row.chatId});
    expect(run.mock.calls).toEqual([['call.open',{id:'42',video:false}]]);
  });
  it('informa si el puente rechaza o no confirma la apertura',async()=>{
    for(const result of [false,undefined])await expect(launchVoiceCall(vi.fn().mockResolvedValue(result),{userId:'42',video:false})).rejects.toThrow('No se pudo abrir');
    await expect(launchVoiceCall(vi.fn().mockRejectedValue(new Error('La cuenta cambió')),{userId:'42',video:false})).rejects.toThrow('La cuenta cambió');
  });
  it('excluye los bots y la cuenta propia del selector',()=>{
    const person=(id:string,bot=false):Contact=>({id,bot,name:id,username:''});
    expect(callableContacts([person('1'),person('2',true),person('42')],'1').map(contact=>contact.id)).toEqual(['42']);
  });
  it('el historial privado permite llamar y las llamadas de grupo no se convierten en privadas',()=>{
    const call=vi.fn();
    const html=renderToStaticMarkup(createElement(CallAgainButton,{row,call}));
    expect(html).toContain('Llamar por voz a Persona');
    const disabledHtml=renderToStaticMarkup(createElement(CallAgainButton,{row,call,disabled:true}));
    expect(disabledHtml).toContain('disabled=""');
    const groupHtml=renderToStaticMarkup(createElement(CallAgainButton,{row:{...row,group:true},call}));
    expect(groupHtml).toBe('');
    const videoHtml=renderToStaticMarkup(createElement(CallAgainButton,{row:{...row,video:true},call}));
    expect(videoHtml).toContain('Llamar por voz a Persona');
    expect(videoHtml).toContain('Llamar por vídeo a Persona');
  });
  it('ofrece nueva llamada al iniciar sesión y no permite llamar sin cuenta',()=>{
    const run=vi.fn();
    const signedIn=renderToStaticMarkup(createElement(AndroidCallsPage,{run,ready:true,selfId:'1'}));
    expect(signedIn).toContain('Nueva llamada');expect(signedIn).toContain('Buscar por nombre de chat');
    const signedOut=renderToStaticMarkup(createElement(AndroidCallsPage,{run,ready:false,selfId:'0'}));
    expect(signedOut).not.toContain('Nueva llamada');expect(signedOut).toContain('Inicia sesión');
    expect(run).not.toHaveBeenCalled();
  });
  it('ofrece volver a una llamada activa y muestra su estado real',()=>{
    const html=renderToStaticMarkup(createElement(AndroidCallsPage,{run:vi.fn(),ready:true,selfId:'1',activeCall:{active:true,peer:'42',name:'Contacto de prueba',status:'Reconectando audio…',connected:true,video:false}}));
    expect(html).toContain('calls-active-banner');expect(html).toContain('Reconectando audio…');expect(html).toContain('Volver a la llamada');
  });
});
