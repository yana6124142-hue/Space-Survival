import * as T from 'three';
import {AsciiPipeline} from '../src/game/AsciiPipeline';
import {inkDefaults} from '../src/game/InkCapture';
import {inkTexture,worldInk} from '../src/game/WorldInk';

const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(420,260);document.body.append(renderer.domElement);
const pipeline=new AsciiPipeline(renderer),scene=new T.Scene(),camera=new T.PerspectiveCamera(46,420/260,.15,40);
scene.background=new T.Color(0x0e0a0b);camera.position.z=7;camera.updateMatrixWorld(true);
const texture=inkTexture();
const blocker=new T.Mesh(new T.BoxGeometry(4.6,3,1),worldInk(new T.MeshBasicMaterial({color:0xb6a78a}),texture,'surface',pipeline.capture));
const detail=new T.Mesh(new T.BoxGeometry(1.6,1.4,.3),worldInk(new T.MeshBasicMaterial({color:0xcf3528}),texture,'spark',pipeline.capture));
detail.layers.set(1);scene.add(blocker,detail);
function draw(pose:'absent'|'behind'|'front'){
 detail.visible=pose!=='absent';detail.position.z=pose==='front'?1.6:-2;
 pipeline.draw(scene,camera,{x:0,z:0},{...inkDefaults,light:2},1,[]);
 // Read the native default framebuffer synchronously, before browser swap.
 const gl=renderer.getContext(),pixels=new Uint8Array(420*260*4);gl.readPixels(0,0,420,260,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 let sum=0;for(let i=0;i<pixels.length;i++)sum=(Math.imul(sum,31)+pixels[i])|0;
 return sum;
}
Object.assign(window,{drawInkFixture:draw});draw('front');
