import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY, type Media } from './contract';

const live=vi.hoisted(()=>({state:{} as typeof EMPTY}));
vi.mock('react',async original=>({...await original<typeof import('react')>(),useSyncExternalStore:(_subscribe:unknown,get:()=>unknown)=>get()}));
vi.mock('./bridge',()=>({native:true,subscribe:vi.fn(),snapshot:()=>live.state,mediaUrl:(id:number)=>`https://test.invalid/media/${id}`,request:vi.fn()}));
vi.mock('./downloadPreferences',()=>({useDownloadDisplay:()=> 'both',setDownloadDisplay:vi.fn()}));
vi.mock('./TgsSticker',()=>({TgsSticker:()=>null}));
const { DownloadProgress, DownloadDisplaySettings }=await import('./DownloadProgress');
const { MediaView }=await import('./MediaView');
const render=(downloaded:number,total:number)=>renderToStaticMarkup(createElement(DownloadProgress,{downloaded,total,mode:'both',name:'test.zip'}));

describe('download indicator',()=>{
  it('exposes accessible actual progress and transitions as new bytes arrive',()=>{
    const first=render(250,1000),second=render(620,1000);
    expect(first).toContain('role="progressbar"');expect(first).toContain('aria-valuenow="25"');
    expect(first).toContain('25%');expect(second).toContain('62%');expect(second).toContain('aria-valuenow="62"');
    expect(second).not.toContain('aria-live'); // avoid announcing every byte update
  });
  it('leaves unknown and preparing states indeterminate',()=>{
    expect(render(30,0)).not.toContain('aria-valuenow=');
    expect(render(30,0)).toContain('is-indeterminate');
    expect(render(1000,1000)).toContain('Preparando archivo');
    expect(render(1000,1000)).not.toContain('aria-valuenow=');
  });
  it.each(['android','web','desktop'] as const)('renders downloads across %s for every supported file kind',platform=>{
    for(const kind of ['file','audio','video','sticker','image'] as const){
      live.state={...EMPTY,platform,selfId:'42',mediaReady:[],mediaLoading:[7],mediaProgress:[{id:7,downloaded:300,total:1000}]};
      const media:Media={id:7,ready:false,kind,mime:'application/octet-stream',name:'test.zip',size:1000};
      const html=renderToStaticMarkup(createElement(MediaView,{media}));
      expect(html).toContain('30%');expect(html).toContain('data-downloading="true"');
      expect(html).not.toContain('/media/7"');
    }
  });
  it('never borrows another file progress and removes the meter on completion or failure',()=>{
    const media:Media={id:7,ready:false,kind:'file',mime:'application/zip',name:'file.zip',size:1000};
    live.state={...EMPTY,selfId:'42',mediaReady:[],mediaLoading:[7],mediaProgress:[{id:8,downloaded:800,total:1000}]};
    expect(renderToStaticMarkup(createElement(MediaView,{media}))).toContain('0%');
    live.state={...live.state,mediaReady:[7],mediaLoading:[]};
    expect(renderToStaticMarkup(createElement(MediaView,{media}))).not.toContain('download-meter');
    live.state={...live.state,mediaReady:[],mediaFailed:[7]};
    const failed=renderToStaticMarkup(createElement(MediaView,{media}));
    expect(failed).toContain('reintentar');expect(failed).not.toContain('download-meter');
  });
  it('keeps failed files retryable even if a stale loading flag remains',()=>{
    live.state={...EMPTY,selfId:'42',mediaReady:[],mediaLoading:[7],mediaFailed:[7],mediaProgress:[{id:7,downloaded:400,total:1000}]};
    const media:Media={id:7,ready:false,kind:'file',mime:'application/zip',name:'test.zip',size:1000};
    const html=renderToStaticMarkup(createElement(MediaView,{media}));
    expect(html).toContain('reintentar');expect(html).not.toContain('disabled=""');expect(html).not.toContain('download-meter');
  });
  it('uses an authoritative unknown total instead of stale message metadata',()=>{
    live.state={...EMPTY,selfId:'42',mediaReady:[],mediaLoading:[7],mediaProgress:[{id:7,downloaded:300,total:0}]};
    const media:Media={id:7,ready:false,kind:'file',mime:'application/zip',name:'test.zip',size:1000};
    const html=renderToStaticMarkup(createElement(MediaView,{media}));
    expect(html).toContain('Calculando…');expect(html).not.toContain('aria-valuenow=');
  });
  it('provides all formats and clearly marks the preview as an example',()=>{
    const html=renderToStaticMarkup(createElement(DownloadDisplaySettings));
    expect(html).toContain('Porcentaje y tamaño');expect(html).toContain('Tamaño descargado');
    expect(html).toContain('value="percent"');expect(html).toContain('value="bytes"');expect(html).toContain('value="both"');
    expect(html).toContain('Vista previa de ejemplo');expect(html).toContain('no cambia qué archivos');
  });
});
