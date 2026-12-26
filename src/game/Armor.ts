import {clamp} from './Systems';

export type Slot='armor'|'module';
export type Armor={uid:number;slot:Slot;name:string;tier:number;defense:number;hp:number;speed:number;regen:number;ward:number};
export const standard=(slot:Slot):Armor=>({uid:0,slot,name:slot==='armor'?'Suit A–07':'Standard Relay',tier:0,defense:0,hp:100,speed:1,regen:0,ward:0});
export function rollArmor(slot:Slot,old:Armor,tier:number,level:number,uid:number,random=Math.random):Armor{
  const profile=Math.floor(random()*4),scale=1+tier*.44+Math.sqrt(level)*.24;
  return {uid,slot,tier,name:(slot==='armor'?['Bastion Shell','Pathfinder Suit','Medtech Carapace','Vanguard Plate']:['Aegis Relay','Vector Drive','Mender Core','Titan Coupler'])[profile],
    defense:Math.max(0,old.defense+[-1,-2,0,2][profile]*scale+scale*1.7),hp:Math.max(65,old.hp+[8,-6,4,9][profile]*scale),
    speed:clamp(old.speed+[-.035,.054,.01,.018][profile]*scale,.71,1.55),regen:old.regen+(profile===2?.52:0)*scale,ward:Math.min(.55,old.ward+(profile===0?.035:0)*scale)};
}
