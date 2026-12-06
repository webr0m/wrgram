import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app';
import type { TelegramWebConfig } from './config';
import { hashSessionToken, TelegramSessionManager } from './sessions';
import { TelegramGatewayError, type TdlibSession } from './tdlib';
import type { TelegramWebGateway } from './routes';
import { WebUploadStore } from './web-uploads';
import { WebImageStore } from './web-images';

const config: TelegramWebConfig = {
  apiId: 1,
  apiHash: 'a'.repeat(32),
  dataDir: join(tmpdir(), 'wrgram-routes-test'),
  secureCookies: false,
  sessionTtlMs: 60_000,
  authTtlMs: 10_000,
  maxSessions: 4,
  maxSessionsPerIp: 4,
  persist: false,
  dbKey: null,
};

function fakeSession(directory = tmpdir()) {
  const auth = { enabled: true, active: true, step: 'phone' as const };
  let uploads: WebUploadStore | undefined; let ageOk = true; // El muro de `NativeBridge.java:166`: las pruebas lo levantan y lo bajan con `denyAge()`.
  const session = {
    lastSeen: Date.now(),
    wallet: () => ({ premium: false, stars: 0, nanostars: 0 }),
    authSnapshot: () => auth,
    open: vi.fn(async () => undefined),
    resume: vi.fn(async () => auth),
    dispose: vi.fn(async () => undefined),
    loginPhone: vi.fn(async () => ({ ...auth, step: 'code' as const, codeType: 'SMS', codeLength: 5 })),
    loginCode: vi.fn(async () => ({ ...auth, step: 'password' as const })),
    loginEmail: vi.fn(async () => ({ ...auth, step: 'emailCode' as const, emailPattern: 'r*_@d***.com', codeLength: 6 })),
    loginEmailCode: vi.fn(async () => ({ ...auth, step: 'ready' as const, accountId: '42', displayName: 'Ana' })),
    loginPassword: vi.fn(async () => ({ ...auth, step: 'ready' as const, accountId: '42', displayName: 'Ana' })),
    getChats: vi.fn(async () => ({ items: [], nextCursor: null })),
    getMessages: vi.fn(async () => ({ items: [], nextCursor: null })),
    sendMessage: vi.fn(async () => ({ id: '42/1/1' })),
    markRead: vi.fn(async () => undefined),
    setTyping: vi.fn(async () => undefined),
    stateSnapshot: vi.fn(() => ({ selfId: '42', chats: [], messages: [], access: { checked: true } })),
    selectChatList: vi.fn(async () => ({ chats: [] })),
    moreChats: vi.fn(async () => ({ chats: [] })),
    searchChats: vi.fn(() => []),
    openChat: vi.fn(async () => undefined),
    loadOlder: vi.fn(async () => true),
    refreshHistory: vi.fn(async () => ({ messages: [] })),
    readActive: vi.fn(async () => ({ chats: [] })),
    sendText: vi.fn(async () => ({ messages: [] })),
    setActiveTyping: vi.fn(async () => undefined),
    getConnectionState: vi.fn(() => 'connected' as const), subscribe: vi.fn(() => () => undefined),
    streamCount: 0, publishMedia: vi.fn(() => undefined), readWebMedia: vi.fn(async (_id: number): Promise<{ bytes?: Buffer; path?: string; mime: string; size?: number }> => ({ bytes: Buffer.from([255, 216, 255, 224]), mime: 'image/jpeg' })),
    uploads: () => (uploads ??= new WebUploadStore(join(directory, 'fake-session'))), age: () => ({ allowed: () => ageOk, state: () => ({ checked: true, allowed: ageOk, blocked: false, expiresAt: 0 }) }), denyAge: () => { ageOk = false; },
  };
  return session as unknown as TdlibSession & typeof session;
}

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true });
});

async function enabledApp(opciones: { persist?: boolean; webOrigin?: string } = {}) {
  const persist = opciones.persist === true;
  const directory = await mkdtemp(join(tmpdir(), 'wrgram-routes-'));
  directories.push(directory);
  const session = fakeSession(directory);
  const webConfig: TelegramWebConfig = persist
    ? { ...config, dataDir: directory, webOrigin: opciones.webOrigin, persist: true, dbKey: 's'.repeat(24) }
    : { ...config, dataDir: directory, webOrigin: opciones.webOrigin };
  const manager = new TelegramSessionManager(webConfig, {
    cleanupOrphans: true,
    factory: () => session,
  });
  const gateway: TelegramWebGateway = { enabled: true, config: webConfig, manager, close: () => manager.close() };
  const app = buildApp({ logger: false, telegram: gateway });
  return { app, session, directory };
}

async function createCookie(app: Awaited<ReturnType<typeof enabledApp>>['app']): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/telegram/session',
    headers: { 'x-wrgram-client': 'web' },
  });
  expect(response.statusCode).toBe(200);
  const setCookie = response.headers['set-cookie'];
  expect(setCookie).toBeDefined();
  return String(Array.isArray(setCookie) ? setCookie[0] : setCookie).split(';')[0];
}

describe('rutas web de Telegram', () => {
  it('separa el presupuesto RPC de dos sesiones válidas detrás del mismo túnel',async()=>{
    const {app}=await enabledApp();
    try{
      const one=await createCookie(app),two=await createCookie(app);
      const rpc=(cookie:string)=>app.inject({method:'POST',url:'/v1/telegram/rpc',headers:{cookie,'x-wrgram-client':'web'},payload:{id:'1',method:'state',params:{}}});
      for(let index=0;index<240;index++)expect((await rpc(one)).statusCode).toBe(200);
      expect((await rpc(one)).statusCode).toBe(429);
      expect((await rpc(two)).statusCode).toBe(200);
      expect((await rpc('wrgram_tg=invalid')).statusCode).toBe(401);
    }finally{await app.close();}
  });
  it('mantiene el modo desactivado sin abrir sesiones', async () => {
    const app = buildApp({ logger: false, telegram: false });
    const status = await app.inject({ method: 'GET', url: '/v1/telegram/status' });
    expect(status.statusCode).toBe(200);
    expect(status.json()).toMatchObject({ enabled: false });
    const session = await app.inject({ method: 'POST', url: '/v1/telegram/session', headers: { 'x-wrgram-client': 'web' } });
    expect(session.statusCode).toBe(503);
    await app.close();
  });

  it('exige el cliente web y crea una cookie HttpOnly', async () => {
    const { app } = await enabledApp();
    expect((await app.inject({ method: 'POST', url: '/v1/telegram/session' })).statusCode).toBe(403);
    expect((await app.inject({
      method: 'POST', url: '/v1/telegram/session',
      headers: { 'x-wrgram-client': 'web', origin: 'https://evil.example' },
    })).statusCode).toBe(403);
    const cookie = await createCookie(app);
    expect(cookie).toMatch(/^wrgram_tg=/);
    await app.close();
  });

  it('exige el origen público configurado en las escrituras detrás del túnel', async () => {
    const webOrigin = 'https://wrgram.webrom.cc';
    const { app } = await enabledApp({ webOrigin });
    const post = (origin?: string) => app.inject({
      method: 'POST',
      url: '/v1/telegram/session',
      headers: { host: 'tg.wrgram.webrom.cc', 'x-wrgram-client': 'web', ...(origin ? { origin } : {}) },
    });
    expect((await post()).statusCode).toBe(403);
    expect((await post('https://tg.wrgram.webrom.cc')).statusCode).toBe(403);
    expect((await post(webOrigin)).statusCode).toBe(200);
    await app.close();
  });

  it('mantiene la sesión, valida el teléfono y permite cerrar', async () => {
    const { app, session } = await enabledApp();
    const cookie = await createCookie(app);
    const active = await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(active.json()).toMatchObject({ active: true, auth: { step: 'phone' } });

    const invalid = await app.inject({
      method: 'POST', url: '/v1/telegram/login/phone',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { phone: '12345' },
    });
    expect(invalid.statusCode).toBe(400);

    const valid = await app.inject({
      method: 'POST', url: '/v1/telegram/login/phone',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { phone: '+34 600 111 222' },
    });
    expect(valid.statusCode).toBe(200);
    expect(valid.json().auth.step).toBe('code');
    expect(session.loginPhone).toHaveBeenCalledWith('+34600111222');

    const logout = await app.inject({
      method: 'POST', url: '/v1/telegram/session/logout',
      headers: { cookie, 'x-wrgram-client': 'web' },
    });
    expect(logout.json()).toEqual({ ok: true });
    expect(session.dispose).toHaveBeenCalledOnce();
    const closed = await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(closed.json().active).toBe(false);
    await app.close();
  });

  // Ronda EJ: `/v1/telegram/login/email` y `/login/email-code` son las dos rutas que faltaban para que el
  // acceso por correo tuviera por aquí el mismo camino que ya tiene por el rpc.
  it('las dos rutas de correo normalizan y aceptan lo que acepta el puente', async () => {
    const { app, session } = await enabledApp();
    const cookie = await createCookie(app);
    const malFormado = await app.inject({
      method: 'POST', url: '/v1/telegram/login/email',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { email: 'rocio' },
    });
    expect(malFormado.statusCode).toBe(400);
    expect(malFormado.json()).toMatchObject({ message: 'Escribe una dirección de correo válida.' });
    expect(session.loginEmail).not.toHaveBeenCalled();

    const enviado = await app.inject({
      method: 'POST', url: '/v1/telegram/login/email',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { email: ' RoCio@Dominio.COM ' },
    });
    expect(enviado.statusCode).toBe(200);
    expect(enviado.json().auth).toMatchObject({ step: 'emailCode', emailPattern: 'r*_@d***.com', codeLength: 6 });
    expect(session.loginEmail).toHaveBeenCalledWith('rocio@dominio.com');

    const vacio = await app.inject({
      method: 'POST', url: '/v1/telegram/login/email-code',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { code: '   ' },
    });
    expect(vacio.statusCode).toBe(400);
    expect(vacio.json()).toMatchObject({ message: 'Escribe el código que recibiste por correo.' });

    const confirmad = await app.inject({
      method: 'POST', url: '/v1/telegram/login/email-code',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { code: ' 4KD92 ' },
    });
    expect(confirmad.statusCode).toBe(200);
    expect(confirmad.json().auth.step).toBe('ready');
    expect(session.loginEmailCode).toHaveBeenCalledWith('4KD92');
    await app.close();
  });

  it('valida mensajes y no acepta chat IDs arbitrarios', async () => {
    const { app } = await enabledApp();
    const cookie = await createCookie(app);
    const empty = await app.inject({
      method: 'POST', url: '/v1/telegram/chats/123/messages',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { text: '   ' },
    });
    expect(empty.statusCode).toBe(400);
    const invalid = await app.inject({
      method: 'POST', url: '/v1/telegram/chats/abc/messages',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { text: 'Hola' },
    });
    expect(invalid.statusCode).toBe(400);
    await app.close();
  });

  it('niega por su nombre en la ruta rpc lo que el corte 1 no sirve', async () => {
    const { app } = await enabledApp();
    expect((await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      payload: { id: '1', method: 'chats.list', params: {} },
    })).statusCode).toBe(403);
    const cookie = await createCookie(app);
    const negado = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '7', method: 'attachment.pick', params: {} },
    });
    expect(negado.statusCode).toBe(400);
    expect(negado.json()).toEqual({ id: '7', error: '«attachment.pick» no está disponible en el cliente web.', name: 'metodo_no_implementado' });
    const servido = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '8', method: 'chats.list', params: {} },
    });
    expect(servido.statusCode).toBe(200);
    expect(servido.json()).toEqual({ id: '8', result: true });
    const inicial = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '9', method: 'state', params: {} },
    });
    expect(inicial.json()).toEqual({
      id: '9', result: { selfId: '42', chats: [], messages: [], access: { checked: true } },
    });
    await app.close();
  });

  it('revive la sesión desde la base guardada cuando el servidor reinició', async () => {
    const token = 'abcdefghijklmnopqrstuvwxyz012345';
    const cookie = `wrgram_tg=${token}`;
    const { app, session, directory } = await enabledApp({ persist: true });
    await mkdir(join(directory, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
    const rpc = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '1', method: 'chats.list', params: {} },
    });
    expect(rpc.statusCode).toBe(200);
    const sondeo = await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(sondeo.json()).toMatchObject({ active: true, auth: { step: 'phone' } });
    expect(String(sondeo.headers['set-cookie'])).toContain(cookie);
    expect(session.resume).toHaveBeenCalledOnce();
    await app.close();

    const sinPersistir = await enabledApp();
    await mkdir(join(sinPersistir.directory, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
    const descartado = await sinPersistir.app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(descartado.json()).toEqual({ enabled: true, active: false });
    expect(sinPersistir.session.resume).not.toHaveBeenCalled();
    await sinPersistir.app.close();
  });

  it('recupera una miniatura del disco al publicar el snapshot tras reconectar', async () => {
    const { app, session, directory } = await enabledApp();
    const cookie = await createCookie(app);
    const files = join(directory, 'files');
    const photoPath = join(files, 'thumbnail.png');
    const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lYQAAAAASUVORK5CYII=', 'base64');
    await mkdir(files);
    await writeFile(photoPath, bytes);
    const file = { size: bytes.length, local: { is_downloading_completed: true, path: photoPath } };
    const getFile = vi.fn(async () => file);
    const images = new WebImageStore(directory, getFile);
    session.publishMedia.mockImplementation((value?: unknown) => { images.rememberTree(value); });
    session.readWebMedia.mockImplementation(id => images.read(id));
    const media = { id: 1370, kind: 'image', mime: 'image/png', name: 'Miniatura', ready: true };
    const state = { selfId: '42', chats: [], messages: [{ id: '42/1/1', media }], access: { checked: true }, mediaReady: [media.id] };
    session.stateSnapshot.mockReturnValue(state as unknown as ReturnType<typeof session.stateSnapshot>);
    const address = await app.listen({ host: '127.0.0.1', port: 0 });
    const controller = new AbortController();
    try {
      const path = `${address}/v1/telegram/media/${media.id}`;
      expect((await fetch(path, { headers: { cookie } })).status).toBe(404);
      expect(getFile).not.toHaveBeenCalled();
      const response = await fetch(`${address}/v1/telegram/updates`, { headers: { cookie }, signal: controller.signal });
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/event-stream');
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let text = '';
      while (!text.includes('"type":"state"')) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += decoder.decode(chunk.value, { stream: true });
      }
      const frames = text.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)));
      expect(frames.map(frame => frame.type)).toEqual(['auth', 'connection', 'state']);
      expect(frames[2].state).toEqual(state);
      expect(frames[2].snapshot).toBe(true);
      expect(session.stateSnapshot).toHaveBeenCalledOnce();
      expect(session.publishMedia).toHaveBeenCalledWith(state);
      const thumbnail = await fetch(path, { headers: { cookie } });
      expect(thumbnail.status).toBe(200);
      expect(thumbnail.headers.get('content-type')).toBe('image/png');
      expect(Buffer.from(await thumbnail.arrayBuffer())).toEqual(bytes);
      expect((await fetch(path)).status).toBe(401);
      await reader.cancel();
    } finally {
      controller.abort();
      await app.close();
    }
  });
});

describe('miniaturas web con la cookie de la cuenta', () => {
  it('no sirve imágenes sin sesión y no consulta un archivo en ese caso', async () => {
    const { app, session } = await enabledApp();
    const response = await app.inject({ method: 'GET', url: '/v1/telegram/media/20' });
    expect(response.statusCode).toBe(401);
    expect(session.readWebMedia).not.toHaveBeenCalled();
    expect(response.headers['cache-control']).toBe('no-store');
    await app.close();
  });
  it('devuelve bytes de imagen sin exponer rutas y cacheables solo en el navegador', async () => {
    const { app, session } = await enabledApp();
    const cookie = await createCookie(app);
    const response = await app.inject({ method: 'GET', url: '/v1/telegram/media/20', headers: { cookie } });
    expect(response.statusCode).toBe(200);
    expect(response.rawPayload).toEqual(Buffer.from([255, 216, 255, 224]));
    expect(response.headers['content-type']).toBe('image/jpeg');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(session.readWebMedia).toHaveBeenCalledWith(20);
    await app.close();
  });
  it('ningún identificador fuera de rango llega al puente', async () => {
    const { app, session } = await enabledApp();
    const cookie = await createCookie(app);
    const response = await app.inject({ method: 'GET', url: '/v1/telegram/media/9999999999', headers: { cookie } });
    expect(response.statusCode).toBe(400);
    expect(session.readWebMedia).not.toHaveBeenCalled();
    await app.close();
  });
  // `NativeMediaStore.response` (`NativeMediaStore.java:154-172`) sirve el archivo desde su copia en disco y
  // respeta la raya que pida el WebView; el visor de PDF del navegador no puede leer un archivo si no puede
  // pedir su final, y bufferizarlo entero en el proceso sería tumbar el miniPC por cada pestaña abierta.
  it('un documento sale como flujo con rangos y sin enseñar su ruta', async () => {
    const { app, session, directory } = await enabledApp();
    const body = Buffer.from('%PDF-1.4 · documento de prueba con bytes suficientes para pedir un rango del medio.');
    const file = join(directory, 'informe.pdf');
    await writeFile(file, body);
    session.readWebMedia.mockResolvedValue({ path: file, mime: 'application/pdf', size: body.length });
    const cookie = await createCookie(app);
    const completo = await app.inject({ method: 'GET', url: '/v1/telegram/media/41', headers: { cookie } });
    expect(completo.statusCode).toBe(200);
    expect(completo.headers['accept-ranges']).toBe('bytes');
    expect(completo.headers['content-length']).toBe(String(body.length));
    expect(completo.headers['content-type']).toBe('application/pdf');
    expect(completo.rawPayload).toEqual(body);
    expect(JSON.stringify(completo.headers)).not.toContain(directory);
    const parcial = await app.inject({ method: 'GET', url: '/v1/telegram/media/41', headers: { cookie, range: 'bytes=5-9' } });
    expect(parcial.statusCode).toBe(206);
    expect(parcial.headers['content-range']).toBe(`bytes 5-9/${body.length}`);
    expect(parcial.headers['content-length']).toBe('5');
    expect(parcial.rawPayload).toEqual(body.subarray(5, 10));
    const final = await app.inject({ method: 'GET', url: '/v1/telegram/media/41', headers: { cookie, range: 'bytes=-20' } });
    expect(final.statusCode).toBe(206);
    expect(final.rawPayload).toEqual(body.subarray(body.length - 20));
    const fuera = await app.inject({ method: 'GET', url: '/v1/telegram/media/41', headers: { cookie, range: `bytes=${body.length + 40}-` } });
    expect(fuera.statusCode).toBe(416);
    expect(fuera.headers['content-range']).toBe(`bytes */${body.length}`);
    await app.close();
  });
  it('un documento sin copia descargada se niega con la frase de Android, no con una ruta', async () => {
    const { app, session } = await enabledApp();
    session.readWebMedia.mockRejectedValue(new TelegramGatewayError(503, 'Descarga primero el archivo.'));
    const cookie = await createCookie(app);
    const response = await app.inject({ method: 'GET', url: '/v1/telegram/media/41', headers: { cookie } });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ message: 'Descarga primero el archivo.' });
    await app.close();
  });
});

describe('subida de archivos desde la web', () => {
  const jpeg = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1]);
  const headers = (cookie: string, extra: Record<string, string> = {}) => ({
    cookie, 'x-wrgram-client': 'web', 'content-type': 'application/octet-stream', ...extra,
  });

  it('devuelve el vale y guarda las bytes sin enseñar la ruta', async () => {
    const { app, directory } = await enabledApp();
    const cookie = await createCookie(app);
    const response = await app.inject({
      method: 'POST', url: '/v1/telegram/upload', payload: jpeg,
      headers: headers(cookie, {
        'x-wrgram-name': encodeURIComponent('foto de playa.jpg'),
        'x-wrgram-mime': 'application/x-msdownload',
        'x-wrgram-width': '1600', 'x-wrgram-height': '900',
      }),
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    // El tipo manda sobre lo declarado: un exe renombrado no cuela la clase.
    expect(body).toMatchObject({ name: 'foto de playa.jpg', mime: 'image/jpeg', kind: 'photo', size: jpeg.length, width: 1600, height: 900 });
    expect(response.body).not.toContain(directory);
    const files = await readdir(join(directory, 'fake-session', 'uploads'));
    expect(files).toEqual([`${body.token}.jpg`]);
    await app.close();
  });

  it('la nota de voz entra por sus dos cabeceras y sale de la clase voz', async () => {
    const { app, directory } = await enabledApp();
    const cookie = await createCookie(app);
    const m4a = Buffer.concat([Buffer.from([0, 0, 0, 32]), Buffer.from('ftypM4A ', 'ascii'), Buffer.alloc(2_048, 4)]);
    const ok = await app.inject({
      method: 'POST', url: '/v1/telegram/upload', payload: m4a,
      headers: headers(cookie, {
        'x-wrgram-name': encodeURIComponent('Nota de voz.m4a'), 'x-wrgram-mime': 'audio/mp4',
        'x-wrgram-voice': '1', 'x-wrgram-duration': '9', 'x-wrgram-waveform': 'Hgs=',
      }),
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ kind: 'voiceNote', mime: 'audio/mp4', duration: 9, name: 'Nota de voz.m4a' });
    // La forma viaja hasta TDLib pero no hace falta devolvérsela al navegador: la midió él.
    expect(ok.json()).not.toHaveProperty('waveform');
    expect(await readdir(join(directory, 'fake-session', 'uploads'))).toEqual([`${ok.json().token}.m4a`]);
    // Un webm del `MediaRecorder` de Chrome no es nota de voz: se rebate en la subida, no al enviar.
    const webm = await app.inject({
      method: 'POST', url: '/v1/telegram/upload', payload: m4a,
      headers: headers(cookie, { 'x-wrgram-mime': 'video/webm', 'x-wrgram-voice': '1' }),
    });
    expect(webm.statusCode).toBe(400);
    expect(webm.json().message).toMatch(/OGG\/Opus, MP3 o M4A/);
    await app.close();
  });

  it('exige el cliente web y una sesión antes de escribir en el disco', async () => {
    const { app } = await enabledApp();
    const cookie = await createCookie(app);
    expect((await app.inject({ method: 'POST', url: '/v1/telegram/upload', payload: jpeg, headers: { 'content-type': 'application/octet-stream' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/v1/telegram/upload', payload: jpeg, headers: headers('wrgram_tg=nope') })).statusCode).toBe(401);
    // Un cuerpo que no son bytes se rebate: la ruta no reinterpreta un json como archivo.
    const json = await app.inject({ method: 'POST', url: '/v1/telegram/upload', payload: JSON.stringify({ hola: 1 }), headers: headers(cookie, { 'content-type': 'application/json' }) });
    expect(json.statusCode).toBe(400);
    expect(json.json().message).toMatch(/bytes/);
    await app.close();
  });

  it('un archivo vacío no reserva sitio', async () => {
    const { app, directory } = await enabledApp();
    const cookie = await createCookie(app);
    const response = await app.inject({ method: 'POST', url: '/v1/telegram/upload', payload: Buffer.alloc(0), headers: headers(cookie) });
    expect(response.statusCode).toBe(400);
    await app.close();
    expect(await readdir(join(directory, 'fake-session')).catch(() => [])).toEqual([]);
  });

  it('el acceso web omite la declaración regional sin saltarse la cookie o el origen', async () => {
    const { app, session } = await enabledApp();
    const cookie = await createCookie(app);
    session.denyAge();
    expect((await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: headers(cookie) })).json())
      .toMatchObject({ access: { checked: true, allowed: true, blocked: false, expiresAt: 0 } });
    const login = await app.inject({ method: 'POST', url: '/v1/telegram/login/phone', payload: { phone: '+34600111222' }, headers: headers(cookie, { 'content-type': 'application/json' }) });
    expect(login.statusCode).toBe(200);
    expect(session.loginPhone).toHaveBeenCalledWith('+34600111222');
    const chats = await app.inject({ method: 'GET', url: '/v1/telegram/chats', headers: headers(cookie) });
    expect(chats.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/v1/telegram/chats' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/v1/telegram/login/phone', payload: { phone: '+34600111222' }, headers: { ...headers(cookie, { 'content-type': 'application/json' }), origin: 'https://evil.example' } })).statusCode).toBe(403);
    await app.close();
  });
  it('el cambio de método nunca cierra una sesión ya autenticada', async () => {
    const { app, session } = await enabledApp();
    const cookie = await createCookie(app);
    vi.spyOn(session, 'authSnapshot').mockReturnValue({ step: 'ready' } as never);
    const response = await app.inject({ method: 'POST', url: '/v1/telegram/session/logout', payload: { onlyPending: true }, headers: headers(cookie, { 'content-type': 'application/json' }) });
    expect(response.statusCode).toBe(409);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(session.dispose).not.toHaveBeenCalled();
    await app.close();
  });
});

describe('transferencias web con la cuenta autenticada', () => {
  const json = (cookie: string) => ({ cookie, 'content-type': 'application/json', 'x-wrgram-client': 'web' });
  it('exige autenticación real y rechaza una marca Premium inventada por el navegador', async () => {
    const { app, session } = await enabledApp(); const cookie = await createCookie(app);
    expect((await app.inject({ method: 'GET', url: '/v1/telegram/transfers/limits', headers: { cookie } })).statusCode).toBe(401);
    vi.spyOn(session, 'authSnapshot').mockReturnValue({ step: 'ready' } as never);
    const limits = await app.inject({ method: 'GET', url: '/v1/telegram/transfers/limits', headers: { cookie } });
    expect(limits.json()).toMatchObject({ download: 4000 * 1024 ** 2, upload: 2000 * 1024 ** 2 - 1, chunkSize: 16 * 1024 ** 2, premium: false });
    const large = await app.inject({ method: 'POST', url: '/v1/telegram/upload/start', headers: json(cookie), payload: { name: 'archivo', size: 3 * 1024 ** 3, premium: true } });
    expect(large.statusCode).toBe(413);
    const origin = await app.inject({ method: 'POST', url: '/v1/telegram/upload/start', headers: { ...json(cookie), origin: 'https://evil.example' }, payload: { name: 'archivo', size: 2 } });
    expect(origin.statusCode).toBe(403); await app.close();
  });
  it('recibe bloques, confirma el adjunto y permite descartarlo sin enviar mensajes a Telegram', async () => {
    const { app, session } = await enabledApp(); const cookie = await createCookie(app);
    vi.spyOn(session, 'authSnapshot').mockReturnValue({ step: 'ready' } as never);
    const start = await app.inject({ method: 'POST', url: '/v1/telegram/upload/start', headers: json(cookie), payload: { name: 'archivo.txt', mime: 'text/plain', size: 6 } });
    expect(start.statusCode).toBe(200); const token = start.json().token;
    const oversized = await app.inject({ method: 'POST', url: `/v1/telegram/upload/${token}/chunk?offset=0`, headers: { ...json(cookie), 'content-type': 'application/octet-stream' }, payload: Buffer.alloc(16 * 1024 ** 2 + 1) });
    expect(oversized.statusCode).toBe(413);
    const chunk = await app.inject({ method: 'POST', url: `/v1/telegram/upload/${token}/chunk?offset=0`, headers: { ...json(cookie), 'content-type': 'application/octet-stream' }, payload: Buffer.from('prueba') });
    expect(chunk.statusCode).toBe(200); expect(chunk.json().received).toBe(6);
    const finish = await app.inject({ method: 'POST', url: `/v1/telegram/upload/${token}/finish`, headers: json(cookie), payload: {} });
    expect(finish.statusCode).toBe(200); expect(finish.json()).toMatchObject({ token, size: 6, kind: 'document' });
    expect(finish.json()).not.toHaveProperty('path');
    const cancel = await app.inject({ method: 'POST', url: `/v1/telegram/upload/${token}/cancel`, headers: json(cookie), payload: {} });
    expect(cancel.statusCode).toBe(200); expect(session.uploads().get(token)).toBeUndefined();
    await app.close();
  });
});
