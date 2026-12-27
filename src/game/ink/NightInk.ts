import {LANDSCAPE_GLSL} from '../Landscape';

/** Night materials mix measured scene lighting with material-specific inks.
 * The vignette stays separate; lighting here is evaluated on the 3D surface. */
export const nightMaterials=/* glsl */ `
 ${LANDSCAPE_GLSL}

 float foliageField(vec2 p){
  return .51+.22*sin(p.x*.34+sin(p.y*.25)*1.54)+.17*cos(p.y*.42-p.x*.23)+.11*sin(p.x*.95+p.y*.64);
 }

 float ruggedness(vec2 p){
  return sin(p.x*.59+sin(p.y*.83)*.68)*.35+cos(p.y*.91-p.x*.58)*.26+sin(p.x*1.89+p.y*.72)*.17;
 }

 float lampPool(vec3 p,vec3 normal){
  float distanceToLamp=length(p.xz-lamp);
  float spread=max(1.8,lampRadius*.46);
  return exp(-distanceToLamp*distanceToLamp/(spread*spread))*(.44+.56*max(0.,normal.y));
 }

 float nightLane(int m,bool ground,vec3 p,float lit,float above,float glow){
  float textureBand=ruggedness(p.xz);
  if(m==5)return clamp(.035+abs(textureBand)*.46+glow*.5,0.,1.3);
  if(ground){
   float path=1.-smoothstep(.66,1.78,abs(p.x-routeX(p.xz)));
   float field=foliageField(p.xz);
   float rock=smoothstep(.13,.48,textureBand)*(.55+(m==1?.19:.04));
   return clamp(.18+path*1.9+rock*2.2+(1.-field)*.53+glow*1.3+(1.-above)*.67,0.,4.);
  }
  return clamp(.66+lit*2.65+textureBand*.74+above*.60+glow*.81,0.,4.);
 }


 void nightPalette(int m,bool ground,vec3 p,vec3 normal,vec3 dye,float lit,float curvature,
                   float depth,float glow,out vec3 ink,out vec3 paper){
  float face=.40+.60*smoothstep(.13,.92,normal.y);
  float h=clamp((lit-.21)*1.19,0.,1.);
  float relief=1.-clamp(curvature*6.,0.,.45);
  float chroma=ruggedness(p.xz)*.5+.5;
  if(m==5){
   paper=vec3(.034,.049,.082);
   ink=mix(vec3(.14,.26,.37),vec3(.53,.72,.86),glow*.42);
   ink=mix(ink,vec3(.79,.74,.54),glow*.28);
   return;
  }
  if(ground){
   float field=smoothstep(.23,.78,foliageField(p.xz));
   float trail=1.-smoothstep(.59,1.49,abs(p.x-routeX(p.xz)));
   paper=mix(vec3(.043,.057,.086),vec3(.048,.075,.071),field*.75);
   vec3 mineral=mix(vec3(.20,.274,.35),vec3(.38,.49,.54),h*.55+chroma*.25);
   ink=mix(mineral,mix(vec3(.24,.29,.35),vec3(.48,.53,.58),h),trail*.58);
   ink*=mix(.83,1.14,normal.y)*relief;
  }else{
   vec3 shade=vec3(.173,.205,.260),top=vec3(.57,.67,.72);
   if(m==2){shade=vec3(.16,.21,.27);top=vec3(.58,.64,.68);}
   if(m==4){shade=vec3(.145,.245,.194);top=vec3(.38,.64,.47);}
   if(m==6){shade=vec3(.19,.27,.34);top=vec3(.56,.74,.82);}
   if(m==7){shade=vec3(.27,.21,.17);top=vec3(.59,.49,.37);}
   vec3 originalTint=dye-vec3(inkLuma(dye));
   ink=clamp(mix(shade,top,h)*face*relief+originalTint*(m==6?.42:.26),0.,1.);
   paper=mix(vec3(.036,.047,.070),shade,.13*face);
  }
  // Filmic, local warm light on the actual surface, not a radial HUD overlay.
  ink=mix(ink,vec3(.92,.75,.47)*mix(.51,1.,face),glow*.71);
  paper+=vec3(.095,.066,.033)*glow;
  float farFade=smoothstep(24.,70.,depth);
  ink=mix(ink,vec3(.14,.19,.26),farFade*.36);
  paper=mix(paper,vec3(.051,.066,.095),farFade*.42);
 }
`;
