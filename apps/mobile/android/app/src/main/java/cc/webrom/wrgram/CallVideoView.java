package cc.webrom.wrgram;

import android.content.Context;
import android.graphics.*;
import android.view.View;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Latest-frame-only I420 renderer; conversion never blocks the UI/native callback. */
final class CallVideoView extends View implements AutoCloseable {
    private final ExecutorService converter = Executors.newSingleThreadExecutor();
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
    private Bitmap bitmap;
    private int rotation;
    private boolean busy, closed;
    CallVideoView(Context context) { super(context); setBackgroundColor(Color.BLACK); }
    synchronized void frame(byte[] bytes, int width, int height, int angle) {
        if (closed || busy || !CallVideoPolicy.valid(width, height, bytes.length)) return;
        busy = true;
        converter.execute(() -> {
            Bitmap next = null;
            try {
                int[] pixels = new int[width * height];
                int uvWidth = (width + 1) / 2, ySize = width * height, uvSize = uvWidth * ((height + 1) / 2);
                for (int y = 0; y < height; y++) for (int x = 0; x < width; x++) {
                    int at = y * width + x, uv = (y / 2) * uvWidth + x / 2;
                    int l = Math.max(0, (bytes[at] & 255) - 16) * 298;
                    int u = (bytes[ySize + uv] & 255) - 128, v = (bytes[ySize + uvSize + uv] & 255) - 128;
                    pixels[at] = Color.rgb(clamp((l + 409*v + 128) >> 8), clamp((l - 100*u - 208*v + 128) >> 8), clamp((l + 516*u + 128) >> 8));
                }
                next = Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888);
                Bitmap ready = next;
                post(() -> {
                    synchronized (this) {
                        if (closed) ready.recycle();
                        else { Bitmap old = bitmap; bitmap = ready; rotation = angle; if (old != null) old.recycle(); invalidate(); }
                        busy = false;
                    }
                });
            } catch (RuntimeException error) {
                if (next != null) next.recycle();
                synchronized (this) { busy = false; }
            }
        });
    }
    private static int clamp(int value) { return Math.max(0, Math.min(255, value)); }
    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (bitmap == null) return;
        int save = canvas.save(); canvas.translate(getWidth()/2f, getHeight()/2f); canvas.rotate(rotation);
        boolean sideways = rotation % 180 != 0;
        float scale = Math.min((sideways ? getHeight() : getWidth())/(float)bitmap.getWidth(), (sideways ? getWidth() : getHeight())/(float)bitmap.getHeight());
        canvas.scale(scale, scale); canvas.drawBitmap(bitmap, -bitmap.getWidth()/2f, -bitmap.getHeight()/2f, paint); canvas.restoreToCount(save);
    }
    @Override public synchronized void close() { closed = true; converter.shutdown(); if (bitmap != null) { bitmap.recycle(); bitmap = null; } }
}
