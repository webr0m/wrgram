import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, LoaderCircle, Pencil, QrCode, ShieldCheck } from 'lucide-react';
import { Brand } from './Brand';
import type { State } from './contract';
import './web-auth.css';

type Run = <T = unknown>(method: string, params?: Record<string, unknown>) => Promise<T | undefined>;
export type WebLoginMode = 'qr' | 'phone';

/** TDLib cannot change a pending QR into a phone login. The server guards this reset against ready sessions. */
export async function switchWebLoginToPhone(run: Run, auth: string): Promise<boolean> {
  if (auth === 'phone') return true;
  if (auth === 'ready') return false;
  if (!await run('logout', { onlyPending: true })) return false;
  return !!await run('connect');
}

export function WebAuth({ state, run, initialMode = 'qr' }: { state: State; run: Run; initialMode?: WebLoginMode }) {
  const [mode, setMode] = useState<WebLoginMode>(initialMode);
  const [value, setValue] = useState(''), [phone, setPhone] = useState('');
  const [first, setFirst] = useState(''), [last, setLast] = useState('');
  const [recover, setRecover] = useState(false), [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState(''), [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const booted = useRef(false), qrRequested = useRef(false), locked = useRef(false);
  const runRef = useRef(run); runRef.current = run;
  const step = state.auth;
  const welcome = !state.consent || step === 'welcome' || step === 'closed';
  const showQr = mode === 'qr' && (welcome || step === 'phone' || step === 'qr' || step === 'starting');
  const waiting = busy || state.busy;

  async function act(action: () => Promise<unknown>) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try { if (!await action()) setError('No se pudo completar el acceso. Vuelve a intentarlo.'); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo conectar con Telegram.'); }
    finally { locked.current = false; setBusy(false); }
  }
  useEffect(() => {
    if (!state.access.checked || !welcome || booted.current) return;
    booted.current = true;
    void act(() => runRef.current('connect'));
  }, [state.access.checked, welcome]);
  useEffect(() => {
    if (mode !== 'qr' || step !== 'phone' || welcome || busy || qrRequested.current) return;
    qrRequested.current = true;
    void act(() => runRef.current('authenticate.qr'));
  }, [mode, step, welcome, busy]);
  useEffect(() => {
    setValue(''); setRecover(false); setRecoveryCode(''); setNewPassword(''); setHint('');
  }, [step]);

  function changeToPhone() {
    setValue(''); setError('');
    if (welcome) { setMode('phone'); return; }
    void act(async () => {
      if (!await switchWebLoginToPhone(runRef.current, step)) return false;
      setMode('phone'); qrRequested.current = false; return true;
    });
  }
  function changeToQr() {
    qrRequested.current = false; setMode('qr'); setValue(''); setError('');
    if (step !== 'phone' && !welcome) {
      qrRequested.current = true;
      void act(() => runRef.current('authenticate.qr'));
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const credential = step === 'phone' ? phone : value;
    if (step !== 'phone') setValue('');
    void act(() => runRef.current('authenticate', { value: credential }));
  }
  const title = showQr ? 'Inicia sesión con QR' : step === 'code' ? 'Revisa tu Telegram' : step === 'password' ? 'Tu contraseña' : step === 'email' ? 'Tu correo electrónico' : step === 'emailCode' ? 'Revisa tu correo' : step === 'registration' ? 'Tu nombre' : 'Tu número de teléfono';
  const label = step === 'password' ? 'Contraseña de verificación en dos pasos' : step === 'code' ? 'Código de acceso' : step === 'email' ? 'Correo electrónico' : step === 'emailCode' ? 'Código del correo' : 'Teléfono';
  return <section className="web-auth" aria-label="Inicio de sesión de WRGram">
    <div className="web-auth-form">
      {showQr ? <div className="web-auth-qr" aria-busy={!state.qrImage || waiting}>
        {step === 'qr' && state.qrImage ? <img src={state.qrImage} alt="Código QR temporal para vincular Telegram"/> : <LoaderCircle className="spin" size={36} aria-label="Preparando código QR"/>}
      </div> : <div className="web-auth-brand"><Brand/></div>}
      <h1>{title}</h1>
      {showQr ? <>
        <ol><li>Abre Telegram en tu teléfono.</li><li>Ve a <strong>Ajustes → Dispositivos → Vincular dispositivo</strong>.</li><li>Apunta la cámara a este código para entrar en WRGram.</li></ol>
        <button type="button" className="web-auth-alternative" disabled={waiting} onClick={changeToPhone}>Iniciar sesión con número de teléfono</button>
      </> : <>
        <p className="web-auth-caption">{step === 'code' ? 'Introduce el código que recibiste de Telegram.' : step === 'password' ? 'Tu cuenta está protegida con una contraseña adicional.' : step === 'emailCode' ? `Introduce el código enviado a ${state.authEmailPattern || 'tu correo'}.` : step === 'email' ? 'Telegram necesita verificar tu correo electrónico.' : step === 'registration' ? 'Completa el nombre de tu nueva cuenta de Telegram.' : 'Confirma el prefijo de tu país e introduce tu número de teléfono completo.'}</p>
        {phone && step === 'code' && <button type="button" className="web-auth-edit" disabled={waiting} onClick={changeToPhone}>{phone}<Pencil size={16}/><span className="sr-only">Cambiar número</span></button>}
        {recover ? <form onSubmit={event => { event.preventDefault(); const params = { code: recoveryCode, password: newPassword, hint }; setRecoveryCode(''); setNewPassword(''); void act(() => runRef.current('auth.recover.reset', params)); }}>
          <p>Introduce el código enviado a {state.authRecoveryPattern || 'tu correo de recuperación'} y elige una contraseña nueva.</p>
          <label>Código de recuperación<input autoComplete="one-time-code" value={recoveryCode} onChange={event => setRecoveryCode(event.target.value)} maxLength={64} disabled={waiting} required/></label>
          <label>Nueva contraseña<input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} maxLength={256} disabled={waiting} required/></label>
          <label>Pista (opcional)<input value={hint} onChange={event => setHint(event.target.value)} maxLength={64} disabled={waiting}/></label>
          <button className="primary full" disabled={waiting || !recoveryCode.trim() || !newPassword}>Guardar contraseña</button>
          <button type="button" className="web-auth-alternative" disabled={waiting} onClick={() => setRecover(false)}>Volver a la contraseña</button>
        </form> : step === 'registration' ? <form onSubmit={event => { event.preventDefault(); void act(() => runRef.current('auth.register', { firstName: first, lastName: last })); }}>
          <label>Nombre<input autoComplete="given-name" value={first} onChange={event => setFirst(event.target.value)} maxLength={64} disabled={waiting} required/></label>
          <label>Apellido (opcional)<input autoComplete="family-name" value={last} onChange={event => setLast(event.target.value)} maxLength={64} disabled={waiting}/></label>
          {state.authTerms && <details><summary>Términos de servicio de Telegram</summary><p>{state.authTerms}</p></details>}
          {state.authMinAge ? <p className="web-auth-caption">Debes tener al menos {state.authMinAge} años para registrarte en Telegram.</p> : null}
          <button className="primary full" disabled={waiting || !first.trim()}>Crear cuenta</button>
        </form> : !welcome && ['phone', 'code', 'password', 'email', 'emailCode'].includes(step) ? <form onSubmit={submit}>
          <label>{label}<input key={step} autoFocus type={step === 'phone' ? 'tel' : step === 'password' ? 'password' : step === 'email' ? 'email' : 'text'} inputMode={step === 'code' || step === 'emailCode' ? 'numeric' : undefined} autoComplete={step === 'phone' ? 'tel' : step === 'password' ? 'current-password' : step === 'code' || step === 'emailCode' ? 'one-time-code' : 'email'} autoCorrect="off" spellCheck={false} placeholder={step === 'phone' ? '+56 9 1234 5678' : undefined} value={step === 'phone' ? phone : value} onChange={event => step === 'phone' ? setPhone(event.target.value) : setValue(event.target.value)} maxLength={step === 'password' ? 256 : step === 'email' ? 254 : 32} disabled={waiting} required/></label>
          {step === 'password' && state.authHint && <p className="web-auth-caption">Pista: {state.authHint}</p>}
          <button className="primary full" disabled={waiting || !(step === 'phone' ? phone : value).trim()}>{waiting ? <LoaderCircle className="spin" size={20}/> : <>Siguiente<ArrowRight size={19}/></>}</button>
          {(step === 'code' || step === 'emailCode') && <button type="button" className="web-auth-alternative" disabled={waiting} onClick={() => void act(() => runRef.current('auth.resend'))}>Reenviar código</button>}
          {step === 'password' && state.authRecoveryAvailable && <button type="button" className="web-auth-alternative" disabled={waiting} onClick={() => void act(async () => { const result = await runRef.current('auth.recover.request'); if (result) setRecover(true); return result; })}>¿Olvidaste la contraseña?</button>}
        </form> : <p role="status"><LoaderCircle className="spin" size={20}/>Conectando con Telegram…</p>}
        {step === 'phone' && <button type="button" className="web-auth-alternative" disabled={waiting} onClick={changeToQr}><QrCode size={18}/>Iniciar sesión con código QR</button>}
      </>}
      {(error || state.error) && <div className="web-auth-error" role="alert"><p>{error || state.error}</p>{(welcome || showQr) && <button type="button" className="web-auth-alternative" disabled={waiting} onClick={() => void act(() => runRef.current(welcome ? 'connect' : 'authenticate.qr'))}>Reintentar conexión</button>}</div>}
      {state.notice && <p role="status">{state.notice}</p>}
      <p className="web-auth-disclosure"><ShieldCheck size={17}/>Cliente independiente de Telegram. Al entrar, WRGram mantiene tu sesión en su servidor para conectar este navegador con Telegram.</p>
      <footer>WRGram · 17 años o más · <a href="https://telegram.org/tos" target="_blank" rel="noreferrer">Términos de Telegram</a> · <a href="/android/privacy/" target="_blank" rel="noreferrer">Privacidad</a></footer>
    </div>
  </section>;
}
