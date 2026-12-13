import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AssistantModels } from '../src/AssistantModels';
import type { WriaOption } from '../../../packages/assistant/src/options';
function Review() {
  const [option, setOption] = useState<WriaOption>('primary');
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  return <main>
    <p>Prueba local del selector · sin inferencias ni cuenta Telegram</p>
    <AssistantModels option={option} busy={busy} select={next => { setConsent(false); setOption(next); }}/>
    <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>Consentimiento de prueba</label>
    <label><input type="checkbox" checked={busy} onChange={e => setBusy(e.target.checked)}/>Simular generación</label>
    <output id="selection">{option} · consentimiento: {String(consent)}</output>
    <style>{`body{margin:0;background:#10151d;color:#f3f6fa;font:15px system-ui;--line:#344354;--muted:#aab6c5;--accent:#85c5ff;--soft:#1b2c40}main{max-width:620px;margin:20px auto;padding:14px}label,output{display:block;margin-top:10px}summary{color:inherit}a{color:var(--accent)}button{color:inherit;background:transparent}`}</style>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Review/>);
