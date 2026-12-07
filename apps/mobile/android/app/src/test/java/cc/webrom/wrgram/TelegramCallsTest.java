package cc.webrom.wrgram;

import org.junit.Test;
import static org.junit.Assert.*;

public final class TelegramCallsTest {
    @Test public void videoDiscardPreservesCallKindAndDuration() {
        var request = TelegramCalls.discardRequest(7, true, 12, true);
        assertEquals(7, request.callId);
        assertTrue(request.isVideo);
        assertTrue(request.isDisconnected);
        assertEquals(12, request.duration);
    }
    @Test public void voiceRejectDoesNotBecomeVideo() {
        var request = TelegramCalls.discardRequest(8, false, 0, false);
        assertFalse(request.isVideo);
        assertFalse(request.isDisconnected);
        assertEquals(0, request.duration);
    }
}
