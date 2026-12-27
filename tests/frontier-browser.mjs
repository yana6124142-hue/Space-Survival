import assert from 'node:assert/strict';
const {chromium,devices}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const url=(process.env.BASE_URL||'http://127.0.0.1:5173')+'/?qa';
try{
 const errors=[];
 for(const mobile of [false,true]){
  const page=await browser.newPage(mobile?devices['iPhone 13']:{viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(url);await page.getByRole('button',{name:'START GAME',exact:true}).click();
  await page.getByRole('status',{name:'Ретранслятор',exact:true}).waitFor();
  if(mobile)await page.getByRole('button',{name:'Тактическая карта',exact:true}).tap();else await page.keyboard.press('KeyM');
  const map=page.getByRole('dialog',{name:'Тактическая карта'});await map.waitFor();
  const getMap=()=>map.locator('canvas').evaluate(c=>c.toDataURL());
  const first=await getMap(),time=await page.evaluate(()=>window.__arenaQA.run.time);
  await map.getByRole('button',{name:'Приблизить карту'}).click();
  await page.waitForFunction(()=>document.querySelector('.tactical-zoom output')?.textContent==='118%');
  assert.notEqual(await getMap(),first,'zoom redraws terrain');
  assert.equal(await page.evaluate(()=>window.__arenaQA.run.time),time,'map pauses simulation');
  if(mobile)await map.getByRole('button',{name:'ВЕРНУТЬСЯ В ПОЛЕ'}).tap();else await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.__arenaQA.mode==='play');await page.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS desktop keyboard and mobile radar, expanded map render, zoom, pause and return');
}finally{await browser.close();}
