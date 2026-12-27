import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Compare} from './Compare';
import {LabControls,ScenePicker,Timeline,ViewPicker} from './Controls';
import {Inspector,type Pick} from './Inspector';
import {firstSettings,fps,labViews,maxFrame,sceneFor,selectScene,viewportFor,type LabSettings} from './Presets';
import {SceneRenderer,type FrameInfo,type FrameSnapshot} from './SceneRenderer';
import {settingsFromQuery} from './Share';
import {SharePanel} from './SharePanel';
import './style.css';

function errorText(error:unknown){
 return error instanceof Error?error.message:String(error);
}

function Lab(){
 const host=useRef<HTMLDivElement>(null);
 const renderer=useRef<SceneRenderer|null>(null);
 const [settings,setSettings]=useState<LabSettings>(()=>settingsFromQuery(location.search));
 const [native,setNative]=useState(false);
 const [playing,setPlaying]=useState(false);
 const [info,setInfo]=useState<FrameInfo|null>(null);
 const [error,setError]=useState<string|null>(null);
 const [pick,setPick]=useState<Pick|null>(null);
 const [a,setA]=useState<FrameSnapshot|null>(null);
 const [b,setB]=useState<FrameSnapshot|null>(null);
 const [resumeMeter,setResumeMeter]=useState(0);
 const preset=sceneFor(settings.scene);
 const view=labViews.find(item=>item.id===settings.view);
 const {width,height,dpr}=viewportFor(settings.viewport);
 const fail=(reason:unknown)=>setError(errorText(reason));

 useLayoutEffect(()=>{
  if(!host.current)return;
  try{
   const lab=new SceneRenderer(host.current,message=>{
    setError(message);
    if(message)setPlaying(false);
    else setResumeMeter(value=>value+1);
   });
   renderer.current=lab;
   return ()=>{lab.dispose();renderer.current=null;};
  }catch(error){setError(`Не удалось запустить WebGL 2: ${errorText(error)}`);}
 },[]);

 useLayoutEffect(()=>{
  if(!renderer.current)return;
  const id=requestAnimationFrame(()=>{
   try{setInfo(renderer.current?.render(settings)??null);}
   catch(error){setInfo(null);setError(errorText(error));setPlaying(false);}
  });
  return ()=>cancelAnimationFrame(id);
 },[settings,resumeMeter]);

 useEffect(()=>{
  if(!playing)return;
  const repeat=window.setInterval(()=>{
   setSettings(state=>({...state,frame:state.frame>=maxFrame?0:state.frame+1}));
  },1000/fps);
  return ()=>window.clearInterval(repeat);
 },[playing]);

 const patch=useCallback((next:Partial<LabSettings>)=>{
  setSettings(value=>({...value,...next}));
  setPick(null);
 },[]);
 const seek=(frame:number)=>{setPlaying(false);patch({frame:Math.max(0,Math.min(frame,maxFrame))});};
 const check=(u:number,v:number)=>{
  if(!info||!renderer.current)return;
  try{setPick({u,v,sample:renderer.current.probe(u,v)});}
  catch(error){fail(error);}
 };
 const capture=(slot:'a'|'b')=>{
  if(!renderer.current)return;
  setPlaying(false);
  try{
   // Explicitly render these settings before readback rather than depending on
   // whether the pending animation frame has already run in the browser.
   if(!renderer.current.render(settings))return;
   const picture=renderer.current.snapshot();
   if(!picture)return;
   if(slot==='a'){setA(picture);setB(null);}
   else setB(picture);
  }catch(error){fail(error);}
 };
 const worldBuffer=settings.view==='depth'||settings.view==='normal'||settings.view==='edges'||settings.view==='material';

 return <main className="lab-shell">
  <header className="lab-mast">
   <a href="./" className="lab-home">← Space Survivors</a>
   <span>ОТДЕЛЬНО ОТ ИГРЫ <b> / </b> WEBGL 2</span>
  </header>
  <div className="lab-title">
   <span className="lab-kicker">ОТЛАДКА РЕНДЕРА / 07</span>
   <h1>Лаборатория ASCII</h1>
   <p>Проверьте рельеф, силуэты и эффекты на фиксированных сценах. Настройки лаборатории не меняют игровые настройки и сохранения.</p>
  </div>
  <ScenePicker active={settings.scene} select={id=>{
   setPlaying(false);setPick(null);setSettings(state=>selectScene(state,id));
  }}/>
  <div className="lab-columns">
   <section className="lab-panel lab-view" aria-labelledby="scene-title">
    <header className="lab-panel-head lab-view-head">
     <div><span className="lab-kicker">СЦЕНА {preset.index}</span><h2 id="scene-title">{preset.title}</h2></div>
     <span className="lab-dimensions">{width}×{height} <small>CSS px · {dpr} DPR</small></span>
    </header>
    <ViewPicker view={settings.view} select={value=>patch({view:value})}/>
    <div className="lab-view-tools">
     <button type="button" aria-pressed={native} onClick={()=>setNative(value=>!value)}>Масштаб 1:1</button>
     <span>{native?'Один CSS px в предпросмотре на один CSS px кадра.':'Кадр вписан в окно предпросмотра.'}</span>
    </div>
    <div className={`lab-render-area${native?' lab-native':''}`}>
     {error&&<p className="lab-error" role="alert">{error}</p>}
     <div className="lab-screen" style={{aspectRatio:`${width}/${height}`,width:native?width:undefined,maxWidth:native?undefined:`min(${width}px, ${Math.round(width/height*680)}px)`}}
      onClick={event=>{
       const bounds=event.currentTarget.getBoundingClientRect();
       check((event.clientX-bounds.left)/bounds.width,(event.clientY-bounds.top)/bounds.height);
      }}>
      <div ref={host} className="lab-canvas-host"/>
      {pick&&<span className="lab-pick" style={{left:`${pick.u*100}%`,top:`${pick.v*100}%`}} aria-hidden="true"/>}
     </div>
    </div>
    <p className="lab-buffer-note">{view?.hint}</p>
    <Timeline frame={settings.frame} playing={playing} seek={seek} toggle={()=>{setPick(null);setPlaying(state=>!state);}}/>
    <details className="lab-checks">
     <summary>Что проверить в этой сцене</summary>
     <p>{preset.description}</p>
     <ol>{preset.checks.map(check=> <li key={check}>{check}</li>)}</ol>
    </details>
    <SharePanel settings={settings} pause={()=>setPlaying(false)}/>
   </section>
   <aside className="lab-sidebar" aria-label="Настройки и измерения">
    <LabControls settings={settings} patch={patch} reset={()=>{
     setPlaying(false);setPick(null);
     setSettings(selectScene({...firstSettings,viewport:settings.viewport},settings.scene));
    }}/>
    <Inspector info={info} pick={pick} worldBuffer={worldBuffer} center={()=>check(.5,.5)} clear={()=>setPick(null)}/>
   </aside>
  </div>
  <Compare baseline={a} comparison={b} captureA={()=>capture('a')} captureB={()=>capture('b')}
   clear={()=>{setA(null);setB(null);}} available={!!info&&!error} fail={fail}/>
 </main>;
}

createRoot(document.getElementById('lab-root')!).render(<Lab/>);
