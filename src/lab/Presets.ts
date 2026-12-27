import {inkDefaults,type InkMode,type InkPreferences} from '../game/InkCapture';

export const viewports=[
 {id:'pocket',label:'Телефон · 360×740',width:360,height:740,dpr:2},
 {id:'phone',label:'Телефон · 390×844',width:390,height:844,dpr:2},
 {id:'tablet',label:'Планшет · 768×900',width:768,height:900,dpr:1.5},
 {id:'desktop',label:'Монитор · 1024×640',width:1024,height:640,dpr:1},
] as const;
export type ViewportId=typeof viewports[number]['id'];
export const viewportFor=(id:ViewportId)=>viewports.find(item=>item.id===id)??viewports[1];

export type SceneKey='river'|'cast'|'cover'|'flare'|'tiers';
export type Triplet=readonly [number,number,number];
export type LabScene={
 readonly id:SceneKey;
 readonly index:string;
 readonly title:string;
 readonly label:string;
 readonly description:string;
 readonly checks:readonly string[];
 readonly eye:Triplet;
 readonly target:Triplet;
 readonly fov:number;
 readonly defaultFrame:number;
 readonly origin?:readonly [number,number];
};

export const scenes:readonly LabScene[]=[
 {
  id:'river',index:'01',title:'Берег и переправа',label:'Оригинальная карта',
  description:'Начальный участок игры с рекой, мостом и ретранслятором. Камера фиксирована; никаких добавленных стен, противников или эффектов.',
  checks:[
   'В ночной палитре видны отдельные стебли, а под ними остаётся тёмная земля.',
   'Подложка воды остаётся холодной даже у светлой кромки.',
   'Доски и перила различимы при ячейках от 5×8 до 9×14 CSS px.',
   'Переключение бумаги, глубины и нормалей не сдвигает камеру.',
  ],
  eye:[8,17,17],target:[1,0,-8],fov:44,defaultFrame:0,origin:[0,0],
 },
 {
  id:'cast',index:'02',title:'Читаемость силуэтов',label:'Оригинальные модели',
  description:'Модели игрока и четырёх противников из игры на нейтральном фоне. Золотая модель — визуальный образец награды, а не новый игровой предмет.',
  checks:[
   'Игрок светлее врагов, на плече сохраняется красный акцент.',
   'На границе силуэта мелкий растр не окрашивает бумагу снаружи.',
   'Во время движения сохраняются тонкие части оружия и конечностей.',
  ],
  eye:[6,8,16],target:[0,1.05,0],fov:44,defaultFrame:28,
 },
 {
  id:'cover',index:'03',title:'Маска укрытия',label:'Контрольная геометрия',
  description:'От первого до последнего кадра объект проходит сбоку, за стеной и выходит перед ней. Это тест рендера, а не поведения противников.',
  checks:[
   'Кадр 0: силуэт и яркий маркер видны сбоку.',
   'Кадр 60: оба полностью за укрытием; контур и свечение исчезают.',
   'Кадр 120: оба перед укрытием. Передняя поверхность не перекрывает их.',
  ],
  eye:[0,4.2,14],target:[0,1.8,0],fov:42,defaultFrame:60,
 },
 {
  id:'flare',index:'04',title:'Снаряд и вспышка',label:'Контраст эффектов',
  description:'Геометрические образцы снарядов, следов и короткой вспышки. Излучающие части используют тот же тег, что снаряд и след в игре.',
  checks:[
   'Ядро выстрела светлее брони. В режиме «Свечение» виден только ореол.',
   'Телеграф на земле не попадает в буфер свечения.',
   'На участках заслонения яркость не проходит сквозь каменный столб.',
  ],
  eye:[4,7.6,15],target:[0,1,0],fov:44,defaultFrame:65,
 },
 {
  id:'tiers',index:'05',title:'Ступени и материалы',label:'Контрольная геометрия',
  description:'Каменные уступы, мокрая низина, балки и металлические колонны. Наклонные кромки помогают оценить направление знаков.',
  checks:[
   'Светлая верхняя грань отличается от тёмной боковой.',
   'Камень, дерево и сплав выбирают разные группы знаков.',
   'Сдвиг камеры не меняет размер ячеек в CSS px.',
  ],
  eye:[6,11.5,15],target:[0,0,0],fov:44,defaultFrame:0,
 },
];
export const sceneFor=(key:SceneKey)=>scenes.find(scene=>scene.id===key)??scenes[0];

export type LabView=InkMode|'legacy';
export const labPalettes=['night','color','classic'] as const;
export type LabPalette=typeof labPalettes[number];
export const labViews:readonly {id:LabView;title:string;hint:string}[]=[
 {id:'final',title:'Итог',hint:'Бумага, знаки, силуэты и свечение в одном кадре.'},
 {id:'legacy',title:'Three.js',hint:'Прямой рендер той же 3D-сцены без экранной ASCII-сетки.'},
 {id:'depth',title:'Глубина',hint:'Ближняя поверхность светлее дальней.'},
 {id:'normal',title:'Нормали',hint:'Цвет кодирует направление выше, сбоку или вниз.'},
 {id:'edges',title:'Кромки',hint:'Светлые метки показывают места выбора направленного символа.'},
 {id:'material',title:'Материалы',hint:'Цвет показывает тег материала до выбора символов.'},
 {id:'silhouette',title:'Силуэты',hint:'Видимая маска персонажей после сопоставления глубины мира.'},
 {id:'emission',title:'Свечение',hint:'Только ореол от видимых излучающих элементов.'},
];

export type LabSettings={
 scene:SceneKey;
 viewport:ViewportId;
 view:LabView;
 palette:LabPalette;
 frame:number;
 yaw:number;
 zoom:number;
 cell:number;
 contrast:number;
 edge:number;
 light:number;
};

export const firstSettings:LabSettings={
 scene:'river',viewport:'phone',view:'final',palette:'night',frame:0,yaw:0,zoom:1,
 cell:inkDefaults.cell,contrast:inkDefaults.contrast,edge:inkDefaults.edge,light:inkDefaults.light,
};

export const maxFrame=120;
export const fps=30;

export function inkFor(settings:LabSettings):InkPreferences{
 return {
  ...inkDefaults,
  mode:settings.view==='legacy'?'final':settings.view,
  enabled:settings.view!=='legacy',
  color:settings.palette!=='classic',
  style:settings.palette==='color'?'color':'night',
  cell:settings.cell,
  edge:settings.edge,
  contrast:settings.contrast,
  light:settings.light,
 };
}

export function selectScene(settings:LabSettings,key:SceneKey):LabSettings{
 return {...settings,scene:key,frame:sceneFor(key).defaultFrame,yaw:0,zoom:1};
}
