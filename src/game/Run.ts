import {clamp,defaults,difficulty,distance,Events,Pool,Spatial,XP,type Point,type Settings} from './Systems';
import {enemies,perk,type Enemy} from './Enemies';
import {weapons,type WeaponSpec} from './Weapons';
import {attack,fire,type Field,type Shot} from './Combat';
import {wetSpeed} from './Landscape';
import {biome,height,site,type Environment3D} from './World';
import type {Controls} from './Controls';
import {abilities,effective,Progression,statsWith,type Item,type Option} from './Progression';
import {events as eventSpecs,pressure,stackMods,type Encounter,type Report} from './Campaign';
import {buildName,compareArmor,compareWeapon,recommend,rollArmor,standard,type Armor,type Comparison,type Slot} from './Builds';
import {stack} from './Enemies';
export type LegacyPickup=Point&{kind:'xp'|'health'|'weapon'|'ore'|'shield'|'energy'|'boost';value:number;life:number;gear?:Item;};
export type Trail={a:Point;b:Point;color:number;time:number;total:number};
export type Float=Point&{value:string;time:number;color:string};
export const playerState=()=>({x:0,z:0,y:0,angle:.45,vx:0,vz:0,hp:100,energy:100,level:1,xp:0,weapon:0,ammo:weapons[0].mag,reload:0,cool:0,dash:0,invul:0,hit:0,action:0,walk:0,spin:0,charge:0,ordinal:0,pulse:0,secondary:0,weak:0,boost:0});
export type GearNotice={uid:number;name:string;tier:number;slot:'weapon'|Slot;comparison:Comparison;time:number;};
export class Run{
 events=new Events();stats={...defaults};player=playerState();aim:Point={x:0,z:-9};enemies:Enemy[]=[];shots=new Pool<Shot>(()=>({x:0,z:0,uid:0,ox:0,oz:0,dx:0,dz:0,damage:0,life:0,speed:0,area:0,pierce:0,color:0,mode:'bolt',hit:[],age:0,bounce:0}),1050);fields=new Pool<Field>(()=>({x:0,z:0,uid:0,radius:0,time:0,total:0,damage:0,tick:0,color:0,mode:'enemy',angle:0}),210);trails:Trail[]=[];floats:Float[]=[];spatial=new Spatial<Enemy>(5);time=0;kills=0;ore=0;bosses=0;nextBoss=165;bossCursor=0;uid=0;spawnClock=.6;note='';noteTime=0;near='';dead=false;target?:Enemy; inView?:(e:Enemy)=>boolean; bursts:(Point&{color:number;time:number;total:number;seed:number;size:number})[]=[]; autoBuild=true; medkits=0; gearNotice?:GearNotice; private notices:GearNotice[]=[];
 constructor(public world:Environment3D){this.player.hp=this.stats.HP;world.update(0,0);for(let i=0;i<10;i++)this.spawn(i%5===0?1:0,Math.sin(i*2.4)* (12+i*.76),Math.cos(i*2.4)*(12+i*.76));}
 notify(text:string){this.note=text;this.noteTime=2.8;this.events.send('notify',{text});}
 spawn(id:number,x?:number,z?:number,adds=false){const s=enemies[id];if(!s||this.enemies.length>=(s.boss?359:350))return;const p=this.player, d=this.scale();let X=x??p.x,Z=z??p.z;for(let i=0;i<16;i++){if(x===undefined||z===undefined||i){const a=Math.random()*6.283;const span=(x!==undefined&&z!==undefined)?2+i:Math.max(42,46+Math.random()*18);X=(x??p.x)+Math.sin(a)*span;Z=(z??p.z)+Math.cos(a)*span;}if(!this.world.blocked(X,Z,s.radius))break;if(i===15)return;}
  const profile=pressure(d);const elite=!s.boss&&!adds&&this.time>37&&Math.random()<profile.elite;const stacks=elite||s.boss&&this.bosses>=2?stackMods(profile.stacks+(s.boss?this.bosses:0)):undefined;const mask=stacks?.reduce((a,n,i)=>a|(n?1<<i:0),0)??0;const boost=(s.boss?1+this.bosses*.42+(d-1)*.48:profile.hp)*profile.overflow;const hp=s.hp*boost*(elite?1.65:1)*(1+(stacks?.[0]??0)*.55);const e:Enemy={uid:++this.uid,spec:s,x:X,z:Z,y:height(X,Z),angle:Math.atan2(p.x-X,p.z-Z),hp,max:hp,level:Math.max(1,Math.floor(d*(s.boss?3:1)+(elite?2:0))),elite,mask,stacks,cd:.6+Math.random(),time:Math.random()*3,hit:0,slow:0,burn:0,attack:0,phase:1,actions:0,dead:0,steer:0};this.enemies.push(e);return e;
 }
 scale(){return difficulty(this.time,this.kills,this.player.level,this.weapon.power,this.bosses);}
 private index(){this.spatial.clear();for(const e of this.enemies)if(e.hp>0)this.spatial.add(e);}
 burst(p:Point,color:number,size:number,total=.41){if(this.bursts.length<48)this.bursts.push({x:p.x,z:p.z,color,time:total,total,seed:Math.random()*6.283,size});}
 line(a:Point,b:Point,color:number,life=.095){if(this.trails.length<105)this.trails.push({a:{x:a.x,z:a.z},b:{x:b.x,z:b.z},color,time:life,total:life});}
 field(p:Point,r:number,time:number,damage:number,color:number,mode:Field['mode'],owner?:Enemy,angle=0){const o=this.fields.take();if(o)Object.assign(o,{x:p.x,z:p.z,uid:++this.uid,radius:r,time,total:time,damage,tick:0,color,mode,owner,angle});}
 receiveLegacy(o:LegacyPickup){if(o.kind==='weapon'&&o.gear)this.receiveGear(o.gear);else if(o.kind!=='weapon')this.item(o,o.kind,o.value);}
 private item(at:Point,kind:Exclude<LegacyPickup['kind'],'weapon'>,value:number){
  const p=this.player;
  if(kind==='xp')this.grantXP(value);
  if(kind==='ore')this.ore+=value;
  if(kind==='health'){this.medkits+=value;this.useMedicine();}
  if(kind==='energy')p.energy=Math.min(100,p.energy+value);
  if(kind==='shield')this.shield=Math.max(this.shield,2.5);
  if(kind==='boost')p.boost=Math.max(p.boost,12);
  if(kind!=='xp'){this.gained++;this.signal(23);}
  if(this.floats.length<75&&distance(at,p)<25)this.floats.push({...at,value:`+${value} ${kind==='xp'?'XP':kind==='ore'?'ORE':kind==='health'?'MED':kind.toUpperCase()}`,time:.85,color:'#a7e8ce'});
 }
 private useMedicine(){const p=this.player;if(this.medkits<=0||p.hp<=0||p.hp>this.stats.HP*.65)return;const boost=1+this.progress.levels[15]*.22;const used=Math.min(this.medkits,(this.stats.HP-p.hp)/boost);this.medkits-=used;p.hp+=used*boost;}
 visible(a:Point,b:Point){return !this.world.cast({x:a.x,z:a.z,y:height(a.x,a.z)+1.16},{x:b.x,z:b.z,y:height(b.x,b.z)+1.16});}
 selectTarget(origin:Point,range:number,priority=true,exclude?:Set<number>,inView?:(e:Enemy)=>boolean){
  const candidates:{e:Enemy;score:number}[]=[];
  this.spatial.visit(origin.x,origin.z,range,e=>{
   if(e.hp<=0||exclude?.has(e.uid)||inView&&!inView(e)||e.spec.kind==='phantom'&&Math.sin(e.time*2.9)>.58)return;
   const d=distance(origin,e);if(d>range)return;
   const threat=priority?(e.spec.boss?4:e.elite?3:['archer','mage','summon','bomb','phantom'].includes(e.spec.kind)?2:1):0;
   candidates.push({e,score:threat*(range+1)-d});
  });
  candidates.sort((a,b)=>b.score-a.score||a.e.uid-b.e.uid);
  return candidates.find(({e})=>this.visible(origin,e))?.e;
 }
 shot(p:Point,a:number,w:WeaponSpec,damage:number){const o=this.shots.take();if(!o)return;o.hit.length=0;Object.assign(o,{x:p.x,z:p.z,ox:p.x,oz:p.z,uid:++this.uid,dx:Math.sin(a),dz:Math.cos(a),damage,life:w.mode==='grenade'?1.42:w.mode==='nano'?2.2:w.range/w.speed,speed:w.speed,area:w.area,pierce:w.pierce,color:w.color,mode:w.mode,age:0,bounce:w.mode==='grenade'?2:0,owner:undefined});}
 hostile(e:Enemy,a:number,d:number,color=0xe45c58,speed=15){const o=this.shots.take();if(!o)return;o.hit.length=0;Object.assign(o,{x:e.x,z:e.z,ox:e.x,oz:e.z,uid:++this.uid,dx:Math.sin(a),dz:Math.cos(a),damage:d,life:2.5,speed,area:0,pierce:0,color,mode:'hostile',age:0,bounce:0,owner:e});}
 direction(p:Point,a:number,range:number,pierce:number,damage:number,w:WeaponSpec){const x=Math.sin(a),z=Math.cos(a);const end={x:p.x+x*range,z:p.z+z*range};const cover=this.world.cast({x:p.x,z:p.z,y:height(p.x,p.z)+1.16},{...end,y:height(end.x,end.z)+1.16});let stop=range*(cover?.t??1);
  const found:{e:Enemy;t:number}[]=[];this.spatial.visit(p.x+x*stop/2,p.z+z*stop/2,stop/2+3,e=>{const ex=e.x-p.x,ez=e.z-p.z,t=ex*x+ez*z;if(t>=0&&t<stop&&Math.abs(ex*z-ez*x)<e.spec.radius+(w.mode==='charge'?.79:.27))found.push({e,t});});found.sort((a,b)=>a.t-b.t);found.slice(0,Math.max(1,pierce)).forEach(({e,t},i)=>{this.hit(e,damage*(w.mode==='sniper'?1+(1-t/range)*.25:1),p); if(w.area)this.field(e,w.area,.25,damage*.22,w.color,'pulse');if(i===Math.max(1,pierce)-1)stop=t;});if(cover?.prop&&stop>=range*cover.t)this.damageProp(cover.prop,damage);this.line(p,{x:p.x+x*stop,z:p.z+z*stop},w.color,w.mode==='charge'?.25:w.mode==='beam'?.08:.16);
 }
 hit(e:Enemy,damage:number,from:Point,bypass=false){if(e.hp<=0)return;if(e.spec.kind==='phantom'&&Math.sin(e.time*2.9)>.58&&!bypass)return;const frontal=Math.cos(Math.atan2(from.x-e.x,from.z-e.z)-e.angle)>.27;const guarded=!bypass&&frontal&&(e.spec.kind==='shield'||perk(e.mask,5)&&e.hp>e.max*.38);const armor=e.spec.armor+22*stack(e,8)+(e.spec.boss?(e.phase-1)*4:0);const crit=!bypass&&Math.random()<this.stats['Critical Chance'];const d=Math.max(1,damage*(crit?this.stats['Critical Damage']:1)*(guarded?.22/(1+Math.log1p(stack(e,5))*.22):1)*(bypass?1:100/(100+armor*2.35)));
  const l=this.progress.levels;const amount=d*(e.spec.boss?1+l[18]*.16:1)*(this.progress.item.unique&&e.elite?1.25:1);this.maxDamage=Math.max(this.maxDamage,amount);e.hp-=amount;e.hit=1;if(crit||this.bursts.length<12)this.burst(e,crit?0xffbf69:0xf0a496,.42,.23);this.signal(20);if(!bypass){e.slow=Math.max(e.slow,l[19]*.14+(this.progress.item.mod===3?.62:0));if((l[20]||this.progress.item.mod===5&&crit)&&Math.random()<.3){const next=this.selectTarget(e,5,false,new Set([e.uid]));if(next){this.line(e,next,0xa68ae3);this.hit(next,8*l[20]+(this.progress.item.mod===5?12:0),e,true);}}}this.player.hp=Math.min(this.stats.HP,this.player.hp+amount*this.stats.Lifesteal+(crit?l[23]*2:0));if(this.floats.length<75)this.floats.push({x:e.x,z:e.z,value:guarded?'БЛОК':`${Math.round(d)}${crit?'!':''}`,time:.62,color:crit?'#ffd172':guarded?'#a3d8df':'#e9edda'});if(e.hp<=0)this.kill(e);
 }
 private kill(e:Enemy){if(e.dead)return;e.dead=.58;e.hp=0;this.burst(e,e.spec.boss?0xffa866:e.elite?0xd8a4ff:0xdde5d9,e.spec.boss?5.2:1.46,e.spec.boss?.78:.49);this.kills++;this.discovery.add(`enemy:${e.spec.id}`);if(this.encounter&&(this.encounter.id===0||this.encounter.target===e.uid||this.encounter.id===7&&e.eventTag===7))this.encounter.count++;this.signal(21);this.ore+=e.spec.boss?100:e.elite?8:1;const l=this.progress.levels;this.item(e,'xp',e.spec.xp*(e.elite?2:1));const pos={x:e.x+.65,z:e.z};const heavy=e.spec.kind==='heavy'||e.spec.kind==='armor';if(e.spec.boss||heavy||Math.random()<.095){const kind=(['health','shield','energy','boost'] as const)[Math.floor(Math.random()*4)];this.item(pos,kind,e.spec.boss?46:heavy?32:23);}if(e.spec.boss){this.bosses++;this.dropArmor(3);this.reward(`${e.spec.name} · трофеи`,3);}else if(this.kills===4||Math.random()<e.spec.loot*.22+l[22]*.08+(e.elite?.22:0)){this.dropGear(e.elite?2:heavy?1:0);}if(this.kills===7||e.elite&&Math.random()<.35||!e.spec.boss&&Math.random()<.023)this.dropArmor(e.elite?2:0);if(this.kills===this.progress.milestone){const k=this.kills;this.reward(k===50?'50 KILLS · боевой опыт':k===100?'100 KILLS · особый контейнер':`${k} KILLS · усиленный трофей`,k===50?0:k===100?2:3);this.progress.milestone=k===50?100:k===100?250:k+Math.ceil(k*.55/25)*25;}if(stack(e,3)||e.spec.kind==='bomb'){this.field(e,3.7+Math.log1p(stack(e,3)),.49,e.spec.damage*(1+stack(e,3)*.23),0xf5a03c,'enemy',e);this.signal(22);}if(l[8]&&l[10]>=2&&l[20]&&this.kills%4===0){this.field(e,4.6,.45,18*l[20]*this.stats.Damage,0x9ddcff,'ice');this.burst(e,0x9ddcff,3.5,.56);}if(l[8])this.field(e,2.8*(1+l[10]*.18),.25,12*l[8]*this.stats.Damage,0xf5a03c,'pulse');this.events.send('kill',{id:e.spec.id,boss:e.spec.boss});}
 hurt(d:number,owner?:Enemy,toxin=false){const p=this.player;if(p.invul>0||this.dead||this.shield>0||Math.random()<this.stats['Dodge Chance'])return;const shield=p.energy>0?Math.min(.82,this.progress.levels[17]*.08):0;const ward=Math.min(.7,this.progress.protection.armor.ward+this.progress.protection.module.ward);const raw=d*100/(100+this.stats.Armor*4)*(toxin?this.immunity>0?0:Math.max(.1,1-this.progress.levels[28]*.15-ward):1);const absorbed=Math.min(p.energy,raw*shield);p.energy-=absorbed;const dmg=raw-absorbed;if(!dmg)return;p.hp=Math.max(0,p.hp-dmg);p.hit=1;p.invul=.24;if(owner&&perk(owner.mask,6)&&owner.hp>0)owner.hp=Math.min(owner.max,owner.hp+dmg*(.52+.16*Math.log1p(stack(owner,6))));if(owner&&perk(owner.mask,7)&&this.immunity<=0)p.weak=Math.max(p.weak,2.6+Math.log1p(stack(owner,7)));this.events.send('hit',{amount:dmg});this.useMedicine();if(!p.hp){this.dead=true;this.events.send('death',{time:this.time,kills:this.kills});}}
 private damageProp(o:Parameters<Environment3D['interact']>[0],d:number){if(o.hp<=0)return;this.world.interact(o,false,d);if(o.hp===0){this.burst(o,o.kind==='crystal'?0x94eeee:0xe1bc92,1.6);this.item(o,o.kind==='crystal'?'ore':'xp',o.kind==='crystal'?8:5);if(o.kind==='crate'&&!o.open&&Math.random()<.36)this.item(o,'health',24);}}
 private reload(){const p=this.player,w=this.weapon;if(p.reload<=0&&p.ammo<w.mag){p.reload=w.reload/this.stats['Reload Speed'];p.charge=0;this.notify('Перезарядка.');}}
 grantXP(n:number){const p=this.player;const earned=n*this.stats['XP Multiplier'];this.totalXP+=earned;p.xp+=earned;while(p.xp>=XP.next(p.level)){p.xp-=XP.next(p.level);p.level++;p.hp=Math.min(this.stats.HP,p.hp+12);this.reward(`LEVEL UP · ${p.level}`);this.notify(`Уровень ${p.level}. Жизнь частично восстановлена.`);this.events.send('level',{level:p.level});}}
 directive=0; permanent=[0,0,0]; discovery=new Set<string>(); nextEvent=98; encounter?:Encounter; lastEvent=-1; maxDamage=0; totalXP=0; gained=0; bestPower=0; bestWeapon='Plasma Pistol';
 report():Report{return {time:this.time,kills:this.kills,bosses:this.bosses,level:this.player.level,power:Math.max(this.bestPower,this.weapon.power),weapon:this.bestWeapon,items:this.gained,damage:this.maxDamage,xp:this.totalXP,record:false};}
 signal(id:number){this.events.dispatchEvent(new CustomEvent('sound',{detail:id}));}
 startEvent(id:number){const s=eventSpecs[id];if(!s||this.encounter)return;const p=this.player;let x=p.x,z=p.z;for(let i=0;i<12;i++){const a=Math.random()*6.28;x=p.x+Math.sin(a)*14;z=p.z+Math.cos(a)*14;if(!this.world.blocked(x,z,2))break;}const a:Encounter={id,x,z,remaining:s[2],tick:0,hold:0,count:0,target:0};this.encounter=a;this.lastEvent=id;this.notify(`${s[0]} · ${s[1]}`);this.signal(31);this.field(a,4,1.5,0,s[3],'ice');if(id===1||id===5||id===11){const unit=this.spawn(id===1?10:id===11?19:15+Math.floor(Math.random()*5),x,z,true);if(!unit){this.encounter=undefined;this.nextEvent=this.time+20;return;}unit.elite=id===1||id===11;unit.rare=id===11;if(unit.elite){unit.stacks=stackMods(3+Math.floor(this.scale())*(id===11?3:1));unit.mask=unit.stacks.reduce((m,n,i)=>m|(n?1<<i:0),0);unit.hp=unit.max*=id===11?1.7:1.3;}a.target=unit.uid;}}
 private completeEvent(){const a=this.encounter;if(!a)return;const secret=a.id>=10;this.encounter=undefined;this.nextEvent=this.time+60+Math.random()*48;this.reward(`${eventSpecs[a.id][0]} · награда`,secret?4:2);this.ore+=secret?36:16;this.signal(29);}
 private tickEvent(dt:number){if(!this.encounter){if(Number.isFinite(this.nextEvent)&&this.time>=this.nextEvent){const n=this.time>510?13:this.time>240?10:5;const id=(this.lastEvent+1+Math.floor(Math.random()*(n-1)))%n;this.startEvent(id);}return;}const a=this.encounter,p=this.player,s=eventSpecs[a.id];a.remaining-=dt;a.tick-=dt;if(a.id===9&&distance(a,p)<6)a.hold+=dt;if((s[4]>0&&a.count>=s[4])||(a.id===9&&a.hold>=12)){this.completeEvent();return;}if(a.remaining<=0){if([3,4,8,12].includes(a.id))this.completeEvent();else{this.encounter=undefined;this.nextEvent=this.time+60;this.notify(`${s[0]} · время вышло.`);}return;}if(a.tick>0)return;a.tick=1.35;if(a.id===0||a.id===7){for(let i=0;i<(a.id===0?3:2);i++){const t=Math.random()*6.28;const e=this.spawn(a.id===0?0:i?9:14,p.x+Math.sin(t)*19,p.z+Math.cos(t)*19,true);if(e&&a.id===7)e.eventTag=7;}}if(a.id===3||a.id===8){const t=Math.random()*6.28,r=1+Math.random()*7,pos={x:p.x+Math.sin(t)*r,z:p.z+Math.cos(t)*r};this.field(pos,a.id===3?3:4,a.id===3?1.2:4,6+this.scale()*2,s[3],a.id===3?'enemy':'poison');}if(a.id===12){const angle=this.time*1.1;for(let k=0;k<3;k++){const t=angle+k*2.0944,r=4+k*1.4;this.field({x:p.x+Math.sin(t)*r,z:p.z+Math.cos(t)*r},2.75,1.1+k*.18,13+this.scale()*2.9,0x75ccd8,'enemy');}if(distance(a,p)<5){p.energy=Math.min(100,p.energy+18);this.burst(p,0x75ccd8,1.1,.28);}}if(a.id===4&&Math.random()<.65)this.spawn(14,p.x+Math.cos(a.remaining)*18,p.z+Math.sin(a.remaining)*18,true);}
 progress=new Progression(); private weaponCache?:WeaponSpec; arena?:Point; shield=0; dashStock=0; dashTimer=0; aura=0; drone=0; droneTick=0; immunity=0;
 get weapon(){return this.weaponCache??=effective(this.progress.item,this.progress.levels);}
 refresh(preserveFraction=false){const old=this.stats.HP;this.stats=statsWith(this.progress.levels);for(const armor of Object.values(this.progress.protection)){this.stats.HP+=Math.round(armor.hp-100);this.stats.Armor+=armor.defense;this.stats.Speed*=armor.speed;}this.stats.HP+=this.permanent[0]*3;this.stats.Speed*=(1+this.permanent[1]*.015)*(this.directive===2?.86:1);this.stats.Damage*=1+this.permanent[2]*.02;if(this.directive===2)this.stats.Armor+=7;this.player.hp=Math.min(this.stats.HP,preserveFraction?this.player.hp*this.stats.HP/old:this.player.hp+Math.max(0,this.stats.HP-old));this.weaponCache=undefined;}
 equip(uid:number){const item=this.progress.bag.find(x=>x.uid===uid);if(!item||item.uid===this.progress.active)return;const p=this.player;const old=this.progress.item;old.ammo=p.ammo;this.progress.active=uid;this.progress.extra=[old.uid];this.weaponCache=undefined;p.weapon=item.base;p.ammo=Math.min(item.ammo??this.weapon.mag,this.weapon.mag);p.reload=p.charge=p.spin=0;p.cool=Math.max(.22,p.cool);if(this.weapon.power>this.bestPower){this.bestPower=this.weapon.power;this.bestWeapon=this.weapon.name;}this.notify(`${this.weapon.name} — экипировано.`);this.events.send('weapon',{id:item.base});}
 swap(){const item=this.progress.reserve??this.progress.bag.find(x=>x.uid!==this.progress.active);if(item)this.equip(item.uid);}
 drop(uid:number){const i=this.progress.bag.findIndex(a=>a.uid===uid);if(i<0||uid===this.progress.active)return;const [item]=this.progress.bag.splice(i,1);this.progress.extra=this.progress.extra.filter(x=>x!==uid);this.ore+=3+item.tier*3;this.notify(`Переработка: +${3+item.tier*3} ORE`);}
 attach(id:number,uid:number){const item=this.progress.bag.find(a=>a.uid===uid),i=this.progress.mods.indexOf(id);if(!item||i<0)return;this.progress.mods.splice(i,1);if(item.mod>=0)this.progress.mods.push(item.mod);item.mod=id;this.refresh();}
 choose(index:number,action:'keep'|'equip'|'skip'='keep'){
  const offer=this.progress.pending[0];if(!offer)return false;
  if(action==='skip'&&offer.optional){this.progress.pending.shift();return true;}
  const o=offer.options[index];if(!o)return false;this.progress.pending.shift();
  if(o.item){this.receiveGear(o.item);if(action==='equip')this.equip(o.item.uid);}else this.applyReward(o);
  return true;
 }
 private applyReward(a:Option){
  const p=this.progress;
  if(a.kind==='perk'){p.levels[a.id]++;this.refresh();}
  else if(a.kind==='ability'){p.powers[a.id]++;if(!p.slots.includes(a.id)){const open=p.slots.indexOf(-1);if(open>=0)p.slots[open]=a.id;}}
  else if(a.kind==='mod')p.mods.push(a.id);else this.ore+=100;
  this.gained++;this.discovery.add(`${a.kind}:${a.id}`);this.signal(23);
 }
 reward(title:string,source=0){
  const p=this.progress;if(source>=2)this.dropGear(source);
  p.reward(title,this.player.level,this.scale(),0);
  const offer=p.pending[p.pending.length-1];
  if(this.autoBuild){p.pending.pop();const best=recommend(p,offer.options)[0];this.applyReward(offer.options[best.index]);this.buildReadout={text:`${buildName(p)} · +${best.gain.toFixed(1)}%`,reason:best.reason,time:this.time+5};}
 }
 buildReadout?:{text:string;reason:string;time:number};
 private pushNotice(notice:GearNotice){if(!this.gearNotice)this.gearNotice=notice;else this.notices.push(notice);}
 dismissGear(){this.gearNotice=this.notices.shift();}
 confirmGear(uid:number){
  const n=this.gearNotice;if(!n||n.uid!==uid||n.comparison.verdict!=='trade')return;
  if(n.slot==='weapon')this.equip(uid);else this.equipArmor(uid);this.dismissGear();
 }
 receiveGear(gear:Item){
  const p=this.progress,comparison=compareWeapon(p.item,gear,p);if(!p.store(gear))return;
  if(comparison.verdict==='equip')this.equip(gear.uid);
  this.pushNotice({uid:gear.uid,slot:'weapon',name:effective(gear).name,tier:gear.tier,comparison,time:7});this.gained++;this.discovery.add(`weapon:${gear.base}`);this.signal(23);
 }
 private dropGear(source:number){this.receiveGear(this.progress.generate(this.scale(),source));}
 receiveArmor(gear:Armor){
  const p=this.progress;if(p.armorBag.some(a=>a.uid===gear.uid))return;
  const comparison=compareArmor(p.protection[gear.slot],gear,p);p.armorBag.push(gear);
  if(comparison.verdict==='equip')this.equipArmor(gear.uid);
  this.pushNotice({uid:gear.uid,slot:gear.slot,name:gear.name,tier:gear.tier,comparison,time:7});this.gained++;this.signal(23);
 }
 equipArmor(uid:number,slot?:Slot){
  const p=this.progress,gear=p.armorBag.find(a=>a.uid===uid)??(uid===0&&slot?standard(slot):undefined);if(!gear)return;
  p.protection[gear.slot]=gear;this.refresh(true);
 }
 salvageArmor(uid:number){const p=this.progress,gear=p.armorBag.find(a=>a.uid===uid);if(!gear||p.protection[gear.slot].uid===uid)return;p.armorBag=p.armorBag.filter(a=>a.uid!==uid);this.ore+=3+gear.tier*3;}
 private dropArmor(source:number){
  const p=this.progress,slot:Slot=this.kills===7||Math.random()<.64?'armor':'module';
  this.receiveArmor(rollArmor(slot,p.protection[slot],clamp(Math.floor(Math.random()*3+source*.75),0,5),this.player.level,++p.serial));
 }
 private activate(slot:number){const id=this.progress.slots[slot],lv=this.progress.powers[id];if(!lv)return;const a=abilities[id],p=this.player,key=slot===0?'pulse':'secondary';if(p[key]>0||p.energy<a[2])return;const dur=a[4]*(1+(.16*(lv-1))),r=a[5]*(1+(.10*(lv-1))),severity=1+(.25*(lv-1)),col=a[6],power=this.stats.Damage*severity,dx=this.aim.x-p.x,dz=this.aim.z-p.z,d=Math.hypot(dx,dz),k=Math.min(1,18/Math.max(1,d)),at={x:p.x+dx*k,z:p.z+dz*k};p[key]=a[3]/this.stats['Ability Cooldown'];p.energy-=a[2];p.action=-1;this.signal(32+id);
 switch(id){case 0:this.shield=dur;this.field(p,r,dur,0,col,'shield');break;case 1:p.invul=.52;this.field(p,r,.22,72*power,col,'pulse');this.field(p,r,dur,0,col,'freeze');break;case 2:this.field(p,r,dur,0,col,'freeze');break;case 3:this.field(at,r,dur,19*power,col,'gravity');break;case 4:this.field(at,r,dur,47*power,col,'laser');break;case 5:for(let i=0;i<14+lv*2;i++)this.shot(p,i*6.283/(14+lv*2),{...weapons[0],range:r,speed:22,area:this.progress.levels[10]?1.7:0,color:col},35*power);this.field(p,r,.65,0,col,'ice');break;case 6:p.hp=Math.min(this.stats.HP,p.hp+38*severity);p.weak=0;this.immunity=dur+1;this.field(p,r,dur,0,col,'shield');break;case 7:{const dist=Math.min(d,r);this.field(p,2,dur,0,col,'ice');for(let i=0;i<6;i++){const part=dist*(1-i/6)/Math.max(1,d),x=p.x+dx*part,z=p.z+dz*part;if(!this.world.blocked(x,z,.46)){this.line(p,{x,z},col,.3);p.x=x;p.z=z;break;}}p.invul=dur;this.field(p,2,dur,0,col,'ice');break;}case 8:this.drone=dur;this.droneTick=0;break;case 9:for(let i=0;i<5;i++)this.field({x:at.x+Math.cos(i*2.4)*4,z:at.z+Math.sin(i*2.4)*4},r,.45+i*dur/5,55*power,col,'orbital');break;}
 if(id===3&&this.weapon.mode==='gravity'){this.field(at,r*.57,dur,32*power,col,'rupture');this.notify('Синергия: Гравитационный разлом.');}if(id===1&&this.progress.levels[20]){this.field(p,r*1.28,.35,20*power,0xc897ff,'pulse');this.notify('Синергия: Резонанс EMP.');}if(id===5&&this.progress.levels[10])this.notify('Синергия: Взрывная Nova.');
 }
 update(dt:number,input:Controls,settings:Settings){this.autoBuild=settings.autoBuild!==false;if(this.dead||this.progress.pending.length)return;if(this.gearNotice&&(this.gearNotice.time-=dt)<=0)this.dismissGear();if(input.take('KeyQ'))this.swap();const p=this.player;let w=this.weapon;const l=this.progress.levels;this.shield=Math.max(0,this.shield-dt);this.immunity=Math.max(0,this.immunity-dt);this.drone-=dt;this.droneTick-=dt;this.aura-=dt;this.dashTimer-=dt;if(this.dashTimer<=0){this.dashStock=l[16];this.dashTimer=4;}p.hp=Math.min(this.stats.HP,p.hp+(l[29]*.6+this.progress.protection.armor.regen+this.progress.protection.module.regen)*dt);if(l[24]&&this.aura<=0){this.aura=.6;this.field(p,3.4,.2,l[24]*7*this.stats.Damage,0xa68ae3,'pulse');}if(this.drone>0&&this.droneTick<=0){this.droneTick=.18;const a=this.time*8,x=p.x+Math.cos(a)*2,z=p.z+Math.sin(a)*2;const target=this.selectTarget({x,z},13);this.field({x,z},.4,.18,0,0x83b951,'shield');if(target){this.line({x,z},target,0x83b951,.17);this.hit(target,16*this.stats.Damage*(1+(this.progress.powers[8]-1)*.25),{x,z},true);}}this.time+=dt;this.tickEvent(dt);this.noteTime-=dt;this.near='';for(const key of ['invul','pulse','secondary','weak','boost','cool','dash'] as const)p[key]=Math.max(0,p[key]-dt);p.hit=Math.max(0,p.hit-dt*3.4);p.action*=Math.exp(-dt*11);p.energy=Math.min(100,p.energy+dt*14);
  const axis=input.axis(),mag=Math.hypot(axis.x,axis.z);this.index();
  if(mag||p.dash){const desiredX=axis.x/Math.max(1,mag),desiredZ=axis.z/Math.max(1,mag);if(input.take('ShiftLeft','ShiftRight')&&(p.energy>=24||this.dashStock>0)&&p.dash<=0){p.dash=.20;p.invul=.30;if(this.dashStock>0)this.dashStock--;else p.energy-=24;p.vx=desiredX*this.stats.Speed*3.2;p.vz=desiredZ*this.stats.Speed*3.2;this.field(p,1.3,.24,0,0x65d9e8,'ice');}if(!p.dash){p.vx+=(desiredX*this.stats.Speed*(p.boost?1.2:1)-p.vx)*Math.min(1,dt*16);p.vz+=(desiredZ*this.stats.Speed*(p.boost?1.2:1)-p.vz)*Math.min(1,dt*16);}}else{const dash=input.take('ShiftLeft','ShiftRight');if(dash&&(p.energy>=24||this.dashStock>0)){p.dash=.20;p.invul=.30;if(this.dashStock>0)this.dashStock--;else p.energy-=24;p.vx=Math.sin(p.angle)*this.stats.Speed*3.2;p.vz=Math.cos(p.angle)*this.stats.Speed*3.2;}else{p.vx*=Math.exp(-dt*14);p.vz*=Math.exp(-dt*14);}}
  const travel=dt*(p.dash?1:wetSpeed(p.x,p.z));this.world.move(p,p.vx*travel,p.vz*travel,.42);p.y=height(p.x,p.z);const pressed=input.take('KeyF','PointerFire'),manualFire=input.fire||pressed||input.held?.has('KeyF');this.target=settings.auto&&!manualFire?this.selectTarget(p,w.range,true,undefined,this.inView):undefined;const target=this.target;if(target){this.aim.x=target.x;this.aim.z=target.z;}p.walk=Math.hypot(p.vx,p.vz)>.16?p.walk+dt*Math.min(21,Math.hypot(p.vx,p.vz)*1.17):0;const a=Math.atan2(this.aim.x-p.x,this.aim.z-p.z);p.angle+=Math.atan2(Math.sin(a-p.angle),Math.cos(a-p.angle))*Math.min(1,dt*18);this.world.update(p.x,p.z);
  if(input.take('Space'))this.activate(0);
  let prop:typeof this.world.props[number]|undefined;let d=2.9;for(const o of this.world.props){const range=(p.x-o.x)**2+(p.z-o.z)**2;if(range>12)continue;if(o.hazard&&range<1.1)this.hurt(7*dt*6,undefined,true);if(range<d*d&&!o.open&&((o.kind==='crate'&&o.hp>0)||o.bonus)){prop=o;d=Math.sqrt(range);}}
  if(prop)this.near=prop.relay?'E · Активировать ретранслятор':prop.kind==='crate'?(prop.secret?'E · Вскрыть тайник':'E · Открыть контейнер'):'E · Активировать источник';
  const eventInteract=!!this.encounter&&[2,6,10].includes(this.encounter.id)&&distance(this.encounter,p)<3.2;
  if(eventInteract)this.near='E · Забрать награду события';
  if(input.take('KeyE')){
   if(eventInteract)this.completeEvent();else if(prop){this.signal(24);this.world.interact(prop,true);
    if(prop.kind==='crate'){if(prop.secret){this.dropArmor(4);this.reward('Секретный отсек · реликвии',4);}else{this.dropGear(1);this.item(prop,'health',24);this.item(prop,'ore',6);this.notify('Контейнер открыт.');}}
    else if(prop.relay){p.energy=100;this.ore+=12;this.grantXP(18);this.burst(prop,0x9cf0c9,3.1,.67);this.notify('Ретранслятор в сети · +12 ORE · +18 XP');}
    else{p.boost=15;p.energy=100;this.notify('Ускорение и восстановление энергии.');if(p.level>=4&&Math.random()<.25)this.reward('Сигнал станции · награда',2);}
   }else this.activate(1);
  }
  if(input.take('KeyR'))this.reload();if(p.reload>0){p.reload-=dt;p.action=-.25;if(p.reload<=0){p.reload=0;p.ammo=w.mag;}}
  const weaponChanged=w!==this.weapon;w=this.weapon;
  const shooting=manualFire||!!target&&!weaponChanged;if(shooting)p.spin=Math.min(1,p.spin+dt*1.44);else p.spin=Math.max(0,p.spin-dt*1.7);
  if(w.mode==='charge'&&p.reload<=0){p.charge=shooting?Math.min(1,p.charge+dt*1.44):Math.max(0,p.charge-dt*2);}
  if(shooting&&p.cool<=0&&p.reload<=0&&(w.mode!=='charge'||p.charge>=1)){if(!p.ammo)this.reload();else{p.ammo--;p.cool=1/(w.rate*this.stats['Attack Speed']*(w.mode==='spin'?.31+p.spin*.69:1));p.action=1;this.signal(w.id);p.ordinal++;p.charge=0;const damage=w.damage*this.stats.Damage*(p.weak?.77:1)*(p.boost?1.15:1);fire(this,w,a,damage,p.ordinal,target);if(l[12]&&Math.random()<Math.min(.9,l[12]*.12))fire(this,w,a+.038,damage,p.ordinal+1,target);}}
  this.spawnClock-=dt;if(this.spawnClock<=0){const s=this.scale(),local=biome(p.x,p.z);const options=[[0,1,2,4,5,6],[0,1,3,5,8,14],[0,2,4,6,7,10],[0,3,4,5,9,13],[0,1,5,7,8,11],[0,1,3,6,9,10],[0,1,7,11,12,13,14]][local];const cap=Math.min(14,3+Math.floor(this.time/15)+Math.floor(this.kills/8));const picks=options.filter(o=>o<=cap);const pressureNow=pressure(s);for(let i=0;i<pressureNow.batch;i++)this.spawn(Math.random()<.3?Math.floor(Math.random()*(cap+1)):picks[Math.floor(Math.random()*picks.length)]);this.spawnClock=Math.max(.115,.88/Math.sqrt(this.scale()));}
  if(this.time>=this.nextBoss&&!this.enemies.some(e=>e.spec.boss&&e.hp>0)){const i=Math.floor(p.x/42),j=Math.floor(p.z/42);const sites=[];for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){const a=site(i+dx,j+dz);if(a?.arena)sites.push(a);}const a=sites.sort((a,b)=>distance(a,p)-distance(b,p))[0];this.arena=a;if(a){const range=distance(a,p);if(range>16){this.near=`Арена босса · ${Math.ceil(range)} м · ${a.x>p.x?'→':'←'} ${a.z>p.z?'↓':'↑'}`;}else{const e=this.spawn(15+this.bossCursor%5,a.x+5,a.z-7);if(e){this.bossCursor++;this.nextBoss=this.time+170+Math.random()*90;this.notify(`${e.spec.name} · арена активирована.`);}}}}
  this.updateEnemies(dt);this.index();this.updateShots(dt);this.updateFields(dt);for(let i=this.bursts.length-1;i>=0;i--)if((this.bursts[i].time-=dt)<=0)this.bursts.splice(i,1);for(let i=this.trails.length-1;i>=0;i--)if((this.trails[i].time-=dt)<=0)this.trails.splice(i,1);for(let i=this.floats.length-1;i>=0;i--)if((this.floats[i].time-=dt)<=0)this.floats.splice(i,1);
 }
 private updateEnemies(dt:number){const p=this.player,d=this.scale(),scaling=pressure(d);const freeze=this.fields.active.some(f=>f.mode==='freeze');for(let i=this.enemies.length-1;i>=0;i--){const e=this.enemies[i],s=e.spec,range=distance(e,p);if(e.dead){e.dead-=dt;if(e.dead<=0)this.enemies.splice(i,1);continue;}if(range>115&&!s.boss){this.enemies.splice(i,1);continue;}if(freeze&&this.fields.active.some(f=>f.mode==='freeze'&&(f.x-e.x)**2+(f.z-e.z)**2<f.radius**2)){e.slow=.13;continue;}e.time+=dt;e.cd-=dt;e.hit=Math.max(0,e.hit-dt*3.8);e.slow=Math.max(0,e.slow-dt);e.attack=Math.max(0,e.attack-dt*1.8);if(e.burn>0){e.burn-=dt;if(e.hp<=dt*19)this.kill(e);else e.hp-=dt*19;}if(e.dead)continue;
  if(stack(e,2))e.hp=Math.min(e.max,e.hp+e.max*.016*Math.log2(1+stack(e,2))*dt);const phase=e.hp/e.max<.32?3:e.hp/e.max<.66?2:1;if(s.boss&&phase>e.phase){e.phase=phase;e.cd=.25;this.notify(`${s.name} · фаза ${phase}`);this.field(e,5,.42,0,s.color,'ice');}
  const rage=(s.kind==='rage'||perk(e.mask,9))&&e.hp<e.max*.42;let dx=(p.x-e.x)/Math.max(.01,range),dz=(p.z-e.z)/Math.max(.01,range);e.angle=Math.atan2(dx,dz);const ranged=['archer','mage','summon','ancient','voidboss'].includes(s.kind);const lineOpen=range>s.range||this.visible(e,p);let intent=!lineOpen||range>s.range*(ranged?.79:.67)?1:ranged&&range<s.range*.46?-.7:0;if(s.kind==='phantom'){dx+=Math.cos(e.time*4)*.22;dz+=Math.sin(e.time*4)*.22;}let px=0,pz=0;
  this.spatial.visit(e.x,e.z,2.1,o=>{if(o===e||o.hp<=0)return;const a=e.x-o.x,b=e.z-o.z,l=a*a+b*b;if(l>.006&&l<1.55){px+=a/l*.32;pz+=b/l*.32;}});
  let vx=dx*intent+clamp(px,-.85,.85),vz=dz*intent+clamp(pz,-.85,.85);const speed=s.speed*scaling.speed*(1+.22*Math.log2(1+stack(e,1)))*(rage?1.53+.14*Math.log1p(stack(e,9)):1)*(e.slow>0?.19:1)*(e.attack>.36?.32:1);const step=dt*speed;const len=Math.hypot(vx,vz);if(len>1){vx/=len;vz/=len;}const phaseWalking=s.kind==='phantom'&&Math.sin(e.time*2.9)>.58;
  if(phaseWalking){e.x+=vx*step;e.z+=vz*step;}else if(intent!==0&&(e.steer!==0||this.world.blocked(e.x+vx*Math.max(.8,step),e.z+vz*Math.max(.8,step),s.radius*.68))){const dir=e.steer||((e.uid%2)*2-1);for(const turn of [dir*.9,dir*1.4,-dir*.9,-dir*1.65,Math.PI]){const xx=vx*Math.cos(turn)-vz*Math.sin(turn),zz=vx*Math.sin(turn)+vz*Math.cos(turn);if(!this.world.blocked(e.x+xx*Math.max(step,.65),e.z+zz*Math.max(step,.65),s.radius*.68)&&this.world.move(e,xx*step,zz*step,s.radius*.68)){e.steer=this.world.blocked(e.x+dx*1.1,e.z+dz*1.1,s.radius*.68)?Math.sign(turn):0;break;}}}else this.world.move(e,vx*step,vz*step,s.radius*.68);
  e.y=height(e.x,e.z);if(e.cd<=0&&range<s.range&&lineOpen){e.cd=1/(s.rate*(rage?1.5:1)*(s.boss?1+(e.phase-1)*.25:1));const damage=s.damage*scaling.damage*scaling.overflow*(1+.35*stack(e,4))*(rage?1.22+.12*Math.log1p(stack(e,9)):1)*(this.directive===1?1.22:1);attack(this,e,damage);if(e.rare){const angle=e.actions*2.4;for(let j=0;j<e.phase+1;j++){const a=angle+j*2.4;this.field({x:p.x+Math.sin(a)*5,z:p.z+Math.cos(a)*5},3.3,1.2+j*.19,damage*.68,0xff7eaa,j===0?'curse':'enemy',e);}}if(s.boss&&e.phase>=2&&d>4&&e.actions%Math.max(2,5-Math.floor(d/7))===0)this.field(p,2.8+Math.min(3,d*.08),.86,damage*.64,s.color,'enemy',e);}
 }}
 private finish(o:Shot){if(o.area>0){this.burst(o,o.color,o.area,.5);this.signal(22);}if(o.mode==='gravity')this.field(o,o.area,3.2,o.damage,o.color,'gravity');else if(o.mode==='void')this.field(o,o.area,2.1,o.damage*.51,o.color,'rupture');else if(o.mode==='ice')this.field(o,o.area,1.4,o.damage*.47,o.color,'ice');else if(o.area>0)this.field(o,o.area,.2,o.damage*.86,o.color,'pulse');}
 private updateShots(dt:number){const p=this.player;for(let i=this.shots.active.length-1;i>=0;i--){const o=this.shots.active[i];o.life-=dt;o.age+=dt;o.ox=o.x;o.oz=o.z;if(o.mode==='homing'||o.mode==='nano'){const e=this.selectTarget(o,o.mode==='nano'?13:9,false,new Set(o.hit));if(e){const a=Math.atan2(e.x-o.x,e.z-o.z),v=Math.atan2(o.dx,o.dz);const h=v+Math.atan2(Math.sin(a-v),Math.cos(a-v))*Math.min(1,dt*(o.mode==='nano'?11:7));o.dx=Math.sin(h);o.dz=Math.cos(h);}}
  const x=o.x+o.dx*o.speed*dt,z=o.z+o.dz*o.speed*dt,h=o.mode==='flame'?.56:1.16;
  const cover=this.world.cast({x:o.ox,z:o.oz,y:height(o.ox,o.oz)+h},{x,z,y:height(x,z)+h},.06),limit=cover?.t??1;
  const dx=(x-o.ox)*limit,dz=(z-o.oz)*limit;
  o.x+=dx;o.z+=dz;
  const segment=(at:Point)=>{const x=at.x-o.ox,z=at.z-o.oz,t=clamp((x*dx+z*dz)/Math.max(.0001,dx*dx+dz*dz),0,1);return {t,d:Math.hypot(x-dx*t,z-dz*t)};};
  let stopped=false;
  if(o.mode==='hostile'){
   if(this.fields.active.some(f=>f.mode==='freeze'&&distance(f,o)<f.radius))stopped=true;
   else if(o.age>.08&&segment(p).d<.63&&this.visible({x:o.ox,z:o.oz},p)){this.hurt(o.damage,o.owner);stopped=true;}
  }else if(o.mode!=='grenade'||o.age>.34){
   const hits:{e:Enemy;t:number}[]=[];
   this.spatial.visit(o.ox+dx/2,o.oz+dz/2,Math.hypot(dx,dz)/2+3,e=>{
    if(e.hp<=0||o.hit.includes(e.uid))return;const {d,t}=segment(e);if(d<=e.spec.radius+.22&&this.visible({x:o.ox,z:o.oz},e))hits.push({e,t});
   });
   hits.sort((a,b)=>a.t-b.t);for(const {e,t} of hits){
    if(e.hp<=0)continue;o.hit.push(e.uid);this.hit(e,o.damage,o);if(o.mode==='ice')e.slow=2;if(o.mode==='flame')e.burn=Math.max(e.burn,1.8);
    if(o.pierce--<=0){o.x=o.ox+dx*t;o.z=o.oz+dz*t;stopped=true;break;}
   }
  }
  if(cover&&!stopped){
   if(o.bounce>0&&cover.prop){o.bounce--;const x=o.x-cover.prop.x,z=o.z-cover.prop.z,l=Math.hypot(x,z)||1,nx=x/l,nz=z/l,dot=o.dx*nx+o.dz*nz;o.dx-=2*dot*nx;o.dz-=2*dot*nz;o.speed*=.78;o.x=o.ox;o.z=o.oz;this.burst(o,o.color,.44,.2);}
   else{if(cover.prop&&o.mode!=='hostile')this.damageProp(cover.prop,o.damage);stopped=true;}
  }
  if(stopped||o.life<=0){this.finish(o);this.shots.kill(i);}
 }}
 private updateFields(dt:number){const p=this.player;for(let i=this.fields.active.length-1;i>=0;i--){const f=this.fields.active[i];f.time-=dt;f.tick-=dt;const r=f.radius;const near=distance(f,p)<r;const expired=f.time<=0;
  if(f.mode==='enemy'||f.mode==='slam'||f.mode==='sweep'||f.mode==='dash'||f.mode==='orbital'){if(expired){if(f.mode==='dash'&&f.owner?.hp&&f.owner.hp>0){const e=f.owner;const a=Math.atan2(f.x-e.x,f.z-e.z),d=distance(f,e);for(let j=0;j<Math.ceil(d);j++)if(!this.world.move(e,Math.sin(a),Math.cos(a),e.spec.radius*.63))break;}if(f.mode==='orbital'){this.spatial.visit(f.x,f.z,r+2,e=>{if(distance(f,e)<r+e.spec.radius*.6)this.hit(e,f.damage,f,true);});this.field(f,r,.35,0,f.color,'ice');}else if(near&&(f.mode!=='sweep'||Math.cos(Math.atan2(p.x-f.x,p.z-f.z)-f.angle)>-.19))this.hurt(f.damage,f.owner);}}
  else if(f.mode==='poison'||f.mode==='curse'){if(f.tick<=0&&f.total-f.time>.55&&near){this.hurt(f.damage,f.owner,true);if(f.mode==='curse'&&this.immunity<=0)p.weak=2;f.tick=.5;}}
  else if(f.tick<=0){this.spatial.visit(f.x,f.z,r+2,e=>{if(e.hp<=0)return;const d=distance(f,e);if(d>r+e.spec.radius*.5||!this.visible(f,e))return;if(f.mode==='gravity'&&d>.9)this.world.move(e,(f.x-e.x)/d*.95,(f.z-e.z)/d*.95,e.spec.radius*.45);if(f.mode==='ice'&&f.damage)e.slow=Math.max(e.slow,.85);if(f.damage)this.hit(e,f.damage,f,f.mode==='pulse'||f.mode==='gravity');});f.tick=f.mode==='pulse'?99:f.mode==='gravity'?.22:.4;}
  if(expired){const index=this.fields.active.indexOf(f);if(index>=0)this.fields.kill(index);}
 }}
}
