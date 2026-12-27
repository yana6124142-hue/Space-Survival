export type PixelFrame={data:Uint8ClampedArray;width:number;height:number};
export type PixelStats={
 pixels:number;
 meanLuma:number;
 p95:number;
 darkFraction:number;
 brightFraction:number;
};
export type ChangeBox={left:number;top:number;right:number;bottom:number};
export type Delta={
 width:number;
 height:number;
 changed:number;
 fraction:number;
 meanChannelDelta:number;
 maxChannelDelta:number;
 bounds:ChangeBox|null;
 heat:Uint8ClampedArray;
};

function validate(frame:PixelFrame){
 const {width,height,data}=frame;
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||data.length!==width*height*4){
  throw new RangeError('Unexpected RGBA frame dimensions');
 }
}

const luma=(red:number,green:number,blue:number)=>Math.round(red*.2126+green*.7152+blue*.0722);

export function statsOf(frame:PixelFrame):PixelStats{
 validate(frame);
 const bins=new Uint32Array(256);
 const pixels=frame.width*frame.height;
 let sum=0,dark=0,bright=0;
 for(let i=0;i<frame.data.length;i+=4){
  const y=luma(frame.data[i],frame.data[i+1],frame.data[i+2]);
  bins[y]++;
  sum+=y;
  if(y<=32)dark++;
  if(y>=210)bright++;
 }
 let p95=0,total=bins[0];
 while(total<pixels*.95&&p95<255)total+=bins[++p95];
 return {pixels,meanLuma:sum/pixels,p95,darkFraction:dark/pixels,brightFraction:bright/pixels};
}

/** Compares raster results, not scene metadata, in the original backing pixels.
 * Threshold is applied to the maximum RGB channel delta, never gamma or alpha. */
export function difference(a:PixelFrame,b:PixelFrame,threshold=12):Delta|null{
 validate(a);
 validate(b);
 const {width,height}=a;
 if(width!==b.width||height!==b.height)return null;
 const limit=Math.max(0,Math.min(255,Number.isFinite(threshold)?threshold:12));
 const heat=new Uint8ClampedArray(a.data.length);
 let changed=0,sum=0,maxChannelDelta=0,left=width,right=0,top=height,bottom=0;
 for(let y=0,i=0;y<height;y++){
  for(let x=0;x<width;x++,i+=4){
   const dr=Math.abs(a.data[i]-b.data[i]);
   const dg=Math.abs(a.data[i+1]-b.data[i+1]);
   const db=Math.abs(a.data[i+2]-b.data[i+2]);
   const peak=Math.max(dr,dg,db);
   sum+=dr+dg+db;
   heat[i+3]=255;
   if(peak>maxChannelDelta)maxChannelDelta=peak;
   if(peak>limit){
    changed++;
    if(x<left)left=x;
    if(x>right)right=x;
    if(y<top)top=y;
    if(y>bottom)bottom=y;
    heat[i]=Math.min(255,118+peak*2);
    heat[i+1]=Math.min(255,peak*.55);
    heat[i+2]=Math.min(255,50+peak*.31);
   }else{
    const y=luma(b.data[i],b.data[i+1],b.data[i+2])*.21;
    heat[i]=y;
    heat[i+1]=y+5;
    heat[i+2]=y+9;
   }
  }
 }
 const pixels=width*height;
 return {
  width,height,heat,changed,fraction:changed/pixels,meanChannelDelta:sum/(pixels*3),maxChannelDelta,
  bounds:changed?{left,top,right,bottom}:null,
 };
}

export function canvasOf(frame:PixelFrame){
 validate(frame);
 const canvas=document.createElement('canvas');
 canvas.width=frame.width;
 canvas.height=frame.height;
 const context=canvas.getContext('2d');
 if(!context)throw new Error('Canvas 2D недоступен.');
 const data=context.createImageData(frame.width,frame.height);
 data.data.set(frame.data);
 context.putImageData(data,0,0);
 return canvas;
}

export function snapshotOf(canvas:HTMLCanvasElement){
 const copy=document.createElement('canvas');
 copy.width=canvas.width;
 copy.height=canvas.height;
 const context=copy.getContext('2d',{willReadFrequently:true});
 if(!context)throw new Error('Не удалось прочитать кадр.');
 context.imageSmoothingEnabled=false;
 context.drawImage(canvas,0,0);
 return context.getImageData(0,0,copy.width,copy.height);
}
