import { WRIA_FREE_OPTION, type WriaOption } from '../../../packages/assistant/src/options';
import './assistant-models.css';

/**
 * The OpenCode pool stays unavailable; the fixed Workers AI free allowance has
 * its own explicit selection and never falls back to another engine.
 */
export function AssistantModels({ local = false, option = 'primary', busy = false, select }: { local?: boolean; option?: WriaOption; busy?: boolean; select?: (option: WriaOption) => void }) {
  return <section className="assistant-models" aria-label="Modelos de WRIA">
    <h2>Modelos de WRIA</h2>
    <div className="assistant-models-primary">
      <strong>{local ? 'Motor local' : 'Motor principal'}</strong>
      <button type="button" aria-pressed={option === 'primary'} disabled={busy || !select} onClick={() => select?.('primary')}>{option === 'primary' ? 'Seleccionado' : 'Seleccionar'}</button>
    </div>
    <div className="assistant-models-primary">
      <strong>Motor alternativo · WRIA M4</strong>
      <button type="button" aria-pressed={option === 'qoder'} disabled={busy || !select} onClick={() => select?.('qoder')}>{option === 'qoder' ? 'Seleccionado' : 'Seleccionar'}</button>
    </div>
    <div className="assistant-models-primary">
      <strong>WRIA eficiente</strong>
      <button type="button" aria-pressed={option === 'qoder-efficient'} disabled={busy || !select} onClick={() => select?.('qoder-efficient')}>{option === 'qoder-efficient' ? 'Seleccionado' : 'Seleccionar'}</button>
    </div>
    <div className="assistant-models-primary">
      <strong>Conjunto gratuito · Alternancia automática</strong>
      <button type="button" aria-pressed={option === 'free-pool'} disabled={busy || !select} onClick={() => select?.('free-pool')}>{option === 'free-pool' ? 'Seleccionado' : 'Seleccionar'}</button>
    </div>
    <span>Sin respaldo automático</span>
    <details className="assistant-models-free">
      <summary>Más modelos gratuitos · No disponible</summary>
      <p>{WRIA_FREE_OPTION.message}</p>
      <p>Este catálogo adicional sigue pendiente de autorización; no cambia el motor seleccionado ni usa modelos de pago.</p>
      <button type="button" disabled>Consultar catálogo adicional</button>
    </details>
    <a href="https://wrgram.webrom.cc/android/privacy/index.html" target="_blank" rel="noreferrer">Privacidad y tratamiento de datos</a>
  </section>;
}
