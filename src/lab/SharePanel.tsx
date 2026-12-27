import {useRef,useState} from 'react';
import {shareUrl} from './Share';
import type {LabSettings} from './Presets';

export function SharePanel({settings,pause}:{settings:LabSettings;pause:()=>void}){
 const [visible,setVisible]=useState(false);
 const [copied,setCopied]=useState('');
 const input=useRef<HTMLInputElement>(null);
 const url=shareUrl(location.href,settings);
 const success=copied===url;
 const copy=async()=>{
  try{
   await navigator.clipboard.writeText(url);
   setCopied(url);
  }catch{
   // Busy browser permissions are not an export error. The selected address
   // remains available for the user's native copy action.
   input.current?.focus();
   input.current?.select();
  }
 };
 return <section className="lab-share" aria-label="Ссылка на кадр">
  <button type="button" aria-expanded={visible} aria-controls="lab-share-url" onClick={()=>{
   if(!visible)pause();
   setVisible(!visible);
  }}>Поделиться настройками</button>
  <div id="lab-share-url" hidden={!visible} className="lab-share-content">
   <label className="lab-select">
    Ссылка на текущий кадр
    <input ref={input} value={url} readOnly onFocus={event=>event.currentTarget.select()}/>
   </label>
   <button type="button" onClick={()=>void copy()}>Копировать ссылку</button>
   <span role="status">{success?'Скопировано':''}</span>
  </div>
 </section>;
}
