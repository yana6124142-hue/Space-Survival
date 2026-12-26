import {abilities,effective,perks,statsWith,type Item,type Option,type Progression} from './Progression';

export {standard,rollArmor,type Armor,type Slot} from './Armor';
import type {Armor} from './Armor';
type Metric={label:string;before:number;after:number};
export type Comparison={rows:(Metric&{change:number|null})[];gain:number;verdict:'equip'|'trade'|'store'};
function compare(rows:Metric[],gain:number,incomparable=false):Comparison{
  const better=rows.some(r=>r.after>r.before+.0001),worse=rows.some(r=>r.after<r.before-.0001);
  return {rows:rows.map(r=>({...r,change:r.before===0?(r.after===0?0:null):(r.after/r.before-1)*100})),gain,verdict:incomparable||better&&worse?'trade':better?'equip':'store'};
}
const metric=(label:string,before:number,after:number)=>({label,before,after});
export function compareArmor(a:Armor,b:Armor,progress?:Progression){
  const s=progress?statsWith(progress.levels):statsWith([]), other=progress?.protection[a.slot==='armor'?'module':'armor'];
  const armor=(v:Armor)=>1+(.04*(s.Armor+v.defense+(other?.defense??0)));
  const hp=(v:Armor)=>s.HP+v.hp-100+(other?.hp??100)-100;
  const regen=(v:Armor)=>(progress?.levels[29]??0)*.6+v.regen+(other?.regen??0);
  const ward=(v:Armor)=>Math.min(.7,v.ward+(other?.ward??0));
  const score=(v:Armor)=>hp(v)*armor(v)/(1-ward(v))**.6*v.speed**1.4*(1+.035*regen(v));
  return compare([metric('Defense',armor(a),armor(b)),metric('HP',hp(a),hp(b)),metric('Speed',a.speed,b.speed),metric('Regen',regen(a),regen(b)),metric('Hazard resist',ward(a),ward(b))],(score(b)/score(a)-1)*100);
}
const explosion=['rocket','grenade','void','gravity','orbital','arc'];
const elements=['ice','flame','tesla','void','arc'];
export function compareWeapon(a:Item,b:Item,progress:Progression){
  const l=progress.levels,x=effective(a,l),y=effective(b,l);
  const dps=(i:Item)=>sustained(i,l);
  const rows=[metric('DPS',dps(a),dps(b)),metric('Damage',x.damage,y.damage),metric('Rate',x.rate,y.rate),metric('Range',x.range,y.range),metric('Magazine',x.mag,y.mag),metric('Reload speed',1/x.reload,1/y.reload),metric('Projectile speed',x.speed,y.speed),metric('Projectiles',x.count,y.count),metric('Area',x.area,y.area),metric('Pierce',x.pierce,y.pierce),metric('Cryo slow',a.mod===3?.62:0,b.mod===3?.62:0),metric('Crit chain',a.mod===5?12:0,b.mod===5?12:0),metric('Elite damage',a.unique?1.25:1,b.unique?1.25:1)];
  return compare(rows,(performance(progress,l,b)/performance(progress,l,a)-1)*100,x.mode!==y.mode);
}
function sustained(item:Item,l:number[]){
  const w=effective(item,l),s=statsWith(l),fireRate=w.rate*s['Attack Speed']*(w.mode==='spin'?.82:1);
  return w.damage*s.Damage*(1+s['Critical Chance']*(s['Critical Damage']-1))*(1+Math.min(.9,(l[12]||0)*.12))
    *(1+(w.count-1)*(w.mode==='scatter'?.42:.68))*w.mag/(w.mag/fireRate+w.reload/s['Reload Speed']+(w.mode==='charge'?w.mag*.69:0));
}
const models=[
 ['Critical Damage',[2,3,23],'Криты повышают ожидаемый урон и лечение.'],['Attack Speed',[0,1,14,27],'Меньше времени без огня, выше устойчивый DPS.'],
 ['Explosive',[8,10],'Цепные взрывы зачищают плотные группы.'],['Elemental',[19,20,28],'Контроль и разряды усиливают стихийное оружие.'],
 ['Tank',[4,6,16,17,28,29],'Запас здоровья, броня и восстановление.'],['Lifesteal',[7,23,29],'Лечение масштабируется с уроном и критами.'],
 ['Summoner',[0,19,26],'Чаще доступен рой дронов; растёт урон способностей.'],['Boss Killer',[0,13,18],'Больше урона по одиночным опасным целям.'],
 ['AOE',[8,10,20,24],'Больше целей получают урон за атаку.'],['Projectile',[9,11,12,25],'Дополнительные снаряды и пробития усиливают залп.'],
 ['Hybrid',[0,4,5,21],'Сбалансированный урон, защита и темп роста.']
] as const;
export function buildName(p:Progression,item=p.item){
  const w=effective(item,p.levels),l=p.levels;let best=0,label:string='Hybrid';
  const priors=[0,w.rate>=8?1.5:0,explosion.includes(w.mode)?2.4:0,elements.includes(w.mode)?2.5:0,Math.min(3,(p.protection.armor.defense+p.protection.module.defense)*.18),0,p.slots.includes(8)?3:0,w.damage>=100?2.4:0,w.area>0?1.1:0,w.count>1?1.8:0,1.7];
  models.forEach(([name,ids],i)=>{const score=priors[i]+ids.reduce<number>((sum,id)=>sum+Math.log2(1+l[id]),0)/Math.sqrt(ids.length);if(score>best){best=score;label=name;}});return label;
}
function performance(p:Progression,l:number[],item=p.item){
  const w=effective(item,l),s=statsWith(l),[a,b]=[p.protection.armor,p.protection.module];
  const dps=sustained(item,l),armor=s.Armor+a.defense+b.defense;
  const coverage=1+w.area*.045+w.pierce*.023+(l[19]+(item.mod===3?3:0))*.02+Math.min(.26,w.speed*.002)+w.range*.004;
  const crowd=1+(l[8]*12+l[20]*2.4+l[24]*7+(item.mod===5?12*s['Critical Chance']*.3:0))/(80+dps*.6);
  const defense=((s.HP+a.hp+b.hp-200)/100)*(1+.04*armor)*(s.Speed/9.6)**.62;
  const sustain=1+(s.Lifesteal*dps+l[23]*2*s['Critical Chance']*w.rate+l[29]*.6+a.regen+b.regen)/38;
  return dps**.60*coverage*crowd*defense**.39*sustain**.45*(1+l[18]*.16)**.32*s['XP Multiplier']**.28
    *(1+l[17]*.055+l[28]*.026+l[16]*.03+l[15]*.021)*(1+l[22]*.035)*s['Ability Cooldown']**(p.slots.includes(8)?.52:.26);
}
export function recommend(p:Progression,options:Option[]){
  const build=buildName(p),model=models.find(m=>m[0]===build)!;
  return options.map((o,index)=>{
    let gain=0,reason='';let synergy=false;
    if(o.kind==='perk'){
      const l=[...p.levels];l[o.id]++;
      gain=(performance(p,l)/performance(p,p.levels)-1)*100;
      synergy=model[1].some(id=>id===o.id);reason=synergy?model[2]:perks[o.id][1];
    }else if(o.kind==='ability'){
      const equipped=p.slots.includes(o.id),open=p.slots.includes(-1);
      synergy=o.id===8&&build==='Summoner'||o.id===1&&p.levels[20]>0||o.id===3&&effective(p.item).mode==='gravity';
      gain=equipped?4/(1+p.powers[o.id]*.2):open?5:1;
      reason=synergy?'Активирует синергию текущей сборки.':equipped?'Усиливает способность в активном слоте.':open?'Занимает свободный слот.':abilities[o.id][1];
    }else if(o.kind==='mod'){
      gain=Math.max(0,compareWeapon(p.item,{...p.item,mod:o.id},p).gain)*.62;reason='Потенциал после установки модуля.';
    }else if(o.item){gain=compareWeapon(p.item,o.item,p).gain;reason='Сравнение с активным оружием.';}
    return {index,gain,reason,rank:gain*(synergy?1.16:1)};
  }).sort((a,b)=>b.rank-a.rank||a.index-b.index);
}
