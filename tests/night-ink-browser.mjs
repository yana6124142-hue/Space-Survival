import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const root=process.env.BASE_URL||'http://127.0.0.1:5173';
const screenshots=process.env.INK_NIGHT_SCREENSHOTS;
if(screenshots)await mkdir(screenshots,{recursive:true});
const errors=[];
const watch=page=>{
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
};
const button=(page,name)=>page.getByRole('button',{name,exact:true});

try{
 const fixture=await browser.newPage({viewport:{width:480,height:360}});watch(fixture);
 await fixture.goto(`${root}/tests/night-fixture.html`);
 await fixture.waitForFunction(()=>typeof window.drawNightFixture==='function');
 const sample=await fixture.evaluate(()=>{
  const draw=window.drawNightFixture;
  const present=draw('clear',0),repeated=draw('clear',0),wind=draw('clear',.24),absent=draw('clear-without-grass',0);
  const blocked=draw('blocked',0),bareBlock=draw('blocked-without-grass',0);
  const delta=(a,b,floor=7)=>{
   let n=0;
   for(let i=0;i<a.pixels.length;i+=4){
    const peak=Math.max(...[0,1,2].map(c=>Math.abs(a.pixels[i+c]-b.pixels[i+c])));
    if(peak>floor)n++;
   }
   return n/(a.pixels.length/4);
  };
  return {
   grass:present.visibleGrass,hiddenGrass:blocked.visibleGrass,
   still:delta(present,repeated,0),wind:delta(present,wind,1),noGrass:delta(present,absent),obstacle:delta(blocked,bareBlock,0),
  };
 });
 assert.ok(sample.grass>5,`grass is sampled from the actual detail buffer: ${JSON.stringify(sample)}`);
 assert.ok(sample.noGrass>.018,'a separate grass pass contributes visible pixels');
 assert.equal(sample.still,0,'unchanging frame is exactly stable');
 assert.ok(sample.wind>0&&sample.wind<.12,'breeze makes a local coherent change, not a full-frame redraw');
 assert.equal(sample.hiddenGrass,0);
 assert.equal(sample.obstacle,0,'foreground geometry completely hides the grass pass');
 for(const size of [5,9]){
  const seams=await fixture.evaluate(cell=>window.sampleNightSeams(cell),size);
  const [bank,water,stone,wall,metal,wood,leaf]=seams.papers;
  const info=JSON.stringify(seams);
  assert.ok(water[2]-water[0]>10&&bank[1]>bank[2],`blue water and green bank at cell ${size}: ${info}`);
  assert.ok(seams.wetRim[1]-seams.wetInterior[1]>7&&seams.dryEdge[1]>seams.dryEdge[2],`rim belongs to water, not the adjacent land cell: ${info}`);
  assert.ok(stone[2]>stone[0]&&wall[0]>wall[2]&&metal[2]>metal[0]&&wood[0]-wood[2]>10&&leaf[1]>leaf[0],`material-specific inks/substrates: ${info}`);
  const distance=(a,b)=>a.reduce((sum,c,i)=>sum+Math.abs(c-b[i]),0);
  for(let i=1;i<seams.papers.length;i++){
   assert.ok(distance(seams.papers[i],seams.papers[i-1])>9,`adjacent materials remain separated at ${size}: ${info}`);
  }
 }
 await fixture.close();

 const page=await browser.newPage({viewport:{width:700,height:540},reducedMotion:'no-preference'});watch(page);
 await page.goto(`${root}/?qa`);
 await button(page,'START GAME').click();
 const cadence=await page.evaluate(()=>{
  const e=window.__arenaQA,r=e.run;
  cancelAnimationFrame(e.raf);
  e.renderDt=0;
  r.enemies=[];
  for(const [id,x,z] of [[0,-4,-4],[1,4,-8],[4,5,3],[2,-3,5]])r.spawn(id,x,z,true);
  r.bursts=[];r.shots.active.length=0;
  r.player.angle=.45;r.player.action=0;
  e.fxLight.intensity=2;
  e.setSettings({...e.settings,quality:2,ink:{...e.settings.ink,style:'night',particles:0}});
  const gl=e.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const capture=()=>{
   e.paint();
   const data=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
   return data;
  };
  const first=capture(),steady=capture();
  r.time+=.37;
  const flowed=capture();
  r.burst({x:r.player.x-1.15,z:r.player.z-1.4},0xffa950,3.5);
  const burst=capture();
  r.bursts.length=0;
  e.setSettings({...e.settings,ink:{...e.settings.ink,style:'color'}});
  const survey=capture();
  const compare=(left,right,threshold)=>{
   let n=0;
   for(let i=0;i<left.length;i+=4){
    if(Math.abs(left[i]-right[i])>threshold||Math.abs(left[i+1]-right[i+1])>threshold||Math.abs(left[i+2]-right[i+2])>threshold)n++;
   }
   return n/(left.length/4);
  };
  return {steady:compare(first,steady,0),motion:compare(first,flowed,12),burst:compare(flowed,burst,25),palette:compare(flowed,survey,30)};
 });
 assert.equal(cadence.steady,0,'the complete stationary game scene is pixel-stable');
 assert.ok(cadence.motion>0&&cadence.motion<.19,`running time changes the scene without flashing: ${JSON.stringify(cadence)}`);
 assert.ok(cadence.burst>0&&cadence.burst<.12,'large impact lights a local region');
 assert.ok(cadence.palette>.13,'night and bright game views differ substantially');
 if(screenshots){
  // Copy the immediate native frame to a 2D buffer before the screen swaps.
  // Same camera and actor poses in both modes for a true A/B pair.
  for(const style of ['color','night']){
   const png=await page.evaluate(style=>{
    const e=window.__arenaQA;e.setSettings({...e.settings,ink:{...e.settings.ink,style}});e.paint();
    const source=e.renderer.domElement,canvas=document.createElement('canvas');
    canvas.width=source.width;canvas.height=source.height;
    canvas.getContext('2d').drawImage(source,0,0);
    return canvas.toDataURL('image/png').split(',')[1];
   },style);
   await writeFile(join(screenshots,`${style}-controlled.png`),Buffer.from(png,'base64'));
  }
 }
 await page.close();
 assert.deepEqual(errors,[]);
 console.log('PASS night ink: fixed frames, flowing water and grass, actual cover, material boundaries, material preset and local bursts');
}finally{await browser.close();}
