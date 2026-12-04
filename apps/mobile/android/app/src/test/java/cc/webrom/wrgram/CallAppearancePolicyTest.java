package cc.webrom.wrgram;
import org.junit.Test;
import static org.junit.Assert.*;

public class CallAppearancePolicyTest {
    @Test public void initialsAreBoundedAndKeepWholeUnicodeCharacters(){
        assertEquals("MR",CallAvatarView.initials("María Rodríguez López"));
        assertEquals("😀L",CallAvatarView.initials("😀 López"));
        assertEquals("?",CallAvatarView.initials("   "));assertEquals("?",CallAvatarView.initials(null));
    }
    @Test public void audioOutputsHaveUserFacingNames(){
        assertEquals("Altavoz",CallAudioRoutes.label(android.media.AudioDeviceInfo.TYPE_BUILTIN_SPEAKER));
        assertEquals("Bluetooth",CallAudioRoutes.label(android.media.AudioDeviceInfo.TYPE_BLUETOOTH_SCO));
        assertEquals("Audífonos con cable",CallAudioRoutes.label(android.media.AudioDeviceInfo.TYPE_WIRED_HEADSET));
        assertEquals("Dispositivo de audio",CallAudioRoutes.label(-999));
    }
}
