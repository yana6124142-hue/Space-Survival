import {GrassInk} from './ink/GrassInk';
import * as T from 'three';
import {hash,rng,clamp,Spatial,type Point} from './Systems';
import {inkTexture,worldInk} from './WorldInk';
import {bridgeX,riverZ,riverWidth,surface,terrainHeight,trackX} from './Landscape';
import {encodeTint,InkId,offCapture,type CaptureSwitch} from './InkCapture';
import {TidalWater} from './TidalWater';
import {rayBox,overlapsFootprint,type Box,type Point3} from './Colliders';
export const SIZE=42;const GRID=42;
export const biomes=[['Каменистые пустоши',0x534543,0xb68c65,[0,2,5,6]],['Чужой лес',0x2d4635,0x8ba873,[1,3,7,8]],['Заброшенная станция',0x444950,0xaa9469,[4,6,10]],['Древние руины',0x575041,0x9e8965,[0,4,9,13]],['Токсичное болото',0x3a4830,0xa6a05e,[7,8,11]],['Кристальные поля',0x344c46,0x79a6ab,[1,9,10]],['Заражённая зона',0x413350,0x957db3,[11,12,13,14]]] as const;
const AX=108;
function sample(x:number,z:number){return {i:Math.floor(x/AX),j:Math.floor(z/AX),u:x/AX-Math.floor(x/AX),v:z/AX-Math.floor(z/AX)};}
const smooth=(x:number)=>x*x*(3-2*x);
function region(i:number,j:number){if(!i&&!j)return 5;return Math.floor(hash(i,j,6)*biomes.length);}
export function biome(x:number,z:number){const {i,j,u,v}=sample(x+34,z+34);return region(i+(u>.5?1:0),j+(v>.5?1:0));}
export const height=terrainHeight;
const kinds=['rock','cliff','tree','shrub','fungus','crystal','ruin','beam','wreck','statue','column','altar','crate','reactor','alien','grass'] as const;
type Kind=typeof kinds[number];
export type Prop=Point&{id:string;y:number;radius:number;kind:Kind;hp:number;open:boolean;hazard:boolean;bonus:boolean;secret?:boolean;relay?:boolean;colliders?:Box[];reach?:number;};
export function site(i:number,j:number){const roll=hash(i,j,82);const secret=(i===1&&j===0)||roll>.94;const arena=!secret&&((i===0&&j===-1)||roll<.18);return secret||arena?{x:(i+.5)*SIZE,z:(j+.5)*SIZE,secret,arena,radius:secret?10:15}:undefined;}
type Piece={geo:number;x:number;y:number;z:number;sx:number;sy:number;sz:number;rot:number;color:number;solid:boolean;mat?:number;fine?:boolean};
type Chunk={group:T.Group;props:Prop[]};
const palette={rock:0x485464, green:0x487055,cyan:0x65d9e8,metal:0x63747e,dim:0x2b3545,purple:0x846eaa,amber:0x9b7249};
function bladeGeometry(){
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([
  -.10,-.5,-.09, .10,-.5,.09, .23,.08,.07, .0,.08,-.09, .37,.5,.17,
  -.08,-.5,.08, .08,-.5,-.08, .06,.07,-.17, -.12,.07,-.05, -.22,.40,-.19
 ],3));geo.setIndex([0,1,2,0,2,3,3,2,4,5,6,7,5,7,8,8,7,9,2,1,0,3,2,0,4,2,3,7,6,5,8,7,5,9,7,8]);geo.computeVertexNormals();return geo;
}
export class Environment3D{
 chunks=new Map<string,Chunk>(); solids=new Spatial<Prop>(5); props:Prop[]=[]; changed=new Map<string,{open:boolean;hp:number}>(); private key='';private reach=0; private scene:T.Scene;private matGround:T.MeshLambertMaterial;private propMat:T.MeshLambertMaterial;private scatterMat=new T.MeshLambertMaterial({vertexColors:true});
 private shapes=[new T.IcosahedronGeometry(1,1),new T.BoxGeometry(1,1,1),new T.CylinderGeometry(.75,1,1,7),new T.ConeGeometry(1,1,5),new T.OctahedronGeometry(1),new T.TorusGeometry(1,.12,5,10),bladeGeometry()];
 private grass?:GrassInk;
 private ink=inkTexture();private water:TidalWater;
 captureWater(enabled:boolean){this.water.material.depthWrite=enabled;}
 drawBotany(active:boolean,x:number,z:number,time:number,lamp:number,width:number,height:number){
  if(!active){this.grass?.hide();return;}
  this.grass??=new GrassInk(this.scene);
  this.grass.update(x,z,time,lamp,width,height,width/height>1.15);
 }
 animate(time:number){this.water.clock.value=time;}private colorA=new T.Color();private colorB=new T.Color();private dummy=new T.Object3D();private lights:T.PointLight[]=[];
 constructor(scene:T.Scene,private capture:CaptureSwitch=offCapture){this.scene=scene;this.water=new TidalWater(capture);this.matGround=new T.MeshLambertMaterial({vertexColors:true});this.propMat=new T.MeshLambertMaterial();
  worldInk(this.matGround,this.ink,'ground',capture);worldInk(this.propMat,this.ink,'surface',this.capture);worldInk(this.scatterMat,this.ink,'surface',this.capture);
  for(let i=0;i<1;i++){const light=new T.PointLight(0x65d9e8,17,15,2);light.layers.enable(1);this.lights.push(light);scene.add(light);}
 }
 reset(){this.changed.clear();for(const chunk of this.chunks.values())this.unload(chunk);this.chunks.clear();this.key='';this.props=[];this.solids.clear();}
 private unload(chunk:Chunk){chunk.group.traverse(obj=>{if(obj instanceof T.InstancedMesh){if(obj.material!==this.propMat)(obj.material as T.Material).dispose();obj.dispose();}else if(obj instanceof T.Mesh)obj.geometry.dispose();});this.scene.remove(chunk.group);}
 update(x:number,z:number){const i=Math.floor(x/SIZE),j=Math.floor(z/SIZE), key=`${i},${j}`;if(this.key===key)return;this.key=key;const wanted=new Set<string>();for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){const k=`${i+a},${j+b}`;wanted.add(k);if(!this.chunks.has(k))this.chunks.set(k,this.make(i+a,j+b));}for(const [k,c] of this.chunks){if(!wanted.has(k)){this.unload(c);this.chunks.delete(k);}}this.index();}
 private index(){
  this.props=[];this.solids.clear();this.reach=0;
  for(const c of this.chunks.values())for(const prop of c.props){
   this.props.push(prop);
   if(!prop.colliders?.length||prop.hp===0)continue;
   prop.reach??=Math.max(...prop.colliders.map(b=>Math.hypot(prop.x-b.x,prop.z-b.z)+Math.hypot(b.hx,b.hz)));
   this.reach=Math.max(this.reach,prop.reach);this.solids.add(prop);
  }
 }
 interact(p:Prop,opened:boolean,damage=0){p.open ||= opened;if(p.hp>0)p.hp=Math.max(0,p.hp-damage);this.changed.set(p.id,{hp:p.hp,open:p.open});if(p.hp===0||opened){const [i,j]=p.id.split(':')[0].split(',').map(Number);const k=`${i},${j}`,c=this.chunks.get(k);if(c){this.unload(c);this.chunks.set(k,this.make(i,j));this.index();}}}
 blocked(x:number,z:number,r:number){let found:Prop|undefined;this.solids.visit(x,z,r+Math.max(2,this.reach),o=>{if((x-o.x)**2+(z-o.z)**2>(r+(o.reach??o.radius+1))**2)return;if(o.colliders?.some(box=>box.y-box.hy<o.y+.7&&overlapsFootprint({x,z},box,Math.max(.02,r))))found=o;});return found;}
 /** Broad phase uses the same streamed, destructible bodies as movement. */
 cast(a:Point3,b:Point3,padding=0){
  let t=1,prop:Prop|undefined,hit=false;
  const dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz,length=Math.sqrt(l2);
  this.solids.visit((a.x+b.x)/2,(a.z+b.z)/2,length/2+Math.max(2,this.reach)+padding,o=>{
   const u=clamp(((o.x-a.x)*dx+(o.z-a.z)*dz)/Math.max(1e-8,l2),0,1);
   if((o.x-a.x-u*dx)**2+(o.z-a.z-u*dz)**2>((o.reach??o.radius+1)+padding)**2)return;
   for(const box of o.colliders??[]){const at=rayBox(a,b,box,padding);if(at!==undefined&&at<t){t=at;prop=o;hit=true;}}
  });
  const steps=Math.ceil(length/.75);
  for(let i=1;i<=steps&&i/steps<t;i++){const u=i/steps;if(a.y+(b.y-a.y)*u<height(a.x+(b.x-a.x)*u,a.z+(b.z-a.z)*u)+padding){t=u;prop=undefined;hit=true;break;}}
  return hit?{t,prop}:undefined;
 }
 private collider(p:Piece):Box{const f=p.geo===0||p.geo===4||p.geo===5?1:.5;return {x:p.x,y:p.y,z:p.z,hx:p.sx*(p.geo===1?.5:1),hy:p.sy*f,hz:p.sz*(p.geo===1?.5:1),rot:p.rot,cs:Math.cos(p.rot),sn:Math.sin(p.rot)};}
 move(p:Point,dx:number,dz:number,r:number){const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.max(.42,r)));let moved=false;for(let i=0;i<n;i++)moved=this.slide(p,dx/n,dz/n,r)||moved;return moved;}
 private slide(p:Point,dx:number,dz:number,r:number){if(!this.blocked(p.x+dx,p.z+dz,r)){p.x+=dx;p.z+=dz;return true;}let moved=false;if(Math.abs(dx)>.001&&!this.blocked(p.x+dx,p.z,r)){p.x+=dx;moved=true;}if(Math.abs(dz)>.001&&!this.blocked(p.x,p.z+dz,r)){p.z+=dz;moved=true;}return moved;}
 light(x:number,z:number){const near=this.props.filter(p=>p.kind==='crystal'||p.kind==='reactor').sort((a,b)=>(a.x-x)**2+(a.z-z)**2-(b.x-x)**2-(b.z-z)**2);this.lights.forEach((l,i)=>{const p=near[i];l.visible=!!p;if(p){l.position.set(p.x,p.y+2,p.z);l.color.setHex(p.relay?p.open?0x92e9c5:0xffb468:p.kind==='crystal'?0x65d9e8:0xa68ae3);}});}
 fade(x:number,z:number,camera:T.Camera,dt=1/60){const dx=camera.position.x-x,dz=camera.position.z-z,L=dx*dx+dz*dz;for(const c of this.chunks.values()){const child=c.group.children.find(o=>o.name==='occluders');if(child instanceof T.Group){for(const m of child.children){const p=m.userData.prop as Prop;const t=((p.x-x)*dx+(p.z-z)*dz)/Math.max(1,L);const d=Math.hypot(p.x-x-dx*t,p.z-z-dz*t);const hide=t>.015&&t<.70&&d<Math.max(p.radius,.8)&&t*(camera.position.y-p.y)<5;const alpha=T.MathUtils.lerp(m.userData.alpha??1,hide?.16:1,1-Math.exp(-Math.min(.13,dt)*13));m.userData.alpha=alpha;for(const mesh of m.children){if(!(mesh instanceof T.InstancedMesh))continue;if(alpha>.987){if(mesh.material!==this.propMat){(mesh.material as T.Material).dispose();mesh.material=this.propMat;}mesh.castShadow=true;}else{if(mesh.material===this.propMat){mesh.material=worldInk(this.propMat.clone(),this.ink,'surface',this.capture);mesh.material.transparent=true;mesh.material.depthWrite=false;}mesh.material.opacity=alpha;mesh.castShadow=alpha>.6;}}}}}}
 private make(i:number,j:number):Chunk{const group=new T.Group();const props:Prop[]=[];const owned=new T.Group();owned.name='occluders';group.add(owned);const geo=new T.PlaneGeometry(SIZE,SIZE,GRID,GRID);geo.rotateX(-Math.PI/2);geo.translate((i+.5)*SIZE,0,(j+.5)*SIZE);const at=geo.getAttribute('position');const colors=new Float32Array(at.count*3);
  for(let a=0;a<at.count;a++){const x=at.getX(a),z=at.getZ(a);at.setY(a,height(x,z));const {i:cx,j:cz,u,v}=sample(x+34,z+34);const u2=smooth(u),v2=smooth(v);this.colorA.setHex(biomes[region(cx,cz)][1]).lerp(this.colorB.setHex(biomes[region(cx+1,cz)][1]),u2);const r=this.colorA.r,g=this.colorA.g,b=this.colorA.b;this.colorA.setHex(biomes[region(cx,cz+1)][1]).lerp(this.colorB.setHex(biomes[region(cx+1,cz+1)][1]),u2);this.colorB.setRGB(r,g,b).lerp(this.colorA,v2).multiplyScalar(.66+hash(Math.floor(x),Math.floor(z),23)*.58);this.colorB.toArray(colors,a*3);}
  geo.setAttribute('color',new T.BufferAttribute(colors,3));geo.computeVertexNormals();const ground=new T.Mesh(geo,this.matGround);ground.receiveShadow=true;group.add(ground);const water=this.water.mesh(i,j,SIZE);if(water)group.add(water);
  const seed=(i*769+j*18307)|0;const pieces:Piece[]=[];const distribute:Record<number,Kind[]>={0:['rock','cliff','rock','column','crate','grass'],1:['tree','shrub','fungus','grass','tree','alien'],2:['beam','reactor','ruin','wreck','crate','rock'],3:['statue','column','altar','ruin','rock','grass'],4:['shrub','fungus','grass','alien','rock','reactor'],5:['crystal','rock','column','crystal','grass','wreck','crate'],6:['alien','fungus','statue','cliff','reactor','shrub']};
  const landmark=site(i,j);if(landmark){const c=landmark.secret?0x72aaa8:0xa68ae3;const y=height(landmark.x,landmark.z);for(let a=0;a<22;a++){if(a===5||a===6||a===16||a===17)continue;const angle=a*6.283/22,x=landmark.x+Math.cos(angle)*landmark.radius,z=landmark.z+Math.sin(angle)*landmark.radius;pieces.push({geo:landmark.secret?1:2,x,z,y:height(x,z)+.9,sx:landmark.secret?2.3:.7,sy:landmark.secret?2.2:1.9,sz:1,rot:-angle,color:c,solid:false});props.push({id:`${i},${j}:wall${a}`,x,z,y:height(x,z),radius:landmark.secret?.95:.54,kind:'column',open:false,hp:-1,hazard:false,bonus:false,colliders:[this.collider(pieces[pieces.length-1])]});}if(landmark.secret){const id=`${i},${j}:cache`;const p:Prop={id,x:landmark.x,z:landmark.z,y,radius:.8,kind:'crate',secret:true,hp:-1,open:false,hazard:false,bonus:false,...this.changed.get(id)};p.hp=p.open?0:1;props.push(p);pieces.push({geo:1,x:p.x,z:p.z,y:y+.6,sx:2.2,sy:p.open?.42:1.15,sz:1.48,rot:0,color:p.open?0x384a55:0xf5a03c,solid:false,mat:p.open?InkId.metal:InkId.loot,fine:!p.open});p.colliders=[this.collider(pieces[pieces.length-1])];}}
  const inChunk=(x:number,z:number)=>Math.floor(x/SIZE)===i&&Math.floor(z/SIZE)===j;
  // Deck and short guide-rails. Collision proxies omit the traverseable deck itself.
  const crossing=bridgeX(i*SIZE+SIZE/2);
  for(const b of [crossing-64,crossing,crossing+64]){
   const z0=riverZ(b),w=riverWidth(b);
   for(let n=-6;n<=6;n++){
    const z=z0+n*.53;if(!inChunk(b,z))continue;const y=Math.max(height(b,z),height(b-.83,z),height(b+.83,z));
    const deck:Piece={geo:1,x:b,z,y:y-.01,sx:3.06,sy:.12,sz:.51,rot:0,color:n%3?0x78817c:0x656b61,solid:false,mat:InkId.wood};
    pieces.push(deck);
    for(const dir of [-1,1]){
     const x=b+dir*1.60;
     pieces.push({...deck,x,y:y+.018,sx:.12,sy:.09,sz:.55,color:n===-6||n===6?0xffbd79:0x947b50});
     if(n>-6&&n<6&&Math.abs(n*.53)<w+.16){
      const rail:Piece={...deck,x,y:y+.50,sx:.13,sy:.18,sz:.55,color:0x756a55};pieces.push(rail);
      if(n%3===0)pieces.push({...rail,sy:.68,sz:.15,y:y+.28,color:0x727a72});
      props.push({id:`${i},${j}:rail${b}:${n}:${dir}`,x,z,y,radius:.35,kind:'beam',open:false,hp:-1,hazard:false,bonus:false,colliders:[this.collider(rail)]});
     }
    }
   }
  }
  // One accessible survey pylon in the opening ravine and deterministic relays farther out.
  const relay=i===0&&j===-1?{x:6.8,z:-14.3}:!landmark&&hash(i,j,124)>.71?{x:(i+.26)*SIZE,z:(j+.29)*SIZE}:undefined;
  if(relay&&surface(relay.x,relay.z)==='land'){
   const {x,z}=relay,y=height(x,z),id=`${i},${j}:survey`,open=this.changed.get(id)?.open??false,ink=open?0x92e9c5:0xffb468;
   const part=(geo:number,dx:number,h:number,dz:number,sx:number,sy:number,sz:number,color:number,rot=0):Piece=>({geo,x:x+dx,y:y+h,z:z+dz,sx,sy,sz,rot,color,solid:false,mat:InkId.metal});
   const base=part(2,0,.28,0,.98,.57,.98,0x364748),mast=part(1,0,1.6,0,.56,3.1,.61,0x6d7469);
   pieces.push(base,mast,part(1,0,2.5,0,2.15,.27,.43,0x84918a),{...part(5,0,3.22,0,.62,.64,.56,ink),fine:true},{...part(4,0,3.32,0,.24,.53,.24,ink),fine:true},{...part(1,0,1.35,.317,.22,.55,.07,ink),fine:true});
   for(const side of [-1,1])pieces.push(part(1,side*.84,2.21,0,.12,.55,.30,0x6b775f),part(1,side*.81,.96,.14,.28,1.8,.33,0x414d48),part(1,side*.82,1.42,.32,.16,.17,.09,ink));
   props.push({id,x,z,y,radius:1.05,hp:-1,kind:'reactor',open,hazard:false,bonus:true,relay:true,colliders:[this.collider(mast),this.collider(base)]});
  }
  if(j===-1&&(i===-1||i===0)){
   const sign=i===-1?-1:1;
   for(let n=0;n<5;n++){
    const x=sign*(9+n*1.38),z=-10.2-n*.86,y=height(x,z),h=n===0||n===4?3.35:1.9;
    const panel:Piece={geo:1,x,y:y+h*.5-.1,z,sx:1.78,sy:h,sz:.62,rot:sign*.56,color:n%2?0x53666a:0x64706d,solid:true,mat:InkId.wall};pieces.push(panel);
    pieces.push({...panel,y:y+h-.14,sy:.12,sz:.72,color:n===0?0xaddad1:0x8c8062});
    if(n===0){pieces.push({...panel,y:y+1.8,sy:.08,sx:1.9,sz:.69,color:0xf2ac64});}
    props.push({id:`${i},${j}:relay${n}`,x,z,y,radius:1.1,kind:'ruin',open:false,hp:-1,hazard:false,bonus:false,colliders:[this.collider(panel)]});
   }
  }
  for(let n=0;n<55;n++){const rand=rng(seed+n*433);let x=(i+rand())*SIZE,z=(j+rand())*SIZE;let b=biome(x,z);const list=distribute[b];let kind=list[Math.floor(rand()*list.length)];if(n===0)kind=kinds[Math.floor(rand()*kinds.length)];if(i===0&&j===0&&n===1){x=8;z=5;kind='crate';}if(n>4&&(surface(x,z)!=='land'||Math.abs(x-trackX(x,z))<1.76||relay&&Math.hypot(x-relay.x,z-relay.z)<3))continue;if((Math.hypot(x,z)<7||landmark&&Math.hypot(x-landmark.x,z-landmark.z)<landmark.radius+2)&&kind!=='grass')continue;const scale=.52+rand()*1.23;const p:Prop={id:`${i},${j}:${n}`,x,z,y:height(x,z),radius:0,kind,hp:kind==='crate'?28:kind==='crystal'?42:-1,open:false,hazard:b===4&&kind==='fungus',bonus:kind==='altar'||kind==='reactor'};const saved=this.changed.get(p.id);if(saved)Object.assign(p,saved);props.push(p);
   const form:Piece[]=[];const mat=kind==='tree'||kind==='shrub'||kind==='grass'||kind==='fungus'?InkId.leaf:kind==='ruin'||kind==='column'||kind==='statue'?InkId.wall:kind==='crate'||kind==='wreck'||kind==='beam'||kind==='reactor'?InkId.metal:InkId.stone;const rot=rand()*6.28;const add=(g:number,dx:number,y:number,dz:number,sx:number,sy:number,sz:number,color:number,angle=0)=>form.push({geo:g,x:x+(dx*Math.cos(rot)-dz*Math.sin(rot))*scale,z:z+(dx*Math.sin(rot)+dz*Math.cos(rot))*scale,y:p.y+y*scale,sx:sx*scale,sy:sy*scale,sz:sz*scale,color,rot:rot+angle,solid:false,mat:kind==='crate'&&!p.open?InkId.loot:kind==='tree'&&color===0x574e4e?InkId.wood:mat,fine:kind==='crate'&&!p.open});const P=palette;
   switch(kind){case 'rock':case 'cliff':{const q=kind==='cliff'?2.8:1;p.radius=scale*.9*q;for(let l=0;l<(kind==='cliff'?5:3);l++)add(0,(rand()-.5)*1.2*q,(.35+rand()*.34)*q,(rand()-.5)*q,(.45+rand()*.8)*q,(.33+rand()*.8)*q,(.50+rand()*.4)*q,l%2?P.rock:biomes[b][2],rand()*2);break;}
   case 'tree':case 'shrub':{const q=kind==='tree'?1:.38;p.radius=kind==='tree'?.43*scale:0;add(2,0,1.45*q,0,.23,3*q,.23,0x574e4e);for(let l=0;l<7;l++){const a=l*2.42,dx=Math.cos(a)*q,dz=Math.sin(a)*q,h=(1.7+l*.22)*q;add(0,dx,h,dz,.57+rand()*.11,.37+rand()*.13,.63,l%2?P.green:biomes[b][2]);if(l<5&&q===1)add(2,dx*.42,h-.25,dz*.42,.11,.67,.13,0x574e4e,a);}break;}
   case 'fungus':case 'grass':{for(let l=0;l<(kind==='grass'?6:4);l++){const dx=(rand()-.5)*1.7,dz=(rand()-.5)*1.7,H=.14+rand()*(kind==='grass'?.36:.68);add(kind==='grass'?3:2,dx,H*.4,dz,.046,H,.07,P.green,l);if(kind==='fungus')add(0,dx,H,dz,H*.51,.16,H*.51,p.hazard?0x758f42:P.purple);}break;}
   case 'crystal':{if(p.hp===0)break;p.radius=.59*scale;for(let l=0;l<4;l++)add(4,(rand()-.5)*1.2,.63+rand()*.43,(rand()-.5)*1.2,.27,.39+rand()*1.16,.27,l%2?0x36758e:0x6ba3c1);add(0,0,.09,0,.95,.32,.79,P.dim);break;}
   case 'wreck':{p.radius=1.9*scale;add(1,-.48,.28,0,2.7,.46,1.55,P.dim);add(2,-.65,.76,.01,1.15,1.04,.94,0x728180);add(1,-.77,1.31,.22,1.13,.20,.77,0x7f9d98);for(const q of [-1,1]){add(1,.56,.43,q*.83,2.66,.24,.54,0x697672,q*.18);add(1,.48,.63,q*.93,1.57,.13,.18,P.amber,q*.18);add(2,1.11,.39,q*1.03,.39,.67,.34,P.rock);}add(1,-1.63,.75,0,.18,.20,.67,0xd08e56);break;}
   case 'beam':{p.radius=1.24*scale;for(const q of [-1,1]){add(1,q*1.04,.85,0,.32,1.62,.50,P.rock);add(1,q*1.04,.17,0,.66,.32,.70,P.dim);}add(1,0,1.65,0,2.88,.28,.48,P.metal);add(1,-.65,1.83,.05,.56,.16,.26,P.amber);break;}
   case 'ruin':{p.radius=1.55*scale;add(1,0,.21,0,3.7,.36,1.95,P.dim);for(let l=0;l<4;l++){const h=1+rand()*1.81;add(1,(l-1.5)*.83,h*.47,.34,.72,h,.66,l%2?P.metal:P.rock,l*.06);add(1,(l-1.5)*.83,h*.89,.28,.75,.14,.70,0x8e8673,l*.06);}add(1,.59,.33,-.59,1.68,.46,.41,0x8c816a,.23);break;}

   case 'column':case 'statue':{p.radius=.65*scale;add(1,0,.21,0,1.31,.39,1.31,P.rock);add(2,0,1.5,0,.53,2.72,.53,P.metal);add(1,0,2.88,0,1.12,.29,1.12,P.rock);if(kind==='statue'){add(0,0,3.24,0,.55,.68,.44,P.metal);add(0,0,3.89,0,.26,.29,.25,P.rock);}break;}
   case 'crate':{if(p.hp===0)break;p.radius=.55*scale;add(1,0,.34,0,1.16,.58,.86,P.metal);add(1,0,p.open?.86:.69,p.open?-.34:0,1.26,.14,.97,P.dim);for(const a of [-.4,.4])add(1,a,.40,0,.09,.67,.91,P.amber);if(!p.open)add(1,0,.45,.445,.2,.125,.05,P.cyan);break;}
   case 'reactor':case 'altar':case 'alien':{p.radius=.65*scale;add(2,0,.25,0,1.4,.5,1.4,P.dim);for(let l=0;l<3;l++){const a=l*2.1;add(3,Math.cos(a)*.86,1.1,Math.sin(a)*.86,.31,2,.31,P.rock,a);}add(5,0,1.65,0,.70,.70,.70,kind==='altar'?P.amber:P.purple);add(4,0,1.65,0,.37,.62,.37,kind==='alien'?P.green:P.cyan);break;}}
   if(p.radius&&p.hp!==0)p.colliders=form.filter(f=>f.geo!==5 && (kind!=='tree'||f.color===0x574e4e)).map(f=>this.collider(f));
   if(p.radius>=1.5||kind==='tree'){const obj=this.batch(form);obj.userData.prop=p;if(form.some(part=>part.fine))obj.traverse(child=>child.layers.enable(1));owned.add(obj);}else pieces.push(...form);
  }
  // Ground cover follows broad patches instead of distributing blades uniformly.
  for(let n=0;n<158;n++){
   const rand=rng(seed+72043+n*1237),x=(i+rand())*SIZE,z=(j+rand())*SIZE,b=biome(x,z);
   const patch=Math.sin(x*.45+Math.cos(z*.27)*2)*.33+Math.sin(z*.70-x*.39)*.23;
   if(patch<((b===1||b===4)?-.25:b===2?.38:.04)||surface(x,z)!=='land'||Math.abs(x-trackX(x,z))<1.48)continue;
   const base=b===5?0x709c79:b===0?0x8a8058:0x729451;
   for(let k=0;k<5;k++){
    const px=x+(rand()-.5)*1.62,pz=z+(rand()-.5)*1.4,h=.22+rand()*.53;
    pieces.push({geo:6,x:px,z:pz,y:height(px,pz)+h*.41,sx:.19+rand()*.21,sy:h,sz:.18+rand()*.21,rot:rand()*6.28,color:k%4===0?biomes[b][2]:base,solid:false,mat:InkId.leaf});
   }
  }
  group.add(this.batch(pieces.filter(p=>p.sy>1.45&&!p.fine)));
  const important=pieces.filter(p=>p.sy>1.45&&p.fine);
  if(important.length){const mesh=this.batch(important);mesh.traverse(child=>child.layers.enable(1));group.add(mesh);}
  for(const fine of [false,true]){
   const scatter=pieces.filter(p=>p.sy<=1.45&&Boolean(p.fine)===fine);
   if(scatter.length){const mesh=this.mergeScatter(scatter);if(fine)mesh.layers.enable(1);mesh.receiveShadow=true;group.add(mesh);}
  }this.scene.add(group);return {group,props};
 }
 private mergeScatter(pieces:Piece[]){const positions:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[];const v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();let offset=0;for(const p of pieces){const shape=this.shapes[p.geo],a=shape.getAttribute('position'),b=shape.getAttribute('normal'),idx=shape.index;this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(0,p.rot,0);this.dummy.scale.set(p.sx,p.sy,p.sz);this.dummy.updateMatrix();nm.getNormalMatrix(this.dummy.matrix);const c=this.colorA.setHex(p.color);for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(this.dummy.matrix);n.fromBufferAttribute(b,i).applyNormalMatrix(nm);positions.push(v.x,v.y,v.z);normals.push(n.x,n.y,n.z);colors.push(encodeTint(c.r,p.mat??InkId.stone),c.g,c.b);}for(let i=0;i<(idx?.count??a.count);i++)indices.push(offset+(idx?.getX(i)??i));offset+=a.count;}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);return new T.Mesh(geo,this.scatterMat);}
 private batch(pieces:Piece[]){const root=new T.Group();for(let k=0;k<this.shapes.length;k++){const entries=pieces.filter(p=>p.geo===k);if(!entries.length)continue;const mesh=new T.InstancedMesh(this.shapes[k],this.propMat,entries.length);entries.forEach((p,id)=>{this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(0,p.rot,0);this.dummy.scale.set(p.sx,p.sy,p.sz);this.dummy.updateMatrix();mesh.setMatrixAt(id,this.dummy.matrix);const tint=this.colorA.setHex(p.color);tint.r=encodeTint(tint.r,p.mat??InkId.stone);mesh.setColorAt(id,tint);});mesh.computeBoundingSphere();mesh.castShadow=k!==5;mesh.receiveShadow=true;root.add(mesh);}return root;}
 dispose(){this.grass?.dispose();this.reset();this.shapes.forEach(s=>s.dispose());this.matGround.dispose();this.propMat.dispose();this.scatterMat.dispose();this.ink.dispose();this.water.material.dispose();this.lights.forEach(l=>this.scene.remove(l));}
}
