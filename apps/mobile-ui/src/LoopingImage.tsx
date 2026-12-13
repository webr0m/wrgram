import { useEffect, useRef, type ReactNode } from 'react';
import { animationBudget, animationDownloads } from './animation-budget';
import { observeAnimation } from './animation-visibility';

/** GIF/animated WebP have no pause API: retain a raster frame and release the live image. */
export function LoopingImage({ src, alt, fallback, onError }: { src: string; alt: string; fallback?: ReactNode; onError(): void }) {
  const host = useRef<HTMLSpanElement>(null);
  const error = useRef(onError); error.current = onError;
  useEffect(() => {
    const node = host.current, canvas = node?.querySelector('canvas');
    if (!node || !canvas) return;
    let image: HTMLImageElement | undefined, active = false, visible = false, hasFrame = false, disposed = false, loading = false;
    let cancelLoad: (() => void) | undefined;
    const freeze = () => {
      if (!image) return;
      if (image.complete && image.naturalWidth) {
        const context = canvas.getContext('2d'), size = Math.min(512, Math.max(32, Math.ceil(Math.max(node.clientWidth, node.clientHeight, 32) * Math.min(devicePixelRatio || 1, 2))));
        canvas.width = size; canvas.height = size;
        const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight), w = image.naturalWidth * scale, h = image.naturalHeight * scale;
        context?.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
        hasFrame = true; node.classList.add('is-ready');
      }
      image.removeAttribute('src'); image.remove(); image = undefined;
    };
    const load = async () => {
      if (disposed || loading || image || !visible || (!active && hasFrame)) return;
      loading = true;
      try {
        await animationDownloads.run(async () => {
          if (disposed || !visible || (!active && hasFrame)) return;
          const img = new Image(); image = img; img.alt = ''; img.decoding = 'async';
          await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => { img.removeAttribute('src'); reject(new Error('Imagen animada no disponible')); }, 12000);
            cancelLoad = () => { clearTimeout(timer); img.onload = null; img.onerror = null; img.removeAttribute('src'); resolve(); };
            img.onload = () => { clearTimeout(timer); resolve(); };
            img.onerror = () => { clearTimeout(timer); reject(new Error('Imagen animada no disponible')); };
            img.src = src;
          });
          cancelLoad = undefined;
          if (disposed || !visible || !active) freeze();
          else { node.appendChild(img); node.classList.add('is-ready'); }
        });
      } catch { freeze(); if (!disposed) error.current(); }
      finally { loading = false; }
    };
    const ticket = animationBudget.register(value => { active = value; if (value) void load(); else if (!loading) freeze(); });
    const stop = observeAnimation(node, (inView, moving) => {
      visible = inView; ticket.visible(moving);
      if (inView) void load(); else if (!loading) freeze();
    });
    return () => { disposed = true; stop(); ticket.dispose(); cancelLoad?.(); freeze(); node.classList.remove('is-ready'); };
  }, [src]);
  return <span className="looping-image" role="img" aria-label={alt} ref={host}><canvas aria-hidden="true"/><span className="tgs-fallback">{fallback}</span></span>;
}
