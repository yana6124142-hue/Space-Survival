import {LANDSCAPE_GLSL} from '../Landscape';

/** Evaluated only where the G-buffer says there is visible water. This
 * preserves its continuous shoreline even though nearby stone uses cells. */
export const waterInkGLSL=/* glsl */ `
 ${LANDSCAPE_GLSL}
 vec3 waterInk(vec3 world,float time,vec2 lamp,float radius,float lettering){
  vec2 p=world.xz;
  float flow=p.y-riverZ(p.x);
  float bend=sin(p.x*.40+flow*.59)*.43+sin(p.x*1.19-flow*.33)*.11;
  float wave=flow*.84+bend+time*.069;
  float strokeDistance=abs(fract(wave)-.5);
  float crest=1.-smoothstep(.021,.065,strokeDistance);
  float lace=1.-smoothstep(.028,.12,abs(abs(flow)-riverWidth(p.x)*.91));
  float broken=smoothstep(.34,.85,.47+.28*cos(p.x*.85+flow*.83)+.24*sin(p.x*2.43-flow*.67));
  float fine=smoothstep(.64,.97,.50+.29*cos(p.x*4.81+flow*2.57)+.25*sin(flow*9.2-p.x*1.44));
  float winding=.5+.5*cos(p.x*.48+flow*.83);
  float highlight=(crest*.67+lace*.37)*broken+fine*.071;
  float heat=exp(-dot(p-lamp,p-lamp)/max(1.,radius*radius*.19));
  vec3 shade=mix(vec3(.029,.039,.069),vec3(.049,.082,.122),winding*.69);
  vec3 reflected=mix(vec3(.34,.57,.79),vec3(.91,.69,.37),heat*.61);
  // Flecks remain tied to the water, and long highlights bend with the banks.
  float fleck=lettering*(.052+.123*crest)*(.46+.54*broken);
  return shade+reflected*(highlight*.66+fleck);
 }
`;
