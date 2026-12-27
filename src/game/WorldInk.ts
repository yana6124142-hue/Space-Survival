import * as T from 'three';
import {captureHeader,InkId,offCapture,type CaptureSwitch} from './InkCapture';
import {LANDSCAPE_GLSL} from './Landscape';

// Pixel glyphs packed into one texture used by every depth-tested surface.
const letters=[
 ['000','000','000','000','010'],['000','000','010','000','010'],['000','000','111','000','000'],['001','001','010','100','100'],
 ['000','010','111','010','000'],['101','111','101','111','101'],['111','101','101','101','111'],['110','001','010','000','010'],
 ['100','100','010','001','001'],['000','101','010','101','000'],['100','010','001','010','100'],['001','010','100','010','001'],
 ['111','100','111','001','111'],['101','111','111','101','101'],['010','101','111','101','101'],['010','001','111','100','010']
];
export function inkTexture(){
 const size=64,bytes=new Uint8Array(size*size*4);
 letters.forEach((rows,i)=>rows.forEach((row,y)=>[...row].forEach((pixel,x)=>{
  for(let v=0;v<2;v++)for(let u=0;u<2;u++){
   const at=4*((i%4*16+5+x*2+u)+(Math.floor(i/4)*16+3+(4-y)*2+v)*size);
   bytes[at]=bytes[at+1]=bytes[at+2]=pixel==='1'?255:0;bytes[at+3]=255;
  }
 })));
 const tex=new T.DataTexture(bytes,size,size);tex.magFilter=T.NearestFilter;tex.minFilter=T.LinearMipMapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}

export function worldInk<M extends T.MeshLambertMaterial|T.MeshBasicMaterial>(mat:M,texture:T.Texture,mode:'ground'|'surface'|'spark',capture:CaptureSwitch=offCapture,effectTag:number=InkId.fx){
 mat.customProgramCacheKey=()=>`world-ink-v5:${mode}:${effectTag}`;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.inkAtlas={value:texture};shader.uniforms.inkCapture=capture;
  shader.vertexShader=`varying vec3 glyphWorld; varying vec3 glyphLocal; varying float glyphId;\n`+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
  glyphId=${mode==='spark'?effectTag:mode==='ground'?InkId.earth:InkId.stone}.;
  ${mode==='surface'?`#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    float encodedId=floor(vColor.r);if(encodedId>=1.){glyphId=encodedId;vColor.r=(vColor.r-encodedId)/.99;}
  #endif`:''}
  `).replace('#include <begin_vertex>',`#include <begin_vertex>
  vec4 inkP=vec4(position,1.);
  #ifdef USE_INSTANCING
    inkP=instanceMatrix*inkP;
  #endif
  glyphWorld=(modelMatrix*inkP).xyz;
  glyphLocal=position;`);
  shader.fragmentShader=`${captureHeader}uniform sampler2D inkAtlas; varying vec3 glyphWorld; varying vec3 glyphLocal; varying float glyphId;\n${mode==='ground'?LANDSCAPE_GLSL:''}\n`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec3 p=glyphWorld;
  vec3 normalW=normalize(cross(dFdx(p),dFdy(p)));
  vec3 n=abs(normalW);float mid=glyphId;
  vec2 uv=n.y>=max(n.x,n.z)?p.xz:n.x>n.z?p.zy:p.xy;
  ${mode==='spark'?'vec2 grid=glyphLocal.xy*2.7+.5;':`vec2 grid=uv*${mode==='ground'?'4.1':'3.65'};`}
  ${mode==='ground'?`float sw=sin(p.x*.24+p.z*.41)*sin(p.z*.28-p.x*.1);grid.x+=sin(p.z*1.4+p.x*.12)*(.11+.22*abs(sw));grid.y+=sin(p.x*.77+p.z*.21)*.20;`:''}
  vec2 cell=floor(grid);
  float r=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
  float m=sin(p.x*.61+p.z*.19+sin(p.z*.38)*2.1)*.5+.5;
  float g=floor(r*16.);
  ${mode==='ground'?`float vein=abs(p.z-riverZ(p.x));
    float river=riverWidth(p.x);
    float water=(1.-smoothstep(river*.70,river+.52,vein))*smoothstep(1.1,1.63,abs(p.x-bridgeX(p.x)));
    float track=(1.-smoothstep(.66,1.71,abs(p.x-routeX(p.xz))))*(1.-water);
    float moss=smoothstep(.10,.61,sin(p.x*.17+p.z*.19+sin(p.z*.22)*2.)*.56+sin(p.z*.52-p.x*.44)*.26+sw*.33)*(1.-track);
    float slate=pow(.5+.5*sin(p.x*.26+p.z*.51+sin(p.x*.66)*1.5),2.);
    float gravel=(.29+.77*m+.28*slate);
    float crust=smoothstep(.10,.87,(sin(p.z*.59+sin(p.x*.69)*.95)+sin(p.x*.52-p.z*.34)*.61)*.33+.48);
    mid=water>.45?5.:track>.42||slate>.88||(moss<=.74&&normalW.y>.65&&crust>.65)?1.:3.;
    g=moss>.38?(r>.31?3.:8.):m>.66?floor(r*5.):floor(r*16.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.077,.119,.046)*(.48+gravel),moss*.64);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.098,.068,.043)*gravel,track*.79);
    if(track>.65)g=r>.6?10.:r>.35?2.:0.;
    if(water>.4)g=r>.78?15.:r>.43?2.:0.;
    diffuseColor.rgb=mix(diffuseColor.rgb*(.53+.62*m+.17*moss+.18*slate),vec3(.018,.046,.060)*(.63+.64*m),water*.88);
    float bank=1.-smoothstep(.03,.38,abs(vein-river));
    diffuseColor.rgb+=bank*vec3(.023,.054,.058)+water*vec3(.009,.037,.045)*pow(m,4.);`:''}
  vec2 charUV=(vec2(mod(g,4.),floor(g/4.))+(fract(grid)*.92+.04))/4.;
  float sharp=1.-smoothstep(.24,.96,max(fwidth(grid.x),fwidth(grid.y)));
  float mark=inkCapture>.5?0.:textureGrad(inkAtlas,charUV,dFdx(grid)*.25,dFdy(grid)*.25).r*sharp;
  asciiSurface=surfaceData(normalW,mid${mode==='ground'?'+16.':''});
  if(inkCapture<.5)diffuseColor.rgb*= ${mode==='ground'?'.58+r*.26+mark*(1.45+m*.47+moss*2.00+track*.54)':mode==='surface'?'.62+r*.29+mark*2.40':'.5+mark*1.6'};
  ${mode==='spark'?'if(inkCapture<.5)diffuseColor.a *= .7+mark*.3;':''}
  `);
 };
 return mat;
}

/** A flat warning ring keeps its old material; in the fine buffer it is tagged
 * as FX so its ramp uses punctuation rather than a character silhouette. */
export function tagInkEffect(mat:T.MeshBasicMaterial,capture:CaptureSwitch){
 mat.customProgramCacheKey=()=> 'ascii-telegraph-v1';
 mat.onBeforeCompile=shader=>{
  shader.uniforms.inkCapture=capture;
  shader.fragmentShader=captureHeader+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   asciiSurface=surfaceData(vec3(0.,1.,0.),${InkId.fx}.);`);
 };
}
