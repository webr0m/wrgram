import { native, request } from './bridge';

export interface AdsStatus { configured: boolean; consent: 'ready' | 'required' | 'pending'; banner: boolean; adFreeUntil: number }
export interface AdsReward { earned: boolean; reason: string; adFreeUntil: number }

// La superficie de anuncios vive en `ShellActivity`, no en el navegador: en la web y en el escritorio el gateway
// contestaría `null` y no hay SDK que consultar, así que la interfaz directamente no pregunta.
export const adsHost = (platform?: string) => platform === 'android' && native;
let pushed: boolean | undefined;

/**
 * La interfaz es la única dueña de cuándo se pide el banner: lo enciende la preferencia de Ajustes y lo apaga
 * cualquier pantalla que no sea el índice de chats. Se envía sólo cuando el deseo cambia, y si el puente falla
 * se olvida lo enviado para que el siguiente estado lo vuelva a intentar.
 */
export function adsVisible(visible: boolean): Promise<AdsStatus | undefined> {
  if (pushed === visible) return Promise.resolve(undefined);
  pushed = visible;
  return request<AdsStatus | null>('ads.banner', { visible })
    .then(value => value ?? undefined)
    .catch(() => { pushed = undefined; return undefined; });
}

export const adsStatus = (): Promise<AdsStatus | undefined> => request<AdsStatus | null>('ads.status').then(value => value ?? undefined).catch(() => undefined);

/** `run` ya vuelca el error en un aviso: el premio sólo se concede cuando el `RewardedAd` lo confirma. */
export const adsReward = (): Promise<AdsReward | undefined> => request<AdsReward | null>('ads.rewarded').then(value => value ?? undefined).catch(() => undefined);

/**
 * El vínculo de revocación que Google exige: reabre el formulario europeo desde Ajustes. Falla en silencio porque
 * el aviso lo pone `SettingsPage`, que además refresca el estado con la respuesta del aparato.
 */
export const adsPrivacy = (): Promise<AdsStatus | undefined> => request<AdsStatus | null>('ads.privacy').then(value => value ?? undefined).catch(() => undefined);
