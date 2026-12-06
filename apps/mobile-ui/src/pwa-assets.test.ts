import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

describe('módulos de versiones anteriores de la PWA', () => {
  function worker() {
    const listeners: Record<string, Function[]> = {};
    const fetch = vi.fn(async () => new Response('network'));
    const caches = { match: vi.fn(async () => new Response('previous module')), keys: async () => ['other-app','wrgram-shell-old1','wrgram-shell-old2','wrgram-shell-old3','wrgram-shell-__WRGRAM_BUILD__'], delete: vi.fn(async () => true) };
    runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'), { URL,Request,Response,caches,fetch,self:{location:{href:'https://wrgram.webrom.cc/app/sw.js'},clients:{claim:async()=>{}},addEventListener:(event:string,fn:Function)=>(listeners[event]??=[]).push(fn)} });
    return {listeners,fetch,caches};
  }
  it('sirve una pantalla antigua desde su caché aunque ya no exista en el despliegue', async () => {
    const {listeners,fetch}=worker();let response:Promise<Response>|undefined;
    const event={request:{url:'https://wrgram.webrom.cc/app/assets/SettingsPage-old.js',method:'GET',mode:'cors'},respondWith:(value:Promise<Response>)=>{response=value;}};
    listeners.fetch.forEach(fn=>fn(event));expect(await (await response)?.text()).toBe('previous module');expect(fetch).not.toHaveBeenCalled();
  });
  it('retiene dos generaciones anteriores y no borra cachés de otras aplicaciones', async () => {
    const {listeners,caches}=worker();const pending:Promise<unknown>[]=[];
    listeners.activate.forEach(fn=>fn({waitUntil:(task:Promise<unknown>)=>pending.push(task)}));await Promise.all(pending);
    expect(caches.delete.mock.calls).toEqual([['wrgram-shell-old1']]);
  });
});
