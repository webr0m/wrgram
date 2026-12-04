import type { Media } from './contract';
import { MediaView } from './MediaView';

export function CallAvatar({name,photo}:{name:string;photo?:Media}) {
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]||'').join('').toUpperCase()||'?';
  return <span className="call-avatar" aria-hidden="true">{photo?<MediaView media={photo} auto passive fallback={initials}/>:initials}</span>;
}
