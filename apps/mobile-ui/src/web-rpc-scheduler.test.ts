import { afterEach, describe, expect, it, vi } from 'vitest';
import { rpcReadKey, retryAfterSeconds, WebRpcScheduler } from './web-rpc-scheduler';
afterEach(() => vi.useRealTimers());
describe('cadencia RPC sin repetir escrituras', () => {
  it('une lecturas simultáneas pero nunca dos envíos iguales', async () => {
    const scheduler = new WebRpcScheduler(0), send = vi.fn().mockResolvedValue({result:true});
    const a=scheduler.run('state',send), b=scheduler.run('state',send);
    expect(a).toBe(b); await a; expect(send).toHaveBeenCalledTimes(1);
    await Promise.all([scheduler.run(undefined,send),scheduler.run(undefined,send)]);
    expect(send).toHaveBeenCalledTimes(3); scheduler.close();
    expect(rpcReadKey('send.text',{text:'igual'})).toBeUndefined();
    expect(rpcReadKey('forum.open',{topicId:1})).toBeUndefined();
    expect(rpcReadKey('media.load',{id:1})).not.toBe(rpcReadKey('media.load',{id:2}));
  });
  it('espacia una ráfaga y mantiene como máximo tres peticiones en vuelo', async () => {
    vi.useFakeTimers(); const scheduler=new WebRpcScheduler(), starts:number[]=[];let running=0,max=0;
    const send=()=>new Promise<Record<string,unknown>>(resolve=>{starts.push(Date.now());max=Math.max(max,++running);setTimeout(()=>{running--;resolve({});},1400);});
    const jobs=Array.from({length:12},()=>scheduler.run(undefined,send));
    await vi.runAllTimersAsync();await Promise.all(jobs);
    expect(max).toBeLessThanOrEqual(3);expect(starts.every((time,index)=>index===0||time-starts[index-1]>=350)).toBe(true);scheduler.close();
  });
  it('al recibir 429 cancela la cola y rechaza intentos locales hasta el vencimiento', async () => {
    vi.useFakeTimers();const scheduler=new WebRpcScheduler(),send=vi.fn().mockResolvedValue({});
    const first=scheduler.run(undefined,send);await first;
    const pending=scheduler.run(undefined,send);const rejected=expect(pending).rejects.toThrow('esperar');scheduler.block(43);await rejected;
    await expect(scheduler.run(undefined,send)).rejects.toThrow('43 segundos');expect(send).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(43000);await scheduler.run(undefined,send);expect(send).toHaveBeenCalledTimes(2);scheduler.close();
  });
  it('cerrar la pestaña descarta lo pendiente sin ejecutarlo después', async () => {
    vi.useFakeTimers();const scheduler=new WebRpcScheduler(),send=vi.fn().mockResolvedValue({});await scheduler.run(undefined,send);
    const pending=scheduler.run(undefined,send),rejected=expect(pending).rejects.toThrow('cerró');scheduler.close();await rejected;await vi.runAllTimersAsync();expect(send).toHaveBeenCalledOnce();
  });
  it('lee Retry-After y los mensajes de espera de Telegram',()=>{
    expect(retryAfterSeconds('43',{})).toBe(43);expect(retryAfterSeconds(null,{error:'Telegram pide esperar 70 segundos.'})).toBe(70);
    expect(retryAfterSeconds(null,{message:'Rate limit exceeded, retry in 32 seconds'})).toBe(32);expect(retryAfterSeconds(null,{})).toBe(30);
  });
});
