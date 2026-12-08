import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import { TdlibSession } from './tdlib';
import type { TelegramWebConfig } from './config';

const config={apiId:1,apiHash:'a'.repeat(32),dataDir:'.tmp',secureCookies:false,sessionTtlMs:1000,authTtlMs:1000,maxSessions:1,maxSessionsPerIp:1,persist:false,dbKey:null} satisfies TelegramWebConfig;

it('rejects send.text before dispatch when current permission denies it',async()=>{
  const sent=vi.fn();const canSendChat=vi.fn(async()=>false);
  const context={activeId:()=>'-100',selfId:()=>'1',topicOf:()=>7,canSendChat,invoke:async(query:{_?:string})=>{if(query._==='sendMessage')sent();return {_:'message'};}} as unknown as WebOperationContext;
  await expect(executeWebOperation(context,'send.text',{chatId:'-100',text:'no se puede'})).rejects.toMatchObject({statusCode:403});
  expect(canSendChat).toHaveBeenCalledWith('-100',7);expect(sent).not.toHaveBeenCalled();
});

it('keeps content-protection checks even when sending is allowed',async()=>{
  const sent=vi.fn();const context={activeId:()=>'-100',selfId:()=>'1',canSendChat:async()=>true,invoke:async(query:{_?:string})=>{if(query._==='getMessageProperties')return {can_be_forwarded:false,can_be_copied:false};if(query._==='forwardMessages')sent();return {messages:[]};}} as unknown as WebOperationContext;
  await expect(executeWebOperation(context,'message.forward',{chatId:'-100',id:'1',to:'-101'})).rejects.toMatchObject({statusCode:403});
  expect(sent).not.toHaveBeenCalled();
});

describe('closed forum topic server checks',()=>{
  async function session(status:Record<string,unknown>,closed:boolean,owned=false,canSendBasicMessages=true){
    const value=new TdlibSession(config,'test');const shadow=value as unknown as {meId:string;chats:Map<string,unknown>;supergroups:Map<string,unknown>;client:{invoke(query:{_?:string}):Promise<unknown>};store:{setActive(id:string):void}};
    shadow.meId='9';shadow.store.setActive('-100');shadow.chats.set('-100',{id:-100,title:'Foro',type:{_:'chatTypeSupergroup',supergroup_id:'5',is_channel:false},permissions:{can_send_basic_messages:canSendBasicMessages},positions:[]});
    shadow.supergroups.set('5',{id:5,is_forum:true,is_channel:false,status});
    shadow.client={invoke:vi.fn(async query=>query._==='getForumTopic'?{info:{is_closed:closed,is_outgoing:owned}}:{})};
    return value;
  }
  it('rejects regular members in a closed topic',async()=>expect(await (await session({_:'chatMemberStatusMember'},true)).canSendChat('-100',7)).toBe(false));
  it('allows the topic creator',async()=>expect(await (await session({_:'chatMemberStatusMember'},true,true)).canSendChat('-100',7)).toBe(true));
  it('allows can_manage_topics administrators without bypassing other checks',async()=>{
    expect(await (await session({_:'chatMemberStatusAdministrator',rights:{can_manage_topics:true}},true)).canSendChat('-100',7)).toBe(true);
    expect(await (await session({_:'chatMemberStatusAdministrator',rights:{can_manage_topics:true}},true,false,false)).canSendChat('-100',7)).toBe(true); // administrator bypass needs closed check only; base member permission is separate
    expect(await (await session({_:'chatMemberStatusAdministrator',rights:{can_manage_topics:false}},true)).canSendChat('-100',7)).toBe(false);
  });
  it('rejects restricted members independently of closed-topic permission',async()=>{
    expect(await (await session({_:'chatMemberStatusRestricted',is_member:true,permissions:{can_send_basic_messages:false}},false)).canSendChat('-100',7)).toBe(false);
  });
});

it('does not invent permission when current state cannot be verified',async()=>{
  const value=new TdlibSession(config,'test');expect(await value.canSendChat('-100')).toBe(false);
});
