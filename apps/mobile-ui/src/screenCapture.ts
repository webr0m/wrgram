import { useLayoutEffect, useState } from 'react';
import { request } from './bridge';
import type { NavigationPage } from './MobileNavigation';
import type { State } from './contract';

export function conversationVisible(page:NavigationPage,mobileChat:boolean,width:number,height:number):boolean {
  return page==='chats'&&(mobileChat||(width>700&&height>500));
}
export function privateConversation(type:string|undefined):boolean {return type==='private'||type==='secret';}

/** Private messages wait for the native secure-window acknowledgement before appearing. */
export function useScreenCapture(android:boolean,page:NavigationPage,state:State,mobileChat:boolean):boolean {
  const [viewport,setViewport]=useState(()=>({width:typeof window==='undefined'?0:window.innerWidth,height:typeof window==='undefined'?0:window.innerHeight}));
  const [confirmed,setConfirmed]=useState('');
  const visible=conversationVisible(page,mobileChat,viewport.width,viewport.height)&&state.active!=='0';
  const sensitive=visible&&privateConversation(state.chats.find(chat=>chat.id===state.active)?.type);
  const epoch=state.captureEpoch??0;
  const scope=`${state.selfId}|${state.active}|${visible}|${sensitive}|${page}|${epoch}`;
  useLayoutEffect(()=>{
    if(!android)return;
    const resize=()=>setViewport({width:window.innerWidth,height:window.innerHeight});
    window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);
  },[android]);
  useLayoutEffect(()=>{
    if(!android)return;
    let current=true;
    void request<boolean>('screen.context',{accountId:state.selfId,chatId:state.active,chatVisible:visible,epoch}).then(ok=>{if(current&&ok)setConfirmed(scope);}).catch(()=>{});
    return()=>{current=false;};
  },[android,scope,visible,state.selfId,state.active,epoch]);
  return !android||!visible||confirmed===scope;
}
