import assert from 'node:assert/strict';
import {inkPreferences,isNightInk} from '../src/game/InkCapture';
import {riverWidth,riverZ,terrainHeight,trackX} from '../src/game/Landscape';
import {grassFloor,growthAt,makeTufts,tuftSpan} from '../src/game/ink/Botany';

let blades=0;
const counts=new Set<number>();
for(const [i,j] of [[0,0],[-1,0],[0,-1],[1,-1],[-2,2],[5,-8]]){
 const a=makeTufts(i,j),b=makeTufts(i,j);
 assert.deepEqual(a.place,b.place,'roots do not depend on timing or stream order');
 assert.deepEqual(a.shape,b.shape);
 const count=a.place.length/3;
 assert.equal(a.shape.length,count*4);
 assert.ok(count<4200,'the instance budget is bounded per tile');
 counts.add(count);blades+=count;
 for(let n=0;n<count;n++){
  const [x,y,z]=a.place.subarray(n*3,n*3+3);
  assert.ok(x>=i*tuftSpan-.13&&x<=(i+1)*tuftSpan+.13);
  assert.ok(z>=j*tuftSpan-.13&&z<=(j+1)*tuftSpan+.13);
  assert.ok(Math.abs(y-grassFloor(x,z)-.012)<.0001);
  assert.ok(Math.abs(z-riverZ(x))>=riverWidth(x)+.238,'no plants in the river or crossing');
  assert.ok(Math.abs(x-trackX(x,z))>.50,'the middle of the walkable trail is clear');
  const [height,lean,seed,intensity]=a.shape.subarray(n*4,n*4+4);
  assert.ok(height>.12&&height<.72);
  assert.ok(Math.abs(lean)<.18);
  assert.ok(seed>=0&&seed<=1);
  assert.ok(intensity>.45&&intensity<=1);
 }
}
assert.ok(blades>2400);
assert.ok(counts.size>3,'fields have different densities');
assert.equal(grassFloor(6,-12),terrainHeight(6,-12));
assert.ok(Math.abs(grassFloor(6.5,-12)-(terrainHeight(6,-12)+terrainHeight(7,-12))*.5)<1e-10);
assert.ok(Math.abs(growthAt(1,1)-growthAt(1.01,1.01))<.01);
assert.equal(isNightInk(inkPreferences({})),true);
assert.equal(isNightInk(inkPreferences({color:false})),false);
assert.equal(isNightInk(inkPreferences({enabled:false})),false);
assert.equal(isNightInk(inkPreferences({style:'color'})),false);
console.log('PASS streamed night grass: deterministic roots, route/river clearance, bounded tiles, and preset selection');
