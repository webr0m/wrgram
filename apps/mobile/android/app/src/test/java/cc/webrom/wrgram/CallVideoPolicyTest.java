package cc.webrom.wrgram;

import org.junit.Test;
import static org.junit.Assert.*;

public final class CallVideoPolicyTest {
    @Test public void acceptsPackedI420IncludingOddSizes() {
        assertTrue(CallVideoPolicy.valid(640,480,460800));
        assertTrue(CallVideoPolicy.valid(3,3,17));
    }
    @Test public void rejectsOversizedTruncatedAndOverflowFramesBeforeAllocation() {
        assertFalse(CallVideoPolicy.valid(1921,1080,0));
        assertFalse(CallVideoPolicy.valid(640,480,460799));
        assertFalse(CallVideoPolicy.valid(Integer.MAX_VALUE,Integer.MAX_VALUE,0));
        assertFalse(CallVideoPolicy.valid(0,0,0));
        assertFalse(CallVideoPolicy.valid(-1,480,0));
    }
}
