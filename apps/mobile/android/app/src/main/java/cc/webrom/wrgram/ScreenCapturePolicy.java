package cc.webrom.wrgram;

/** Keep the old private frame protected until the UI confirms its replacement. */
final class ScreenCapturePolicy {
    private long account = -1, chat = -1;
    private boolean privateFrame = true, conversationVisible;
    void invalidate(){privateFrame=true;}
    void rendered(long account, long chat, boolean privateFrame, boolean conversationVisible) {
        this.account=account;this.chat=chat;this.privateFrame=privateFrame;this.conversationVisible=conversationVisible;
    }
    boolean secure(long currentAccount,long currentChat,boolean currentSensitive,boolean locked) {
        return locked || privateFrame || (currentSensitive && (conversationVisible || account!=currentAccount || chat!=currentChat));
    }
}
