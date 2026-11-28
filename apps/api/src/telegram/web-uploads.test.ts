import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { uploadName, uploadView, voiceWaveform, WebUploadStore, WEB_UPLOAD_LIMIT } from './web-uploads';

const JPEG = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1]);
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
const GIF = Buffer.concat([Buffer.from('GIF89a', 'ascii'), Buffer.alloc(20, 7)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 32]), Buffer.from('ftypisom', 'ascii'), Buffer.alloc(24, 9)]);
const OGG = Buffer.concat([Buffer.from('OggS', 'ascii'), Buffer.alloc(20, 3)]);

const cleanup: string[] = [];
async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'wrgram-uploads-'));
  cleanup.push(dir);
  return { dir, uploads: new WebUploadStore(dir) };
}

afterEach(async () => {
  for (const directory of cleanup.splice(0)) await rm(directory, { recursive: true, force: true });
});

describe('cache de archivos salientes', () => {
  it('las bytes quedan bajo el directorio de la sesión y lo que se devuelve es un vale', async () => {
    const { dir, uploads } = await fixture();
    const upload = await uploads.put({ name: 'playa.jpg', mime: 'image/jpeg', bytes: JPEG });
    expect(upload.path.startsWith(join(dir, 'uploads'))).toBe(true);
    expect(upload.kind).toBe('photo');
    expect(uploadView(upload)).toEqual({
      token: upload.token, name: 'playa.jpg', mime: 'image/jpeg', size: JPEG.length, kind: 'photo', width: 0, height: 0, duration: 0,
    });
    expect(JSON.stringify(uploadView(upload))).not.toContain(dir);
  });
  it('las medidas anunciadas se acotan y las absurdas se quedan en cero', async () => {
    const { uploads } = await fixture();
    const photo = await uploads.put({ name: 'a.jpg', mime: 'image/jpeg', bytes: JPEG, width: '1600', height: '900', duration: '12' });
    expect([photo.width, photo.height, photo.duration]).toEqual([1600, 900, 12]);
    const rogue = await uploads.put({ name: 'b.jpg', mime: 'image/jpeg', bytes: JPEG, width: '-4', height: '99999999', duration: 'no' });
    expect([rogue.width, rogue.height, rogue.duration]).toEqual([0, 0, 0]);
  });
  it('la clase sale del contenido, no de lo que el cliente declaró', async () => {
    const { uploads } = await fixture();
    expect((await uploads.put({ name: 'falso.mp4', mime: 'video/mp4', bytes: PNG })).kind).toBe('photo');
    expect((await uploads.put({ name: 'baila.gif', mime: '', bytes: GIF })).kind).toBe('animation');
    expect((await uploads.put({ name: 'clip.mp4', mime: 'video/mp4', bytes: MP4 })).kind).toBe('video');
    expect((await uploads.put({ name: 'nota.mp4', mime: 'video/mp4', bytes: MP4, note: true })).kind).toBe('videoNote');
    expect((await uploads.put({ name: 'voz.ogg', mime: 'audio/ogg', bytes: OGG })).kind).toBe('audio');
    expect((await uploads.put({ name: 'planos.pdf', mime: 'application/pdf', bytes: Buffer.from('%PDF-1.4') })).kind).toBe('document');
  });
  it('la extensión escrita es del tipo detectado, nunca del nombre recibido', async () => {
    const { dir, uploads } = await fixture();
    const upload = await uploads.put({ name: 'foto.exe', mime: 'image/jpeg', bytes: JPEG });
    expect(upload.path.endsWith('.jpg')).toBe(true);
    expect(await readdir(join(dir, 'uploads'))).toEqual([`${upload.token}.jpg`]);
  });
  it('un nombre con rutas y controles llega limpio a la burbuja', () => {
    expect(uploadName('..\\..\\windows\\win.ini')).toBe('windows win.ini');
    expect(uploadName('../../etc/passwd')).toBe('etc passwd');
    expect(uploadName('')).toBe('archivo');
    expect(uploadName(undefined)).toBe('archivo');
    expect(uploadName('x'.repeat(400)).length).toBe(120);
  });
  it('rechaza el archivo vacío y el que pasa del tope web', async () => {
    const { uploads } = await fixture();
    await expect(uploads.put({ name: 'v.jpg', mime: 'image/jpeg', bytes: Buffer.alloc(0) })).rejects.toThrow(/vacío/);
    await expect(uploads.put({ name: 'gordo.zip', mime: 'application/zip', bytes: Buffer.alloc(WEB_UPLOAD_LIMIT + 1) })).rejects.toThrow(/64 MB/);
  });
  it('descartar borra del disco y el vale deja de resolver', async () => {
    const { dir, uploads } = await fixture();
    const upload = await uploads.put({ name: 'a.jpg', mime: 'image/jpeg', bytes: JPEG });
    expect(uploads.get(upload.token)?.token).toBe(upload.token);
    await uploads.drop(upload.token);
    expect(uploads.get(upload.token)).toBeUndefined();
    expect(await readdir(join(dir, 'uploads'))).toEqual([]);
    await expect(uploads.drop(upload.token)).resolves.toBeUndefined();
  });
  it('el lote se corta por arriba: doce archivos esperando, no mil', async () => {
    const { dir, uploads } = await fixture();
    const tokens: string[] = [];
    for (let index = 0; index < 14; index += 1) tokens.push((await uploads.put({ name: `f${index}.jpg`, mime: 'image/jpeg', bytes: JPEG })).token);
    expect(uploads.list()).toHaveLength(12);
    expect(uploads.get(tokens[0])).toBeUndefined();
    expect(uploads.get(tokens.at(-1)!)?.token).toBe(tokens.at(-1));
    expect(await readdir(join(dir, 'uploads'))).toHaveLength(12);
  });
  it('clear vacía el directorio: cerrar la sesión no deja archivos del visitante', async () => {
    const { dir, uploads } = await fixture();
    await uploads.put({ name: 'a.jpg', mime: 'image/jpeg', bytes: JPEG });
    await uploads.clear();
    expect(uploads.list()).toEqual([]);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe('la nota de voz que graba el navegador', () => {
  // Un mp4 con `ftyp` es lo que escribe el `MediaRecorder` de Android (`:4937-4938`); el relleno llega al KiB
  // que Android exige antes de dar por buena una grabación (`:4946`).
  const M4A = Buffer.concat([Buffer.from([0, 0, 0, 32]), Buffer.from('ftypM4A ', 'ascii'), Buffer.alloc(2_048, 4)]);
  const OPUS = Buffer.concat([Buffer.from('OggS', 'ascii'), Buffer.alloc(2_048, 5)]);
  it('la marca de voz hace clase propia y el m4a declarado gana al olfateo de vídeo', async () => {
    const { uploads } = await fixture();
    const voice = await uploads.put({ name: 'Nota de voz.m4a', mime: 'audio/mp4', bytes: M4A, voice: true, duration: '12', waveform: 'Hgs=' });
    expect(voice).toMatchObject({ kind: 'voiceNote', mime: 'audio/mp4', duration: 12, waveform: 'Hgs=' });
    expect(voice.path.endsWith('.m4a')).toBe(true);
    // Sin la marca, el mismo ogg sigue siendo un archivo de audio normal, como en Android con `item.voice`.
    expect((await uploads.put({ name: 'cancion.ogg', mime: 'audio/ogg', bytes: OPUS })).kind).toBe('audio');
  });
  it('el contenedor que Telegram no admite se niega antes de gastar el viaje', async () => {
    const { uploads } = await fixture();
    await expect(uploads.put({ name: 'voz.webm', mime: 'video/webm;codecs=opus', bytes: M4A, voice: true })).rejects.toThrow(/OGG\/Opus, MP3 o M4A/);
    await expect(uploads.put({ name: 'voz.wav', mime: 'audio/wav', bytes: Buffer.concat([Buffer.from('RIFFabcdWAVEfmt ', 'ascii'), Buffer.alloc(2_048)]), voice: true })).rejects.toThrow(/OGG\/Opus, MP3 o M4A/);
  });
  it('la grabación por debajo del KiB está vacía, no corta', async () => {
    const { uploads } = await fixture();
    await expect(uploads.put({ name: 'voz.m4a', mime: 'audio/mp4', bytes: M4A.subarray(0, 512), voice: true })).rejects.toThrow(/La grabación quedó vacía/);
  });
  it('la duración se queda en los sesenta segundos y la forma en cien barras', async () => {
    const { uploads } = await fixture();
    expect((await uploads.put({ name: 'voz.m4a', mime: 'audio/mp4', bytes: M4A, voice: true, duration: '200' })).duration).toBe(60);
    // Cien barras de cinco bits caben justas; ciento una ya es un cliente que no recortó (`:4943`).
    expect((await uploads.put({ name: 'v.m4a', mime: 'audio/mp4', bytes: M4A, voice: true, waveform: Buffer.alloc(100, 31).toString('base64') })).waveform.length).toBe(136);
    await expect(uploads.put({ name: 'v.m4a', mime: 'audio/mp4', bytes: M4A, voice: true, waveform: Buffer.alloc(101, 31).toString('base64') })).rejects.toThrow(/forma de la nota de voz no es válida/);
    await expect(uploads.put({ name: 'v.m4a', mime: 'audio/mp4', bytes: M4A, voice: true, waveform: 'no-es-base64-!!' })).rejects.toThrow(/forma de la nota de voz no es válida/);
    // Sin muestras el vale sigue valiendo: la barra en cero la pone el contenido al enviar (`:4949`).
    expect((await uploads.put({ name: 'v.m4a', mime: 'audio/mp4', bytes: M4A, voice: true })).waveform).toBe('');
  });
  it('la forma en base64url llega canónica al binding de TDLib', () => {
    expect(voiceWaveform('3__-')).toBe('3//+');
    expect(voiceWaveform(Buffer.from([0]).toString('base64'))).toBe('AA==');
    expect(voiceWaveform(undefined)).toBe('');
  });
});
