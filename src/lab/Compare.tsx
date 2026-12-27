import {useEffect,useMemo,useRef,useState} from 'react';
import {saveDifference,saveReport,saveSnapshot} from './Export';
import {difference,type PixelFrame} from './FrameDiff';
import {labViews,sceneFor} from './Presets';
import type {FrameSnapshot} from './SceneRenderer';
import {Range} from './Controls';

function Thumbnail({frame,label}:{frame:PixelFrame;label:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current;
  if(!canvas)return;
  const context=canvas.getContext('2d');
  if(!context)return;
  const bitmap=context.createImageData(frame.width,frame.height);
  bitmap.data.set(frame.data);
  context.putImageData(bitmap,0,0);
 },[frame]);
 return <canvas ref={ref} width={frame.width} height={frame.height} aria-label={label}/>;
}

const paletteNames={night:'ночной',color:'яркий',classic:'классический'};

function ShortFrame({capture,label}:{capture:FrameSnapshot;label:string}){
 const variant=labViews.find(item=>item.id===capture.settings.view)?.title;
 return <figure>
  <Thumbnail frame={capture.image} label={`Кадр ${label}`}/>
  <figcaption>
   <b>{label} · {variant}{capture.settings.view!=='legacy'&&` / ${paletteNames[capture.settings.palette]}`}</b>
   <span>{sceneFor(capture.settings.scene).title} · кадр {capture.settings.frame}</span>
  </figcaption>
 </figure>;
}

const percent=(fraction:number)=>`${(fraction*100).toLocaleString('ru-RU',{maximumFractionDigits:2})}%`;

export function Compare({baseline,comparison,captureA,captureB,clear,available,fail}:{
 baseline:FrameSnapshot|null;comparison:FrameSnapshot|null;
 captureA:()=>void;captureB:()=>void;clear:()=>void;available:boolean;fail:(reason:unknown)=>void;
}){
 const [threshold,setThreshold]=useState(12);
 const delta=useMemo(()=>baseline&&comparison?difference(baseline.image,comparison.image,threshold):null,[baseline,comparison,threshold]);
 const heat=useMemo(()=>delta?{width:delta.width,height:delta.height,data:delta.heat}:null,[delta]);
 const mismatched=!!baseline&&!!comparison&&!delta;
 const differentView=baseline&&comparison&&(baseline.settings.scene!==comparison.settings.scene||baseline.settings.yaw!==comparison.settings.yaw||baseline.settings.zoom!==comparison.settings.zoom);
 return <section className="lab-panel lab-compare" aria-labelledby="comparison-heading">
  <header className="lab-panel-head">
   <div><span className="lab-kicker">КОНТРОЛЬ РАСТРА</span><h2 id="comparison-heading">Кадры A / B</h2></div>
   <button type="button" disabled={!baseline} onClick={clear}>Очистить</button>
  </header>
  <p className="lab-hint">Сохраните кадр A, измените один параметр или буфер, затем снимите кадр B. Сравнение идёт по нативным пикселям, а не по масштабу предпросмотра.</p>
  <div className="lab-capture-buttons">
   <button type="button" onClick={captureA} disabled={!available}>Снять A</button>
   <button type="button" onClick={captureB} disabled={!baseline||!available}>Снять B</button>
  </div>
  {baseline&&<div className="lab-comparison-content">
   <div className="lab-thumbnails">
    <ShortFrame capture={baseline} label="A"/>
    {comparison&&<ShortFrame capture={comparison} label="B"/>}
    {heat&&<figure><Thumbnail frame={heat} label="Карта пиксельных различий"/><figcaption><b>Разница</b><span>Красный — выше порога</span></figcaption></figure>}
   </div>
   {mismatched&&<p className="lab-warning" role="status">У A и B разные размеры. Для карты разницы выберите одинаковый формат кадра.</p>}
   {differentView&&<p className="lab-warning">Сцена или камера различаются. Карта разницы включает изменения ракурса.</p>}
   {delta&&<>
    <Range label="Порог различия RGB" value={threshold} display={`${threshold} / 255`} min={0} max={64} step={1} change={setThreshold}/>
    <dl className="lab-dl lab-delta" aria-label="Результат сравнения">
     <dt>Изменилось</dt><dd data-testid="diff-changed">{delta.changed} px · {percent(delta.fraction)}</dd>
     <dt>Средняя / наибольшая Δ</dt><dd>{delta.meanChannelDelta.toFixed(2)} / {delta.maxChannelDelta}</dd>
     <dt>Область (x, y)</dt><dd>{delta.bounds?`${delta.bounds.left}, ${delta.bounds.top} → ${delta.bounds.right}, ${delta.bounds.bottom}`:'—'}</dd>
    </dl>
   </>}
   <dl className="lab-dl lab-luma" aria-label="Яркость снимков">
    <dt>Яркость A, 95-й перцентиль</dt><dd>{baseline.stats.p95} / 255</dd>
    <dt>Светлее или равно 210 в A</dt><dd>{percent(baseline.stats.brightFraction)}</dd>
    {comparison&&<>
     <dt>Яркость B, 95-й перцентиль</dt><dd>{comparison.stats.p95} / 255</dd>
     <dt>Светлее или равно 210 в B</dt><dd>{percent(comparison.stats.brightFraction)}</dd>
    </>}
   </dl>
   <div className="lab-capture-buttons">
    <button type="button" onClick={()=>void saveSnapshot(baseline).catch(fail)}>PNG A</button>
    {comparison&&<button type="button" onClick={()=>void saveSnapshot(comparison).catch(fail)}>PNG B</button>}
    {delta&&<button type="button" onClick={()=>void saveDifference(baseline,delta).catch(fail)}>PNG разницы</button>}
    <button type="button" onClick={()=>saveReport(baseline,comparison,delta,threshold)}>Отчёт JSON</button>
   </div>
  </div>}
 </section>;
}
