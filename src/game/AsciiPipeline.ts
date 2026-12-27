import * as T from 'three';
import {buildInkAtlas,edgeGLSL,rampGLSL} from './InkAtlas';
import {InkId,inkCellSize,type InkPreferences} from './InkCapture';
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
 layout(location=1) out vec4 asciiPaper;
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
   asciiPaper=vec4(.086,.133,.161,1.);gl_FragColor=debugMode==0?vec4(.055,.039,.043,0.):vec4(.035,.042,.050,1.);return;
  }
  int tagged=int(floor(meta.b*255.+.5));bool ground=tagged>=16;int material=tagged%16;if(material==11)material=6;
  vec3 normal=fromOct(meta.rg);float depth=linearDepth(raw);
  vec3 at=worldAt(uv,raw);
  float variant=stableHash(floor(at*vec3(.78,.89,.78)));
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
  vec4 ml=texture2D(sceneMeta,safeUV(p-vec2(s.x,0.))),mr=texture2D(sceneMeta,safeUV(p+vec2(s.x,0.)));
  vec4 mb=texture2D(sceneMeta,safeUV(p-vec2(0.,s.y))),mt=texture2D(sceneMeta,safeUV(p+vec2(0.,s.y)));
  float nl=length(fromOct(ml.rg)-normal),nr=length(fromOct(mr.rg)-normal);
  float nb=length(fromOct(mb.rg)-normal),nt=length(fromOct(mt.rg)-normal);
  vec2 ng=vec2(nr-nl,nt-nb);
  // Distinguish a real silhouette from a continuous slope in the heightfield.
  // Geometry category discontinuities, including a ledge at equal depth, also
  // supply a signed tangent. Ground color/ink transitions are not lip edges.
  vec4 tags=floor(vec4(ml.b,mr.b,mb.b,mt.b)*255.+.5);
  vec4 surf=step(15.5,tags);
  vec2 junction=vec2(surf.y-surf.x,surf.w-surf.z);
  float stepDepth=abs((l+r+b+t)*.25-depth)/max(1.,depth);
  vec2 grad=zg*(.48+6.8*smoothstep(.003,.045,stepDepth))+ng*(ground?.25:.70);
  if(length(junction)>.1&&material!=5)grad+=normalize(junction)*.56;
  float edge=length(grad);
  bool contour=edge>threshold&&(ground?(stepDepth>.0021||length(junction)>.1||material==5):true);
  if(debugMode>0){vec3 v=vec3(0.);
   if(debugMode==1)v=vec3(1.-smoothstep(2.,68.,depth));
   if(debugMode==2)v=normal*.5+.5;
   if(debugMode==3)v=contour?mix(vec3(.20,.13,.09),vec3(1.,.77,.44),clamp(edge,0.,1.)):vec3(edge*.32);
   if(debugMode==4)v=matDebug(material);
   asciiPaper=vec4(v,1.);gl_FragColor=vec4(v,1.);return;
  }
  float above=smoothstep(.20,.92,normal.y);
  float farFog=smoothstep(20.,66.,depth),warm=(1.-smoothstep(.8,lampRadius,length(at.xz-lamp)))*(.69+.31*above);
  float bed=sin(at.x*.36+sin(at.z*.38)*1.87)*.5+.5;
  float mass=smoothstep(.07,.93,(sin(at.z*.52+sin(at.x*.62)*.73)+sin(at.x*.42-at.z*.32)*.58)*.31+.48);
  float band=sin(at.z*1.38+at.x*.18+sin(at.x*.53)*1.12)*.5+.5;
  float lit=inkLuma(display(mean));
  float level=(lit-.25)*contrast*.48+.53+(above-.55)*.18+(bed-.47)*.15+(mass-.36)*.28;
  if(material==1||material==3)level+=.035+(band-.44)*.21;
  if(material==5)level=.30+lit*.28+band*.10;
  level+=warm*.13-farFog*.16;
  int glyph=contour?edgeGlyph(grad):chooseGlyph(material,int(clamp(level*5.,0.,4.)),variant);
  vec3 rockA=vec3(.353,.322,.314),rockB=vec3(.847,.831,.784);
  vec3 dye=display(mix(sampleColor,mean,.69));
  float ao=clamp((depth-min(min(l,r),min(t,b)))/max(1.,depth)*8.0,0.,1.);
  float light=clamp(.18+lit*.75+mass*.23+band*.09+above*.19,0.,1.);
  vec3 paper=vec3(.0549,.0392,.0431);
  vec3 base=mix(rockA,rockB,light);
  if(ground)base*=mix(.90,1.03,above)*mix(1.,.55,ao);
  else{
   base*=mix(.56,1.06,above)*mix(1.,.64,ao);
   paper=mix(paper,vec3(.10,.086,.081),above*.78);
   if(material==2||material==6)base=mix(base,dye*.95,.20);
  }
  if(material==4){base=mix(vec3(.353,.110,.133),vec3(.65,.36,.34),light*.79);paper=mix(paper,vec3(.17,.055,.067),.29);}
  if(material==5){
   paper=mix(vec3(.086,.133,.161),vec3(.149,.227,.235),band*.42);
   base=mix(vec3(.17,.27,.32),vec3(.34,.53,.56),lit*.64+band*.12);
  }else{
   float cool=smoothstep(.055,.26,dye.b-dye.r);
   if(!ground&&material!=4)base=mix(base,vec3(.29,.49,.60)*(.69+.31*light),cool*.73);
   base=mix(base,vec3(.929,.902,.659),warm*(material==4?.25:.65));
  }
  base=mix(base,vec3(.23,.33,.34),farFog*(material==5?.31:.59));
  if(contour){base=clamp(base*1.36+vec3(.026),0.,1.);if(material==5)base*=.85;}
  if(ground&&material!=5){float foot=1.-smoothstep(.27,1.12,length((at.xz-lamp-vec2(.12,.17))*vec2(1.,1.20)));base*=1.-.74*foot;paper*=1.-.30*foot;}
  // Paper is cell-constant, never the old color image under the glyphs.
  asciiPaper=vec4(paper,1.);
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
  int glyph=chooseGlyph(tag==10?9:tag==11?6:tag,int(intensity*5.),variant);
  vec3 iron=mix(vec3(.29,.29,.31),vec3(.96,.94,.88),smoothstep(.12,.95,intensity));
  vec3 ink=mix(iron,pix,clamp(.26+length(pix-y)*2.18,.26,.94));
  if(tag==${InkId.character}){
   float badge=smoothstep(.08,.33,pix.r-max(pix.g,pix.b));
   ink=mix(mix(vec3(.53,.55,.60),vec3(.97,.95,.86),smoothstep(.20,.94,intensity)),vec3(.98,.26,.32),badge);
  }
  if(tag==${InkId.enemy})ink=mix(vec3(.63,.15,.22),vec3(1.,.59,.51),smoothstep(.16,.94,intensity));
  if(tag==${InkId.loot})ink=mix(vec3(.70,.45,.13),vec3(1.,.87,.41),intensity);
  if(tag==${InkId.fx})ink=mix(ink,vec3(1.,.95,.76),.51);
  gl_FragColor=vec4(ink,float(glyph)/255.);
 }`;

const silhouetteShader=`varying vec2 screenUV;
 uniform sampler2D sceneDepth;uniform sampler2D detailDepth;uniform sampler2D detailMeta;
 uniform vec2 outlineUV;uniform float nearPlane;uniform float farPlane;
 float linearDepth(float d){return (nearPlane*farPlane)/(farPlane-(farPlane-nearPlane)*d);}
 float tagAt(vec2 uv){return floor(texture2D(detailMeta,uv).b*255.+.5);}
 void main(){
  vec2 uv=screenUV;float z=linearDepth(texture2D(sceneDepth,uv).x);
  float f=texture2D(detailDepth,uv).x;
  if(f<.999999&&linearDepth(f)<z+.064){gl_FragColor=vec4(1.,0.,tagAt(uv)/255.,1.);return;}
  float outline=0.;
  for(int i=0;i<8;i++){
   float a=float(i)*.785398;vec2 q=clamp(uv+vec2(cos(a),sin(a))*outlineUV,vec2(0.),vec2(1.));
   float tag=tagAt(q);
   if((tag>=9.||tag==6.)&&linearDepth(texture2D(detailDepth,q).x)<min(z,linearDepth(texture2D(sceneDepth,q).x))+.064){outline=1.;break;}
  }
  gl_FragColor=vec4(0.,outline,0.,1.);
 }`;

const outputShader=`varying vec2 screenUV;
 uniform sampler2D silhouette;uniform sampler2D worldCells;uniform sampler2D worldPaper;uniform sampler2D detailCells;uniform sampler2D fontAtlas;uniform sampler2D sceneDepth;
 uniform vec2 resolution;uniform vec2 worldCell;uniform vec2 detailCell;uniform vec2 worldOffset;uniform vec2 detailOffset;
 uniform int debugMode;
 vec4 lookup(sampler2D cells,vec2 p){ivec2 hi=textureSize(cells,0)-1;return texelFetch(cells,clamp(ivec2(floor(p))+1,ivec2(0),hi),0);}
 float mark(float glyph,vec2 f){
  vec2 tile=vec2(mod(glyph,8.),floor(glyph/8.));
  float x=clamp((f.x-.10)/.80,0.,1.),y=clamp((1.-f.y-.092)/.816,0.,1.);
  float space=step(.10,f.x)*step(f.x,.90)*step(.092,f.y)*step(f.y,.908);
  return texture2D(fontAtlas,(tile+vec2(x,y)*.999)/8.).r*space;
 }
 void main(){
  vec2 w=(gl_FragCoord.xy+worldOffset)/worldCell,d=(gl_FragCoord.xy+detailOffset)/detailCell;
  vec4 a=lookup(worldCells,w);
  if(debugMode>0){gl_FragColor=vec4(a.rgb,1.);return;}
  float g=floor(a.a*255.+.5);
  vec3 tint=a.rgb;
  vec3 background=lookup(worldPaper,w).rgb;
  float depth=texture2D(sceneDepth,screenUV).x;
  if(depth>=.999999&&g<=0.)background=mix(vec3(.086,.133,.161),vec3(.098,.158,.171),smoothstep(.35,.92,screenUV.y)*.48);
  vec3 color=mix(background,tint,mark(g,fract(w)));
  vec4 actor=lookup(detailCells,d);float fg=floor(actor.a*255.+.5);
  vec3 mask=texture2D(silhouette,screenUV).rgb;
  if(mask.g>.5)color=vec3(.026,.018,.021);
  if(mask.r>.5){
   float tag=floor(mask.b*255.+.5);
   if(tag>=9.||tag==6.){
    vec3 interior=tag==10.?vec3(.30,.040,.066):tag==11.?vec3(.28,.17,.041):vec3(.14,.126,.126);
    float shape=mark(fg,fract(d));
    color=mix(interior+actor.rgb*.16,actor.rgb,shape*.89);
   }else if(fg>0.)color=mix(color,actor.rgb,mark(fg,fract(d))*.98);
  }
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
 private world=target(true,2);private details=target(true,2);private low=target(false,2);private fine=target();private mask=target();
 private font=buildInkAtlas();private scene=new T.Scene();private camera=new T.Camera();
 private geometry=new T.PlaneGeometry(2,2);private quad:T.Mesh;
 private clearColor=new T.Color();private size=new T.Vector2();private inverse=new T.Matrix4();private lamp=new T.Vector2();
 private outlineUV=new T.Vector2();private worldCell=new T.Vector2();private detailCell=new T.Vector2();private worldOffset=new T.Vector2();private detailOffset=new T.Vector2();
 private data={sceneDepth:{value:this.world.depthTexture},sceneColor:{value:this.world.texture},sceneMeta:{value:this.world.textures[1]},
  resolution:{value:this.size}, inverseVP:{value:this.inverse},lamp:{value:this.lamp},lampRadius:{value:7},exposure:{value:1.2},
  nearPlane:{value:.1},farPlane:{value:140},contrast:{value:1},threshold:{value:.35},debugMode:{value:0}};
 private lowMat=this.material(worldShader,{...this.data,cell:{value:this.worldCell},offset:{value:this.worldOffset}});
 private fineMat=this.material(detailShader,{...this.data,cell:{value:this.detailCell},offset:{value:this.detailOffset},detailColor:{value:this.details.texture},detailDepth:{value:this.details.depthTexture},detailMeta:{value:this.details.textures[1]}});
 private maskMat=this.material(silhouetteShader,{...this.data,detailDepth:{value:this.details.depthTexture},detailMeta:{value:this.details.textures[1]},outlineUV:{value:this.outlineUV}});
 private finalMat=this.material(outputShader,{...this.data,silhouette:{value:this.mask.texture},worldCell:{value:this.worldCell},detailCell:{value:this.detailCell},worldOffset:{value:this.worldOffset},detailOffset:{value:this.detailOffset},
  worldCells:{value:this.low.texture},worldPaper:{value:this.low.textures[1]},detailCells:{value:this.fine.texture},fontAtlas:{value:this.font}});
 private all=[this.lowMat,this.fineMat,this.maskMat,this.finalMat];
 lastMode=0;
 constructor(private renderer:T.WebGLRenderer){this.quad=new T.Mesh(this.geometry,this.finalMat);this.quad.frustumCulled=false;this.scene.add(this.quad);}
 private material(fragmentShader:string,uniforms:Record<string,T.IUniform>){return new T.ShaderMaterial({vertexShader:quad,fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped:false});}
 private pass(target:T.WebGLRenderTarget|null,material:T.ShaderMaterial){this.quad.material=material;this.renderer.setRenderTarget(target);this.renderer.render(this.scene,this.camera);}
 draw(scene:T.Scene,camera:T.PerspectiveCamera,player:Point,settings:InkPreferences,scale:number,fx:readonly T.Material[],detailRatio?:number){
  const device=this.renderer.getDrawingBufferSize(this.size),w=device.x,h=device.y;
  if(w<2||h<2)return;
  const dpr=this.renderer.getPixelRatio(),[cw,ch]=inkCellSize(settings.cell);
  this.worldCell.set(Math.round(cw*dpr),Math.round(ch*dpr));
  this.detailCell.set(Math.round(Math.max(3,cw*.51)*dpr),Math.round(Math.max(4,ch*.51)*dpr));
  // Anchor offset to camera translation (not time). World-space hashes below
  // independently keep punctuation stable on the same surface while panning.
  const pixelPerUnit=h/(Math.tan(camera.fov*Math.PI/360)*57.0);
  this.worldOffset.set(Math.floor(smoothOffset(camera.position.x*pixelPerUnit,this.worldCell.x)),Math.floor(smoothOffset(-camera.position.z*pixelPerUnit*.71,this.worldCell.y)));
  this.detailOffset.set(Math.floor(smoothOffset(camera.position.x*pixelPerUnit,this.detailCell.x)),Math.floor(smoothOffset(-camera.position.z*pixelPerUnit*.71,this.detailCell.y)));
  this.world.setSize(Math.max(2,Math.round(w*scale)),Math.max(2,Math.round(h*scale)));
  const dScale=detailRatio??Math.max(.69,scale);
  this.details.setSize(Math.max(2,Math.round(w*dScale)),Math.max(2,Math.round(h*dScale)));
  this.mask.setSize(this.details.width,this.details.height);
  this.outlineUV.set(2*dpr/w,2*dpr/h);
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
   if(!this.lastMode){this.pass(this.fine,this.fineMat);this.pass(this.mask,this.maskMat);}
   this.pass(null,this.finalMat);
  }finally{
   this.capture.value=0;camera.layers.mask=layers;scene.background=background;
   shadows.autoUpdate=shadowAuto;shadows.needsUpdate=shadowDirty;
   renderer.setClearColor(oldColor,oldAlpha);renderer.setRenderTarget(null);
   fx.forEach((m,i)=>{m.depthWrite=oldDepth[i];});
  }
 }
 dispose(){for(const t of [this.world,this.details,this.low,this.fine,this.mask])t.dispose();for(const m of this.all)m.dispose();this.font.dispose();this.geometry.dispose();}
}
