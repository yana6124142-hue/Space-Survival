import {InkId} from '../InkCapture';

/** Shared by cell shading and native-pixel compositing. Ground marked wet
 * by WorldInk is still land; only the actual water mesh uses the water tag. */
export const nightSurfaces=/* glsl */ `
 int nightTag(int tag){
  if(tag==16+${InkId.water})return 16+${InkId.earth};
  if(tag==${InkId.loot})return ${InkId.metal};
  return tag;
 }
 int nightFamily(int tag){
  // Lithology has a palette/glyph change, not an artificial geometric lip.
  return tag==16+${InkId.stone}?16+${InkId.earth}:tag;
 }
 vec3 nightPaper(int tag){
  if(tag==16+${InkId.earth})return vec3(.039,.065,.053);
  if(tag==16+${InkId.stone})return vec3(.067,.070,.080);
  if(tag==${InkId.water})return vec3(.020,.035,.071);
  if(tag==${InkId.stone})return vec3(.088,.081,.103);
  if(tag==${InkId.wall})return vec3(.091,.074,.068);
  if(tag==${InkId.leaf})return vec3(.036,.080,.055);
  if(tag==${InkId.metal})return vec3(.049,.083,.101);
  if(tag==${InkId.wood})return vec3(.106,.074,.046);
  return vec3(.044,.054,.072);
 }
 vec3 nightRim(int tag){
  if(tag==${InkId.water})return vec3(.174,.378,.478);
  if(tag>=16)return vec3(.129,.166,.110);
  if(tag==${InkId.stone})return vec3(.327,.302,.378);
  if(tag==${InkId.wall})return vec3(.348,.274,.207);
  if(tag==${InkId.leaf})return vec3(.149,.307,.181);
  if(tag==${InkId.metal})return vec3(.218,.370,.429);
  if(tag==${InkId.wood})return vec3(.365,.253,.129);
  return vec3(.243,.248,.266);
 }
`;
