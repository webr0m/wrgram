import { useEffect, useRef, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { onSecurity, unlockWith } from './web-security'; import { registerOverlay } from './dialogs';

/**
 * Ronda EC: la pantalla de bloqueo de la web, copiada de `AppLockScreen.java`.
 *
 * **Qué es.** En Android el `overlay` se monta sobre la raíz de la actividad (`AppLockScreen.java:50-55`) y solo se
 * quita cuando el sistema autentica (`:57-61`, `:65-67`). Aquí el equivalente es un fijo a pantalla completa sobre la
 * app, y el puesto del `BiometricPrompt` lo ocupa un campo de código: el navegador no puede pedir la credencial del
 * equipo, así que la puerta es propia y lo dice a la vista —la biometría nunca se simula—.
 *
 * **Qué se copia.** Las tres líneas de texto que arma `build()` —la marca (`AppLockScreen.java:98`), el título (`:105`)
 * y el subtítulo (`:113`), con sus frases de `strings.xml:27`, `strings.xml:28` y `strings.xml:30`—, el botón único
 * (`AppLockScreen.java:128`) y el estado de error que `setStatus` (`:226`) escribe tras un intento fallido
 * (`:205-222`). El subtítulo es el de la variante sin biometría, que en la web es la única: aquí nunca hay huella.
 *
 * **Qué no tapa.** El `overlay` de Android cubre los píxeles, no la memoria, y este también: lo que el navegador ya
 * descargó sigue en su ficha local. El bloqueo es de la ventana y del acceso, no un cifrado del historial, y la
 * pantalla de ajustes lo dice con las mismas palabras que el aviso de `AppLock.java:51`.
 */
export function AppLockScreen() {
  const [locked, setLocked] = useState(false);
  const [code, setCode] = useState('');
  const [aviso, setAviso] = useState('');
  const [intentando, setIntentando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => onSecurity(estado => {
    setLocked(estado.locked);
    if (!estado.locked) { setCode(''); setAviso(''); }
  }), []);
  useEffect(() => {
    if (!locked) return;
    // La puerta manda sobre la pila: el atrás y el Escape se quedan aquí, no cierran el panel de debajo.
    const dejar = registerOverlay({ close: () => undefined });
    campo.current?.focus();
    return dejar;
  }, [locked]);
  if (!locked) return null;
  async function intentar(event: React.FormEvent) {
    event.preventDefault();
    if (intentando) return;
    setIntentando(true);
    const abierto = await unlockWith(code);
    setIntentando(false);
    setCode('');
    if (!abierto) { setAviso('No se reconoció el código. Inténtalo de nuevo.'); campo.current?.focus(); }
  }
  return <div className="app-lock-web" role="dialog" aria-modal="true" aria-labelledby="app-lock-title" onContextMenu={event => event.preventDefault()}>
    <span className="app-lock-mark">WRGram</span>
    <h2 id="app-lock-title">WRGram está bloqueado</h2>
    <p className="app-lock-subtitle">Escribe el código que guardaste en este navegador para continuar. WRGram no pide el PIN, el patrón ni la contraseña de tu equipo, y no guarda tu código.</p>
    <form onSubmit={event => void intentar(event)}>
      <input ref={campo} type="password" inputMode="numeric" autoComplete="off" aria-label="Código de desbloqueo" placeholder="Código" value={code} maxLength={8} onChange={event => { setCode(event.target.value.replace(/[^0-9]/g, '')); setAviso(''); }} />
      <button className="primary" type="submit" disabled={intentando || code.length < 4}>{intentando ? 'Comprobando…' : 'Desbloquear'}</button>
    </form>
    {aviso && <p className="app-lock-status" role="alert"><LockKeyhole size={13}/>{aviso}</p>}
  </div>;
}
