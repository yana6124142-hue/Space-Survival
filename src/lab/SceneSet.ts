import * as T from 'three';
import {AsciiVisuals,type Pose} from '../game/AsciiVisuals';
import {encodeTint,InkId,type CaptureSwitch} from '../game/InkCapture';
import {inkTexture,tagInkEffect,worldInk} from '../game/WorldInk';
import {Environment3D} from '../game/World';
import {fps,maxFrame,type LabScene,type Triplet} from './Presets';

const turn=Math.PI*2;
const clamp=T.MathUtils.clamp;
const ease=(t:number)=>{const x=clamp(t,0,1);return x*x*(3-2*x);};

type Subject = {
 readonly id:number;
 readonly position:Triplet;
 readonly angle:number;
 readonly scale?:number;
};

const at=(x:number,y:number,z:number):Triplet=>[x,y,z];

const cast:readonly Subject[]=[
 {id:-1,position:at(-.58,0,1.46),angle:.22},
 {id:0,position:at(-2.17,0,-.6),angle:2.21},
 {id:1,position:at(.93,0,.35),angle:-.73},
 {id:4,position:at(1.98,0,-2.2),angle:1.7},
 {id:15,position:at(-.35,0,-3.94),angle:2.73,scale:.82},
];

/** Isolated view fixtures. No Run, profile, input or save system is involved.
 * The river fixture reuses streaming world meshes; controlled fixtures use
 * actual meshes with shared capture materials and gameplay character models. */
export class SceneSet{
 readonly scene=new T.Scene();
 readonly fx:T.Material[]=[];
 private readonly group=new T.Group();
 private readonly texture=inkTexture();
 private readonly geometries=new Set<T.BufferGeometry>();
 private readonly materials=new Set<T.Material>();
 private readonly meshes:T.InstancedMesh[]=[];
 private readonly surface:T.MeshLambertMaterial;
 private readonly earth:T.MeshLambertMaterial;
 private readonly wet:T.MeshLambertMaterial;
 private readonly emissive:T.MeshBasicMaterial;
 private readonly telegraph:T.MeshBasicMaterial;
 private readonly shell=new T.BoxGeometry(1,1,1);
 private readonly orb=new T.OctahedronGeometry(1);
 private readonly solid=new T.Object3D();
 private readonly tint=new T.Color();
 private readonly lights:T.Light[]=[];
 private glyph?:AsciiVisuals;
 private world?:Environment3D;
 private coverBolt?:T.Mesh;
 private trail:T.Mesh[]=[];
 private debris:T.Mesh[]=[];
 private flash?:T.Mesh;
 private ring?:T.Mesh;

 constructor(readonly preset:LabScene,private readonly capture:CaptureSwitch){
  this.scene.background=new T.Color(0x172023);
  this.scene.fog=new T.FogExp2(0x293139,.016);
  this.scene.add(this.group);
  this.geometries.add(this.shell);
  this.geometries.add(this.orb);
  this.surface=worldInk(new T.MeshLambertMaterial(),this.texture,'surface',capture);
  this.earth=worldInk(new T.MeshLambertMaterial({color:0xb2a18a}),this.texture,'surface',capture);
  this.wet=worldInk(new T.MeshLambertMaterial(),this.texture,'surface',capture);
  this.emissive=worldInk(new T.MeshBasicMaterial({color:0xffdb92}),this.texture,'spark',capture,InkId.emissive);
  this.telegraph=new T.MeshBasicMaterial({color:0xe3654d,side:T.DoubleSide,transparent:true,opacity:.75,depthWrite:false});
  tagInkEffect(this.telegraph,capture);
  for(const material of [this.surface,this.earth,this.wet,this.emissive,this.telegraph])this.materials.add(material);
  this.fx.push(this.emissive,this.telegraph);

  const ambient=new T.HemisphereLight(0xe4e4f0,0x51423a,1.4);
  const sun=new T.DirectionalLight(0xffe1b6,2.5);
  const rim=new T.DirectionalLight(0xa0d9ff,.55);
  sun.position.set(-8,13,5);
  rim.position.set(8,3,-8);
  this.lights.push(ambient,sun,rim);
  for(const light of this.lights){light.layers.enable(1);this.scene.add(light);}
  if(preset.id==='river'){
   this.world=new Environment3D(this.scene,capture);
   this.world.update(...(preset.origin??[0,0]));
   return;
  }
  if(preset.id!=='tiers')this.glyph=new AsciiVisuals(this.scene,capture);
  this.platform();
  switch(preset.id){
   case 'cast': this.buildCast(); break;
   case 'cover': this.buildCover(); break;
   case 'flare': this.buildFlare(); break;
   case 'tiers': this.buildTiers(); break;
  }
 }

 private materialMesh(geometry:T.BufferGeometry,material:T.Material,tag:number,color:number,position:Triplet,size:Triplet,angle=0,fine=false){
  const mesh=new T.InstancedMesh(geometry,material,1);
  this.solid.position.set(...position);
  this.solid.rotation.set(0,angle,0);
  this.solid.scale.set(...size);
  this.solid.updateMatrix();
  mesh.setMatrixAt(0,this.solid.matrix);
  this.tint.setHex(color);
  this.tint.r=encodeTint(this.tint.r,tag);
  mesh.setColorAt(0,this.tint);
  if(fine)mesh.layers.set(1);
  this.group.add(mesh);
  this.meshes.push(mesh);
  return mesh;
 }

 private block(tag:number,color:number,position:Triplet,scale:Triplet,angle=0,fine=false){
  return this.materialMesh(this.shell,this.surface,tag,color,position,scale,angle,fine);
 }

 private lamp(geometry:T.BufferGeometry){
  const mesh=new T.Mesh(geometry,this.emissive);
  mesh.layers.set(1);
  this.group.add(mesh);
  return mesh;
 }

 private platform(){
  const geometry=new T.PlaneGeometry(52,48,24,24);
  geometry.rotateX(-Math.PI/2);
  const positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
   const distance=Math.hypot(positions.getX(i),positions.getZ(i));
   const outside=ease((distance-7)/9);
   const height=(Math.sin(positions.getX(i)*.38)+Math.cos(positions.getZ(i)*.55))*.17;
   positions.setY(i,-.055+outside*height);
  }
  geometry.computeVertexNormals();
  this.geometries.add(geometry);
  const mesh=new T.Mesh(geometry,this.earth);
  this.group.add(mesh);
 }

 private buildCast(){
  this.block(InkId.loot,0xf9ae42,at(1.45,.21,2.15),at(.55,.48,.38),-.28,true);
  this.block(InkId.stone,0x8b7b6d,at(-2.7,.35,-2.85),at(.47,.82,.68),.27);
  this.block(InkId.leaf,0x682328,at(3.3,.24,-.1),at(.39,.48,.72),.73);
 }

 private buildCover(){
  this.block(InkId.wall,0x888279,at(0,1.73,.12),at(3.65,3.55,.75));
  this.block(InkId.metal,0x9d9a83,at(0,3.46,.12),at(3.82,.15,.95));
  this.coverBolt=this.lamp(this.orb);
  this.coverBolt.scale.setScalar(.18);
 }

 private buildFlare(){
  this.block(InkId.wall,0x82786b,at(1.62,1.38,-.1),at(.79,2.82,.82),-.15);
  this.block(InkId.wall,0x625d53,at(-2.65,.79,-2.84),at(1.12,1.66,.80),.31);
  for(let i=0;i<5;i++)this.trail.push(this.lamp(i===0?this.orb:this.shell));
  for(let i=0;i<20;i++)this.debris.push(this.lamp(this.orb));
  this.flash=this.lamp(this.orb);
  const geometry=new T.RingGeometry(.94,1,48);
  geometry.rotateX(-Math.PI/2);
  this.geometries.add(geometry);
  const ring=new T.Mesh(geometry,this.telegraph);
  ring.layers.set(1);
  this.group.add(ring);
  this.ring=ring;
  ring.position.set(-.76,.06,-.88);
 }

 private buildTiers(){
  this.materialMesh(this.shell,this.wet,InkId.water,0x294951,at(-.95,.02,.19),at(2.65,.12,5.25),.07);
  this.block(InkId.stone,0xa8a399,at(-.82,.27,-3.08),at(3.16,.65,1.43),.08);
  this.block(InkId.stone,0xa6a091,at(1.44,.23,1.24),at(1.7,.52,3.65),-.19);
  this.block(InkId.wall,0xa8a394,at(1.04,.62,-.74),at(1.94,1.32,2.27),-.21);
  this.block(InkId.wall,0xab9d85,at(1.86,1.08,-2.21),at(1.59,2.24,1.57),-.32);
  this.block(InkId.metal,0x6e9caa,at(.10,1.54,-3.58),at(.43,3.15,.53),.26);
  for(let i=0;i<5;i++){
   this.block(InkId.wood,0x947d59,at(-1.35,.14,1.22+i*.30),at(3.18,.19,.24),.07);
  }
  this.block(InkId.leaf,0x792e35,at(-2.08,.4,-.31),at(.50,.91,.51),-.2);
 }

 private pose(subject:Subject,time:number,pulse=0){
  const [x,y,z]=subject.position;
  const pose:Pose={x,y,z,angle:subject.angle,step:time,action:pulse,hit:0,alpha:1,scale:subject.scale};
  if(subject.id<0){
   this.glyph?.player.push(pose);
   this.glyph?.weapons[0].push(pose);
  }else{
   this.glyph?.draw(subject.id,pose,0);
  }
 }

 private cover(fraction:number){
  const part=fraction<.55?0:1;
  const t=part===0?ease(fraction/.45):ease((fraction-.55)/.45);
  const x=part===0?T.MathUtils.lerp(-3.25,0,t):T.MathUtils.lerp(0,.32,t);
  const z=part===0?-1.65:T.MathUtils.lerp(-1.65,1.38,t);
  this.pose({id:1,position:at(x,0,z),angle:.74},fraction*turn);
  this.coverBolt?.position.set(x-.79,1.55,z);
 }

 private flare(fraction:number){
  this.pose({id:-1,position:at(-1.16,0,2.54),angle:.43},0,Math.sin(fraction*Math.PI)*.58);
  const shot=ease(fraction/.61);
  for(const [i,mesh] of this.trail.entries()){
   const delay=i*.065;
   const t=clamp(shot-delay,0,1);
   mesh.position.set(-1.35+t*3.32,1.47+t*.04,2.15-t*4.7);
   mesh.rotation.y=-.61;
   mesh.scale.set(i===0?.12:.051,i===0?.12:.06,i===0?.25:.28);
   mesh.visible=fraction>delay&&fraction<.76;
  }
  const fire=clamp((fraction-.49)/.45,0,1);
  const center=at(-.65,.86,-.75);
  if(this.flash){
   this.flash.visible=fire>0&&fire<1;
   this.flash.position.set(...center);
   this.flash.scale.setScalar(Math.sin(fire*Math.PI)*.49);
  }
  for(const [i,mesh] of this.debris.entries()){
   const direction=i*2.399963;
   const reach=fire*(.8+(i%5)*.3);
   mesh.visible=fire>.015&&fire<1;
   mesh.position.set(center[0]+Math.cos(direction)*reach,center[1]+Math.sin(fire*Math.PI)*(.55+(i%4)*.25),center[2]+Math.sin(direction)*reach);
   mesh.scale.setScalar((1-fire)*(.08+(i%5)*.018));
  }
  this.ring?.scale.setScalar(1.7+.25*Math.sin(fraction*turn));
 }

 botany(active:boolean,reach:number,width:number,height:number,frame:number){
  const [x,z]=this.preset.origin??[0,0];
  this.world?.captureWater(active);
  this.world?.drawBotany(active,x,z,frame/fps,reach,width,height);
 }

 update(frame:number,backingHeight:number){
  const time=frame/fps;
  const phase=frame/maxFrame;
  this.world?.animate(time);
  if(this.preset.id==='cast'){
   for(const [i,subject] of cast.entries())this.pose(subject,time*2.7+i*.38);
  }
  if(this.preset.id==='cover')this.cover(phase);
  if(this.preset.id==='flare')this.flare(phase);
  this.glyph?.flush(backingHeight*.98);
 }

 dispose(){
  this.glyph?.dispose();
  this.world?.dispose();
  for(const mesh of this.meshes)mesh.dispose();
  for(const material of this.materials)material.dispose();
  for(const geometry of this.geometries)geometry.dispose();
  this.texture.dispose();
  this.scene.clear();
 }
}
