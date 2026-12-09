package cc.webrom.wrgram;

import java.util.concurrent.Executor;

/** Session-local, memory-only QR cache. Old encodings cannot replace a newer login. */
final class AsyncQrImage {
    interface Encoder { String encode(String value) throws Exception; }
    private String key;
    private String image = "";
    private long generation;

    synchronized void clear() {
        generation++;
        key = null;
        image = "";
    }

    synchronized String image(String value, Executor worker, Executor ui, Encoder encoder, Runnable changed) {
        if (value == null || !value.startsWith("tg://login?") || value.length() > 2048) {
            clear();
            return "";
        }
        if (value.equals(key)) return image;
        key = value;
        image = "";
        long request = ++generation;
        worker.execute(() -> {
            String encoded;
            try { encoded = encoder.encode(value); } catch (Exception ignored) { encoded = ""; }
            final String result = encoded;
            ui.execute(() -> {
                synchronized (AsyncQrImage.this) {
                    if (request != generation || !value.equals(key)) return;
                    image = result;
                }
                changed.run();
            });
        });
        return image;
    }
}
