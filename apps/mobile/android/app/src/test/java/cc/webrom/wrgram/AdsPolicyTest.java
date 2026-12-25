package cc.webrom.wrgram;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AdsPolicyTest {
    private static final long NOW = 1_700_000_000_000L;

    @Test public void bannerNeedsTheInterfaceAndConsentAndNoRewardWindow() {
        assertTrue(AdsPolicy.banner(true, true, NOW, 0L));
        assertFalse("Sin consentimiento de Google no se pide ningún anuncio.", AdsPolicy.banner(true, false, NOW, 0L));
        assertFalse("La persona apagó el banner en Ajustes.", AdsPolicy.banner(false, true, NOW, 0L));
        assertFalse("La ventana premiada suspende el banner.", AdsPolicy.banner(true, true, NOW, NOW + 60_000L));
        assertTrue("Cumplida la pausa, el banner vuelve solo.", AdsPolicy.banner(true, true, NOW + 60_000L, NOW + 60_000L));
    }

    @Test public void interstitialWaitsOutTheStartupAndTheGap() {
        assertFalse(AdsPolicy.interstitial(false, NOW, NOW - 600_000L, 0L, 0L));
        assertFalse("El arranque no se interrumpe con un anuncio a página completa.",
                AdsPolicy.interstitial(true, NOW, NOW - AdsPolicy.STARTUP_HOLD_MS + 1L, 0L, 0L));
        assertTrue(AdsPolicy.interstitial(true, NOW, NOW - AdsPolicy.STARTUP_HOLD_MS, 0L, 0L));
        assertFalse("Dos intersticiales seguidos son un arranque accidentado.",
                AdsPolicy.interstitial(true, NOW, NOW - 600_000L, NOW - AdsPolicy.INTERSTITIAL_GAP_MS + 1_000L, 0L));
        assertTrue(AdsPolicy.interstitial(true, NOW, NOW - 600_000L, NOW - AdsPolicy.INTERSTITIAL_GAP_MS, 0L));
        assertFalse("La pausa premiada también cubre el intersticial.",
                AdsPolicy.interstitial(true, NOW, NOW - 600_000L, NOW - 600_000L, NOW + 1L));
    }

    @Test public void onlyACompletedAdOpensTheRewardWindow() {
        assertEquals(NOW + AdsPolicy.AD_FREE_WINDOW_MS, AdsPolicy.rewardUntil(NOW, true));
        assertEquals("El anuncio cerrado sin premio no concede nada.", 0L, AdsPolicy.rewardUntil(NOW, false));
        assertEquals("Media hora justa.", 30L * 60_000L, AdsPolicy.AD_FREE_WINDOW_MS);
    }
}
