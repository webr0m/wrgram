package cc.webrom.wrgram;

import org.drinkless.tdlib.TdApi;
import org.json.JSONObject;

/** Small cached identity photo. Registering it never fetches the chat history. */
final class MessageSenderPhoto {
    private MessageSenderPhoto(){}
    static JSONObject of(TdSession session,NativeSnapshot dto,TdApi.MessageSender sender)throws Exception{
        if(sender instanceof TdApi.MessageSenderUser user)return dto.userPhoto(session.user(user.userId));
        if(sender instanceof TdApi.MessageSenderChat channel){
            TdApi.Chat chat=session.chat(channel.chatId);
            if(chat!=null&&chat.photo!=null)return dto.photoDto(chat.photo.small,null,chat.photo.minithumbnail,chat.title);
        }
        return null;
    }
}
