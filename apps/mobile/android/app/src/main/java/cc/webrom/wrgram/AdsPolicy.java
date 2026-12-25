package cc.webrom.wrgram;

/**
 * Ventanas de tiempo de las tres superficies de anuncio. Sin tipos de Android: lo que decide si un anuncio
 * sale o no tiene que poder comprobarse en una prueba de JVM, no sólo en un dispositivo.
 */
final class AdsPolicy {
    static final long AD_FREE_WINDOW_MS = 30 * 60_000L;
    static final long INTERSTITIAL_GAP_MS = 3 * 60_000L;
    static final long STARTUP_HOLD_MS = 45_000L;
    static final int BANNER_HEIGHT_DP = 50;

    private AdsPolicy() {}

    /** El banner existe mientras la interfaz lo pide, hay consentimiento válido y no corre la ventana premiada. */
    static boolean banner(boolean wanted, boolean consentReady, long now, long adFreeUntil) {
        return wanted && consentReady && now >= adFreeUntil;
    }

    /**
     * Un intersticial a página completa necesita consentimiento, haber dejado atrás el arranque y una pausa
     * real desde el anterior. La ventana premiada lo suspende igual que al banner.
     */
    static boolean interstitial(boolean consentReady, long now, long launchedAt, long lastShownAt, long adFreeUntil) {
        if (!consentReady) return false;
        if (now < adFreeUntil) return false;
        if (now - launchedAt < STARTUP_HOLD_MS) return false;
        return now - lastShownAt >= INTERSTITIAL_GAP_MS;
    }

    /** El premio sólo abre la ventana cuando la persona terminó la toma; sin premio no hay nada que guardar. */
    static long rewardUntil(long dismissedAt, boolean earned) {
        return earned ? dismissedAt + AD_FREE_WINDOW_MS : 0L;
    }
}
