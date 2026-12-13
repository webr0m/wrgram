// Development-only fixture: Vite's production entry does not import this module.
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TgsSticker } from '../src/TgsSticker';
import { LoopingVideo } from '../src/LoopingVideo';
import { LoopingImage } from '../src/LoopingImage';
import { animationBudget } from '../src/animation-budget';
import '../src/custom-emoji.css';

const params = new URLSearchParams(location.search);
const unique = Math.max(1, Math.min(100, Number(params.get('unique') || 1)));
const count = Math.max(1, Math.min(200, Number(params.get('count') || 100)));
const baseline = params.get('baseline') === '1';
// Locally encoded 1x1 GIF89a, alternating red/blue, no external fixture downloads.
const gif = 'data:image/gif;base64,' + btoa(String.fromCharCode(
  ...[...'GIF89a'].map(c => c.charCodeAt(0)), 1,0,1,0,128,0,0,255,0,0,0,0,255,
  33,255,11,...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)),3,1,0,0,0,
  33,249,4,4,10,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,68,1,0,
  33,249,4,4,10,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,76,1,0,59,
));
const fixture = {
  v: '5.7.4', fr: 60, ip: 0, op: 180, w: 128, h: 128, nm: 'Synthetic only', ddd: 0, assets: [],
  layers: Array.from({ length: 20 }, (_, i) => ({
    ddd: 0, ind: i + 1, ty: 4, nm: `shape-${i}`, sr: 1, ip: 0, op: 180, st: 0, bm: 0,
    ks: { o: { a: 0, k: 100 }, r: { a: 1, k: [{ t: 0, s: [0], e: [360], o: { x: .4, y: 0 }, i: { x: .6, y: 1 } }, { t: 180, s: [360] }] }, p: { a: 0, k: [64, 64, 0] }, a: { a: 0, k: [0, 0, 0] }, s: { a: 0, k: [100, 100, 100] } },
    shapes: [{ ty: 'el', p: { a: 0, k: [(i % 5) * 12 - 24, Math.floor(i / 5) * 12 - 18] }, s: { a: 0, k: [11, 11] }, nm: 'dot' }, { ty: 'fl', c: { a: 0, k: [.9, .55 + i / 100, .1, 1] }, o: { a: 0, k: 100 }, r: 1 }],
  })),
};
const realFetch = window.fetch;
let downloads = 0, errors = 0;
window.fetch = async (input, init) => {
  if (String(input).includes('/media/')) { downloads++; return new Response(JSON.stringify(fixture), { headers: { 'content-type': 'application/json' } }); }
  return realFetch(input, init);
};
let longTasks: number[] = [], deltas: number[] = [], last = 0, measuring = false;
const observer = new PerformanceObserver(list => { if (measuring) longTasks.push(...list.getEntries().map(e => e.duration)); });
try { observer.observe({ type: 'longtask', buffered: false }); } catch {}
function frame(time: number) { if (measuring && last) deltas.push(time - last); last = time; requestAnimationFrame(frame); }
requestAnimationFrame(frame);
Object.assign(window, {
  animationStats: async () => {
    const lottie = await import('lottie-web/build/player/lottie_light_canvas') as unknown as { default: { getRegisteredAnimations(): unknown[] } };
    const ordered = [...deltas].sort((a, b) => a - b);
    return { baseline, count, unique, downloads, errors, ready: document.querySelectorAll('.is-ready').length, canvases: document.querySelectorAll('canvas').length, svgNodes: document.querySelectorAll('svg *').length, players: lottie.default.getRegisteredAnimations().length, budget: animationBudget.limit, imagesPlaying: document.querySelectorAll('.looping-image>img').length, videoPlaying: [...document.querySelectorAll('video')].filter(v => !v.paused).length, longTasks: longTasks.length, longTaskMs: Math.round(longTasks.reduce((a, b) => a + b, 0)), p95FrameMs: Math.round(ordered[Math.floor(ordered.length * .95)] || 0), frames: deltas.length };
  },
  startAnimationMeasure: () => { longTasks = []; deltas = []; last = 0; measuring = true; },
  stopAnimationMeasure: () => { measuring = false; },
});
function OldPlayer() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let player: { destroy(): void } | undefined, disposed = false;
    void import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (!disposed && ref.current) player = lottie.loadAnimation({ container: ref.current, renderer: 'svg', loop: true, autoplay: true, animationData: structuredClone(fixture) });
    });
    return () => { disposed = true; player?.destroy(); };
  }, []);
  return <span ref={ref} style={{ width: '100%', height: '100%', display: 'block' }}/>;
}
function App() {
  const [mounted, setMounted] = useState(true);
  const [video, setVideo] = useState('');
  useEffect(() => {
    if (params.get('videos') !== '1' || typeof MediaRecorder === 'undefined') return;
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
    const stream = canvas.captureStream(10), chunks: Blob[] = [], recorder = new MediaRecorder(stream);
    let n = 0;
    const timer = setInterval(() => { const ctx = canvas.getContext('2d')!; ctx.fillStyle = n++ % 2 ? '#ffc640' : '#4050d0'; ctx.fillRect(0, 0, 64, 64); }, 100);
    recorder.ondataavailable = e => chunks.push(e.data);
    let url = '';
    recorder.onstop = () => { url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType })); setVideo(url); stream.getTracks().forEach(t => t.stop()); };
    recorder.start();
    const stop = setTimeout(() => recorder.stop(), 1100);
    return () => { clearInterval(timer); clearTimeout(stop); if (recorder.state !== 'inactive') recorder.stop(); stream.getTracks().forEach(t => t.stop()); if (url) URL.revokeObjectURL(url); };
  }, []);
  return <main><h1>Prueba sintética · {baseline ? 'SVG anterior' : 'Canvas compartido'}</h1>
    <p>Sin cuenta ni tráfico Telegram. {count} copias / {unique} archivos.</p>
    <button onClick={() => setMounted(v => !v)}>Montar / desmontar</button>
    <input aria-label="Comprobar respuesta de la interfaz" placeholder="Escribe mientras animan"/>
    <div className="fixture-scroll">{mounted && Array.from({ length: count }, (_, i) => <div className="fixture-tile" key={i}>{baseline ? <OldPlayer/> : <TgsSticker id={i % unique + 1} onError={() => errors++} fallback="✨"/>}</div>)}</div>
    {!baseline && video && params.get('videos') === '1' && <div className="fixture-scroll videos">{Array.from({ length: 12 }, (_, i) => <LoopingVideo key={i} src={video}/>)}</div>}
    {!baseline && params.get('images') === '1' && <div className="fixture-scroll videos">{Array.from({ length: 12 }, (_, i) => <LoopingImage key={i} src={gif} alt="GIF sintético" fallback="GIF" onError={() => errors++}/>)}</div>}
    <style>{`body{font:16px system-ui;background:#101113;color:#eee;margin:20px}button,input{padding:12px;margin:10px;border-radius:12px}.fixture-scroll{display:grid;grid-template-columns:repeat(10,60px);max-width:640px;height:360px;overflow:auto;gap:4px}.fixture-tile{width:60px;height:60px}.fixture-tile .tgs-sticker-animation{width:60px;height:60px}.videos{height:80px;grid-template-columns:repeat(12,48px)}video{width:48px;height:48px}`}</style>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
