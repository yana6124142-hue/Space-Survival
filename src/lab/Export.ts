import {canvasOf,type Delta,type PixelFrame} from './FrameDiff';
import type {FrameSnapshot} from './SceneRenderer';

const slug=(capture:FrameSnapshot)=>{
 const {scene,viewport,view,frame}=capture.settings;
 return `ascii-${scene}-${viewport}-${view}-${String(frame).padStart(3,'0')}`;
};

function download(blob:Blob,name:string){
 const url=URL.createObjectURL(blob);
 const anchor=document.createElement('a');
 anchor.href=url;
 anchor.download=name;
 document.body.append(anchor);
 anchor.click();
 anchor.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

async function saveImage(frame:PixelFrame,name:string){
 const image=canvasOf(frame);
 const blob=await new Promise<Blob>((resolve,reject)=>{
  image.toBlob(b=>b?resolve(b):reject(new Error('Экспорт PNG недоступен.')),'image/png');
 });
 download(blob,name);
}

export function saveSnapshot(capture:FrameSnapshot){
 return saveImage(capture.image,`${slug(capture)}.png`);
}

export function saveDifference(capture:FrameSnapshot,delta:Delta){
 return saveImage({width:delta.width,height:delta.height,data:delta.heat},`${slug(capture)}-diff.png`);
}

export function saveReport(a:FrameSnapshot,b:FrameSnapshot|null,delta:Delta|null,threshold:number){
 const record=(capture:FrameSnapshot)=>({
  viewportPixels:[capture.image.width,capture.image.height],
  settings:capture.settings,
  luma:capture.stats,
 });
 const payload={
  schema:1,
  baseline:record(a),
  comparison:b?record(b):null,
  delta:delta?{
   threshold,
   pixelsChanged:delta.changed,
   fraction:delta.fraction,
   meanChannelDelta:delta.meanChannelDelta,
   maxChannelDelta:delta.maxChannelDelta,
   bounds:delta.bounds,
  }:null,
 };
 const json=JSON.stringify(payload,null,2);
 download(new Blob([json],{type:'application/json;charset=utf-8'}),`${slug(a)}-report.json`);
}
