import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_ENTRY||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const root=process.env.BASE_URL||'http://127.0.0.1:5173';
const dest=process.env.INK_LAB_SCREENSHOTS;
if(dest)await mkdir(dest,{recursive:true});

const problems=[];
const check=page=>{
 page.on('pageerror',error=>problems.push(error.message));
 page.on('console',message=>{if(message.type()==='error')problems.push(message.text());});
};
const button=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'});
const captureA=page=>button(page,'Снять A').click();
const captureB=page=>button(page,'Снять B').click();
const step=(page,n)=>page.getByRole('slider',{name:'Кадр',exact:true}).fill(String(n));
const scene=(page,name)=>button(page,name).click();
async function ready(page){await page.getByLabel('Параметры кадра',{exact:true}).waitFor();}
async function measure(page){
 await captureA(page);
 return page.getByLabel('Яркость снимков',{exact:true}).innerText();
}
async function rawThumbnail(page,id='A'){
 return page.getByLabel(`Кадр ${id}`,{exact:true}).evaluate(canvas=>{
  const {width,height}=canvas;
  const data=canvas.getContext('2d').getImageData(0,0,width,height).data;
  let active=0,orange=0,max=0,hash=0;
  for(let i=0;i<data.length;i+=4){
   const [r,g,b]=[data[i],data[i+1],data[i+2]];
   const top=Math.max(r,g,b);
   if(top>38)active++;
   if(r>g*1.50&&r>b*1.45&&r>100)orange++;
   if(top>max)max=top;
   hash=Math.imul(hash,31)+r+g*7+b*13|0;
  }
  return {width,height,active,orange,max,hash};
 });
}

try{
 const page=await browser.newPage({viewport:{width:1280,height:1024},acceptDownloads:true,reducedMotion:'reduce'});
 check(page);
 await page.goto(`${root}/ink-lab.html`);
 await ready(page);
 const baselineStorage=await page.evaluate(()=>Object.keys(localStorage));
 await captureA(page);
 const first=await rawThumbnail(page);
 assert.deepEqual([first.width,first.height],[780,1688],'fixture viewport uses native DPR');
 assert.ok(first.active>2000,'real scene is drawn');
 await captureB(page);
 assert.match(await page.getByTestId('diff-changed').innerText(),/^0 px/,'fixed frame is bit-stable');
 await page.getByLabel('Палитра',{exact:true}).selectOption('color');
 await captureB(page);
 assert.doesNotMatch(await page.getByTestId('diff-changed').innerText(),/^0 px/,'the palette control changes A/B at the same camera position');
 await page.getByLabel('Палитра',{exact:true}).selectOption('night');
 await button(page,'Центр').click();
 const probe=page.getByLabel('Показания ячейки',{exact:true});
 assert.match(await probe.innerText(),/390, 843/,'native pixel origin is correct');
 assert.match(await probe.innerText(),/Бумага\s+#[\dA-F]{6}/,'paper MRT is readable');
 await button(page,'Очистить замер').click();
 await probe.waitFor({state:'detached'});
 await button(page,'Кромки').click();
 await captureB(page);
 assert.doesNotMatch(await page.getByTestId('diff-changed').innerText(),/^0 px/);
 assert.notEqual((await rawThumbnail(page,'B')).hash,first.hash);
 await page.getByLabel('Формат кадра').selectOption('desktop');
 await captureB(page);
 await page.getByText('У A и B разные размеры.',{exact:false}).waitFor();
 assert.equal(await page.getByLabel('Карта пиксельных различий').count(),0);
 await page.getByLabel('Формат кадра').selectOption('phone');
 await captureB(page);
 await page.getByLabel('Карта пиксельных различий').waitFor();

 const png=page.waitForEvent('download');await button(page,'PNG A').click();
 const image=await png;
 const bytes=await readFile(await image.path());
 assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),780);
 assert.equal(bytes.readUInt32BE(20),1688);
 const json=page.waitForEvent('download');await button(page,'Отчёт JSON').click();
 const summary=JSON.parse(await readFile(await (await json).path(),'utf8'));
 assert.equal(summary.schema,1);
 assert.equal(summary.baseline.settings.view,'final');
 assert.equal(summary.comparison.settings.view,'edges');
 assert.ok(summary.delta.pixelsChanged>0);
 console.log('PASS native grid readback, still frame, A/B, size mismatch, PNG, and JSON');

 await scene(page,/Маска укрытия/);
 await button(page,'Силуэты').click();
 await measure(page);
 const blocked=await rawThumbnail(page);
 assert.equal(blocked.active,0,'fully occluded actor contributes no silhouette pixels');
 await step(page,120);await measure(page);
 const exposed=await rawThumbnail(page);
 assert.ok(exposed.orange>100,'same enemy becomes visibly red in front');
 await button(page,'Свечение').click();
 await measure(page);
 const visibleGlow=await rawThumbnail(page);
 assert.ok(visibleGlow.active>100,'in-front projectile produces a non-empty halo');
 await step(page,60);await measure(page);
 assert.equal((await rawThumbnail(page)).max,0,'occluded projectile emits no halo at all');
 await button(page,'Силуэты').click();await step(page,120);
 await button(page,'Предыдущий кадр').click();
 assert.equal(await page.getByRole('slider',{name:'Кадр',exact:true}).inputValue(),'119');
 await button(page,'Воспроизвести').click();
 await page.waitForFunction(()=>document.querySelector('button[aria-label="Пауза шкалы"]')!==null);
 await button(page,'Пауза шкалы').click();
 const frame=await page.getByRole('slider',{name:'Кадр',exact:true}).inputValue();
 await page.waitForTimeout(150);
 assert.equal(await page.getByRole('slider',{name:'Кадр',exact:true}).inputValue(),frame);
 console.log('PASS silhouette and halo occlusion, scrub, step, and pause');

 await scene(page,/Снаряд и вспышка/);
 await button(page,'Итог').click();
 await measure(page);
 assert.ok((await rawThumbnail(page)).max>225,'flare remains bright');
 if(dest)await page.locator('.lab-gl').screenshot({path:join(dest,'flare.png')});
 await scene(page,/Ступени и материалы/);
 await button(page,'Материалы').click();
 await measure(page);
 const tags=await rawThumbnail(page);
 await button(page,'Нормали').click();await measure(page);
 assert.notEqual((await rawThumbnail(page)).hash,tags.hash);
 await button(page,'Three.js').click();await measure(page);
 assert.notEqual((await rawThumbnail(page)).hash,tags.hash);
 assert.ok(await button(page,'Центр').isDisabled());
 assert.ok(await page.getByRole('slider',{name:'Размер ячейки',exact:true}).isDisabled());
 await button(page,'Поделиться настройками').click();
 const url=await page.getByLabel('Ссылка на текущий кадр').inputValue();
 assert.equal(new URL(url).searchParams.get('scene'),'tiers');
 assert.equal(new URL(url).searchParams.get('view'),'legacy');
 assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),baselineStorage);
 await page.goto(url);
 await ready(page);
 await page.getByRole('heading',{name:'Ступени и материалы',exact:true}).waitFor();
 assert.equal(await button(page,'Three.js').getAttribute('aria-pressed'),'true');
 await page.close();

 const phone=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 check(phone);
 await phone.goto(`${root}/ink-lab.html`);
 await ready(phone);
 const layout=await phone.evaluate(()=>({scroll:document.documentElement.scrollWidth,view:innerWidth,canvas:document.querySelector('.lab-gl').getBoundingClientRect().width}));
 assert.equal(layout.scroll,layout.view,'no mobile horizontal overflow');
 assert.ok(layout.canvas>200&&layout.canvas<360);
 await button(phone,'Масштаб 1:1').tap();
 assert.equal(await phone.locator('.lab-gl').evaluate(canvas=>canvas.getBoundingClientRect().width),390);
 assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth),360,'native preview scrolls only within its panel');
 await button(phone,'Масштаб 1:1').tap();
 await button(phone,/Читаемость силуэтов/).tap();
 await phone.locator('.lab-gl').tap();
 await phone.getByLabel('Показания ячейки').waitFor();
 if(dest)await phone.screenshot({path:join(dest,'mobile-lab.png'),fullPage:true});
 await phone.close();
 assert.deepEqual(problems,[]);
 console.log('PASS views, flare, mobile lab, and isolation from game settings');
}finally{await browser.close();}
