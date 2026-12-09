package cc.webrom.wrgram;

import org.drinkless.tdlib.TdApi;

import java.util.Locale;

/** Telegram's photo limits and the effective media permissions of the active chat. */
final class AttachmentSendPolicy {
    static final long MAX_PHOTO_BYTES=10L*1024*1024;
    enum Media { PHOTO, DOCUMENT, ANIMATION, VOICE_NOTE, VIDEO_NOTE, POLL }

    private AttachmentSendPolicy(){}

    static boolean isPhotoMime(String mime){
        if(mime==null)return false;
        String value=mime.toLowerCase(Locale.ROOT);
        return value.equals("image/jpeg")||value.equals("image/png")||value.equals("image/webp");
    }

    static boolean canSendAsPhoto(String mime,long size,int width,int height){
        if(!isPhotoMime(mime)||size<=0||size>MAX_PHOTO_BYTES||width<=0||height<=0||width>10_000||height>10_000)return false;
        return Math.max(width,height)<=20L*Math.min(width,height);
    }

    static boolean canSendMedia(TdApi.Chat chat,TdApi.Supergroup group,Media media){
        if(chat==null)return false;
        TdApi.ChatPermissions permissions=chat.permissions;
        if(group!=null&&group.status instanceof TdApi.ChatMemberStatusRestricted){
            TdApi.ChatMemberStatusRestricted restricted=(TdApi.ChatMemberStatusRestricted)group.status;
            if(!restricted.isMember)return false;
            permissions=restricted.permissions;
        }
        boolean member=permissions==null||allows(permissions,media);
        if(chat.type instanceof TdApi.ChatTypeSupergroup){
            TdApi.ChatTypeSupergroup type=(TdApi.ChatTypeSupergroup)chat.type;
            if(type.isChannel)return group!=null?ChatAccessPolicy.canPost(group):member;
            if(group!=null&&ChatAccessPolicy.isAdmin(group))return true;
        }
        return member;
    }

    private static boolean allows(TdApi.ChatPermissions permissions,Media media){
        switch(media){
            case PHOTO:return permissions.canSendPhotos;
            case DOCUMENT:return permissions.canSendDocuments;
            case ANIMATION:return permissions.canSendOtherMessages;
            case VOICE_NOTE:return permissions.canSendVoiceNotes;
            case VIDEO_NOTE:return permissions.canSendVideoNotes;
            case POLL:return permissions.canSendPolls;
            default:return false;
        }
    }
}
