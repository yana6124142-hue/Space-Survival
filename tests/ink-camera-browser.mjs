import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const url=(process.env.BASE_URL||'http://127.0.0.1:5173')+'/?qa';
const errors=[];
const track=page=>{
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
};
const exact=(page,name)=>page.getByRole('button',{name,exact:true});
const waitZoom=(page,value)=>page.waitForFunction(value=>Math.abs(window.__arenaQA.rig.camera.zoom-value)<.004,value);
try{
 const page=await browser.newPage({viewport:{width:840,height:620},reducedMotion:'reduce'});track(page);
 await page.goto(url);
 await exact(page,'START GAME').click();
 await page.evaluate(()=>{
  const e=window.__arenaQA;
  e.run.update=()=>{};
  e.run.enemies=[];
  e.run.bursts=[];
  e.setSettings({...e.settings,quality:2,ink:{...e.settings.ink,particles:0}});
 });
 await waitZoom(page,1);
 const baseline=await page.evaluate(()=>{
  const e=window.__arenaQA,camera=e.rig.camera;
  // A real projected point on the visible ground, not just a changed UI label.
  const p=camera.position.clone().set(e.run.player.x+3,e.run.player.y,e.run.player.z).project(camera);
  return {x:p.x,zoom:e.settings.zoom};
 });
 await exact(page,'Приблизить камеру').click();await waitZoom(page,1.12);
 const zoomed=await page.evaluate(()=>{
  const e=window.__arenaQA,camera=e.rig.camera;
  const p=camera.position.clone().set(e.run.player.x+3,e.run.player.y,e.run.player.z).project(camera);
  e.input.pointer.set(p.x,p.y);e.input.pointerReady=true;
  e.rig.aim(e.run,e.input,1);
  return {x:p.x,aim:e.run.aim.x-e.run.player.x,zoom:e.settings.zoom};
 });
 assert.ok(Math.abs(zoomed.x)>Math.abs(baseline.x)*1.10);
 assert.ok(Math.abs(zoomed.aim-3)<.015,'aim ray follows the new projection');
 assert.equal(zoomed.zoom,baseline.zoom,'the map scale is independent');
 await page.mouse.move(410,360);await page.mouse.wheel(0,120);await waitZoom(page,.95);
 await exact(page,'Сбросить масштаб камеры').click();await waitZoom(page,1);
 console.log('PASS wheel and button camera zoom, raycast alignment and independent radar');

 const evidence=await page.evaluate(()=>{
  const e=window.__arenaQA;
  e.setMode('pause');
  const r=e.run,cam=e.rig.camera;
  e.settings={...e.settings,shadows:0,ink:{...e.settings.ink,particles:0}};
  e.updateLight(0);
  const gl=e.renderer.getContext(),width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
  const draw=()=>{
   e.paint();
   const data=new Uint8Array(width*height*4);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
   return data;
  };
  const compare=(a,b,threshold=32)=>{
   let changed=0,sum=0;
   for(let i=0;i<a.length;i+=4){
    const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
    if(d>threshold)changed++;
    sum+=d;
   }
   return {fraction:changed/(a.length/4),mean:sum/(a.length/4)};
  };
  e.renderDt=.016;
  // Start at the steady-state intensity and measure individual frames.
  e.fxLight.intensity=2;
  const initial=draw();
  e.renderDt=0;
  e.world.animate(11.5);
  const clock=draw();
  const lightBefore=e.fxLight.intensity;
  e.renderDt=.016;r.player.action=1;r.player.hit=.98;
  draw();
  const lightPulse=e.fxLight.intensity-lightBefore;
  r.player.action=0;r.player.hit=0;e.renderDt=0;
  const beforeMotion=draw();
  cam.position.x+=.017;cam.updateMatrixWorld(true);
  const afterMotion=draw();
  const lattice=e.ascii.frame.world.offset;
  e.settings={...e.settings,ink:{...e.settings.ink,color:false}};
  const neutral=draw();
  r.encounter={id:4,x:0,z:-40,remaining:5,count:0};
  const exposureBefore=e.renderer.toneMappingExposure;
  e.renderDt=.016;draw();
  return {clock:compare(initial,clock),motion:compare(beforeMotion,afterMotion),palette:compare(afterMotion,neutral,18),
   lattice,lightPulse,exposureDrop:exposureBefore-e.renderer.toneMappingExposure};
 });
 assert.ok(evidence.clock.fraction<.004,`water is stable with a changing clock: ${JSON.stringify(evidence.clock)}`);
 assert.deepEqual(evidence.lattice,[0,0]);
 assert.ok(evidence.motion.fraction<.07,`subpixel camera motion does not redraw the entire raster: ${JSON.stringify(evidence.motion)}`);
 assert.ok(evidence.palette.fraction>.12,`material colors are visible in the actual framebuffer: ${JSON.stringify(evidence.palette)}`);
 assert.ok(Math.abs(evidence.lightPulse)<.01,'gunfire does not pulse the main scene light');
 assert.ok(evidence.exposureDrop>0&&evidence.exposureDrop<.012,'exposure transitions cannot flash a frame');
 assert.equal(await page.locator('.hit-overlay').count(),0);
 await page.close();
 console.log('PASS liquid clock, small camera motion, color output, and bounded exposure');

 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});track(mobile);
 await mobile.goto(url);await exact(mobile,'START GAME').tap();
 await exact(mobile,'Отдалить камеру').tap();await waitZoom(mobile,.88);
 assert.equal(await exact(mobile,'Сбросить масштаб камеры').innerText(),'88%');
 await mobile.getByRole('button',{name:'Тактическая карта',exact:true}).tap();
 await mobile.getByRole('dialog',{name:'Тактическая карта'}).getByRole('button',{name:'ВЕРНУТЬСЯ В ПОЛЕ'}).tap();
 await waitZoom(mobile,.88);
 await exact(mobile,'Пауза').tap();await exact(mobile,'SETTINGS').tap();
 const palette=mobile.getByLabel('Цветная палитра');
 assert.equal(await palette.isChecked(),true);await palette.uncheck();
 await mobile.reload();await exact(mobile,'SETTINGS').tap();
 assert.equal(await mobile.getByLabel('Цветная палитра').isChecked(),false);
 assert.equal(await mobile.getByRole('slider',{name:/Масштаб камеры/}).inputValue(),'0.88');
 await mobile.close();
 assert.deepEqual(errors,[]);
 console.log('PASS mobile zoom, map return, and persisted zoom and palette');
}finally{await browser.close();}
