import {wheelZoom} from './CameraZoom';
import {Vector2} from 'three';

const capture=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space','KeyE','KeyF','KeyR','KeyQ','KeyI','KeyM','Escape']);

export class Controls{
 held=new Set<string>();
 private taps=new Set<string>();
 pointer=new Vector2();
 pointerReady=false;
 fire=false;
 mobileX=0;
 mobileZ=0;
 private firePointer:number|null=null;
 private ac=new AbortController();

 constructor(private el:HTMLElement,onEscape:()=>void,isPlaying:()=>boolean,onZoom:(delta:number)=>void=()=>{}){
  const o={signal:this.ac.signal};
  window.addEventListener('keydown',e=>{
   if(e.code==='Escape'&&!e.repeat){onEscape();return;}
   if(isPlaying()&&capture.has(e.code)){
    e.preventDefault();this.held.add(e.code);
    if(!e.repeat)this.taps.add(e.code);
   }
  },o);
  window.addEventListener('keyup',e=>this.held.delete(e.code),o);
  window.addEventListener('blur',()=>this.clear(),o);
  const aim=(e:PointerEvent)=>{
   const r=el.getBoundingClientRect();
   this.pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
   this.pointerReady=true;
  };
  el.addEventListener('pointermove',e=>{
   if(!isPlaying())return;
   if(this.firePointer!==null?this.firePointer===e.pointerId:e.pointerType!=='touch')aim(e);
  },o);
  el.addEventListener('pointerdown',e=>{
   if(e.button!==0||this.firePointer!==null||!isPlaying())return;
   aim(e);this.firePointer=e.pointerId;this.fire=true;this.taps.add('PointerFire');
   // Keep receiving aim and release events even if the pointer leaves the arena.
   if(e.isTrusted)el.setPointerCapture(e.pointerId);
  },o);
  const release=(e:PointerEvent)=>{
   if(e.pointerId!==this.firePointer)return;
   this.firePointer=null;this.fire=false;
  };
  window.addEventListener('pointerup',release,o);
  window.addEventListener('pointercancel',e=>{if(e.pointerId===this.firePointer){this.taps.delete('PointerFire');release(e);}},o);
  el.addEventListener('lostpointercapture',release,o);
  el.addEventListener('wheel',e=>{
   if(!isPlaying()||e.ctrlKey||e.metaKey||!e.deltaY)return;
   e.preventDefault();onZoom(wheelZoom(e.deltaY,e.deltaMode));
  },{...o,passive:false});
  el.addEventListener('contextmenu',e=>e.preventDefault(),o);
 }
 tap(k:string){this.taps.add(k);}
 take(...k:string[]){let yes=false;for(const key of k)if(this.taps.delete(key))yes=true;return yes;}
 axis(){const h=this.held;return{x:Number(h.has('KeyD')||h.has('ArrowRight'))-Number(h.has('KeyA')||h.has('ArrowLeft'))+this.mobileX,z:Number(h.has('KeyS')||h.has('ArrowDown'))-Number(h.has('KeyW')||h.has('ArrowUp'))+this.mobileZ};}
 clear(){
  const pointer=this.firePointer;
  this.held.clear();this.taps.clear();this.firePointer=null;this.fire=false;this.pointerReady=false;this.mobileX=this.mobileZ=0;
  if(pointer!==null&&this.el.hasPointerCapture(pointer))this.el.releasePointerCapture(pointer);
 }
 dispose(){this.ac.abort();}
}
