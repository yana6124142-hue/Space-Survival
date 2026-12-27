import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium,devices}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const url=(process.env.BASE_URL||'http://127.0.0.1:5173')+'/?qa';
const dest=process.env.INK_SCREENSHOTS;
if(dest)await mkdir(dest,{recursive:true});
try{
 const errors=[];
 const check=page=>{page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});};
 const p=await browser.newPage({viewport:{width:1180,height:800},reducedMotion:'reduce'});check(p);
 await p.goto(url);const btn=name=>p.getByRole('button',{name,exact:true});
 await btn('SETTINGS').click();const switcher=p.getByLabel('Экранная ASCII-сетка');await switcher.waitFor();assert.equal(await switcher.isChecked(),true);
 for(const label of ['Размер ASCII-ячейки','Контраст символов','Порог контуров','Радиус тёплого света','Плотность частиц'])await p.getByLabel(label).waitFor();
 await switcher.uncheck();await btn('BACK').click();await p.reload();await btn('SETTINGS').click();assert.equal(await switcher.isChecked(),false);
 await switcher.check();await btn('BACK').click();await btn('START GAME').click();
 await p.evaluate(()=>{const e=window.__arenaQA;e.run.enemies=[];e.run.spawnClock=1e8;e.run.nextEvent=1e8;e.run.nextBoss=1e8;for(const [id,x,z] of [[3,2,-2],[0,-4,4],[15,7,-5]])e.run.spawn(id,x,z,true);e.setMode('pause');});
 const overlay=await p.addStyleTag({content:'.scrim,.hud,.vignette,.ink-debug-tag{visibility:hidden !important}'});
 const unique=[];const surface=p.locator('.stage canvas').first();
 for(const mode of ['depth','normal','edges','material','final','legacy']){
  await p.evaluate(mode=>{const e=window.__arenaQA;e.setSettings({...e.settings,ink:{...e.settings.ink,enabled:mode!=='legacy',mode:mode==='legacy'?'final':mode}});},mode);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const picture=await surface.screenshot({path:dest?join(dest,`${mode}.png`):undefined});
  assert.ok(picture.byteLength>4_000,`${mode}: screenshot contains a render`);
  assert.ok(unique.every(other=>!picture.equals(other)),`${mode}: individual buffer`);unique.push(picture);
  if(mode==='final'){
   await p.waitForTimeout(300);assert.ok(picture.equals(await surface.screenshot()),'a stationary frame does not flicker');
   await p.evaluate(()=>{const e=window.__arenaQA;for(const unit of e.run.enemies)unit.dead=1; e.run.enemies=[];e.setSettings(e.settings);});
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert.ok(!picture.equals(await surface.screenshot()),'fine character layer contributes to the image');
  }
 }
 // Same paused game, no HUD or animation: only the large visual impact changes.
 await p.evaluate(()=>{
  const e=window.__arenaQA;
  e.run.bursts=[];
  e.setSettings({...e.settings,ink:{...e.settings.ink,enabled:true,mode:'emission'}});
 });
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const idleEmission=await surface.screenshot();
 await p.evaluate(()=>{
  const e=window.__arenaQA;
  e.run.burst({x:e.run.player.x+1.3,z:e.run.player.z-.4},0xffae58,4);
  e.setSettings(e.settings);
 });
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 assert.ok(!idleEmission.equals(await surface.screenshot()),'large impacts in the real game have an emissive core');
 await overlay.evaluate(el=>el.remove());await btn('RESUME').click();await p.getByTestId('ammo').waitFor();await p.close();
 const mobile=await browser.newPage({...devices['iPhone 13'],reducedMotion:'reduce'});check(mobile);
 await mobile.goto(url);await mobile.getByRole('button',{name:'START GAME',exact:true}).tap();await mobile.getByTestId('life').waitFor();
 if(dest)await mobile.screenshot({path:join(dest,'mobile.png')});
 await mobile.getByRole('button',{name:'Пауза'}).tap();await mobile.getByRole('button',{name:'SETTINGS',exact:true}).tap();
 await mobile.getByLabel('Экранная ASCII-сетка').uncheck();await mobile.getByRole('button',{name:'BACK',exact:true}).tap();
 await mobile.getByRole('button',{name:'RESUME',exact:true}).tap();await mobile.getByTestId('ammo').waitFor();
 const fixture=await browser.newPage({viewport:{width:480,height:320}});check(fixture);
 await fixture.goto(new URL('/tests/ink-fixture.html',url).href,{waitUntil:'domcontentloaded',timeout:60_000});
 await fixture.waitForFunction(()=>typeof window.drawInkFixture==='function');
 const [absent,behind,front]=await fixture.evaluate(()=>['absent','behind','front'].map(pose=>window.drawInkFixture(pose)));
 assert.equal(behind,absent,'the blocker fully occludes the fine layer');assert.notEqual(front,absent,'the same glyph layer composites in front of the blocker');
 assert.deepEqual(errors,[]);
 console.log('PASS desktop and mobile WebGL, four debug passes, fine layer, stable still frame, and saved legacy switch');
}finally{await browser.close();}
