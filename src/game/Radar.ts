import {height,biome,biomes,SIZE} from './World';
import {bridgeX,riverZ,riverWidth,trackX} from './Landscape';
import {distance,clamp} from './Systems';
import type {Run} from './Run';

export function surveyTarget(run:Run){
 const p=run.player;let best=80,result:typeof run.world.props[number]|undefined;
 for(const prop of run.world.props){if(!prop.relay||prop.open)continue;const d=distance(prop,p);if(d<best){best=d;result=prop;}}
 return result;
}

export function drawRadar(canvas:HTMLCanvasElement,r:Run,zoom:number,expanded=false){
 const c=canvas.getContext('2d');if(!c)return;
 const {width:w,height:h}=canvas,p=r.player,res=expanded?7:6;
 const scale=(expanded?Math.min(w,h)/162:w/102)*zoom,ax=w*.5,az=h*.5;
 const x=(wx:number)=>ax+(wx-p.x)*scale,z=(wz:number)=>az+(wz-p.z)*scale;
 const minX=p.x-ax/scale,maxX=p.x+ax/scale,minZ=p.z-az/scale,maxZ=p.z+az/scale;
 c.fillStyle='#121f22';c.fillRect(0,0,w,h);
 for(let py=0;py<h;py+=res)for(let px=0;px<w;px+=res){
  const wx=minX+(px+res*.5)/scale,wz=minZ+(py+res*.5)/scale;
  const lit=clamp(.43+.065*height(wx,wz),.25,.63);
  c.globalAlpha=lit;c.fillStyle=`#${biomes[biome(wx,wz)][1].toString(16).padStart(6,'0')}`;c.fillRect(px,py,res,res);
 }
 c.globalAlpha=1;c.strokeStyle='#b2c9bc1d';c.lineWidth=1;
 c.beginPath();const grid=expanded?SIZE:14;
 for(let wx=Math.ceil(minX/grid)*grid;wx<maxX;wx+=grid){c.moveTo(x(wx),0);c.lineTo(x(wx),h);}
 for(let wz=Math.ceil(minZ/grid)*grid;wz<maxZ;wz+=grid){c.moveTo(0,z(wz));c.lineTo(w,z(wz));}c.stroke();
 for(let wx=Math.floor(minX);wx<=maxX;wx++){
  const wz=riverZ(wx),span=riverWidth(wx);c.fillStyle='#4b9da07a';c.fillRect(x(wx),z(wz-span),scale+.25,span*2*scale);
 }
 for(let route=bridgeX(minX);route<=maxX+3;route+=64){
  c.strokeStyle='#c9a475a0';c.setLineDash([3,3]);c.beginPath();
  for(let wz=Math.floor(minZ);wz<maxZ+1;wz+=1){const wx=trackX(route,wz);if(wz===Math.floor(minZ))c.moveTo(x(wx),z(wz));else c.lineTo(x(wx),z(wz));}c.stroke();c.setLineDash([]);
  c.fillStyle='#ffd4a2';c.fillRect(x(route-1.35),z(riverZ(route)-3),2.7*scale,6*scale);
 }
 const dot=(wx:number,wz:number,d:number,color:string)=>{c.fillStyle=color;c.fillRect(x(wx)-d/2,z(wz)-d/2,d,d);};
 const marker=(wx:number,wz:number,color:string,text?:string,edge=false)=>{
  let rx=x(wx),rz=z(wz);
  if(edge){const f=Math.min(1,(ax-11)/Math.max(1,Math.abs(rx-ax)),(az-11)/Math.max(1,Math.abs(rz-az)));rx=ax+(rx-ax)*f;rz=az+(rz-az)*f;}
  c.save();c.translate(rx,rz);c.rotate(Math.PI/4);c.fillStyle='#142528';c.fillRect(-4,-4,8,8);c.strokeStyle=color;c.lineWidth=1.5;c.strokeRect(-4,-4,8,8);c.restore();
  if(expanded&&text){c.fillStyle=color;c.font='600 12px monospace';c.fillText(text,rx+9,rz-7);}
 }
 for(const a of r.world.props){
  if(x(a.x)<-8||x(a.x)>w+8||z(a.z)<-8||z(a.z)>h+8||a.hp===0)continue;
  if(a.relay)marker(a.x,a.z,a.open?'#95dfbf':'#ffc188',a.open?'В СЕТИ':'РЕТРАНСЛЯТОР');
  else if(a.kind==='crate'&&!a.open&&(!a.secret||distance(a,p)<16))dot(a.x,a.z,expanded?4:3,a.secret?'#77d5ce':'#e2ba7d');
  else if(a.radius>.55)dot(a.x,a.z,Math.min(5,a.radius*(expanded?2.6:1.7)),'#83a29d83');
 }
 for(const e of r.enemies)if(e.hp>0){if(e.spec.boss)marker(e.x,e.z,'#ff8874',e.spec.name,true);else dot(e.x,e.z,e.elite?4:2,e.elite?'#ccb4ff':'#d57974');}
 if(r.encounter)marker(r.encounter.x,r.encounter.z,'#ffc188','СОБЫТИЕ',true);
 if(r.arena)marker(r.arena.x,r.arena.z,'#cfb1ff','АРЕНА',true);
 c.save();c.translate(ax,az);c.strokeStyle='#b4f3d569';c.beginPath();c.arc(0,0,expanded?13:9,0,Math.PI*2);c.stroke();c.rotate(-p.angle);c.fillStyle='#cef8df';c.beginPath();c.moveTo(0,7);c.lineTo(4,-4);c.lineTo(0,-2);c.lineTo(-4,-4);c.closePath();c.fill();c.restore();
 c.fillStyle='#c1d1bb';c.font=`${expanded?'12':'9'}px monospace`;c.textAlign='center';c.fillText('N',ax,13);c.textAlign='start';
}
