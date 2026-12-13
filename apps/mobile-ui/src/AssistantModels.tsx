import { useId, useRef } from 'react';
import { Check, ChevronDown, Code2, Layers, MessageCircle, ShieldCheck, Zap } from 'lucide-react';
import { WRIA_FREE_OPTION, type WriaOption } from '../../../packages/assistant/src/options';
import { WRIA_AGENTS } from '../../../packages/assistant/src/agents';
import './assistant-models.css';

const icons = { chat: MessageCircle, pool: Layers, code: Code2, fast: Zap };
export function AssistantModels({ local = false, option = 'primary', busy = false, ready, checking = false, select }: {
  local?: boolean; option?: WriaOption; busy?: boolean; ready?: boolean; checking?: boolean; select?: (option: WriaOption) => void;
}) {
  const group = useId(), menu = useRef<HTMLDetailsElement>(null);
  const selected = WRIA_AGENTS.find(agent => agent.id === option) ?? WRIA_AGENTS[0];
  const Icon = icons[selected.icon];
  return <section className="assistant-models" aria-label="Modelos de WRIA">
    <header><h2>Agentes de WR IA</h2><span>Elige cómo quieres trabajar</span></header>
    <details className="assistant-agent-selector" ref={menu}>
      <summary aria-label="Cambiar agente de WR IA">
        <span className="assistant-agent-icon"><Icon size={23} aria-hidden="true"/></span>
        <span className="assistant-agent-title"><strong>{local && option === 'primary' ? 'Motor local' : selected.name}</strong><small>{selected.type}</small></span>
        <ChevronDown size={18} aria-hidden="true"/>
      </summary>
      <fieldset disabled={busy || !select}>
        <legend>Seleccionar agente de WR IA</legend>
        {WRIA_AGENTS.map(agent => {
          const AgentIcon = icons[agent.icon];
          return <label className={`assistant-agent-choice${agent.id === option ? ' selected' : ''}`} key={agent.id}>
            <input type="radio" name={group} value={agent.id} checked={option === agent.id} onChange={() => {
              select?.(agent.id); if (menu.current) { menu.current.open = false; menu.current.querySelector('summary')?.focus(); }
            }}/>
            <AgentIcon size={21} aria-hidden="true"/>
            <span><strong>{agent.name}</strong><small>{agent.type} · {agent.description}</small></span>
            {agent.id === option && <Check size={18} aria-hidden="true"/>}
          </label>;
        })}
      </fieldset>
    </details>
    <div className="assistant-agent-capabilities" aria-live="polite">
      <strong>{checking || busy ? 'Comprobando o procesando…' : ready ? 'Disponible' : ready === false ? 'Conexión pendiente · actualiza el estado' : 'Comprueba la conexión al seleccionar'}</strong>
      <p>{selected.description}</p>
      <ul>{selected.capabilities.map(capability => <li key={capability}><Check size={13} aria-hidden="true"/>{capability}</li>)}</ul>
      <p className="assistant-agent-limit">{selected.limit}</p>
    </div>
    <p className="assistant-agent-privacy"><ShieldCheck size={16} aria-hidden="true"/>Sin acceso a Telegram. Al cambiar de agente se vacía el historial y debes renovar el consentimiento.</p>
    <span>Sin respaldo automático</span>
    <details className="assistant-models-free">
      <summary>Más modelos gratuitos · No disponible</summary>
      <p>{WRIA_FREE_OPTION.message}</p>
      <p>Este catálogo adicional sigue pendiente de autorización; no cambia el motor seleccionado ni usa modelos de pago.</p>
      <button type="button" disabled>Más modelos gratuitos de WRIA · No disponible</button>
    </details>
    <a href="https://wrgram.webrom.cc/android/privacy/index.html" target="_blank" rel="noreferrer">Privacidad y tratamiento de datos</a>
  </section>;
}
