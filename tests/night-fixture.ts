import * as T from 'three';
import {AsciiPipeline} from '../src/game/AsciiPipeline';
import {inkDefaults,InkId} from '../src/game/InkCapture';
import {GrassInk} from '../src/game/ink/GrassInk';
import {inkTexture,worldInk} from '../src/game/WorldInk';

const width=448,height=320;
const renderer=new T.WebGLRenderer({antialias:false});
renderer.setPixelRatio(1);
renderer.setSize(width,height);
document.body.append(renderer.domElement);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,width/height,.12,95);
scene.background=new T.Color(0x121621);
camera.position.set(-1.5,6.1,16.5);
camera.lookAt(-1.5,0,6);
camera.updateMatrixWorld(true);
const pipeline=new AsciiPipeline(renderer);
const grass=new GrassInk(scene);
const atlas=inkTexture();
const backing=new T.Mesh(new T.BoxGeometry(105,.32,105),worldInk(new T.MeshBasicMaterial({color:0x524e49}),atlas,'surface',pipeline.capture));
backing.position.set(0,-1.66,0);
scene.add(backing);
const cover=new T.Mesh(new T.BoxGeometry(20,16,.6),worldInk(new T.MeshBasicMaterial({color:0x735e4c}),atlas,'surface',pipeline.capture));
cover.position.copy(camera.position).add(camera.getWorldDirection(new T.Vector3()).multiplyScalar(2.7));
cover.quaternion.copy(camera.quaternion);
scene.add(cover);

type Pose='clear'|'clear-without-grass'|'blocked'|'blocked-without-grass';
function draw(pose:Pose,time:number){
 cover.visible=pose.startsWith('blocked');
 if(pose.endsWith('without-grass'))grass.hide();
 else grass.update(-2,8,time,7,width,height,true);
 pipeline.draw(scene,camera,{x:-2,z:8},inkDefaults,1,[],1,false,time);
 const gl=renderer.getContext();
 const pixels=new Uint8Array(width*height*4);
 gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 let visibleGrass=0;
 for(let y=.15;y<=.95;y+=.09)for(let x=.08;x<.94;x+=.065){
  if(pipeline.probe(x,y)?.mask?.[2]===InkId.grass)visibleGrass++;
 }
 return {pixels:Array.from(pixels),visibleGrass};
}
Object.assign(window,{drawNightFixture:draw});
