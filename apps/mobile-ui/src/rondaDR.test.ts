import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ageGranted, ageStateOf, accessCountries } from '../../api/src/telegram/web-access';
const read=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');

describe('acceso sin formulario de edad en los tres clientes',()=>{
  it('solo concede el marco de acceso a una sesión existente',()=>{
    expect(ageGranted(null)).toBe(false);expect(ageStateOf(null)).toBeUndefined();
    expect(ageStateOf({})).toEqual({checked:true,allowed:true,blocked:false,expiresAt:0});
    expect(accessCountries()).toEqual([]);
  });
  it('el shell compartido conserva la inicialización y ofrece Telegram directamente',()=>{
    const app=read('./App.tsx');
    expect(app).not.toContain('<AgeGate');expect(app).not.toContain("from './AgeGate'");
    expect(app).toContain('refreshInitialState()');expect(app).toContain('<WebAuth state={state}');
    expect(app).toContain('state.authTerms');expect(app).toContain('state.authMinAge');
  });
  it('la compatibilidad nativa no analiza fechas ni pausa Telegram al declarar',()=>{
    const bridge=read('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
    const arm=bridge.split('case "access.declare":')[1].split('case "updates.check":')[0];
    expect(arm).toContain('a.ok(session.accessState())');expect(arm).not.toContain('BridgePolicy.text');expect(arm).not.toContain('LocalDate');
  });
   it('Windows no fabrica una declaración local y abre la PWA de inicio de sesión',()=>{
     const policy=read('../../desktop/src/WRGram.Desktop/DesktopPolicy.cs');
     const window=read('../../desktop/src/WRGram.Desktop/MainWindow.xaml.cs');
     expect(policy).toContain('AppAddress = "https://wrgram.webrom.cc/app/"');
     expect(window).toContain('core.Navigate(DesktopPolicy.AppAddress)');
     expect(window).not.toContain('AgeGate');
   });
});
