/**
 * La ubicación la lee el navegador, nunca el miniPC: aquí se pide el permiso y solo las coordenadas viajan
 * al servidor, que es quien escribe el mensaje. Android la pide en el host y por eso el nombre del método
 * sigue siendo del api; lo único que cambia es quién sabe dónde está la persona.
 */
/**
 * Las dos órdenes cuya coordenada lee este navegador. `location.live.start` entra en la lista con la ronda DN: en
 * Android el fijado lo saca el puente de su `LocationManager` (`NativeBridge.java:4841-4847` y `:4854`) y por eso la
 * orden no pedía coordenadas; aquí el único sensor es el del equipo, así que viaja con el mensaje. `maximumAge: 0`
 * pide un fijado fresco en lugar de tolerar los cinco minutos de `LiveLocationPolicy.java:45`, que es más estricto,
 * no más flojo: una compartida en directo nace de una lectura hecha ahora.
 */
export const LOCATION_METHODS = new Set(['share.location', 'location.live.start']);
const POSITION_TIMEOUT_MS = 20_000;

export function readPosition(): Promise<{ latitude: number; longitude: number; accuracy: number; heading: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) {
    return Promise.reject(new Error('Este navegador no puede leer tu ubicación. Usa Chrome, Edge, Safari o Firefox.'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      position => {
        const coords = position.coords;
        resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: Number.isFinite(coords.accuracy) ? coords.accuracy : 0,
          // `LiveLocationPolicy.heading:76-81`: un rumbo que el sensor no conoce no son 0 grados —eso sería «norte»—,
          // es el cero con el que el puente dice «desconocido». El `GeolocationCoordinates` lo trae a `null`.
          heading: typeof coords.heading === 'number' && Number.isFinite(coords.heading) ? coords.heading : 0,
        });
      },
      // Decir «no» es una decisión, no un fallo: `null` deja que el puente responda lo mismo que responde
      // Android cuando se cancela su diálogo, sin un mensaje de error que la persona no pidió.
      error => {
        if (error.code === error.PERMISSION_DENIED) resolve(null);
        else if (error.code === error.TIMEOUT) reject(new Error('El navegador tardó demasiado en leer la ubicación. Vuelve a intentarlo.'));
        else reject(new Error('Tu dispositivo no pudo determinar la ubicación ahora mismo.'));
      },
      { enableHighAccuracy: true, timeout: POSITION_TIMEOUT_MS, maximumAge: 0 },
    );
  });
}

/** `null` significa «la persona no quiso compartir» y el mensaje no se envía. */
export async function locationParams(method: string, params: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  if (!LOCATION_METHODS.has(method)) return params;
  const position = await readPosition();
  return position ? { ...params, ...position } : null;
}
