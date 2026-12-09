package cc.webrom.wrgram;

import static org.junit.Assert.*;
import org.drinkless.tdlib.TdApi;
import org.json.JSONObject;
import org.junit.Test;

/** Regression tests against the bundled schema, without an account or native TDLib execution. */
public class TdlibCompatibilityAuditTest {
    private final NativeSnapshot snapshot=new NativeSnapshot(null,null,null,null,null,null,null);

    @Test public void receivedAndUpgradedGiftsKeepTheMintDateUnderTheLegacyDtoKey()throws Exception{
        for(int date:new int[]{0,1_700_000_000,1_900_000_000}){
            TdApi.ReceivedGift received=new TdApi.ReceivedGift();
            received.mintDate=date;
            assertEquals(date,GiftsPolicy.received(received,"",null).getInt("exportDate"));
            TdApi.UpgradeGiftResult upgraded=new TdApi.UpgradeGiftResult();
            upgraded.mintDate=date;
            assertEquals(date,GiftsPolicy.upgrade(upgraded,null).getInt("exportDate"));
        }
    }

    @Test public void expandableQuotesKeepNestedBlocksFormattingAndLinks()throws Exception{
        TdApi.PageBlockParagraph paragraph=new TdApi.PageBlockParagraph();
        paragraph.text=new TdApi.RichTextBold(new TdApi.RichTextPlain("Cita"));
        TdApi.PageBlockParagraph link=new TdApi.PageBlockParagraph();
        link.text=new TdApi.RichTextUrl(new TdApi.RichTextPlain("Abrir"),"https://example.org",false);
        TdApi.PageBlockExpandableBlockQuote inner=new TdApi.PageBlockExpandableBlockQuote();
        inner.blocks=new TdApi.PageBlock[]{link,new TdApi.PageBlockDivider()};
        TdApi.PageBlockExpandableBlockQuote quote=new TdApi.PageBlockExpandableBlockQuote();
        quote.blocks=new TdApi.PageBlock[]{paragraph,inner};
        quote.credit=new TdApi.RichTextPlain("Fuente");
        TdApi.RichMessage rich=new TdApi.RichMessage();
        rich.blocks=new TdApi.PageBlock[]{quote};rich.isFull=true;
        TdApi.MessageRichMessage content=new TdApi.MessageRichMessage();
        content.message=rich;
        JSONObject dto=snapshot.rich(content).getJSONArray("blocks").getJSONObject(0);
        assertEquals("expandableBlockquote",dto.getString("type"));
        assertEquals("Fuente",dto.getString("credit"));
        JSONObject first=dto.getJSONArray("blocks").getJSONObject(0);
        assertEquals("Cita",first.getString("text"));
        assertEquals("bold",first.getJSONArray("entities").getJSONObject(0).getString("type"));
        JSONObject nested=dto.getJSONArray("blocks").getJSONObject(1);
        assertEquals("https://example.org",nested.getJSONArray("blocks").getJSONObject(0).getJSONArray("entities").getJSONObject(0).getString("url"));
        assertEquals("divider",nested.getJSONArray("blocks").getJSONObject(1).getString("type"));
        assertEquals("Cita Abrir",RichMessages.summary(content));
    }

    @Test public void onChainOfferStatesAreNotConflatedAndIdsStayExact(){
        TdApi.GiftOnChainPurchaseOfferState[] states={
            new TdApi.GiftOnChainPurchaseOfferStatePending(),new TdApi.GiftOnChainPurchaseOfferStateSettled(),
            new TdApi.GiftOnChainPurchaseOfferStateAccepted(),new TdApi.GiftOnChainPurchaseOfferStateCanceling(),
            new TdApi.GiftOnChainPurchaseOfferStateDeclined(),new TdApi.GiftOnChainPurchaseOfferStateCanceled(),
            new TdApi.GiftOnChainPurchaseOfferStateExpired(),null
        };
        String[] labels={"pendiente","en transferencia","aceptada","cancelándose","rechazada","cancelada","caducada","estado desconocido"};
        TdApi.MessageUpgradedGiftOnChainPurchaseOffer offer=new TdApi.MessageUpgradedGiftOnChainPurchaseOffer();
        offer.offerMessageId=9007199254740993L;
        TdApi.Message message=new TdApi.Message();message.content=offer;
        for(int i=0;i<states.length;i++){
            offer.state=states[i];
            assertTrue(labels[i],ServiceMessages.text(message,null).endsWith(labels[i]));
        }
        assertEquals("9007199254740993",ServiceMessages.dto(message,snapshot).optString("messageId"));
        offer.offerMessageId=0;
        assertFalse(ServiceMessages.dto(message,snapshot).has("messageId"));
    }

    @Test public void recursiveQuotesAndCoversStopAtTheDepthLimitAndReportPartialContent()throws Exception{
        TdApi.PageBlockExpandableBlockQuote quote=new TdApi.PageBlockExpandableBlockQuote();
        quote.blocks=new TdApi.PageBlock[]{quote};
        TdApi.PageBlockCover cover=new TdApi.PageBlockCover();
        cover.cover=cover;
        for(TdApi.PageBlock block:new TdApi.PageBlock[]{quote,cover}){
            TdApi.RichMessage rich=new TdApi.RichMessage();
            rich.blocks=new TdApi.PageBlock[]{block};rich.isFull=true;
            TdApi.MessageRichMessage content=new TdApi.MessageRichMessage();content.message=rich;
            assertFalse(snapshot.rich(content).getBoolean("full"));
            assertEquals("",RichMessages.summary(content));
        }
    }
}
