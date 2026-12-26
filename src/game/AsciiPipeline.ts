import * as T from 'three';
import {buildInkAtlas,edgeGLSL,rampGLSL} from './InkAtlas';
import {InkId,type InkPreferences} from './InkCapture';
import type {Point} from './Systems';

const quad=`varying vec2 screenUV;void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const common=`
 uniform sampler2D sceneDepth;uniform sampler2D sceneColor;uniform sampler2D sceneMeta;
 uniform vec2 resolution;uniform vec2 cell;uniform vec2 offset;
 uniform float nearPlane;uniform float farPlane;uniform float exposure;
 uniform mat4 inverseVP;uniform vec2 lamp;uniform float lampRadius;uniform float contrast;uniform float threshold;
 varying vec2 screenUV;
 vec2 safeUV(vec2 pixel){return clamp(pixel/resolution,.5/resolution,1.-.5/resolution);}
 float linearDepth(float d){return (nearPlane*farPlane)/(farPlane-(farPlane-nearPlane)*d);}
 vec2 cellCenter(){return (floor(gl_FragCoord.xy)-.5)*cell-offset;}
 float depthAt(vec2 p){return linearDepth(texture2D(sceneDepth,safeUV(p)).x);}
 vec3 worldAt(vec2 uv,float d){vec4 v=inverseVP*vec4(uv*2.-1.,d*2.-1.,1.);return v.xyz/max(1e-5,v.w);}
 vec3 fromOct(vec2 e){vec2 f=e*2.-1.;vec3 n=vec3(f,1.-abs(f.x)-abs(f.y));float t=max(-n.z,0.);n.xy+=vec2(n.x>=0.?-t:t,n.y>=0.?-t:t);return normalize(n);}
 float inkLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 vec3 display(vec3 rgb){rgb=max(vec3(0.),rgb)*exposure;return pow(rgb/(rgb+.46),vec3(.47));}
 float stableHash(vec3 cell){vec3 p3=fract(cell*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 ${rampGLSL}
`;

const worldShader=`${common}
 uniform int debugMode;
 ${edgeGLSL}
 vec3 matDebug(int m){
  if(m==1)return vec3(.88,.70,.53);if(m==2)return vec3(.82,.32,.22);if(m==3)return vec3(.64,.43,.18);
  if(m==4)return vec3(.28,.62,.34);if(m==5)return vec3(.17,.53,.80);if(m==6)return vec3(.58,.39,.82);
  if(m==7)return vec3(.76,.60,.44);if(m==8)return vec3(.90,.62,.20);return vec3(.06,.08,.10);
 }
 void main(){
  vec2 p=cellCenter(),uv=safeUV(p),s=cell*.43;
  float raw=texture2D(sceneDepth,uv).x;
  vec4 meta=texture2D(sceneMeta,uv);
  if(raw>=.999999){
   // Recover thin silhouettes whose coverage falls between cell centers.
   for(int i=0;i<4;i++){vec2 shift=i==0?vec2(-s.x,0.):i==1?vec2(s.x,0.):i==2?vec2(0.,-s.y):vec2(0.,s.y);vec2 v=safeUV(p+shift);float z=texture2D(sceneDepth,v).x;
    if(z<raw){raw=z;uv=v;meta=texture2D(sceneMeta,uv);}}
  }
  if(raw>=.999999){
   gl_FragColor=debugMode==0?vec4(.055,.039,.043,0.):vec4(.035,.042,.050,1.);return;
  }
  int material=int(floor(meta.b*255.+.5));
  vec3 normal=fromOct(meta.rg);float depth=linearDepth(raw);
  vec3 at=worldAt(uv,raw);
  float variant=stableHash(floor(at*vec3(3.55,2.9,3.55)));
  vec3 sampleColor=texture2D(sceneColor,uv).rgb;
  vec3 mean=sampleColor*2.;
  vec2 d1=s*.68,d2=vec2(d1.x,-d1.y);
  mean+=texture2D(sceneColor,safeUV(p+d1)).rgb+texture2D(sceneColor,safeUV(p-d1)).rgb;
  mean+=texture2D(sceneColor,safeUV(p+d2)).rgb+texture2D(sceneColor,safeUV(p-d2)).rgb;
  mean/=6.;
  // Sobel on relative view depth and normal discontinuity in four cardinals.
  float l=depthAt(p-vec2(s.x,0.)),r=depthAt(p+vec2(s.x,0.));
  float b=depthAt(p-vec2(0.,s.y)),t=depthAt(p+vec2(0.,s.y));
  float lb=depthAt(p-s),rt=depthAt(p+s),lt=depthAt(p+vec2(-s.x,s.y)),rb=depthAt(p+vec2(s.x,-s.y));
  vec2 zg=(vec2(2.*(r-l)+rt+rb-lt-lb,2.*(t-b)+rt+lt-rb-lb)*.25)/max(1.,depth);
  float nl=length(fromOct(texture2D(sceneMeta,safeUV(p-vec2(s.x,0.))).rg)-normal);
  float nr=length(fromOct(texture2D(sceneMeta,safeUV(p+vec2(s.x,0.))).rg)-normal);
  float nb=length(fromOct(texture2D(sceneMeta,safeUV(p-vec2(0.,s.y))).rg)-normal);
  float nt=length(fromOct(texture2D(sceneMeta,safeUV(p+vec2(0.,s.y))).rg)-normal);
  vec2 ng=vec2(nr-nl,nt-nb)*.40;
  float stepDepth=abs((l+r+b+t)*.25-depth)/max(1.,depth);
  vec2 grad=zg*(1.+6.*smoothstep(.007,.060,stepDepth))+ng*.84;
  float edge=length(grad);
  if(debugMode>0){vec3 v=vec3(0.);
   if(debugMode==1)v=vec3(1.-smoothstep(2.,68.,depth));
   if(debugMode==2)v=normal*.5+.5;
   if(debugMode==3)v=edge>threshold?mix(vec3(.20,.13,.09),vec3(1.,.77,.44),clamp(edge,0.,1.)):vec3(edge*.32);
   if(debugMode==4)v=matDebug(material);
   gl_FragColor=vec4(v,1.);return;
  }
  float above=smoothstep(.20,.92,normal.y);
  float farFog=smoothstep(20.,66.,depth),warm=(1.-smoothstep(.8,lampRadius,length(at.xz-lamp)))*(.69+.31*above);
  float bed=sin(at.x*.38+sin(at.z*.37)*1.34)*.5+.5;
  float mass=smoothstep(.10,.87,(sin(at.z*.59+sin(at.x*.69)*.95)+sin(at.x*.52-at.z*.34)*.61)*.33+.48);
  float band=sin(at.z*2.91+at.x*.29+sin(at.x*.78)*.81)*.5+.5;
  float lit=inkLuma(display(mean));
  float level=(lit-.33)*contrast+.47+(above-.5)*.22+(bed-.48)*.22+(mass-.39)*.19;
  if(material==1)level+=.21+(band-.4)*.27;
  if(material==3||material==7)level+=.11+(band-.54)*.21;
  
  if(material==5)level=level*.76+.04*(.2+band);
  level+=warm*.18-farFog*.20;
  int glyph=edge>threshold?edgeGlyph(grad):chooseGlyph(material,int(clamp(level*5.,0.,4.)),variant);
  vec3 rockA=vec3(.353,.322,.314),rockB=vec3(.847,.831,.784);
  vec3 base=mix(rockA,rockB,clamp(level*.92+warm*.12,0.,1.));
  vec3 dye=display(mix(sampleColor,mean,.69));
  if(material==1||material==2||material==6||material==7){base=mix(base,vec3(.48,.50,.51)*(.73+lit*.46),material==6?.33:.13);base=mix(base,dye,.19);}
  if(material==3)base=mix(base,vec3(.42,.40,.37)*(.76+lit*.47),.32);
  if(material==4)base=mix(base,vec3(.40,.45,.36)*(.73+lit*.58),.53);
  if(material==5)base=mix(vec3(.15,.235,.29),vec3(.42,.60,.64),clamp(lit*.92+.16*band,0.,1.));
  float red=smoothstep(.10,.48,dye.r-max(dye.g,dye.b));base=mix(base,vec3(.45,.12,.17),red*.84);
  float cool=smoothstep(.045,.23,dye.b-dye.r);
  if(material!=5)base=mix(base,vec3(.25,.42,.50)*(.79+.42*lit),cool*.63);
  base=mix(base,vec3(.929,.902,.659),warm*.69);
  float ao=clamp((depth-min(min(l,r),min(t,b)))/max(1.,depth)*6.4,0.,1.);
  float shade=smoothstep(.20,.64,lit+warm*.23);
  base*=(.60+.53*above)*mix(.60,1.13,shade)*mix(.68,1.,smoothstep(.18,.84,level))*mix(1.,.65,ao);
  base=mix(base,vec3(.16,.24,.25),farFog*.64);
  if(edge>threshold)base=clamp(base*1.24+vec3(.034),0.,1.);
  gl_FragColor=vec4(base,float(glyph)/255.);
 }`;

const detailShader=`${common}
 uniform sampler2D detailColor;uniform sampler2D detailDepth;uniform sampler2D detailMeta;
 void main(){
  vec2 center=cellCenter();vec3 rgb=vec3(0.);float value=0.;float nearest=1.;vec2 picked=safeUV(center);
  for(int i=0;i<5;i++){
   vec2 d=i==0?vec2(0.):i==1?vec2(.32,.29):i==2?vec2(-.32,.29):i==3?vec2(.32,-.29):vec2(-.32,-.29);
   vec2 uv=safeUV(center+d*cell);float raw=texture2D(detailDepth,uv).x;
   if(raw>=.999999||linearDepth(raw)>linearDepth(texture2D(sceneDepth,uv).x)+.055)continue;
   vec4 c=texture2D(detailColor,uv);float v=(i==0?1.4:1.)*c.a;
   if(v>.01){rgb+=c.rgb*v;value+=v;if(raw<nearest){nearest=raw;picked=uv;}}
  }
  if(value<=.01){gl_FragColor=vec4(0.);return;}
  vec3 at=worldAt(picked,nearest),pix=display(rgb/value);
  float y=inkLuma(pix),variant=stableHash(floor(at*vec3(10.,8.,10.)));
  float intensity=clamp((y-.29)*1.89+.32,0.,.999);
  int tag=int(floor(texture2D(detailMeta,picked).b*255.+.5));if(tag==0)tag=${InkId.fx};
  int glyph=chooseGlyph(tag,int(intensity*5.),variant);
  vec3 iron=mix(vec3(.29,.29,.31),vec3(.96,.94,.88),smoothstep(.12,.95,intensity));
  vec3 ink=mix(iron,pix,clamp(.26+length(pix-y)*2.18,.26,.94));
  if(tag==${InkId.character})ink=mix(ink,vec3(.88,.88,.81),.14*(1.-smoothstep(1.2,2.4,value)));
  gl_FragColor=vec4(ink,float(glyph)/255.);
 }`;

const outputShader=`varying vec2 screenUV;
 uniform sampler2D worldCells;uniform sampler2D detailCells;uniform sampler2D fontAtlas;uniform sampler2D sceneDepth;
 uniform vec2 resolution;uniform vec2 worldCell;uniform vec2 detailCell;uniform vec2 worldOffset;uniform vec2 detailOffset;
 uniform int debugMode;
 vec4 lookup(sampler2D cells,vec2 p){ivec2 hi=textureSize(cells,0)-1;return texelFetch(cells,clamp(ivec2(floor(p))+1,ivec2(0),hi),0);}
 float mark(float glyph,vec2 f){
  vec2 tile=vec2(mod(glyph,8.),floor(glyph/8.));
  float x=clamp((f.x-.033)/.934,0.,1.),y=clamp((1.-f.y-.025)/.95,0.,1.);
  float space=step(.033,f.x)*step(f.x,.967)*step(.025,f.y)*step(f.y,.975);
  return texture2D(fontAtlas,(tile+vec2(x,y)*.999)/8.).r*space;
 }
 void main(){
  vec2 w=(gl_FragCoord.xy+worldOffset)/worldCell,d=(gl_FragCoord.xy+detailOffset)/detailCell;
  vec4 a=lookup(worldCells,w);
  if(debugMode>0){gl_FragColor=vec4(a.rgb,1.);return;}
  float g=floor(a.a*255.+.5);
  vec3 tint=a.rgb;
  vec3 background=vec3(.0549,.0392,.0431)+max(vec3(0.),tint-vec3(.14))*.093;
  float depth=texture2D(sceneDepth,screenUV).x;
  if(depth>=.999999&&g<=0.)background=mix(vec3(.0549,.0392,.0431),vec3(.086,.123,.147),smoothstep(.35,.92,screenUV.y)*.64);
  vec3 color=mix(background,tint,mark(g,fract(w)));
  vec4 actor=lookup(detailCells,d);float fg=floor(actor.a*255.+.5);
  if(fg>0.){float shape=mark(fg,fract(d));color=mix(color,mix(background*.64,actor.rgb,.10),.97);color=mix(color,actor.rgb,shape);}
  vec2 edge=screenUV-.5;float vignette=1.-smoothstep(.20,.73,length(edge*vec2(1.,.88)))*.38;
  gl_FragColor=vec4(color*vignette,1.);
 }`;

function target(depth=false,count=1){
 const t=new T.WebGLRenderTarget(1,1,{depthBuffer:depth,stencilBuffer:false,magFilter:T.NearestFilter,minFilter:T.NearestFilter,count});
 if(depth)t.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
 return t;
}
const modes={final:0,depth:1,normal:2,edges:3,material:4};
const smoothOffset=(p:number,size:number)=>((p%size)+size)%size;

/** World MRT (radiance + normal/material + depth), isolated actors/effects,
 * two tiny cell-classification targets, then a native-resolution atlas blit. */
export class AsciiPipeline{
 readonly capture={value:0};
 private world=target(true,2);private details=target(true,2);private low=target();private fine=target();
 private font=buildInkAtlas();private scene=new T.Scene();private camera=new T.Camera();
 private geometry=new T.PlaneGeometry(2,2);private quad:T.Mesh;
 private clearColor=new T.Color();private size=new T.Vector2();private inverse=new T.Matrix4();private lamp=new T.Vector2();
 private worldCell=new T.Vector2();private detailCell=new T.Vector2();private worldOffset=new T.Vector2();private detailOffset=new T.Vector2();
 private data={sceneDepth:{value:this.world.depthTexture},sceneColor:{value:this.world.texture},sceneMeta:{value:this.world.textures[1]},
  resolution:{value:this.size}, inverseVP:{value:this.inverse},lamp:{value:this.lamp},lampRadius:{value:7},exposure:{value:1.2},
  nearPlane:{value:.1},farPlane:{value:140},contrast:{value:1},threshold:{value:.35},debugMode:{value:0}};
 private lowMat=this.material(worldShader,{...this.data,cell:{value:this.worldCell},offset:{value:this.worldOffset}});
 private fineMat=this.material(detailShader,{...this.data,cell:{value:this.detailCell},offset:{value:this.detailOffset},detailColor:{value:this.details.texture},detailDepth:{value:this.details.depthTexture},detailMeta:{value:this.details.textures[1]}});
 private finalMat=this.material(outputShader,{...this.data,worldCell:{value:this.worldCell},detailCell:{value:this.detailCell},worldOffset:{value:this.worldOffset},detailOffset:{value:this.detailOffset},
  worldCells:{value:this.low.texture},detailCells:{value:this.fine.texture},fontAtlas:{value:this.font}});
 private all=[this.lowMat,this.fineMat,this.finalMat];
 lastMode=0;
 constructor(private renderer:T.WebGLRenderer){this.quad=new T.Mesh(this.geometry,this.finalMat);this.quad.frustumCulled=false;this.scene.add(this.quad);}
 private material(fragmentShader:string,uniforms:Record<string,T.IUniform>){return new T.ShaderMaterial({vertexShader:quad,fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped:false});}
 private pass(target:T.WebGLRenderTarget|null,material:T.ShaderMaterial){this.quad.material=material;this.renderer.setRenderTarget(target);this.renderer.render(this.scene,this.camera);}
 draw(scene:T.Scene,camera:T.PerspectiveCamera,player:Point,settings:InkPreferences,scale:number,fx:readonly T.Material[],detailRatio?:number){
  const device=this.renderer.getDrawingBufferSize(this.size),w=device.x,h=device.y;
  if(w<2||h<2)return;
  const widthFactor=Math.max(.57,w/1180)*settings.cell;
  const cameraZoom=T.MathUtils.clamp(Math.tan(Math.PI*46/360)/Math.tan(camera.fov*Math.PI/360),.86,1.15);
  this.worldCell.set(Math.max(5,Math.round(11*widthFactor*cameraZoom)),Math.max(8,Math.round(17*widthFactor*cameraZoom)));
  this.detailCell.set(Math.max(3,Math.round(4*widthFactor*cameraZoom)),Math.max(4,Math.round(6*widthFactor*cameraZoom)));
  // Anchor offset to camera translation (not time). World-space hashes below
  // independently keep punctuation stable on the same surface while panning.
  const pixelPerUnit=h/(Math.tan(camera.fov*Math.PI/360)*57.0);
  this.worldOffset.set(smoothOffset(camera.position.x*pixelPerUnit,this.worldCell.x),smoothOffset(-camera.position.z*pixelPerUnit*.71,this.worldCell.y));
  this.detailOffset.set(smoothOffset(camera.position.x*pixelPerUnit,this.detailCell.x),smoothOffset(-camera.position.z*pixelPerUnit*.71,this.detailCell.y));
  this.world.setSize(Math.max(2,Math.round(w*scale)),Math.max(2,Math.round(h*scale)));
  const dScale=detailRatio??Math.max(.69,scale);
  this.details.setSize(Math.max(2,Math.round(w*dScale)),Math.max(2,Math.round(h*dScale)));
  this.low.setSize(Math.ceil(w/this.worldCell.x)+2,Math.ceil(h/this.worldCell.y)+2);
  this.fine.setSize(Math.ceil(w/this.detailCell.x)+2,Math.ceil(h/this.detailCell.y)+2);
  this.inverse.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
  this.lamp.set(player.x,player.z);
  this.data.nearPlane.value=camera.near;this.data.farPlane.value=camera.far;
  this.data.exposure.value=this.renderer.toneMappingExposure;this.data.lampRadius.value=settings.light;
  this.data.contrast.value=settings.contrast;this.data.threshold.value=settings.edge;this.data.debugMode.value=this.lastMode=modes[settings.mode];
  const layers=camera.layers.mask,background=scene.background;const shadows=this.renderer.shadowMap;
  const shadowAuto=shadows.autoUpdate,shadowDirty=shadows.needsUpdate;
  const renderer=this.renderer,oldColor=renderer.getClearColor(this.clearColor),oldAlpha=renderer.getClearAlpha();
  const oldDepth=fx.map(m=>m.depthWrite);
  this.capture.value=1;
  try{
   camera.layers.set(0);renderer.setRenderTarget(this.world);renderer.render(scene,camera);
   // Scene background must not populate the character mask. FX depth writes
   // are scoped to this pass so the old renderer remains unchanged.
   if(!this.lastMode){
    for(const material of fx)material.depthWrite=true;
    scene.background=null;camera.layers.set(1);shadows.autoUpdate=false;shadows.needsUpdate=false;
    renderer.setClearColor(0x000000,0);renderer.setRenderTarget(this.details);renderer.render(scene,camera);
   }
   this.pass(this.low,this.lowMat);
   if(!this.lastMode)this.pass(this.fine,this.fineMat);
   this.pass(null,this.finalMat);
  }finally{
   this.capture.value=0;camera.layers.mask=layers;scene.background=background;
   shadows.autoUpdate=shadowAuto;shadows.needsUpdate=shadowDirty;
   renderer.setClearColor(oldColor,oldAlpha);renderer.setRenderTarget(null);
   fx.forEach((m,i)=>{m.depthWrite=oldDepth[i];});
  }
 }
 dispose(){for(const t of [this.world,this.details,this.low,this.fine])t.dispose();for(const m of this.all)m.dispose();this.font.dispose();this.geometry.dispose();}
}
