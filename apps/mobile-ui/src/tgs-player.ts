import type { AnimationItem } from 'lottie-web/build/player/lottie_light_canvas';
import { animationBudget, animationBuilds, animationDownloads } from './animation-budget';
import { tgsAnimations } from './tgs-cache';
import { readTgs } from './tgs';

type Consumer = { canvas: HTMLCanvasElement; visible: boolean; moving: boolean; painted: boolean; ready(): void; fail(): void };
type Group = {
  key: string; owner: string; id: number; size: number; source: HTMLCanvasElement;
  consumers: Set<Consumer>; player?: AnimationItem; active: boolean; pending: boolean;
  hasFrame: boolean; frame: number; lastTime: number; generation: number; failed: boolean; cancelBuild?: () => void;
  ticket: ReturnType<typeof animationBudget.register>;
};
const groups = new Map<string, Group>();
let frameRequest: number | undefined;
let lastFrame = 0;
let cursor = 0;

function copy(group: Group, consumer: Consumer) {
  if (!consumer.visible || !group.hasFrame) return;
  const context = consumer.canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, consumer.canvas.width, consumer.canvas.height);
  context.drawImage(group.source, 0, 0, consumer.canvas.width, consumer.canvas.height);
  if (!consumer.painted) { consumer.painted = true; consumer.ready(); }
}
function release(group: Group) { group.player?.destroy(); group.player = undefined; }
function tick(now: number) {
  frameRequest = undefined;
  const elapsed = now - lastFrame;
  if (elapsed >= 1000 / 30) {
    lastFrame = now - elapsed % (1000 / 30);
    const start = performance.now();
    const active = [...groups.values()].filter(group => group.active && group.hasFrame && group.player?.isLoaded);
    for (let i = 0; i < active.length; i++) {
      const group = active[cursor++ % active.length];
      if (!group.player) continue;
      // Do not catch up hundreds of frames after a background tab or a slow device.
      const delta = group.lastTime ? now - group.lastTime : 1000 / 30;
      group.lastTime = now;
      group.frame = (group.frame + Math.min(delta, 67) * group.player.frameRate / 1000) % group.player.totalFrames;
      group.player.goToAndStop(Math.floor(group.frame), true);
      for (const consumer of group.consumers) copy(group, consumer);
      if (performance.now() - start > 8) break;
    }
  }
  schedule();
}
function schedule() {
  if (frameRequest === undefined && [...groups.values()].some(group => group.active && group.hasFrame && group.player?.isLoaded)) frameRequest = requestAnimationFrame(tick);
}
async function build(group: Group, url: string, currentOwner: () => string) {
  if (group.pending || group.player || group.failed) return;
  group.pending = true;
  const generation = group.generation;
  const relevant = () => groups.get(group.key) === group && group.generation === generation && currentOwner() === group.owner && [...group.consumers].some(c => c.visible);
  try {
    const data = await animationDownloads.run(async () => {
      if (!relevant()) return undefined;
      return tgsAnimations.load(`${group.owner}:${group.id}`, async () => {
        const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok) throw new Error('No se pudo leer la animación');
          return await readTgs(new Uint8Array(await response.arrayBuffer()));
        } finally { clearTimeout(timeout); }
      });
    });
    if (!data || !relevant()) return;
    const { default: lottie } = await import('lottie-web/build/player/lottie_light_canvas');
    await animationBuilds.run(async () => {
      if (!relevant()) return;
      const context = group.source.getContext('2d');
      if (!context) throw new Error('Canvas no disponible');
      const player = lottie.loadAnimation({
        renderer: 'canvas', loop: false, autoplay: false, animationData: data,
        rendererSettings: { context, clearCanvas: true, dpr: 1, preserveAspectRatio: 'xMidYMid meet' },
      });
      group.player = player;
      player.setSubframe(false);
      await new Promise<void>((resolve, reject) => {
        let finished = false;
        const timer = setTimeout(() => finish(new Error('No se pudo preparar el sticker')), 12000);
        const finish = (error?: Error) => {
          if (finished) return; finished = true; clearTimeout(timer);
          group.cancelBuild = undefined;
          if (error) { reject(error); return; }
          if (!relevant()) { release(group); resolve(); return; }
          player.goToAndStop(Math.floor(group.frame), true); group.hasFrame = true;
          for (const consumer of group.consumers) copy(group, consumer);
          // Inactive tiles retain just their raster frame, not a vector player.
          if (!group.active) release(group); else schedule();
          resolve();
        };
        group.cancelBuild = () => { release(group); finish(new Error('Sticker retirado')); };
        player.addEventListener('DOMLoaded', () => finish());
        player.addEventListener('data_failed', () => finish(new Error('Sticker no válido')));
        if (player.isLoaded) finish();
      });
    });
  } catch {
    if (relevant()) { group.failed = true; release(group); group.ticket.visible(false); for (const consumer of group.consumers) consumer.fail(); }
  } finally {
    group.pending = false;
    if (groups.get(group.key) !== group) release(group);
  }
}

/** Repeated copies of one emoji share decoding, one vector player and one clock. */
export function attachTgs(options: { owner: string; id: number; size: number; canvas: HTMLCanvasElement; url: string; currentOwner(): string; ready(): void; fail(): void }) {
  const { owner, id, size, canvas } = options;
  const key = `${owner}:${id}:${size}`;
  let group = groups.get(key);
  if (!group) {
    const source = document.createElement('canvas'); source.width = size; source.height = size;
    group = { key, owner, id, size, source, consumers: new Set(), active: false, pending: false, hasFrame: false, frame: 0, lastTime: 0, generation: 0, failed: false, ticket: undefined! };
    const item = group;
    item.ticket = animationBudget.register(active => {
      item.active = active; item.lastTime = 0;
      if (active) { void build(item, options.url, options.currentOwner); schedule(); }
      else if (!item.pending) release(item);
    });
    groups.set(key, item);
  }
  const item = group;
  canvas.width = size; canvas.height = size;
  const consumer: Consumer = { canvas, visible: false, moving: false, painted: false, ready: options.ready, fail: options.fail };
  item.consumers.add(consumer);
  let disposed = false;
  return {
    visibility(visible: boolean, moving: boolean) {
      if (disposed) return;
      consumer.visible = visible; consumer.moving = moving;
      if (visible) { copy(item, consumer); if (!item.hasFrame) void build(item, options.url, options.currentOwner); }
      item.ticket.visible(!item.failed && [...item.consumers].some(c => c.moving));
    },
    dispose() {
      if (disposed) return; disposed = true;
      item.consumers.delete(consumer);
      if (!item.consumers.size) {
        item.generation++; item.ticket.dispose(); item.cancelBuild?.(); release(item); groups.delete(key);
        // Canvas memory is reclaimed even when an asynchronous download still holds the group.
        item.source.width = 1; item.source.height = 1;
      } else item.ticket.visible(!item.failed && [...item.consumers].some(c => c.moving));
      if (![...groups.values()].some(g => g.active) && frameRequest !== undefined) { cancelAnimationFrame(frameRequest); frameRequest = undefined; }
    },
  };
}
