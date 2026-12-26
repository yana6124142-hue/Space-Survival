import {clamp} from './Systems';

export const SPAN=64;
export const riverZ=(x:number)=>-8.5+Math.sin(x*.079)*6.2+Math.sin(x*.021)*9.4;
export const bridgeX=(x:number)=>2.4+Math.round((x-2.4)/SPAN)*SPAN;
export const riverWidth=(x:number)=>1.8+.53*(1+Math.cos(x*.093));
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function hills(x:number,z:number){
 const d2=x*x+z*z;
 const relief=(Math.sin(x*.092+Math.cos(z*.051))*Math.cos(z*.092)*.93+Math.cos(z*.22-x*.12)*.38+Math.sin(x*.037+z*.04)*.73);
 const ridge=Math.sin(x*.053-z*.051+Math.sin(x*.12+z*.11)*.45);
 return relief*(d2>550?1:.37+Math.sqrt(d2)*.027)+(ridge**4-.36)*.88;
}
export function terrainHeight(x:number,z:number){
 const d=Math.abs(z-riverZ(x)),w=riverWidth(x),amount=1-smooth(w*.30,w+1.43,d);
 const bridge=(1-smooth(1.24,1.84,Math.abs(x-bridgeX(x))))*(1-smooth(w+.35,w+2.28,d));
 return hills(x,z)-amount*.91+bridge*(amount*.91+.025);
}
export function surface(x:number,z:number):'water'|'bridge'|'land'{
 if(Math.abs(z-riverZ(x))>riverWidth(x))return 'land';
 return Math.abs(x-bridgeX(x))<1.49?'bridge':'water';
}
export const wetSpeed=(x:number,z:number)=>surface(x,z)==='water'?.69:1;
export function trackX(x:number,z:number){
 const sway=1.75*Math.sin(z*.13)+.32*Math.sin(z*.49);
 return bridgeX(x)+sway*smooth(3.25,11.5,Math.abs(z-riverZ(x)));
}

// The ground shader uses the same shoreline, route and crossing as simulation and radar.
export const LANDSCAPE_GLSL=`
float riverZ(float x){return -8.5+sin(x*.079)*6.2+sin(x*.021)*9.4;}
float riverWidth(float x){return 1.8+.53*(1.+cos(x*.093));}
float bridgeX(float x){return 2.4+floor((x-2.4)/64.+.5)*64.;}
float routeX(vec2 xz){return bridgeX(xz.x)+(1.75*sin(xz.y*.13)+.32*sin(xz.y*.49))*smoothstep(3.25,11.5,abs(xz.y-riverZ(xz.x)));}
`;
