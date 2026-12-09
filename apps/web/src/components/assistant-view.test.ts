import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AssistantView } from './AssistantView';

describe('opciones gratuitas de WR IA', () => {
  it('presenta el pool automático como selección explícita sin nombrar proveedores en la interfaz', () => {
    const html = renderToStaticMarkup(createElement(AssistantView));
    expect(html).toContain('Modelos de WRIA');
    expect(html).toContain('Conjunto gratuito · Alternancia automática');
    expect(html).toContain('Más modelos gratuitos de WRIA · No disponible');
    expect(html).not.toMatch(/Groq|Cloudflare|Qoder|OpenCode/);
  });
});
