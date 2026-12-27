export const cameraZoomMin=.72;
export const cameraZoomMax=1.5;
export const cameraZoomStep=.12;

export function cameraZoom(value:unknown){
 return typeof value==='number'&&Number.isFinite(value)
  ? Math.max(cameraZoomMin,Math.min(cameraZoomMax,Math.round(value*100)/100)) : 1;
}

export function wheelZoom(delta:number,unit:number){
 const pixels=delta*(unit===1?16:unit===2?100:1);
 return Math.sign(-pixels)*Math.min(.20,Math.abs(pixels)*.0014);
}
