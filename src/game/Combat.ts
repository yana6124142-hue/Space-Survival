import {weapons,type WeaponSpec,type Mode} from './Weapons';
import {type Enemy,perk} from './Enemies';
import {distance,type Point} from './Systems';
export type Shot=Point&{uid:number;ox:number;oz:number;dx:number;dz:number;damage:number;life:number;speed:number;area:number;pierce:number;color:number;mode:Mode|'hostile';owner?:Enemy;hit:number[];age:number;bounce:number};
export type Field=Point&{uid:number;radius:number;time:number;total:number;damage:number;tick:number;color:number;mode:'enemy'|'poison'|'curse'|'rupture'|'gravity'|'orbital'|'pulse'|'ice'|'dash'|'slam'|'sweep'|'freeze'|'shield'|'laser';owner?:Enemy;angle:number;};
export interface Arsenal {
 player:Point; aim:Point; shot(p:Point,a:number,w:WeaponSpec,damage:number):void;
 direction(p:Point,a:number,range:number,pierce:number,damage:number,w:WeaponSpec):void;
 visible(a:Point,b:Point):boolean;
 selectTarget(p:Point,r:number,priority?:boolean,exclude?:Set<number>):Enemy|undefined;
 hit(e:Enemy,damage:number,p:Point,bypass?:boolean):void;
 field(p:Point,r:number,time:number,damage:number,color:number,mode:Field['mode'],owner?:Enemy,angle?:number):void;
 line(a:Point,b:Point,color:number,life?:number):void;
}
export function fire(g:Arsenal,w:WeaponSpec,a:number,d:number,ordinal:number,target?:Enemy){const p=g.player;const side=w.mode==='dual'&&ordinal%2?-1:1;const p1={x:p.x+Math.sin(a)*.68+Math.cos(a)*.39*side,z:p.z+Math.cos(a)*.68-Math.sin(a)*.39*side};const muzzle=g.visible(p,p1)&&(!target||g.visible(p1,target))?p1:p;if(target)a=Math.atan2(target.x-muzzle.x,target.z-muzzle.z);
 switch(w.mode){
  case 'tesla':case 'arc':{const hit=new Set<number>();let o:Point=muzzle;const targeted={x:p.x+Math.sin(a)*w.range*.49,z:p.z+Math.cos(a)*w.range*.49};let next=target??g.selectTarget(targeted,w.range*.44,false)??g.selectTarget(p,w.range*.58,false);for(let i=0;i<w.pierce&&next&&g.visible(o,next)&&distance(p,next)<=w.range;i++){g.line(o,next,w.color,.13);g.hit(next,d*(1-i*.09),o);if(w.mode==='arc')g.field(next,w.area,.15,d*.54,w.color,'pulse');else next.slow=Math.max(next.slow,.3);hit.add(next.uid);o=next;next=g.selectTarget(o,w.mode==='arc'?8:6,false,hit);}if(!hit.size)g.line(muzzle,targeted,w.color,.09);break;}
  case 'beam':case 'rail':case 'sniper':case 'charge':g.direction(muzzle,a,w.range,w.pierce,d,w);break;
  case 'orbital':{const r=Math.min(w.range,distance(p,g.aim));g.field(target??{x:p.x+Math.sin(a)*r,z:p.z+Math.cos(a)*r},w.area,.86,d,w.color,'orbital');break;}
  default:for(let i=0;i<w.count;i++){const spread=w.mode==='scatter'?.68:w.mode==='flame'?.62:w.mode==='homing'?.48:w.mode==='nano'?1.1:w.mode==='spin'?.14:.035;const da=w.count>1?(i/(w.count-1)-.5)*spread:(Math.random()-.5)*spread;g.shot(muzzle,a+da,w,d);}
 }
}
export interface Hostile {
 player:Point; world:{blocked(x:number,z:number,r:number):unknown; move(p:Point,dx:number,dz:number,r:number):boolean};
 field(p:Point,r:number,time:number,damage:number,color:number,mode:Field['mode'],owner?:Enemy,angle?:number):void;
 hostile(e:Enemy,a:number,d:number,color?:number,speed?:number):void;
 spawn(id:number,x?:number,z?:number,adds?:boolean):Enemy|undefined;
}
export function attack(g:Hostile,e:Enemy,damage:number){const a=e.angle,p=g.player; const {kind,color}=e.spec;const at={x:p.x,z:p.z};const contact={x:e.x+Math.sin(a)*e.spec.range*.60,z:e.z+Math.cos(a)*e.spec.range*.60};e.actions++;e.attack=.65;
 switch(kind){
  case 'archer':g.hostile(e,a,damage,0xd3a567,20);break;
  case 'mage':for(const i of [-1,0,1])g.hostile(e,a+i*.20,damage*.68,color,11.5);g.field(at,2.5,.72,damage,color,'enemy',e);break;
  case 'bomb':g.field(e,4,.62,damage,color,'enemy',e);e.hp=Math.min(e.hp,1);e.attack=1;break;
  case 'poison':g.field(at,3.8,3.7,damage*.42,color,'poison',e);break;
  case 'curse':g.field(at,4.4,3,damage*.34,color,'curse',e);break;
  case 'summon':for(let i=0;i<2;i++)g.spawn(i?1:0,e.x+Math.sin(e.actions*3+i)*3,e.z+Math.cos(e.actions*3+i)*3,true);g.hostile(e,a,damage,color,11);break;
  case 'king':g.field(e,e.phase+6,1.12,damage*1.38,color,'sweep',e,a);if(e.phase>=2)for(const b of [-.6,0,.6])g.hostile(e,a+b,damage*.48,color,15);if(e.phase===3&&e.actions%3===0)g.spawn(6,e.x+4,e.z+2,true);break;
  case 'reaper':g.field(at,4+e.phase,.76,damage*1.32,color,'dash',e,a);if(e.phase>=2)g.field({x:p.x+Math.cos(a)*6,z:p.z-Math.sin(a)*6},4,.91,damage*.8,color,'enemy',e);break;
  case 'ancient':for(let i=0;i<e.phase+2;i++){const b=i*2.4+e.actions;g.spawn([0,3,9,11,14][i],e.x+Math.sin(b)*5,e.z+Math.cos(b)*5,true);g.hostile(e,a+(i-2)*.22,damage*.68,color,11);}g.field(at,4+e.phase,1.3,damage,color,'curse',e);break;
  case 'titan':g.field(e,6+e.phase*1.1,1.25,damage*1.46,color,'slam',e);if(e.phase>1)for(let i=0;i<e.phase;i++)g.field({x:p.x+Math.sin(a+i*1.8)*5,z:p.z+Math.cos(a+i*1.8)*5},3.5,1.48+i*.17,damage*.77,color,'enemy',e);break;
  case 'voidboss':{const q=e.actions*2.39, x=p.x+Math.sin(q)*14,z=p.z+Math.cos(q)*14;if(!g.world.blocked(x,z,e.spec.radius)){e.x=x;e.z=z;}const b=Math.atan2(p.x-e.x,p.z-e.z);for(let i=-e.phase;i<=e.phase;i++)g.hostile(e,b+i*.18,damage*.62,color,17+i*.5);g.field(at,4+e.phase,.91,damage*1.3,color,'enemy',e);break;}
  case 'fast':g.field(at,1.42,.29,damage,color,'dash',e,a);break;
  case 'heavy':g.field(contact,3.3,.87,damage,color,'slam',e);break;
  case 'warrior':g.field(e,3.35,.42,damage,color,'sweep',e,a);if(e.actions%2===0)g.field(at,1.6,.64,damage*.85,color,'enemy',e);break;
  case 'spear':g.field(e,5.6,.57,damage,color,'sweep',e,a);break;
  case 'shield':g.field(at,1.85,.58,damage,color,'dash',e,a);break;
  case 'armor':g.field(e,3.65,.67,damage,color,'slam',e);if(e.actions%3===0)g.field(e,4.7,1.15,damage*.56,color,'slam',e);break;
  case 'rage':g.field(at,e.hp<e.max*.42?3:2,.37,damage,color,'dash',e,a);break;
  case 'phantom':g.field(at,2.4,.52,damage,color,'curse',e);break;
  default:g.field(contact,1.75,.39,damage,perk(e.mask,7)?0x83b951:0xe45c58,'enemy',e);
 }
}
