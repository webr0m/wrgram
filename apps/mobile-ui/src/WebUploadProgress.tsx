import { useEffect, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import type { UploadProgress } from './web-upload-client';
import { transferSize } from './transferSize';
import './web-upload-progress.css';

export function WebUploadProgress() {
  const [progress, setProgress] = useState<UploadProgress>();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<UploadProgress>).detail;
      clearTimeout(timer);
      if (detail.phase === 'cancelled') setProgress(undefined);
      else { setProgress(detail); if (detail.phase === 'finished') timer = setTimeout(() => setProgress(undefined), 3000); }
    };
    window.addEventListener('wrgram:upload-progress', receive);
    return () => { window.removeEventListener('wrgram:upload-progress', receive); clearTimeout(timer); };
  }, []);
  if (!progress) return null;
  const percent = progress.total > 0 ? Math.min(100, Math.floor(100 * progress.loaded / progress.total)) : 0;
  return <aside className="web-upload-progress" aria-label="Progreso del adjunto">
    <div><strong>{progress.phase === 'finished' ? 'Adjunto listo para enviar' : 'Preparando adjunto'}</strong>{progress.phase !== 'finished' && <button type="button" aria-label="Cancelar subida" onClick={progress.cancel}><X size={18}/></button>}</div>
    <p title={progress.name}>{progress.phase === 'uploading' && <LoaderCircle size={14} className="spin"/>}{progress.name}</p>
    <progress max={progress.total} value={progress.loaded} aria-label="Archivo recibido"/>
    <small>{transferSize(progress.loaded)} de {transferSize(progress.total)} · {percent}%</small>
  </aside>;
}
