import assert from 'node:assert/strict';
import {Scene} from 'three';
import {Run} from '../src/game/Run';
import {Environment3D} from '../src/game/World';
import {events,Meta,pressure,stackMods} from '../src/game/Campaign';
import {rng,settingsDefault} from '../src/game/Systems';
import type {Controls} from '../src/game/Controls';
const random=rng(394);Math.random=random;
const world=new Environment3D(new Scene());const r=new Run(world);r.nextEvent=1e7;r.nextBoss=1e7;
let key='';const input={axis:()=>({x:0,z:0}),take:(k:string)=>k===key&&!!(key=' '),fire:false} as unknown as Controls;
for(let id=0;id<events.length;id++){r.encounter=undefined;r.enemies=[];r.fields.reset();r.progress.pending=[];r.startEvent(id);const a=r.encounter as import('../src/game/Campaign').Encounter|undefined;assert.ok(a,events[id][0]);assert.equal(a.id,id);assert.match(r.note,new RegExp(events[id][0]));if([2,6,10].includes(id)){r.player.x=a.x;r.player.z=a.z;key='KeyE';}else if(id===9){r.player.x=a.x;r.player.z=a.z;a.hold=12;}else if(events[id][4])a.count=events[id][4];else a.remaining=.001;r.shield=100;r.update(1/60,input,{...settingsDefault,autoBuild:false});assert.equal(r.encounter,undefined);assert.ok(r.progress.pending.some(o=>o.title===`${events[id][0]} · награда`));}
console.log('PASS all 13 event starts, notifications, objectives and reward queues');
const p=Meta.read();p.credits=13;assert.ok(Meta.buy(p,0));assert.equal(p.credits,7);assert.equal(p.up[0],1);assert.equal(Meta.buy(p,0),false);
const h=new Run(world);h.shield=1e7;h.progress.levels[24]=1;h.refresh();let row=0,peak=0;const duration=process.env.SHORT_RUN?600:3900;const checkpoints=duration===600?[120,360,600]:[600,1800,3900];let dt=.125;
const pilot={axis:()=>({x:Math.cos(h.time*.027)*.55,z:Math.sin(h.time*.027)*.55}),take:(k:string)=>k==='Space'||k==='KeyE',fire:false} as unknown as Controls;
for(let i=0;i<duration*8+2;i++){while(h.progress.pending.length){const offer=h.progress.pending[0],j=offer.options.findIndex(a=>a.kind==='perk');if(!h.choose(Math.max(0,j))){const reserve=h.progress.bag.find(a=>a.uid!==h.progress.active);if(!reserve)throw Error('No reward path');h.drop(reserve.uid);}}if(i%32===0){h.shield=1e7;const boss=h.enemies.find(e=>e.spec.boss&&e.hp>0);if(boss&&h.player.level>6)h.hit(boss,boss.max*.24,h.player,true);if(h.nextBoss<=h.time&&h.arena&&!boss){h.player.x=h.arena.x;h.player.z=h.arena.z;}}
 h.update(dt,pilot,{...settingsDefault,auto:true});peak=Math.max(peak,h.enemies.length);assert.ok(h.enemies.length<=359&&h.shots.active.length<=1050&&world.chunks.size===25);if(row<3&&h.time>=checkpoints[row]){const d=h.scale(),v=pressure(d);assert.ok(v.hp>1&&Number.isFinite(d));console.log(JSON.stringify({minute:h.time/60,enemies:h.enemies.length,peak,kills:h.kills,bosses:h.bosses,level:h.player.level,difficulty:+d.toFixed(2),hp:+v.hp.toFixed(2),damage:+v.damage.toFixed(2),stacks:v.stacks}));row++;}}
assert.equal(row,3);assert.ok(peak>=300);const v=stackMods(5000,rng(1));assert.equal(v.reduce((s,n)=>s+n,0),5000);assert.ok(v.every(n=>n>1));world.dispose();console.log(`PASS scripted, invulnerable ${duration/60}-minute simulation at 8 Hz; not a survival-balance claim`);
