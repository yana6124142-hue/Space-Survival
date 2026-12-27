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

 float nightTrail(vec3 p){
  return 1.-smoothstep(.67,1.59,abs(p.x-routeX(p.xz)));
 }

 float nightLane(int m,bool ground,vec3 p,float lit,float above,float glow){
  float textureBand=ruggedness(p.xz);
  if(m==5)return clamp(.035+abs(textureBand)*.46+glow*.5,0.,1.3);
  if(ground){
   float path=nightTrail(p);
   float field=foliageField(p.xz);
   float rock=smoothstep(.13,.48,textureBand)*(.55+(m==1?.19:.04));
   float land=.12+rock*1.55+(1.-field)*.65+(1.-above)*.58;
   return clamp(mix(land,1.15+abs(textureBand)*1.42,path)+glow*.98,0.,4.);
  }
  return clamp(.66+lit*2.65+textureBand*.74+above*.60+glow*.81,0.,4.);
 }


 void nightPalette(int tag,vec3 p,vec3 normal,vec3 dye,float lit,float curvature,
                   float depth,float glow,out vec3 ink,out vec3 paper){
  int m=tag%16;
  float face=.55+.45*smoothstep(.13,.92,normal.y);
  float h=clamp((lit-.21)*1.19,0.,1.);
  float relief=1.-clamp(curvature*5.,0.,.35);
  paper=nightPaper(tag);
  if(m==5){
   ink=vec3(.16,.34,.49);
   return;
  }
  if(tag>=16){
   float field=smoothstep(.23,.78,foliageField(p.xz));
   float trail=nightTrail(p);
   vec3 shade=m==1?vec3(.249,.257,.290):vec3(.198,.265,.171);
   vec3 top=m==1?vec3(.445,.443,.496):vec3(.324,.406,.235);
   ink=mix(mix(shade,top,h*.63+field*.16),mix(vec3(.34,.273,.193),vec3(.54,.438,.292),h),trail*.95)*face*relief;
   paper=mix(paper*(.88+field*.23),vec3(.102,.080,.052),trail*.88);
  }else{
   vec3 shade=vec3(.31,.278,.345),top=vec3(.61,.555,.67);
   if(m==2){shade=vec3(.302,.230,.187);top=vec3(.67,.53,.40);}
   if(m==4){shade=vec3(.164,.302,.201);top=vec3(.36,.60,.35);}
   if(m==6){shade=vec3(.205,.318,.391);top=vec3(.49,.72,.81);}
   if(m==7){shade=vec3(.339,.230,.133);top=vec3(.66,.473,.266);}
   vec3 originalTint=dye-vec3(inkLuma(dye));
   ink=clamp(mix(shade,top,h)*face*relief+originalTint*.22,0.,1.);
   paper*=mix(.70,1.16,face)*relief;
  }
  // Add warm light without replacing the distinguishing material hues.
  ink=mix(ink,ink*vec3(1.25,1.08,.84)+vec3(.24,.14,.057),glow*.77);
  paper+=vec3(.074,.050,.024)*glow;
  float farFade=smoothstep(24.,70.,depth);
  ink=mix(ink,vec3(.15,.20,.26),farFade*.34);
  paper=mix(paper,vec3(.051,.066,.095),farFade*.37);
 }
`;
