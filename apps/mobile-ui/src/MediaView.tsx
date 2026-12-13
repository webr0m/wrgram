import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, Image, LoaderCircle, Maximize2, Play, Video, X } from 'lucide-react';
import type { Media } from './contract';
import { mediaUrl, native, request } from './bridge';
import { useDialog } from './dialogs';
import { loadMedia } from './mediaQueue';
import { imageTargetWidth, largestImageVariant, pickImageVariant } from './mediaSizes';
import { DocumentViewer, documentFormat } from './DocumentViewer';
import { TgsSticker } from './TgsSticker';
import { LoopingVideo } from './LoopingVideo'; import { useMediaState } from './media-state';
import { LoopingImage } from './LoopingImage';
import './media-viewer.css'; import { transferSize } from './transferSize'; import { DownloadProgress } from './DownloadProgress'; import { useDownloadDisplay } from './downloadPreferences';

const bytes=transferSize;
const density=()=>typeof window==='undefined'?1:window.devicePixelRatio||1;

export function MediaView({media,auto=false,eager=false,fallback,passive=false,fileControls=false,playInView=false}:{media:Media;auto?:boolean;eager?:boolean;fallback?:ReactNode;passive?:boolean;fileControls?:boolean;playInView?:boolean}){
  const state=useMediaState(media);
  const trackVisibility=playInView||!!media.animated||media.kind==='sticker'||media.mime==='image/gif';
  const animate=trackVisibility&&(media.kind!=='image'||media.mime==='image/gif');
  const previewLimit=media.animated?24*1024*1024:8*1024*1024;
  const ref=useRef<HTMLSpanElement>(null);
  const wasOnline=useRef(state.online);
  const [boxWidth,setBoxWidth]=useState(0);
  const [visible,setVisible]=useState(false),[thumbVisible,setThumbVisible]=useState(false),[load,setLoad]=useState(false),[error,setError]=useState(false),[thumbError,setThumbError]=useState(false),[retry,setRetry]=useState(0),[autoAttempts,setAutoAttempts]=useState(0),[thumbAttempts,setThumbAttempts]=useState(0);
  const [viewerOpen,setViewerOpen]=useState(false),[viewerError,setViewerError]=useState(false),[pendingPlayer,setPendingPlayer]=useState(false),[nativePlayback,setNativePlayback]=useState(false);
  const [fileError,setFileError]=useState('');const downloadDisplay=useDownloadDisplay();
  const [documentOpen,setDocumentOpen]=useState(false);
  const format=media.kind==='file'?documentFormat(media):undefined;
  const [fileBusy,setFileBusy]=useState(false);
  // La talla nítida llega más tarde que la miniatura: hasta que el navegador la decodifica se ve el relleno.
  const [sharp,setSharp]=useState('');
  const stickerError=useCallback(()=>setError(true),[]);
  // `media.play` abre el reproductor nativo de Android; en Windows el vídeo se reproduce con el <video> del WebView.
  const nativePlayer=native&&state.platform!=='desktop'&&state.platform!=='web';
  // Photos and avatars expose sizes; stickers and single-file previews keep using `media.id`.
  const variants=media.variants&&media.variants.length>0?media.variants:undefined;
  const chosen=variants?pickImageVariant(variants,imageTargetWidth(boxWidth,density())):undefined;
  const loadId=chosen?.id??media.id;
  const resourceKey=state.selfId+':'+loadId;
  const lastReady=useRef<string|undefined>(undefined);
  const [manualRequest,setManualRequest]=useState<string>();
  const loadSize=chosen?.size??media.size;
  const viewerVariant=largestImageVariant(variants);
  const viewerId=viewerVariant?.id??loadId;
  const readyOf=(id:number,known:boolean)=>state.mediaReady?state.mediaReady.includes(id):id===media.id&&known;
  const ready=readyOf(loadId,media.ready);
  const evicted=!ready&&lastReady.current===resourceKey;
  const canFetch=!evicted||manualRequest===resourceKey;
  const viewerReady=readyOf(viewerId,media.ready)||(!native&&media.kind==='image');
  const thumb=media.thumbnail;
  const thumbReady=!!thumb&&(state.mediaReady?state.mediaReady.includes(thumb.id):thumb.ready);
  const downloading=!!state.mediaLoading?.includes(loadId)||!!state.mediaLoading?.includes(media.id);
  const nativeFailed=!ready&&!!state.mediaFailed?.includes(loadId);
  const failed=error||nativeFailed;
  const tooLarge=!ready&&!!media.downloadLimit&&loadSize>media.downloadLimit;
  const expandable=media.kind==='image'&&!passive&&(!!variants||fileControls);
  // En la web el `<img>` contra `/media/:id` ES la petición de descarga: el gateway baja el archivo y lo
  // devuelve en la misma respuesta. Esperar a `mediaReady` dejaría el hueco en blanco para siempre.
  const servedOnRequest=!native&&media.kind==='image';
  // Un documento no se pide al pintarse: la tarjeta es un icono y un nombre, no hay `<img>` que dispare la
  // descarga. Android la ordena con `media.load` (`NativeMediaStore.java:93-106`) y espera el `updateFile`, y en
  // la web hace lo mismo el puente para lo que no es foto: archivo, vídeo, audio y sticker animado, que se baja
  // entero antes de que el `<video>`, el `<audio>` o Lottie tengan nada que leer.
  const asksForDownload=native||media.kind==='file'||media.kind==='video'||media.kind==='audio'||media.kind==='sticker';
  // Las acciones del archivo se ofrecen donde tienen brazo: todas en el dispositivo, y en la web las dos que el
  // navegador sabe hacer (leer el documento proyectado y guardarlo desde la ruta de la sesión).
  const hasFileActions=native||media.kind!=='sticker';
  const viewable=(!variants||boxWidth>0)&&(ready||(servedOnRequest&&loadId>0&&canFetch&&!tooLarge));

  useEffect(()=>{
    if(!ready)return;
    lastReady.current=resourceKey;
    setManualRequest(previous=>previous===resourceKey?undefined:previous);
  },[ready,resourceKey]);
  useEffect(()=>{setLoad(false);setError(false);setNativePlayback(false);setFileError('');setDocumentOpen(false);setFileBusy(false);setThumbError(false);setVisible(false);setThumbVisible(false);setViewerOpen(false);setViewerError(false);setPendingPlayer(false);setBoxWidth(0);setRetry(0);setAutoAttempts(0);setThumbAttempts(0);setManualRequest(undefined);},[media.id,state.selfId]);
  useEffect(()=>{setThumbError(false);setThumbAttempts(0);},[thumb?.id]);
  useEffect(()=>{const image=ref.current?.querySelector<HTMLImageElement>('.media-shot>img,:scope>img');if(viewable&&image?.complete&&image.naturalWidth>0)setSharp(resourceKey+':'+retry);},[resourceKey,retry,viewable]);
  // IntersectionObserver is the fast path; the timer is a fallback for WebViews
  // that do not fire it inside virtualized lists. Avatars and small previews are eager.
  useEffect(()=>{
    const element=ref.current;
    if(!element||typeof IntersectionObserver==='undefined'){setVisible(true);return;}
    const observer=new IntersectionObserver(([entry])=>{
      setVisible(entry.isIntersecting);
      if(entry.isIntersecting&&!trackVisibility)observer.disconnect();
    });
    observer.observe(element);
    return()=>observer.disconnect();
  },[media.id,trackVisibility,state.selfId]);
  useEffect(()=>{if(eager)setVisible(true);},[eager,media.id,state.selfId]);
  useEffect(()=>{if(thumbVisible||eager){setThumbVisible(true);return;}if(!thumb||thumb.id<=0)return;const timer=setTimeout(()=>setThumbVisible(true),350);return()=>clearTimeout(timer);},[thumbVisible,eager,thumb?.id,media.id]);

  // The bubble width decides which Telegram photo size is worth downloading.
  useEffect(()=>{
    if(!variants)return;
    const element=ref.current;if(!element)return;
    // Swapping variants collapses the box until the new image decodes, so only
    // growing widths are kept; shrinking would bounce the chooser to a smaller size.
    const measure=()=>{const width=element.clientWidth||element.getBoundingClientRect().width||0;if(width>0)setBoxWidth(current=>width>current+4?width:current);};
    measure();
    if(typeof ResizeObserver==='undefined'){const timer=setTimeout(measure,80);return()=>clearTimeout(timer);}
    const observer=new ResizeObserver(measure);observer.observe(element);
    return()=>observer.disconnect();
  },[media.id,variants?.length,state.selfId]);

  useEffect(()=>{
    if(media.id>0&&thumbVisible&&(!playInView||visible)&&thumb&&thumb.id>0&&!thumbReady&&!thumbError&&native)void loadMedia(thumb.id).catch(()=>setThumbError(true));
  },[media.id,thumbVisible,thumb?.id,thumbReady,thumbError,playInView,visible]);
  useEffect(()=>{
    if(media.id>0&&auto&&visible&&!ready&&!evicted&&!failed&&!tooLarge&&asksForDownload&&loadSize<=previewLimit&&(!variants||boxWidth>0))setLoad(true);
  },[auto,visible,ready,evicted,failed,tooLarge,media.id,loadSize,asksForDownload,boxWidth,variants?.length,previewLimit]);
  useEffect(()=>{
    if(media.id<=0||!load||ready||!canFetch||tooLarge||!asksForDownload)return;
    let current=true;
    void loadMedia(loadId).catch(()=>{if(current)setError(true);});
    return()=>{current=false;};
  },[load,ready,loadId,canFetch,tooLarge,retry]);

  // A downloaded video opens in the native Media3 player once the file is on disk.
  useEffect(()=>{
    if(!pendingPlayer||!nativePlayer||!ready)return;
    setPendingPlayer(false);
    void request('media.play',{id:media.id,title:media.name}).catch(()=>setNativePlayback(true));
  },[pendingPlayer,nativePlayer,ready,media.id,media.name]);

  // Recover visible photos and previews after Telegram returns from a network outage.
  useEffect(()=>{
    const restored=state.online&&!wasOnline.current;
    wasOnline.current=state.online;
    if(!restored||!visible)return;
    if(thumb&&thumb.id>0&&!thumbReady){setThumbAttempts(0);setThumbError(false);}
    if(auto&&media.id>0&&!ready&&!evicted&&!tooLarge&&asksForDownload&&loadSize<=previewLimit&&(!variants||boxWidth>0)){setAutoAttempts(0);setError(false);setLoad(true);setRetry(value=>value+1);void loadMedia(loadId).catch(()=>setError(true));}
  },[state.online,visible,auto,media.id,ready,evicted,tooLarge,thumb?.id,thumbReady,loadId,asksForDownload,boxWidth,variants?.length,loadSize,previewLimit]);

  // A transient TDLib/WebView failure should not leave a thumbnail blank forever.
  useEffect(()=>{
    if(!thumbError||!state.online||!visible||!thumb||thumb.id<=0||!native||thumbAttempts>=2)return;
    const timer=setTimeout(()=>{setThumbAttempts(value=>value+1);setThumbError(false);},1200*(thumbAttempts+1));
    return()=>clearTimeout(timer);
  },[thumbError,state.online,visible,thumb?.id,thumbReady,thumbAttempts]);
  // Native failures arrive through mediaFailed without rejecting the bridge request,
  // so auto media must retry them too or an avatar could stay blank for the whole session.
  useEffect(()=>{
    if(!(error||nativeFailed)||!auto||!state.online||!visible||!native||!canFetch||tooLarge||loadSize>previewLimit||autoAttempts>=2)return;
    const timer=setTimeout(()=>{setAutoAttempts(value=>value+1);setError(false);setLoad(true);setRetry(value=>value+1);void loadMedia(loadId).catch(()=>setError(true));},1200*(autoAttempts+1));
    return()=>clearTimeout(timer);
  },[error,nativeFailed,auto,state.online,visible,media.id,loadId,canFetch,tooLarge,loadSize,previewLimit,autoAttempts]);
  useEffect(()=>{if(thumbReady){setThumbError(false);setThumbAttempts(0);}},[thumbReady]);

  // El visor a pantalla completa se bloquea a sí mismo, cierra con Escape, con atrás y con un toque
  // en el fondo; el bloqueo recae en el contenedor que realmente desplaza.
  const viewerHost=useRef<HTMLElement|null>(null);

  const placeholder=!thumbError&&thumbReady?mediaUrl(thumb!.id):media.minithumbnail?.startsWith('data:image/jpeg;base64,')?media.minithumbnail:undefined;
  const thumbnailVideo=!thumbError&&!!thumbReady&&!!thumb?.mime?.startsWith('video/');
  const thumbnailSticker=!thumbError&&!!thumbReady&&thumb?.mime==='application/x-tgsticker';
  const beginLoad=()=>{
    if(tooLarge)return;
    setManualRequest(resourceKey);
    setError(false);setThumbError(false);setAutoAttempts(0);setThumbAttempts(0);setLoad(true);setRetry(value=>value+1);
    if(asksForDownload)void loadMedia(loadId).catch(()=>setError(true));
    if(thumb&&thumb.id>0&&!thumbReady)void loadMedia(thumb.id).catch(()=>setThumbError(true));
  };
  const startVideo=()=>{
    if(tooLarge)return;
    setError(false);setNativePlayback(false);setRetry(value=>value+1);
    if(!ready){setManualRequest(resourceKey);setLoad(true);}
    if(!nativePlayer)return;
    if(ready)void request('media.play',{id:media.id,title:media.name}).catch(()=>setNativePlayback(true));
    else setPendingPlayer(true);
  };
  const openViewer=()=>{if(!viewable)return;setViewerError(false);viewerHost.current=scrollParentOf(ref.current);setViewerOpen(true);if(native&&!viewerReady)void loadMedia(viewerId).catch(()=>{});};
  async function fileAction(action:'media.open'|'media.export'|'media.play',id:number){
    setFileBusy(true);
    setFileError('');
    try{
      await request(action,{id,title:media.name});
    }catch(reason){setFileError(reason instanceof Error?reason.message:'No se pudo abrir el archivo.');}
    finally{setFileBusy(false);}
  }
  if(media.id===0&&media.kind==='image'&&media.minithumbnail)return <span className="media-view image media-minithumbnail"><img src={media.minithumbnail} alt={media.name||'Miniatura del chat'} loading="lazy" decoding="async"/></span>;
  if(failed&&fallback&&!passive)return <span className="media-view image" ref={ref}><button type="button" className="media-fallback" aria-label={`Reintentar foto de ${media.name}`} onClick={beginLoad} disabled={tooLarge}>{fallback}</button></span>;
  const progress=state.mediaProgress?.find(item=>item.id===loadId); const spinner=!ready&&!failed&&(downloading||load&&asksForDownload&&canFetch);
  const animationFrame=!!media.animated&&!passive;
  const aspectRatio=animationFrame&&media.width&&media.height
    ? `${Math.max(.8,Math.min(2.4,media.width/media.height))}`
    : undefined;
  function renderVideo(){
    if(passive||media.animated){
      const video=<LoopingVideo key={`${media.id}:${retry}`} src={mediaUrl(media.id)} poster={thumbnailVideo?undefined:placeholder} onError={()=>setError(true)}/>;
      return !passive&&nativePlayer?<span className="animation-player">{video}<button type="button" className="animation-enlarge" aria-label="Abrir animación a pantalla completa" onClick={startVideo}><Maximize2 size={16}/></button></span>:video;
    }
    if(!nativePlayer||nativePlayback)return <video key={`${media.id}:${retry}`} src={mediaUrl(media.id)} poster={thumbnailVideo?undefined:placeholder} controls playsInline preload="metadata" onError={()=>setError(true)}/>;
    return <span className="media-player"><video src={mediaUrl(media.id)} poster={thumbnailVideo?undefined:placeholder} muted playsInline preload="metadata" onError={()=>setNativePlayback(true)}/><button type="button" className="media-play" aria-label={`Reproducir ${media.name||'vídeo'} a pantalla completa`} onClick={startVideo}><span><Play size={26} fill="currentColor"/></span></button></span>;
  }
  function renderSticker(){
    if(media.mime.startsWith('image/')&&(media.animated||media.mime==='image/gif'))return <LoopingImage src={mediaUrl(media.id)} alt={media.name||'Sticker de Telegram'} fallback={fallback} onError={stickerError}/>;
    if(media.mime.startsWith('image/'))return <img src={mediaUrl(media.id)} alt={media.name||'Sticker de Telegram'} loading={eager?'eager':'lazy'} decoding="async" onError={stickerError}/>;
    if(media.mime.startsWith('video/'))return <LoopingVideo key={`${media.id}:${retry}`} src={mediaUrl(media.id)} poster={placeholder} onError={stickerError}/>;
    return <TgsSticker key={`${media.id}:${retry}`} id={media.id} onError={stickerError} fallback={fallback}/>;
  }
  const sharpImage=(enlarge?:boolean)=>media.mime==='image/gif'||media.animated
    ? <LoopingImage src={mediaUrl(loadId)} alt={media.name||'Imagen de Telegram'} fallback={fallback} onError={stickerError}/>
    :enlarge
    ? <span className="media-shot"><img key={`${loadId}:${retry}`} src={mediaUrl(loadId)} alt={media.name||'Imagen de Telegram'} loading={eager?'eager':'lazy'} decoding="async" onLoad={()=>setSharp(resourceKey+':'+retry)} onClick={openViewer} onError={()=>setError(true)}/><button type="button" className="media-expand" aria-label={`Ampliar ${media.name||'foto'}`} onClick={openViewer}><Maximize2 size={14}/></button></span>
    : <img key={`${loadId}:${retry}`} src={mediaUrl(loadId)} alt={media.name||'Imagen de Telegram'} loading={eager?'eager':'lazy'} decoding="async" onLoad={()=>setSharp(resourceKey+':'+retry)} onError={()=>setError(true)}/>;
  const presentation=viewable&&!error&&(!animate||visible||media.kind==='sticker'||media.kind==='video')?media.kind==='video'?renderVideo():media.kind==='audio'?<><span className="audio-cover">{placeholder&&<img src={placeholder} alt="Portada del audio" loading="eager" decoding="async" onError={()=>setThumbError(true)}/>}</span><audio key={`${media.id}:${retry}`} src={mediaUrl(media.id)} controls preload="metadata" onError={()=>setError(true)}/></>:media.kind==='sticker'?renderSticker():media.kind==='image'?sharpImage(expandable):<span className="file-ready">{thumbnailVideo?<LoopingVideo className="document-thumb" src={mediaUrl(thumb!.id)} aria-label="Vista previa animada" onError={()=>setThumbError(true)}/>:thumbnailSticker?<TgsSticker id={thumb!.id} onError={()=>setThumbError(true)}/>:placeholder?<img className="document-thumb" src={placeholder} alt="Miniatura del documento" loading="eager" decoding="async" onError={()=>setThumbError(true)}/>:<FileText/>}{media.name}</span>
      :passive||(media.animated&&ready&&!failed)?<span className="media-passive" aria-hidden="true">{fallback&&!placeholder?fallback:thumbnailVideo&&(!trackVisibility||visible)?<LoopingVideo className="media-thumbnail" src={mediaUrl(thumb!.id)}/>:thumbnailSticker&&(!trackVisibility||visible)?<TgsSticker id={thumb!.id} onError={()=>setThumbError(true)}/>:placeholder&&!thumbnailVideo&&!thumbnailSticker?<img src={placeholder} alt="" loading="eager" decoding="async"/>:spinner?<LoaderCircle className="spin" size={18}/>:media.kind==='video'?<Video size={18}/>:media.kind==='image'?<Image size={18}/>:<FileText size={18}/>}</span>
      :<button className="media-load" data-downloading={spinner} disabled={tooLarge||spinner} title={tooLarge?`Límite de descarga: ${bytes(media.downloadLimit||0)}`:undefined} onClick={media.kind==='video'&&nativePlayer?startVideo:beginLoad} aria-label={tooLarge?`Archivo demasiado grande: ${media.name}`:spinner?`Descargando ${media.name}`:`Descargar ${media.name}`}>{thumbnailVideo?<LoopingVideo className="media-thumbnail" src={mediaUrl(thumb!.id)} aria-label={`Vista previa de ${media.name||'archivo'}`} onError={()=>setThumbError(true)}/>:thumbnailSticker?<TgsSticker id={thumb!.id} onError={()=>setThumbError(true)}/>:placeholder&&<img className="media-thumbnail" src={placeholder} alt={`Miniatura de ${media.name||'archivo'}`} loading="eager" decoding="async" onError={()=>setThumbError(true)}/>}<span className="media-download-name">{media.name}</span>{spinner?<DownloadProgress name={media.name} mode={downloadDisplay} downloaded={progress?.downloaded} total={progress?.total??loadSize}/>:<><span>{media.kind==='video'?<Video/>:media.kind==='image'?<Image/>:<FileText/>}</span><Download size={18}/><small>{tooLarge?`Límite ${bytes(media.downloadLimit||0)}`:failed?'No se pudo cargar · toca para reintentar':bytes(media.size)}</small></>}</button>;
  // Sólo cuando lo que se pinta es la talla nítida tiene sentido el relleno debajo: en las ramas de
  // miniatura y de descarga el `<img>` que se ve es la propia miniatura y ocultarla sería dejar hueco.
  const lqip=media.kind==='image'&&viewable&&!error&&(!animate||visible)&&!!placeholder;
  return <span className={`media-view ${media.kind}${animationFrame?" media-animated":""}${lqip?" media-lqip":""}${lqip&&sharp===resourceKey+':'+retry?" media-sharp":""}`} ref={ref} style={lqip?{backgroundImage:`url(${placeholder})`}:undefined}>
    {animationFrame?<span className="animation-frame" style={{aspectRatio}}>{presentation}</span>:presentation}
    {ready&&hasFileActions&&fileControls&&<span className="file-actions">
      {format&&(format!=='video'||nativePlayer)&&<button type="button" disabled={fileBusy} onClick={()=>format==='video'?void fileAction('media.play',loadId):setDocumentOpen(true)}>{format==='video'?<Play size={14}/>:<FileText size={14}/>} {format==='video'?'Reproducir':'Vista previa'}</button>}
      {media.exportable!==false&&<>
        {media.kind!=='sticker'&&(nativePlayer||state.platform==='web'||state.platform==='desktop')&&<button type="button" disabled={fileBusy} onClick={()=>void fileAction('media.open',loadId)}>{state.platform==='web'||state.platform==='desktop'?'Abrir en una pestaña':'Abrir con…'}</button>}
        <button type="button" disabled={fileBusy} onClick={()=>void fileAction('media.export',viewerReady?viewerId:loadId)}><Download size={14}/> Guardar</button>
      </>}
      {fileError&&<small role="status">{fileError}</small>}
    </span>}
    {documentOpen&&format&&format!=='video'&&createPortal(<DocumentViewer key={loadId} media={{...media,id:loadId}} format={format} close={()=>setDocumentOpen(false)}/>,document.body)}
    {media.kind==='image'&&expandable&&viewerOpen&&createPortal(<PhotoViewer name={media.name} host={viewerHost.current} imageId={viewerReady&&!viewerError?viewerId:loadId} placeholder={placeholder} fail={()=>setViewerError(true)} close={()=>setViewerOpen(false)}/>,document.body)}
  </span>;
}

function scrollParentOf(from:HTMLElement|null):HTMLElement|null{
  let node=from?.parentElement||null;
  while(node){if(/(auto|scroll|hidden)/.test(getComputedStyle(node).overflowY))return node;node=node.parentElement;}
  return null;
}

function PhotoViewer({name,host,imageId,placeholder,fail,close}:{name?:string;host:HTMLElement|null;imageId:number;placeholder?:string;fail():void;close():void}){
  const ref=useRef<HTMLDivElement>(null);
  useDialog(ref,close);
  useEffect(()=>{
    // body no es quien desplaza aquí: bloquear el contenedor real es lo que impide que el
    // historial se mueva bajo el visor a pantalla completa.
    if(!host)return;
    const previous=host.style.overflow;
    host.style.overflow='hidden';
    return()=>{host.style.overflow=previous;};
  },[host]);
  return <div ref={ref} tabIndex={-1} className="media-viewer" role="dialog" aria-modal="true" aria-label={`Foto: ${name||'Telegram'}`} onClick={close}>{placeholder&&<span className="media-viewer-backdrop" style={{backgroundImage:`url(${placeholder})`}} aria-hidden="true"/>}<img className="media-viewer-image" src={mediaUrl(imageId)} alt={name||'Imagen de Telegram'} onClick={event=>event.stopPropagation()} onError={fail}/><button type="button" className="media-viewer-close" onClick={close} aria-label="Cerrar visor"><X size={20}/></button><small className="media-viewer-caption">{name||'Foto'}</small></div>;
}
