import {cameraZoom} from './CameraZoom';
import {AsciiPipeline} from './AsciiPipeline';
import {InkId,inkDefaults,isNightInk} from './InkCapture';
import * as T from 'three';
import {AsciiVisuals,type Pose} from './AsciiVisuals';
import {surveyTarget,drawRadar} from './Radar';
import {surface} from './Landscape';
import {Environment3D,height,biome,biomes} from './World';
import {Run} from './Run';
import {Controls} from './Controls';
import {clamp,distance,XP,type Settings} from './Systems';
import {weapons} from './Weapons';
import {mods} from './Enemies';
import {Checkpoint} from './Checkpoint';
import {rarityColors} from './Progression';
import {inkTexture,tagInkEffect,worldInk} from './WorldInk';
import {AudioEngine} from './Audio';
import {Meta,paintSuit,events as eventSpecs} from './Campaign';
import {stack} from './Enemies';
const reducedMotion=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
export type Mode='menu'|'play'|'pause'|'dead'|'choice'|'inventory'|'map';
export type Snapshot={time:number;life:number;maxLife:number;energy:number;xp:number;needed:number;level:number;ammo:number;mag:number;weapon:number;reload:number;kills:number;ore:number;note:string;near:string;zone:string;pulse:number;secondary:number;charge:number;fps?:number;surface?:'water'|'bridge'|'land';relay?:{distance:number;bearing:string};event?:string;boss?:{name:string;level:number;hp:number;max:number;phase:number;mods:string};};
const temp=new T.Object3D(), here=new T.Vector3(), projector=new T.Vector3(), clr=new T.Color(), view=new T.Vector3();
export class CameraRig{
 camera=new T.PerspectiveCamera(46,1,.09,132); ray=new T.Raycaster();private sight=new T.PerspectiveCamera(); private focus=new T.Vector3();private aimPlane=new T.Plane(new T.Vector3(0,1,0),0);
 setMenu(aspect:number){this.camera.zoom=1;const portrait=aspect<.75;this.camera.fov=portrait?50:35;this.camera.position.set(3,2.32,portrait?8:7.45);this.camera.lookAt(portrait?-.30:-2.63,portrait?.15:1.40,0);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();}
 follow(run:Run,dt:number,initial=false,zoom=1){
  const p=run.player;this.focus.lerp(view.set(p.x,p.y,p.z),initial?1:1-Math.exp(-dt*7));
  this.camera.fov=this.camera.aspect<.75?55:46;
  this.camera.position.set(this.focus.x,this.focus.y+19.5,this.focus.z+19.7);
  this.camera.lookAt(this.focus.x,this.focus.y,this.focus.z-.77);
  const next=initial?zoom:T.MathUtils.damp(this.camera.zoom,zoom,13,dt);
  this.camera.zoom=Math.abs(zoom-next)<.001?zoom:next;
  this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
  // Zooming out must not extend auto-fire off the reference viewport, and
  // zooming in must not trigger shots at enemies outside the visible frame.
  this.sight.aspect=this.camera.aspect;this.sight.fov=this.camera.fov;
  this.sight.zoom=Math.max(1,this.camera.zoom);
  this.sight.position.copy(this.camera.position);this.sight.quaternion.copy(this.camera.quaternion);
  this.sight.updateProjectionMatrix();this.sight.updateMatrixWorld();
 }
 contains(x:number,y:number,z:number){
  view.set(x,y,z).project(this.sight);
  return Math.abs(view.x)<.99&&Math.abs(view.y)<.98&&view.z<1;
 }
 aim(run:Run,input:Controls,sensitivity:number){if(!input.pointerReady)return;this.ray.setFromCamera(input.pointer,this.camera);this.aimPlane.constant=-run.player.y;const pos=this.ray.ray.intersectPlane(this.aimPlane,here);if(pos){run.aim.x=run.player.x+(pos.x-run.player.x)*sensitivity;run.aim.z=run.player.z+(pos.z-run.player.z)*sensitivity;}}
}
class RenderBatch{
 mesh:T.InstancedMesh;count=0;
 constructor(scene:T.Scene,geometry:T.BufferGeometry,cap:number,parameters:T.MeshBasicMaterialParameters={}){this.mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(parameters),cap);this.mesh.frustumCulled=false;this.mesh.count=0;scene.add(this.mesh);}
 put(x:number,y:number,z:number,sx:number,sy:number,sz:number, color:number,angle=0,rx=0){if(this.count>=this.mesh.instanceMatrix.count)return;temp.position.set(x,y,z);temp.rotation.set(rx,angle,0);temp.scale.set(sx,sy,sz);temp.updateMatrix();this.mesh.setMatrixAt(this.count,temp.matrix);this.mesh.setColorAt(this.count,clr.setHex(color));this.count++;}
 flush(){this.mesh.count=this.count;if(this.count){this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;}this.count=0;}
 dispose(){this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();this.mesh.dispose();}
}
export class Engine{
 audio=new AudioEngine(); profile=Meta.read(); private suitKey=''; private bossSignal=0; private discoveryDirty=0; private qualityTier=0;
 applyProfile(){
  const p=this.profile,gear=this.mode==='menu'?undefined:this.run?.progress.protection;
  const plate=gear?.armor.uid?rarityColors[gear.armor.tier]:undefined,relay=gear?.module.uid?rarityColors[gear.module.tier]:undefined;
  const k=`${p.suit}/${p.light}/${p.pack}/${plate}/${relay}`;
  if(k!==this.suitKey){this.suitKey=k;this.glyph.suit(this.scene,{...paintSuit(p),plate,relay});this.needsPaint=true;}
 }

 private recordDiscoveries(){const p=this.profile;let dirty=false;for(const k of this.run.discovery)if(!p.known.includes(k)){p.known.push(k);dirty=true;}if(dirty)Meta.write(p);}
 mode:Mode='menu';run:Run;input:Controls;settings:Settings;private renderer:T.WebGLRenderer;private ascii:AsciiPipeline;private fineMaterials:T.Material[]=[];private scene=new T.Scene();private rig=new CameraRig();private world:Environment3D;private glyph:AsciiVisuals;private drawables:RenderBatch[]=[];private mark:RenderBatch;private shadow:RenderBatch;private sun=new T.DirectionalLight(0xffdcab,2.35);private shadowClock=0;private shadowQuality=-1;private shadowFrame=0;private saveClock=0;private projectile:RenderBatch;private helmetLamp:RenderBatch;private trail:RenderBatch;private ink=inkTexture();private sparks:RenderBatch;private width=0;private high=0;private dpr=1;private previous=0;private accumulator=0;private emit=0;private lightClock=0;private phase=0;private exposure=1.23;private renderDt=0;private raf=0;private fxLight:T.PointLight;private ctx:CanvasRenderingContext2D;private map?:HTMLCanvasElement;private largeMap?:HTMLCanvasElement;private observer:ResizeObserver;private demo:Run;
 constructor(private stage:HTMLDivElement,private overlay:HTMLCanvasElement,settings:Settings,private onState:(m:Mode)=>void,private onHUD:(s:Snapshot)=>void,private onEscape:()=>void,onZoom:(delta:number)=>void=()=>{}){this.settings=settings;this.renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});this.ascii=new AsciiPipeline(this.renderer);this.rig.camera.layers.enable(1);this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.23;stage.prepend(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Трёхмерная игровая арена');this.scene.background=new T.Color(0x0c1517);this.scene.fog=new T.FogExp2(0x172426,.022);const hemi=new T.HemisphereLight(0xc8ddcf,0x434538,1.42);hemi.layers.enable(1);this.scene.add(hemi);const sun=this.sun;sun.layers.enable(1);sun.position.set(-14,24,10);this.renderer.shadowMap.type=T.PCFShadowMap;sun.shadow.autoUpdate=false;sun.shadow.camera.left=-26;sun.shadow.camera.right=26;sun.shadow.camera.top=26;sun.shadow.camera.bottom=-26;sun.shadow.camera.near=.5;sun.shadow.camera.far=67;sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00023;sun.shadow.normalBias=.085;this.scene.add(sun,sun.target);this.fxLight=new T.PointLight(0x65d9e8,0,11,2);this.fxLight.layers.enable(1);this.scene.add(this.fxLight);
  this.world=new Environment3D(this.scene,this.ascii.capture);this.glyph=new AsciiVisuals(this.scene,this.ascii.capture);this.applyProfile();const ring=new T.RingGeometry(.935,1,45);ring.rotateX(-Math.PI/2);this.mark=this.add(ring,360,{side:T.DoubleSide,transparent:true,opacity:.83,depthWrite:false});this.shadow=this.add(new T.CapsuleGeometry(.5,1,2,5),1250,{colorWrite:false,depthWrite:false});this.shadow.mesh.castShadow=true;this.projectile=this.add(new T.OctahedronGeometry(1),1080);this.helmetLamp=this.add(new T.OctahedronGeometry(1),1);this.trail=this.add(new T.BoxGeometry(1,1,1),260,{transparent:true,opacity:.68,depthWrite:false,blending:T.AdditiveBlending});this.sparks=this.add(new T.BoxGeometry(1,1,1),1420,{transparent:true,opacity:.72,depthWrite:false,blending:T.AdditiveBlending});
  for(const batch of [this.projectile,this.trail,this.sparks])worldInk(batch.mesh.material as T.MeshBasicMaterial,this.ink,'spark',this.ascii.capture,batch===this.sparks?InkId.fx:InkId.emissive);
  worldInk(this.helmetLamp.mesh.material as T.MeshBasicMaterial,this.ink,'spark',this.ascii.capture,InkId.lamp);
  tagInkEffect(this.mark.mesh.material as T.MeshBasicMaterial,this.ascii.capture);
  for(const batch of [this.mark,this.projectile,this.trail,this.sparks,this.helmetLamp]){batch.mesh.layers.set(1);this.fineMaterials.push(batch.mesh.material as T.Material);}
  this.demo=new Run(this.world);this.demo.enemies=[];for(const [id,x,z] of [[0,-4,-6],[4,3,-6],[2,5,-12],[6,-.2,-9],[14,7,-8],[1,-2,-13],[9,3,-17],[5,10,-17],[0,-7,-15]])this.demo.spawn(id,x,z,true);this.demo.player.weapon=1;this.demo.player.angle=.46;this.run=this.demo;this.ctx=overlay.getContext('2d')!;
  this.input=new Controls(stage,()=>this.onEscape(),()=>this.mode==='play',onZoom);this.configureQuality();document.addEventListener('visibilitychange',this.onVisibility);this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(stage);this.resize();this.raf=requestAnimationFrame(this.loop);
 }
 private onVisibility=()=>{if(document.hidden&&this.mode==='play'){this.accumulator=0;this.setMode('pause');}};
 private add(g:T.BufferGeometry,n:number,m:T.MeshBasicMaterialParameters={}){const b=new RenderBatch(this.scene,g,n,m);this.drawables.push(b);return b;}
 setMap(c?:HTMLCanvasElement,large?:HTMLCanvasElement){this.map=c;this.largeMap=large;this.drawMap();}
 start(restore=false){let run=restore?Checkpoint.restore(this.world):undefined;if(!run){this.world.reset();run=new Run(this.world);run.directive=this.profile.directive;run.permanent=[...this.profile.up];run.refresh();if(!this.qa)Checkpoint.clear();}this.run=run;run.inView=e=>this.rig.contains(e.x,e.y+1,e.z);run.autoBuild=this.settings.autoBuild!==false;this.audio.bind(run.events);this.bossSignal=0;this.applyProfile();this.lightClock=0;this.accumulator=0;this.saveClock=0;this.input.clear();this.input.pointerReady=false;this.rig.follow(run,0,true,cameraZoom(this.settings.cameraZoom));this.setMode(run.progress.pending.length?'choice':'play');this.onHUD(this.snapshot());if(!this.qa)Checkpoint.write(run);}
 save=()=>{if(this.mode!=='menu'&&this.mode!=='dead'&&!this.qa){Checkpoint.write(this.run);this.recordDiscoveries();}};
 setMode(m:Mode){if(m==='menu'&&this.mode!=='menu'){this.save();this.world.reset();this.world.update(0,0);this.run=this.demo;}this.mode=m;this.applyProfile();this.audio.tick(this.settings,m==='play',false);this.input.clear();this.onState(m);this.onHUD(this.snapshot());if(m==='choice'||m==='pause'||m==='map')this.save();this.drawMap();}
 afterChoice(){this.onHUD(this.snapshot());this.save();if(!this.run.progress.pending.length)this.setMode('play');}
 qa?:{count:number;fps:number[];gpu:string;subject?:number;visible?:number};
 private resize(){const r=this.stage.getBoundingClientRect();this.width=Math.max(1,r.width);this.high=Math.max(1,r.height);this.dpr=Math.min(devicePixelRatio,1.35);this.syncResolution();this.renderer.setSize(this.width,this.high,false);this.overlay.width=this.width*this.dpr;this.overlay.height=this.high*this.dpr;this.rig.camera.aspect=this.width/this.high;this.rig.camera.updateProjectionMatrix();this.needsPaint=true;}
 setSettings(settings:Settings){this.settings=settings;this.configureQuality();this.syncResolution();this.needsPaint=true;this.drawMap();}
 private syncResolution(){const next=(this.settings.ink??inkDefaults).enabled?devicePixelRatio:this.dpr*this.pixelScale;if(this.renderer.getPixelRatio()!==next)this.renderer.setPixelRatio(next);}
 private needsPaint=true; private drawnMode?:Mode;private frameMean=1/60;private qualityClock=0;private pixelScale=1;
 private qualityPressure=0;private qualitySelection=-1;
 /** Apply explicit presets even when the mission clock is stopped. */
 private configureQuality(){
  const manual=this.settings.quality??0;
  if(manual===this.qualitySelection)return;
  this.qualitySelection=manual;
  this.qualityTier=manual===1?2:manual===2?1:0;
  this.pixelScale=manual===1?.54:manual===2?.80:1;
  this.qualityPressure=0;this.qualityClock=0;this.frameMean=1/60;
 }
 private adjustResolution(dt:number){
  const old=this.pixelScale;
  this.configureQuality();
  if(this.qualitySelection){if(old!==this.pixelScale)this.syncResolution();return;}
  this.frameMean+=(Math.min(.25,dt)-this.frameMean)*.08;
  if((this.qualityClock+=Math.min(dt,.15))>=1){
   this.qualityClock=0;
   this.qualityPressure=this.frameMean>1/35?Math.max(0,this.qualityPressure)+1:
    this.frameMean<1/55?Math.min(0,this.qualityPressure)-1:0;
   if(this.qualityPressure>=3){this.qualityTier=Math.min(2,this.qualityTier+1);this.qualityPressure=0;}
   if(this.qualityPressure<=-8){this.qualityTier=Math.max(0,this.qualityTier-1);this.qualityPressure=0;}
   this.pixelScale=[1,.82,.66][this.qualityTier];
  }
  if(old!==this.pixelScale)this.syncResolution();
 }
 private loop=(now:number)=>{const elapsed=this.previous?(now-this.previous)/1000:.016;const dt=Math.min(.13,elapsed);this.previous=now;this.raf=requestAnimationFrame(this.loop);if(this.mode!=='play'&&!this.needsPaint&&this.drawnMode===this.mode)return;this.renderDt=dt;this.phase+=dt;const r=this.run;if(this.mode==='play'){this.rig.aim(r,this.input,this.settings.sensitivity);this.accumulator+=dt;while(this.accumulator>=1/60){if(this.qa?.subject===undefined)r.update(1/60,this.input,this.settings);this.accumulator-=1/60;if(r.progress.pending.length||r.dead||this.input.held.has('KeyI')||this.input.held.has('KeyM'))break;}this.rig.follow(r,dt,false,cameraZoom(this.settings.cameraZoom));const boss=r.enemies.find(e=>e.spec.boss&&e.hp>0);if(boss&&boss.uid!==this.bossSignal){this.bossSignal=boss.uid;this.audio.play(25);}this.audio.tick(this.settings,true,!!boss);if(this.settings.shake===true&&!reducedMotion()&&r.player.hit>.18&&!this.qa){this.rig.camera.position.x+=Math.sin(now*.032)*r.player.hit*.047;this.rig.camera.position.z+=Math.cos(now*.028)*r.player.hit*.031;this.rig.camera.updateMatrixWorld();}if(this.qa?.subject!==undefined)this.portrait(this.qa.subject);if(r.dead){if(!this.qa){this.recordDiscoveries();Meta.finish(this.profile,r.report(),r.ore,r.directive);Checkpoint.finish(r);}this.setMode('dead');}else if(r.progress.pending.length){this.accumulator=0;this.setMode('choice');}else if(this.input.take('KeyI')){this.accumulator=0;this.setMode('inventory');}else if(this.input.take('KeyM')){this.accumulator=0;this.setMode('map');}else if((this.emit+=dt)>.09){this.emit=0;this.onHUD(this.snapshot());this.drawMap();}}
  if(this.mode==='menu')this.rig.setMenu(this.rig.camera.aspect);if((this.lightClock-=dt)<=0||this.drawnMode!==this.mode){this.lightClock=.24;this.world.light(r.player.x,r.player.z);}if(this.mode==='play'&&(this.saveClock+=dt)>5){this.saveClock=0;this.save();}if(this.mode==='play'&&this.qa?.subject===undefined)this.adjustResolution(elapsed);this.world.fade(r.player.x,r.player.z,this.rig.camera,dt);this.updateLight(dt);this.world.animate(this.mode==='menu'?this.phase:r.time);this.paint();if(this.qa&&this.mode==='play'&&elapsed>0){this.qa.fps.push(elapsed);if(this.qa.fps.length>1800)this.qa.fps.shift();}this.drawnMode=this.mode;this.needsPaint=false;
 };
 private updateLight(dt:number){const q=this.settings.shadows??1;const size=q&&(this.qualityTier===2?(q===2?768:512):q===2?1536:768);if(size!==this.shadowQuality){this.shadowQuality=size;this.shadowFrame=0;this.renderer.shadowMap.enabled=q>0;this.sun.castShadow=q>0;this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.set(size||512,size||512);this.shadowClock=0;}if(!q||(this.shadowClock-=dt)>0)return;if(this.qualityTier===2&&this.shadowFrame++%3!==0)return;this.shadowClock=q===2?1/36:1/18;const p=this.run.player;this.sun.position.set(p.x-14,p.y+24,p.z+10);this.sun.target.position.set(p.x,p.y,p.z);this.sun.target.updateMatrixWorld();this.sun.shadow.needsUpdate=true;}
 private caster(x:number,y:number,z:number,r:number,h:number,a:number){if(this.shadowQuality<=0||!this.sun.shadow.needsUpdate)return;this.shadow.put(x,y+h*.53,z,r*.9,h*.47,r*.72,0xffffff,a);this.shadow.put(x,y+h*.87,z,r*.55,h*.17,r*.51,0xffffff,a);}
 private portrait(id:number){const c=this.rig.camera;const e=this.run.enemies[0];const y=id<0?1.41:((e?.spec.boss?2.1:1)*1.20);const zoom=id===18?12:id>=15?9.8:6; c.zoom=1;c.fov=36;c.position.set(zoom*.48,y+zoom*.32,zoom);c.lookAt(0,y,.02);c.updateProjectionMatrix();c.updateMatrixWorld();}
 beginQA(subject?:number,count=0){const gl=this.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');this.qa={subject,count,fps:[],gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};this.start();this.run.enemies=[];if(subject!==undefined&&subject>=0){const e=this.run.spawn(subject,0,0,true);if(e)e.angle=.3;}for(let i=0;i<count;i++){const ring=Math.sqrt((i+.5)/count)*12.4,a=i*2.399963;const e=this.run.spawn(i%15,Math.sin(a)*ring,Math.cos(a)*ring,true);if(e){e.x=Math.sin(a)*ring;e.z=Math.cos(a)*ring;e.y=height(e.x,e.z);e.cd=30;}}if(count){this.run.shield=600;this.run.nextBoss=1e6;this.run.spawnClock=1e6;this.run.nextEvent=1e6;}}
 private paint(){this.applyProfile();const style=this.settings.ink??inkDefaults;const particles=style.enabled?style.particles:1;const r=this.run,p=r.player,cam=this.rig.camera;const menu=this.mode==='menu';this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);this.ctx.clearRect(0,0,this.width,this.high);
  const hero:Pose={x:p.x,y:height(p.x,p.z)+(menu?Math.sin(this.phase*1.5)*.018:0),z:p.z,angle:p.angle,step:menu?0:p.walk,action:p.action,hit:p.hit,alpha:r.dead?.44:1};
  if(style.enabled&&!menu&&this.qa?.subject===undefined){
   const toe=this.toScreen(p.x,hero.y,p.z),head=this.toScreen(p.x,hero.y+2.77,p.z);
   hero.scale=Math.max(1,52/Math.max(12,Math.abs(head.y-toe.y)));
  }
  const night=isNightInk(style);
  if(!(this.qa?.subject!==undefined&&this.qa.subject>=0)){
   this.glyph.player.push(hero);this.glyph.weapons[p.weapon].push(hero);this.caster(p.x,hero.y,p.z,.9,2.65,p.angle);
   if(night&&!menu&&!r.dead){
    const s=hero.scale??1,a=Math.sin(hero.angle),b=Math.cos(hero.angle);
    this.helmetLamp.put(hero.x+s*(a*.46-b*.19),hero.y+2.64*s,hero.z+s*(b*.46+a*.19),s*.085,s*.073,s*.072,0xffb849);
   }
  }
  let visible=0;for(const e of r.enemies){if(!menu&&distance(e,p)>52)continue;view.set(e.x,e.y+1,e.z).project(cam);if(Math.abs(view.x)<1&&Math.abs(view.y)<1&&view.z<1)visible++;if(Math.abs(view.x)>1.23||Math.abs(view.y)>1.32||view.z>1)continue;const alpha=e.dead?clamp(e.dead*1.7,.04,.94):e.spec.kind==='phantom'?.53+Math.sin(e.time*2.9)*.24:1;
   const lod=!menu&&this.qa?.subject===undefined&&e.spec.id<15?(this.qualityTier===2&&visible>0?2:this.qualityTier===1&&r.enemies.length>90&&distance(e,p)>8?1:0):0;this.glyph.draw(e.spec.id,{x:e.x,y:e.y+(e.spec.kind==='phantom'?Math.sin(e.time*4)*.15:0),z:e.z,angle:menu?e.angle+.16:e.angle,step:e.dead?0:menu?-.9:e.time*e.spec.speed*(e.slow>0?.8:1.75),action:e.attack,hit:e.hit,alpha},lod);if(!e.dead&&(e.spec.boss||distance(e,p)<(this.qualityTier===2?4:10)))this.caster(e.x,e.y,e.z,e.spec.radius,e.spec.id===18?5.25:e.spec.boss?4.2:2.05,e.angle);if(e.elite&&!e.dead)this.mark.put(e.x,e.y+.1,e.z,1,1,1,0xa68ae3);
  }
  if(this.qa)this.qa.visible=visible;const enc=r.encounter;
  // Global exposure does not react to individual shots. Any environmental
  // transition is deliberately slow and bounded instead of flashing the sky.
  this.exposure=T.MathUtils.damp(this.exposure,enc?.id===4?1.00:1.23,2.0,this.renderDt);
  this.renderer.toneMappingExposure=this.exposure;if(enc){const color=eventSpecs[enc.id][3],h=height(enc.x,enc.z);this.mark.put(enc.x,h+.13,enc.z,enc.id===9?6:4,1,enc.id===9?6:4,color);if([2,6,7,10].includes(enc.id))this.projectile.put(enc.x,h+2.6,enc.z,.13,2.6,.13,color,r.time);const e=r.enemies.find(e=>e.uid===enc.target&&e.hp>0);if(e)this.mark.put(e.x,e.y+.12,e.z,1.9,1,1.9,color);}const t=menu?this.phase:r.time;this.fxLight.intensity=T.MathUtils.damp(this.fxLight.intensity,menu?5:style.enabled?2:2+Math.max(0,p.action)*3.5,7,this.renderDt);this.fxLight.color.setHex(weapons[p.weapon].color);this.fxLight.position.set(p.x+(style.enabled&&!menu?0:Math.sin(p.angle)*1.55),hero.y+1.52,p.z+(style.enabled&&!menu?0:Math.cos(p.angle)*1.55));
  if(!menu){const relay=surveyTarget(r);if(relay&&distance(relay,p)<38){const h=relay.y,ring=1.65+.13*Math.sin(t*3.3);this.mark.put(relay.x,h+.13,relay.z,ring,1,ring,0xf7bb7a);for(let k=0;k<8;k++){const a=t*.60+k*Math.PI/4;this.sparks.put(relay.x+Math.sin(a)*.77,h+3.23+.34*Math.sin(t*1.45+k),relay.z+Math.cos(a)*.77,.046,.09,.046,0xffcc89);}}
   if(surface(p.x,p.z)==='water'&&Math.hypot(p.vx,p.vz)>.7){const walk=p.walk/2.8;for(let k=0;k<3;k++){const a=(walk+k/3)%1;this.mark.put(p.x-p.vx*a*.10,hero.y+.45,p.z-p.vz*a*.10,.25+a*.54,1,.20+a*.43,0x6eabb1);}}
   if(style.enabled&&particles>0){
    // Stable world tiles of slow drifting motes; the detail pass depth-tests
    // them in 3D rather than animating specks on the HUD.
    const gx=Math.floor(p.x/8),gz=Math.floor(p.z/8),count=Math.min(4,Math.ceil(2*particles));
    for(let tz=gz-2;tz<=gz+1;tz++)for(let tx=gx-2;tx<=gx+1;tx++)for(let k=0;k<count;k++){
     const seed=tx*7.21+tz*11.43+k*2.41;const a=seed+t*.2;
     const x=(tx+.5)*8+Math.sin(seed*7.57)*3.7+Math.sin(a)*.54,z=(tz+.5)*8+Math.cos(seed*2.99)*3.4+Math.cos(a*.61)*.9;
     const size=.025+.025*(1+Math.sin(seed*4.6))*.5;
     this.sparks.put(x,height(x,z)+1.1+Math.sin(a*.89)*.77+(k%2)*.87,z,size,size*1.29,size, k%3===1?0xa68f77:0x81a4ab);
    }
   }
   if(r.target?.hp&&r.target.hp>0)this.mark.put(r.target.x,r.target.y+.16,r.target.z,r.target.spec.radius+.38,1,r.target.spec.radius+.38,0xffbb7b);if(p.action>.46){const a=p.angle;for(let i=0;i<Math.round(13*particles);i++){const z=.8+i*.135,side=(i%3-1)*.09;this.sparks.put(p.x+Math.sin(a)*z+Math.cos(a)*side,hero.y+1.25+(i%5-2)*.035,p.z+Math.cos(a)*z-Math.sin(a)*side,.06,.065,.18,weapons[p.weapon].color,a);}}for(const o of r.shots.active){const y=height(o.x,o.z)+(o.mode==='grenade'?.64+Math.abs(Math.sin(o.age*4.8))*2.5:o.mode==='hostile'?1.1:o.mode==='flame'?.56:1.16);const s=o.mode==='rocket'||o.mode==='gravity'?.29:o.mode==='flame'?.19:o.mode==='hostile'?.12:.16;this.projectile.put(o.x,y,o.z,s,s,s*(o.mode==='grenade'?1:1.7),o.color,Math.atan2(o.dx,o.dz));if(o.mode!=='grenade')this.segment({x:o.x-o.dx*.45,z:o.z-o.dz*.45},o,y,s*.52,o.color);}
   for(const b of r.bursts){
    const age=1-b.time/b.total,h=height(b.x,b.z);
    // A short emissive core makes large impacts distinct from ambient sparks.
    // It follows the existing burst clock and never enters the simulation.
    if(style.enabled&&particles>0&&b.size>=1.8&&age<.31){
     const bright=(1-age/.31)*Math.min(.34,.095+b.size*.044);
     this.projectile.put(b.x,h+.37+b.size*.055,b.z,bright,bright*.82,bright,b.color,b.seed);
    }
    const n=Math.round((b.size>2?35:12)*particles);for(let i=0;i<n;i++){const a=b.seed+i*2.39996,rate=.3+(i%9)/11,d=b.size*(.1+age*rate),s=(.025+(i%4)*.022)*(1-age*.86);this.sparks.put(b.x+Math.sin(a)*d,h+.11+Math.sin(age*Math.PI)*rate*(.4+b.size*.38),b.z+Math.cos(a)*d,s,s*1.74,s*(2+age*4),b.color,a);}if(b.size>2)this.mark.put(b.x,h+.16,b.z,b.size*(.22+age*.78),1,b.size*(.22+age*.78),b.color);}
   for(const o of r.trails)this.segment(o.a,o.b,Math.max(height(o.a.x,o.a.z),height(o.b.x,o.b.z))+1.23,.055+o.time/o.total*.11,o.color);
   for(const f of r.fields.active){const ratio=1-clamp(f.time/f.total,0,1),h=height(f.x,f.z)+.14;const danger=['enemy','dash','slam','sweep','curse','poison'].includes(f.mode);const col=danger?f.mode==='poison'?0x83b951:f.mode==='curse'?0xa68ae3:0xe45c58:f.color;this.mark.put(f.x,h,f.z,f.radius,1,f.radius,col);this.mark.put(f.x,h+.025,f.z,Math.max(.14,f.radius*ratio),1,Math.max(.14,f.radius*ratio),f.color);if(danger){for(let i=0;i<14;i++){const a=i*Math.PI/7;this.sparks.put(f.x+Math.sin(a)*f.radius,h+.024,f.z+Math.cos(a)*f.radius,.10,.082,.36,col,a);}if(f.mode==='sweep')this.segment(f,{x:f.x+Math.sin(f.angle)*f.radius,z:f.z+Math.cos(f.angle)*f.radius},h,.10,col);if(f.mode==='dash'&&f.owner)this.segment(f.owner,f,h,.135,col);}else if(f.mode==='orbital')this.projectile.put(f.x,h+6-f.radius*ratio*.4,f.z,.12,6,.12,f.color,t);else if(f.mode==='gravity')this.projectile.put(f.x,h+.58,f.z,.74,.55,.74,0x463365,t);else if(f.mode==='laser'){this.projectile.put(f.x,h+6,f.z,.27+Math.sin(t*16)*.08,6,.27,f.color,t);this.mark.put(f.x,h+.045,f.z,f.radius*.76,1,f.radius*.76,f.color);}else if(f.mode==='shield'){const x=f.radius>1?r.player.x:f.x,z=f.radius>1?r.player.z:f.z;for(let i=0;i<12;i++){const a=t*2+i*.524;this.sparks.put(x+Math.sin(a)*f.radius,h+.9+Math.sin(a*3)*.42,z+Math.cos(a)*f.radius,.08,.16,.08,f.color,a);}}}

  }else{for(let i=0;i<Math.round(125*particles);i++){const x=Math.sin(i*2.001)*(.3+i*.17),z=Math.sin(i*3.1)*(.4+i*.26)-4;const y=.4+(1+Math.sin(i*4.1+t*.48))*((i%13)*.27);this.sparks.put(x,y,z,.019,.025,.019,i%6===0?0xf5a03c:0x65d9e8);}}
  const device=this.renderer.getPixelRatio();const detailScale=style.enabled?Math.min(Math.max(.75,this.pixelScale),1.6/device):this.pixelScale;
  const flowTime=reducedMotion()?0:r.time;
  this.world.captureWater(night);
  this.world.drawBotany(night&&!menu&&this.qa?.subject===undefined,p.x,p.z,flowTime,style.light,Math.round(this.width*device*detailScale),Math.round(this.high*device*detailScale));
  this.glyph.flush(this.high*(style.enabled?device:this.dpr)*detailScale*.98);for(const b of this.drawables)b.flush();
  if(style.enabled)this.ascii.draw(this.scene,cam,p,style,Math.min(this.pixelScale,1.45/device),this.fineMaterials,detailScale,this.projectile.mesh.count+this.trail.mesh.count+this.helmetLamp.mesh.count>0,flowTime);
  else this.renderer.render(this.scene,cam);
  if(!menu&&(!style.enabled||style.mode==='final'))this.paintLabels(style.enabled);
 }
 private segment(a:{x:number;z:number},b:{x:number;z:number},y:number,w:number,c:number){const dx=b.x-a.x,dz=b.z-a.z;this.trail.put((a.x+b.x)*.5,y,(a.z+b.z)*.5,w,w,Math.hypot(dx,dz),c,Math.atan2(dx,dz));}
 private toScreen(x:number,y:number,z:number){projector.set(x,y,z).project(this.rig.camera);return {x:(projector.x+1)*.5*this.width,y:(1-projector.y)*.5*this.high};}
 private paintLabels(ascii:boolean){const r=this.run,p=r.player,c=this.ctx;
  if(this.mode==='play'){
   const relay=surveyTarget(r);
   if(relay&&distance(relay,p)<30){const s=this.toScreen(relay.x,relay.y+4.34,relay.z);if(s.x>160&&s.x<this.width-170&&s.y>84&&s.y<this.high-100){
    const msg=distance(relay,p)<2.9?'[ E ] СВЯЗЬ':'◇ СИГНАЛ';c.font='500 10px IBM Plex Mono, monospace';c.textAlign='center';const w=c.measureText(msg).width+16;c.fillStyle='#0b1517df';c.fillRect(s.x-w/2,s.y-11,w,18);c.fillStyle='#f3cb96';c.fillText(msg,s.x,s.y+2);c.fillRect(s.x-.5,s.y+7,1,6);
   }}
  }c.textAlign='center';c.font=ascii?'500 10px IBM Plex Mono, monospace':'600 11px Oxanium, sans-serif';for(const e of r.enemies){if(e.dead||e.spec.boss||(!e.elite&&e.hp>=e.max)||distance(e,p)>25||!r.visible(p,e))continue;const {x,y}=this.toScreen(e.x,e.y+2.65,e.z);if(x<20||x>this.width-20||y<15||y>this.high-30)continue;const w=e.elite?62:30;c.fillStyle='#111827';c.fillRect(x-w/2,y,w,3);c.fillStyle=e.elite?'#b695ee':'#df7872';c.fillRect(x-w/2,y,w*e.hp/e.max,3);if(e.elite||distance(e,p)<9){c.fillStyle='#edf2e8';c.fillText(`${e.spec.name} · ${e.level}`,x,y-5);}}
  c.font=ascii?'500 12px IBM Plex Mono, monospace':'600 13px Oxanium, sans-serif';for(const f of r.floats){const s=this.toScreen(f.x,height(f.x,f.z)+1.85+(.62-f.time)*2.38,f.z);c.globalAlpha=Math.min(1,f.time*4);c.fillStyle=f.color;c.fillText(f.value,s.x,s.y);}c.globalAlpha=1;
  if(this.input.pointerReady&&this.mode==='play'){const x=(this.input.pointer.x+1)*this.width/2,y=(1-this.input.pointer.y)*this.high/2; c.strokeStyle=p.hit>.2?'#e45c58':'#a5dee7';c.lineWidth=1;c.beginPath();c.moveTo(x-12,y);c.lineTo(x-5,y);c.moveTo(x+5,y);c.lineTo(x+12,y);c.moveTo(x,y-12);c.lineTo(x,y-5);c.moveTo(x,y+5);c.lineTo(x,y+12);c.stroke();}
 }
 snapshot():Snapshot{const r=this.run,p=r.player,e=r.enemies.find(e=>e.spec.boss&&e.hp>0)??r.enemies.find(e=>e.elite&&e.hp<e.max&&e.hp>0&&distance(e,p)<13);const relay=surveyTarget(r);const heading=relay?['N','NE','E','SE','S','SO','O','NO'][(Math.round(Math.atan2(relay.x-p.x,p.z-relay.z)/(Math.PI/4))+8)%8]:'';return {surface:surface(p.x,p.z),relay:relay?{distance:Math.round(distance(relay,p)),bearing:heading}:undefined,time:r.time,life:p.hp,maxLife:r.stats.HP,energy:p.energy,xp:p.xp,needed:XP.next(p.level),level:p.level,ammo:p.ammo,mag:r.weapon.mag,weapon:p.weapon,reload:p.reload,kills:r.kills,ore:r.ore,note:r.noteTime>0?r.note:'',near:r.near,zone:biomes[biome(p.x,p.z)][0],pulse:p.pulse,secondary:p.secondary,charge:p.charge,fps:Math.round(1/this.frameMean),event:r.encounter?`${eventSpecs[r.encounter.id][0]} · ${Math.ceil(r.encounter.remaining)} с · ${r.encounter.id===9?`${Math.floor(r.encounter.hold)} / 12`:eventSpecs[r.encounter.id][4]?`${r.encounter.count} / ${eventSpecs[r.encounter.id][4]}`:eventSpecs[r.encounter.id][1]}`:undefined,boss:e?{name:e.rare?'The Hollow Crown':e.spec.name,level:e.level,hp:e.hp,max:e.max,phase:e.phase,mods:mods.flatMap((name,i)=>stack(e,i)?[`${name} ×${stack(e,i)}`]:[]).join(' · ')}:undefined};}
 private drawMap(){if(this.map)drawRadar(this.map,this.run,this.settings.zoom);if(this.largeMap)drawRadar(this.largeMap,this.run,this.settings.zoom,true);}

 dispose(){cancelAnimationFrame(this.raf);this.observer.disconnect();document.removeEventListener('visibilitychange',this.onVisibility);this.input.dispose();this.audio.dispose();this.sun.shadow.dispose();this.glyph.dispose();this.world.dispose();for(const b of this.drawables)b.dispose();this.ink.dispose();this.ascii.dispose();this.renderer.dispose();this.renderer.domElement.remove();}
}
