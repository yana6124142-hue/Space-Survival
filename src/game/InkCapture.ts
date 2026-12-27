/** Material tags written alongside the lit scene, independent of texture/lighting. */
export const InkId={sky:0,stone:1,wall:2,earth:3,leaf:4,water:5,metal:6,wood:7,fx:8,character:9,enemy:10,loot:11,emissive:12,grass:13,lamp:14} as const;
export type InkMode='final'|'depth'|'normal'|'edges'|'material'|'silhouette'|'emission';
export type InkPreferences={enabled:boolean;color?:boolean;style?:'night'|'color';cell:number;contrast:number;edge:number;light:number;particles:number;mode:InkMode};
export const inkDefaults:InkPreferences={enabled:true,color:true,style:'night',cell:6,contrast:1.12,edge:.35,light:7,particles:1,mode:'final'};
export function inkPreferences(raw?:Partial<InkPreferences>|null):InkPreferences{
 const scalar=(n:unknown,d:number,lo:number,hi:number)=>typeof n==='number'&&Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):d;
 return {enabled:raw?.enabled!==false,color:raw?.color!==false,style:raw?.style==='color'?'color':'night',cell:raw?.cell!==undefined&&raw.cell>=5?Math.round(scalar(raw.cell,6,5,9)):6,contrast:scalar(raw?.contrast,1.12,.65,1.75),
  edge:scalar(raw?.edge,.35,.16,.95),light:scalar(raw?.light,7,2,15),particles:scalar(raw?.particles,1,0,1.6),
  mode:raw?.mode&&['final','depth','normal','edges','material','silhouette','emission'].includes(raw.mode)?raw.mode:'final'};
}
export const isNightInk=(ink:InkPreferences)=>ink.enabled&&ink.color!==false&&ink.style!=='color';
const cells=[[5,8],[6,9],[7,11],[8,12],[9,14]] as const;
export function inkCellSize(value:number){return cells[Math.max(0,Math.min(4,Math.round(value)-5))]??cells[1];}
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
