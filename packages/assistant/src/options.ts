/**
 * Product names are separate from transport/provider identifiers. Groq stays
 * the primary engine; the free pool is not an alias or a fallback to it.
 */
export type WriaOption = 'primary' | 'qoder' | 'qoder-efficient' | 'free-pool';
export const WRIA_CLOUDFLARE_FREE_MODEL = '@cf/zai-org/glm-4.7-flash';
export const wriaOptionPath = (option: WriaOption): string => option === 'qoder-efficient' ? '/qoder/efficient' : option === 'qoder' ? '/qoder' : option === 'free-pool' ? '/free-pool' : '';
export const wriaOptionProvider = (option: WriaOption): 'groq' | 'qoder' | 'wria-free-pool' => option === 'primary' ? 'groq' : option === 'free-pool' ? 'wria-free-pool' : 'qoder';

export const WRIA_FREE_OPTION = Object.freeze({
  id: 'opencode-free',
  name: 'Más modelos gratuitos de WRIA',
  state: 'restricted',
  available: false,
  models: Object.freeze([] as string[]),
  paidModelsAllowed: false,
  fallbackAllowed: false,
  plannedSelection: 'random-free-only',
  code: 'FREE_EXTERNAL_ACCESS_RESTRICTED',
  message: 'Esta opción adicional no está disponible para integraciones externas. No se enviarán instrucciones ni se usarán modelos de pago ni otro motor como respaldo.',
} as const);

/** Presentation only: don't rename provider IDs or filter generated answers. */
export function wriaStatusLabel(message: string): string {
  return message.replace(/\bGroq\b/gi, 'WRIA').replace(/\bQoder\b/gi, 'el motor alternativo de WRIA').replace(/\bCloudflare Workers AI\b/gi, 'el conjunto gratuito de WRIA').replace(/\bOpenCode\b/gi, 'el conjunto gratuito de WRIA').replace(/\bOllama\b/gi, 'el motor local de WRIA');
}
