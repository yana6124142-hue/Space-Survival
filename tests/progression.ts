import assert from 'node:assert/strict';
import {Scene} from 'three';
import {Run} from '../src/game/Run';
import {Environment3D,site} from '../src/game/World';
import {effective,smartDrop,statsWith,starter,perks,abilities} from '../src/game/Progression';
import {rng,settingsDefault} from '../src/game/Systems';
import type {Controls} from '../src/game/Controls';
const world=new Environment3D(new Scene()),r=new Run(world);let key='';const input={axis:()=>({x:0,z:0}),take:(k:string)=>k===key&&!!(key=' '),fire:false} as unknown as Controls;const update=()=>r.update(1/60,input,{...settingsDefault,autoBuild:false});
r.autoBuild=false;assert.equal(perks.length,30);assert.equal(abilities.length,10);r.grantXP(150);assert.ok(r.progress.pending.length>=3);assert.ok(r.progress.pending.every(o=>o.options.length===3));const stamp=r.time;update();assert.equal(r.time,stamp);while(r.progress.pending.length){const index=r.progress.pending[0].options.findIndex(o=>o.kind==='perk');assert.ok(r.choose(Math.max(0,index)));}update();assert.ok(r.time>stamp);
const base=effective(starter),lv=Array(30).fill(1);assert.equal(statsWith(lv).HP,120);assert.equal(statsWith(lv).Damage,1.15);const ew=effective(starter,lv);assert.ok(ew.pierce>base.pierce&&ew.count>base.count&&ew.range>base.range&&ew.mag>base.mag);
const item=smartDrop(starter,2,3,10,rng(42));r.progress.store(item);r.player.ammo=4;r.equip(item.uid);r.swap();assert.equal(r.player.ammo,4);assert.equal(r.progress.bag.length,2);r.progress.mods=[2];r.attach(2,item.uid);assert.equal(item.mod,2);const ore=r.ore;r.drop(item.uid);assert.equal(r.progress.bag.length,1);assert.ok(r.ore>ore);
r.enemies=[];r.player.x=0;r.player.z=0;for(let i=0;i<10;i++){r.progress.powers[i]=2;r.progress.slots[0]=i;r.player.pulse=0;r.player.energy=100;r.player.hp=45;r.aim={x:3,z:2};key='Space';update();assert.ok(r.player.pulse>0&&r.player.energy<100,abilities[i][0]);if(i===6)assert.ok(r.player.hp>45);if(i===7)assert.ok(r.player.x!==0);r.player.x=0;r.player.z=0;}
r.progress.powers[1]=1;r.progress.slots[0]=1;r.progress.levels[20]=1;r.player.pulse=0;r.player.energy=100;key='Space';update();assert.match(r.note,/Резонанс/);
assert.ok(site(1,0)?.secret);assert.ok(site(0,-1)?.arena);assert.ok(world.chunks.get('1,0')?.props.some(p=>p.secret));
console.log('PASS: XP queues/freeze, perk math, 10 ability activations, EMP synergy, equip/swap/ammo/attach/drop and generated landmarks');
const sample=20000;for(const [name,current,d,source] of [['starter',starter,1,0],['rifle LVL 5',{...starter,base:1,level:5,tier:2},2.6,0],['late LVL 22',{...starter,base:10,level:22,tier:3,mod:1},8,1],['boss LVL 48',{...starter,base:14,level:48,tier:4,mod:2},14,3]] as const){const rand=rng(current.level+111),p=effective(current).power;const ratios=Array.from({length:sample},(_,i)=>effective(smartDrop(current,d,source,i+2,rand)).power/p);const share=ratios.filter(n=>n>=.9&&n<=1.15).length/sample;assert.ok(share>.67&&share<.88);console.log(`${name}: ${(share*100).toFixed(2)}% within 90–115% of equipped (${sample} drops)`);}
world.dispose();
