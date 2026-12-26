import type {Point} from './Systems';

export type Point3 = Point & {y:number};
export type Box = Point3 & {hx:number;hy:number;hz:number;rot:number;cs?:number;sn?:number};

/** First contact with an oriented collider along a finite ray, in [0,1]. */
export function rayBox(a:Point3,b:Point3,box:Box,padding=0):number|undefined {
  const c=box.cs??Math.cos(box.rot),s=box.sn??Math.sin(box.rot);
  const x=a.x-box.x,z=a.z-box.z,dx=b.x-a.x,dz=b.z-a.z;
  let lo=0,hi=1;
  for(let i=0;i<3;i++){
    const o=i===0?c*x-s*z:i===1?a.y-box.y:s*x+c*z;
    const d=i===0?c*dx-s*dz:i===1?b.y-a.y:s*dx+c*dz;
    const h=(i===0?box.hx:i===1?box.hy:box.hz)+padding;
    if(Math.abs(d)<1e-8){if(Math.abs(o)>h)return;continue;}
    const t0=(-h-o)/d,t1=(h-o)/d;
    lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
    if(lo>hi)return;
  }
  return lo;
}

export function overlapsFootprint(p:Point,box:Box,r:number){
  const c=box.cs??Math.cos(box.rot),s=box.sn??Math.sin(box.rot),x=p.x-box.x,z=p.z-box.z;
  const dx=Math.max(0,Math.abs(c*x-s*z)-box.hx),dz=Math.max(0,Math.abs(s*x+c*z)-box.hz);
  return dx*dx+dz*dz<r*r;
}
