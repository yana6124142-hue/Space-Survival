import * as T from 'three';
import {captureHeader,InkId} from '../InkCapture';
import {makeTufts,tuftSpan} from './Botany';

const vertex=/* glsl */ `
 attribute vec3 root;
 attribute vec4 blade;
 uniform vec2 stagePixels;
 uniform vec2 lantern;
 uniform float radius;
 uniform float breeze;
 varying vec2 brush;
 varying float seed;
 varying float strength;
 varying float spill;
 varying float relevance;
 void main(){
  float tip=position.y;
  vec4 base=modelViewMatrix*vec4(root,1.);
  float distanceToEye=-base.z;
  if(distanceToEye>68.||distanceToEye<.2){gl_Position=vec4(2.,2.,2.,1.);return;}
  float bend=sin(root.x*.31+root.z*.47+breeze*.63)*.029;
  float twist=sin(root.z*.18+root.x*.21)*.063;
  vec3 crown=root+vec3(blade.y+bend+twist,blade.x,blade.y*.27-bend);
  vec4 rise=modelViewMatrix*vec4(crown,1.);
  vec4 a=projectionMatrix*base,b=projectionMatrix*rise;
  vec2 axis=(b.xy/max(.001,b.w)-a.xy/max(.001,a.w))*stagePixels;
  vec2 across=normalize(vec2(-axis.y,axis.x)+vec2(.0001));
  vec4 p=mix(a,b,tip);
  // Width is bounded in intermediate framebuffer pixels: the stroke remains
  // legible without becoming a subpixel flash at a distant camera zoom.
  float width=max(1.40,projectionMatrix[1][1]*stagePixels.y*.024/max(1.,distanceToEye));
  p.xy+=across*position.x*width*p.w/stagePixels;
  gl_Position=p;
  relevance=(1.-smoothstep(34.,68.,distanceToEye))*smoothstep(1.24,3.5,length(axis));
  strength=blade.w;
  seed=blade.z;
  brush=vec2(position.x,tip);
  float lampDistance=length(root.xz-lantern);
  spill=exp(-lampDistance*lampDistance/max(1.,radius*radius*.145));
 }
`;

const fragment=/* glsl */ `${captureHeader}
 varying vec2 brush;
 varying float seed;
 varying float strength;
 varying float spill;
 varying float relevance;
 void main(){
  float taper=mix(.94,.33,smoothstep(.37,1.,brush.y));
  float curve=sin(brush.y*3.3)*.18*(seed-.38);
  float stem=(1.-smoothstep(taper-.29,taper,abs(brush.x-curve)))*smoothstep(.01,.18,brush.y);
  // A few separated tips read as punctuation, without noisy glitter.
  if(seed>.88)stem*=1.-smoothstep(.57,.64,brush.y)*(1.-smoothstep(.74,.78,brush.y));
  float alpha=stem*relevance;
  if(alpha<.075||relevance<.06)discard;
  vec3 high=mix(vec3(.31,.56,.42),vec3(.38,.63,.52),seed);
  if(seed>.95)high=mix(high,vec3(.56,.76,.68),smoothstep(.73,1.,brush.y));
  vec3 dyed=mix(vec3(.066,.123,.126),high,smoothstep(.10,.93,brush.y)*strength);
  dyed=mix(dyed,vec3(.76,.65,.32)*(.3+.7*brush.y),spill*.62);
  // This pass writes display ink directly. RGB is not an albedo sample for
  // the cell classifier; the vegetation tag routes it around that classifier.
  asciiSurface=surfaceData(vec3(0.,1.,0.),${InkId.grass}.);
  gl_FragColor=vec4(dyed,alpha);
 }
`;

const positions=new Float32Array([-1,0,0,1,0,0,-1,1,0,1,1,0]);
const indices=new Uint16Array([0,1,2,2,1,3]);

/** Render-only, independently streamed scenery. Neither Run nor collision
 * queries this class. Chunk batches contain attributes, not blade objects. */
export class GrassInk{
 private readonly group=new T.Group();
 private readonly batches=new Map<string,T.Mesh<T.InstancedBufferGeometry>>();
 private readonly uniforms={stagePixels:{value:new T.Vector2(1,1)},lantern:{value:new T.Vector2()},radius:{value:7},breeze:{value:0}};
 private readonly material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:this.uniforms,side:T.DoubleSide,toneMapped:false});
 private origin='';

 constructor(scene:T.Scene){
  this.group.name='world-anchored ASCII grass';
  this.group.visible=false;
  scene.add(this.group);
 }

 private patch(x:number,z:number){
  const {place,shape}=makeTufts(x,z);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setIndex(new T.BufferAttribute(indices,1));
  geometry.setAttribute('root',new T.InstancedBufferAttribute(place,3));
  geometry.setAttribute('blade',new T.InstancedBufferAttribute(shape,4));
  geometry.instanceCount=place.length/3;
  geometry.boundingSphere=new T.Sphere(new T.Vector3((x+.5)*tuftSpan,0,(z+.5)*tuftSpan),tuftSpan*.79+3);
  const mesh=new T.Mesh(geometry,this.material);
  // Three's frustum test uses the explicit world-space sphere for this batch.
  mesh.layers.set(1);
  this.group.add(mesh);
  return mesh;
 }

 update(x:number,z:number,time:number,reach:number,w:number,h:number,wide:boolean){
  this.group.visible=true;
  this.uniforms.lantern.value.set(x,z);
  this.uniforms.radius.value=reach;
  this.uniforms.breeze.value=time;
  this.uniforms.stagePixels.value.set(w,h);
  const i=Math.floor(x/tuftSpan),j=Math.floor(z/tuftSpan),reachX=wide?4:3;
  const key=`${i},${j},${reachX}`;
  if(key===this.origin)return;
  this.origin=key;
  const keep=new Set<string>();
  for(let cz=j-5;cz<=j+2;cz++)for(let cx=i-reachX;cx<=i+reachX;cx++){
   const id=`${cx},${cz}`;
   keep.add(id);
   if(!this.batches.has(id))this.batches.set(id,this.patch(cx,cz));
  }
  for(const [id,mesh] of this.batches){
   if(keep.has(id))continue;
   this.group.remove(mesh);mesh.geometry.dispose();this.batches.delete(id);
  }
 }

 hide(){this.group.visible=false;}
 dispose(){
  this.group.removeFromParent();
  for(const node of this.batches.values())node.geometry.dispose();
  this.batches.clear();
  this.material.dispose();
 }
}
