import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const url=`${process.env.BASE_URL||'http://127.0.0.1:5173'}/?qa`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const key='ass.checkpoint.v2';
const errors=[];
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function open(options){
 const page=await browser.newPage({reducedMotion:'reduce',...options});
 page.setDefaultTimeout(35000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  if(!localStorage.getItem('ass.ui.v1'))localStorage.setItem('ass.ui.v1',JSON.stringify({
   auto:false,autoBuild:false,quality:1,shadows:0,mute:true,ink:{enabled:false},
  }));
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await button(page,'START GAME').click();
 return page;
}
const state=page=>page.evaluate(()=>{
 const {run,mode}=window.__arenaQA;
 const {x,z,ordinal,ammo,level}=run.player;
 return {x,z,ordinal,ammo,level,mode,time:run.time};
});
const wait=async(page,fn,arg)=>{const handle=await page.waitForFunction(fn,arg,{polling:70});await handle.dispose();};
try{
 const desktop=await open({viewport:{width:640,height:480}});
 await desktop.keyboard.down('KeyS');
 await wait(desktop,()=>window.__arenaQA.run.player.z>2);
 await desktop.keyboard.up('KeyS');
 // A pointer press and release before the next simulation step.
 await desktop.evaluate(()=>{
  const el=document.querySelector('.stage');
  const data={pointerType:'mouse',pointerId:99,button:0,clientX:320,clientY:140,bubbles:true};
  el.dispatchEvent(new PointerEvent('pointerdown',data));
  el.dispatchEvent(new PointerEvent('pointerup',data));
 });
 await wait(desktop,()=>window.__arenaQA.run.player.ordinal===1);
 await desktop.keyboard.down('KeyF');
 await wait(desktop,()=>window.__arenaQA.run.player.ordinal>=3);
 await desktop.keyboard.up('KeyF');
 await desktop.keyboard.press('KeyR');
 await wait(desktop,()=>window.__arenaQA.run.player.ammo===window.__arenaQA.run.weapon.mag);
 await desktop.keyboard.press('KeyM');
 const map=desktop.getByRole('dialog',{name:'Тактическая карта'});
 await map.waitFor();const mapped=await state(desktop);
 await map.getByRole('button',{name:'Приблизить карту'}).click();
 assert.equal((await state(desktop)).time,mapped.time);
 await map.getByRole('button',{name:'ВЕРНУТЬСЯ В ПОЛЕ'}).click();
 // Use a deterministic XP trigger for the reward UI, then pick it via the UI.
 await desktop.evaluate(()=>{const r=window.__arenaQA.run;r.grantXP(30);});
 const reward=desktop.getByRole('dialog',{name:'LEVEL UP · 2'});
 await reward.waitFor();
 const frozen=await state(desktop);
 assert.equal(frozen.mode,'choice');
 await desktop.reload({waitUntil:'domcontentloaded'});
 await button(desktop,'CONTINUE').click();
 await reward.getByRole('button',{name:'SELECT'}).first().click();
 assert.equal((await state(desktop)).level,2);
 await wait(desktop,()=>window.__arenaQA.mode==='play');
 await desktop.keyboard.down('KeyS');
 await desktop.evaluate(()=>{
  // Trigger the same visibility event used by a backgrounded tab in a
  // single-tab headless browser, without relying on OS window focus.
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  try{document.dispatchEvent(new Event('visibilitychange'));}
  finally{delete document.hidden;}
 });
 const paused=desktop.getByRole('dialog',{name:'PAUSED'});
 await paused.waitFor();
 assert.equal(await desktop.evaluate(()=>window.__arenaQA.input.held.size),0);
 await desktop.keyboard.up('KeyS');
 await paused.getByRole('button',{name:'SETTINGS'}).click();
 const quality=desktop.getByLabel('Качество графики');
 await quality.selectOption('3');
 await wait(desktop,()=>window.__arenaQA.renderer.getPixelRatio()===1);
 await quality.selectOption('1');
 await wait(desktop,()=>window.__arenaQA.renderer.getPixelRatio()===.54);
 await button(desktop,'BACK').click();
 await paused.getByRole('button',{name:'MAIN MENU'}).click();
 const save=await desktop.evaluate(k=>localStorage.getItem(k),key);
 assert.ok(JSON.parse(save).player.z>=mapped.z);
 await button(desktop,'START GAME').click();
 const confirm=desktop.getByRole('alertdialog',{name:'Новый забег?'});
 await confirm.waitFor();
 assert.equal(await confirm.evaluate(dialog=>dialog.contains(document.activeElement)),true);
 assert.equal(await desktop.evaluate(k=>localStorage.getItem(k),key),save);
 await confirm.getByRole('button',{name:'Отмена'}).click();
 await button(desktop,'CONTINUE').click();
 assert.equal((await state(desktop)).level,2);
 await desktop.keyboard.press('Escape');
 await paused.getByRole('button',{name:'MAIN MENU'}).click();
 await button(desktop,'START GAME').click();
 await confirm.getByRole('button',{name:'Начать новый забег'}).click();
 assert.equal((await state(desktop)).level,1);
 await desktop.close();
 console.log('PASS desktop movement, short click, held fire, reload, tactical map, level-up checkpoint, background pause, immediate graphics settings and safe restart');

 const mobile=await open({viewport:{width:390,height:740},isMobile:true,hasTouch:true});
 const cdp=await mobile.context().newCDPSession(mobile);
 const pad=await mobile.locator('.move-pad').boundingBox();
 assert.ok(pad);
 const move={x:Math.round(pad.x+pad.width/2),y:Math.round(pad.y+pad.height/2+20),id:0};
 const shot={x:225,y:350,id:1};
 const extra={x:Math.round(pad.x+pad.width/2-22),y:Math.round(pad.y+pad.height/2),id:2};
 const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 await touch('touchStart',[move]);
 await wait(mobile,()=>window.__arenaQA.run.player.z>0.4);
 await touch('touchStart',[move,shot]);
 await touch('touchStart',[move,shot,extra]);
 await mobile.evaluate(()=>{
  // CDP touchEnd releases every point; exercise an unrelated release
  // explicitly while the native move and fire pointers are still down.
  window.dispatchEvent(new PointerEvent('pointerup',{pointerId:99,pointerType:'touch'}));
 });
 const owned=await mobile.evaluate(()=>{
  const i=window.__arenaQA.input;
  return {fire:i.fire,axis:i.axis()};
 });
 assert.equal(owned.fire,true,'releasing another finger must not cancel aiming/fire');
 assert.equal(owned.axis.x,0,'a second finger on the stick does not steal the movement');
 assert.ok(owned.axis.z>.4);
 await wait(mobile,()=>window.__arenaQA.run.player.ordinal>=2);
 await touch('touchEnd',[]);
 await wait(mobile,()=>{
  const i=window.__arenaQA.input;
  return !i.fire&&i.mobileZ===0;
 });
 await button(mobile,'Рывок').tap();
 await wait(mobile,()=>window.__arenaQA.run.player.energy<100);
 await button(mobile,'Пауза').tap();
 await mobile.getByRole('dialog',{name:'PAUSED'}).waitFor();
 await mobile.close();
 assert.deepEqual(errors,[]);
 console.log('PASS mobile multi-touch: moving and shooting together, unrelated finger release, dash and pause');
}finally{await browser.close();}
