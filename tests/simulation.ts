import assert from 'node:assert/strict';
import {Scene} from 'three';
import {Environment3D} from '../src/game/World';
import {Run} from '../src/game/Run';
import {enemies} from '../src/game/Enemies';
import {weapons,dropWeapon} from '../src/game/Weapons';
import {attack,fire} from '../src/game/Combat';
import {settingsDefault} from '../src/game/Systems';
import type {Controls} from '../src/game/Controls';

const world=new Environment3D(new Scene());
const run=new Run(world);
const controls={axis:()=>({x:0,z:0}),take:()=>false,fire:false} as unknown as Controls;
const original=run.world.chunks.get('0,0');assert.ok(original);
const crate=original.props.find(p=>p.id==='0,0:1');assert.ok(crate&&crate.kind==='crate');
const kept=original.props.find(p=>p.id==='0,0:4');assert.ok(kept);
run.world.interact(crate,true,99);assert.equal(run.world.chunks.get('0,0')?.props.find(p=>p.id===kept.id)?.x,kept.x);
run.world.update(350,280);assert.equal(run.world.chunks.size,25);assert.equal(run.world.chunks.has('0,0'),false);
run.world.update(0,0);assert.equal(run.world.chunks.get('0,0')?.props.find(p=>p.id===crate.id)?.hp,0);
console.log('PASS chunk streaming, limits, and deterministic destruction state');

for(const w of weapons){
 run.shots.reset();run.fields.reset();run.trails.length=0;run.aim={x:0,z:9};
 fire(run,w,0,w.damage,0);assert.ok(run.shots.active.length||run.fields.active.length||run.trails.length,w.name);
 assert.ok(w.power>0&&w.dps>0);
}
assert.equal(new Set(weapons.map(w=>w.mode)).size,20);
assert.deepEqual(new Set(Array.from({length:800},(_,i)=>dropWeapon(360,()=>i/800))),new Set(weapons.slice(1).map(w=>w.id)));
console.log('PASS all 20 weapon dispatches, Power Score and all non-starter weapon drops');

run.nextBoss=Infinity;
for(const s of enemies){
 run.enemies=[];run.fields.reset();run.shots.reset();const e=run.spawn(s.id,0,4,true);assert.ok(e,s.name);
 const size=run.enemies.length;attack(run,e,s.damage);assert.ok(run.shots.active.length||run.fields.active.length||run.enemies.length>size,s.name);
 if(s.boss){e.hp=e.max*.5;e.cd=200;run.update(1/60,controls,settingsDefault);assert.equal(e.phase,2,s.name);e.hp=e.max*.25;run.update(1/60,controls,settingsDefault);assert.equal(e.phase,3,s.name);}
}
console.log('PASS 15 enemies, 5 boss attack dispatches and 3-phase transitions');
run.enemies=[];run.fields.reset();run.shots.reset();
for(let i=0;i<325;i++)run.spawn(i%15,Math.cos(i*2.4)*(13+i%42),Math.sin(i*2.4)*(13+i%42),true);
assert.ok(run.enemies.length>=300);const t=performance.now();for(let i=0;i<120;i++){run.player.hp=run.stats.HP;run.update(1/60,controls,{...settingsDefault,auto:true});}assert.ok(run.enemies.every(e=>Number.isFinite(e.x)&&Number.isFinite(e.z)));
console.log(`PASS 300+ enemy simulation (${((performance.now()-t)/120).toFixed(2)} ms/update average; excludes browser rendering)`);
world.dispose();
