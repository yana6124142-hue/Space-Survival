import assert from 'node:assert/strict';
import {cameraZoom,wheelZoom} from '../src/game/CameraZoom';
import {addressAt,inkLayout,type InkFrameLayout} from '../src/game/ink/Grid';
import {inkCellSize,inkDefaults,inkPreferences} from '../src/game/InkCapture';
import {difference,statsOf,type PixelFrame} from '../src/lab/FrameDiff';
import {firstSettings,inkFor,sceneFor,scenes,selectScene,viewportFor,viewports} from '../src/lab/Presets';

import {queryForSettings,settingsFromQuery,shareUrl} from '../src/lab/Share';

const {world,detail}=inkLayout([780,1688],2,6);
assert.deepEqual(world.cell,[12,18]);
assert.deepEqual(detail.cell,[6,9]);
assert.deepEqual(world.offset,[0,0]);
assert.deepEqual(world.size,[67,96]);
assert.deepEqual(detail.size,[132,190]);

const widths=[360,390,430,1024];
const heights=[320,740,844,932];
const ratios=[1,1.25,1.5,2,3];


function validAddress(layout:InkFrameLayout,u:number,v:number){
 const address=addressAt(layout,u,v);
 assert.ok(address);
 const check=(a:readonly number[],limit:readonly number[])=>a.forEach((n,i)=>assert.ok(Number.isInteger(n)&&n>=0&&n<limit[i]));
 check(address.pixel,layout.native);
 check(address.world,layout.world.size);
 check(address.detail,layout.detail.size);
 for(const name of ['world','detail'] as const){
  const grid=layout[name];
  for(let i=0;i<2;i++){
   const n=address[name][i]-1;
   const center=address.pixel[i]+.5;
   assert.ok(center>=n*grid.cell[i]-grid.offset[i]);
   assert.ok(center<(n+1)*grid.cell[i]-grid.offset[i]);
   assert.ok(grid.offset[i]>=0&&grid.offset[i]<grid.cell[i]);
  }
 }
}

for(const dpr of ratios){
 for(const [i,width] of widths.entries()){
  for(let setting=5;setting<=9;setting++){
   const native=[Math.round(width*dpr),Math.round(heights[i]*dpr)] as const;
   const layout=inkLayout(native,dpr,setting);
   const [w,h]=inkCellSize(setting);
   assert.deepEqual(layout.world.cell,[Math.round(w*dpr),Math.round(h*dpr)]);
   assert.deepEqual(layout.world.offset,[0,0],'the CSS lattice is fixed to the screen');
   for(const u of [0,.01,.25,.5,.77,.999,1])for(const v of [0,.12,.6,.75,.94,1])validAddress(layout,u,v);
   assert.equal(addressAt(layout,-.1,.5),null);
   assert.equal(addressAt(layout,1.1,.5),null);
   assert.equal(addressAt(layout,.1,NaN),null);
  }
 }
}
const base=inkLayout([400,280],1,6);
assert.deepEqual(addressAt(base,0,0)?.pixel,[0,279]);
assert.deepEqual(addressAt(base,1,1)?.pixel,[399,0]);
assert.deepEqual(addressAt(base,0,1)?.world,[1,1]);
assert.deepEqual(addressAt(base,0,1)?.detail,[1,1]);
assert.deepEqual(addressAt(base,0,1)?.world,addressAt(base,5/400,1)?.world);
assert.notDeepEqual(addressAt(base,0,1)?.world,addressAt(base,6/400,1)?.world);
console.log('PASS native DPR grid, resize, fixed lattice, and texel addressing');

const prefs=inkPreferences({mode:'silhouette',cell:7});
assert.equal(prefs.mode,'silhouette');
assert.equal(prefs.cell,7);
assert.equal(inkPreferences({mode:'emission'}).mode,'emission');
assert.equal(inkPreferences({cell:1.15}).cell,inkDefaults.cell);
for(const preset of scenes){
 const initial={...firstSettings,yaw:30,zoom:1.4,viewport:'desktop'} as const;
 const selected=selectScene(initial,preset.id);
 assert.equal(sceneFor(selected.scene),preset);
 assert.equal(selected.frame,preset.defaultFrame);
 assert.equal(selected.yaw,0);
 assert.equal(selected.zoom,1);
 assert.equal(selected.viewport,'desktop');
 assert.equal(initial.yaw,30);
}
assert.equal(inkFor({...firstSettings,view:'legacy'}).enabled,false);
assert.equal(inkFor({...firstSettings,view:'emission'}).mode,'emission');
assert.equal(inkFor({...firstSettings,cell:9}).cell,9);
assert.equal(inkFor({...firstSettings,palette:'classic'}).color,false);
assert.equal(inkFor({...firstSettings,palette:'color'}).style,'color');
for(const viewport of viewports)assert.equal(viewportFor(viewport.id),viewport);
console.log('PASS fixture defaults, camera reset and non-persistent render overrides');

function pixels(width:number,height:number,fill:number):PixelFrame{
 const data=new Uint8ClampedArray(width*height*4).fill(fill);
 for(let i=3;i<data.length;i+=4)data[i]=255;
 return {width,height,data};
}
const a=pixels(4,3,12),b=pixels(4,3,12);
assert.deepEqual(statsOf(a),{pixels:12,meanLuma:12,p95:12,darkFraction:1,brightFraction:0});
assert.equal(difference(a,pixels(2,6,12)),null,'same byte length does not imply matching dimensions');
assert.throws(()=>difference(a,{...b,height:8}),RangeError);
assert.throws(()=>statsOf({width:0,height:0,data:new Uint8ClampedArray()}),RangeError);
assert.equal(difference(a,b)?.changed,0);
assert.equal(difference(a,b)?.bounds,null);
assert.equal(difference(a,b)?.meanChannelDelta,0);
b.data[3]=0;
assert.equal(difference(a,b)?.changed,0,'renderer is measured in RGB, not the alpha channel');
b.data[4]=24;
b.data[7*4+2]=25;
b.data[9*4+1]=255;
const result=difference(a,b,12)!;
assert.equal(result.changed,2);
assert.equal(result.maxChannelDelta,243);
assert.equal(result.fraction,2/12);
assert.equal(result.meanChannelDelta,268/36);
assert.deepEqual(result.bounds,{left:1,top:1,right:3,bottom:2});
assert.equal(result.heat[1*4],3,'threshold boundary stays subdued');
assert.ok(result.heat[7*4]>100);
assert.equal(result.heat[9*4+3],255);
assert.equal(difference(a,b,260)?.changed,0);
assert.equal(difference(a,b,-1)?.changed,3);
assert.equal(difference(a,b,NaN)?.changed,2);
const plateau=pixels(10,10,20);
plateau.data.fill(235,93*4);
const stats=statsOf(plateau);
assert.equal(stats.p95,235);
assert.equal(stats.brightFraction,.07);
assert.equal(stats.darkFraction,.93);
console.log('PASS lab raster statistics, alpha independence, thresholds, and difference bounds');

const shared={...firstSettings,scene:'cover',view:'silhouette',viewport:'tablet',palette:'color',edge:.43,frame:61,yaw:-27,zoom:.90,contrast:1.72,cell:8,light:12} as const;
assert.deepEqual(settingsFromQuery(queryForSettings(shared)),shared);
assert.deepEqual(settingsFromQuery(''),firstSettings);
assert.equal(settingsFromQuery('?scene=flare').frame,sceneFor('flare').defaultFrame);
const invalid=settingsFromQuery('?cell=infinity&frame=-9&zoom=9&yaw=-100&edge=0x2&view=bogus&scene=bad&viewport=missing&light=NaN');
assert.deepEqual(invalid,{...firstSettings,frame:0,zoom:1.4,yaw:-55});
const url=new URL(shareUrl('https://demo.test/ink-lab.html?unexpected=yes#old',shared));
assert.equal(url.pathname,'/ink-lab.html');
assert.equal(url.searchParams.has('unexpected'),false);
assert.equal(url.hash,'');
assert.deepEqual(settingsFromQuery(url.search),shared);
console.log('PASS shareable lab settings, validation and no persistence side effects');

assert.equal(cameraZoom(undefined),1);
assert.equal(cameraZoom(Infinity),1);
assert.equal(cameraZoom(0),.72);
assert.equal(cameraZoom(3),1.5);
assert.equal(cameraZoom(1.001),1);
assert.equal(wheelZoom(-420,0),.20);
assert.ok(wheelZoom(3,1)<0);
assert.ok(wheelZoom(-.5,2)>0);
assert.equal(inkPreferences({color:false}).color,false);
assert.equal(inkPreferences({}).color,true);
console.log('PASS camera zoom constraints, wheel normalization, and palette migration');
