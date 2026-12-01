import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Assistant } from './Panels';
import { EMPTY } from './contract';

describe('estado real de WR IA',()=>{
  it('muestra disponibilidad cuando el proveedor está configurado',()=>{
    const html=renderToStaticMarkup(createElement(Assistant,{state:{...EMPTY,platform:'android',assistant:{...EMPTY.assistant,ready:true}},run:vi.fn()}));
    expect(html).toContain('WR IA está disponible.');
    expect(html).not.toContain('La generación pública sigue deshabilitada');
    expect(html).not.toContain('WR IA todavía no está disponible.');
  });
  it('indica la falta de configuración y mantiene el consentimiento explícito',()=>{
    const html=renderToStaticMarkup(createElement(Assistant,{state:{...EMPTY,platform:'android'},run:vi.fn()}));
    expect(html).toContain('WR IA todavía no está disponible.');
    expect(html).toContain('Acepto enviar mis instrucciones');
    expect(html).toContain('disabled=""');
  });
});
