package cc.webrom.wrgram;

import org.junit.Test;
import static org.junit.Assert.*;

public class ServiceMessagesNewContentTest {
// Messages are plain TDLib DTOs; no real account or network is used.

    @Test public void htmlWidgetShowsOnlySafeCaptionAndIncompatibilityNotice() {
        org.drinkless.tdlib.TdApi.MessageWidget widget = new org.drinkless.tdlib.TdApi.MessageWidget();
        widget.html = "<script>alert('unsafe')</script><b>secret markup</b>";
        widget.caption = new org.drinkless.tdlib.TdApi.FormattedText();
        widget.caption.text = "Resumen";
        org.drinkless.tdlib.TdApi.Message message = new org.drinkless.tdlib.TdApi.Message();
        message.content = widget;
        String rendered = ServiceMessages.text(message, null);
        assertTrue(rendered.contains("Resumen"));
        assertTrue(rendered.contains("Widget HTML no compatible."));
        assertFalse(rendered.contains("<script>"));
        assertFalse(rendered.contains("secret markup"));
    }

    @Test public void botInviteAndOnChainGiftHaveReadableServiceContent() {
        org.drinkless.tdlib.TdApi.Message invitation = new org.drinkless.tdlib.TdApi.Message();
        invitation.content = new org.drinkless.tdlib.TdApi.MessageBotInvite(42);
        assertTrue(ServiceMessages.text(invitation, null).contains("chat privado del bot"));

        org.drinkless.tdlib.TdApi.MessageUpgradedGiftOnChainPurchaseOffer offer = new org.drinkless.tdlib.TdApi.MessageUpgradedGiftOnChainPurchaseOffer();
        offer.isBuyer = true;
        offer.gramAmount = 1_000_000_000L;
        offer.feeBasisPoints = 250;
        offer.state = new org.drinkless.tdlib.TdApi.GiftOnChainPurchaseOfferStatePending();
        org.drinkless.tdlib.TdApi.Message gift = new org.drinkless.tdlib.TdApi.Message();
        gift.content = offer;
        String rendered = ServiceMessages.text(gift, null);
        assertTrue(rendered.contains("1.0 TON"));
        assertTrue(rendered.contains("2.5%"));
        assertTrue(rendered.contains("pendiente"));
    }
}
