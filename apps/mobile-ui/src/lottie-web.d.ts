declare module 'lottie-web' {
  export interface AnimationItem { destroy():void;play():void;pause():void;goToAndStop(frame:number,isFrame:boolean):void;setSubframe(enabled:boolean):void;addEventListener(event:string,listener:()=>void):void }
  const lottie:{loadAnimation(options:{container:Element;renderer:'svg';loop:boolean;autoplay:boolean;animationData:unknown;rendererSettings?:{preserveAspectRatio:string;progressiveLoad:boolean;hideOnTransparent:boolean;focusable:boolean}}):AnimationItem};
  export default lottie;
}
declare module 'lottie-web/build/player/lottie_light' {
  export interface AnimationItem { destroy():void;play():void;pause():void;goToAndStop(frame:number,isFrame:boolean):void;setSubframe(enabled:boolean):void;addEventListener(event:string,listener:()=>void):void }
  const lottie:{loadAnimation(options:{container:Element;renderer:'svg';loop:boolean;autoplay:boolean;animationData:unknown;rendererSettings?:{preserveAspectRatio:string;progressiveLoad:boolean;hideOnTransparent:boolean;focusable:boolean}}):AnimationItem};
  export default lottie;
}
