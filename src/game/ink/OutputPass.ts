import {waterInkGLSL} from './WaterInk';
import {InkId} from '../InkCapture';
import {depthFunction,glowEncoding,visibility} from './SharedGLSL';

export const outputShader=`varying vec2 screenUV;
 uniform sampler2D silhouette;uniform sampler2D detailRadiance;uniform sampler2D worldCells;uniform sampler2D worldPaper;uniform sampler2D worldMix;uniform sampler2D detailCells;uniform sampler2D fontAtlas;uniform sampler2D glow;uniform sampler2D sceneDepth;
 uniform vec2 resolution;uniform vec2 worldCell;uniform vec2 detailCell;uniform vec2 worldOffset;uniform vec2 detailOffset;
 uniform int debugMode;
 uniform bool renderGlow;
 uniform bool nightInk;
 uniform sampler2D sceneMeta;
 uniform sampler2D sceneColor;
 uniform mat4 inverseVP;
 uniform float inkTime;
 uniform vec2 lamp;
 uniform float lampRadius;
 uniform float nearPlane;uniform float farPlane;
 ${depthFunction}
 ${glowEncoding}
 ${visibility}
 ${waterInkGLSL}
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
  if(debugMode>0&&debugMode<5){gl_FragColor=vec4(a.rgb,1.);return;}
  float g=floor(a.a*255.+.5);
  vec3 tint=a.rgb;
  vec3 background=lookup(worldPaper,w).rgb;
  float depth=texture2D(sceneDepth,screenUV).x;
  if(depth>=.999999&&g<=0.)background=mix(vec3(.086,.133,.161),vec3(.098,.158,.171),smoothstep(.35,.92,screenUV.y)*.48);
  vec2 stroke=lookup(worldMix,w).rg;
  float coverage=mix(mark(g,fract(w)),mark(floor(stroke.r*255.+.5),fract(w)),stroke.g);
  vec3 color=mix(background,tint,coverage);
  if(nightInk&&debugMode==0){
   float surfaceTag=readTag(texture2D(sceneMeta,screenUV));
   bool water=mod(surfaceTag,16.)==${InkId.water}.;
   if(water&&depth<.999999){
    vec4 p=inverseVP*vec4(screenUV*2.-1.,depth*2.-1.,1.);
    color=waterInk(p.xyz/max(.001,p.w),inkTime,lamp,lampRadius,coverage);
   }
  }
  vec4 actor=lookup(detailCells,d);float fg=floor(actor.a*255.+.5);
  vec3 mask=texture2D(silhouette,screenUV).rgb;
  vec4 halo=renderGlow?lookup(glow,d):vec4(0.);
  vec3 light=halo.a>0.&&decodeGlowDepth(halo.a)<linearDepth(depth)+.17?halo.rgb:vec3(0.);
  float tag=floor(mask.b*255.+.5);
  if(debugMode==5){
   if(tag==${InkId.grass}.){gl_FragColor=vec4(.035,.043,.052,1.);return;}
   vec3 key=tag==${InkId.enemy}.?vec3(.98,.22,.31):tag==${InkId.character}.?vec3(.91,.90,.72):tag==${InkId.loot}.?vec3(1.,.72,.21):vec3(.24,.78,.88);
   gl_FragColor=vec4(mask.r>.5?key:mask.g>.5?vec3(.30,.37,.42):vec3(.035,.043,.052),1.);return;
  }
  if(debugMode==6){gl_FragColor=vec4(light,1.);return;}
  color+=light*(.27+.10*coverage)*(1.-color*.56);
  color=mix(color,vec3(.026,.018,.021),mask.g);
  if(mask.r>.01){
   if(tag==${InkId.grass}.){
    vec4 blade=texture2D(detailRadiance,screenUV);
    vec3 ground=texture2D(sceneColor,screenUV).rgb;
    float shade=mix(.69,1.16,smoothstep(.015,.19,dot(ground,vec3(.21,.72,.07))));
    color=mix(color,blade.rgb*shade+light*vec3(.25,.19,.11),blade.a*.91);
   }else if(solidDetail(tag)){
    vec3 interior=tag==10.?vec3(.30,.040,.066):tag==11.?vec3(.28,.17,.041):vec3(.14,.126,.126);
    if(nightInk){
     interior=tag==${InkId.enemy}.?vec3(.13,.065,.074):tag==${InkId.loot}.?vec3(.24,.146,.037):vec3(.090,.105,.14);
    }
    float shape=mark(fg,fract(d));
    color=mix(color,mix(interior+actor.rgb*.16,actor.rgb,shape*.89),mask.r);
   }else if(tag==${InkId.lamp}.){
    vec3 amber=texture2D(detailRadiance,screenUV).rgb;
    color=mix(color,mix(vec3(1.,.61,.23),vec3(1.,.94,.72),max(amber.g,mark(fg,fract(d))*.65)),.97);
   }else if(tag==${InkId.emissive}.){
    float core=fg>0.?mark(fg,fract(d)):0.;
    color=mix(color,max(actor.rgb,vec3(.88,.78,.57)),.47+.53*core);
   }else if(fg>0.)color=mix(color,actor.rgb,mark(fg,fract(d))*.98);
  }
  vec2 edge=screenUV-.5;float vignette=1.-smoothstep(.20,.73,length(edge*vec2(1.,.88)))*.38;
  gl_FragColor=vec4(color*vignette,1.);
 }`;
