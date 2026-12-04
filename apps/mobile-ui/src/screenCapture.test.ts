import { describe,expect,it } from 'vitest';
import { conversationVisible,privateConversation } from './screenCapture';
describe('capturas según la pantalla Android',()=>{
  it('trata privados, bots privados y secretos como conversaciones protegidas',()=>{
    expect(privateConversation('private')).toBe(true);expect(privateConversation('secret')).toBe(true);
    for(const type of ['group','channel',undefined])expect(privateConversation(type)).toBe(false);
  });
  it('distingue una conversación guardada en memoria de una visible',()=>{
    expect(conversationVisible('chats',false,390,850)).toBe(false);
    expect(conversationVisible('chats',true,390,850)).toBe(true);
    expect(conversationVisible('chats',false,1000,800)).toBe(true);
    expect(conversationVisible('chats',false,850,390)).toBe(false);
    for(const page of ['calls','settings','plugins','assistant'] as const)expect(conversationVisible(page,true,1000,800)).toBe(false);
  });
});
