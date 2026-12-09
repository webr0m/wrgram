import { describe, expect, it } from 'vitest';
import { WRIA_FREE_OPTION, wriaStatusLabel, wriaOptionPath, wriaOptionProvider } from './options';
import { validateAssistantRequest } from './index';

describe('opciones de WRIA', () => {
  it('mantiene rutas explícitas y distintas para M4, Efficient y el motor principal', () => {
    expect(wriaOptionPath('primary')).toBe('');
    expect(wriaOptionPath('qoder')).toBe('/qoder');
    expect(wriaOptionPath('qoder-efficient')).toBe('/qoder/efficient');
    expect(wriaOptionPath('free-pool')).toBe('/free-pool');
    expect(wriaOptionProvider('primary')).toBe('groq');
    expect(wriaOptionProvider('qoder')).toBe('qoder');
    expect(wriaOptionProvider('qoder-efficient')).toBe('qoder');
    expect(wriaOptionProvider('free-pool')).toBe('wria-free-pool');
  });
  it('no habilita generación, modelos de pago ni fallback en el conjunto restringido', () => {
    expect(WRIA_FREE_OPTION).toMatchObject({ available: false, state: 'restricted', models: [], paidModelsAllowed: false, fallbackAllowed: false });
    expect(Object.isFrozen(WRIA_FREE_OPTION.models)).toBe(true);
    expect(validateAssistantRequest({ consent: true, provider: WRIA_FREE_OPTION.id, messages: [{ role: 'user', content: 'Texto' }] })).toBe(false);
  });
  it('separa los nombres de presentación de los identificadores del transporte', () => {
    expect(wriaStatusLabel('Groq disponible; OpenCode restringido; Ollama local; Cloudflare Workers AI')).not.toMatch(/Groq|OpenCode|Ollama|Cloudflare/);
    expect(wriaStatusLabel('No hay conexión')).toBe('No hay conexión');
    expect(WRIA_FREE_OPTION.id).toBe('opencode-free');
  });
});
