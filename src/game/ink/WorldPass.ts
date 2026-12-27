import {edgeGLSL} from '../InkAtlas';
import {common} from './SharedGLSL';
import {surfaceSampling} from './SurfaceSampling';

export const worldShader=`${common}
 layout(location=1) out vec4 asciiPaper;
 uniform int debugMode;
 ${edgeGLSL}
 ${surfaceSampling}
 vec3 matDebug(int m){
  if(m==1)return vec3(.88,.70,.53);if(m==2)return vec3(.82,.32,.22);if(m==3)return vec3(.64,.43,.18);
  if(m==4)return vec3(.28,.62,.34);if(m==5)return vec3(.17,.53,.80);if(m==6)return vec3(.58,.39,.82);
  if(m==7)return vec3(.76,.60,.44);if(m==8)return vec3(.90,.62,.20);return vec3(.06,.08,.10);
 }
 void main(){
  vec2 p=cellCenter(),span=cell*.43;
  Surface surface=representative(p,span);
  if(surface.rawDepth>=.999999){
   asciiPaper=vec4(.086,.133,.161,1.);
   gl_FragColor=(debugMode==0||debugMode>4)?vec4(.055,.039,.043,0.):vec4(.035,.042,.050,1.);
   return;
  }
  bool ground=surface.tag>=16;
  int material=surface.tag%16;
  if(material==11)material=6;
  vec3 normal=surface.normal;
  float depth=surface.depth;
  vec3 at=worldAt(surface.uv,surface.rawDepth);
  float variant=stableHash(floor(at*vec3(.78,.89,.78)));
  vec3 sampleColor=surface.color,mean=radianceMean(surface,span*.68);
  EdgeSignal geom=readEdge(surface.uv*resolution,span,surface);
  vec2 grad=geom.gradient;
  float edge=length(grad);
  bool contour=edge>threshold&&(ground?(geom.stepDepth>.0021||geom.junction>.1||material==5):true);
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
  int glyph=contour?edgeGlyph(grad):chooseGlyph(material,int(clamp(level*5.,0.,4.)),variant);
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
  if(contour){base=clamp(base*1.36+vec3(.026),0.,1.);if(material==5)base*=.85;}
  if(ground&&material!=5){float foot=1.-smoothstep(.27,1.12,length((at.xz-lamp-vec2(.12,.17))*vec2(1.,1.20)));base*=1.-.74*foot;paper*=1.-.30*foot;}
  // Paper is cell-constant, never the old color image under the glyphs.
  asciiPaper=vec4(paper,1.);
  gl_FragColor=vec4(base,float(glyph)/255.);
 }`;
