import {InkId} from '../InkCapture';
import {common, depthFunction, glowEncoding, visibility} from './SharedGLSL';

export const detailShader = /* glsl */ `${common}
 ${visibility}
 ${glowEncoding}
 uniform sampler2D detailColor;
 uniform sampler2D detailDepth;
 uniform sampler2D detailMeta;
 uniform bool renderGlow;
 uniform bool nightInk;
 layout(location=1) out vec4 emission;

 const vec2 offsets[5]=vec2[5](vec2(0.),vec2(.32,.29),vec2(-.32,.29),vec2(.32,-.29),vec2(-.32,-.29));

 vec3 characterInk(int tag,vec3 pixel,float y,float intensity){
  vec3 iron=mix(vec3(.29,.29,.31),vec3(.96,.94,.88),smoothstep(.12,.95,intensity));
  vec3 ink=mix(iron,pixel,clamp(.26+length(pixel-y)*2.18,.26,.94));
  if(tag==${InkId.character}){
   if(nightInk){
    float plane=smoothstep(.16,.97,intensity);
    float seams=smoothstep(.096,.43,pixel.r-max(pixel.g,pixel.b));
    vec3 armor=mix(vec3(.29,.33,.40),vec3(.95,.94,.86),plane);
    return mix(armor,vec3(.81,.25,.23)*(.59+plane*.41),seams);
   }
   float badge=smoothstep(.07,.32,pixel.r-max(pixel.g,pixel.b));
   return mix(mix(vec3(.53,.55,.60),vec3(.97,.95,.86),smoothstep(.20,.94,intensity)),vec3(.98,.26,.32),badge);
  }
  if(tag==${InkId.enemy}&&nightInk){
   vec3 plate=mix(vec3(.23,.15,.20),vec3(.93,.52,.42),smoothstep(.16,.91,intensity));
   return mix(plate,pixel,.23);
  }
  if(tag==${InkId.lamp})return vec3(1.,.83,.48);
  if(tag==${InkId.enemy})return mix(vec3(.63,.15,.22),vec3(1.,.59,.51),smoothstep(.16,.94,intensity));
  if(tag==${InkId.loot}&&nightInk)return mix(vec3(.49,.33,.13),vec3(.94,.78,.38),smoothstep(.16,.96,intensity));
  if(tag==${InkId.loot})return mix(vec3(.70,.45,.13),vec3(1.,.87,.41),intensity);
  if(tag==${InkId.emissive})return mix(pixel/max(.33,max(pixel.r,max(pixel.g,pixel.b))),vec3(1.,.99,.90),.65);
  if(tag==${InkId.fx})return mix(ink,vec3(1.,.95,.76),.24);
  return ink;
 }

 void main(){
  vec2 center=cellCenter();
  vec3 samples[5];
  int tags[5];
  float weights[5];
  float nearest=1.;
  float score=1e6;
  int winner=0;
  vec2 picked=safeUV(center);
  emission=vec4(0.);
  for(int i=0;i<5;i++){
   weights[i]=0.;
   tags[i]=-1;
   samples[i]=vec3(0.);
   vec2 uv=safeUV(center+offsets[i]*cell);
   float raw=texture2D(detailDepth,uv).x;
   if(!inFront(raw,texture2D(sceneDepth,uv).x))continue;
   vec4 c=texture2D(detailColor,uv);
   if(c.a<.015)continue;
   float depth=linearDepth(raw);
   int tag=int(readTag(texture2D(detailMeta,uv)));
   if(tag==${InkId.grass})continue;
   if(tag==0)tag=${InkId.fx};
   samples[i]=c.rgb;
   tags[i]=tag;
   weights[i]=c.a*(i==0?1.9:1.);
   // Coverage at the cell center wins among neighbors at nearly equal depths.
   float priority=depth+(i==0?0.:.19);
   if(priority<score){score=priority;winner=i;picked=uv;nearest=raw;}
   if(renderGlow&&(tag==${InkId.emissive}||tag==${InkId.lamp})&&depth<54.&&(emission.a==0.||depth<decodeGlowDepth(emission.a))){
    vec3 hue=display(c.rgb);
    float value=max(hue.r,max(hue.g,hue.b));
    emission=vec4(hue/max(.15,value)*smoothstep(.12,.73,value)*(tag==${InkId.lamp}?.56:1.),encodeGlowDepth(depth));
   }
  }
  if(nearest>=1.){gl_FragColor=vec4(0.);return;}
  int tag=tags[winner];
  vec3 mean=vec3(0.);float total=0.;
  for(int i=0;i<5;i++){
   if(tags[i]!=tag)continue;
   mean+=samples[i]*weights[i];total+=weights[i];
  }
  vec3 pixel=display(mean/max(.01,total));
  vec3 at=worldAt(picked,nearest);
  float y=inkLuma(pixel),variant=stableHash(floor(at*vec3(10.,8.,10.)));
  float intensity=clamp((y-.29)*1.89+.32,0.,.999);
  int ramp=tag==${InkId.enemy}?9:tag==${InkId.loot}?6:(tag==${InkId.emissive}||tag==${InkId.lamp})?8:tag;
  int glyph=chooseGlyph(ramp,int(intensity*5.),variant);
  gl_FragColor=vec4(characterInk(tag,pixel,y,intensity),float(glyph)/255.);
 }`;

export const silhouetteShader = /* glsl */ `
 varying vec2 screenUV;
 uniform sampler2D sceneDepth;
 uniform sampler2D detailDepth;
 uniform sampler2D detailColor;
 uniform sampler2D detailMeta;
 uniform vec2 outlineUV;
 uniform float nearPlane;
 uniform float farPlane;
 ${depthFunction}
 ${visibility}

 const vec2 directions[8]=vec2[8](
  vec2(1.,0.),vec2(.7071,.7071),vec2(0.,1.),vec2(-.7071,.7071),
  vec2(-1.,0.),vec2(-.7071,-.7071),vec2(0.,-1.),vec2(.7071,-.7071)
 );
 void main(){
  float world=texture2D(sceneDepth,screenUV).x;
  float fg=texture2D(detailDepth,screenUV).x;
  if(inFront(fg,world)){
   float tag=readTag(texture2D(detailMeta,screenUV));
   float alpha=solidDetail(tag)?texture2D(detailColor,screenUV).a:1.;
   gl_FragColor=vec4(alpha,0.,tag/255.,1.);
   return;
  }
  float outline=0.;
  for(int i=0;i<8;i++){
   vec2 uv=clamp(screenUV+directions[i]*outlineUV,vec2(0.),vec2(1.));
   float tag=readTag(texture2D(detailMeta,uv));
   if(!solidDetail(tag))continue;
   if(inFront(texture2D(detailDepth,uv).x,min(world,texture2D(sceneDepth,uv).x))){outline=max(outline,texture2D(detailColor,uv).a);if(outline>.99)break;}
  }
  gl_FragColor=vec4(0.,outline,0.,1.);
 }`;
