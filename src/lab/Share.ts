import {firstSettings,labPalettes,labViews,maxFrame,scenes,selectScene,viewports,type LabSettings} from './Presets';

const round=(value:number)=>Math.round(value*100)/100;

type NumericKey='frame'|'yaw'|'zoom'|'cell'|'contrast'|'edge'|'light';
const limits:Readonly<Record<NumericKey,readonly [number,number]>>={
 frame:[0,maxFrame],yaw:[-55,55],zoom:[.65,1.4],cell:[5,9],contrast:[.65,1.75],edge:[.16,.95],light:[2,15],
};
const asInteger=new Set<NumericKey>(['frame','yaw','cell']);
const numbers=Object.keys(limits) as NumericKey[];

function numberValue(raw:string|null,key:NumericKey,fallback:number){
 if(!raw||!/^[-+]?\d+(?:\.\d+)?$/.test(raw))return fallback;
 const value=Number(raw);
 if(!Number.isFinite(value))return fallback;
 const [min,max]=limits[key];
 const bounded=Math.max(min,Math.min(max,value));
 return asInteger.has(key)?Math.round(bounded):round(bounded);
}

/** Ignore unsupported values and unrelated query params. A fresh tab with a
 * shared link constructs only these render settings — never profile data. */
export function settingsFromQuery(query:string):LabSettings{
 const params=new URLSearchParams(query);
 const scene=scenes.find(item=>item.id===params.get('scene'));
 const settings=scene?selectScene(firstSettings,scene.id):{...firstSettings};
 const viewport=viewports.find(item=>item.id===params.get('viewport'));
 const palette=labPalettes.find(p=>p===params.get('palette'));
 if(palette)settings.palette=palette;
 const mode=labViews.find(item=>item.id===params.get('view'));
 if(viewport)settings.viewport=viewport.id;
 if(mode)settings.view=mode.id;
 for(const key of numbers)settings[key]=numberValue(params.get(key),key,settings[key]);
 return settings;
}

export function queryForSettings(settings:LabSettings){
 const query=new URLSearchParams();
 query.set('scene',settings.scene);
 query.set('viewport',settings.viewport);
 query.set('view',settings.view);
 query.set('palette',settings.palette);
 for(const key of numbers)query.set(key,String(round(settings[key])));
 return query.toString();
}

export function shareUrl(href:string,settings:LabSettings){
 const url=new URL(href);
 url.search=queryForSettings(settings);
 url.hash='';
 return url.href;
}
