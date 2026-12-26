export const rarities = ['Common','Uncommon','Rare','Epic','Legendary','Mythic'] as const;
const rows = [
 ['Plasma Pistol','bolt',24,4,29,14,1.05,48,1,0,0,0x65d9e8,0],
 ['Plasma Rifle','auto',19,9,35,35,1.5,56,1,0,0,0x65d9e8,1],
 ['Double Shotgun','scatter',14,1.55,15,2,1.25,48,9,0,0,0xf5a03c,1],
 ['Laser Beam','beam',11,13,28,60,1.85,0,1,0,3,0xe45c58,2],
 ['Railgun','rail',155,.9,54,5,2,0,1,0,12,0xeaf1ff,3],
 ['Rocket Launcher','rocket',92,1.4,37,5,1.8,24,1,5,0,0xf5a03c,2],
 ['Minigun','spin',13,20,31,130,2.65,55,1,0,0,0xf1c06b,3],
 ['Energy Sniper','sniper',210,.8,66,4,1.8,0,1,0,1,0x87f4de,3],
 ['Tesla Gun','tesla',52,3,23,18,1.4,0,1,0,5,0x65d9e8,2],
 ['Flamethrower','flame',12,12,10,65,1.65,17,3,0,2,0xf5a03c,1],
 ['Ice Cannon','ice',59,2.2,28,10,1.45,31,1,3,0,0x83caff,2],
 ['Void Blaster','void',63,2.3,32,11,1.6,30,1,4,0,0xa68ae3,3],
 ['Homing Launcher','homing',37,2.6,35,12,1.65,25,3,2,0,0x83b951,2],
 ['Grenade Launcher','grenade',105,1.3,27,6,1.7,17,1,5.2,0,0xe4b06a,2],
 ['Arc Cannon','arc',64,2.05,26,11,1.55,0,1,2.6,6,0xc897ff,3],
 ['Particle Accelerator','charge',285,.7,52,4,2.3,0,1,2.1,9,0x7effef,4],
 ['Nano Swarm','nano',13,2,23,8,1.55,10,5,0,4,0x83b951,4],
 ['Singularity Gun','gravity',32,1,34,4,2.1,18,1,7.5,0,0xa68ae3,5],
 ['Dual Plasma Pistols','dual',24,9,30,30,1.28,49,1,0,0,0x65d9e8,2],
 ['Orbital Strike','orbital',235,.68,48,3,2.6,0,1,7,0,0xffbe73,5],
] as const;
export type Mode = typeof rows[number][1];
const mechanics:Record<Mode,string>={bolt:'Плазменный импульс',auto:'Автоматический огонь',scatter:'Девять дробин веером',beam:'Непрерывный луч',rail:'Сквозной выстрел',rocket:'Ударная волна',spin:'Раскрутка стволов',sniper:'Усиленный критический выстрел',tesla:'Разряды по соседним целям',flame:'Поджог',ice:'Заморозка по площади',void:'Пульсирующий разлом',homing:'Самонаведение',grenade:'Навесной выстрел с отскоком',arc:'Широкая цепь со взрывами в узлах',charge:'Накопление заряда',nano:'Рой атакующих нанитов',gravity:'Чёрная дыра притягивает цели',dual:'Огонь попеременно из двух рук',orbital:'Отложенный удар по точке прицела'};
export type WeaponSpec={id:number;name:string;mode:Mode;damage:number;rate:number;range:number;mag:number;reload:number;speed:number;count:number;area:number;pierce:number;color:number;tier:number;rarity:typeof rarities[number];level:number;dps:number;power:number;effect:string};
export const weapons:WeaponSpec[]=rows.map(([name,mode,damage,rate,range,mag,reload,speed,count,area,pierce,color,tier],id)=>{
 const dps=damage*count*mag/(mag/rate+reload); const control=mode==='gravity'?1.32:mode==='ice'?1.25:mode==='arc'?1.16:1; const boss=mode==='sniper'||mode==='charge'?1.23:mode==='flame'?.92:1;
 return {id,name,mode,damage,rate,range,mag,reload,speed,count,area,pierce,color,tier,rarity:rarities[tier],level:1,dps,power:Math.round((Math.sqrt(dps)*5+Math.sqrt(damage)*2+rate*1.8+range*.42+pierce*2+area*3+(control-1)*32)*boss),effect:mechanics[mode]};
});
export function dropWeapon(progress:number,random=Math.random){const cap=Math.min(5,Math.floor(progress/58)+1);const pool=weapons.slice(1).filter(w=>w.tier<=cap);return pool[Math.floor(random()*pool.length)].id;}
