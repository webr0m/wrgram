package cc.webrom.wrgram;

import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.FrameLayout;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardItem;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import java.util.function.BiConsumer;
import org.json.JSONObject;

/**
 * Las tres superficies de AdMob sobre la interfaz empaquetada: un banner anclado al índice de chats, un
 * intersticial que sólo aparece al volver a primer plano y una toma recompensada que la persona pide.
 * El SDK sólo se inicializa después del consentimiento de Google y sólo dentro de la ventana que
 * {@link AdsPolicy} autoriza; fuera de ella no se carga ni se muestra nada. {@link #privacy} es el vínculo de
 * revocación que Google exige por haber publicado el mensaje con implementación en unidades de anuncios.
 * El público del producto es 17+ ({@link AgePolicy}), así que el formulario se pide sin la marca de público
 * menor de edad: con esa marca Google recorta el inventario a no personalizado para toda la audiencia.
 */
final class AdsSurface {
    private static final long REWARD_LOAD_MS = 20_000L;
    private final ShellActivity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final SharedPreferences prefs;
    private ConsentInformation consent;
    private boolean started, consentChecked, consentReady, admitted, bannerWanted, bannerAttached, bannerLoaded;
    private long launchedAt, lastInterstitialAt, adFreeUntil;
    private AdView banner;
    private InterstitialAd interstitial;
    private RewardedAd rewarded;
    private BiConsumer<JSONObject, String> pendingReward;
    private Runnable rewardExpiry;

    AdsSurface(ShellActivity activity) {
        this.activity = activity;
        this.prefs = activity.getSharedPreferences("ads", 0);
    }

    /** Orden recomendado por Google: actualizar el consentimiento, mostrar el formulario si toca y sólo entonces iniciar el SDK. */
    void start() {
        if (started) return;
        started = true;
        launchedAt = System.currentTimeMillis();
        adFreeUntil = prefs.getLong("adFreeUntil", 0L);
        consent = UserMessagingPlatform.getConsentInformation(activity);
        ConsentRequestParameters parameters = new ConsentRequestParameters.Builder()
            .setAdMobAppId(BuildConfig.ADMOB_APP_ID)
            .setTagForUnderAgeOfConsent(false)
            .build();
        consent.requestConsentInfoUpdate(activity, parameters,
            () -> main.post(this::showConsentForm),
            error -> main.post(this::refresh));
    }

    private void showConsentForm() {
        consentChecked = true;
        UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, dismissed -> main.post(this::refresh));
    }

    /** Se llama tras cada respuesta de consentimiento, también cuando la actualización falló: sin consentimiento válido no hay anuncios. */
    private void refresh() {
        consentReady = consent != null && consent.canRequestAds();
        if (consentReady) MobileAds.initialize(activity, status -> main.post(this::apply));
        else {
            if (banner != null) banner.destroy();
            banner = null;
            interstitial = null;
            rewarded = null;
            apply();
        }
    }

    void pause() {
        admitted = false;
        if (banner != null) banner.pause();
    }

    /**
     * @param admitted la gate regional de edad ya pasó, el candado está abierto y la interfaz cargó
     */
    void resume(boolean admitted) {
        this.admitted = admitted;
        if (!started) { start(); return; }
        if (consentReady && banner != null) banner.resume();
        if (!consentChecked && consent != null) {
            ConsentRequestParameters parameters = new ConsentRequestParameters.Builder()
                .setAdMobAppId(BuildConfig.ADMOB_APP_ID)
                .setTagForUnderAgeOfConsent(false)
                .build();
            consent.requestConsentInfoUpdate(activity, parameters, () -> main.post(this::showConsentForm), error -> main.post(this::refresh));
            return;
        }
        maybeInterstitial();
        apply();
    }

    JSONObject status() throws Exception {
        return new JSONObject()
            .put("configured", true)
            .put("consent", consentReady ? "ready" : consentChecked ? "required" : "pending")
            .put("banner", bannerAttached)
            .put("adFreeUntil", adFreeUntil);
    }

    /**
     * El vínculo de revocación que Google exige desde que el mensaje se publica con implementación en unidades
     * de anuncios: reabre el formulario aunque la persona ya haya respondido. Al cerrarlo se vuelve a consultar
     * `canRequestAds`, que es lo que quita el banner si la respuesta nueva fue negar.
     */
    void privacy(BiConsumer<JSONObject, String> done) {
        if (consent == null || !consentChecked) { done.accept(null, "Todavía no hay un formulario de consentimiento que revocar."); return; }
        try {
            UserMessagingPlatform.showPrivacyOptionsForm(activity, error -> main.post(() -> {
                refresh();
                if (error != null) done.accept(null, "Google no pudo mostrar el formulario de privacidad.");
                else done.accept(safeStatus(), null);
            }));
        } catch (RuntimeException error) {
            done.accept(null, "Google no pudo mostrar el formulario de privacidad.");
        }
    }

    private JSONObject safeStatus() {
        try {
            return status();
        } catch (Exception error) {
            return new JSONObject();
        }
    }

    JSONObject setBanner(boolean wanted) throws Exception {
        bannerWanted = wanted;
        apply();
        return status();
    }

    private void apply() {
        boolean show = AdsPolicy.banner(bannerWanted, consentReady && admitted, System.currentTimeMillis(), adFreeUntil);
        if (show == bannerAttached) return;
        FrameLayout root = activity.adsRoot();
        if (root == null) return;
        if (!show) {
            if (banner != null && banner.getParent() != null) root.removeView(banner);
            bannerAttached = false;
            activity.adsContentInset(0);
            return;
        }
        if (banner == null) {
            banner = new AdView(activity);
            banner.setAdUnitId(BuildConfig.ADMOB_BANNER_UNIT);
            banner.setAdSize(AdSize.BANNER);
            banner.setAdListener(new AdListener() {
                @Override public void onAdLoaded() { bannerLoaded = true; }
                @Override public void onAdFailedToLoad(LoadAdError error) { bannerLoaded = false; }
            });
        }
        if (banner.getParent() == null) {
            FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
            params.bottomMargin = activity.adsNavInset();
            root.addView(banner, params);
        }
        bannerAttached = true;
        activity.adsContentInset(activity.adsDp(AdsPolicy.BANNER_HEIGHT_DP) + activity.adsNavInset());
        banner.resume();
        if (!bannerLoaded && !banner.isLoading()) banner.loadAd(new AdRequest.Builder().build());
    }

    private void maybeInterstitial() {
        long now = System.currentTimeMillis();
        if (!AdsPolicy.interstitial(consentReady && admitted, now, launchedAt, lastInterstitialAt, adFreeUntil)) return;
        if (interstitial == null) { loadInterstitial(); return; }
        InterstitialAd ready = interstitial;
        interstitial = null;
        lastInterstitialAt = now; // El fallo también gasta la pausa: dos anuncios seguidos no son un arranque accidentado.
        ready.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() { main.post(() -> { interstitial = null; loadInterstitial(); }); }
            @Override public void onAdFailedToShowFullScreenContent(AdError error) { main.post(() -> { interstitial = null; loadInterstitial(); }); }
        });
        try { ready.show(activity); } catch (Exception ignored) { apply(); }
    }

    private void loadInterstitial() {
        if (!consentReady || interstitial != null) return;
        InterstitialAd.load(activity, BuildConfig.ADMOB_INTERSTITIAL_UNIT, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(InterstitialAd value) { interstitial = value; }
            @Override public void onAdFailedToLoad(LoadAdError error) { interstitial = null; }
        });
    }

    /** La respuesta del puente vive hasta que la persona cierra la toma o expira la espera de carga. */
    void reward(BiConsumer<JSONObject, String> done) {
        if (!consentReady || !admitted) { finish(done, null, "WRGram todavía no puede mostrar anuncios en este dispositivo."); return; }
        if (pendingReward != null) { finish(done, null, "Ya hay un anuncio abierto. Espera a que termine."); return; }
        pendingReward = done;
        rewardExpiry = () -> { if (pendingReward == done) { pendingReward = null; finish(done, null, "El anuncio no está disponible ahora mismo. Inténtalo más tarde."); } };
        main.postDelayed(rewardExpiry, REWARD_LOAD_MS);
        if (rewarded != null) { showRewarded(rewarded); return; }
        loadRewarded();
    }

    private void loadRewarded() {
        RewardedAd.load(activity, BuildConfig.ADMOB_REWARDED_UNIT, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd value) {
                rewarded = value;
                if (pendingReward != null) showRewarded(value);
            }
            @Override public void onAdFailedToLoad(LoadAdError error) {
                rewarded = null;
                if (pendingReward != null) {
                    BiConsumer<JSONObject, String> sink = pendingReward;
                    pendingReward = null;
                    finish(sink, null, "El anuncio no está disponible ahora mismo. Inténtalo más tarde.");
                }
            }
        });
    }

    private void showRewarded(RewardedAd ad) {
        if (rewardExpiry != null) main.removeCallbacks(rewardExpiry);
        rewarded = null;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() {
                BiConsumer<JSONObject, String> sink = pendingReward;
                pendingReward = null;
                if (rewardExpiry != null) main.removeCallbacks(rewardExpiry);
                loadRewarded();
                if (sink != null) sink.accept(statusOf(false, "closed"), null);
                apply();
            }
            @Override public void onAdFailedToShowFullScreenContent(AdError error) {
                BiConsumer<JSONObject, String> sink = pendingReward;
                pendingReward = null;
                if (rewardExpiry != null) main.removeCallbacks(rewardExpiry);
                loadRewarded();
                if (sink != null) finish(sink, null, "El anuncio no pudo mostrarse. No se concedió ningún premio.");
            }
        });
        try {
            ad.show(activity, (RewardItem reward) -> {
                BiConsumer<JSONObject, String> sink = pendingReward;
                pendingReward = null;
                adFreeUntil = AdsPolicy.rewardUntil(System.currentTimeMillis(), reward.getAmount() > 0);
                if (adFreeUntil > 0) prefs.edit().putLong("adFreeUntil", adFreeUntil).apply();
                apply();
                if (sink != null) sink.accept(statusOf(true, "earned"), null);
            });
        } catch (Exception error) {
            BiConsumer<JSONObject, String> sink = pendingReward;
            pendingReward = null;
            finish(sink, null, "El anuncio no pudo mostrarse. No se concedió ningún premio.");
        }
    }

    /** El `JSONObject` de org.json lanza comprobado: dentro de un listener del SDK no hay quien lo propague. */
    private JSONObject statusOf(boolean earned, String reason) {
        try {
            return new JSONObject().put("earned", earned).put("reason", reason).put("adFreeUntil", adFreeUntil);
        } catch (Exception error) {
            return new JSONObject();
        }
    }

    private void finish(BiConsumer<JSONObject, String> sink, JSONObject value, String error) {
        if (rewardExpiry != null) main.removeCallbacks(rewardExpiry);
        if (sink != null) sink.accept(value, error);
    }

    void destroy() {
        pendingReward = null;
        if (rewardExpiry != null) main.removeCallbacks(rewardExpiry);
        if (banner != null) {
            if (banner.getParent() != null) activity.adsRoot().removeView(banner);
            banner.destroy();
            banner = null;
        }
        bannerAttached = false;
        bannerLoaded = false;
        interstitial = null;
        rewarded = null;
    }
}
