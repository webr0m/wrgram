declare module 'lottie-web' {
  export interface AnimationItem { destroy():void;play():void;pause():void;goToAndStop(frame:number,isFrame:boolean):void;setSubframe(enabled:boolean):void;addEventListener(event:string,listener:()=>void):void }
  const lottie:{loadAnimation(options:{container:Element;renderer:'svg';loop:boolean;autoplay:boolean;animationData:unknown;rendererSettings?:{preserveAspectRatio:string;progressiveLoad:boolean;hideOnTransparent:boolean;focusable:boolean}}):AnimationItem};
  export default lottie;
}
declare module 'lottie-web/build/player/lottie_light_canvas' {
  export interface AnimationItem { readonly frameRate:number;readonly totalFrames:number;readonly isLoaded:boolean;destroy():void;play():void;pause():void;goToAndStop(frame:number,isFrame:boolean):void;setSubframe(enabled:boolean):void;addEventListener(event:string,listener:()=>void):void }
  const lottie:{loadAnimation(options:{renderer:'canvas';loop:boolean;autoplay:boolean;animationData:unknown;rendererSettings:{context:CanvasRenderingContext2D;clearCanvas:boolean;dpr:number;preserveAspectRatio:string}}):AnimationItem};
  export default lottie;
}
