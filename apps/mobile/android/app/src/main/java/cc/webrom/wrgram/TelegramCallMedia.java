package cc.webrom.wrgram;

import android.content.Context;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import io.github.pytgcalls.ConnectionState;
import io.github.pytgcalls.NTgCalls;
import io.github.pytgcalls.media.AudioDescription;
import io.github.pytgcalls.media.MediaDescription;
import io.github.pytgcalls.media.MediaSource;
import io.github.pytgcalls.media.StreamMode;
import io.github.pytgcalls.media.StreamDevice;
import io.github.pytgcalls.media.VideoDescription;
import io.github.pytgcalls.models.FrameData;
import io.github.pytgcalls.VideoRotation;
import io.github.pytgcalls.p2p.RTCServer;
import org.drinkless.tdlib.TdApi;

/** The media engine runs off the UI thread. TDLib owns the signaling and call keys. */
final class TelegramCallMedia {
    interface Listener {
        void signal(byte[] data);
        void state(ConnectionState state);
        default void video(byte[] i420, int width, int height, int rotation, boolean local) {}
    }

    private final NTgCalls engine = new NTgCalls();
    private final long id;
    private boolean created;
    private final Listener listener;
    private CallCamera camera;
    private Context context;
    private String microphone;
    private boolean videoEnabled;
    private int cameraGeneration;
    private static boolean contextInitialized;

    static synchronized TdApi.CallProtocol protocol(Context context) {
        if (!contextInitialized) {
            try {
                // The bundled WebRTC classes target Java 21. Keep the Android app on its Java 17 toolchain.
                Class.forName("org.webrtc.ContextUtils").getMethod("initialize", Context.class)
                        .invoke(null, context.getApplicationContext());
                contextInitialized = true;
            } catch (ReflectiveOperationException error) {
                throw new IllegalStateException("WebRTC context unavailable", error);
            }
        }
        var nativeProtocol = NTgCalls.getProtocol();
        return new TdApi.CallProtocol(nativeProtocol.udp_p2p, nativeProtocol.udp_reflector,
                nativeProtocol.min_layer, nativeProtocol.max_layer, nativeProtocol.library_versions.toArray(new String[0]));
    }

    TelegramCallMedia(long id, Listener listener) {
        this.id = id;
        this.listener = listener;
        engine.onSignalingData((peer, data) -> { if (peer == id) listener.signal(data); });
        engine.onConnectionChange((peer, connection) -> { if (peer == id) listener.state(connection.state); });
        engine.onFrames((peer, mode, device, frames) -> {
            if (peer != id || mode != StreamMode.PLAYBACK || device != StreamDevice.CAMERA || frames.isEmpty()) return;
            var frame = frames.get(frames.size() - 1);
            if (frame.frame_data == null || frame.data == null) return;
            var info = frame.frame_data;
            if (CallVideoPolicy.valid(info.width, info.height, frame.data.length))
                listener.video(frame.data, info.width, info.height, rotation(info.rotation), false);
        });
    }

    void connect(Context context, TdApi.Call call, TdApi.CallStateReady ready, boolean cameraEnabled) throws Exception {
        this.context = context.getApplicationContext();
        var devices = NTgCalls.getMediaDevices();
        if (devices.microphone.isEmpty() || devices.speaker.isEmpty()) {
            throw new IllegalStateException("Audio devices unavailable");
        }
        engine.createP2pCall(id);
        created = true;
        microphone = devices.microphone.get(0).metadata;
        engine.setStreamSources(id, StreamMode.CAPTURE, audio(microphone));
        // NTgCalls receives call audio on the Microphone track in PLAYBACK mode too.
        engine.setStreamSources(id, StreamMode.PLAYBACK, new MediaDescription(
                new AudioDescription(MediaSource.DEVICE, 48000, 2, devices.speaker.get(0).metadata, true), null,
                new VideoDescription(MediaSource.EXTERNAL, 640, 480, 15, "", true), null));
        engine.skipExchange(id, ready.encryptionKey, call.isOutgoing);
        if (cameraEnabled) camera(true, true);
        engine.connectP2p(id, servers(ready.servers), Arrays.asList(ready.protocol.libraryVersions),
                ready.allowP2p, ready.customParameters == null || ready.customParameters.isEmpty() ? null : ready.customParameters);
    }

    synchronized void camera(boolean enabled, boolean front) {
        if (!created) return;
        int attempt = ++cameraGeneration;
        if (camera != null) { camera.close(); camera = null; }
        videoEnabled = enabled;
        engine.setStreamSources(id, StreamMode.CAPTURE, new MediaDescription(
                new AudioDescription(MediaSource.DEVICE, 48000, 2, microphone, true), null,
                enabled ? new VideoDescription(MediaSource.EXTERNAL, 640, 480, 15, "", true) : null, null));
        if (!enabled) return;
        camera = new CallCamera(context, new CallCamera.Sink() {
            @Override public void frame(byte[] data, int width, int height, int angle) {
                synchronized (TelegramCallMedia.this) {
                    if (!created || !videoEnabled || attempt != cameraGeneration) return;
                    try {
                        var rotation = angle == 90 ? VideoRotation.VIDEO_ROTATION_90 : angle == 180 ? VideoRotation.VIDEO_ROTATION_180 : angle == 270 ? VideoRotation.VIDEO_ROTATION_270 : VideoRotation.VIDEO_ROTATION_0;
                        engine.sendExternalFrame(id, StreamDevice.CAMERA, data, new FrameData(android.os.SystemClock.elapsedRealtimeNanos()/1000, rotation, width, height));
                        listener.video(data, width, height, angle, true);
                    } catch (RuntimeException ignored) { listener.state(ConnectionState.FAILED); }
                }
            }
            @Override public void error() { synchronized (TelegramCallMedia.this) { if (created && attempt == cameraGeneration) listener.state(ConnectionState.FAILED); } }
        });
        camera.open(front);
    }
    private static int rotation(VideoRotation rotation) {
        return rotation == VideoRotation.VIDEO_ROTATION_90 ? 90 : rotation == VideoRotation.VIDEO_ROTATION_180 ? 180 : rotation == VideoRotation.VIDEO_ROTATION_270 ? 270 : 0;
    }

    private static MediaDescription audio(String device) {
        return new MediaDescription(new AudioDescription(MediaSource.DEVICE, 48000, 2, device, true),
                null, null, null);
    }

    private static List<RTCServer> servers(TdApi.CallServer[] source) {
        List<RTCServer> result = new ArrayList<>();
        for (TdApi.CallServer server : source) {
            if (server.type instanceof TdApi.CallServerTypeWebrtc) {
                var webrtc = (TdApi.CallServerTypeWebrtc) server.type;
                result.add(new RTCServer(server.id, server.ipAddress, server.ipv6Address, server.port,
                        webrtc.username, webrtc.password, webrtc.supportsTurn, webrtc.supportsStun, false, null));
            } else if (server.type instanceof TdApi.CallServerTypeTelegramReflector) {
                var relay = (TdApi.CallServerTypeTelegramReflector) server.type;
                result.add(new RTCServer(server.id, server.ipAddress, server.ipv6Address, server.port,
                        null, null, true, false, relay.isTcp, relay.peerTag));
            }
        }
        return result;
    }

    void signal(byte[] data) { engine.sendSignalingData(id, data); }

    void mute(boolean mute) {
        if (mute) engine.mute(id);
        else engine.unmute(id);
    }

    synchronized void close() {
        videoEnabled = false;
        cameraGeneration++;
        if (camera != null) { camera.close(); camera = null; }
        if (created) {
            created = false;
            try { engine.stop(id); } catch (RuntimeException ignored) {}
        }
    }
}
