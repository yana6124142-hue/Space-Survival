import * as T from 'three';

// Zero is intentionally blank and also encodes absence of a fine-layer cell.
export const glyphs=[' ','.',',',':',"'",'"','-','_','=','|','/','\\',';','!','+','*','%','8','#','H','&','Y','~','≈','T','M','@','{','}','o','°','x','S','X','0','`','^','I','O','1','–','v','W','N','B','░','V','†'];
const index=(glyph:string)=>glyphs.indexOf(glyph);
export const atlasWidth=8;

/** Rasterize bold monospace once; threshold the mask before upload.
 * Nearest filtering + no mip chain keeps individual strokes crisp during motion. */
export function buildInkAtlas(){
 const tile=32,size=tile*atlasWidth;
 const c=document.createElement('canvas');c.width=c.height=size;
 const ctx=c.getContext('2d',{willReadFrequently:true})!;
 ctx.font='900 30px monospace';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle='#fff';
 for(let i=1;i<glyphs.length;i++){
  ctx.save();ctx.translate((i%atlasWidth+.5)*tile,Math.floor(i/atlasWidth)*tile+25);
  ctx.scale(1.32,1);ctx.fillText(glyphs[i],0,0);ctx.restore();
 }
 const pixels=ctx.getImageData(0,0,size,size).data,mask=new Uint8Array(size*size);
 for(let i=0;i<mask.length;i++)mask[i]=pixels[i*4+3]>=94?255:0;
 const texture=new T.DataTexture(mask,size,size,T.RedFormat);texture.magFilter=texture.minFilter=T.NearestFilter;
 texture.generateMipmaps=false;texture.needsUpdate=true;return texture;
}

// Each row is an ink material: five luminance levels, three stable variants.
// Dense plateaus intentionally favor equals, percent and eight, not noise dots.
const ramps=[
 [".:'",'.:,','-~.','-~:','~≈-'],              // haze / distant sky
 ['..:', '-:.', '===', '%%=', '88%'],          // stone
 ['.:.',':I|','|!I','HNH','#H#'],              // wall
 ['.,.',',;:',':;+','+&&','&8&'],              // soil
 ["''`",`;'"`,'*;^','Y&Y','&Y&'],              // vegetation
 ['...','.-.','-~_','~~-','≈~≈'],              // water
 [':..','+:+','TT+','HMH','M@@'],              // alloys
 ['.:.','|:|','}I{','{}H','#H#'],              // timber
 [".'`",'°.+','*+°','+*~','*+°'],              // effects
 ['.:.',':o/', '=x+', '8H%', '@#8'],           // characters
];
export const rampGLSL=`const int glyphRamp[150]=int[150](${ramps.flatMap(row=>row.flatMap(letters=>[...letters].map(index))).join(',')});
int chooseGlyph(int material,int level,float variant){return glyphRamp[clamp(material,0,9)*15+clamp(level,0,4)*3+clamp(int(variant*3.),0,2)];}
`;
export const edgeGLSL=`int edgeGlyph(vec2 g){
 vec2 t=vec2(-g.y,g.x);vec2 at=abs(t);
 if(at.x>at.y*2.10)return ${index('_')};
 if(at.y>at.x*2.10)return ${index('|')};
 return t.x*t.y>0.?${index('/')}:${index('\\')};
}`;
