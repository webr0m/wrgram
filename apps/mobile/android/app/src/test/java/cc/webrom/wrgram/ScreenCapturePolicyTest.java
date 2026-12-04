package cc.webrom.wrgram;
import org.junit.Test;
import static org.junit.Assert.*;

public class ScreenCapturePolicyTest {
    @Test public void initialFrameStaysProtectedUntilTheUiIsKnown(){assertTrue(new ScreenCapturePolicy().secure(1,0,false,false));}
    @Test public void permitsTheInboxSettingsAndCallsEvenWithAPrivateChatInMemory(){
        ScreenCapturePolicy p=new ScreenCapturePolicy();p.rendered(1,42,false,false);
        assertFalse(p.secure(1,42,true,false));
    }
    @Test public void protectsPrivateContentUntilThePublicReplacementIsRendered(){
        ScreenCapturePolicy p=new ScreenCapturePolicy();p.rendered(1,42,true,true);
        assertTrue(p.secure(1,-100,false,false));p.rendered(1,-100,false,true);
        assertFalse(p.secure(1,-100,false,false));
    }
    @Test public void aNewPrivateChatOrAccountCannotReuseAnOldPermission(){
        ScreenCapturePolicy p=new ScreenCapturePolicy();p.rendered(1,42,false,false);
        assertTrue(p.secure(1,43,true,false));assertTrue(p.secure(2,42,true,false));
    }
    @Test public void lockAlwaysProtectsTheFrame(){
        ScreenCapturePolicy p=new ScreenCapturePolicy();p.rendered(1,0,false,false);assertTrue(p.secure(1,0,false,true));
    }
    @Test public void rotationProtectsTheFrameUntilTheNewLayoutAcknowledgesIt(){
        ScreenCapturePolicy p=new ScreenCapturePolicy();p.rendered(1,42,false,false);p.invalidate();
        assertTrue(p.secure(1,42,true,false));p.rendered(1,42,false,false);assertFalse(p.secure(1,42,true,false));
    }
    @Test public void protectionEnabledOnAnAlreadyVisibleGroupAppliesImmediately(){
        ScreenCapturePolicy p=new ScreenCapturePolicy();p.rendered(1,-100,false,true);
        assertFalse(p.secure(1,-100,false,false));assertTrue(p.secure(1,-100,true,false));
        p.rendered(1,-100,false,false);assertFalse(p.secure(1,-100,true,false));
    }
}
