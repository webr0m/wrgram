import { useRef, useState } from 'react';
import { Film, X } from 'lucide-react';
import { Modal } from './dialogs';
import { releaseAttachment } from './web-attachments';
import { storyMethod, type StoryDraft } from './web-story';

type Enviar = <T = unknown>(method: string, params?: Record<string, unknown>) => Promise<T>;

/**
 * Ronda ED: el diálogo de `NativeBridge.java:453-461`, que en Android arma un `LinearLayout` con `ImageView`,
 * dos `EditText`, un `RadioGroup` y dos botones, y aquí es el panel de revisión de la web.
 *
 * **Qué se copia, renglón a renglón.** El título de `:461`, la miniatura recortada de `:455`, el campo de texto
 * con su `LengthFilter(1024)` de `:456`, el del enlace con el `LengthFilter(200)` de `:457`, las tres audiencias
 * de `:458` con los rótulos de `strings.xml:23`, `strings.xml:24` y `strings.xml:25` y «Mis contactos» marcada al
 * montar, el aviso de `:460`, el botón positivo deshabilitado durante la escritura (`:473`), la negativa que
 * descarta el borrador (`:461`, `:462` y `discardStoryDraft` de `:487`) y el `Toast` de `:467`, que en la web es
 * el aviso del propio panel porque el formulario sigue abierto.
 *
 * **Qué no puede copiarse.** Dos cosas, y las dos se dicen en pantalla. La frase de `:460` «Nada se envía a
 * servidores de WRGram» es cierta en el teléfono y falsa en la web: el archivo sube al gateway para que TDLib
 * lo publique, así que el aviso dice lo que de verdad pasa. Y el interruptor de silencio, que en Android sale del
 * metadato `HAS_AUDIO` del archivo (`VideoStoryProcessor.java:56`) y aquí lo elige la persona, porque el
 * navegador no mira pistas de audio.
 */
/** `NativeBridge.java:456` y `:457`: los dos `LengthFilter` del formulario. */
const PIE_MAX = 1024, ENLACE_MAX = 200;
/** `NativeBridge.java:467`: `(?i)^(https?://|tg://).{3,}$`. */
const ENLACE = /^(https?:\/\/|tg:\/\/).{3,}$/i;
/** `NativeBridge.java:458`: el orden del `RadioGroup`, con los rótulos de `strings.xml:23`, `:24` y `:25`. */
const AUDIENCIAS: [string, string][] = [['contacts', 'Mis contactos (predeterminado)'], ['everyone', 'Todos en Telegram'], ['close', 'Mejores amigos']];

export function StoryComposer({ draft, send, close, done }: { draft: StoryDraft; send: Enviar; close(): void; done(message: string): void }) {
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [audience, setAudience] = useState('contacts'); // `:458`: `audiences.check(contacts.getId())`.
  const [silent, setSilent] = useState(false);
  const [busy, setBusy] = useState(false); // `:473` deshabilita el positivo y `:478` lo devuelve tras el error.
  const [aviso, setAviso] = useState('');
  const enlace = useRef<HTMLInputElement>(null);
  const video = draft.kind === 'video';
  const avisoDe = `Se publicará en tu cuenta de Telegram durante 24 horas.${video ? ` Duración: ${(draft.duration ?? 0).toFixed(1)} s. Telegram exige MP4 H.265 de 720 × 1280; si el archivo no cumple ese formato, puede rechazarse.` : ' La foto se ajustó localmente a 1080 × 1920.'} El área de enlace es opcional y se coloca sobre el borde inferior. El archivo sube al gateway de WRGram solo para publicarse en Telegram y sale de su cola cuando caduca.`;

  function soltar() { releaseAttachment(draft.token); }

  /** `:461`/`:462` → `finishStoryDraft` → `discardStoryDraft` (`:487`): cancelar borra lo preparado. */
  function cancelar() { soltar(); void send('attachment.discard', { token: draft.token }).catch(() => undefined); close(); }

  /** `:463-472`: el botón positivo comprueba el enlace, arma el `PostStory` y no se cierra si Telegram falla. */
  async function publicar(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const url = link.trim(); // `:466`.
    if (url && (url.length > ENLACE_MAX || !ENLACE.test(url))) { setAviso('El enlace debe empezar por http://, https:// o tg://.'); enlace.current?.focus(); return; } // `:467`.
    setBusy(true);
    try {
      await send(storyMethod(draft.kind), { token: draft.token, text: text.trim(), link: url, audience, silent }); // `:465` y `:472`.
      soltar();
      done(video ? 'Historia de vídeo publicada en Telegram.' : 'Historia de foto publicada en Telegram.');
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'Telegram no publicó la historia.'); // `:479` enseña el error tal cual.
      setBusy(false); // `:478`.
    }
  }

  return <Modal title={video ? 'Revisar historia de vídeo' : 'Revisar historia de foto'} close={cancelar}>
    <div className="story-review">
      {draft.preview ? <img className="story-preview" src={draft.preview} alt="" />
        : <div className="story-preview story-preview-empty"><Film size={26} /><span>{draft.name}</span><small>{draft.mime}</small></div>}
      <p className="story-note">{avisoDe}</p>
      <form onSubmit={event => void publicar(event)}>
        <label className="story-field"><span>Texto de la historia (opcional)</span>
          <textarea value={text} maxLength={PIE_MAX} rows={3} placeholder="Texto de la historia (opcional)" onChange={event => setText(event.target.value)} /></label>
        <label className="story-field"><span>Enlace del área (opcional)</span>
          <input ref={enlace} value={link} maxLength={ENLACE_MAX} inputMode="url" placeholder="Enlace del área (opcional)" onChange={event => setLink(event.target.value)} />
          <small>{`${link.trim().length}/${ENLACE_MAX}`}</small></label>
        <div className="story-audience" role="radiogroup" aria-label="Audiencia de la historia">
          {AUDIENCIAS.map(([key, label]) => <label key={key}><input type="radio" name="story-audience" value={key} checked={audience === key} onChange={() => setAudience(key)} />{label}</label>)}
        </div>
        {video && <label className="story-silent"><input type="checkbox" checked={silent} onChange={event => setSilent(event.target.checked)} />Publicar sin sonido</label>}
        {aviso && <p className="story-error" role="alert"><X size={14} />{aviso}</p>}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={cancelar} disabled={busy}>Cancelar</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Publicando…' : 'Publicar historia'}</button>
        </div>
      </form>
    </div>
  </Modal>;
}
