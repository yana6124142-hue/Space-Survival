import {nightSurfaces} from './NightSurfaces';
import {edgeGLSL,nightRampGLSL} from '../InkAtlas';
import {nightMaterials} from './NightInk';
import {common} from './SharedGLSL';
import {surfaceSampling} from './SurfaceSampling';

export const worldShader=`${common}
 layout(location=1) out vec4 asciiPaper;
 layout(location=2) out vec4 asciiMix;
 uniform bool colorInk;
 uniform bool nightInk;
 uniform int debugMode;
 ${edgeGLSL}
 ${surfaceSampling}
 ${nightSurfaces}
 ${nightMaterials}
 ${nightRampGLSL}
 vec3 matDebug(int m){
  if(m==1)return vec3(.88,.70,.53);if(m==2)return vec3(.82,.32,.22);if(m==3)return vec3(.64,.43,.18);
  if(m==4)return vec3(.28,.62,.34);if(m==5)return vec3(.17,.53,.80);if(m==6)return vec3(.58,.39,.82);
  if(m==7)return vec3(.76,.60,.44);if(m==8)return vec3(.90,.62,.20);return vec3(.06,.08,.10);
 }
 void main(){
  asciiMix=vec4(0.);
  vec2 p=cellCenter(),span=cell*.43;
  Surface surface=representative(p,span);
  if(surface.rawDepth>=.999999){
   asciiPaper=vec4(.086,.133,.161,1.);
   gl_FragColor=(debugMode==0||debugMode>4)?vec4(.055,.039,.043,0.):vec4(.035,.042,.050,1.);
   return;
  }
  bool ground=surface.tag>=16;
  int tag=nightInk?nightTag(surface.tag):surface.tag;
  int material=tag%16;
  if(material==11)material=6;
  vec3 normal=surface.normal;
  float depth=surface.depth;
  vec3 at=worldAt(surface.uv,surface.rawDepth);
  float variant=ground?.44:stableHash(floor(at*vec3(.43,.59,.43)));
  vec3 sampleColor=surface.color,mean=radianceMean(surface,span*.68);
  EdgeSignal geom=readEdge(surface.uv*resolution,span,surface);
  vec2 grad=geom.gradient;
  float edge=length(grad);
  float contourThreshold=nightInk&&!ground?threshold*.78:threshold;
  bool contour=edge>contourThreshold&&(ground?(geom.stepDepth>.0021||geom.junction>.1||material==5):true);
  if(debugMode>0&&debugMode<5){vec3 v=vec3(0.);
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
  float glow=nightInk?lampPool(at,normal):0.;
  float density=nightInk?nightLane(material,ground,at,lit,above,glow):clamp(level*5.-.40,0.,4.);
  if(nightInk)variant=stableHash(floor(at*vec3(1.52,1.76,1.52)));
  int lane=int(density),glyph=chooseGlyph(material,lane,variant);
  int next=chooseGlyph(material,lane+1,variant);
  if(nightInk){
   int family=ground&&nightTrail(at)>.52?8:material;
   glyph=nightGlyph(family,lane,variant);next=nightGlyph(family,lane+1,variant);
  }
  float mixStroke=smoothstep(.24,.82,fract(density));
  if(contour&&(!nightInk||material!=5)){
   next=edgeGlyph(grad);
   mixStroke=smoothstep(contourThreshold,contourThreshold+.22,edge)*(nightInk?(ground?.59:.73):1.);
  }
  asciiMix=vec4(float(next)/255.,mixStroke,0.,1.);
  vec3 rockA=vec3(.353,.322,.314),rockB=vec3(.847,.831,.784);
  vec3 dye=display(mix(sampleColor,mean,.69));
  float ao=clamp(geom.proximity*8.0,0.,1.);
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
   base=mix(base,vec3(.42,.59,.58),smoothstep(.23,1.,geom.waterLip)*.32);
  }else{
   float cool=smoothstep(.055,.26,dye.b-dye.r);
   if(!ground&&material!=4)base=mix(base,vec3(.29,.49,.60)*(.69+.31*light),cool*.73);
   base=mix(base,vec3(.929,.902,.659),warm*(material==4?.25:.65));
  }
  base=mix(base,vec3(.23,.33,.34),farFog*(material==5?.31:.59));
  if(nightInk){nightPalette(tag,at,normal,dye,lit,geom.proximity,depth,glow,base,paper);}
  else if(colorInk){
   vec3 shadow=vec3(.24,.37,.42), highlight=vec3(.68,.84,.89), substrate=vec3(.044,.079,.105);
   if(material==2){shadow=vec3(.30,.34,.52);highlight=vec3(.77,.73,.98);substrate=vec3(.076,.064,.123);}
   if(material==3){
    float moss=smoothstep(.42,.82,bed*.42+mass*.58);
    shadow=mix(vec3(.49,.34,.20),vec3(.21,.40,.25),moss);
    highlight=mix(vec3(.93,.71,.43),vec3(.56,.83,.46),moss);
    substrate=mix(vec3(.117,.074,.038),vec3(.047,.115,.068),moss);
   }
   if(material==4){shadow=vec3(.24,.42,.22);highlight=vec3(.61,.94,.45);substrate=vec3(.049,.114,.063);}
   if(material==5){shadow=vec3(.16,.42,.58);highlight=vec3(.33,.92,.96);substrate=vec3(.035,.17,.24);}
   if(material==6){shadow=vec3(.28,.46,.55);highlight=vec3(.43,.88,.95);substrate=vec3(.056,.099,.138);}
   if(material==7){shadow=vec3(.46,.28,.14);highlight=vec3(.94,.67,.36);substrate=vec3(.123,.068,.035);}
   float face=mix(.61,1.,above)*mix(1.,.53,ao);
   vec3 natural=mix(shadow,highlight,light*.83)*face;
   if(material==5)natural=mix(shadow,highlight,.12+geom.waterLip*.27+band*.08);
   else natural=mix(natural,clamp(natural+(dye-vec3(inkLuma(dye)))*.66,0.,1.),.48);
   base=mix(base,natural,.82);
   base=mix(base,vec3(.98,.82,.53)*face,warm*(material==5?.06:.26));
   paper=mix(paper,substrate,material==5?.91:.83)*mix(.63,1.17,above);
   paper=mix(paper,vec3(.075,.105,.14),farFog*.52);
  }
  if(contour){base=mix(base,clamp(base*1.36+vec3(.026),0.,1.),mixStroke*(nightInk?.74:material==5?.60:1.));}
  if(ground&&material!=5){float foot=1.-smoothstep(.27,1.12,length((at.xz-lamp-vec2(.12,.17))*vec2(1.,1.20)));base*=1.-.74*foot;paper*=1.-.30*foot;}
  // Paper is cell-constant, never the old color image under the glyphs.
  asciiPaper=vec4(paper,nightInk?float(tag)/255.:1.);
  gl_FragColor=vec4(base,float(glyph)/255.);
 }`;
