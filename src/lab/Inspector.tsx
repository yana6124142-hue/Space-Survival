import type {ReactNode} from 'react';
import {glyphs} from '../game/InkAtlas';
import {InkId} from '../game/InkCapture';
import type {FrameInfo,Probe} from './SceneRenderer';

export type Pick={u:number;v:number;sample:Probe|null};

function Rgb({channels}:{channels:number[]}){
 const hex='#'+channels.slice(0,3).map(byte=>byte.toString(16).padStart(2,'0')).join('').toUpperCase();
 return <span className="lab-rgb"><i style={{background:hex}} aria-hidden="true"/>{hex}</span>;
}

function Row({name,children}:{name:string;children:ReactNode}){
 return <><dt>{name}</dt><dd>{children}</dd></>;
}

function letter(code:number){
 return glyphs[code]?.trim()?`«${glyphs[code]}»`:'—';
}

function detailType(tag:number){
 switch(tag){
  case InkId.character:return 'броня игрока';
  case InkId.enemy:return 'противник';
  case InkId.loot:return 'награда';
  case InkId.emissive:return 'излучающий эффект';
  case InkId.fx:return 'обычный эффект';
  case InkId.metal:return 'металлический объект';
  default:return `ID ${tag}`;
 }
}

export function Inspector({info,pick,worldBuffer,center,clear}:{
 info:FrameInfo|null;pick:Pick|null;worldBuffer:boolean;center:()=>void;clear:()=>void;
}){
 const sample=pick?.sample;
 return <section className="lab-panel" aria-labelledby="probe-heading">
  <header className="lab-panel-head">
   <div><span className="lab-kicker">ЗАМЕР</span><h2 id="probe-heading">Инспектор ячейки</h2></div>
   <button type="button" onClick={center} disabled={!info?.inkGrid}>Центр</button>
  </header>
  {info&&<dl className="lab-dl lab-render-info" aria-label="Параметры кадра">
   <Row name="Буфер">{info.width}×{info.height} px</Row>
   <Row name="DPR">{info.pixelRatio}</Row>
   {info.inkGrid&&<>
    <Row name="Ячейка мира">{info.inkGrid.world.cell.join('×')} px</Row>
    <Row name="Мелкая ячейка">{info.inkGrid.detail.cell.join('×')} px</Row>
   </>}
   <Row name="Вызовы отрисовки">{info.calls}</Row>
   <Row name="Треугольники / точки">{info.triangles} / {info.points}</Row>
  </dl>}
  {!pick&&<p className="lab-hint">Нажмите на кадр, чтобы прочитать данные под курсором. Кнопка «Центр» выбирает центральную ячейку.</p>}
  {pick&&!sample&&<p className="lab-hint">Инспектор доступен только в режиме ASCII.</p>}
  {sample&&<>
   <dl className="lab-dl lab-probe" aria-label="Показания ячейки">
    <Row name="Пиксель в буфере">{sample.pixel.join(', ')}</Row>
    <Row name="Индекс ячейки">{sample.world.join(', ')}</Row>
    {!worldBuffer&&<>
     <Row name="Знак мира">{letter(sample.ink[3])}
      {sample.strokeMix[1]>0&&sample.strokeMix[0]!==sample.ink[3]&&` → ${letter(sample.strokeMix[0])} (${Math.round(sample.strokeMix[1]/255*100)}%)`}
     </Row>
     <Row name="Краска"><Rgb channels={sample.ink}/></Row>
     <Row name="Бумага"><Rgb channels={sample.paper}/></Row>
    </>}
    {worldBuffer&&<Row name="Цвет диагностики"><Rgb channels={sample.ink}/></Row>}
    {sample.mask&&<Row name="Маска">{sample.mask[0]?detailType(sample.mask[2]):sample.mask[1]?'контур':'вне силуэта'}</Row>}
    {sample.detail&&<Row name="Мелкий знак">{letter(sample.detail[3])}</Row>}
    {sample.halo&&<Row name="Ореол ячейки"><Rgb channels={sample.halo}/></Row>}
   </dl>
   <button type="button" onClick={clear}>Очистить замер</button>
  </>}
 </section>;
}
