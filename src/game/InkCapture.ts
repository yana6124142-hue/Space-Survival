/** Material tags written alongside the lit scene, independent of texture/lighting. */
export const InkId={sky:0,stone:1,wall:2,earth:3,leaf:4,water:5,metal:6,wood:7,fx:8,character:9} as const;
export type InkMode='final'|'depth'|'normal'|'edges'|'material';
export type InkPreferences={enabled:boolean;cell:number;contrast:number;edge:number;light:number;particles:number;mode:InkMode};
export const inkDefaults:InkPreferences={enabled:true,cell:1,contrast:1.12,edge:.35,light:7,particles:1,mode:'final'};
export function inkPreferences(raw?:Partial<InkPreferences>|null):InkPreferences{
 const scalar=(n:unknown,d:number,lo:number,hi:number)=>typeof n==='number'&&Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):d;
 return {enabled:raw?.enabled!==false,cell:scalar(raw?.cell,1,.67,1.65),contrast:scalar(raw?.contrast,1.12,.65,1.75),
  edge:scalar(raw?.edge,.35,.16,.95),light:scalar(raw?.light,7,2,15),particles:scalar(raw?.particles,1,0,1.6),
  mode:raw?.mode&&['final','depth','normal','edges','material'].includes(raw.mode)?raw.mode:'final'};
}
export type CaptureSwitch={value:number};
export const offCapture:CaptureSwitch={value:0};

/** Store a small integer tag in the integral part of vertex red. Legacy color
 * is restored in the vertex shader before lighting or texture operations. */
export const encodeTint=(red:number,id:number)=>red*.99+id;
export const captureHeader=`uniform float inkCapture;
 layout(location = 1) out highp vec4 asciiSurface;
 vec4 surfaceData(vec3 normal,float tag){
   vec3 n=normal/max(.001,abs(normal.x)+abs(normal.y)+abs(normal.z));
   vec2 o=n.xy;if(n.z<0.)o=(1.-abs(o.yx))*vec2(o.x>=0.?1.:-1.,o.y>=0.?1.:-1.);
   return vec4(o*.5+.5,tag/255.,1.);
 }
`;
