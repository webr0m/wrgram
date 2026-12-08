import { ArrowDown } from 'lucide-react';
import { downloadProgressText, type DownloadDisplay } from './downloadProgressModel';
import { setDownloadDisplay, useDownloadDisplay } from './downloadPreferences';
import './download-progress.css';

export function DownloadProgress({downloaded,total,mode,name='archivo'}:{downloaded?:number;total?:number;mode:DownloadDisplay;name?:string}){
  const value=downloadProgressText(downloaded,total,mode);
  return <span className={`download-meter${value.percent===undefined?' is-indeterminate':''}`} role="progressbar" aria-label={`Descarga de ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value.preparing?undefined:value.percent} aria-valuetext={value.description}>
    <span className="download-meter-orbit" aria-hidden="true"><svg viewBox="0 0 48 48"><circle className="download-meter-track" cx="24" cy="24" r="20"/><circle className="download-meter-fill" cx="24" cy="24" r="20" pathLength="100" strokeDasharray="100" strokeDashoffset={value.percent===undefined?72:100-value.percent}/></svg><ArrowDown size={19}/></span>
    <span className="download-meter-copy"><strong>{value.primary}</strong>{value.secondary&&<span className="download-meter-size">{value.secondary}</span>}<span className="download-meter-caption">{value.preparing?'Comprobando disponibilidad':'Descargando'}</span><span className="download-meter-line" aria-hidden="true"><span style={{width:value.percent===undefined?'28%':`${value.percent}%`}}/></span></span>
  </span>;
}

export function DownloadDisplaySettings(){
  const mode=useDownloadDisplay();
  return <div className="download-display-settings">
    <label className="download-display-choice"><span><strong>Indicador de descarga</strong><small>Elige qué ver en las descargas manuales y en la cola.</small></span><select aria-label="Formato del progreso de descarga" value={mode} onChange={event=>setDownloadDisplay(event.target.value)}><option value="percent">Porcentaje</option><option value="bytes">Tamaño descargado</option><option value="both">Porcentaje y tamaño</option></select></label>
    <span className="download-display-preview" aria-label="Vista previa del indicador"><DownloadProgress downloaded={12*1024*1024} total={32*1024*1024} mode={mode} name="archivo de ejemplo"/></span>
    <p className="settings-note">Vista previa de ejemplo. Se guarda en este dispositivo; no cambia qué archivos se descargan automáticamente.</p>
  </div>;
}
