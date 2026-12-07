package cc.webrom.wrgram;

/** Bounds apply before allocating/converting untrusted remote video frames. */
final class CallVideoPolicy {
    static final int WIDTH = 640, HEIGHT = 480, FPS = 15;
    static boolean valid(int width, int height, int length) {
        return width > 0 && height > 0 && width <= 1920 && height <= 1080
                && length == (long)width * height + 2L * ((width + 1) / 2) * ((height + 1) / 2);
    }
    private CallVideoPolicy() {}
}
