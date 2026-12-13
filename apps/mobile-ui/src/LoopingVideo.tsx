import { useEffect, useRef, type VideoHTMLAttributes } from 'react';
import { animationBudget } from './animation-budget';
import { observeAnimation } from './animation-visibility';

/** Keeps the last decoded frame instead of unmounting/reloading on every scroll. */
export function LoopingVideo(props: Omit<VideoHTMLAttributes<HTMLVideoElement>, 'autoPlay' | 'loop'>) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let active = false;
    const play = () => {
      if (!active) return;
      void video.play().then(() => { if (!active) video.pause(); }).catch(() => {});
    };
    const ticket = animationBudget.register(value => { active = value; if (value) play(); else video.pause(); });
    const stop = observeAnimation(video, (visible, moving) => {
      // Do not open a decoder for every ready WebM in a long, offscreen grid.
      if (visible && props.src && video.getAttribute('src') !== props.src) {
        video.preload = 'metadata'; video.src = props.src;
      }
      ticket.visible(moving);
    });
    video.addEventListener('loadeddata', play);
    return () => { stop(); ticket.dispose(); video.removeEventListener('loadeddata', play); video.pause(); };
  }, [props.src]);
  return <video {...props} src={undefined} ref={ref} muted loop playsInline preload="none"/>;
}
