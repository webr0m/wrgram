import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AssistantModels } from './AssistantModels';
import { Assistant } from './Panels';
import { EMPTY } from './contract';
import { WRIA_AGENTS } from '../../../packages/assistant/src/agents';
describe('clear and selectable WR IA agents', () => {
  it('offers native keyboard-accessible radios with distinct icons, capabilities and limits', () => {
    const select = vi.fn();
    const html = renderToStaticMarkup(createElement(AssistantModels, { select, option: 'free-pool', ready: true }));
    expect(html.match(/type="radio"/g)).toHaveLength(4);
    for (const agent of WRIA_AGENTS) {
      expect(html).toContain(`value="${agent.id}"`); expect(agent.capabilities.length).toBeGreaterThan(1);
    }
    expect(new Set(WRIA_AGENTS.map(agent => agent.icon)).size).toBe(4);
    expect(html).not.toContain('<fieldset disabled');
    expect(html).toContain('Cuotas gratuitas'); expect(html).toContain('Disponible');
    const code = renderToStaticMarkup(createElement(AssistantModels, { select, option: 'qoder' }));
    expect(code).toContain('No accede a tu repositorio'); expect(select).not.toHaveBeenCalled();
  });
  it('does not disable the principal or free pool just because the platform is Windows', () => {
    const html = renderToStaticMarkup(createElement(Assistant, { state: { ...EMPTY, platform: 'desktop', assistant: { ...EMPTY.assistant, ready: true } }, run: vi.fn() }));
    expect(html).toContain('value="primary"'); expect(html).toContain('value="free-pool"');
    expect(html).not.toContain('<fieldset disabled');
    expect(html).toContain('renovar el consentimiento');
  });
  it('blocks changing agents during an active request, without pretending an offline provider is ready', () => {
    const html = renderToStaticMarkup(createElement(AssistantModels, { select: vi.fn(), busy: true, ready: false }));
    expect(html).toContain('<fieldset disabled'); expect(html).toContain('Comprobando o procesando');
    const offline = renderToStaticMarkup(createElement(AssistantModels, { select: vi.fn(), ready: false }));
    expect(offline).toContain('Conexión pendiente');
    expect(offline).not.toContain('<fieldset disabled');
  });
});
