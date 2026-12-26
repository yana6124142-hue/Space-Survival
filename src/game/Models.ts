import {Color,Vector3} from 'three';
import {rng,suit,type Suit} from './Systems';
import {enemies} from './Enemies';
import {weapons} from './Weapons';
export type Grain={x:number;y:number;z:number;size:number;r:number;g:number;b:number;glyph:number;part:number};
class Form {
 points:Grain[]=[]; random=rng(2);
 e(x:number,y:number,z:number,a:number,b:number,c:number,tint:number,n:number,part=0,angle=0,glow=0){
  const color=new Color(tint), ca=Math.cos(angle),sa=Math.sin(angle); const layer=Math.max(1,n); const size=Math.min(.16,Math.sqrt((a*b+b*c+a*c)*10/layer)*.94);
  for(let i=0;i<layer;i++){
   const u=1-2*(i+.5)/layer;const ph=i*2.39996+this.random()*.17;const s=Math.sqrt(1-u*u);const j=s*Math.cos(ph),k=s*Math.sin(ph);
   const l=Math.max(0,(u*.72-j*.36+k*.53));const rim=Math.pow(1-Math.abs(k),3)*.24;const shade=(.28+l*.81+rim+glow)*(.72+this.random()*.42);
   this.points.push({x:x+j*a*ca-u*b*sa,y:y+j*a*sa+u*b*ca,z:z+k*c,size:size*(.68+this.random()*.65),r:color.r*shade,g:color.g*shade,b:color.b*shade,glyph:Math.floor(this.random()*(l>.4?8:16)),part});
  }return this;
 }
 bar(x:number,y:number,z:number,a:number,b:number,c:number,w:number,col:number,n:number,part=0,glow=0){const dx=a-x,dy=b-y,dz=c-z,len=Math.hypot(dx,dy,dz);if(Math.abs(dz)<.09){this.e((x+a)/2,(y+b)/2,(z+c)/2,w,len/2+w*.4,w,col,n,part,-Math.atan2(dx,dy),glow);return this;}for(let i=0;i<Math.max(3,Math.ceil(len/(w*2.8)));i++){const count=Math.max(3,Math.ceil(len/(w*2.8))),t=i/(count-1);this.e(x+dx*t,y+dy*t,z+dz*t,w,w,w,col,Math.ceil(n/count),part,0,glow);}return this;}
}
export function astronaut(s:Suit=suit){const f=new Form();const {metal:m,trim:t,visor:v,lights:l,backpack:b}=s;
 f.e(0,1.52,-.34,.45,.62,.25,b,210).e(0,1.59,.02,.52,.59,.36,m,460).e(0,1.66,.28,.34,.32,.15,t,175).e(0,1.11,.06,.41,.23,.29,b,185).e(0,2.39,.04,.46,.45,.43,m,540).e(0,2.42,.31,.36,.257,.24,0x193d50,260).e(0,2.45,.41,.325,.207,.163,v,365,0,0,.30).e(-.125,2.55,.52,.13,.041,.031,l,58,0,-.15,.9).e(.02,1.76,.411,.15,.035,.018,l,35,0,0,.92);
 for(const q of [-1,1]){const arm=q<0?3:4,leg=q<0?1:2;f.e(q*.55,1.83,.045,.27,.27,.32,m,168,arm).e(q*.65,1.48,.13,.135,.26,.153,t,100,arm).e(q*.55,1.28,.35,.155,.15,.22,m,112,arm).e(q*.49,1.24,.54,.125,.1,.12,t,62,arm).e(q*.235,.8,.01,.195,.33,.213,m,170,leg).e(q*.245,.53,.12,.195,.155,.15,t,68,leg).e(q*.24,.31,-.015,.178,.26,.176,b,131,leg).e(q*.24,.16,.136,.211,.136,.3,m,174,leg).e(q*.36,1.57,-.35,.15,.47,.155,t,95).e(q*.43,2.4,.01,.1,.156,.14,b,45).e(q*.39,1.97,.286,.078,.043,.022,l,20,0,0,.7);}
 if(s.pack===1)for(const q of [-1,1])f.e(q*.46,1.45,-.46,.18,.58,.22,b,220).e(q*.46,1.14,-.60,.08,.065,.058,l,41,0,0,.65);if(s.pack===2){f.bar(.28,1.63,-.42,.47,2.65,-.44,.045,m,120).e(.47,2.65,-.44,.067,.063,.063,l,38,0,0,.9);}
 // Equipped protection changes the actual silhouette and the suit's hardware lights.
 if(s.plate!==undefined){const plate=s.plate;
  for(const q of [-1,1]){const arm=q<0?3:4;
   f.e(q*.63,1.94,.02,.31,.15,.34,0x364a55,195,arm,q*-.22);
   f.bar(q*.46,2.02,.19,q*.83,1.91,.22,.059,plate,110,arm,.19);
   f.e(q*.32,.78,.2,.14,.22,.08,0x4b6065,120,q<0?1:2,q*.12);
  }
  f.bar(-.27,1.70,.375,0,1.47,.434,.045,plate,100,0,.29).bar(.27,1.70,.375,0,1.47,.434,.045,plate,100,0,.29);
 }
 if(s.relay!==undefined){const relay=s.relay;
  f.e(0,1.52,-.55,.26,.34,.13,0x283843,210).e(0,1.53,-.65,.12,.18,.045,relay,104,0,0,.68);
  for(const q of [-1,1])f.bar(q*.17,1.28,-.63,q*.17,1.79,-.63,.035,relay,68,0,.24);
 }
 return f.points;
}
const dark=0x374356, bone=0xc7c9bc;
export function skeleton(id:number){const s=enemies[id], k=s.kind, f=new Form();const n=s.boss?1.65:.63;const E=(x:number,y:number,z:number,a:number,b:number,c:number,col:number=s.color,num=75,p=0,rot=0,emit=0)=>{f.e(x,y,z,a,b,c,col,Math.round(num*n),p,rot,emit);};const B=(x:number,y:number,z:number,a:number,b:number,c:number,w:number,col:number=s.color,num=60,p=0,emit=0)=>{f.bar(x,y,z,a,b,c,w,col,Math.round(num*n),p,emit);};
 const factor=k==='titan'?2.38:s.boss?1.83:k==='heavy'?1.19:k==='fast'?1.05:k==='phantom'?1.15:1;const width=k==='titan'?1.97:k==='heavy'||k==='armor'||k==='king'?1.52:k==='fast'||k==='reaper'?.74:1; const hover=k==='phantom'||k==='voidboss'?.33:0;const robe=k==='mage'||k==='summon'||k==='ancient'||k==='reaper'; const plate=k==='armor'||k==='king'||k==='titan'||k==='heavy'||k==='warrior'||k==='voidboss'; const lean=k==='fast'?.28:k==='rage'?.17:0;
 E(0,1.95,lean,.27*width,.32,.25,s.color,275); E(0,1.75,.16+lean,.20*width,.115,.135,s.color,71);for(let i=-2;i<=2;i++)E(i*.061*width,1.735,.278+lean,.026,.052,.026,bone,15);
 for(const q of [-1,1]){E(q*.105*width,1.997,.211+lean,.092,.071,.045,0x101725,50);E(q*.107*width,2,.251+lean,.043,.023,.017,s.boss?s.color:k==='phantom'?0x65d9e8:0xf5a03c,28,0,0,.85);}
 B(0,.78,0,0,1.71,lean,.078,s.color,108);
 for(let i=0;i<5;i++){const y=1.52-i*.092;const w=(.345-i*.024)*width;for(const q of [-1,1]){B(q*.035,y,-.035,q*w,y-.055,.03,.037,s.color,29);B(q*w,y-.055,.03,q*w*.72,y-.135,.185,.035,s.color,28); B(q*w*.72,y-.135,.185,q*.065,y-.15,.16,.031,s.color,24);}}
 E(0,.84,0,.26*width,.137,.143,s.color,105);
 const wide=k==='titan'?.72:.38*width;
 for(const q of [-1,1]){const p=q<0?3:4,l=q<0?1:2;const long=k==='fast'||k==='titan';const hand=q*wide*(long?1.51:1.16);
 E(q*wide,1.49,lean,.12*width,.125,.12,s.color,65,p);B(q*wide,1.49,lean,q*wide*1.17,1.12,-.035,.065*width,s.color,76,p);B(q*wide*1.17,1.12,-.035,hand,long?.65:.91,.18,.06*width,s.color,76,p); E(hand,long?.65:.91,.18,.11,.09,.09,s.color,75,p);
 if(!robe&&k!=='phantom'&&k!=='voidboss'){const x=q*.17*width;B(x,.87,0,x*1.25,.47,.065,.076,s.color,79,l);B(x*1.25,.47,.065,x*1.4,.14,-.009,.062,s.color,70,l);E(x*1.4,.084,.1,.108,.081,.19,s.color,69,l);}else if(robe){E(q*.205,.95,.015,.29,.59,.228,q<0?dark:0x435068,207,0,q*.28);E(q*.23,.47,-.02,.38,.53,.26,k==='ancient'?0x384f48:dark,170,0,q*.45);}else{for(let j=0;j<4;j++)B(q*(.13+j*.045),.91,.06,q*(.16+j*.12),.16+j*.12,-.20,.043,s.color,54,l,.15);}
 if(plate){E(q*wide,1.49,lean,.223*width,.177,.24,k==='king'?0x87744f:dark,167,p);E(q*wide,1.61,lean+.02,.134*width,.076,.17,s.color,66,p); E(q*.19*width,.47,.087,.147,.177,.14,dark,89,l);}}
 if(plate){E(0,1.35,.139,.39*width,.24,.145,dark,190);B(-.3*width,1.48,.255,0,1.17,.282,.055,s.color,55);B(.3*width,1.48,.255,0,1.17,.282,.055,s.color,55);}
 const h=wide*1.16;
 if(k==='shield'){E(-h,.99,.34,.41,.56,.093,0x5b7183,290,3);E(-h,1,.43,.285,.42,.047,0x343f53,180,3);E(-h,1,.49,.102,.127,.064,0x82cad8,70,3);}
 if(k==='warrior'||k==='king'||k==='rage'){B(h,.92,.2,h+.15,1.98,.23,k==='king'?.16:.087,0xd2d5ca,190,4);B(h-.16,1.08,.22,h+.28,1.13,.24,.055,0x9c784c,75,4);if(k==='rage')B(-h,.89,.22,-h-.38,1.56,.24,.095,0xfc8168,115,3);}
 if(k==='spear'||robe){B(h,.34,.22,h+.15,k==='spear'?2.98:2.56,.23,.048,0x8d7e72,193,4);if(k==='spear')E(h+.15,2.92,.23,.088,.22,.085,bone,105,4);else{E(h+.14,2.62,.22,.16,k==='reaper'?.10:.16,.16,s.color,107,4,0,.8);if(k==='reaper')for(let j=0;j<6;j++)B(h+.14+j*.133,2.64-j*j*.014,.22,h+.29+j*.133,2.64-(j+1)*(j+1)*.014,.22,.11-j*.013,s.color,62,4,.22);}}
 if(k==='archer'){for(let i=0;i<8;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8;B(-h-Math.sin(a)*.32,.99+Math.cos(a)*.60,.29,-h-Math.sin(b)*.32,.99+Math.cos(b)*.60,.29,.036,0xb78956,38,3);}B(-h,1.58,.29,-h,.40,.29,.016,bone,50,3);E(.23,1.38,-.24,.13,.42,.12,0x785843,90,0,-.4);}
 if(k==='heavy'||k==='grunt'){const hh=k==='heavy'?1:.66;B(h,.62,.2,h+.33,.62+hh,.22,.081,0x7e7064,90,4);E(h+.34,.64+hh,.22,k==='heavy'?.38:.20,k==='heavy'?.21:.11,.15,s.color,133,4);}
 if(k==='fast'){for(const q of [-1,1])for(let j=0;j<3;j++)B(q*(wide*1.49+j*.049),.62,.15,q*(wide*1.65+j*.046),.54,.38,.025,bone,24,q<0?3:4);}
 if(k==='king')for(let j=-2;j<=2;j++){E(j*.108,2.24,.045,.068,.15+(.08-Math.abs(j)*.033),.13,0xffd58b,90,0,j*-.14,.26);}
 if(k==='bomb'||k==='poison'||k==='curse'||k==='voidboss'||k==='ancient'||k==='summon'){for(let j=0;j<8;j++){const a=j*2.4;const w=k==='ancient'||k==='voidboss'?.7:.27;E(Math.cos(a)*w,1.19+j*.074,Math.sin(a)*w+.05,.076,.107,.07,s.color,69,0,a,.66);}}
 if(k==='voidboss'||k==='phantom')for(const q of [-1,1])for(let j=0;j<4;j++)B(q*(.38+j*.13),1.47+j*.14,-.14,q*(.57+j*.14),1.74+j*.15,-.29,.073,s.color,75,0,.30);
 if(k==='poison'){for(const q of [-1,1]){E(q*.34,1.21,-.22,.18,.35,.19,0x548737,175,0,q*.28,.17);for(let j=0;j<5;j++)B(q*.32,1.01+j*.13,.36,q*(.46+j*.03),1.13+j*.13,.34,.033,0xa4e26b,35,0,.64);}}
 if(k==='bomb'){E(0,1.24,.30,.22,.30,.16,0xba6133,175,0,0,.48);for(let j=0;j<6;j++)B(0,1.23,.43,.30*Math.cos(j*1.047),1.23+.32*Math.sin(j*1.047),.35,.028,0xffca77,45,0,.84);}
 if(k==='curse'||k==='phantom'){for(const q of [-1,1])for(let j=0;j<5;j++)B(q*(.15+j*.062),1.76+j*.07,-.11,q*(.26+j*.084),2.01+j*.13,-.16,.043,k==='curse'?0xb787ed:0x75c6e0,52,0,.47);}
 if(k==='mage'||k==='summon'||k==='ancient'||k==='reaper'){for(const q of [-1,1]){B(q*.13,2.20,-.09,q*.39,1.36,-.31,k==='reaper'?.17:.103,k==='ancient'?0x42685d:0x555177,150,0,.12);B(q*.28,1.51,.09,q*.37,.30,.18,.049,k==='ancient'?0x9be3bd:k==='reaper'?0x9875b6:0x809fb8,100,0,.37);}E(0,2.13,-.15,.31,.25,.19,0x4b4a61,140);}
 if(k==='titan'){for(const q of [-1,1]){E(q*1.18,.92,.17,.29,.34,.27,0x929eaa,180,q<0?3:4);for(let j=0;j<4;j++)B(q*(.73+j*.13),1.63,.13,q*(.77+j*.16),1.94+j*.03,.08,.055,bone,55,q<0?3:4,.09);}}
 if(k==='voidboss'){for(const q of [-1,1]){for(let j=0;j<4;j++){B(q*(.35+j*.10),1.30+j*.08,-.25,q*(.75+j*.17),.80+j*.23,-.40,.067,0x9a65e0,96,0,.42);E(q*(.14+j*.08),1.17+j*.11,.34,.035,.095,.045,0xdc9eff,32,0,q*.55,.8);}}}
 return f.points.map(o=>({...o,x:o.x*factor,y:o.y*factor+hover,z:o.z*factor,size:o.size*Math.sqrt(factor)*.96}));
}
export function weaponModel(id:number){const w=weapons[id],f=new Form();const short=[0,18,19].includes(id);const thick=[5,6,12,13,17].includes(id);const len=short?.44:[4,7,15].includes(id)?1.12:.76;const edge=w.color;const make=(side:number)=>{const x=.49*side,y=1.275;const a=thick?.145:.09;
 f.e(x,y,.63,a,.103,len*.43,0x607787,155,5).bar(x,y-.08,.54,x,y-.23,.48,.052,0x64717a,45,5).bar(x,y+.018,.63,x,y+.018,.63+len,.044,0xaebdcc,115,5).e(x,y+.02,.63+len,a*.77,.064,.067,edge,48,5,0,.85);
 for(let j=0;j<3+id%4;j++)f.e(x,y+.077,.63+j*len*.19,a*.8,.024,.025,edge,14,5,0,.45);
 if(!short)f.e(x,y-.032,.36,.098,.08,.23,0x7e8995,96,5);if([2,6,12].includes(id))for(let j=0;j<(id===6?5:2);j++){const p=j*2*Math.PI/(id===6?5:2);f.bar(x+Math.cos(p)*.09,y+Math.sin(p)*.09,.74,x+Math.cos(p)*.09,y+Math.sin(p)*.09,.67+len,.031,edge,48,5,.14);}
 if([8,10,11,14,15,16,17,19].includes(id))for(let j=0;j<4;j++)f.e(x+Math.sin(j*1.57)*.11,y+Math.cos(j*1.57)*.11,.86,.055,.058,.11,edge,45,5,0,.54);};make(1);if(id===18)make(-1);return f.points;}
