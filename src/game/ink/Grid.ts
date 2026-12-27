import {inkCellSize} from '../InkCapture';

export type Pair = readonly [number,number];
export type Grid = {
 readonly cell: Pair;
 readonly offset: Pair;
 readonly size: Pair;
};
export type InkFrameLayout = {
 readonly native: Pair;
 readonly dpr: number;
 readonly world: Grid;
 readonly detail: Grid;
};

const mod=(value:number,base:number)=>((value%base)+base)%base;

function grid(native:Pair,cell:Pair,shift:Pair):Grid{
 return {
  cell,
  offset:[Math.floor(mod(shift[0],cell[0])),Math.floor(mod(shift[1],cell[1]))],
  size:[Math.ceil(native[0]/cell[0])+2,Math.ceil(native[1]/cell[1])+2],
 };
}

/** Both grids align with native pixel boundaries. Distinct modulo offsets
 * preserve each cell size during movement, including negative world positions. */
export function inkLayout(native:Pair,dpr:number,cellSetting:number,camera:Readonly<{x:number;z:number;fov:number}>):InkFrameLayout{
 const [width,height]=inkCellSize(cellSetting);
 const pixelPerUnit=native[1]/(Math.tan(camera.fov*Math.PI/360)*57);
 const shift:Pair=[camera.x*pixelPerUnit,-camera.z*pixelPerUnit*.71];
 const pixel=(value:number)=>Math.max(1,Math.round(value*dpr));
 return {
  native,dpr,
  world:grid(native,[pixel(width),pixel(height)],shift),
  detail:grid(native,[pixel(Math.max(3,width*.51)),pixel(Math.max(4,height*.51))],shift),
 };
}

/** Convert a DOM point (origin at the top left) to the two GLSL texel indices.
 * Inputs are normalized to permit probing a CSS-scaled preview or an export. */
export function addressAt(frame:InkFrameLayout,u:number,v:number){
 if(!Number.isFinite(u)||!Number.isFinite(v)||u<0||u>1||v<0||v>1)return null;
 const [w,h]=frame.native;
 const pixel:Pair=[Math.min(w-1,Math.floor(u*w)),h-1-Math.min(h-1,Math.floor(v*h))];
 const addr=({cell,offset}:Grid):Pair=>[
  Math.floor((pixel[0]+.5+offset[0])/cell[0])+1,
  Math.floor((pixel[1]+.5+offset[1])/cell[1])+1,
 ];
 return {pixel,world:addr(frame.world),detail:addr(frame.detail)};
}
