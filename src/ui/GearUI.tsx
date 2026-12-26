import {ArrowUpRight,Shield,Crosshair,Cpu} from 'lucide-react';
import type {CSSProperties} from 'react';
import type {Comparison} from '../game/Builds';
import type {GearNotice,Run} from '../game/Run';
import {rarityColors} from '../game/Progression';
import {rarities} from '../game/Weapons';

const unit=(value:number)=>Number(value.toFixed(2));
const signed=(value:number)=>`${value>0?'+':''}${unit(value)}%`;
const status={equip:'АВТОЭКИПИРОВАНО',trade:'ЕСТЬ КОМПРОМИСС',store:'СОХРАНЕНО В ИНВЕНТАРЕ'};
const names={weapon:'WEAPON',armor:'ARMOR',module:'SUIT MODULE'};
export function Metrics({comparison,compact=false}:{comparison:Comparison;compact?:boolean}){
 const rows=compact?comparison.rows.filter(r=>r.change!==0):comparison.rows;
 return <dl className="gear-metrics">{rows.length?rows.map(r=><div key={r.label}><dt>{r.label}</dt><dd className={r.after>r.before?'better':r.after<r.before?'worse':'neutral'} title={`${unit(r.before)} → ${unit(r.after)}`}>{r.change===null?`+${unit(r.after)} (нов.)`:signed(r.change)}</dd></div>):<div><dt>Базовые параметры</dt><dd>Без изменений</dd></div>}</dl>;
}
export function GearToast({notice,run,update}:{notice:GearNotice;run:Run;update:()=>void}){
 const c=notice.comparison,Icon=notice.slot==='armor'?Shield:notice.slot==='module'?Cpu:Crosshair;
 return <aside className={`gear-toast ${c.verdict}`} aria-label="Сравнение снаряжения" style={{'--rarity':`#${rarityColors[notice.tier].toString(16).padStart(6,'0')}`} as CSSProperties}>
  <div className="gear-kicker"><Icon size={14}/> NEW {names[notice.slot]} <span>// {rarities[notice.tier]}</span><button aria-label="Скрыть сравнение" onClick={()=>{run.dismissGear();update();}}>×</button></div>
  <strong>{notice.name}</strong><Metrics comparison={c} compact/>
  <div className="gear-verdict"><span>{status[c.verdict]}</span><span title="Оценка эффективности с учётом текущей сборки">{signed(c.gain)} ЭФФ.</span></div>
  {c.verdict==='trade'&&<div className="gear-actions"><button onClick={()=>{run.dismissGear();update();}}>В ЗАПАС</button><button onClick={()=>{run.confirmGear(notice.uid);update();}}>ЭКИПИРОВАТЬ <ArrowUpRight size={13}/></button></div>}
 </aside>;
}
