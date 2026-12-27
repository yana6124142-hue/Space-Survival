import * as T from 'three';
import {isNightInk} from '../game/InkCapture';
import {AsciiPipeline} from '../game/AsciiPipeline';
import {snapshotOf,statsOf,type PixelStats} from './FrameDiff';
import {inkFor,sceneFor,viewportFor,fps,type LabSettings} from './Presets';
import {SceneSet} from './SceneSet';

export type Probe=NonNullable<ReturnType<AsciiPipeline['probe']>>;
export type FrameSnapshot={
 readonly settings:LabSettings;
 readonly image:ImageData;
 readonly stats:PixelStats;
};
export type FrameInfo={
 readonly width:number;
 readonly height:number;
 readonly pixelRatio:number;
 readonly calls:number;
 readonly triangles:number;
 readonly points:number;
 readonly inkGrid:AsciiPipeline['frame'];
};

export class SceneRenderer{
 readonly canvas:HTMLCanvasElement;
 private readonly renderer:T.WebGLRenderer;
 private readonly pipeline:AsciiPipeline;
 private readonly camera=new T.PerspectiveCamera(44,1,.12,105);
 private readonly target=new T.Vector3();
 private readonly eye=new T.Vector3();
 private readonly yAxis=new T.Vector3(0,1,0);
 private scene?:SceneSet;
 private last?:LabSettings;
 private dimensions='';
 private lost=false;
 private gone=false;

 constructor(host:HTMLElement,notify:(error:string|null)=>void){
  this.renderer=new T.WebGLRenderer({antialias:false,alpha:false,preserveDrawingBuffer:true});
  this.renderer.outputColorSpace=T.SRGBColorSpace;
  this.renderer.toneMapping=T.ACESFilmicToneMapping;
  this.renderer.toneMappingExposure=1.23;
  this.renderer.info.autoReset=false;
  this.pipeline=new AsciiPipeline(this.renderer);
  this.canvas=this.renderer.domElement;
  this.canvas.setAttribute('aria-label','Трёхмерная проверочная сцена ASCII');
  this.canvas.className='lab-gl';
  this.canvas.addEventListener('webglcontextlost',this.lose);
  this.canvas.addEventListener('webglcontextrestored',this.restore);
  this.notify=notify;
  host.append(this.canvas);
 }

 private readonly notify:(error:string|null)=>void;
 private readonly lose=(event:Event)=>{
  event.preventDefault();
  this.lost=true;
  this.notify('Браузер потерял WebGL-контекст. Остановите другие 3D-вкладки или перезагрузите страницу.');
 };
 private readonly restore=()=>{
  this.lost=false;
  if(this.last)this.render(this.last);
  this.notify(null);
 };

 render(settings:LabSettings):FrameInfo|null{
  if(this.gone||this.lost)return null;
  const preset=sceneFor(settings.scene);
  if(this.scene?.preset!==preset){
   this.scene?.dispose();
   this.scene=new SceneSet(preset,this.pipeline.capture);
   this.renderer.renderLists.dispose();
  }
  const {width,height,dpr}=viewportFor(settings.viewport);
  if(this.dimensions!==settings.viewport){
   this.renderer.setPixelRatio(dpr);
   this.renderer.setSize(width,height,false);
   this.dimensions=settings.viewport;
  }
  this.target.set(...preset.target);
  this.eye.set(...preset.eye).sub(this.target).applyAxisAngle(this.yAxis,settings.yaw*Math.PI/180);
  this.eye.multiplyScalar(1/settings.zoom).add(this.target);
  this.camera.position.copy(this.eye);
  this.camera.aspect=width/height;
  this.camera.fov=preset.fov;
  this.camera.lookAt(this.target);
  this.camera.updateProjectionMatrix();
  this.camera.updateMatrixWorld(true);
  const ink=inkFor(settings);
  const backingW=this.canvas.width,backingH=this.canvas.height;
  const detailScale=ink.enabled?Math.min(.91,1.6/dpr):1;
  this.scene.botany(isNightInk(ink),ink.light,backingW*detailScale,backingH*detailScale,settings.frame);
  this.scene.update(settings.frame,backingH*detailScale);
  this.renderer.info.reset();
  if(ink.enabled){
   const [x,z]=preset.origin??[0,1];
   this.pipeline.draw(this.scene.scene,this.camera,{x,z},ink,Math.min(1,1.45/dpr),this.scene.fx,detailScale,undefined,settings.frame/fps);
  }else{
   this.camera.layers.enableAll();
   this.renderer.setRenderTarget(null);
   this.renderer.render(this.scene.scene,this.camera);
   this.camera.layers.set(0);
  }
  const {calls,triangles,points}=this.renderer.info.render;
  this.last={...settings};
  return {width:backingW,height:backingH,pixelRatio:dpr,calls,triangles,points,inkGrid:ink.enabled?this.pipeline.frame:null};
 }

 snapshot():FrameSnapshot|null{
  if(this.gone||this.lost||!this.last)return null;
  const image=snapshotOf(this.canvas);
  return {settings:{...this.last},image,stats:statsOf(image)};
 }

 probe(u:number,v:number):Probe|null{
  if(this.gone||this.lost||!this.last||this.last.view==='legacy')return null;
  return this.pipeline.probe(u,v);
 }

 dispose(){
  if(this.gone)return;
  this.gone=true;
  this.canvas.removeEventListener('webglcontextlost',this.lose);
  this.canvas.removeEventListener('webglcontextrestored',this.restore);
  this.scene?.dispose();
  this.pipeline.dispose();
  this.renderer.dispose();
  this.canvas.remove();
 }
}
