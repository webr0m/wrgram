import { ASSISTANT_LIMITS, type AssistantProvider, type AssistantRequest, type AssistantResponse, type AssistantStatus } from '@wrgram/assistant';
import { NOTE_TOOL, parseToolProposals, ProviderError, SYSTEM_PROMPT } from './protocol';

const GROQ_ORIGIN = 'https://api.groq.com/openai/v1'; // Ronda EE: `/audio/transcriptions` cuelga del mismo origen.
// Lo que el servidor sabe oír: `MediaRecorder` saca webm u ogg con Opus, y Safari mp4; wav y mp3 entran por si el
// navegador graba en claro. La clave del mapa es el mime sin parámetros y el valor, la extensión del archivo.
const DICTADOS: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' };

export class GroqProvider implements AssistantProvider {
  readonly id = 'groq' as const;
  readonly model: string;
  readonly sttModel: string;
  private readonly apiKey: string;
  private readonly transport: typeof fetch;

  constructor(options: { apiKey?: string; model?: string; sttModel?: string; transport?: typeof fetch } = {}) {
    this.apiKey = options.apiKey ?? process.env.GROQ_API_KEY ?? '';
    this.model = options.model ?? process.env.WRGRAM_GROQ_MODEL ?? 'openai/gpt-oss-20b';
    this.sttModel = options.sttModel ?? process.env.WRGRAM_GROQ_STT_MODEL ?? 'openai/whisper-large-v3-turbo';
    if (!/^[a-zA-Z0-9_.\/-]+$/.test(this.model) || this.model.length > 100) throw new Error('WRGRAM_GROQ_MODEL no es válido.');
    if (!/^[a-zA-Z0-9_.\/-]+$/.test(this.sttModel) || this.sttModel.length > 100) throw new Error('WRGRAM_GROQ_STT_MODEL no es válido.');
    this.transport = options.transport ?? fetch.bind(globalThis);
  }

  async status(): Promise<AssistantStatus> {
    const base = { provider: this.id, model: this.model, pricing: 'free-tier' } as const;
    if (!this.apiKey) return { ...base, state: 'not-configured' };
    try {
      const response = await this.transport(`${GROQ_ORIGIN}/models`, {
        headers: { Authorization: `Bearer ${this.apiKey}` }, signal: AbortSignal.timeout(5000),
      });
      if (response.status === 401 || response.status === 403) return { ...base, state: 'not-configured' };
      if (response.status === 404) return { ...base, state: 'model-missing' };
      const models = response.ok ? await response.json() as {data?:{id?:unknown}[]} | null : null; return { ...base, state: !Array.isArray(models?.data) ? 'offline' : models.data.some(model=>model?.id===this.model) ? 'ready' : 'model-missing' };
    } catch { return { ...base, state: 'offline' }; }
  }

  async chat(request: AssistantRequest, signal?: AbortSignal): Promise<AssistantResponse> {
    if (!this.apiKey) throw new ProviderError('Configura GROQ_API_KEY en el servidor de WRGram. Nunca en la aplicación ni en el chat.');
    const timeout = AbortSignal.timeout(60_000);
    try {
      const response = await this.transport(`${GROQ_ORIGIN}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        body: JSON.stringify({
          model: this.model, stream: false,
          messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...request.messages],
          tools: [NOTE_TOOL], tool_choice: 'auto', parallel_tool_calls: false,
          temperature: 0.5, max_completion_tokens: 1200,
        }),
      });
      if (response.status === 429) throw new ProviderError('Se alcanzó una cuota de Groq. Espera antes de reintentar. No cambiaremos de proveedor ni activaremos pagos.', 429);
      if (response.status === 401 || response.status === 403) throw new ProviderError('Groq rechazó la clave o el acceso al modelo. Revisa la configuración del servidor.');
      if (response.status === 404) throw new ProviderError('El modelo configurado no está disponible en Groq. Revisa WRGRAM_GROQ_MODEL.');
      if (!response.ok) throw new ProviderError('Groq no pudo completar la solicitud. Comprueba el modelo, las cuotas y el estado del servicio.', 502);
      const body: unknown = await response.json();
      const choices = body && typeof body === 'object' ? (body as { choices?: unknown }).choices : null;
      const message: unknown = Array.isArray(choices) ? choices[0]?.message : null;
      if (!message || typeof message !== 'object') throw new ProviderError('Groq devolvió una respuesta inválida.', 502);
      const data = message as { content?: unknown; tool_calls?: unknown };
      const content = typeof data.content === 'string' ? data.content.trim().slice(0, ASSISTANT_LIMITS.response) : '';
      const proposals = parseToolProposals(data.tool_calls);
      if (!content && !proposals.length) throw new ProviderError('El modelo no devolvió texto ni una propuesta válida.', 502);
      return { message: content || 'He preparado esta propuesta de nota. Revísala antes de guardarla.', proposals, model: this.model, provider: this.id };
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (signal?.aborted) throw new ProviderError('Solicitud cancelada.', 499);
      if (timeout.aborted) throw new ProviderError('Groq tardó demasiado en responder. Inténtalo más tarde.', 504);
      throw new ProviderError('No se pudo contactar con Groq. Revisa la conexión del servidor.');
    }
  }

  /**
   * Ronda EE: el dictado del modo duplex se oye aquí, en el servidor, porque ningún navegador trae modelo de
   * reconocimiento y el aparato no manda una ruta de disco. Sale texto, con el mismo tope de cuatro mil
   * caracteres que tiene una instrucción tecleada (`ASSISTANT_LIMITS.prompt`), para que hablar no valga más que
   * escribir. La clave de Groq no baja al cliente: viaja solo en esta cabecera, igual que en `chat`.
   */
  async transcribe(bytes: Uint8Array<ArrayBuffer>, mime: string, signal?: AbortSignal): Promise<string> {
    if (!this.apiKey) throw new ProviderError('Configura GROQ_API_KEY en el servidor de WRGram. Nunca en la aplicación ni en el chat.');
    const base = (mime.split(';')[0] ?? '').trim().toLowerCase();
    const extension = DICTADOS[base];
    if (!extension) throw new ProviderError('Este navegador no graba en un formato que el servidor sepa oír.', 415);
    if (!bytes.byteLength || bytes.byteLength > ASSISTANT_LIMITS.audio) throw new ProviderError('El dictado web cabe entre un byte y cuatro megabytes.', 413);
    const timeout = AbortSignal.timeout(60_000);
    try {
      const form = new FormData();
      form.append('model', this.sttModel);
      form.append('response_format', 'json');
      form.append('temperature', '0');
      form.append('file', new Blob([bytes], { type: base }), `dictado.${extension}`);
      const response = await this.transport(`${GROQ_ORIGIN}/audio/transcriptions`, {
        method: 'POST', headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout, body: form,
      });
      if (response.status === 429) throw new ProviderError('Se alcanzó una cuota de Groq. Espera antes de reintentar. No cambiaremos de proveedor ni activaremos pagos.', 429);
      if (response.status === 401 || response.status === 403) throw new ProviderError('Groq rechazó la clave o el acceso al modelo. Revisa la configuración del servidor.');
      if (response.status === 404) throw new ProviderError('El modelo de dictado no está disponible en Groq. Revisa WRGRAM_GROQ_STT_MODEL.');
      if (!response.ok) throw new ProviderError('Groq no pudo oír el dictado. Comprueba el modelo, las cuotas y el estado del servicio.', 502);
      const body: unknown = await response.json();
      const text = body && typeof body === 'object' ? (body as { text?: unknown }).text : null;
      if (typeof text !== 'string') throw new ProviderError('Groq devolvió una transcripción inválida.', 502);
      return text.trim().slice(0, ASSISTANT_LIMITS.prompt);
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (signal?.aborted) throw new ProviderError('Solicitud cancelada.', 499);
      if (timeout.aborted) throw new ProviderError('Groq tardó demasiado en oír el dictado. Inténtalo más tarde.', 504);
      throw new ProviderError('No se pudo contactar con Groq. Revisa la conexión del servidor.');
    }
  }
}
