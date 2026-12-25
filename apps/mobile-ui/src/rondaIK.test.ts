import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { recorte } from './agujas';

/**
 * Ronda IK: el vínculo de revocación que Google exige y el `app-ads.txt` que exige el publicador.
 *
 * **Por qué no es opcional.** La IJ pudo publicar el mensaje europeo porque `AdsSurface` ya pedía el consentimiento
 * antes de tocar el SDK. Al publicarlo, AdMob añadió una obligación: quien tiene el formulario enganchado a las
 * unidades de anuncios —que es el caso, banner, intersticial y recompensado— tiene que ofrecer dentro de la app un
 * vínculo que permita retirar esa respuesta. El botón de Ajustes no abre una página: llama a
 * `UserMessagingPlatform.showPrivacyOptionsForm`, que es el formulario publicado, en las tres lenguas en que está.
 *
 * **Qué se copió del flujo de la IJ.** La respuesta del puente vive fuera del `switch` porque el formulario está
 * delante de la persona tanto como el anuncio: se abre, se espera, y se contesta al cerrarse. Por eso `ads.privacy`
 * entra en `USER_DRIVEN` —el plazo corto mataría una promesa con el diálogo abierto— y por eso, al cerrarse, se
 * vuelve a `refresh()`: negar después de haber concedido quita el banner en el mismo gesto, no al reiniciar.
 *
 * **Dónde se lee el dinero.** `app-ads.txt` va en la raíz del sitio que AdMob tiene anotado
 * (`wrgram.webrom.cc`) con el mismo publicador del que salen las cuatro unidades de `build.gradle`. El archivo es
 * público por definición; lo que se comprueba aquí es que no se desincronice del identificador del APK.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const texto = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

const politica = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/BridgePolicy.java');
const puente = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const superficie = texto('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/AdsSurface.java');
const gradle = texto('apps/mobile/android/app/build.gradle');
const despacho = texto('apps/api/src/telegram/rpc.ts');
const puenteUi = texto('apps/mobile-ui/src/bridge.ts');
const transporte = texto('apps/mobile-ui/src/ads.ts');
const ajustes = texto('apps/mobile-ui/src/SettingsPage.tsx');
const nombres = [...politica.matchAll(/"([a-z][a-zA-Z.]+)"/g)].map(match => match[1]).filter(name => name !== 'method');
const adsTxt = 'apps/web/public/app-ads.txt';

describe('ronda IK · el cuarto verbo del aparato', () => {
  it('declarado, despachado y contado una sola vez', () => {
    expect(veces(politica, '"ads.privacy"'), 'declarado en `BridgePolicy`').toBe(1);
    expect(veces(puente, 'case "ads.privacy"'), 'despachado en `NativeBridge`').toBe(1);
    expect(new Set(nombres).size, 'nombres de `BridgePolicy.java`').toBe(411);
    expect(puente).toContain('activity.ads().privacy(');
    expect(veces(puente, 'private Answer adsPrivacyAnswer')).toBe(1); // Declarado junto a `adsAnswer`, sin línea nueva.
    expect(puente).toContain('if(adsPrivacyAnswer!=null)adsPrivacyAnswer.fail("La app se cerró; no se mostró el formulario de privacidad.");adsPrivacyAnswer=null;');
  });

  it('la respuesta pendiente se cierra si la app se cae y si cambia el dueño', () => {
    expect(recorte(puente, 'activity.ads().privacy(', ';break;}')).toContain('if(adsPrivacyAnswer!=waiter)return;');
    expect(veces(puente, 'adsPrivacyAnswer')).toBe(8); // Declaración, dos en el limpia de `destroy()` y cinco repartidas por el brazo.
  });
});

describe('ronda IK · el formulario se reabre y la negación quita el banner', () => {
  it('se usa la API del formulario publicado, no una página web ni un formulario propio', () => {
    expect(veces(superficie, 'UserMessagingPlatform.showPrivacyOptionsForm')).toBe(1);
    expect(superficie).toContain('if (consent == null || !consentChecked)');
  });

  it('al cerrarse se vuelve a consultar `canRequestAds` por el mismo camino del arranque', () => {
    expect(veces(superficie, 'refresh();'), 'la revocación es la única que llama a mano').toBe(1);
    expect(veces(superficie, 'this::refresh'), 'y las otras tres salidas del consentimiento van por referencia').toBe(3);
    expect(recorte(superficie, 'void privacy(', 'private JSONObject safeStatus')).toContain('error -> main.post(() -> {');
    expect(superficie).toContain('consentReady = consent != null && consent.canRequestAds();');
  });

  it('el SDK no se inicializa otra vez y nada se pide sin consentimiento', () => {
    expect(veces(superficie, 'MobileAds.initialize')).toBe(1);
    expect(veces(superficie, 'loadAndShowConsentFormIfRequired')).toBe(1);
  });
});

describe('ronda IK · la interfaz lo ofrece donde está el resto de los anuncios', () => {
  it('es un verbo del host: en la web no hay formulario que reabrir', () => {
    const host = recorte(despacho, 'export const HOST_ONLY_METHODS = [', '] as const');
    expect(host).toContain("'ads.privacy'");
    expect(host.split("'").length - 1, 'la lista de host').toBe(18); // Nueve nombres entre comillas.
    const web = recorte(despacho, 'export const WEB_METHODS = [', '] as const');
    expect(web).not.toContain("'ads.");
  });

  it('el plazo es de persona: el formulario está delante tanto como un selector del sistema', () => {
    const lista = recorte(puenteUi, 'const USER_DRIVEN', 'export const requestTimeoutMs');
    expect(lista).toContain("'ads.privacy'");
  });

  it('el botón de Ajustes existe, se apaga fuera del teléfono y no inventa éxito', () => {
    expect(transporte).toContain("request<AdsStatus | null>('ads.privacy')");
    expect(ajustes).toContain("void run<AdsStatus>('ads.privacy')");
    expect(ajustes).toContain('onClick={privacy}>Revocar o cambiar el consentimiento</button><button className="text-button" disabled={!native||busy}');
    expect(ajustes).toContain("if(!value)return;setStatus(value);setNotice('Formulario cerrado");
  });
});

describe('ronda IK · app-ads.txt', () => {
  const publicador = /ca-app-pub-(\d+)~/.exec(gradle)?.[1];

  it('una línea de Google, el publicador del APK y su sello DIRECT', () => {
    expect(existsSync(resolve(raiz, adsTxt)), adsTxt).toBe(true);
    const filas = texto(adsTxt).split('\n').filter(linea => linea.trim());
    expect(filas.length).toBe(1);
    expect(filas[0]).toBe(`google.com, pub-${publicador}, DIRECT, f08c47fec0942fa0`);
  });

  it('el publicador es el mismo de las cuatro unidades', () => {
    const editor = recorte(gradle, 'def admob = [', ']');
    const publicadores = new Set([...editor.matchAll(/ca-app-pub-(\d+)/g)].map(match => match[1]));
    expect([...publicadores]).toEqual([publicador]);
    expect(publicador).toBe('8258058186888619');
  });
});

describe('ronda IK · el portón con la lista de host en nueve', () => {
  it('la línea que copia la ficha', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../../scripts/check-web-parity.mjs', import.meta.url))], { encoding: 'utf8' });
    const [linea] = salida.split('\n').filter(l => l.startsWith('Paridad web:'));
    expect(linea).toContain('RPC=363, navegador=26, sesión=2, host-null=9, invocados-literales=333, pendientes=13, nombrados-sin-brazo=14, android-sin-brazo=15');
  }, 60_000);
});
