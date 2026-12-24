import {cars, factoryCount, inductionPrice, modKeys, type Car, type Drive, type Induction} from './data.ts'
import {catalogue, profile, profiles, makeEntry} from './game.ts'
import {rememberParts} from './components.ts'
import {Simulation} from './sim.ts'
import {engineMass,engineeringCost,strength,valvePenalty,value,type Engineering} from './engineering.ts'

// Order is specified once per four-stroke cycle, or once per shaft revolution
// for a rotary. Chamber volume on a rotary is counted once per rotor.
export const layouts = {
  I3:[1,3,2], I4:[1,3,4,2], I6:[1,5,3,6,2,4],
  V6:[1,4,2,5,3,6], V8:[1,5,4,8,6,3,7,2],
  V10:[1,6,5,10,2,7,3,8,4,9], V12:[1,7,5,11,3,9,6,12,2,8,4,10],
  H4:[1,3,2,4], H6:[1,6,3,2,5,4], '2R':[1,2], '3R':[1,3,2]
}
export type Layout = keyof typeof layouts
export const ersPacks = {
  0:{name:'無電能',kw:0,kj:0,price:0},
  60:{name:'KERS 60 kW',kw:60,kj:400,price:1600},
  120:{name:'ERS 120 kW',kw:120,kj:1200,price:2800}
} as const
export type ErsOption = keyof typeof ersPacks
export interface Blueprint {
  brand:string; name:string; chassis:number; mass:number; cd:number; area:number; drive:Drive
  layout:Layout; order:number[]; cc:number; compression:number; redline:number
  induction:Induction; ers?:ErsOption; donor:number|null
  code?:string; engineering?:Engineering; bore?:number; stroke?:number; cam?:number; boost?:number
}
export function blueprint():Blueprint{
  const c=cars[profile.model]
  const index=catalogue().filter(car=>car.project).length+1
  return {brand:'KADO',name:'RX-'+String(index).padStart(2,'0'),chassis:c.id,mass:Math.max(500,Math.min(2600,c.mass)),cd:c.cd,area:c.area,
    drive:profile.garage[c.id].setup.drive,layout:'I4',order:[...layouts.I4],cc:2000,compression:9.5,
    redline:7800,induction:'turbo',ers:0,donor:null}
}
export function displacementBounds(layout:Layout){
  const n=layouts[layout].length
  return [Math.ceil(n*180/10)*10,n*950]
}
export function validOrder(order:number[],n:number){
  return order.length===n&&new Set(order).size===n&&order.every(i=>Number.isInteger(i)&&i>=1&&i<=n)
}
const label=/^[\p{L}\p{N}][\p{L}\p{N} ._\-]{0,13}$/u
export function problem(b:Blueprint){
  if(!label.test(b.brand.trim())||!label.test(b.name.trim()))return '品牌與型號各限 1–14 字，可用中英文、數字、空格及 . _ -'
  if(!profile.garage[b.chassis]?.owned||!cars[b.chassis])return '請先取得底盤車輛'
  if(!['FWD','RWD','AWD'].includes(b.drive)||
    !(b.mass>=500&&b.mass<=2600&&b.cd>=.2&&b.cd<=1.1&&b.area>=1.2&&b.area<=3))return '底盤數值超出範圍'
  if(b.donor!==null)return profile.garage[b.donor]?.owned?'':'請先取得引擎來源車'
  if(b.code?.trim()&&!label.test(b.code.trim()))return '引擎型號限 1–14 字，可用中英文、數字、空格及 . _ -'
  if(b.bore!==undefined&&!(b.bore>=70&&b.bore<=115)||b.stroke!==undefined&&!(b.stroke>=38&&b.stroke<=110)||
    b.cam!==undefined&&!(b.cam>=0&&b.cam<=1)||b.boost!==undefined&&!(b.boost>=.2&&b.boost<=2))return '引擎尺寸或調校數值超出範圍'
  const base=cars[0].stock
  if(!Number.isFinite(engineeringCost(base,{...base,engineering:b.engineering},base)))return '請檢查引擎技術設定'
  const ers=b.ers??0
  if(!Object.hasOwn(layouts,b.layout)||!Object.hasOwn(inductionPrice,b.induction)||!Object.hasOwn(ersPacks,ers))return '請選擇引擎與進氣'
  const [min,max]=displacementBounds(b.layout)
  if(!validOrder(b.order,layouts[b.layout].length))return '點火順序不可重複或缺號'
  const manual=b.bore!==undefined&&b.stroke!==undefined
  const validCc=manual?b.cc>=146*b.order.length-1&&b.cc<=1143*b.order.length+1:b.cc>=min&&b.cc<=max
  if(!validCc||!(b.compression>=7&&b.compression<=14&&b.redline>=5000&&b.redline<=19000))return '引擎數值超出範圍'
  return ''
}
export function buildEstimate(b:Blueprint){
  const ersCost=ersPacks[b.ers??0]?.price??0
  const base=cars[0].stock
  return b.donor!==null?2400:1800+layouts[b.layout].length*200+inductionPrice[b.induction]+ersCost+
    engineeringCost(base,{...base,engineering:b.engineering},base)
}
export const buildPrice=(b:Blueprint)=>profile.career?buildEstimate(b):0
export function dimensions(b:Blueprint){
  const perCylinder=b.cc*4000/(Math.PI*layouts[b.layout].length)
  const bore=b.bore??Math.max(75,Math.min(105,Math.round(Math.cbrt(perCylinder*1.04)*2)/2))
  const stroke=b.stroke??Math.max(38,Math.min(110,Math.round(perCylinder/(bore*bore)*10)/10))
  return {bore,stroke}
}
export function design(b:Blueprint):Car{
  const issue=problem(b)
  if(issue)throw new Error(issue)
  const shell=cars[b.chassis], chassis=profile.garage[b.chassis].setup
  const source=b.donor===null?undefined:cars[b.donor]
  const rotor=source?!!source.rotor:b.layout.endsWith('R')
  const family=source?.family??b.layout, units=layouts[b.layout].length
  const cylinders=source?.cylinders??(rotor?units*2:units)
  const {bore,stroke}=dimensions(b)
  const redline=source?.redline??b.redline
  const shape=family.startsWith('H')?-.015:family.startsWith('V')?.018:0
  const highRev=redline>11500?.06:0
  const ve:[number,number][]=source?structuredClone(source.ve):
    [0,.2,.4,.6,.76,.9,1].map((x,i)=>[Math.round(redline*x),
      (rotor?[.5,.56,.65,.71,.76,.77,.66]:[.6,.74,.85,.94,.96+highRev*.5,.92+highRev,.78+highRev])[i]+shape*(x-.5)])
  const order=source?[...source.order]:rotor?[...b.order,...b.order.map(i=>i+units)]:[...b.order]
  const stock=source?structuredClone(profile.garage[source.id].setup):{
    ...cars[0].stock,bore,stroke,compression:b.compression,induction:b.induction,
    engineering:structuredClone(b.engineering),cam:b.cam??.5,
    boost:b.boost??.7,launchRpm:Math.round(Math.min(6800,redline*.48)/100)*100
  }
  // Keep the host transmission, differential and final drive on a swap.
  stock.drive=b.drive
  stock.dynamics=structuredClone(chassis.dynamics)
  if(stock.engineering?.gears)stock.engineering.gears=shell.gears.map((_,i)=>stock.engineering?.gears?.[i]??100)
  delete stock.ratios
  delete stock.finalDrive
  const pack=ersPacks[b.ers??0]
  const ersKw=source?source.ersKw:(pack.kw||undefined)
  const ersKj=source?source.ersKj:(pack.kj||undefined)
  const cc=Math.round(Math.PI*bore**2*stroke*units/4000)
  const size=cc*(rotor?2:1)/1000
  const car:Car={...shell,id:cars.length,project:true,price:0,name:b.brand.trim()+' '+b.name.trim(),
    series:'P'+String(cars.length-factoryCount+1).padStart(2,'0'),code:source?.code??(b.code?.trim()||family+'-'+cc),
    family,cylinders,redline,rotor,stock,order,ve,ersKw,ersKj,electricStartKmh:source?.electricStartKmh,
    donor:source?.name,voice:source?(source.voice??source.id):factoryCount+Object.keys(layouts).indexOf(family),
    idle:source?.idle??Math.round(720+Math.min(2600,(redline-5000)*.16)+(rotor?110:0)),
    inertia:source?.inertia??Math.max(.06,(.09+size*.07)*(redline>11500?.55:1)),
    clutchNm:source?.clutchNm??Math.round(size*150+65+(ersKw??0)*2.2),
    mass:b.mass,area:b.area,cd:b.cd,gears:[...chassis.ratios??shell.gears],final:chassis.finalDrive??shell.final,
    referenceHp:0,referenceNm:0}
  car.mass=b.mass+engineMass(car)-engineMass(shell)
  return car
}

// Design-time estimates for comparing alternatives. Ratings never modify
// performance; real failures still come from the thermal and stress model.
export function designReport(car:Car){
  const s=car.stock,e=s.engineering
  const mass=engineMass(car)
  const boost=s.induction==='na'?0:s.boost
  const meanSpeed=car.rotor?0:2*s.stroke*car.redline/60000
  const chamber=car.rotor?0:value(e,'chamber')
  const knock=Math.max(0,s.compression+3.25*boost+(chamber===1?.26:chamber===2?-.2:0)-12.7)
  const parts=strength(e,car.rotor)
  const margin=Math.min(parts.crank,parts.piston,parts.rod)
  const stress=1.7*Math.max(0,meanSpeed-20)/margin+
    Math.max(0,1-margin)*30+knock*10/parts.piston+Math.max(0,boost-1.45)*18+
    (car.rotor?0:Math.max(0,valvePenalty(e)-250)*.06)
  const reliability=Math.round(Math.max(0,100-stress))
  const output=Math.min(1,car.referenceHp/(mass*2.85))
  const response=Math.min(1,car.referenceNm/(mass*3))
  const score=Math.round(output*35+response*20+reliability*.45)
  const chamberCc=car.rotor?0:Math.PI*s.bore**2*s.stroke/(4000*(s.compression-1))
  const advice=knock>1?'爆震風險高，降低增壓或壓縮比。':
    meanSpeed>26?'平均活塞速度偏高，縮短行程或降低紅線。':
    !car.rotor&&valvePenalty(e)>380?'高轉可能發生汽門浮動，降低揚程或縮短持續角。':
    margin<.85?'輕量零件強度較低，注意超轉和增壓。':'動力與耐久配置穩定。'
  return {mass,reliability,score,meanSpeed,chamberCc,advice}
}
// Measure a draft without appending a temporary ID or touching the dyno cache.
export function rateDesign(car:Car){
  const sim=new Simulation(car,{...car.stock,damage:false})
  let hp=0,nm=0
  for(let i=0;i<840&&sim.rpm<sim.redline-60;i++){
    sim.step(1/60,1,'dyno')
    hp=Math.max(sim.hp,hp);nm=Math.max(sim.torque,nm)
  }
  car.referenceHp=Math.round(hp)
  car.referenceNm=Math.round(nm)
  return car
}
export function assemble(b:Blueprint){
  const car=design(b), price=buildPrice(b)
  if(profile.cash<price)throw new Error('生涯資金不足')
  rateDesign(car)
  if(!car.referenceHp||!car.referenceNm)throw new Error('無法運轉，請檢查引擎設計')
  cars.push(car)
  for(const player of profiles){
    const owner=player===profile
    const entry=makeEntry(car.id,player.career)
    entry.owned=owner
    if(owner){
      entry.look={...player.garage[b.chassis].look}
      rememberParts(entry.setup,entry.installed)
      for(const k of modKeys)entry.installed.add(k+'-'+entry.setup[k])
    }
    player.garage.push(entry)
  }
  profile.cash-=price
  profile.model=car.id
  return car
}
