package cc.webrom.wrgram;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;
import io.github.pytgcalls.ConnectionState;
import org.drinkless.tdlib.TdApi;

import java.util.ArrayDeque;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Owns at most one private voice/video call for the current Telegram account. */
final class TelegramCalls {
    private static final String RING_CHANNEL = "telegram_voice_incoming";
    private static final int RING_NOTIFICATION = 7140;
    private final WrgramApplication app;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService mediaThread = Executors.newSingleThreadExecutor();
    private final Set<Runnable> observers = new LinkedHashSet<>();
    private final ArrayDeque<byte[]> queuedSignals = new ArrayDeque<>();
    private TelegramCallMedia media;
    private TdSession session;
    private TdApi.Call call;
    private int callId;
    private long peer;
    private long connectedAt;
    private volatile int generation;
    private boolean accepted, serviceReady, mediaStarted, mediaReady, muted, speaker, isVideo;
    private boolean incomingPresented;
    private volatile boolean cameraEnabled;
    private boolean frontCamera = true, changingCamera;
    interface VideoObserver { void frame(byte[] data, int width, int height, int rotation, boolean local); }
    private volatile VideoObserver videoObserver;
    void videoObserver(VideoObserver observer) { videoObserver = observer; }
    boolean video() { return isVideo; }
    boolean cameraEnabled() { return cameraEnabled; }
    boolean changingCamera() { return changingCamera; }
    boolean cameraServiceNeeded() { return cameraEnabled && mayUseCamera(); }
    private String status = "";
    private final Runnable timedOut = () -> {
        if (session != null && connectedAt == 0) end(true, "Telegram no completó la llamada.");
    };

    TelegramCalls(WrgramApplication app) { this.app = app; }
    boolean active() { return session != null; }
    boolean ringing() { return call != null && !call.isOutgoing && !accepted && call.state instanceof TdApi.CallStatePending; }
    boolean connected() { return connectedAt > 0; }
    boolean claimIncomingScreen() {
        if (!ringing() || incomingPresented) return false;
        incomingPresented = true;
        return true;
    }
    boolean muted() { return muted; }
    private boolean muteChanging;
    boolean changingMute() { return muteChanging; }
    boolean audioReady() { return active() && serviceReady; }
    long connectedAt() { return connectedAt; }
    boolean selectAudioRoute(int id) {
        if(!audioReady()||!CallAudioRoutes.select(app,id))return false;
        speaker=CallAudioRoutes.selected(app).equals("Altavoz");updateUi(status);return true;
    }
    boolean speaker() { return speaker; }
    long peer() { return peer; }
    String status() { return status; }
    String fingerprint() {
        return call != null && call.state instanceof TdApi.CallStateReady ready && ready.emojis != null
                ? String.join(" ", ready.emojis) : "";
    }
    String name() {
        TdApi.User user = session == null ? null : session.user(peer);
        String name = PersonName.of(user); return name == null ? "Telegram" : name;
    }
    void addObserver(Runnable observer) { observers.add(observer); }
    void removeObserver(Runnable observer) { observers.remove(observer); }
    private void updateUi(String text) {
        status = text;
        for (Runnable observer : observers.toArray(new Runnable[0])) observer.run();
    }

    void start(long userId, boolean isVideo) {
        if (active() || !mayUseMicrophone() || (isVideo && !mayUseCamera()) || !app.telegram().ready()) return;
        TdSession owner = app.telegram();
        session = owner;
        peer = userId;
        accepted = true;
        this.isVideo = isVideo;
        cameraEnabled = isVideo;
        int attempt = ++generation;
        updateUi("Comprobando si el contacto admite llamadas…");
        main.postDelayed(timedOut, 45000);
        owner.perform(new TdApi.GetUserFullInfo(userId), info -> {
            if (attempt != generation) return;
            if (!info.canBeCalled) { end(false, "Este contacto no está disponible para llamadas."); return; }
            TdApi.CallProtocol protocol = protocol();
            if (protocol == null || !startAudioService()) return;
            updateUi(isVideo?"Iniciando videollamada…":"Llamando…");
            owner.perform(new TdApi.CreateCall(userId, protocol, isVideo), result -> {
                if (attempt != generation) {
                    discard(owner, result.id, false, 0, isVideo);
                    return;
                }
                callId = result.id;
            }, error -> { if (attempt == generation) end(false, error); });
        }, error -> { if (attempt == generation) end(false, error); });
    }

    void accept() { accept(false); }
    void accept(boolean video) {
        if (!ringing() || !mayUseMicrophone() || (video && !mayUseCamera())) return;
        cameraEnabled = video;
        TdApi.CallProtocol protocol = protocol();
        if (protocol == null || !startAudioService()) return;
        accepted = true;
        cancelRing();
        int attempt = generation;
        updateUi("Conectando…");
        session.perform(new TdApi.AcceptCall(callId, protocol), ignored -> {},
                error -> { if (attempt == generation) end(true, error); });
    }

    private TdApi.CallProtocol protocol() {
        try { return TelegramCallMedia.protocol(app); }
        catch (RuntimeException | LinkageError error) {
            end(true, "No se pudo cargar el motor de llamadas.");
            return null;
        }
    }

    private boolean mayUseMicrophone() {
        return app.ageAccess().allowed() && (!AppLock.enabled(app) || AppLock.isUnlocked())
                && ContextCompat.checkSelfPermission(app, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }
    private boolean mayUseCamera() {
        return mayUseMicrophone() && ContextCompat.checkSelfPermission(app, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean startAudioService() {
        try {
            ContextCompat.startForegroundService(app, new Intent(app, CallAudioService.class));
            return true;
        } catch (RuntimeException error) {
            end(true, "Android no permitió iniciar el audio de la llamada.");
            return false;
        }
    }
    // The service is already foreground: startService only asks it to recompute its declared
    // types. Unlike startForegroundService, it is allowed while the Activity is stopping.
    private void refreshAudioService() {
        try { app.startService(new Intent(app, CallAudioService.class)); } catch (RuntimeException ignored) {}
    }

    void serviceStarted() {
        if (!active()) { app.stopService(new Intent(app, CallAudioService.class)); return; }
        serviceReady = true;
        connectIfReady();
    }
    void serviceStopped() {
        if (active() && serviceReady) end(true, "Android detuvo el audio de la llamada.");
    }

    void changed(TdSession owner, TdApi.Call update) {
        if (owner != app.telegram()) return;
        if (!active()) {
            if (update.isOutgoing || !(update.state instanceof TdApi.CallStatePending)) return;
            generation++;
            session = owner;
            peer = update.userId;
            callId = update.id;
            call = update;
            isVideo = update.isVideo;
            showRing();
            updateUi(isVideo ? "Videollamada entrante · tu cámara está apagada" : "Llamada de voz entrante");
            main.postDelayed(timedOut, 60000);
            return;
        }
        if (session != owner) return;
        if (callId != 0 ? update.id != callId : !update.isOutgoing || update.userId != peer) {
            // While our outgoing call is being created, Telegram may deliver a second incoming call.
            // It cannot share this client, so reject it instead of leaving the other side ringing.
            if (update.id != 0 && !update.isOutgoing && update.state instanceof TdApi.CallStatePending) discard(owner, update.id, false, 0, update.isVideo);
            return;
        }
        call = update;
        callId = update.id;
        if (update.state instanceof TdApi.CallStateDiscarded) end(false, "Llamada finalizada");
        else if (update.state instanceof TdApi.CallStateError) end(false, "Telegram terminó la llamada con un error.");
        else if (update.state instanceof TdApi.CallStateReady) {
            updateUi(connected() ? "En llamada" : "Conectando medios…");
            connectIfReady();
        } else if (update.isOutgoing && update.state instanceof TdApi.CallStatePending pending) {
            updateUi(pending.isReceived ? "Sonando…" : "Llamando…");
        }
    }

    private void connectIfReady() {
        if (!accepted || !serviceReady || mediaStarted || call == null || !(call.state instanceof TdApi.CallStateReady ready)) return;
        mediaStarted = true;
        TdApi.Call current = call;
        TdSession owner = session;
        int attempt = generation;
        mediaThread.execute(() -> {
            try {
                if (attempt != generation) return;
                TelegramCallMedia next = new TelegramCallMedia(current.id, new TelegramCallMedia.Listener() {
                    @Override public void signal(byte[] data) { main.post(() -> {
                        if (attempt == generation) owner.perform(new TdApi.SendCallSignalingData(current.id, data), ignored -> {}, error -> {});
                    }); }
                    @Override public void state(ConnectionState state) { main.post(() -> mediaState(attempt, state)); }
                    @Override public void video(byte[] data, int width, int height, int rotation, boolean local) {
                        VideoObserver observer = videoObserver;
                        if (attempt == generation && observer != null) observer.frame(data, width, height, rotation, local);
                    }
                });
                media = next;
                if (cameraEnabled && !mayUseCamera()) {
                    cameraEnabled = false;
                    main.post(() -> { if (attempt == generation) updateUi(status); });
                }
                next.connect(app, current, ready, cameraEnabled && mayUseCamera());
                if (attempt != generation) { next.close(); return; }
                main.post(() -> {
                    if (attempt != generation) return;
                    mediaReady = true;
                    if(muted)mediaThread.execute(()->{if(attempt==generation&&media!=null)try{media.mute(true);}catch(RuntimeException ignored){}});
                    while (!queuedSignals.isEmpty()) deliver(queuedSignals.removeFirst());
                });
            } catch (Exception | LinkageError error) {
                main.post(() -> { if (attempt == generation) end(true, "No se pudieron conectar el audio y el vídeo."); });
            }
        });
    }

    private void mediaState(int attempt, ConnectionState state) {
        if (attempt != generation) return;
        if (state == ConnectionState.CONNECTED) {
            if (connectedAt == 0) connectedAt = SystemClock.elapsedRealtime();
            main.removeCallbacks(timedOut);
            updateUi("En llamada");
        } else if (state == ConnectionState.CONNECTING && connected()) {
            updateUi("Reconectando audio…");
        } else if (state == ConnectionState.FAILED || state == ConnectionState.TIMEOUT || state == ConnectionState.CLOSED) {
            end(true, true, "Se interrumpió la conexión de la llamada.");
        }
    }

    void signal(TdSession owner, TdApi.UpdateNewCallSignalingData data) {
        if (session != owner || data.callId != callId || data.data == null || data.data.length > 65536) return;
        if (mediaReady) deliver(data.data);
        else if (queuedSignals.size() < 64) queuedSignals.addLast(data.data);
    }
    private void deliver(byte[] bytes) {
        int attempt = generation;
        mediaThread.execute(() -> {
            if (attempt == generation && media != null) try { media.signal(bytes); } catch (RuntimeException ignored) {}
        });
    }

    void camera(boolean enabled, boolean flip) {
        if (!active() || changingCamera || (enabled && !mayUseCamera())) return;
        boolean prior = cameraEnabled;
        cameraEnabled = enabled;
        if (flip) frontCamera = !frontCamera;
        if (enabled) isVideo = true;
        // Add/remove the camera foreground-service type while the Activity is visible. If the
        // service is already running, refresh it instead of starting a second foreground service.
        if (serviceReady) refreshAudioService();
        else if (!startAudioService()) return;
        if (!mediaReady) { updateUi(status); return; }
        int attempt = generation;
        changingCamera = true; updateUi(status);
        boolean front = frontCamera;
        mediaThread.execute(() -> {
            try {
                if (attempt != generation || media == null) return;
                // A quick toggle or leaving the Activity may have changed the desired state while
                // this task waited in the media thread. Never enable a camera after backgrounding.
                if (cameraEnabled != enabled) { main.post(() -> { if (attempt == generation) { changingCamera = false; updateUi(status); } }); return; }
                media.camera(enabled, front);
                main.post(() -> { if (attempt == generation) { changingCamera = false; updateUi(status); } });
            } catch (RuntimeException error) { main.post(() -> { if (attempt == generation) { changingCamera = false; cameraEnabled = prior; end(true, "No se pudo cambiar la cámara."); } }); }
        });
    }
    /** Releases capture as soon as the call screen stops, before Android can background us. */
    void cameraInBackground() {
        if (!active() || !cameraEnabled) return;
        cameraEnabled = false;
        changingCamera = false;
        refreshAudioService(); // downgrade the foreground-service type without a new start
        updateUi(status);
        // connect() can already be running on the media thread. Queue the stop behind it even
        // before its "ready" callback reaches the main thread.
        if (!mediaStarted) return;
        int attempt = generation;
        mediaThread.execute(() -> {
            try { if (attempt == generation && media != null) media.camera(false, frontCamera); } catch (RuntimeException ignored) {}
        });
    }

    void toggleMute() {
        if (!active() || muteChanging) return;
        boolean next = !muted;
        if(!mediaReady){muted=next;updateUi(status);return;}
        int attempt = generation;
        muteChanging=true;updateUi(status);
        mediaThread.execute(() -> {
            try {
                if (attempt!=generation||media == null) return;
                media.mute(next);
                main.post(() -> { if (attempt == generation) { muted = next; muteChanging=false; updateUi(status); } });
            } catch (RuntimeException ignored) { main.post(()->{if(attempt==generation){muteChanging=false;updateUi(status);}}); }
        });
    }
    void toggleSpeaker() {
        if (serviceReady && CallAudioService.route(app, !speaker)) {
            speaker = !speaker;
            updateUi(status);
        }
    }

    void hangUp() { if (active()) end(true, "Llamada finalizada"); }
    void accountChanged() { if (active()) end(true, "Llamada finalizada"); }
    void sessionEnded(TdSession owner) { if (session == owner) end(false, "La sesión de Telegram se cerró."); }
    void audioUnavailable() { if (active()) end(true, "Android no permitió iniciar el audio de la llamada."); }

    private void end(boolean sendDiscard, String reason) {
        end(sendDiscard, false, reason);
    }
    private void end(boolean sendDiscard, boolean disconnected, String reason) {
        TdSession owner = session;
        int id = callId;
        boolean video = isVideo;
        int duration = connectedAt == 0 ? 0 : (int)((SystemClock.elapsedRealtime() - connectedAt) / 1000);
        generation++;
        main.removeCallbacks(timedOut);
        session = null;
        peer = 0;
        callId = 0;
        call = null;
        connectedAt = 0;
        accepted = serviceReady = mediaStarted = mediaReady = muted = muteChanging = speaker = incomingPresented = isVideo = false;
        cameraEnabled = changingCamera = false; frontCamera = true;
        queuedSignals.clear();
        cancelRing();
        mediaThread.execute(() -> { if (media != null) { media.close(); media = null; } });
        app.stopService(new Intent(app, CallAudioService.class));
        if (sendDiscard && owner != null && id > 0) discard(owner, id, disconnected, duration, video);
        updateUi(reason);
    }

    static TdApi.DiscardCall discardRequest(int id, boolean disconnected, int duration, boolean video) {
        return new TdApi.DiscardCall(id, disconnected, "", duration, video, 0);
    }
    private static void discard(TdSession owner, int id, boolean disconnected, int duration, boolean video) {
        owner.perform(discardRequest(id, disconnected, duration, video), ignored -> {}, error -> {});
    }
    private void showRing() {
        if (!PushNotifications.permitted(app)) return;
        NotificationManager manager = app.getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(RING_CHANNEL, "Llamadas entrantes", NotificationManager.IMPORTANCE_HIGH);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
        PendingIntent open = PendingIntent.getActivity(app, 7140, new Intent(app, CallActivity.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification notification = new Notification.Builder(app, RING_CHANNEL).setSmallIcon(R.drawable.brand_foreground)
                .setContentTitle("Llamada de Telegram").setContentText("Toca para responder en WRGram")
                .setCategory(Notification.CATEGORY_CALL).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(open).setTimeoutAfter(60000).build();
        manager.notify(RING_NOTIFICATION, notification);
    }
    private void cancelRing() {
        NotificationManager manager = app.getSystemService(NotificationManager.class);
        if (manager != null) manager.cancel(RING_NOTIFICATION);
    }
}
