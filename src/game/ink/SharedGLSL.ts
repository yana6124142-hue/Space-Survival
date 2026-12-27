import {rampGLSL} from '../InkAtlas';
import {InkId} from '../InkCapture';

export const depthFunction = /* glsl */ `
 float linearDepth(float d){return (nearPlane*farPlane)/(farPlane-(farPlane-nearPlane)*d);}
`;

export const glowEncoding = /* glsl */ `
 // Reserve zero as the empty seed. Quantization is about .22 scene units.
 float encodeGlowDepth(float d){return (1.+clamp(d/54.,0.,1.)*254.)/255.;}
 float decodeGlowDepth(float d){return max(0.,d*255.-1.)*54./254.;}
`;

export const visibility = /* glsl */ `
 float readTag(vec4 meta){return floor(meta.b*255.+.5);}
 bool solidDetail(float tag){return (tag>=${InkId.character}.&&tag<=${InkId.loot}.)||tag==${InkId.metal}.;}
 bool inFront(float a,float b){return a<.999999&&linearDepth(a)<linearDepth(b)+.064;}
`;


export const quad=`varying vec2 screenUV;void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const common=`
 uniform sampler2D sceneDepth;uniform sampler2D sceneColor;uniform sampler2D sceneMeta;
 uniform vec2 resolution;uniform vec2 cell;uniform vec2 offset;
 uniform float nearPlane;uniform float farPlane;uniform float exposure;
 uniform mat4 inverseVP;uniform vec2 lamp;uniform float lampRadius;uniform float contrast;uniform float threshold;
 varying vec2 screenUV;
 vec2 safeUV(vec2 pixel){return clamp(pixel/resolution,.5/resolution,1.-.5/resolution);}
 ${depthFunction}
 vec2 cellCenter(){return (floor(gl_FragCoord.xy)-.5)*cell-offset;}
 float depthAt(vec2 p){return linearDepth(texture2D(sceneDepth,safeUV(p)).x);}
 vec3 worldAt(vec2 uv,float d){vec4 v=inverseVP*vec4(uv*2.-1.,d*2.-1.,1.);return v.xyz/max(1e-5,v.w);}
 vec3 fromOct(vec2 e){vec2 f=e*2.-1.;vec3 n=vec3(f,1.-abs(f.x)-abs(f.y));float t=max(-n.z,0.);n.xy+=vec2(n.x>=0.?-t:t,n.y>=0.?-t:t);return normalize(n);}
 float inkLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 vec3 display(vec3 rgb){rgb=max(vec3(0.),rgb)*exposure;return pow(rgb/(rgb+.46),vec3(.47));}
 float stableHash(vec3 cell){vec3 p3=fract(cell*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 ${rampGLSL}
`;
