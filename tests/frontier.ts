import assert from 'node:assert/strict';
import {Scene} from 'three';
import {bridgeX,riverZ,surface,terrainHeight,wetSpeed} from '../src/game/Landscape';
import {Environment3D} from '../src/game/World';
import {surveyTarget} from '../src/game/Radar';
import {Run} from '../src/game/Run';
import {settingsDefault} from '../src/game/Systems';
import type {Controls} from '../src/game/Controls';

for(const x of [-140,-64,-4,0,65,145]){
 const crossing=bridgeX(x),z=riverZ(crossing);
 assert.equal(surface(crossing,z),'bridge');assert.equal(wetSpeed(crossing,z),1);
 assert.equal(surface(crossing+5,riverZ(crossing+5)),'water');assert.ok(wetSpeed(crossing+5,riverZ(crossing+5))<.75);
 assert.equal(surface(crossing,z+8),'land');
 assert.ok(Number.isFinite(terrainHeight(x,riverZ(x))));
}
const world=new Environment3D(new Scene()),run=new Run(world);
const starter=surveyTarget(run)!;assert.equal(starter.id,'0,-1:survey');
assert.ok(!world.blocked(bridgeX(0),riverZ(bridgeX(0)),.42),'central lane has no collision');
assert.ok(world.blocked(bridgeX(0)+1.6,riverZ(bridgeX(0)),.40),'guide-rail has a collision');
run.enemies=[];run.spawnClock=run.nextBoss=run.nextEvent=1e6;
run.player.x=starter.x;run.player.z=starter.z+2.1;run.player.energy=12;
const controls={axis:()=>({x:0,z:0}),take:(code:string)=>code==='KeyE',fire:false} as unknown as Controls;
run.update(1/60,controls,{...settingsDefault,auto:false});
assert.equal(run.ore,12);assert.equal(run.player.xp,18);assert.equal(run.player.energy,100);assert.equal(world.changed.get(starter.id)?.open,true);
run.update(1/60,controls,{...settingsDefault,auto:false});assert.equal(run.ore,12,'no duplicate interaction payout');
world.update(400,300);world.update(0,0);assert.ok(world.props.find(p=>p.id===starter.id)?.open,'relay survives chunk reload');
world.dispose();console.log('PASS river crossings, shallow movement, relay reward and persisted relay state');
