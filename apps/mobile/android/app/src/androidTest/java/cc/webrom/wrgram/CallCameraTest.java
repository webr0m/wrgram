package cc.webrom.wrgram;

import android.Manifest;
import android.content.Intent;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

/** Emulator camera -> real ImageReader/I420 conversion -> real bounded video view. No Telegram. */
@RunWith(AndroidJUnit4.class)
public final class CallCameraTest {
    @Test public void capturesAndReleasesCameraWithoutAnyAccount() throws Exception {
        var instrumentation = InstrumentationRegistry.getInstrumentation();
        var context = instrumentation.getTargetContext();
        instrumentation.getUiAutomation().grantRuntimePermission(context.getPackageName(), Manifest.permission.CAMERA);
        CountDownLatch captured = new CountDownLatch(1);
        AtomicReference<Throwable> failure = new AtomicReference<>();
        AtomicReference<CallVideoView> display = new AtomicReference<>();
        try (var activity = ActivityScenario.launch(new Intent(context, RegressionHarnessActivity.class))) {
            activity.onActivity(owner -> {
                CallVideoView view = new CallVideoView(owner);
                owner.setContentView(view); display.set(view);
            });
            try (CallCamera camera = new CallCamera(context, new CallCamera.Sink() {
                @Override public void frame(byte[] data, int width, int height, int rotation) {
                    if (!CallVideoPolicy.valid(width, height, data.length)) failure.set(new AssertionError("Invalid packed I420 frame"));
                    if (width > 640 || height > 480) failure.set(new AssertionError("Unbounded capture"));
                    display.get().frame(data,width,height,rotation);
                    captured.countDown();
                }
                @Override public void error() { failure.set(new AssertionError("Camera failed")); captured.countDown(); }
            })) {
                camera.open(true);
                assertTrue("No emulator camera frame",captured.await(15,TimeUnit.SECONDS));
                assertNull(failure.get());
            } finally {
                activity.onActivity(owner -> display.get().close());
            }
        }
    }
}
