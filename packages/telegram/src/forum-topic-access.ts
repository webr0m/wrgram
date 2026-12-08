/** In a closed forum topic, topic management or topic ownership removes only the closure restriction. */
export function closedForumTopicCanSend(closed:boolean,owned:boolean,canManageTopics:boolean){
  return !closed||owned||canManageTopics;
}

export interface ChannelMemberStatus { _?:string; is_member?:boolean; rights?:{can_post_messages?:boolean} }
/** Channels grant publishing to members separately; ownership still requires membership. */
export function channelCanPublish(status:ChannelMemberStatus|undefined){
  if(status?._==='chatMemberStatusCreator')return status.is_member===true;
  if(status?._!=='chatMemberStatusAdministrator')return false;
  return status.rights?.can_post_messages===true;
}
