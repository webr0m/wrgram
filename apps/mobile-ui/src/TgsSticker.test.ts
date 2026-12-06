import { afterEach, describe, expect, it, vi } from 'vitest';
const harness = vi.hoisted(() => ({ effect: undefined as undefined | (() => (() => void) | void), node: { classList: {add:vi.fn(),remove:vi.fn()},replaceChildren:vi.fn() }, player: {play:vi.fn(),pause:vi.fn(),destroy:vi.fn(),goToAndStop:vi.fn(),setSubframe:vi.fn(),addEventListener:vi.fn()}, load:vi.fn(async()=>({layers:[]})) }));
vi.mock('react',()=>({useRef:()=>({current:harness.node}),useEffect:(effect:()=>void)=>{harness.effect=effect;}}));
vi.mock('./bridge',()=>({snapshot:()=>({selfId:'account1'}),mediaUrl:()=>'/media/77'}));
vi.mock('./tgs-cache',()=>({tgsAnimations:{load:harness.load}}));
vi.mock('lottie-web/build/player/lottie_light',()=>({default:{loadAnimation:()=>harness.player}}));
import { TgsSticker } from './TgsSticker';
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});
describe('reproducción de emojis animados',()=>{
  it('carga solo cerca de la pantalla y pausa en segundo plano o con movimiento reducido',async()=>{
    let visibility: ((entries:{isIntersecting:boolean}[])=>void)|undefined;
    const documentState=Object.assign(new EventTarget(),{hidden:false});
    const motion=Object.assign(new EventTarget(),{matches:false});
    vi.stubGlobal('document',documentState);vi.stubGlobal('matchMedia',()=>motion);
    vi.stubGlobal('IntersectionObserver',class{constructor(callback:typeof visibility){visibility=callback;}observe(){}disconnect(){}});
    TgsSticker({id:77,onError:vi.fn()});const cleanup=harness.effect!();
    expect(harness.load).not.toHaveBeenCalled();
    visibility!([{isIntersecting:true}]);await vi.waitFor(()=>expect(harness.player.setSubframe).toHaveBeenCalledWith(true));
    expect(harness.load).toHaveBeenCalledWith('account1:77',expect.any(Function)); expect(harness.player.play).toHaveBeenCalled();
    documentState.hidden=true;documentState.dispatchEvent(new Event('visibilitychange'));expect(harness.player.pause).toHaveBeenCalled();
    documentState.hidden=false;motion.matches=true;motion.dispatchEvent(new Event('change'));expect(harness.player.goToAndStop).toHaveBeenCalledWith(0,true);
    cleanup?.();expect(harness.player.destroy).toHaveBeenCalledTimes(1);
  });
});
