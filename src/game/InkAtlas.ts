import * as T from 'three';

// Zero is intentionally blank and also encodes absence of a fine-layer cell.
export const glyphs=[' ','.',',',':',"'",'"','-','_','=','|','/','\\',';','!','+','*','%','8','#','H','&','Y','~','≈','T','M','@','{','}','o','°','x','S','X','0','`','^','I','O','1','–','v','W','N','B','░','V','†','c','s','a','q','n','r','u','e','l','i','(',')'];
const index=(glyph:string)=>glyphs.indexOf(glyph);
export const atlasWidth=8;

// Hand-drawn bold 5×7 monospace. No system font metrics or antialiasing.
const face:Record<string,number[]>={
 '.':[0,0,0,0,0,4,4],',':[0,0,0,0,4,4,8],':':[0,4,4,0,4,4,0],';':[0,4,4,0,4,4,8],
 "'":[4,4,0,0,0,0,0],'"':[10,10,0,0,0,0,0],'`':[8,4,0,0,0,0,0],'-':[0,0,0,31,0,0,0],'_':[0,0,0,0,0,0,31],'=':[0,0,31,0,31,0,0],
 '|':[4,4,4,4,4,4,4],'/':[1,2,2,4,8,8,16],'\\':[16,8,8,4,2,2,1],'!':[4,4,4,4,0,4,4],
 '+':[0,4,4,31,4,4,0],'*':[0,21,14,31,14,21,0],'%':[25,26,2,4,8,11,19],'8':[14,17,17,14,17,17,14],
 '#':[10,10,31,10,31,10,10],'H':[17,17,17,31,17,17,17],'&':[12,18,20,8,21,18,13],'Y':[17,17,10,4,4,4,4],
 '~':[0,0,0,9,22,0,0],'≈':[0,9,22,0,9,22,0],'T':[31,4,4,4,4,4,4],'M':[17,27,21,21,17,17,17],
 '@':[14,17,23,21,23,16,15],'{':[3,4,4,24,4,4,3],'}':[24,4,4,3,4,4,24],'o':[0,0,14,17,17,17,14],'°':[6,9,9,6,0,0,0],
 'x':[0,0,17,10,4,10,17],'S':[15,16,16,14,1,1,30],'X':[17,17,10,4,10,17,17],'0':[14,17,19,21,25,17,14],
 '^':[4,10,17,0,0,0,0],'I':[14,4,4,4,4,4,14],'O':[14,17,17,17,17,17,14],'1':[4,12,4,4,4,4,14],
 '–':[0,0,0,31,0,0,0],'v':[0,0,17,17,17,10,4],'W':[17,17,17,21,21,27,17],'N':[17,25,25,21,19,19,17],
 'c':[0,0,14,17,16,17,14],'s':[0,0,15,16,14,1,30],'a':[0,0,14,1,15,17,15],
 'q':[0,0,15,17,17,15,1],'n':[0,0,30,17,17,17,17],'r':[0,0,22,25,16,16,16],
 'u':[0,0,17,17,17,19,13],'e':[0,0,14,17,31,16,14],'l':[4,4,4,4,4,4,6],
 'i':[4,0,4,4,4,4,4],'(':[2,4,8,8,8,4,2],')':[8,4,2,2,2,4,8],
 'B':[30,17,17,30,17,17,30],'░':[21,10,21,10,21,10,21],'V':[17,17,17,17,17,10,4],'†':[4,4,31,4,4,4,4]
};
export function buildInkAtlas(){
 const tw=5,th=7,w=tw*atlasWidth,h=th*atlasWidth,mask=new Uint8Array(w*h);
 glyphs.forEach((g,i)=>{
  const rows=face[g];if(!rows)return;
  for(let y=0;y<th;y++)for(let x=0;x<tw;x++)if(rows[y]&(1<<(tw-x-1)))mask[((i>>3)*th+y)*w+(i%atlasWidth)*tw+x]=255;
 });
 const texture=new T.DataTexture(mask,w,h,T.RedFormat);
 texture.magFilter=texture.minFilter=T.NearestFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
 return texture;
}

// Each row is an ink material: five luminance levels, three stable variants.
// Dense plateaus intentionally favor equals, percent and eight, not noise dots.
const ramps=[
 [".:'",'.:,','-~.','-~:','~≈-'],              // haze / distant sky
 ['...', '---', '===', '%%=', '888'],          // stone
 [':::','|:|','|!|','HHH','##H'],              // wall
 ['...','---','===','%%=','888'],              // soil
 [".''","'';",'*;^','Y*Y','Y*Y'],              // vegetation
 ['...','.-.','-~_','~~-','≈~≈'],              // water
 [':..','+:+','TT+','HMH','M@@'],              // alloys
 ['.:.','|:|','|!|','HH#','#H#'],              // timber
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

// These lettering groups are independent of the brighter survey palette.
const nightRamps=[
 ['   ','..`','.-.','~-.','~≈-'],
 ['. :','c:o','oxc','O0x','8%O'],
 ['. :','|!i','I|T','HI#','H##'],
 ['   ',"'.,",'.:,',',;:',':;*'],
 ['. `','i;l','!|v','nY^','v*Y'],
 ['   ',". '",'-.~','~≈-','≈~≈'],
 [':..','+;i','Tr+','eeH','M@0'],
 ['. :','-_-','=–_','-==','=≈='],
 ['   ','.-.','-–_','=–-','=~–'],
];
export const nightRampGLSL=`const int nightRamp[135]=int[135](${nightRamps.flatMap(row=>row.flatMap(letters=>[...letters].map(index))).join(',')});
int nightGlyph(int material,int level,float variant){return nightRamp[clamp(material,0,8)*15+clamp(level,0,4)*3+clamp(int(variant*3.),0,2)];}
`;
