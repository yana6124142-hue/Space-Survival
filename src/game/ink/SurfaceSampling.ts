/** Radiance may be smoothed only within the representative surface. A sample
 * across a riverbank or behind a thin post must not tint the cell's ridge. */
export const surfaceSampling = /* glsl */ `
 struct Surface {
  vec2 uv;
  float rawDepth;
  float depth;
  int tag;
  vec3 normal;
  vec3 color;
 };

 int materialTag(vec4 meta){return int(floor(meta.b*255.+.5));}
 int surfaceFamily(int tag){
  int material=tag%16;
  // Ground stone and soil are lithological changes, not geometry boundaries.
  return tag>=16&&(material==1||material==3)?19:tag;
 }

 Surface readSurface(vec2 uv){
  vec4 meta=texture2D(sceneMeta,uv);
  float raw=texture2D(sceneDepth,uv).x;
  return Surface(uv,raw,linearDepth(raw),materialTag(meta),fromOct(meta.rg),texture2D(sceneColor,uv).rgb);
 }

 Surface representative(vec2 center, vec2 span){
  vec2 uv=safeUV(center);
  float best=texture2D(sceneDepth,uv).x;
  if(best>=.999999){
   // Empty-center recovery: four cardinal taps preserve a thin rail but
   // never replace a perfectly valid center with nearer unrelated geometry.
   for(int i=0;i<4;i++){
    vec2 d=i==0?vec2(-span.x,0.):i==1?vec2(span.x,0.):i==2?vec2(0.,-span.y):vec2(0.,span.y);
    vec2 q=safeUV(center+d);
    float depth=texture2D(sceneDepth,q).x;
    if(depth<best){best=depth;uv=q;}
   }
  }
  return readSurface(uv);
 }

 vec3 radianceMean(Surface center,vec2 radius){
  vec3 mean=center.color*2.;
  float weight=2.;
  for(int i=0;i<4;i++){
   vec2 offset=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.)*radius;
   Surface s=readSurface(safeUV(center.uv*resolution+offset));
   if(s.rawDepth>=.999999||surfaceFamily(s.tag)!=surfaceFamily(center.tag))continue;
   float dz=abs(s.depth-center.depth)/max(1.,center.depth);
   float w=(1.-smoothstep(.007,.035,dz))*smoothstep(.58,.93,dot(s.normal,center.normal));
   mean+=s.color*w;
   weight+=w;
  }
  return mean/weight;
 }

 struct EdgeSignal {
  vec2 gradient;
  float stepDepth;
  float proximity;
  float waterLip;
  float junction;
 };

 vec4 geometryBits(vec4 tags){return step(15.5,tags);}
 vec4 waterBits(vec4 tags){return 1.-step(.5,abs(mod(tags,16.)-5.));}

 EdgeSignal readEdge(vec2 p,vec2 span,Surface s){
  vec2 x=vec2(span.x,0.),y=vec2(0.,span.y);
  float l=depthAt(p-x),r=depthAt(p+x),b=depthAt(p-y),t=depthAt(p+y);
  float lb=depthAt(p-span),rt=depthAt(p+span),lt=depthAt(p-x+y),rb=depthAt(p+x-y);
  float normalizeDepth=1./max(1.,s.depth);
  vec2 zGradient=vec2(2.*(r-l)+rt+rb-lt-lb,2.*(t-b)+rt+lt-rb-lb)*(.25*normalizeDepth);
  vec4 ml=texture2D(sceneMeta,safeUV(p-x)),mr=texture2D(sceneMeta,safeUV(p+x));
  vec4 mb=texture2D(sceneMeta,safeUV(p-y)),mt=texture2D(sceneMeta,safeUV(p+y));
  vec4 normals=vec4(length(fromOct(ml.rg)-s.normal),length(fromOct(mr.rg)-s.normal),length(fromOct(mb.rg)-s.normal),length(fromOct(mt.rg)-s.normal));
  vec2 nGradient=normals.yw-normals.xz;
  vec4 tags=floor(vec4(ml.b,mr.b,mb.b,mt.b)*255.+.5);
  vec4 geometry=geometryBits(tags);
  vec2 join=geometry.yw-geometry.xz;
  float junction=length(join);
  float curvature=abs((l+r+b+t)*.25-s.depth)*normalizeDepth;
  bool ground=s.tag>=16;
  bool water=s.tag%16==5;
  vec2 grad=zGradient*(.48+6.8*smoothstep(.003,.045,curvature))+nGradient*(ground?.25:.70);
  if(junction>.1&&!water)grad+=normalize(join)*.56;
  vec4 wet=waterBits(tags);
  // Water-height changes at a shore need a weaker cue than solid rock lips.
  float shore=water?(1.-dot(wet,vec4(.25))):0.;
  float approach=max(0.,(s.depth-min(min(l,r),min(b,t)))*normalizeDepth);
  return EdgeSignal(grad,curvature,approach,shore,junction);
 }
`;
