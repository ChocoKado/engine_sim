import type {Hardware} from './components.ts'
export type Induction = 'na' | 'turbo' | 'twin' | 'sequential' | 'roots' | 'screw'
  | 'centrifugal' | 'compound' | 'twincharge'
export type Drive = 'FWD'|'RWD'|'AWD'
export type Gearbox = 'paddle'|'automatic'|'manual'
export type BlowOff = 'open'|'recirc'|'flutter'
export const hasTurbo=(induction:Induction)=>['turbo','twin','sequential','compound','twincharge'].includes(induction)
export const driveCost={FWD:1800,RWD:0,AWD:3500} as const
// Preserve the exact stock ratios. Round the travel limits inward to 0.01
// so a range control can never overlap the neighbouring gear.
export function ratioBounds(ratios:number[],index:number):[number,number]{
  const low=index===ratios.length-1 ? .45 : Math.ceil(ratios[index+1]*100-1e-8)/100+.05
  const high=index===0?5.5:Math.floor(ratios[index-1]*100+1e-8)/100-.05
  return [Number(low.toFixed(2)),Number(high.toFixed(2))]
}
export type Setup = {
  hardware?:Hardware
  drive:Drive; ratios?:number[]; finalDrive?:number; bov:BlowOff; twoStep:boolean; antiLag:boolean
  bore: number; stroke: number; compression: number; boost: number
  exhaust: number; cam: number; fuel: number; timing: number; size: number
  induction: Induction; damage: boolean
  pipe: 0|1|2; ecu: 0|1|2; flywheel: 0|1; clutch: 0|1; launchRpm: number
}
export type Mode = 'free' | 'dyno' | 'road'
export const parts:Record<Induction,string>={
  na:'自然進氣',turbo:'單渦輪',twin:'並聯雙渦輪',sequential:'序列雙渦輪',
  roots:'Roots 機增',screw:'雙螺桿機增',centrifugal:'離心式機增',compound:'複合渦輪',twincharge:'渦輪＋機增'
}
export const inductionPrice:Record<Induction,number>={
  na:0,turbo:2000,twin:2000,sequential:3400,roots:2000,screw:2000,centrifugal:2000,compound:3400,twincharge:3400
}
function upgrades(){
  return {induction:Object.keys(parts) as Induction[],pipe:[0,1,2],ecu:[0,1,2],clutch:[0,1],flywheel:[0,1]}
}
export type Car = {
  rotor?:boolean; project?:boolean; voice?:number; donor?:string
  id:number; series:string; family:string; price:number; sprite:number; paint:number
  referenceHp:number; referenceNm:number; allowed:ReturnType<typeof upgrades>
  name: string; code: string; cylinders: number; redline: number; mass: number; stock: Setup
  gears: number[]; final: number; radius: number; cd: number; area: number; crr: number; driverKg: number; clutchNm: number; idle: number
  order: number[]; ve: [number, number][]; inertia: number
}

const standard = {
  drive:'RWD' as const, bov:'open' as const, twoStep:true, antiLag:false,
  pipe: 0 as const, ecu: 0 as const, flywheel: 0 as const, clutch: 0 as const, launchRpm: 3800, boost: 0.8, exhaust: 0.4, cam: 0.5, fuel: 1, timing: 0, size: 0.5, damage: true}
// Vehicle reference dimensions and manual-gearbox ratios. Each breathing map
// consists of [rpm, effective volumetric efficiency] calibration points.
export const brands: {name:string;color:string;models:Car[]}[] = [
 {name:'Honda',color:'#ffcd47',models:[
  {
    id:0, series:'AP1', family:'I4', price:0, sprite:0, paint:0, referenceHp:240, referenceNm:208, allowed:upgrades(),
    name: 'Honda S2000', code: 'F20C', cylinders: 4, redline: 9000, mass: 1274,
    stock: {...standard, bore: 87, stroke: 84, compression: 11, induction: 'na'},
    gears: [3.133, 2.045, 1.481, 1.161, 0.971, 0.811], final: 1.16 * 4.1, radius: 0.307,
    cd: 0.35, area: 1.86, crr: 0.013, driverKg: 75, clutchNm: 295, idle: 860, inertia: 0.22, order: [1, 3, 4, 2],
    ve: [[0,.60],[1000,.74],[2000,.81],[3000,.84],[4000,.87],[5000,.85],
      [5800,.86],[6200,.92],[7000,.965],[7500,.985],[8300,.992],[9000,.86]],
  },
  {
    id:3, series:'AP2', family:'I4', price:8500, sprite:0, paint:3, referenceHp:237, referenceNm:220, allowed:upgrades(),
    name:'Honda S2000',code:'F22C1',cylinders:4,redline:8000,mass:1299,
    stock:{...standard,bore:87,stroke:90.7,compression:11.1,induction:'na'},
    gears:[3.133,2.045,1.481,1.161,.943,.763],final:1.208*4.1,radius:.313,
    cd:.35,area:1.86,crr:.013,driverKg:75,clutchNm:305,idle:830,inertia:.235,order:[1,3,4,2],
    ve:[[0,.61],[1000,.74],[2000,.82],[3000,.86],[4000,.89],[5000,.90],[5800,.91],[6200,.95],[6800,.975],[7400,.975],[7800,.965],[8000,.894]],
  }
 ]},
 {name:'Toyota',color:'#ff724f',models:[
  {
    id:1, series:'A80', family:'I6', price:12500, sprite:1, paint:1, referenceHp:320, referenceNm:427, allowed:upgrades(),
    name: 'Toyota Supra', code: '2JZ-GTE', cylinders: 6, redline: 6800, mass: 1563,
    stock: {...standard, bore: 86, stroke: 86, compression: 8.5, induction: 'sequential'},
    gears: [3.827, 2.36, 1.685, 1.312, 1, 0.793], final: 3.133, radius: 0.319,
    cd: 0.32, area: 1.97, crr: 0.013, driverKg: 75, clutchNm: 545, idle: 790, inertia: 0.32, order: [1, 5, 3, 6, 2, 4],
    ve: [[0,.61],[1000,.68],[2000,.735],[3000,.76],[4000,.827],
      [5000,.82],[5600,.808],[6000,.75],[6800,.63]],
  },
  {
    id:4,series:'A80',family:'I6',price:9800,sprite:1,paint:4,referenceHp:222,referenceNm:284,allowed:upgrades(),
    name:'Toyota Supra SZ-R',code:'2JZ-GE',cylinders:6,redline:6800,mass:1450,
    stock:{...standard,bore:86,stroke:86,compression:10,induction:'na'},
    gears:[3.724,2.246,1.541,1.205,1,.818],final:3.769,radius:.318,
    cd:.32,area:1.97,crr:.013,driverKg:75,clutchNm:380,idle:770,inertia:.295,order:[1,5,3,6,2,4],
    ve:[[0,.6],[1000,.72],[2000,.825],[3000,.87],[4000,.889],[4800,.9],[5300,.904],[6000,.853],[6800,.697]],
  }
 ]},
 {name:'Ford',color:'#54adff',models:[
  {
    id:2, series:'S550',family:'V8',price:16500,sprite:2,paint:2,referenceHp:460,referenceNm:569,allowed:upgrades(),
    name: 'Ford Mustang GT', code: 'Coyote 5.0', cylinders: 8, redline: 7500, mass: 1681,
    stock: {...standard, bore: 93, stroke: 92.7, compression: 12, induction: 'na'},
    gears: [3.24, 2.1, 1.42, 1, 0.81, 0.62], final: 3.55, radius: 0.339,
    cd: 0.35, area: 2.20, crr: 0.013, driverKg: 75, clutchNm: 680, idle: 720, inertia: 0.45, order: [1, 5, 4, 8, 6, 3, 7, 2],
    ve: [[0,.60],[1000,.79],[2000,.89],[3000,.95],[4000,.99],[4600,1.012],
      [5000,1.008],[6000,.955],[7000,.875],[7500,.795]],
  },
  {
    id:5,series:'S550',family:'V8',price:19500,sprite:2,paint:5,referenceHp:480,referenceNm:569,allowed:upgrades(),
    name:'Ford Mustang Mach 1',code:'Coyote 5.0',cylinders:8,redline:7500,mass:1750,
    stock:{...standard,bore:93,stroke:92.7,compression:12,induction:'na'},
    gears:[3.25,2.23,1.61,1.24,1,.63],final:3.73,radius:.34,
    cd:.37,area:2.20,crr:.013,driverKg:75,clutchNm:720,idle:730,inertia:.425,order:[1,5,4,8,6,3,7,2],
    ve:[[0,.60],[1000,.79],[2000,.89],[3000,.95],[4000,.994],[4600,1.016],[5000,1.015],[6000,.98],[7000,.91],[7500,.83]],
  }
 ]}
]
// New Japanese models use the same four-stroke equivalent flow model.
// A 2-rotor 13B has two firing events per shaft revolution. Four equivalent
// chambers at 654 cc each match its event rate, with 1,308 cc on the badge.
const rb:Car={
  id:6,series:'R34',family:'I6',price:15800,sprite:3,paint:6,referenceHp:276,referenceNm:392,allowed:upgrades(),
  name:'Nissan Skyline GT-R',code:'RB26DETT',cylinders:6,redline:8000,mass:1560,
  stock:{...standard,drive:'AWD',bore:86,stroke:73.7,compression:8.5,induction:'twin',boost:.7},
  gears:[3.827,2.36,1.685,1.312,1,.793],final:3.545,radius:.324,
  cd:.35,area:2,crr:.014,driverKg:75,clutchNm:465,idle:850,inertia:.29,order:[1,5,3,6,2,4],
  ve:[[0,.58],[2000,.76],[3000,.83],[4400,.927],[5200,.85],[6000,.77],[6800,.71],[8000,.50]]
}
const fd:Car={
  id:7,series:'FD3S',family:'2R',rotor:true,price:10600,sprite:4,paint:7,referenceHp:255,referenceNm:294,allowed:upgrades(),
  name:'Mazda RX-7',code:'13B-REW',cylinders:4,redline:8000,mass:1280,
  stock:{...standard,bore:94,stroke:94.25,compression:9,induction:'sequential',boost:.65},
  gears:[3.483,2.015,1.391,1,.719],final:4.1,radius:.313,
  cd:.31,area:1.81,crr:.013,driverKg:75,clutchNm:398,idle:890,inertia:.205,order:[1,2,3,4],
  ve:[[0,.54],[2300,.6],[3900,.69],[5100,.703],[6500,.658],[7100,.647],[8000,.49]]
}
const sti:Car={
  id:8,series:'GD',family:'H4',price:13200,sprite:5,paint:8,referenceHp:300,referenceNm:407,allowed:upgrades(),
  name:'Subaru Impreza WRX STI',code:'EJ257',cylinders:4,redline:7000,mass:1493,
  stock:{...standard,drive:'AWD',bore:99.5,stroke:79,compression:8.2,induction:'turbo',boost:1},
  gears:[3.636,2.375,1.761,1.346,.971,.756],final:3.9,radius:.317,
  cd:.35,area:2.06,crr:.014,driverKg:75,clutchNm:450,idle:790,inertia:.263,order:[1,3,2,4],
  ve:[[0,.62],[2600,.75],[3500,.924],[4200,.92],[5100,.833],[6000,.794],[7000,.60]]
}
brands.push({name:'Nissan',color:'#96a5ff',models:[rb,{
  ...rb,id:9,paint:9,name:'Nissan Skyline GT-R V-Spec II',series:'R34',price:20400,mass:1580,
  stock:{...rb.stock,size:.54},clutchNm:490,cd:.34
}]},{name:'Mazda',color:'#64e8c8',models:[fd,{
  ...fd,id:10,paint:10,name:'Mazda RX-7 Spirit R',series:'Type A',price:16700,mass:1270,
  stock:{...fd.stock,boost:.8},referenceHp:276,referenceNm:314,final:4.3,clutchNm:385
}]},{name:'Subaru',color:'#49bfff',models:[sti,{
  ...sti,id:11,paint:11,name:'Subaru Impreza WRX',code:'EJ205',price:9200,mass:1400,redline:7000,
  stock:{...sti.stock,bore:92,stroke:75,compression:8,boost:.92},referenceHp:227,referenceNm:294,
  gears:[3.454,1.947,1.366,.972,.738],final:3.9,clutchNm:369,
  ve:[[0,.62],[1200,.81],[2600,.81],[3600,.866],[4500,.85],[5200,.82],[6000,.773],[7000,.60]]
}]})
export const cars=brands.flatMap(brand=>brand.models).sort((a,b)=>a.id-b.id)

export const factoryCount=cars.length
export const mods = {
  pipe: [
    {name:'原廠',price:0,low:1,high:1,pops:0},
    {name:'街道運動',price:700,low:1.01,high:1.045,pops:.42},
    {name:'競技直通',price:1500,low:.916,high:1.092,pops:1}
  ],
  ecu: [
    {name:'原廠',price:0,rpm:0,gain:1,launch:false,overrun:false},
    {name:'街道調校',price:900,rpm:250,gain:1.04,launch:false,overrun:false},
    {name:'競技電腦',price:1900,rpm:600,gain:1.08,launch:true,overrun:true}
  ],
  flywheel: [
    {name:'原廠',price:0,inertia:1},
    {name:'輕量飛輪',price:800,inertia:.65}
  ],
  clutch: [
    {name:'原廠',price:0,capacity:1},
    {name:'強化離合器',price:1200,capacity:1.8}
  ]
} as const

export const modKeys=['pipe','ecu','flywheel','clutch'] as const
export type ModKey=typeof modKeys[number]
type Metric='boost'|'size'|'bore'|'stroke'|'compression'|'cam'|'launchRpm'|'exhaust'|'fuel'|'timing'
export const controls:[Metric,string,number,number,number,string][][]=[
  [['boost','目標增壓',.2,2,.05,' bar'],['size','增壓器尺寸',0,1,.05,'%']],
  [['exhaust','排氣通暢度',0,1,.05,'%']],
  [['launchRpm','彈射轉速',2500,5500,100,' rpm'],['fuel','供油量',.8,1.2,.01,'%'],['timing','點火提前修正',-8,8,1,'°']],
  [],
  [['bore','缸徑',75,105,.5,' mm'],['stroke','行程',65,110,.1,' mm'],['compression','壓縮比',7,14,.1,' : 1'],['cam','高轉凸輪',0,1,.05,'%']]
]
