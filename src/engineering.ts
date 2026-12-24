import type {Car,Setup} from './data.ts'

// Neutral parts leave all existing factory calibrations exactly as supplied.
// Units are mm for dimensions, degrees for timing and percent for relative trims.
export const adjustments={
  block:['缸體材質',0,2,1,0,['原廠合金','鋁合金','鑄鐵']],
  crank:['曲軸形式',0,2,1,0,['標準配重','輕量曲軸','全配重']],
  crankWeight:['曲軸基重',8,30,.5,16,'kg'],
  piston:['活塞材質',0,2,1,0,['鑄鋁','鍛造鋁','鋼合金']],
  pistonWeight:['單顆活塞',200,620,10,350,'g'],
  rodWeight:['單支連桿',350,840,10,550,'g'],
  rod:['連桿長／行程',1.45,2,.025,1.675,'×'],
  valves:['單缸汽門數',2,5,1,4,'支'],
  chamber:['燃燒室形狀',0,2,1,0,['屋脊型','楔型','半球型']],
  head:['配氣機構',0,2,1,1,['SOHC','DOHC','DOHC + VVT']],
  duration:['凸輪持續角',220,320,2,256,'°'],
  lift:['汽門揚程',7,14,.1,10,'mm'],
  intake:['進氣歧管長度',180,560,10,360,'mm'],
  header:['排氣歧管長度',260,960,20,600,'mm'],
  diameter:['尾管內徑',40,115,1,65,'mm'],
  length:['排氣管長度',.7,4,.1,2.4,'m'],
  impeller:['壓縮葉輪入口',36,92,1,60,'mm'],
  turbine:['排氣葉輪出口',36,92,1,56,'mm'],
  ar:['渦輪 A/R',.4,1.4,.01,.8,''],
  spring:['旁通閥彈簧',0,1.2,.05,0,'bar'],
  pulley:['機增皮帶輪速比',.65,1.55,.05,1,'×'],
  crossover:['雙增壓交接',1800,8500,100,4200,'rpm']
} as const
export type Dimension=keyof typeof adjustments
export const tables={
  fuel:['供油',-12,12,0,'%'],timing:['點火',-6,6,0,'°'],
  boost:['增壓',30,100,100,'%'],torque:['扭力',30,100,100,'%']
} as const
export type TableKey=keyof typeof tables
export type Engineering=Partial<Record<Dimension,number>>&{
  maps?:Partial<Record<TableKey,number[]>>
  gears?:number[]
  unequalHeader?:boolean
}
export const value=(e:Engineering|undefined,k:Dimension)=>e?.[k]??adjustments[k][4]
const clamp=(x:number)=>Math.min(1,Math.max(0,x))

export function engineeringCost(before:Setup,after:Setup,stock:Setup){
  const e=after.engineering
  if(!e)return 0
  let fee=0
  if(e.unequalHeader!==undefined&&typeof e.unequalHeader!=='boolean')return Infinity
  if(!!e.unequalHeader!==!!before.engineering?.unequalHeader&&!!e.unequalHeader!==!!stock.engineering?.unequalHeader)fee+=180
  for(const k of Object.keys(adjustments) as Dimension[]){
    const [,min,max,step]=adjustments[k],n=value(e,k)
    if(!Number.isFinite(n)||n<min||n>max||Math.abs(Math.round((n-min)/step)-(n-min)/step)>1e-5)return Infinity
    if(n!==value(before.engineering,k)&&n!==value(stock.engineering,k))fee+=180
  }
  for(const k of [...Object.keys(tables) as TableKey[],'gears'] as const){
    const gears=k==='gears', n=gears?e.gears:e.maps?.[k]
    if(!n)continue
    const [,lo,hi,base]=gears?tables.boost:tables[k]
    if(!Array.isArray(n)||n.length!==(gears?after.ratios?.length??n.length:20)
      ||(gears&&(n.length<1||n.length>12))||!n.every(x=>Number.isInteger(x)&&x>=lo&&x<=hi))return Infinity
    const same=(s:Setup)=>{
      const ref=gears?s.engineering?.gears:s.engineering?.maps?.[k]
      return n.every((x,i)=>x===(ref?.[i]??base))
    }
    if(!same(before)&&!same(stock))fee+=120
  }
  return fee
}

// Four speed sites, five load sites. These trims are applied after the
// older single-axis base tune, and clamp to the edge outside the grid.
export function trim(e:Engineering|undefined,k:TableKey,rev:number,load:number){
  const map=e?.maps?.[k]
  if(!map)return tables[k][3]
  const x=clamp(load)*5-1, y=clamp(rev)*4-1
  const col=Math.min(3,Math.max(0,Math.floor(x)))
  const row=Math.min(2,Math.max(0,Math.floor(y)))
  const i=row*5+col, fx=Math.max(0,x-col), fy=Math.max(0,y-row)
  return (map[i]*(1-fx)+map[i+1]*fx)*(1-fy)+(map[i+5]*(1-fx)+map[i+6]*fx)*fy
}
export function breathing(e:Engineering,rev:number,boost:number,rotor=false){
  const low=1-2*rev
  const intake=(value(e,'intake')-360)/200, exhaust=(value(e,'header')-600)/360
  const diameter=(value(e,'diameter')-65)/40
  const valves=rotor?0:value(e,'valves')-4
  let head=0
  if(!rotor){
    // Long open periods and large lifts favour high-speed filling. Variable
    // timing closes the intake earlier at low speed and softens reversion.
    const type=value(e,'head'),vvt=type===2
    const duration=(value(e,'duration')-256)/64
    const lift=(value(e,'lift')-10)/4
    head=(type===0?.037-.104*rev:vvt?.014+.037*(1-rev):0)
      +duration*(.255*rev-.143)*(vvt?.4+.6*rev:1)
      +lift*(.087*rev-.025)
      +[0,.026-.061*rev,-.012+.039*rev][value(e,'chamber')]
  }
  return 1+head+low*(intake*.047+exhaust*.035-valves*.036+(e.unequalHeader?.017:0))
    + diameter*(rev*.067-.028+boost*.014) - (value(e,'length')-2.4)*rev*.007
}
export function rotatingMass(e:Engineering,rotor=false) {
  const weights=1+.38*(value(e,'crankWeight')/16-1)+(rotor?0:
    .14*(value(e,'pistonWeight')/350-1)+.15*(value(e,'rodWeight')/550-1))
  return weights*[1,.86,1.115][value(e,'crank')]*(rotor?1:[1,.956,1.081][value(e,'piston')])
}
// Estimate the complete installed package. A vehicle's stock mass already
// includes its own engine, so swaps and subsequent edits use only the delta.
export function engineMass(car:Car,s=car.stock){
  const e=s.engineering,n=car.rotor?car.cylinders/2:car.cylinders
  const displacement=Math.PI*s.bore**2*s.stroke*n/4e6
  const casting=(27+displacement*15+n*4.3)*[1,.79,1.24][value(e,'block')]
  const crank=value(e,'crankWeight')*[1,.86,1.115][value(e,'crank')]
  const moving=car.rotor?n*8:n*(value(e,'pistonWeight')+value(e,'rodWeight'))/1000
  const head=car.rotor?8:n*([4.0,5.5,6.1][value(e,'head')]+.28*(value(e,'valves')-4))
  const induction=s.induction==='na'?0:['twin','sequential','compound','twincharge'].includes(s.induction)?33:20
  return Math.round(casting+crank+moving+head+induction+18+(car.ersKw??0)*.23+(car.ersKj??0)*.018)
}
export function valvePenalty(e?:Engineering){
  return Math.max(0,value(e,'lift')-10)*105+Math.max(0,value(e,'duration')-256)*3
}
// Higher force on a thinner section offsets the inertia advantage. The
// default parts keep the existing factory calibration exactly unchanged.
export function strength(e:Engineering|undefined,rotor=false){
  const piston=rotor?1:Math.sqrt(value(e,'pistonWeight')/350)*[1,1.18,1.26][value(e,'piston')]
  const rod=rotor?1:Math.sqrt(value(e,'rodWeight')/550)
  const crank=Math.sqrt(value(e,'crankWeight')/16)*[1,.94,1.08][value(e,'crank')]
  return {piston,rod,crank}
}
export function boostShape(e:Engineering) {
  const hot=value(e,'turbine')/56, cold=value(e,'impeller')/60, ar=value(e,'ar')/.8
  return {
    flow:1/(.4*cold+.3*hot+.3*ar),
    lag:.43*cold**2+.42*hot**2+.15*ar
  }
}
// A normalized efficiency island for game tuning. Larger wheels move the
// design flow rightward and sustain pressure at high engine airflows.
export function compressorEfficiency(e:Engineering,flow:number,pressure:number){
  const wheel=value(e,'impeller')/60, throat=value(e,'turbine')/56
  const goal=.66*wheel**1.6, height=.9*wheel
  const offset=(flow-goal)/(.65*wheel), above=(pressure-height)/1.35
  const choke=Math.max(0,flow/(throat*(value(e,'ar')/.8)**.44)-.72)
  return Math.max(.36,.79-.16*offset**2-.14*above**2-.22*choke)
}
export function compressorFactor(e:Engineering,rev:number,boost:number){
  if(e.impeller===undefined&&e.turbine===undefined&&e.ar===undefined)return 1
  // Normalize to the original control so returning all knobs to baseline
  // always restores the original pressure.
  return compressorEfficiency(e,rev,boost)/compressorEfficiency({},rev,boost)
}
