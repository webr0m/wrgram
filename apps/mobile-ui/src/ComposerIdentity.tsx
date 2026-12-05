import { ChevronDown } from 'lucide-react';
import type { Chat, ChatSender, Media, State } from './contract';
import { MediaView } from './MediaView';
import './composer-identity.css';

export function senderPhoto(sender:Pick<ChatSender,'kind'|'id'|'photo'>,state:Pick<State,'selfId'|'profilePhoto'|'chats'>):Media|undefined {
  return sender.photo??(sender.kind==='user'&&sender.id===state.selfId?state.profilePhoto??undefined:sender.kind==='chat'?state.chats.find(chat=>chat.id===sender.id)?.photo:undefined);
}

export function SenderAvatar({name,photo}:{name:string;photo?:Media}) {
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]??'').join('').toUpperCase()||'?';
  return <span className="sender-avatar" aria-hidden="true">{photo?<MediaView media={photo} auto passive fallback={initials}/>:initials}</span>;
}

export function ComposerIdentity({chat,state,open}:{chat:Chat;state:Pick<State,'selfId'|'profilePhoto'|'chats'|'sending'>;open():void}) {
  if(!chat.senderKind||!chat.senderId)return null;
  const name=chat.senderName||(chat.senderKind==='user'?'Tú':'Canal de Telegram');
  const photo=senderPhoto({kind:chat.senderKind,id:chat.senderId,photo:chat.senderPhoto},state);
  return <button type="button" className="composer-identity" aria-label={`Escribir como: ${name}. Cambiar identidad`} aria-haspopup="dialog" title={`Escribir como ${name}`} disabled={state.sending} onMouseDown={event=>event.preventDefault()} onClick={open}>
    <SenderAvatar name={name} photo={photo}/><ChevronDown size={11} className="composer-identity-arrow"/>
  </button>;
}
