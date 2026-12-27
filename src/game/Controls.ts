import {wheelZoom} from './CameraZoom';
import {Vector2} from 'three';
const capture=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space','KeyE','KeyF','KeyR','KeyQ','KeyI','KeyM','Escape']);
export class Controls{
 held=new Set<string>(); private taps=new Set<string>();pointer=new Vector2(); pointerReady=false;fire=false;mobileX=0;mobileZ=0;private ac=new AbortController();
 constructor(el:HTMLElement,onEscape:()=>void,isPlaying:()=>boolean,onZoom:(delta:number)=>void=()=>{}){const o={signal:this.ac.signal};window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat){onEscape();return;}if(isPlaying()&&capture.has(e.code)){e.preventDefault();this.held.add(e.code);if(!e.repeat)this.taps.add(e.code);}},o);window.addEventListener('keyup',e=>this.held.delete(e.code),o);window.addEventListener('blur',()=>{this.clear();},o);el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect();this.pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);this.pointerReady=e.pointerType==='mouse'||e.pointerType==='pen'||this.fire;},o);el.addEventListener('pointerdown',e=>{if(e.button===0&&isPlaying()){this.fire=true;const r=el.getBoundingClientRect();this.pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);this.pointerReady=true;}},o);window.addEventListener('pointerup',()=>this.fire=false,o);window.addEventListener('pointercancel',()=>this.fire=false,o); el.addEventListener('wheel',e=>{if(!isPlaying()||e.ctrlKey||e.metaKey||!e.deltaY)return;e.preventDefault();onZoom(wheelZoom(e.deltaY,e.deltaMode));},{...o,passive:false});el.addEventListener('contextmenu',e=>e.preventDefault(),o);}
 tap(k:string){this.taps.add(k);}
 take(...k:string[]){let yes=false;for(const key of k)if(this.taps.delete(key))yes=true;return yes;}
 axis(){const h=this.held;return{x:Number(h.has('KeyD')||h.has('ArrowRight'))-Number(h.has('KeyA')||h.has('ArrowLeft'))+this.mobileX,z:Number(h.has('KeyS')||h.has('ArrowDown'))-Number(h.has('KeyW')||h.has('ArrowUp'))+this.mobileZ};}
 clear(){this.held.clear();this.taps.clear();this.fire=false;this.mobileX=this.mobileZ=0;}
 dispose(){this.ac.abort();}
}
