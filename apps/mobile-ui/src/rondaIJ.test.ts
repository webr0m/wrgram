import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { recorte } from './agujas';

/**
 * Ronda IJ: AdMob en producción, con su consentimiento por delante.
 *
 * **Qué se añadió.** Tres superficies de Google sobre la interfaz empaquetada: un banner anclado al índice de
 * chats, un intersticial que sólo aparece al volver a primer plano y una toma recompensada que la persona pide
 * desde Ajustes para ganarse media hora sin anuncios. El App ID y los tres IDs de unidad son `ca-app-pub-…` de
 * producción, no los de prueba de Google: son valores públicos de cliente que viajan dentro del APK, y por eso
 * viven en `build.gradle` junto al marcador del manifest en lugar de esconderse en un secreto.
 *
 * **Qué no se puede saltar.** Nada de anuncios antes de que Google confirme el consentimiento (`canRequestAds`)
 * y de que la persona pase el portón regional de edad: las tres superficies se deciden con esa bandera dentro de
 * `AdsSurface`, y `MobileAds.initialize` no se llama ni una vez fuera de ella. El público del producto es 17+
 * (`AgePolicy`), así que el formulario se pide sin la marca de menor de edad. Y los patrocinados de Telegram siguen donde
 * estaban: `sponsored.*` no se tocó, que es lo que exige la sección 3.3 de las condiciones de Telegram, mientras la
 * 3.2 obliga a declarar la monetización en la ficha de la tienda —eso va en `docs/play-data-safety.md`.
 *
 * **Dónde cae cada nombre.** `ads.status`, `ads.banner` y `ads.rewarded` son del aparato, no del gateway: entran
 * en `HOST_ONLY_METHODS` y se responden con `null` en la web, la familia que `rpc.ts` ya documentaba para las
 * preferencias de Android. El interruptor, en cambio, sí es una preferencia más del `WebView` y viaja por
 * `appearance`, que es donde la casa guarda las otras (`compact`, `typing`, `enter`, `auto`).
 */

const raiz = resolve(import.meta.dirname, '../../..');
const texto = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

const politica = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/BridgePolicy.java');
const puente = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const actividad = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/ShellActivity.java');
const superficie = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/AdsSurface.java');
const ventanas = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/AdsPolicy.java');
const instantanea = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const gradle = texto('apps/mobile/android/app/build.gradle');
const manifest = texto('apps/mobile/android/app/src/main/AndroidManifest.xml');
const despacho = texto('apps/api/src/telegram/rpc.ts');
const puenteUi = texto('apps/mobile-ui/src/bridge.ts');
const transporte = texto('apps/mobile-ui/src/ads.ts');
const pantalla = texto('apps/mobile-ui/src/App.tsx');
const ajustes = texto('apps/mobile-ui/src/SettingsPage.tsx');
const funda = texto('apps/mobile-ui/src/AndroidShell.tsx');
const contrato = texto('apps/mobile-ui/src/contract.ts');
const nombres = [...politica.matchAll(/"([a-z][a-zA-Z.]+)"/g)].map(match => match[1]).filter(name => name !== 'method');
const caso = (nombre: string) => puente.includes(`case "${nombre}"`);

describe('ronda IJ · el censo del puente con las tres superficies', () => {
  it('los tres nombres están declarados, despachados y contados', () => {
    for (const nombre of ['ads.status', 'ads.banner', 'ads.rewarded', 'ads.privacy']) {
      expect(nombres.includes(nombre), nombre).toBe(true);
      expect(caso(nombre), `${nombre} sin brazo`).toBe(true);
    }
    expect(new Set(nombres).size, 'nombres de `BridgePolicy.java`').toBe(411);
  });

  it('el interruptor exige un booleano de verdad, no un string que se vuelve cierto', () => {
    expect(politica).toContain('static boolean flag(JSONObject params,String key){Object value=params.opt(key);if(!(value instanceof Boolean))throw new IllegalArgumentException("Invalid flag");return (Boolean)value;}');
    expect(puente).toContain('BridgePolicy.flag(p,"visible")');
  });

  it('el envoltorio sigue sin admitir funciones arbitrarias del TDLib', () => {
    expect(veces(politica, 'static void envelope(JSONObject value){if(value.length()!=3')).toBe(1);
    expect(politica).not.toContain('"tdlib.');
    expect(politica).not.toContain('"exec');
  });
});

describe('ronda IJ · las ventanillas de Google, declaradas donde se leen', () => {
  const editor = /def admob = \[([\s\S]*?)\]/.exec(gradle)?.[1] ?? '';
  const ids = [...editor.matchAll(/'ca-app-pub-[0-9]+[~/][0-9]+'/g)].map(match => match[0].slice(1, -1));

  it('un publicador y cuatro identificadores de producción', () => {
    expect(ids.length).toBe(4);
    const publicador = new Set(ids.map(id => /^ca-app-pub-(\d+)/.exec(id)?.[1]));
    expect(publicador.size, 'las cuatro unidades son del mismo publicador').toBe(1);
    expect([...publicador][0]).toBe('8258058186888619');
    expect(ids.filter(id => id.includes('~')).length, 'uno y sólo uno es el App ID').toBe(1);
    for (const id of ids) expect(id, 'nada de unidades de prueba de Google').not.toMatch(/test/i);
  });

  it('el manifest pide el identificador de publicidad y lee el App ID del marcador', () => {
    expect(manifest).toContain('android:name="com.google.android.gms.permission.AD_ID"');
    expect(manifest).toContain('android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${admobAppId}"');
    expect(gradle).toContain('manifestPlaceholders = [admobAppId: admob.appId]');
  });

  it('el SDK y el UMP viajan como dependencias normales y los cuatro valores como constantes', () => {
    expect(gradle).toContain("implementation 'com.google.android.gms:play-services-ads:25.6.0'");
    expect(gradle).toContain("implementation 'com.google.android.ump:user-messaging-platform:4.0.0'");
    for (const campo of ['ADMOB_APP_ID', 'ADMOB_BANNER_UNIT', 'ADMOB_INTERSTITIAL_UNIT', 'ADMOB_REWARDED_UNIT']) {
      expect(veces(gradle, `buildConfigField 'String', '${campo}'`), campo).toBe(1);
    }
  });

  it('el escáner de secretos no tiene nada que morder aquí', () => {
    expect(editor).not.toMatch(/api[_-]?hash|token|secret|password/i);
    expect(gradle).toContain('AdMob identifiers are public client values, not credentials');
  });
});

describe('ronda IJ · nada de anuncios sin consentimiento ni puerta de edad', () => {
  it('el SDK sólo se inicializa cuando Google dice que se pueden pedir anuncios', () => {
    expect(superficie).toContain('consentReady = consent != null && consent.canRequestAds();');
    expect(superficie).toContain('if (consentReady) MobileAds.initialize(activity, status -> main.post(this::apply));');
    expect(veces(superficie, 'MobileAds.initialize'), 'una sola inicialización').toBe(1);
  });

  it('el formulario de consentimiento se pide antes que nada y la app se declara 17+, no público menor', () => {
    expect(veces(superficie, '.setTagForUnderAgeOfConsent(false)')).toBe(2);
    expect(veces(superficie, '.setTagForUnderAgeOfConsent(true)'), 'ninguna de las dos llamadas vuelve a marcarse menor').toBe(0);
    expect(veces(superficie, '.setAdMobAppId(BuildConfig.ADMOB_APP_ID)')).toBe(2);
    expect(superficie).toContain('UserMessagingPlatform.loadAndShowConsentFormIfRequired');
  });

  it('las tres superficies piden consentimiento y admisión antes de aparecer', () => {
    expect(superficie).toContain('AdsPolicy.banner(bannerWanted, consentReady && admitted, System.currentTimeMillis(), adFreeUntil)');
    expect(superficie).toContain('AdsPolicy.interstitial(consentReady && admitted, now, launchedAt, lastInterstitialAt, adFreeUntil)');
    expect(superficie).toContain('if (!consentReady || !admitted) { finish(done, null,');
    expect(superficie).toContain('if (!consentReady || interstitial != null) return;');
  });

  it('la admisión llega desde el portón regional, el candado y la interfaz cargada', () => {
    expect(actividad).toContain('ads.resume(uiReady&&AppLock.isUnlocked()&&((WrgramApplication)getApplication()).ageAccess().allowed());');
    expect(actividad).toContain('if(ads!=null)ads.pause();');
    expect(actividad).toContain('if(ads!=null)ads.destroy();');
    expect(actividad).toContain('ads = new AdsSurface(this);');
    expect(actividad).toContain('ads.start();');
  });

  it('el premio sólo se guarda cuando la toma terminó y la pausa se apaga con el anuncio', () => {
    expect(superficie).toContain('adFreeUntil = AdsPolicy.rewardUntil(System.currentTimeMillis(), reward.getAmount() > 0);');
    expect(superficie).toContain('prefs.edit().putLong("adFreeUntil", adFreeUntil).apply();');
    expect(superficie).toContain('adFreeUntil = prefs.getLong("adFreeUntil", 0L);');
    expect(superficie).toContain('sink.accept(statusOf(false, "closed"), null);');
  });
});

describe('ronda IJ · las ventanas se deciden en una clase que prueba la JVM', () => {
  it('treinta minutos de premio, tres de pausa y cuarenta y cinco segundos de arranque', () => {
    expect(ventanas).toContain('static final long AD_FREE_WINDOW_MS = 30 * 60_000L;');
    expect(ventanas).toContain('static final long INTERSTITIAL_GAP_MS = 3 * 60_000L;');
    expect(ventanas).toContain('static final long STARTUP_HOLD_MS = 45_000L;');
    expect(ventanas).toContain('static final int BANNER_HEIGHT_DP = 50;');
    expect(ventanas).not.toContain('android.');
  });

  it('el intersticial gasta la pausa aunque luego falle el despliegue', () => {
    expect(superficie).toContain('lastInterstitialAt = now; // El fallo también gasta la pausa');
  });

  it('hay prueba de JVM para las tres reglas', () => {
    const prueba = texto('apps/mobile/android/app/src/test/java/cc/webrom/wrgram/AdsPolicyTest.java');
    for (const metodo of ['bannerNeedsTheInterfaceAndConsentAndNoRewardWindow', 'interstitialWaitsOutTheStartupAndTheGap', 'onlyACompletedAdOpensTheRewardWindow']) {
      expect(prueba, metodo).toContain(`public void ${metodo}()`);
    }
  });
});

describe('ronda IJ · el banner es una preferencia del aparato y la pantalla la manda', () => {
  it('la preferencia viaja con las demás de `appearance` y nace encendida', () => {
    expect(puente).toContain('for(String key:new String[]{"compact","typing","enter","auto","adsBanner"})');
    expect(instantanea).toContain('.put("adsBanner",prefs.getBoolean("adsBanner",true))');
    expect(contrato).toContain('adsBanner?: boolean');
  });

  it('la interfaz sólo pregunta en Android y sólo empuja cuando el deseo cambia', () => {
    expect(transporte).toContain("export const adsHost = (platform?: string) => platform === 'android' && native;");
    expect(transporte).toContain('if (pushed === visible) return Promise.resolve(undefined);');
    expect(transporte).toContain("pushed = undefined; return undefined;");
  });

  it('el banner se apaga en cuanto la lista de chats deja de estar a la vista', () => {
    expect(pantalla).toContain("void adsVisible(page==='chats'&&!mobileChat&&state.appearance.adsBanner!==false)");
    expect(pantalla).toContain('if(!adsHost(state.platform)||!state.access.allowed)return;');
  });

  it('la sección de Ajustes no se ofrece fuera del teléfono', () => {
    expect(ajustes).toContain("...(state.platform==='android'?[{id:'ads',");
    expect(ajustes).toContain('<AdsSettings run={run} appearance={state.appearance}/>');
    expect(funda).toContain("ids: ['appearance', 'chats', 'notifications', 'language', 'ads']");
  });

  it('la toma recompensada tiene plazo de persona', () => {
    const lista = recorte(puenteUi, 'const USER_DRIVEN', 'export const requestTimeoutMs');
    expect(lista).toContain("'ads.rewarded'");
  });
});

describe('ronda IJ · en la web no hay SDK que servir', () => {
  it('los tres son del host y no están en la lista RPC', () => {
    const host = /export const HOST_ONLY_METHODS = \[([^\]]*)\]/.exec(despacho)?.[1] ?? '';
    for (const nombre of ['ads.banner', 'ads.privacy', 'ads.rewarded', 'ads.status']) expect(host, nombre).toContain(`'${nombre}'`);
    const web = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(despacho)?.[1] ?? '';
    expect(web).not.toContain("'ads.");
    expect(despacho).toContain('if (HOST_ONLY.has(method)) return null;');
  });

  it('la respuesta pendiente del anuncio se cierra si la app se cae', () => {
    expect(puente).toContain('private Answer voiceAnswer;private Answer adsAnswer;');
    expect(puente).toContain('if(adsAnswer!=null)adsAnswer.fail("La app se cerró; no se mostró ningún anuncio.");adsAnswer=null;');
    expect(puente).toContain('if(adsAnswer!=waiter)return;');
  });

  it('el portón sigue verde y su línea es la que copia la ficha', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../../scripts/check-web-parity.mjs', import.meta.url))], { encoding: 'utf8' });
    const [linea] = salida.split('\n').filter(l => l.startsWith('Paridad web:'));
    expect(linea).toContain('RPC=363, navegador=26, sesión=2, host-null=9, invocados-literales=333, pendientes=13, nombrados-sin-brazo=14, android-sin-brazo=15');
  }, 60_000); // El portón escanea el árbol: suelto tarda 3,6 s y con la suite entera en marcha pasa de los 5 del techo por defecto.
});
