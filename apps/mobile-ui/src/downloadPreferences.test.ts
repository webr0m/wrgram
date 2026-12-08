import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const disk=vi.hoisted(()=>({read:vi.fn(),write:vi.fn(async()=>{})}));
vi.mock('./devicePreferences',()=>({readPreference:disk.read,writePreference:disk.write}));
vi.mock('react',async original=>({...await original<typeof import('react')>(),useSyncExternalStore:(_subscribe:unknown,get:()=>unknown)=>get()}));
async function setup(){
  vi.resetModules();
  let resolve!:(value:unknown)=>void;
  disk.read.mockReturnValue(new Promise<unknown>(yes=>{resolve=yes;}));
  disk.write.mockClear();
  const preferences=await import('./downloadPreferences');
  const current=()=>{
    function Probe(){return createElement('span',null,preferences.useDownloadDisplay());}
    return renderToStaticMarkup(createElement(Probe));
  };
  return {...preferences,current,resolve};
}
describe('device download display preferences',()=>{
  it('defaults to both and restores a valid stored setting',async()=>{
    const pref=await setup();
    expect(pref.current()).toContain('both');
    pref.resolve('bytes');await Promise.resolve();
    expect(pref.current()).toContain('bytes');
  });
  it('does not let slow hydration overwrite the selection made by the user',async()=>{
    const pref=await setup();pref.setDownloadDisplay('percent');pref.resolve('bytes');await Promise.resolve();
    expect(pref.current()).toContain('percent');
    expect(disk.write).toHaveBeenCalledWith('wrgram.download-display','percent');
  });
  it('ignores invalid settings from disk and from controls',async()=>{
    const pref=await setup();pref.resolve('<script>');await Promise.resolve();
    pref.setDownloadDisplay('invalid');expect(pref.current()).toContain('both');expect(disk.write).not.toHaveBeenCalled();
  });
});
