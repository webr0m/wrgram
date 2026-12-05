import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { WebAgeStore, ageAccessFile, ageGranted, ageStateOf } from './web-access';
const folders:string[]=[];
afterEach(async()=>{for(const folder of folders.splice(0))await rm(folder,{recursive:true,force:true});});
async function fixture(){const folder=await mkdtemp(join(tmpdir(),'wrgram-retired-age-'));folders.push(folder);return {folder,store:new WebAgeStore(ageAccessFile(folder))};}
const access={checked:true,allowed:true,blocked:false,expiresAt:0};

describe('declaración de edad retirada del gateway',()=>{
  it('no requiere recibos y no impone caducidad o bloqueo',async()=>{
    const {store}=await fixture();await store.load();
    expect(store.allowed()).toBe(true);expect(store.blocked()).toBe(false);expect(store.current()).toBeNull();
    expect(store.state()).toEqual(access);expect(store.state(Date.now()+40*86400000)).toEqual(access);
  });
  it('limpia un recibo antiguo sin tocar la sesión de Telegram',async()=>{
    const {folder,store}=await fixture();const session=join(folder,'session.dat');
    await writeFile(session,'synthetic-encrypted-session');await writeFile(ageAccessFile(folder),JSON.stringify({country:'CL',eligible:false,checkedAt:Date.now(),revision:1}));
    await store.load();expect(await readFile(session,'utf8')).toBe('synthetic-encrypted-session');
    await expect(readFile(ageAccessFile(folder))).rejects.toMatchObject({code:'ENOENT'});expect(store.state()).toEqual(access);
  });
  it('los clientes antiguos reciben compatibilidad sin leer o guardar la fecha',async()=>{
    const {folder,store}=await fixture();const input={get country(){throw Error('Residence must not be read');},get year(){throw Error('DOB must not be read');}};
    expect(await store.declare(input)).toEqual(access);await expect(readFile(ageAccessFile(folder))).rejects.toMatchObject({code:'ENOENT'});
  });
  it('mantiene la exigencia de sesión autenticada en el marco de acceso',()=>{
    expect(ageGranted(null)).toBe(false);expect(ageStateOf(null)).toBeUndefined();expect(ageStateOf({})).toEqual(access);
  });
});
