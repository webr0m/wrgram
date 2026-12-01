package cc.webrom.wrgram;

import org.junit.Test;
import static org.junit.Assert.*;

public class VoiceCallPolicyTest {
    @Test public void allowsAContactWithoutOpeningItsChat() {
        assertNull(VoiceCallPolicy.refusal(42, 10, true, false, 0));
    }
    @Test public void rejectsSelfBotsAndInvalidUsers() {
        assertNotNull(VoiceCallPolicy.refusal(10, 10, true, false, 0));
        assertNotNull(VoiceCallPolicy.refusal(42, 10, false, false, 0));
        assertNotNull(VoiceCallPolicy.refusal(0, 10, true, false, 0));
        assertNotNull(VoiceCallPolicy.refusal(-42, 10, true, false, 0));
    }
    @Test public void rejectsASecondPeerAndAllowsReturningToTheCurrentCall() {
        assertEquals("Ya tienes una llamada en curso.", VoiceCallPolicy.refusal(42, 10, true, true, 50));
        assertNull(VoiceCallPolicy.refusal(42, 10, true, true, 42));
    }
}
