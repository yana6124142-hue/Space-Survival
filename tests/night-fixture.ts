import * as T from 'three';
import {AsciiPipeline} from '../src/game/AsciiPipeline';
import {captureHeader,inkDefaults,InkId} from '../src/game/InkCapture';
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

// Equal-albedo, coplanar materials at a non-grid-aligned edge. No lighting
// tricks, grass or geometry steps can account for composited separation.
const swatches=new T.Scene();
const swatchCamera=new T.PerspectiveCamera(50,width/height,.12,95);
swatchCamera.position.z=12;
swatchCamera.updateMatrixWorld(true);
const viewHeight=24*Math.tan(25*Math.PI/180),unit=viewHeight/height;
const tags=[16+InkId.water,InkId.water,InkId.stone,InkId.wall,InkId.metal,InkId.wood,InkId.leaf];
const boundaries=[0,67,129,191,253,315,377,width];
for(let i=0;i<tags.length;i++){
 const material=new T.ShaderMaterial({vertexShader:`void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`${captureHeader}void main(){asciiSurface=surfaceData(vec3(0.,0.,1.),${tags[i]}.);gl_FragColor=vec4(vec3(.09),1.);}`});
 const swatch=new T.Mesh(new T.PlaneGeometry((boundaries[i+1]-boundaries[i])*unit,viewHeight*1.01),material);
 swatch.position.x=((boundaries[i+1]+boundaries[i]-width)/2)*unit;
 swatches.add(swatch);
}
function sampleSeams(cell:number){
 pipeline.draw(swatches,swatchCamera,{x:100,z:100},{...inkDefaults,cell},1,[],1,false,0);
 const gl=renderer.getContext();
 const pixels=new Uint8Array(width*height*4);
 gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 const average=(left:number,right:number)=>{
  const rgb=[0,0,0];
  for(let y=100;y<220;y++)for(let x=left;x<right;x++){
   for(let c=0;c<3;c++)rgb[c]+=pixels[(y*width+x)*4+c]/(120*(right-left));
  }
  return rgb;
 };
 return {papers:tags.map((_,i)=>average(boundaries[i]+12,boundaries[i+1]-12)),
  wetRim:average(67,68),wetInterior:average(71,76),dryEdge:average(66,67)};
}
Object.assign(window,{sampleNightSeams:sampleSeams});
