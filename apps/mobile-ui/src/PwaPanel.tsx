import { useSyncExternalStore } from 'react';
import { applyPwaUpdate, checkPwaUpdate, installPwa, pwaSnapshot, subscribePwa } from './pwa';
export function PwaPanel() {
  const state = useSyncExternalStore(subscribePwa, pwaSnapshot);
  if (!state.enabled) return null;
  return <section className="settings-group" aria-label="Aplicación instalable"><h2>WRGram</h2><p>{state.installed ? 'Aplicación instalada' : 'Aplicación web instalable'}{state.version && ` · ${state.version}`}</p><div className="settings-actions">{!state.installed && <button className="secondary" onClick={() => void installPwa()}>Instalar WRGram</button>}<button className="secondary" disabled={state.checking} onClick={() => void checkPwaUpdate()}>{state.checking ? 'Comprobando…' : 'Buscar actualización'}</button>{state.update && <button className="primary" onClick={applyPwaUpdate}>Actualizar y recargar</button>}</div><p role="status" className="settings-note">{state.message}</p></section>;
}
export function PwaUpdateNotice() {
  const state = useSyncExternalStore(subscribePwa, pwaSnapshot);
  if (!state.enabled || !state.update) return null;
  return <aside className="pwa-update" role="status"><span>Nueva versión de WRGram disponible</span><button className="secondary" onClick={applyPwaUpdate}>Actualizar</button></aside>;
}
