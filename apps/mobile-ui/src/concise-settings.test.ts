import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AppDetail } from './BetaPanels';
import { AssistantModels } from './AssistantModels';
import { SettingsPrivacyLink } from './SettingsPrivacyLink';
import { Assistant } from './Panels';
import { EMPTY } from './contract';

const text = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('menús concisos y política accesible', () => {
  it('deja acciones de Mini App, enlace de privacidad y errores sin el preámbulo largo', () => {
    const launch = vi.fn();
    const html = renderToStaticMarkup(createElement(AppDetail, { app: { name: 'Mi app' }, busy: false, error: 'No se pudo abrir', back: vi.fn(), launch }));
    expect(html).toContain('Abrir chat del bot');
    expect(html).toContain('Abrir con mi cuenta');
    expect(html).toContain('#mini-apps');
    expect(html).toContain('role="alert"');
    expect(html).not.toContain('Telegram entregará');
    expect(launch).not.toHaveBeenCalled();
    const busy = renderToStaticMarkup(createElement(AppDetail, { app: { name: 'Mi app' }, busy: true, error: '', back: vi.fn(), launch }));
    expect(busy.match(/disabled=""/g)).toHaveLength(3);
  });
  it('ofrece acceso a los detalles trasladados sin ocultar controles ni confirmaciones con CSS', () => {
    const html = renderToStaticMarkup(createElement(SettingsPrivacyLink));
    expect(html).toContain('#ajustes');
    const policy = text('../../web/public/android/privacy/index.html');
    for (const topic of ['id="ajustes"', 'id="mini-apps"', 'hash con sal', 'DeviceStorage', 'limpieza de caché', 'verificación en dos pasos', 'Telegram Business']) expect(policy).toContain(topic);
    const settings = text('./SettingsPage.tsx');
    expect(settings.match(/<SettingsPrivacyLink\/>/g)).toHaveLength(2);
    expect(settings).toContain('Se desactivará la verificación en dos pasos.');
    expect(settings).toContain('Envía nombres y teléfonos a Telegram en segundo plano');
    expect(settings).not.toContain('La pantalla cubre toda la app');
    expect(text('./BatchPanels.tsx')).toContain('Los archivos se quitarán de este dispositivo.');
    expect(text('./StarsPanels.tsx')).toContain('CONFIRM[ask.action].body');
  });
  it('muestra oferta WRIA sin cambiar el motor ni llamar a inferencia gratuita', () => {
    const html = renderToStaticMarkup(createElement(AssistantModels));
    expect(html).toContain('Modelos de WRIA');
    expect(html).toContain('Motor principal');
    expect(html).toContain('Conjunto gratuito · Alternancia automática');
    expect(html).toContain('Más modelos gratuitos · No disponible');
    expect(html).toContain('No disponible');
    expect(html).toContain('disabled=""');
    expect(html).not.toMatch(/Groq|OpenCode|Ollama/);
    const run = vi.fn();
    const assistant = renderToStaticMarkup(createElement(Assistant, { state: { ...EMPTY, assistant: { ...EMPTY.assistant, state: 'Proveedor Groq disponible', error: 'Groq no disponible' } }, run }));
    expect(assistant).not.toContain('Groq');
    expect(run).not.toHaveBeenCalled();
  });
});
