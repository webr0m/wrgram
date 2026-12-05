import { createHttpPort, shouldInstallHttpPort } from './httpPort';
import { initializeNativeBridge } from './bridge';

function installWebPort(): boolean {
  if (!shouldInstallHttpPort({ hasNative: !!window.WRGramNative, pathname: location.pathname, search: location.search })) return false;
  window.WRGRAM_MEDIA_BASE = `${location.origin}/api/v1/telegram`; window.WRGramNative = createHttpPort();
  return true;
}

// Un chunk compartido puede evaluar el puente antes de este módulo, aunque main importe web-boot primero.
// Inicializar explícitamente después de instalar el puerto evita depender del orden del empaquetador.
installWebPort();
initializeNativeBridge();
