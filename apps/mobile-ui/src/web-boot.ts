import { createHttpPort, shouldInstallHttpPort } from './httpPort';

function installWebPort(): boolean {
  if (!shouldInstallHttpPort({ hasNative: !!window.WRGramNative, pathname: location.pathname, search: location.search })) return false;
  window.WRGRAM_MEDIA_BASE = `${location.origin}/api/v1/telegram`; window.WRGramNative = createHttpPort();
  return true;
}

// El puente engancha `onmessage` y dispara su primer `state` durante la propia evaluación del módulo, así que
// el puerto tiene que existir ya: `main.tsx` importa este módulo el primero. Llamar a `installWebPort()` desde
// el cuerpo de `main.tsx` no serviría —los import estáticos se evalúan antes de la primera sentencia.
installWebPort();
