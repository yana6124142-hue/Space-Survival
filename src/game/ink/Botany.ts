import {riverWidth,riverZ,terrainHeight,trackX} from '../Landscape';

export const tuftSpan=10;
const count=37;

function random(i:number,j:number,salt:number){
 let h=Math.imul(i,1597334677)^Math.imul(j,3812015801)^Math.imul(salt,2798796415);
 h=Math.imul(h^(h>>>16),2246822507);
 h=Math.imul(h^(h>>>13),3266489909);
 return ((h^(h>>>16))>>>0)/4294967296;
}

/** Broad, contiguous growth regions with a second scale for small clearings. */
export function growthAt(x:number,z:number){
 return .51+.22*Math.sin(x*.34+Math.sin(z*.25)*1.54)+.17*Math.cos(z*.42-x*.23)+.11*Math.sin(x*.95+z*.64);
}

// Match the actual 1 m triangulated world mesh, not the continuous collision
// height evaluated at an arbitrary point between its vertices.
export function grassFloor(x:number,z:number){
 const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;
 const p=terrainHeight(a+1,b),q=terrainHeight(a,b+1);
 return u+v<=1?terrainHeight(a,b)*(1-u-v)+p*u+q*v:
  terrainHeight(a+1,b+1)*(u+v-1)+p*(1-v)+q*(1-u);
}

export function makeTufts(column:number,row:number){
 const place:number[]=[],shape:number[]=[];
 for(let v=0;v<count;v++)for(let u=0;u<count;u++){
  const i=column*count+u,j=row*count+v;
  const x=(i+.07+.86*random(i,j,3))*tuftSpan/count;
  const z=(j+.07+.86*random(i,j,9))*tuftSpan/count;
  const lip=Math.abs(z-riverZ(x))-riverWidth(x);
  if(lip<.28)continue;
  const path=Math.abs(x-trackX(x,z));
  const patch=growthAt(x,z);
  const edge=Math.min(1,Math.max(0,(path-.72)/1.15));
  const chance=Math.min(.98,Math.max(0,(patch-.20)*1.67))*edge;
  if(random(i,j,2)>chance)continue;
  const plants=patch>.52&&random(i,j,8)>.27?3:2;
  const cluster=.71+random(i,j,6)*.57;
  for(let k=0;k<plants;k++){
   const px=x+(random(i,j,15+k)-.5)*.23;
   const pz=z+(random(i,j,18+k)-.5)*.24;
   if(Math.abs(pz-riverZ(px))-riverWidth(px)<.24)continue;
   const seed=random(i,j,33+k);
   place.push(px,grassFloor(px,pz)+.012,pz);
   shape.push((.20+random(i,j,21+k)*.33)*cluster,
    (random(i,j,24+k)-.49)*.32,seed,.46+random(i,j,29+k)*.54);
  }
 }
 return {place:new Float32Array(place),shape:new Float32Array(shape)};
}
