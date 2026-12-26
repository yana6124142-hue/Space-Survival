import assert from 'node:assert/strict';
const {chromium,devices}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const url=(process.env.BASE_URL||'http://127.0.0.1:5173')+'/?qa';
try{
 const page=await browser.newPage({viewport:{width:1200,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(url);await page.getByRole('button',{name:'START GAME'}).click();
 await page.evaluate(()=>{const r=window.__arenaQA.run;r.enemies=[];r.spawnClock=1e5;r.grantXP(38);
   r.receiveArmor({uid:++r.progress.serial,slot:'armor',name:'Test shell',tier:4,hp:120,defense:8,speed:.86,regen:0,ward:0});});
 const toast=page.getByRole('complementary',{name:'Сравнение снаряжения'});await toast.getByText('Test shell').waitFor();
 assert.match(await toast.innerText(),/ЕСТЬ КОМПРОМИСС/);assert.match(await toast.innerText(),/Speed\s*-14%/);
 assert.equal(await page.evaluate(()=>window.__arenaQA.run.progress.protection.armor.uid),0);
 assert.equal(await page.evaluate(()=>window.__arenaQA.run.progress.pending.length),0);
 await toast.getByRole('button',{name:'ЭКИПИРОВАТЬ'}).click();assert.equal(await page.evaluate(()=>window.__arenaQA.run.progress.protection.armor.name),'Test shell');
 await page.getByRole('button',{name:'Инвентарь'}).click();await page.getByRole('tab',{name:'ARMOR / MODULES'}).click();await page.getByText('Suit A–07').waitFor();await page.getByRole('button',{name:'BACK'}).click();
 await page.getByRole('button',{name:'Пауза'}).click();await page.getByRole('button',{name:'SETTINGS'}).click();await page.getByLabel('Автоматически выбирать перки').uncheck();await page.getByRole('button',{name:'BACK'}).click();await page.getByRole('button',{name:'RESUME'}).click();
 await page.waitForFunction(()=>!window.__arenaQA.run.autoBuild);await page.evaluate(()=>window.__arenaQA.run.grantXP(52));
 const dialog=page.getByRole('dialog',{name:'LEVEL UP · 3'});await dialog.getByText(/РЕКОМЕНДУЕТСЯ/).waitFor();await dialog.getByRole('button',{name:'SELECT'}).first().click();
 await page.waitForFunction(()=>window.__arenaQA.mode==='play');assert.deepEqual(errors,[]);await page.close();
 const mobile=await browser.newPage(devices['iPhone 13']);await mobile.goto(url);await mobile.getByRole('button',{name:'START GAME'}).tap();await mobile.getByRole('button',{name:'Рывок'}).tap();await mobile.getByRole('button',{name:'Пауза'}).tap();await mobile.getByRole('dialog',{name:'PAUSED'}).waitFor();
 console.log('PASS WebGL desktop + mobile, loot comparison and confirmation, equipment storage, automatic and manual perks, touch controls');
}finally{await browser.close();}
