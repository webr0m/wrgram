package cc.webrom.wrgram;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.ImageFormat;
import android.hardware.camera2.*;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Size;
import android.view.Surface;
import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.Collections;

/** One bounded external I420 source. Never opens a camera until explicitly asked. */
final class CallCamera implements AutoCloseable {
    interface Sink { void frame(byte[] i420, int width, int height, int rotation); void error(); }
    private final Context context;
    private final Sink sink;
    private final HandlerThread thread = new HandlerThread("WRGram-call-camera");
    private final Handler handler;
    private CameraDevice camera;
    private CameraCaptureSession capture;
    private ImageReader reader;
    private volatile boolean closed;
    private long lastFrame;

    CallCamera(Context context, Sink sink) {
        this.context = context.getApplicationContext(); this.sink = sink;
        thread.start(); handler = new Handler(thread.getLooper());
    }
    @SuppressLint("MissingPermission") // caller checks runtime CAMERA and foreground visibility
    void open(boolean front) {
        handler.post(() -> {
            if (closed) return;
            try {
                CameraManager manager = context.getSystemService(CameraManager.class);
                String selected = null, fallback = null;
                for (String id : manager.getCameraIdList()) {
                    var info = manager.getCameraCharacteristics(id);
                    Integer facing = info.get(CameraCharacteristics.LENS_FACING);
                    if (fallback == null) fallback = id;
                    if (facing != null && facing == (front ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK)) { selected = id; break; }
                }
                // Tablets and some phones expose only one lens; keep the call alive with it
                // instead of failing when the requested facing side does not exist.
                if (selected == null) selected = fallback;
                if (selected == null) throw new IllegalStateException("Camera unavailable");
                var info = manager.getCameraCharacteristics(selected);
                var map = info.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                if (map == null) throw new IllegalStateException("Camera formats unavailable");
                Size size = Arrays.stream(map.getOutputSizes(ImageFormat.YUV_420_888))
                        .filter(s -> s.getWidth() <= CallVideoPolicy.WIDTH && s.getHeight() <= CallVideoPolicy.HEIGHT)
                        .max(java.util.Comparator.comparingInt(s -> s.getWidth() * s.getHeight())).orElseThrow();
                Integer sensor = info.get(CameraCharacteristics.SENSOR_ORIENTATION);
                int rotation = sensor == null ? 0 : sensor;
                reader = ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.YUV_420_888, 2);
                reader.setOnImageAvailableListener(source -> {
                    try (Image image = source.acquireLatestImage()) {
                        if (image == null || closed) return;
                        long now = SystemClock.elapsedRealtime();
                        if (now - lastFrame < 1000 / CallVideoPolicy.FPS) return;
                        lastFrame = now;
                        sink.frame(pack(image), image.getWidth(), image.getHeight(), rotation);
                    } catch (RuntimeException error) { if (!closed) sink.error(); }
                }, handler);
                manager.openCamera(selected, new CameraDevice.StateCallback() {
                    @Override public void onOpened(CameraDevice device) {
                        if (closed) { device.close(); return; } camera = device;
                        try {
                            Surface surface = reader.getSurface();
                            device.createCaptureSession(Collections.singletonList(surface), new CameraCaptureSession.StateCallback() {
                                @Override public void onConfigured(CameraCaptureSession session) {
                                    if (closed) { session.close(); return; } capture = session;
                                    try {
                                        var request = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
                                        request.addTarget(surface);
                                        request.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                        session.setRepeatingRequest(request.build(), null, handler);
                                    } catch (CameraAccessException | RuntimeException error) { fail(); }
                                }
                                @Override public void onConfigureFailed(CameraCaptureSession session) { fail(); }
                            }, handler);
                        } catch (CameraAccessException | RuntimeException error) { fail(); }
                    }
                    @Override public void onDisconnected(CameraDevice device) { device.close(); fail(); }
                    @Override public void onError(CameraDevice device, int error) { device.close(); fail(); }
                }, handler);
            } catch (CameraAccessException | RuntimeException error) { fail(); }
        });
    }
    private void fail() { if (!closed) { sink.error(); close(); } }
    static byte[] pack(Image image) {
        int width = image.getWidth(), height = image.getHeight();
        int chromaWidth = (width + 1) / 2, chromaHeight = (height + 1) / 2;
        byte[] result = new byte[width * height + 2 * chromaWidth * chromaHeight];
        int out = 0;
        Image.Plane[] planes = image.getPlanes();
        for (int p = 0; p < 3; p++) {
            ByteBuffer buffer = planes[p].getBuffer();
            int start = buffer.position(), rows = p == 0 ? height : chromaHeight, columns = p == 0 ? width : chromaWidth;
            for (int y = 0; y < rows; y++) for (int x = 0; x < columns; x++)
                result[out++] = buffer.get(start + y * planes[p].getRowStride() + x * planes[p].getPixelStride());
        }
        return result;
    }
    @Override public void close() {
        if (closed) return; closed = true;
        handler.post(() -> {
            if (capture != null) { capture.close(); capture = null; }
            if (camera != null) { camera.close(); camera = null; }
            if (reader != null) { reader.close(); reader = null; }
            thread.quitSafely();
        });
    }
}
