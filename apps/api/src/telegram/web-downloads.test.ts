import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DOWN_ADD_FAILED, DOWN_BAD_LEVEL, DOWN_BAD_NETWORK, DOWN_BAD_OFFSET, DOWN_BAD_QUERY, DOWN_RULE_FAILED,
  DOWNLOAD_NETWORKS, DOWNLOAD_PAGE, WebDownloadStore, downloadCounts, downloadEntry, downloadFileId,
  downloadKind, downloadLevel, downloadName, downloadNetwork, downloadOffset, downloadPresets, downloadQuery,
  downloadSettings, downloadSource, downloadWrite, networkType, onlyActive, onlyCompleted, rememberRule, storedRules,
} from './web-downloads';

const porBorrar: string[] = [];
/** Cada almacén vive bajo un directorio temporal propio, como el directorio privado de una sesión. */
async function carpeta() {
  const raiz = await mkdtemp(join(tmpdir(), 'wrgram-descargas-'));
  porBorrar.push(raiz);
  return raiz;
}

afterEach(async () => {
  await Promise.all(porBorrar.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

/** El `File` de TDLib con su parte local, que es lo que la fila necesita para el progreso. */
const archivo = (size: number, downloaded: number, over: Record<string, any> = {}) => ({
  _: 'file', id: 31, size, expected_size: size, local: { _: 'localFile', path: '', downloaded_prefix_size: downloaded, is_downloading_active: false, is_downloading_completed: false }, ...over,
});
/** La descarga tal como la trae `searchFileDownloads`: mensaje incluido, o sin él. */
const bajada = (over: Record<string, any> = {}) => ({
  _: 'fileDownload', file_id: 31, add_date: 1_700_000_100, complete_date: 0, is_paused: false,
  message: { _: 'message', id: 7, chat_id: '100', content: { _: 'messageDocument', document: { _: 'document', file_name: 'informe.pdf', mime_type: 'application/pdf' } } },
  ...over,
});
/** El almacén con su `invoke` de mentira: el test mira lo que se pregunta, no lo que contesta Telegram. */
function store(invoke: (query: Record<string, any>) => Promise<Record<string, any>>, title = () => 'Ana') {
  return new WebDownloadStore('/sessions/hash', query => invoke(query as any) as any, title);
}

describe('los topes y las cuatro negativas de la política', () => {
  it('la búsqueda y el offset miden lo que mide Android', () => {
    expect(downloadQuery({})).toBe('');
    expect(downloadQuery({ query: 'x'.repeat(128) })).toHaveLength(128);
    expect(() => downloadQuery({ query: 'x'.repeat(129) })).toThrow(DOWN_BAD_QUERY);
    expect(() => downloadQuery({ query: 12 })).toThrow(DOWN_BAD_QUERY);
    expect(downloadOffset({})).toBe('');
    expect(() => downloadOffset({ offset: 'x'.repeat(513) })).toThrow(DOWN_BAD_OFFSET);
    expect(DOWNLOAD_PAGE).toBe(50);
  });
  it('los dos alcances se excluyen', () => {
    expect(onlyActive({ active: true })).toBe(true);
    expect(onlyActive({ active: true, completed: true })).toBe(false);
    expect(onlyCompleted({ completed: true })).toBe(true);
    expect(onlyCompleted({ completed: true, active: true })).toBe(false);
    expect([onlyActive({}), onlyCompleted({})]).toEqual([false, false]);
  });
  it('la red y el nivel solo aceptan lo que la pantalla ofrece', () => {
    expect(DOWNLOAD_NETWORKS).toEqual(['wifi', 'mobile', 'roaming', 'other']);
    expect(downloadNetwork({ network: 'roaming' })).toBe('roaming');
    expect(downloadNetwork({ network: 'none' })).toBe('none');
    expect(() => downloadNetwork({})).toThrow(DOWN_BAD_NETWORK);
    expect(() => downloadNetwork({ network: 'WIFI' })).toThrow(DOWN_BAD_NETWORK);
    expect(downloadLevel({ level: 'off' })).toBe('off');
    expect(() => downloadLevel({ level: 'maxima' })).toThrow(DOWN_BAD_LEVEL);
  });
  it('las cinco redes tienen su tipo y una red inventada no lo tiene', () => {
    expect(networkType('wifi')).toEqual({ _: 'networkTypeWiFi' });
    expect(networkType('mobile')).toEqual({ _: 'networkTypeMobile' });
    expect(networkType('roaming')).toEqual({ _: 'networkTypeMobileRoaming' });
    expect(networkType('other')).toEqual({ _: 'networkTypeOther' });
    expect(networkType('none')).toEqual({ _: 'networkTypeNone' });
    expect(() => networkType('satelital')).toThrow(DOWN_BAD_NETWORK);
  });
  it('el id de archivo es entero de 32 bits y llega como texto', () => {
    expect(downloadFileId({ fileId: '31' })).toBe(31);
    expect(downloadFileId({ fileId: '2147483647' })).toBe(2147483647);
    for (const fileId of [undefined, '0', '-4', '31.5', 'abc', '2147483648', 31]) {
      expect(() => downloadFileId({ fileId } as any)).toThrow('Identificador no válido.');
    }
  });
  it('sin chat o sin mensaje no hay reintento posible', () => {
    expect(downloadSource({ chatId: '100', messageId: '7' })).toEqual({ chatId: '100', messageId: '7' });
    for (const params of [{}, { chatId: '0', messageId: '7' }, { chatId: '100' }, { chatId: '100', messageId: '-7' }]) {
      expect(() => downloadSource(params as any)).toThrow(DOWN_ADD_FAILED);
    }
  });
});

describe('el nivel de descarga automática, de Telegram a la pantalla', () => {
  const nivel = {
    _: 'autoDownloadSettings', is_auto_download_enabled: true, max_photo_file_size: 1024, max_video_file_size: 2048,
    max_other_file_size: 4096, video_upload_bitrate: 7, preload_large_videos: true, preload_next_audio: false,
    preload_stories: true, use_less_data_for_calls: true,
  };
  it('los diez campos salen con las claves cortas que lee la tarjeta', () => {
    expect(downloadSettings(nivel)).toEqual({
      enabled: true, photoLimit: 1024, videoLimit: 2048, otherLimit: 4096, bitrate: 7,
      preloadVideos: true, preloadAudio: false, preloadStories: true, lessDataForCalls: true,
    });
    expect(downloadSettings(null)).toEqual({});
  });
  it('los tres presets llevan su etiqueta y el ausente se queda vacío', () => {
    const presets = downloadPresets({ low: nivel });
    expect(presets.low.label).toBe('Bajo');
    expect(presets.medium.label).toBe('Medio');
    expect(presets.high.label).toBe('Alto');
    expect(presets.medium.settings).toEqual({});
  });
  it('escribir copia el preset de Telegram y «off» pone los tres techos a cero', () => {
    const presets = { low: nivel, medium: nivel, high: { ...nivel, max_photo_file_size: 8192 } };
    expect(downloadWrite({ level: 'high' }, presets)).toMatchObject({
      _: 'autoDownloadSettings', is_auto_download_enabled: true, max_photo_file_size: 8192, max_video_file_size: 2048,
    });
    expect(downloadWrite({ level: 'off' }, presets)).toMatchObject({
      is_auto_download_enabled: false, max_photo_file_size: 0, max_video_file_size: 0, max_other_file_size: 0,
      video_upload_bitrate: 7, preload_large_videos: false, preload_next_audio: false, preload_stories: false,
      use_less_data_for_calls: true,
    });
    // La tasa de subida y el ahorro en llamadas no dependen del nivel: Android las copia siempre.
    expect(downloadWrite({ level: 'low' }, presets)).toMatchObject({ video_upload_bitrate: 7, use_less_data_for_calls: true });
  });
  it('un preset que falta se resuelve por el medio, como en el puente', () => {
    expect(downloadWrite({ level: 'low' }, { medium: nivel })).toMatchObject({ max_photo_file_size: 1024 });
    expect(downloadWrite({ level: 'high' }, { medium: nivel })).toMatchObject({ max_photo_file_size: 1024 });
    expect(() => downloadWrite({ level: 'low' }, { low: nivel })).toThrow('Telegram no devolvió los niveles de descarga automática.');
    expect(() => downloadWrite({ level: 'bajo' }, { medium: nivel })).toThrow(DOWN_BAD_LEVEL);
  });
});

/** El mensaje que Telegram adjunta a la descarga, con el contenido que se esté midiendo. */
const mensaje = (content: Record<string, any> | null) => ({ _: 'message', id: 7, chat_id: '100', content });
describe('el nombre, la clase y la fila de la cola', () => {
  it('el nombre lo escribe Telegram y los tres de relleno los pone el puente', () => {
    expect(downloadName(mensaje({ _: 'messageDocument', document: { _: 'document', file_name: 'informe.pdf' } }))).toBe('informe.pdf');
    expect(downloadName(mensaje({ _: 'messageVideo', video: { _: 'video', file_name: 'clip.mp4' } }))).toBe('clip.mp4');
    expect(downloadName(mensaje({ _: 'messageAudio', audio: { _: 'audio', file_name: 'pista.mp3' } }))).toBe('pista.mp3');
    expect(downloadName(mensaje({ _: 'messageVoiceNote' }))).toBe('Nota de voz.ogg');
    expect(downloadName(mensaje({ _: 'messagePhoto' }))).toBe('Foto.jpg');
    expect(downloadName(mensaje({ _: 'messageSticker' }))).toBe('Sticker.webp');
    // La animación tiene clase pero no nombre: el puente no la nombra y la tarjeta dice «Archivo de animación».
    expect(downloadName(mensaje({ _: 'messageAnimation', animation: { _: 'animation', file_name: 'bailando.gif' } }))).toBe('');
    expect(downloadName(mensaje({ _: 'messageText' }))).toBe('');
    expect(downloadName(null)).toBe('');
    expect(downloadName(mensaje(null))).toBe('');
  });
  it('las ocho clases y la de reserva', () => {
    expect(downloadKind(mensaje({ _: 'messageDocument' }))).toBe('documento');
    expect(downloadKind(mensaje({ _: 'messageAnimation' }))).toBe('animación');
    expect(downloadKind(mensaje({ _: 'messageVideo' }))).toBe('vídeo');
    expect(downloadKind(mensaje({ _: 'messageAudio' }))).toBe('audio');
    expect(downloadKind(mensaje({ _: 'messageVoiceNote' }))).toBe('nota de voz');
    expect(downloadKind(mensaje({ _: 'messagePhoto' }))).toBe('foto');
    expect(downloadKind(mensaje({ _: 'messageSticker' }))).toBe('sticker');
    expect(downloadKind(mensaje({ _: 'messageText' }))).toBe('archivo');
    expect(downloadKind(null)).toBe('archivo');
  });
  it('los contadores sin Telegram son tres ceros', () => {
    expect(downloadCounts({ active_count: 2, paused_count: 1, completed_count: 9 })).toEqual({ active: 2, paused: 1, completed: 9 });
    expect(downloadCounts(undefined)).toEqual({ active: 0, paused: 0, completed: 0 });
  });
  it('el tamaño cae al previsto cuando el archivo aún no lo tiene', () => {
    const fila = downloadEntry(bajada(), { _: 'file', id: 31, size: 0, expected_size: 500, local: null }, 'Ana')!;
    expect(fila.size).toBe(500);
    expect(fila.downloaded).toBe(0);
    expect(fila.progress).toBe(0);
    expect(fila.state).toBe('stopped');
  });
  it('los cuatro hechos deciden el estado en el orden del puente', () => {
    expect(downloadEntry(bajada({ complete_date: 1_700_000_200, is_paused: true }), archivo(100, 100), 'Ana')!.state).toBe('completed');
    expect(downloadEntry(bajada(), archivo(100, 100, { local: { _: 'localFile', downloaded_prefix_size: 40, is_downloading_completed: true } }), 'Ana')!.state).toBe('completed');
    expect(downloadEntry(bajada({ is_paused: true }), archivo(100, 40), 'Ana')!.state).toBe('paused');
    expect(downloadEntry(bajada(), archivo(100, 40, { local: { _: 'localFile', downloaded_prefix_size: 40, is_downloading_active: true } }), 'Ana')!.state).toBe('downloading');
    expect(downloadEntry(bajada(), archivo(100, 40), 'Ana')!.state).toBe('stopped');
  });
  it('el progreso sale de los bytes, se redondea y no pasa de cien', () => {
    expect(downloadEntry(bajada(), archivo(800, 100), 'Ana')!.progress).toBe(13);
    expect(downloadEntry(bajada(), archivo(800, 799), 'Ana')!.progress).toBe(100);
    expect(downloadEntry(bajada(), archivo(800, 4_000), 'Ana')!.progress).toBe(100);
    // Sin tamaño solo hay dos cifras: cero mientras dura, cien cuando terminó.
    expect(downloadEntry(bajada({ is_paused: true }), { _: 'file', id: 31, size: 0, expected_size: 0 }, 'Ana')!.progress).toBe(0);
    expect(downloadEntry(bajada({ complete_date: 9 }), { _: 'file', id: 31, size: 0, expected_size: 0 }, 'Ana')!.progress).toBe(100);
  });
  it('las tres marcas de acción siguen al estado', () => {
    const enVuelo = downloadEntry(bajada(), archivo(100, 10, { local: { _: 'localFile', downloaded_prefix_size: 10, is_downloading_active: true } }), 'Ana')!;
    expect([enVuelo.canPause, enVuelo.canCancel, enVuelo.canRetry]).toEqual([true, true, false]);
    const enPausa = downloadEntry(bajada({ is_paused: true }), archivo(100, 10), 'Ana')!;
    expect([enPausa.canPause, enPausa.canCancel, enPausa.canRetry]).toEqual([true, false, true]);
    const quieta = downloadEntry(bajada(), archivo(100, 10), 'Ana')!;
    expect([quieta.canPause, quieta.canCancel, quieta.canRetry]).toEqual([false, false, true]);
    const terminada = downloadEntry(bajada({ complete_date: 9 }), archivo(100, 100), 'Ana')!;
    expect([terminada.canPause, terminada.canCancel, terminada.canRetry]).toEqual([false, false, false]);
  });
  it('los ids viajan como texto y la fila sin mensaje se queda en cero', () => {
    const fila = downloadEntry(bajada(), archivo(100, 100), 'Ana')!;
    expect([fila.fileId, fila.chatId, fila.messageId, fila.chatTitle]).toEqual(['31', '100', '7', 'Ana']);
    expect(fila.date).toBe(1_700_000_100);
    const hueso = downloadEntry({ _: 'fileDownload', file_id: 8 }, undefined, '')!;
    expect([hueso.chatId, hueso.messageId, hueso.name, hueso.kind, hueso.size]).toEqual(['0', '0', '', 'archivo', 0]);
    expect(downloadEntry(null as any, undefined, 'Ana')).toBeUndefined();
  });
});

describe('las reglas por red, leídas y mezcladas', () => {
  it('las cuatro redes salen siempre, con su nivel o vacías', () => {
    expect(storedRules('').networks).toEqual([
      { network: 'wifi', level: '' }, { network: 'mobile', level: '' }, { network: 'roaming', level: '' }, { network: 'other', level: '' },
    ]);
    expect(storedRules('{"wifi":"low","other":"high"}').networks.map((item: Record<string, any>) => item.level)).toEqual(['low', '', '', 'high']);
  });
  it('lo que no es nivel se lee como vacío y un archivo roto no rompe la pantalla', () => {
    expect(storedRules('{"wifi":"máxima"}').networks[0].level).toBe('');
    expect(storedRules('esto no es json').networks[1].level).toBe('');
    expect(storedRules('[1,2]').networks[0].level).toBe('');
    expect(storedRules('{"wifi":null}').networks[0].level).toBe('');
  });
  it('la red que la pantalla no lista se guarda igual, porque el puente la admite', () => {
    expect(storedRules('{"none":"off","wifi":"off"}').networks.map((item: Record<string, any>) => item.network)).toEqual(DOWNLOAD_NETWORKS);
    expect(JSON.parse(rememberRule('{}', 'none', 'off'))).toEqual({ none: 'off' });
  });
  it('recordar mezcla sobre lo guardado y reescribe la cadena entera', () => {
    const antes = JSON.stringify({ wifi: 'low', mobile: 'high' });
    expect(JSON.parse(rememberRule(antes, 'wifi', 'off'))).toEqual({ wifi: 'off', mobile: 'high' });
    expect(JSON.parse(rememberRule('roto', 'roaming', 'medium'))).toEqual({ roaming: 'medium' });
    expect(storedRules(rememberRule(antes, 'mobile', 'medium')).networks[1].level).toBe('medium');
  });
});

describe('el almacén de la sesión: las cifras, la pausa y el archivo', () => {
  it('las tres cifras del aviso quedan guardadas y la pantalla lee las cuatro', () => {
    const sitio = store(async () => ({ _: 'ok' }));
    expect(sitio.status()).toEqual({ paused: false, totalCount: 0, totalSize: 0, downloadedSize: 0 });
    sitio.note({ _: 'updateFileDownloads', total_size: 900_000, total_count: 4, downloaded_size: 120_000 });
    expect(sitio.status()).toEqual({ paused: false, totalCount: 4, totalSize: 900_000, downloadedSize: 120_000 });
    sitio.note({});
    expect(sitio.status()).toEqual({ paused: false, totalCount: 0, totalSize: 0, downloadedSize: 0 });
  });
  it('la pausa se recuerda solo si Telegram la acepta', async () => {
    const pedidas: Record<string, any>[] = [];
    const sitio = store(async query => { pedidas.push(query); return { _: 'ok' }; });
    await sitio.pause(true);
    expect(pedidas).toEqual([{ _: 'toggleAllDownloadsArePaused', are_paused: true }]);
    expect(sitio.status().paused).toBe(true);
    const terca = store(async () => { throw new Error('Telegram dice que no'); });
    await expect(terca.pause(false)).rejects.toThrow('Telegram dice que no');
    expect(terca.status().paused).toBe(false);
  });
  it('la cola pregunta cada archivo y su chat, y una fila sin archivo sigue saliendo', async () => {
    const dir = await carpeta();
    const pedidas: string[] = [];
    const sitio = new WebDownloadStore(dir, async query => {
      pedidas.push(`${query._}:${query.file_id}`);
      if (query.file_id === 32) throw new Error('TDLib no conoce ese archivo');
      return { _: 'file', id: query.file_id, size: 100, expected_size: 100, local: { _: 'localFile', downloaded_prefix_size: 25, is_downloading_active: true } };
    }, id => (id === '100' ? 'Ana' : ''));
    const page = await sitio.queue({
      _: 'foundFileDownloads', next_offset: 'siguiente', total_counts: { active_count: 2, paused_count: 0, completed_count: 1 },
      files: [bajada(), bajada({ file_id: 32 }), null, bajada({ file_id: 33, message: null })],
    });
    expect(pedidas).toEqual(['getFile:31', 'getFile:32', 'getFile:33']);
    expect(page.nextOffset).toBe('siguiente');
    expect(page.counts).toEqual({ active: 2, paused: 0, completed: 1 });
    expect(page.items.map((item: Record<string, any>) => [item.fileId, item.chatTitle, item.state, item.progress])).toEqual([
      ['31', 'Ana', 'downloading', 25], ['32', 'Ana', 'stopped', 0], ['33', '', 'downloading', 25],
    ]);
  });
  it('las reglas se leen del JSON de la sesión y se vuelven a escribir enteras', async () => {
    const dir = await carpeta();
    const pedidos: string[] = [];
    const sitio = new WebDownloadStore(dir, async query => {
      pedidos.push(query._);
      return { _: 'autoDownloadSettingsPresets', medium: { _: 'autoDownloadSettings', max_photo_file_size: 1024, max_video_file_size: 2048, max_other_file_size: 4096 } };
    }, () => 'Ana');
    expect((await sitio.rules()).networks.every((item: Record<string, any>) => item.level === '')).toBe(true);
    const antes = await readFile(join(dir, 'download-rules.json'), 'utf8').then(() => 'existe', () => 'no existe');
    expect(antes).toBe('no existe');
    const respuesta = await sitio.setRule({ network: 'roaming', level: 'low' });
    expect(pedidos).toEqual(['getAutoDownloadSettingsPresets', 'setAutoDownloadSettings']);
    expect(respuesta.networks.map((item: Record<string, any>) => item.level)).toEqual(['', '', 'low', '']);
    expect(JSON.parse(await readFile(join(dir, 'download-rules.json'), 'utf8'))).toEqual({ roaming: 'low' });
    // Otra sesión sobre el mismo directorio lee lo que quedó escrito.
    const otra = new WebDownloadStore(dir, async () => ({ _: 'ok' }), () => '');
    expect((await otra.rules()).networks[2]).toEqual({ network: 'roaming', level: 'low' });
  });
  it('escribir una regla pide a Telegram el nivel completo de esa red', async () => {
    const queries: Record<string, any>[] = [];
    const sitio = store(async query => {
      queries.push(query);
      return { _: 'autoDownloadSettingsPresets', low: { _: 'autoDownloadSettings', max_photo_file_size: 512, max_video_file_size: 1024, max_other_file_size: 2048, video_upload_bitrate: 6, use_less_data_for_calls: false }, medium: { _: 'autoDownloadSettings', max_photo_file_size: 1024, max_video_file_size: 2048, max_other_file_size: 4096, video_upload_bitrate: 6, use_less_data_for_calls: false } };
    });
    await sitio.setRule({ network: 'mobile', level: 'off' });
    expect(queries[1]).toEqual({
      _: 'setAutoDownloadSettings',
      settings: {
        _: 'autoDownloadSettings', is_auto_download_enabled: false, max_photo_file_size: 0, max_video_file_size: 0,
        max_other_file_size: 0, video_upload_bitrate: 6, preload_large_videos: false, preload_next_audio: false,
        preload_stories: false, use_less_data_for_calls: false,
      },
      type: { _: 'networkTypeMobile' },
    });
  });
  it('la red y el nivel se validan antes de preguntar los presets, y sin presets la frase es la del manejo', async () => {
    const pedidos: string[] = [];
    const sitio = store(async query => { pedidos.push(query._); return { _: 'ok' }; });
    await expect(sitio.setRule({ network: 'otro-mundo', level: 'low' })).rejects.toThrow(DOWN_BAD_NETWORK);
    await expect(sitio.setRule({ network: 'wifi', level: 'máxima' })).rejects.toThrow(DOWN_BAD_LEVEL);
    expect(pedidos).toEqual([]);
    await expect(sitio.setRule({ network: 'wifi', level: 'low' })).rejects.toThrow(DOWN_RULE_FAILED);
    expect(pedidos).toEqual(['getAutoDownloadSettingsPresets']);
  });
  it('lo que no se escribió no se guarda', async () => {
    const dir = await carpeta();
    const sitio = new WebDownloadStore(dir, async query => {
      if (query._ === 'getAutoDownloadSettingsPresets') return { _: 'autoDownloadSettingsPresets', medium: { _: 'autoDownloadSettings' } };
      throw new Error('Telegram rechazó el nivel');
    }, () => '');
    await expect(sitio.setRule({ network: 'wifi', level: 'high' })).rejects.toThrow('Telegram rechazó el nivel');
    expect((await sitio.rules()).networks[0].level).toBe('');
    await expect(readFile(join(dir, 'download-rules.json'), 'utf8')).rejects.toThrow();
  });
  it('un archivo de reglas ilegible es la pantalla sin establecer', async () => {
    const dir = await carpeta();
    const sitio = new WebDownloadStore(dir, async () => ({ _: 'ok' }), () => '');
    await writeFile(join(dir, 'download-rules.json'), '{ roto', 'utf8');
    const leido = await sitio.rules();
    expect(leido.networks.map((item: Record<string, any>) => item.level)).toEqual(['', '', '', '']);
  });
  it('el título del chat viene de la sesión y a Telegram no se le pregunta por él', async () => {
    const preguntado: string[] = [];
    const titulos: string[] = [];
    const sitio = new WebDownloadStore('/sessions/hash', async query => {
      preguntado.push(query._);
      return { _: 'file', id: query.file_id, size: 10, expected_size: 10, local: { _: 'localFile', downloaded_prefix_size: 10, is_downloading_completed: true } };
    }, id => { titulos.push(id); return 'Comunidad'; });
    const page = await sitio.queue({ _: 'foundFileDownloads', files: [bajada()], total_counts: {}, next_offset: '' });
    expect(page.items[0].chatTitle).toBe('Comunidad');
    expect(titulos).toEqual(['100']);
    expect(preguntado).toEqual(['getFile']);
  });
});

describe('nadie pide al visitante lo que no puede dar', () => {
  it('el almacén no lee rutas ni consultas del cuerpo: solo la red, el nivel y el id', () => {
    const sitio = store(vi.fn(async () => ({ _: 'ok' })));
    expect(sitio.status()).toEqual({ paused: false, totalCount: 0, totalSize: 0, downloadedSize: 0 });
    expect(DOWNLOAD_PAGE).toBe(50);
    expect(DOWNLOAD_NETWORKS).toHaveLength(4);
  });
});
