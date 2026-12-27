import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const url=(process.env.BASE_URL||'http://127.0.0.1:5173')+'/?qa';
const overlaps=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
try{
 for(const [width,height] of [[360,740],[390,844],[430,932]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.getByRole('button',{name:'START GAME',exact:true}).tap();
  await page.evaluate(()=>{
   const e=window.__arenaQA,r=e.run;
   const next={...r.progress.item,uid:100,base:1};
   r.progress.bag.push(next);r.progress.extra=[next.uid];
   r.update=()=>{};
   e.input.tap=code=>(window.__taps??=[]).push(code);
   r.gearNotice={uid:101,name:'Тестовое снаряжение',tier:2,slot:'weapon',comparison:{verdict:'trade',gain:7,rows:[{label:'Damage',change:7,after:107,before:100},{label:'Range',change:-10,after:9,before:10}]}};
   const snapshot=e.snapshot.bind(e);
   e.snapshot=()=>({...snapshot(),kills:19432,time:3750,boss:{name:'The Hollow Crown',phase:3,hp:15000,max:30000,level:45,mods:'Shielding ×2 · Vampiric ×2 · Prismatic ×2'},event:'Удерживайте точку · 19 с · 10 / 12',near:'Сигнал найден · нажмите E, чтобы активировать ретранслятор'});
  });
  const radar=page.getByRole('button',{name:'Тактическая карта',exact:true});
  const swap=page.getByRole('button',{name:'Сменить оружие',exact:true});
  await swap.waitFor();
  const boxes=[];
  for(const selector of ['.run-info','.map-frame','.nav-readout','.boss','.event-banner','.gear-toast','.move-pad','.touch-actions','.message','.equipment','.camera-controls']){
   const box=await page.locator(selector).boundingBox();assert.ok(box,`${selector} visible at ${width}`);
   assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width+.01&&box.y+box.height<=height+.01,`${selector} is contained`);
   for(const [other,b] of boxes)assert.ok(!overlaps(box,b),`${selector} overlaps ${other} at ${width}`);
   boxes.push([selector,box]);
  }
  const mapBox=await radar.boundingBox();assert.equal(mapBox.width,80);assert.equal(mapBox.height,80);
  const [top,, , , , , ,actions,,equipment]=boxes.map(([,box])=>box);
  assert.ok((actions.y-top.y-top.height)/height>=.70,'combat controls leave at least 70% of height between docks');
  assert.ok(Math.abs(equipment.y+equipment.height-(height-7))<.01,'bottom dock keeps its edge margin');
  const ammo=await page.getByTestId('ammo').boundingBox();assert.ok(!overlaps(ammo,await swap.boundingBox()),'swap does not cover ammo');
  await swap.tap();assert.equal(await page.evaluate(()=>window.__arenaQA.run.progress.active),100);
  for(const name of ['Рывок','Импульс','Взаимодействие','Перезарядка'])await page.getByRole('button',{name,exact:true}).tap();
  assert.deepEqual(await page.evaluate(()=>window.__taps),['ShiftLeft','Space','KeyE','KeyR']);
  const pad=await page.locator('.move-pad').boundingBox();
  await page.mouse.move(pad.x+pad.width-8,pad.y+pad.height/2);await page.mouse.down();
  assert.ok(await page.evaluate(()=>window.__arenaQA.input.mobileX>.5));await page.mouse.up();
  assert.equal(await page.evaluate(()=>window.__arenaQA.input.mobileX),0);
  await radar.tap();const map=page.getByRole('dialog',{name:'Тактическая карта'});await map.getByRole('button',{name:'ВЕРНУТЬСЯ В ПОЛЕ'}).tap();
  await page.getByRole('button',{name:'Пауза',exact:true}).tap();
  const pause=page.getByRole('dialog',{name:'PAUSED'});await pause.getByText(/СБОРКА ·/).waitFor();await pause.getByRole('button',{name:'RESUME'}).tap();
  await page.getByRole('button',{name:'Инвентарь',exact:true}).tap();await page.getByRole('dialog',{name:'INVENTORY'}).getByRole('button',{name:'BACK'}).tap();
  await page.waitForFunction(()=>window.__arenaQA.mode==='play');
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS 360/390/430 CSS px: HUD, combat notices, touch actions, swap, map, pause and inventory');
}finally{await browser.close();}
