import * as T from 'three';
import {buildInkAtlas} from './InkAtlas';
import {isNightInk,type InkPreferences} from './InkCapture';
import type {Point} from './Systems';
import {quad} from './ink/SharedGLSL';
import {worldShader} from './ink/WorldPass';
import {detailShader,silhouetteShader} from './ink/DetailPass';
import {outputShader} from './ink/OutputPass';
import {glowShader} from './ink/GlowPass';
import {addressAt,inkLayout,type InkFrameLayout} from './ink/Grid';

function target(depth=false,count=1){
 const t=new T.WebGLRenderTarget(1,1,{depthBuffer:depth,stencilBuffer:false,magFilter:T.NearestFilter,minFilter:T.NearestFilter,count});
 if(depth)t.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
 return t;
}
const modes={final:0,depth:1,normal:2,edges:3,material:4,silhouette:5,emission:6};

/** World MRT (radiance + normal/material + depth), isolated actors/effects,
 * two tiny cell-classification targets, then a native-resolution atlas blit. */
export class AsciiPipeline{
 readonly capture={value:0};
 private world=target(true,2);private details=target(true,2);private low=target(false,3);private fine=target(false,2);private glow=target();private mask=target();
 private font=buildInkAtlas();private scene=new T.Scene();private camera=new T.Camera();
 private geometry=new T.PlaneGeometry(2,2);private quad:T.Mesh;
 private clearColor=new T.Color();private size=new T.Vector2();private inverse=new T.Matrix4();private lamp=new T.Vector2();
 private outlineUV=new T.Vector2();private worldCell=new T.Vector2();private detailCell=new T.Vector2();private worldOffset=new T.Vector2();private detailOffset=new T.Vector2();
 private data={sceneDepth:{value:this.world.depthTexture},sceneColor:{value:this.world.texture},sceneMeta:{value:this.world.textures[1]},
  resolution:{value:this.size}, inverseVP:{value:this.inverse},lamp:{value:this.lamp},lampRadius:{value:7},exposure:{value:1.2},
  nearPlane:{value:.1},farPlane:{value:140},contrast:{value:1},threshold:{value:.35},debugMode:{value:0},renderGlow:{value:false},colorInk:{value:true},nightInk:{value:true},inkTime:{value:0}};
 private lowMat=this.material(worldShader,{...this.data,cell:{value:this.worldCell},offset:{value:this.worldOffset}});
 private fineMat=this.material(detailShader,{...this.data,cell:{value:this.detailCell},offset:{value:this.detailOffset},detailColor:{value:this.details.texture},detailDepth:{value:this.details.depthTexture},detailMeta:{value:this.details.textures[1]}});
 private glowMat=this.material(glowShader,{...this.data,cell:{value:this.detailCell},offset:{value:this.detailOffset},sources:{value:this.fine.textures[1]}});
 private maskMat=this.material(silhouetteShader,{...this.data,detailDepth:{value:this.details.depthTexture},detailMeta:{value:this.details.textures[1]},detailColor:{value:this.details.texture},outlineUV:{value:this.outlineUV}});
 private finalMat=this.material(outputShader,{...this.data,silhouette:{value:this.mask.texture},detailRadiance:{value:this.details.texture},glow:{value:this.glow.texture},worldCell:{value:this.worldCell},detailCell:{value:this.detailCell},worldOffset:{value:this.worldOffset},detailOffset:{value:this.detailOffset},
  worldCells:{value:this.low.texture},worldPaper:{value:this.low.textures[1]},worldMix:{value:this.low.textures[2]},detailCells:{value:this.fine.texture},fontAtlas:{value:this.font}});
 private all=[this.lowMat,this.fineMat,this.glowMat,this.maskMat,this.finalMat];
 lastMode=0;
 frame:InkFrameLayout|null=null;
 constructor(private renderer:T.WebGLRenderer){this.quad=new T.Mesh(this.geometry,this.finalMat);this.quad.frustumCulled=false;this.scene.add(this.quad);}
 private material(fragmentShader:string,uniforms:Record<string,T.IUniform>){return new T.ShaderMaterial({vertexShader:quad,fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped:false});}
 private pass(target:T.WebGLRenderTarget|null,material:T.ShaderMaterial){this.quad.material=material;this.renderer.setRenderTarget(target);this.renderer.render(this.scene,this.camera);}
 draw(scene:T.Scene,camera:T.PerspectiveCamera,player:Point,settings:InkPreferences,scale:number,fx:readonly T.Material[],detailRatio?:number,hasEmitters=true,inkTime=0){
  const device=this.renderer.getDrawingBufferSize(this.size),w=device.x,h=device.y;
  if(w<2||h<2)return;
  const dpr=this.renderer.getPixelRatio();
  const layout=this.frame=inkLayout([w,h],dpr,settings.cell);
  this.worldCell.set(...layout.world.cell);this.detailCell.set(...layout.detail.cell);
  this.worldOffset.set(...layout.world.offset);this.detailOffset.set(...layout.detail.offset);
  this.world.setSize(Math.max(2,Math.round(w*scale)),Math.max(2,Math.round(h*scale)));
  const dScale=detailRatio??Math.max(.69,scale);
  this.details.setSize(Math.max(2,Math.round(w*dScale)),Math.max(2,Math.round(h*dScale)));
  this.mask.setSize(this.details.width,this.details.height);
  this.outlineUV.set(2*dpr/w,2*dpr/h);
  this.low.setSize(...layout.world.size);
  this.fine.setSize(...layout.detail.size);
  this.inverse.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
  this.lamp.set(player.x,player.z);
  this.data.nearPlane.value=camera.near;this.data.farPlane.value=camera.far;
  this.data.exposure.value=this.renderer.toneMappingExposure;this.data.lampRadius.value=settings.light;
  this.data.nightInk.value=isNightInk(settings);this.data.inkTime.value=inkTime;
  this.data.colorInk.value=settings.color!==false;this.data.contrast.value=settings.contrast;this.data.threshold.value=settings.edge;this.data.debugMode.value=this.lastMode=modes[settings.mode];
  const withDetail=this.lastMode===0||this.lastMode>=5;
  const withGlow=this.data.renderGlow.value=withDetail&&(hasEmitters||this.lastMode===6);
  if(withGlow)this.glow.setSize(...layout.detail.size);
  const layers=camera.layers.mask,background=scene.background;const shadows=this.renderer.shadowMap;
  const shadowAuto=shadows.autoUpdate,shadowDirty=shadows.needsUpdate;
  const renderer=this.renderer,oldColor=renderer.getClearColor(this.clearColor),oldAlpha=renderer.getClearAlpha();
  const oldDepth=fx.map(m=>m.depthWrite);
  this.capture.value=1;
  try{
   camera.layers.set(0);renderer.setRenderTarget(this.world);renderer.render(scene,camera);
   // Scene background must not populate the character mask. FX depth writes
   // are scoped to this pass so the old renderer remains unchanged.
   if(withDetail){
    for(const material of fx)material.depthWrite=true;
    scene.background=null;camera.layers.set(1);shadows.autoUpdate=false;shadows.needsUpdate=false;
    renderer.setClearColor(0x000000,0);renderer.setRenderTarget(this.details);renderer.render(scene,camera);
   }
   this.pass(this.low,this.lowMat);
   if(withDetail){this.pass(this.fine,this.fineMat);if(withGlow)this.pass(this.glow,this.glowMat);this.pass(this.mask,this.maskMat);}
   this.pass(null,this.finalMat);
  }finally{
   this.capture.value=0;camera.layers.mask=layers;scene.background=background;
   shadows.autoUpdate=shadowAuto;shadows.needsUpdate=shadowDirty;
   renderer.setClearColor(oldColor,oldAlpha);renderer.setRenderTarget(null);
   fx.forEach((m,i)=>{m.depthWrite=oldDepth[i];});
  }
 }
 /** A synchronous readback, intentionally reserved for a click in the lab. */
 probe(u:number,v:number){
  const indices=this.frame&&addressAt(this.frame,u,v);
  if(!indices)return null;
  const read=(target:T.WebGLRenderTarget,x:number,y:number,attachment=0)=>{
   const bytes=new Uint8Array(4);
   this.renderer.readRenderTargetPixels(target,x,y,1,1,bytes,0,attachment);
   return [...bytes];
  };
  const detailed=this.lastMode===0||this.lastMode>=5;
  const mask=indices.pixel.map((p,i)=>Math.floor((p+.5)*(i===0?this.mask.width:this.mask.height)/this.frame!.native[i])) as [number,number];
  return {
   ...indices,
   ink:read(this.low,...indices.world),paper:read(this.low,...indices.world,1),strokeMix:read(this.low,...indices.world,2),
   detail:detailed?read(this.fine,...indices.detail):null,
   mask:detailed?read(this.mask,...mask):null,
   halo:this.data.renderGlow.value?read(this.glow,...indices.detail):null,
  };
 }
 dispose(){for(const t of [this.world,this.details,this.low,this.fine,this.glow,this.mask])t.dispose();for(const m of this.all)m.dispose();this.font.dispose();this.geometry.dispose();}
}
