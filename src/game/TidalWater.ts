import * as T from 'three';
import {captureHeader,InkId,offCapture,type CaptureSwitch} from './InkCapture';
import {hills,riverZ,riverWidth,LANDSCAPE_GLSL} from './Landscape';

export class TidalWater{
 readonly clock={value:0};
 readonly material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:this.clock,inkCapture:offCapture},
 vertexShader:`varying vec2 worldXZ;void main(){worldXZ=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`${captureHeader}uniform float time;varying vec2 worldXZ;${LANDSCAPE_GLSL}
 float glyph(vec2 f){
  f=fract(f)-.5;
  return max((1.-smoothstep(.05,.115,abs(f.y+.09)))*(1.-smoothstep(.16,.31,abs(f.x))), (1.-smoothstep(.025,.085,abs(f.y-.12)))*(1.-smoothstep(.07,.19,abs(f.x+.06))));
 }
 void main(){
  vec2 p=worldXZ;float bank=abs(p.y-riverZ(p.x))/riverWidth(p.x);
  float bridge=smoothstep(1.35,1.57,abs(p.x-bridgeX(p.x)));
  float interior=(1.-smoothstep(.87,1.06,bank))*bridge;
  if(inkCapture>.5){
   if(interior<.39)discard;
   float bands=.5+.5*sin(p.x*.59+p.y*.86);
   asciiSurface=surfaceData(vec3(0.,1.,0.),${InkId.water}.);
   gl_FragColor=vec4(mix(vec3(.015,.075,.112),vec3(.032,.17,.22),bands*.48+bank*.16),1.);
   return;
  }
  vec2 flow=vec2(p.x*4.3+time*1.7,(p.y-riverZ(p.x))*5.5+sin(p.x*2.+time)*.27);
  float cell=fract(sin(dot(floor(flow),vec2(17.7,91.3)))*42421.7);
  float waves=glyph(flow)*smoothstep(.37,.82,cell);
  float foam=smoothstep(.64,.96,bank)*smoothstep(.43,.68,sin(p.x*3.1+p.y*1.3+time*2.)*.5+.5);
  float current=pow(.5+.5*sin(p.x*.77+sin(p.y*.81)*2.-time*1.5),4.);
  vec3 col=vec3(.014,.059,.082)+vec3(.033,.127,.136)*(waves*.56+foam*.85+current*.60);
  asciiSurface=surfaceData(vec3(0.,1.,0.),${InkId.water}.);
  gl_FragColor=vec4(col,interior*(.47+.25*waves+.13*foam));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
 constructor(capture:CaptureSwitch=offCapture){this.material.uniforms.inkCapture=capture;}
 mesh(i:number,j:number,size:number){
  const left=i*size,top=j*size;
  const p:number[]=[],index:number[]=[];const n=42,w=8;
  for(let a=0;a<=n;a++){
   const x=left+size*a/n,c=riverZ(x),span=riverWidth(x)*1.09;
   const lo=Math.max(c-span,top),hi=Math.min(c+span,top+size);
   for(let b=0;b<=w;b++){
    const z=lo+Math.max(0,hi-lo)*b/w;
    p.push(x,hills(x,z)-.29,z);
    if(a<n&&b<w){const id=a*(w+1)+b;index.push(id,id+1,id+w+1,id+1,id+w+2,id+w+1);}
   }
  }
  // Do not add a draw call for chunks the river never touches.
  if(!p.some((z,k)=>k%3===2&&z>=top&&z<top+size&&Math.abs(z-riverZ(p[k-2]))<riverWidth(p[k-2])))return;
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(index);
  const mesh=new T.Mesh(geo,this.material);mesh.renderOrder=1;return mesh;
 }
}
