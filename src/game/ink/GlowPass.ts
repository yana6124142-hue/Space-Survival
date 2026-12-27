import {depthFunction,glowEncoding} from './SharedGLSL';

/** Small halo in fine-cell space, not a full-resolution blur. Both source and
 * destination must be visible. In particular, a projectile behind a wall must
 * not leak light through it or make a neon border on top of the blocker. */
export const glowShader = /* glsl */ `
 uniform sampler2D sources;
 uniform sampler2D sceneDepth;
 uniform vec2 cell;
 uniform vec2 offset;
 uniform vec2 resolution;
 uniform float nearPlane;
 uniform float farPlane;
 ${depthFunction}
 ${glowEncoding}

 const ivec2 taps[13]=ivec2[13](
  ivec2(0),ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1),
  ivec2(1,1),ivec2(-1,1),ivec2(1,-1),ivec2(-1,-1),
  ivec2(2,0),ivec2(-2,0),ivec2(0,2),ivec2(0,-2)
 );
 void main(){
  ivec2 id=ivec2(gl_FragCoord.xy),size=textureSize(sources,0);
  vec2 uv=((vec2(id)-.5)*cell-offset)/resolution;
  uv=clamp(uv,.5/resolution,1.-.5/resolution);
  float dstDepth=linearDepth(texture2D(sceneDepth,uv).x);
  vec3 sum=vec3(0.);
  float furthest=0.;
  for(int i=0;i<13;i++){
   ivec2 q=id+taps[i];
   if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,size)))continue;
   vec4 seed=texelFetch(sources,q,0);
   if(seed.a==0.||decodeGlowDepth(seed.a)>dstDepth+.17)continue;
   float w=i==0?.44:i<5?.21:i<9?.11:.044;
   sum+=seed.rgb*w;
   furthest=max(furthest,seed.a);
  }
  gl_FragColor=vec4(min(sum,vec3(1.)),furthest);
 }`;
