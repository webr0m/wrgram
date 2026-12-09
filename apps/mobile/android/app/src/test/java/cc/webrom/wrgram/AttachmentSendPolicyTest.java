package cc.webrom.wrgram;

import org.drinkless.tdlib.TdApi;
import org.junit.Test;

import static org.junit.Assert.*;

public class AttachmentSendPolicyTest {
    private static TdApi.Chat chat(boolean channel,TdApi.ChatPermissions permissions){
        TdApi.Chat chat=new TdApi.Chat();
        chat.type=new TdApi.ChatTypeSupergroup(7,channel);
        chat.permissions=permissions;
        return chat;
    }

    private static TdApi.ChatPermissions permissions(boolean photos,boolean documents){
        TdApi.ChatPermissions value=new TdApi.ChatPermissions();
        value.canSendPhotos=photos;
        value.canSendDocuments=documents;
        return value;
    }

    @Test public void oversizedAndUnsupportedImagesFallBackFromPhotoRepresentation(){
        assertTrue(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",10L*1024*1024,4000,3000));
        assertTrue(AttachmentSendPolicy.canSendAsPhoto("image/png",1024,800,600));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",10L*1024*1024+1,4000,3000));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/avif",1024,800,600));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",1024,0,600));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",1024,10001,600));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",1024,2100,100));
    }

    @Test public void photoDimensionLimitAppliesToTheSumAndCannotOverflow(){
        assertTrue(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",1024,6000,4000));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",1024,6000,4001));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",1024,8000,6000));
        assertFalse(AttachmentSendPolicy.canSendAsPhoto("image/jpeg",1024,Integer.MAX_VALUE,Integer.MAX_VALUE));
    }

    @Test public void channelPublisherCanSendPhotosDespiteDefaultMemberPermissions(){
        TdApi.Chat chat=chat(true,permissions(false,false));
        TdApi.Supergroup channel=new TdApi.Supergroup();
        channel.isChannel=true;
        TdApi.ChatMemberStatusAdministrator admin=new TdApi.ChatMemberStatusAdministrator();
        admin.rights=new TdApi.ChatAdministratorRights();
        admin.rights.canPostMessages=true;
        channel.status=admin;
        assertTrue(AttachmentSendPolicy.canSendMedia(chat,channel,AttachmentSendPolicy.Media.PHOTO));
        assertTrue(AttachmentSendPolicy.canSendMedia(chat,channel,AttachmentSendPolicy.Media.DOCUMENT));
        assertTrue(AttachmentSendPolicy.canSendMedia(chat,channel,AttachmentSendPolicy.Media.POLL));
        admin.rights.canPostMessages=false;
        assertFalse(AttachmentSendPolicy.canSendMedia(chat,channel,AttachmentSendPolicy.Media.PHOTO));
    }

    @Test public void groupAdministratorsBypassMemberDefaultsButRestrictedMembersDoNot(){
        TdApi.Chat chat=chat(false,permissions(false,false));
        TdApi.Supergroup group=new TdApi.Supergroup();
        TdApi.ChatMemberStatusAdministrator admin=new TdApi.ChatMemberStatusAdministrator();
        group.status=admin;
        assertTrue(AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.PHOTO));
        assertTrue(AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.POLL));
        group.status=new TdApi.ChatMemberStatusMember();
        assertFalse(AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.PHOTO));
        assertFalse(AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.POLL));
        TdApi.ChatMemberStatusRestricted restricted=new TdApi.ChatMemberStatusRestricted();
        restricted.isMember=true;
        restricted.permissions=permissions(true,false);
        group.status=restricted;
        assertTrue(AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.PHOTO));
        assertFalse(AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.DOCUMENT));
        restricted.isMember=false;
        assertFalse(AttachmentSendPolicy.canSendMedia(chat,group,AttachmentSendPolicy.Media.PHOTO));
    }
}
