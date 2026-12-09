import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelInfo, Options, Query } from '@qoder-ai/qoder-agent-sdk';
import { QoderProvider } from './qoder';

const request = { provider: 'qoder', consent: true, messages: [{ role: 'user', content: 'Una idea propia' }] } as const;
const models = [{ value: 'specific-model', displayName: 'Specific model', description: '', isEnabled: true, isFree: true, priceFactor: 0 }] satisfies ModelInfo[];
const instances: QoderProvider[] = [];
afterEach(async () => { await Promise.all(instances.splice(0).map(provider => provider.close())); vi.unstubAllEnvs(); });

function setup(catalog: ModelInfo[] = models, error?: Error, authMode: 'pat' | 'service-account' = 'service-account', model = 'specific-model') {
  let options: Options | undefined;
  const generate = vi.fn();
  const close = vi.fn(async () => {});
  const getAvailableModels = vi.fn(async () => catalog);
  const query = vi.fn((params: { options?: Options }) => {
    options = params.options;
    const iterator = (async function* () {
      if (error) throw error;
      await options!.resolveModel!({ purpose: 'main', turnIndex: 0, sessionId: 'isolated', availableModels: catalog });
      generate();
      yield { type: 'result', subtype: 'success', is_error: false, result: 'Una respuesta.' };
    })();
    return Object.assign(iterator, { getAvailableModels, close }) as unknown as Query;
  });
  const sdk = { query, accessToken: vi.fn(() => ({ type: 'accessToken' })), serviceAccount: vi.fn(() => ({ type: 'serviceAccount' })), shutdownDaemon: vi.fn(async () => {}) };
  const load = vi.fn(async () => sdk) as unknown as () => Promise<Pick<typeof import('@qoder-ai/qoder-agent-sdk'), 'query' | 'accessToken' | 'serviceAccount' | 'shutdownDaemon'>>;
  const provider = new QoderProvider({ enabled: true, key: 'test-only-service-key', pat: 'test-only-personal-token', authMode, model, load });
  instances.push(provider);
  return { provider, sdk, load, generate, getAvailableModels, close, options: () => options! };
}

describe('Qoder independiente y sin coste autorizado', () => {
  it('autentica con PAT explícito sin convertirlo en clave de servicio ni heredar secretos en el entorno', async () => {
    vi.stubEnv('QODER_PERSONAL_ACCESS_TOKEN', 'different-test-personal-token');
    vi.stubEnv('QODER_SERVICE_ACCOUNT_KEY', 'different-test-service-key');
    const test = setup(models, undefined, 'pat');
    expect(test.provider.personalOnly).toBe(true);
    expect((await test.provider.status()).state).toBe('ready');
    expect(test.generate).not.toHaveBeenCalled();
    expect(await test.provider.chat({ ...request, messages: [...request.messages] })).toMatchObject({ provider: 'qoder' });
    expect(test.sdk.accessToken).toHaveBeenCalledWith('test-only-personal-token');
    expect(test.sdk.serviceAccount).not.toHaveBeenCalled();
    expect(test.options().env).not.toHaveProperty('QODER_PERSONAL_ACCESS_TOKEN');
    expect(test.options().env).not.toHaveProperty('QODER_SERVICE_ACCOUNT_KEY');
    expect(JSON.stringify(test.options().env)).not.toContain('test-personal-token');
  });
  it('el modo PAT lee solo su variable privada y permite consultar el catálogo sin habilitar generación', async () => {
    vi.stubEnv('WRGRAM_QODER_AUTH_MODE', 'pat');
    vi.stubEnv('QODER_PERSONAL_ACCESS_TOKEN', 'test-env-personal-token');
    const test = setup();
    const provider = new QoderProvider({ enabled: false, load: test.load });
    instances.push(provider);
    expect((await provider.status()).state).toBe('not-configured');
    expect(await provider.catalog()).toHaveLength(1);
    expect(test.sdk.accessToken).toHaveBeenCalledWith('test-env-personal-token');
    expect(test.sdk.serviceAccount).not.toHaveBeenCalled();
    expect(test.generate).not.toHaveBeenCalled();
  });
  it('no cambia de identidad cuando falta la credencial del modo elegido', async () => {
    const load = vi.fn();
    const pat = new QoderProvider({ authMode: 'pat', enabled: true, pat: '', key: 'test-only-service-key', model: 'specific-model', load });
    const service = new QoderProvider({ authMode: 'service-account', enabled: true, key: '', pat: 'test-only-personal-token', model: 'specific-model', load });
    for (const provider of [pat, service]) {
      expect((await provider.status()).state).toBe('not-configured');
      await expect(provider.chat({ ...request, messages: [...request.messages] })).rejects.toMatchObject({ statusCode: 503 });
    }
    await expect(pat.catalog()).rejects.toThrow('QODER_PERSONAL_ACCESS_TOKEN');
    expect(load).not.toHaveBeenCalled();
  });
  it('rechaza un modo de autenticación desconocido sin usar el login local', () => {
    vi.stubEnv('WRGRAM_QODER_AUTH_MODE', 'desktop');
    expect(() => new QoderProvider()).toThrow('WRGRAM_QODER_AUTH_MODE');
  });
  it('no carga SDK, consulta catálogo ni genera si está deshabilitado o incompleto', async () => {
    const load = vi.fn();
    const provider = new QoderProvider({ enabled: false, key: 'test-only', model: 'specific-model', load });
    expect((await provider.status()).state).toBe('not-configured');
    await expect(provider.chat({ ...request, messages: [...request.messages] })).rejects.toMatchObject({ statusCode: 503 });
    expect(load).not.toHaveBeenCalled();
  });
  it('consulta el catálogo sin enviar mensaje ni iniciar inferencia', async () => {
    const test = setup();
    expect(await test.provider.status()).toMatchObject({ provider: 'qoder', state: 'ready', pricing: 'account-quota' });
    expect(test.getAvailableModels).toHaveBeenCalledOnce();
    expect(test.getAvailableModels).toHaveBeenCalledWith({ fetchStrategy: 'live' });
    expect(test.generate).not.toHaveBeenCalled();
    expect(typeof test.sdk.query.mock.calls[0][0]).toBe('object');
    expect(test.close).toHaveBeenCalledOnce();
    expect(await test.provider.catalog()).toEqual([{ id: 'specific-model', name: 'Specific model', enabled: true, free: true, priceFactor: 0 }]);
    expect(test.generate).not.toHaveBeenCalled();
  });
  it.each([
    [{ ...models[0], isFree: false }],
    [{ ...models[0], isFree: undefined }],
    [{ ...models[0], priceFactor: undefined }],
    [{ ...models[0], priceFactor: 0.16 }],
    [{ ...models[0], isEnabled: false }],
    [{ ...models[0], value: 'different-free-model' }],
    [],
  ].map(catalog => [catalog]))('bloquea cuota/coste ambiguos y no elige otro modelo: %j', async catalog => {
    const test = setup(catalog);
    expect((await test.provider.status()).state).not.toBe('ready');
    await expect(test.provider.chat({ ...request, messages: [...request.messages] })).rejects.toMatchObject({ statusCode: 503 });
    expect(test.generate).not.toHaveBeenCalled();
  });
  it('fija un modelo para cada llamada y desactiva herramientas, disco, configuración heredada y reintentos', async () => {
    vi.stubEnv('GROQ_API_KEY', 'not-for-qoder');
    const test = setup();
    expect(await test.provider.chat({ ...request, messages: [...request.messages] })).toEqual({ provider: 'qoder', model: 'specific-model', message: 'Una respuesta.', proposals: [] });
    expect(test.provider.personalOnly).toBe(false);
    expect(test.sdk.serviceAccount).toHaveBeenCalledWith({ serviceAccountKey: 'test-only-service-key' });
    expect(test.sdk.accessToken).not.toHaveBeenCalled();
    const options = test.options();
    expect(options).toMatchObject({ tools: [], skills: [], plugins: [], agents: {}, mcpServers: {}, settingSources: [], persistSession: false, maxTurns: 1, permissionMode: 'default', settings: { general: { maxAttempts: 1, retryFetchErrors: false } } });
    expect(await options.canUseTool!('Bash', {}, { signal: new AbortController().signal, toolUseID: 'test' })).toMatchObject({ behavior: 'deny', interrupt: true });
    expect(options.env).not.toHaveProperty('GROQ_API_KEY');
    expect(options.env).not.toHaveProperty('QODER_SERVICE_ACCOUNT_KEY');
    expect(options.cwd).not.toBe(process.cwd());
    expect(options).not.toHaveProperty('fallbackModel');
    expect(() => options.resolveModel!({ purpose: 'compact', turnIndex: 0, sessionId: 'x', availableModels: models })).toThrow();
    expect(() => options.resolveModel!({ purpose: 'main', turnIndex: 0, sessionId: 'x', availableModels: [{ ...models[0], priceFactor: 1 }] })).toThrow();
  });
  it('no filtra errores del SDK ni cambia de proveedor al fallar', async () => {
    const test = setup(models, new Error('test-only-service-key secret SAT'));
    await expect(test.provider.chat({ ...request, messages: [...request.messages] })).rejects.not.toThrow(/test-only-service-key|secret SAT/);
    expect(test.generate).not.toHaveBeenCalled();
    expect(test.sdk.query).toHaveBeenCalledOnce();
    expect(test.close).toHaveBeenCalledOnce();
  });
  it('un PAT rechazado detiene la generación sin filtrar el token ni usar la cuenta de servicio', async () => {
    const test = setup(models, new Error('test-only-personal-token expired'), 'pat');
    await expect(test.provider.chat({ ...request, messages: [...request.messages] })).rejects.toMatchObject({ statusCode: 503 });
    await expect(test.provider.chat({ ...request, messages: [...request.messages] })).rejects.not.toThrow(/test-only-personal-token/);
    expect(test.sdk.serviceAccount).not.toHaveBeenCalled();
    expect(test.generate).not.toHaveBeenCalled();
  });
  it.each([
    { ...models[0], isFree: false },
    { ...models[0], priceFactor: undefined },
    { ...models[0], priceFactor: 0.16 },
  ])('mantiene el bloqueo de gasto con PAT: %j', async model => {
    const test = setup([model], undefined, 'pat');
    expect((await test.provider.status()).state).not.toBe('ready');
    await expect(test.provider.chat({ ...request, messages: [...request.messages] })).rejects.toMatchObject({ statusCode: 503 });
    expect(test.generate).not.toHaveBeenCalled();
    expect(test.sdk.serviceAccount).not.toHaveBeenCalled();
  });
  it('rechaza otro proveedor y cancelación previa sin arrancar inferencia', async () => {
    const test = setup();
    await expect(test.provider.chat({ ...request, provider: 'groq', messages: [...request.messages] })).rejects.toMatchObject({ statusCode: 400 });
    await expect(test.provider.chat({ ...request, messages: [...request.messages] }, AbortSignal.abort())).rejects.toMatchObject({ statusCode: 499 });
    expect(test.sdk.query).not.toHaveBeenCalled();
  });
  it('permite Efficient solo por selección explícita y mientras el catálogo lo marque gratis con precio cero', async () => {
    const catalog = [{ ...models[0], value: 'efficient', displayName: 'Efficient' }];
    const test = setup(catalog, undefined, 'pat', 'efficient');
    expect((await test.provider.status()).state).toBe('ready');
    expect(await test.provider.chat({ ...request, messages: [...request.messages] })).toMatchObject({ model: 'efficient' });
    expect(() => test.options().resolveModel!({ purpose: 'main', turnIndex: 1, sessionId: 'x', availableModels: [{ ...catalog[0], isFree: false, priceFactor: 0.1 }] })).toThrow();
  });
  it.each(['auto', 'ultimate', 'performance', 'lite'])('no permite el nivel automático %s', model => {
    expect(() => new QoderProvider({ model })).toThrow('modelo concreto');
  });
});
