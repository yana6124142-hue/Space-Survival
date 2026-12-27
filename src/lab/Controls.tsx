import {inkCellSize} from '../game/InkCapture';
import {fps,labViews,maxFrame,scenes,viewports,type LabSettings,type SceneKey} from './Presets';

const decimal=(value:number,places=2)=>value.toFixed(places).replace('.',',');

type RangeProps={
 label:string;
 min:number;
 max:number;
 step:number;
 value:number;
 display:string;
 change:(value:number)=>void;
};

export function Range({label,min,max,step,value,display,change}:RangeProps){
 return <label className="lab-range">
  <span>{label}</span>
  <output aria-hidden="true">{display}</output>
  <input type="range" min={min} max={max} step={step} value={value}
   aria-label={label} aria-valuetext={display} onChange={event=>change(event.currentTarget.valueAsNumber)}/>
 </label>;
}

export function ScenePicker({active,select}:{active:SceneKey;select:(scene:SceneKey)=>void}){
 return <nav aria-label="Проверочные сцены" className="lab-scenes">
  {scenes.map(scene=><button key={scene.id} className="lab-scene" type="button"
   aria-pressed={active===scene.id} onClick={()=>select(scene.id)}>
   <span className="lab-scene-index">{scene.index}</span>
   <span className="lab-scene-title">{scene.title}</span>
   <span className="lab-scene-kind">{scene.label}</span>
  </button>)}
 </nav>;
}

export function ViewPicker({view,select}:{view:LabSettings['view'];select:(view:LabSettings['view'])=>void}){
 return <div className="lab-modes" role="group" aria-label="Буфер рендера">
  {labViews.map(mode=><button key={mode.id} type="button" aria-pressed={view===mode.id}
   title={mode.hint} onClick={()=>select(mode.id)}>{mode.title}</button>)}
 </div>;
}

type SettingsProps={
 settings:LabSettings;
 patch:(patch:Partial<LabSettings>)=>void;
 reset:()=>void;
};

export function LabControls({settings,patch,reset}:SettingsProps){
 return <section className="lab-panel lab-controls" aria-labelledby="settings-heading">
  <header className="lab-panel-head">
   <div><span className="lab-kicker">ТЕСТОВЫЙ КАДР</span><h2 id="settings-heading">Параметры</h2></div>
   <button type="button" onClick={reset}>Сбросить</button>
  </header>
  <label className="lab-select">
   Формат кадра
   <select value={settings.viewport} onChange={event=>patch({viewport:event.currentTarget.value as LabSettings['viewport']})}>
    {viewports.map(({id,label,dpr})=><option key={id} value={id}>{label} · {dpr} DPR</option>)}
   </select>
  </label>
  <fieldset className="lab-fieldset">
   <legend>Камера</legend>
   <Range label="Поворот" value={settings.yaw} display={`${settings.yaw}°`} min={-55} max={55} step={1} change={yaw=>patch({yaw})}/>
   <Range label="Приближение" value={settings.zoom} display={`${Math.round(settings.zoom*100)}%`} min={.65} max={1.4} step={.05} change={zoom=>patch({zoom})}/>
  </fieldset>
  <fieldset className="lab-fieldset" disabled={settings.view==='legacy'}>
   <legend>ASCII</legend>
   <label className="lab-select">Палитра
    <select aria-label="Палитра" value={settings.palette} onChange={event=>patch({palette:event.currentTarget.value as LabSettings['palette']})}>
     <option value="night">Ночная</option><option value="color">Яркая</option><option value="classic">Классическая</option>
    </select>
   </label>
   <Range label="Размер ячейки" value={settings.cell} display={`${inkCellSize(settings.cell).join('×')} CSS px`} min={5} max={9} step={1} change={cell=>patch({cell})}/>
   <Range label="Контраст символов" value={settings.contrast} display={decimal(settings.contrast)} min={.65} max={1.75} step={.01} change={contrast=>patch({contrast})}/>
   <Range label="Порог кромки" value={settings.edge} display={decimal(settings.edge)} min={.16} max={.95} step={.01} change={edge=>patch({edge})}/>
   <Range label="Радиус лампы" value={settings.light} display={`${decimal(settings.light,1)} м`} min={2} max={15} step={.5} change={light=>patch({light})}/>
  </fieldset>
 </section>;
}

export function Timeline({frame,playing,seek,toggle}:{frame:number;playing:boolean;seek:(frame:number)=>void;toggle:()=>void}){
 return <div className="lab-timeline" aria-label="Шкала кадров">
  <div className="lab-timeline-buttons">
   <button type="button" onClick={()=>seek(frame-1)} disabled={frame===0} aria-label="Предыдущий кадр">−1</button>
   <button type="button" onClick={toggle} aria-label={playing?'Пауза шкалы':'Воспроизвести'}>{playing?'Пауза':'Пуск'}</button>
   <button type="button" onClick={()=>seek(frame+1)} disabled={frame===maxFrame} aria-label="Следующий кадр">+1</button>
  </div>
  <Range label="Кадр" value={frame} display={`${frame} / ${maxFrame} · ${decimal(frame/fps,2)} с`}
   min={0} max={maxFrame} step={1} change={seek}/>
 </div>;
}
