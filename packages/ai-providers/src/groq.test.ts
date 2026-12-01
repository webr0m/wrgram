import { describe, expect, it, vi } from 'vitest';
import { GroqProvider } from './groq';
import { ProviderError } from './protocol';

const request = { messages: [{ role: 'user' as const, content: 'Prepara una nota para mi proyecto.' }], consent: true as const, provider: 'groq' as const };

describe('Groq online con clave solo en el servidor', () => {
  it('mantiene el contexto de fetch que exige el runtime del Worker', async () => {
    const transport=vi.fn(function(this:unknown){
      if(this!==globalThis)throw new TypeError('Illegal invocation');
      return Promise.resolve(new Response(JSON.stringify({data:[{id:'openai/gpt-oss-20b'}],choices:[{message:{content:'Lista'}}]})));
    });
    vi.stubGlobal('fetch',transport);
    try{
      const provider=new GroqProvider({apiKey:'test'});
      expect((await provider.status()).state).toBe('ready');
      expect((await provider.chat(request)).message).toBe('Lista');
      expect(transport).toHaveBeenCalledTimes(2);
    }finally{vi.unstubAllGlobals();}
  });
  it('comprueba el modelo en el catálogo sin usar barras codificadas en una ruta de recurso',async()=>{
    const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({data:[{id:'openai/gpt-oss-20b'}]})));
    expect((await new GroqProvider({apiKey:'test',model:'openai/gpt-oss-20b',transport}).status()).state).toBe('ready');
    expect(transport.mock.calls[0][0]).toBe('https://api.groq.com/openai/v1/models');
  });
  it('no declara disponible un modelo ausente ni una respuesta de catálogo inválida',async()=>{
    for(const [body,state] of [[{data:[{id:'otro-modelo'}]},'model-missing'],[null,'offline'],[{},'offline']] as const){
      const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body)));
      expect((await new GroqProvider({apiKey:'test',transport}).status()).state).toBe(state);
    }
  });
  it('no llama al proveedor si no hay clave', async () => {
    const transport = vi.fn<typeof fetch>();
    const provider = new GroqProvider({ apiKey: '', transport });
    expect((await provider.status()).state).toBe('not-configured');
    await expect(provider.chat(request)).rejects.toThrow('Configura GROQ_API_KEY');
    expect(transport).not.toHaveBeenCalled();
  });
  it('convierte tool calls en propuestas sin ejecutarlas', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: {
      content: null, tool_calls: [
        { function: { name: 'prepare_personal_note', arguments: JSON.stringify({ title: 'Mi proyecto', text: 'Un primer paso.' }) } },
        { function: { name: 'execute_code', arguments: '{}' } },
      ],
    } }] })));
    const result = await new GroqProvider({ apiKey: 'test-secret-not-real', transport }).chat(request);
    expect(result.provider).toBe('groq');
    expect(result.proposals).toHaveLength(1);
    expect(result).not.toHaveProperty('apiKey');
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][0]).toBe('https://api.groq.com/openai/v1/chat/completions');
  });
  it('no cambia de proveedor ni reintenta al agotar cuota', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(new GroqProvider({ apiKey: 'test', transport }).chat(request)).rejects.toThrow('cuota de Groq');
    expect(transport).toHaveBeenCalledTimes(1);
  });
});

/** Ronda EE: el brazo de reconocimiento del modo duplex, con la clave y el modelo solo del lado del servidor. */
const dictado = (bytes = 4096): Uint8Array<ArrayBuffer> => new Uint8Array(bytes);

describe('Groq oye el dictado del duplex', () => {
  it('no sube audio a ningún lado si falta la clave', async () => {
    const transport = vi.fn<typeof fetch>();
    await expect(new GroqProvider({ apiKey: '', transport }).transcribe(dictado(), 'audio/webm')).rejects.toThrow('Configura GROQ_API_KEY');
    expect(transport).not.toHaveBeenCalled();
  });
  it('rechaza el contenedor que no sabe oír antes de llamar', async () => {
    const transport = vi.fn<typeof fetch>();
    const error = await new GroqProvider({ apiKey: 'test', transport }).transcribe(dictado(), 'video/webm').catch(e => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.statusCode).toBe(415);
    expect(transport).not.toHaveBeenCalled();
  });
  it('pone techo y suelo al cuerpo del viaje', async () => {
    const transport = vi.fn<typeof fetch>();
    const provider = new GroqProvider({ apiKey: 'test', transport });
    for (const bytes of [0, 4 * 1024 * 1024 + 1]) {
      const error = await provider.transcribe(dictado(bytes), 'audio/webm').catch(e => e);
      expect(error.statusCode).toBe(413);
    }
    expect(transport).not.toHaveBeenCalled();
  });
  it('manda el audio como archivo y el modelo que trae la configuración', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ text: '  apaga la luz del pasillo  ' })));
    const text = await new GroqProvider({ apiKey: 'test-secret-not-real', sttModel: 'whisper-large-v3', transport }).transcribe(dictado(), 'audio/webm;codecs=opus');
    expect(text).toBe('apaga la luz del pasillo');
    expect(transport.mock.calls[0][0]).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
    const init = transport.mock.calls[0][1] as RequestInit & { body: FormData };
    expect(init.headers).toEqual({ Authorization: 'Bearer test-secret-not-real' });
    expect(init.body.get('model')).toBe('whisper-large-v3');
    expect(init.body.get('response_format')).toBe('json');
    const file = init.body.get('file') as File;
    expect(file.name).toBe('dictado.webm');
    expect(file.type).toBe('audio/webm');
  });
  it('no deja que hablar valga más que escribir', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ text: 'a'.repeat(9000) })));
    expect(await new GroqProvider({ apiKey: 'test', transport }).transcribe(dictado(), 'audio/mp4')).toHaveLength(4000);
  });
  it('traduce el rechazo de Groq sin reintentar ni cambiar de proveedor', async () => {
    const cases: [number, string][] = [
      [429, 'cuota de Groq'], [401, 'Groq rechazó la clave'], [404, 'modelo de dictado no está disponible'], [500, 'Groq no pudo oír el dictado'],
    ];
    for (const [status, frase] of cases) {
      const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status }));
      const error = await new GroqProvider({ apiKey: 'test', transport }).transcribe(dictado(), 'audio/webm').catch(e => e);
      expect(error).toBeInstanceOf(ProviderError);
      expect(error.message).toContain(frase);
      expect(transport).toHaveBeenCalledTimes(1);
    }
    const roto = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ text: null })));
    expect((await new GroqProvider({ apiKey: 'test', transport: roto }).transcribe(dictado(), 'audio/webm').catch(e => e)).statusCode).toBe(502);
    const caido = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'));
    expect((await new GroqProvider({ apiKey: 'test', transport: caido }).transcribe(dictado(), 'audio/webm').catch(e => e)).message).toContain('Revisa la conexión');
  });
  it('corta la espera cuando quien dicta cierra la pantalla', async () => {
    const control = new AbortController();
    control.abort();
    const transport = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      if ((init?.signal as AbortSignal)?.aborted) throw new DOMException('aborted', 'AbortError');
      return new Response(JSON.stringify({ text: 'nunca' }));
    });
    const error = await new GroqProvider({ apiKey: 'test', transport }).transcribe(dictado(), 'audio/webm', control.signal).catch(e => e);
    expect(error.statusCode).toBe(499);
    expect(error.message).toBe('Solicitud cancelada.');
  });
});
