import {defaultLook} from './cars.ts'
import {newSystems} from './dynamics.ts'
import {engineeringCost} from './engineering.ts'
import type {Sample} from './telemetry.ts'
import type {RaceResult,Ghost} from './race.ts'
import {condition,newHealth,rememberParts,upgradeCost} from './components.ts'
import {cars,Simulation,type Mode,type Induction,type Setup} from './sim.ts'
import {factoryCount,parts,inductionPrice,mods,modKeys,driveCost,type Drive} from './data.ts'

export const money=(n:number)=>'$'+n.toLocaleString('en-US')
export const displacementCc=(setup:Setup,i:number)=>Math.round(Math.PI*setup.bore**2*setup.stroke*cars[i].cylinders/(cars[i].rotor?8e3:4e3))
export const litres=(setup:Setup,i:number)=> (Math.PI*setup.bore**2*setup.stroke*cars[i].cylinders/(cars[i].rotor?8e6:4e6)).toFixed(2)
export type Pull={hp:number,nm:number,rpm:number,points:number[][],name:string,trace?:Sample[]}
type Gates='t60'|'t100to200'|'t1000'|'trap400'|'trap1000'|'topSpeed'|'stop100'
export type Sprint={t100:number,t200:number,t400:number,name:string,trace?:Sample[]}&Partial<Record<Gates,number>>
export const makeEntry=(i:number,career:boolean)=>({
  owned:!career||!i,setup:structuredClone(cars[i].stock),look:defaultLook(),health:newHealth(),wear:0,temp:25,
  tireTemp:25,tireWear:0,clutchTemp:25,clutchWear:0,battery:1,
  systems:newSystems(cars[i],25),ghost:undefined as Ghost|undefined,races:[] as RaceResult[],
  drives:new Set<Drive>([cars[i].stock.drive]),
  installed:new Set(modKeys.map(k=>k+'-0')),
  pulls:[] as Pull[],runs:[] as Sprint[],parts:new Set<Induction>([cars[i].stock.induction,'na'])
})
const fresh=(career:boolean)=>({career,model:career?0:1,cash:5500,garage:cars.map((_,i)=>makeEntry(i,career)),
  bays:{expanded:false,slots:[-1,-1]}})
export const profiles=[fresh(false),fresh(true)]
export let profile=profiles[0]
export const catalogue=()=>cars.filter(c=>c.id<factoryCount||profile.garage[c.id].owned)
export const current=()=>profile.garage[profile.model]
// Keep pinned slots when a displayed car goes out for a drive. Fill any
// temporarily vacant spaces from this profile's collection, never the dealer.
export function displayBays(){
  const available=(id:number)=>id!==profile.model&&profile.garage[id]?.owned
  const slots=profile.bays.slots.map(id=>available(id)?id:-1)
  for(let side=0;side<2;side++)if(slots[side]<0)
    slots[side]=profile.garage.findIndex((_,id)=>available(id)&&!slots.includes(id))
  return slots
}
export const tuneName=()=> parts[current().setup.induction]+' · '+litres(current().setup,profile.model)+' L'
export const setProfile=(career:boolean)=>profile=profiles[+career]
export function newMotor(trip?:Simulation,temporarySetup?:Setup){
  const car=current()
  const s=new Simulation(profile.model,temporarySetup??car.setup)
  if(trip)s.resumeTrip(trip)
  s.battery=car.battery
  Object.assign(s.systems,car.systems)
  s.health={...car.health}; s.wear=car.wear; s.temp=car.temp
  s.tireTemp=car.tireTemp; s.tireWear=car.tireWear
  s.clutchTemp=car.clutchTemp; s.clutchWear=car.clutchWear
  return s
}
export function saveCondition(s:Simulation){
  const car=profile.garage[s.car.id]
  car.battery=s.battery
  Object.assign(car.systems,s.systems)
  Object.assign(car.health,s.health)
  car.wear=s.wear; car.temp=s.temp
  car.tireTemp=s.tireTemp; car.tireWear=s.tireWear
  car.clutchTemp=s.clutchTemp; car.clutchWear=s.clutchWear
}
export function serviceCost(){
  const c=current()
  // Use the same whole percentages as the three garage gauges.
  const lowestHealth=Math.round(100*(1-Math.max(c.wear,c.tireWear,c.clutchWear,1-condition(c.health))))
  return profile.career && lowestHealth<100 ? Math.min(500,profile.cash) : 0
}
// Enter events from the garage record, never from the previous session's
// (possibly destroyed) motor. This also makes a repeated repair tap harmless.
export function needsRaceService(){
  const entry=current()
  return entry.wear>=1 || entry.systems.fuelLitres<=0
}
export function serviceCar(){
  profile.cash-=serviceCost()
  const c=current()
  Object.assign(c.systems,newSystems(cars[profile.model],Math.min(c.temp,85)),{odometer:c.systems.odometer})
  Object.assign(c,{health:newHealth(),wear:0,temp:Math.min(c.temp,85),tireTemp:25,tireWear:0,clutchTemp:25,clutchWear:0,battery:1})
}
function sameGearing(a:Setup,b:Setup){
  const car=cars[profile.model]
  return (a.finalDrive??car.final)===(b.finalDrive??car.final) &&
    (a.ratios??car.gears).every((ratio,i)=>ratio===(b.ratios??car.gears)[i])
}
export function quote(s:Setup){
  const allowed=cars[profile.model].allowed
  if(!allowed.induction.includes(s.induction)||modKeys.some(k=>!allowed[k].includes(s[k])))return Infinity
  const ratios=s.ratios??cars[profile.model].gears, final=s.finalDrive??cars[profile.model].final
  if(!Object.hasOwn(driveCost,s.drive)||!['open','flutter','recirc'].includes(s.bov)||
    !Number.isFinite(final)||final<2||final>6||ratios.length!==cars[profile.model].gears.length||
    ratios.some((v,i)=>!Number.isFinite(v)||v<.45||v>5.5||(i>0&&ratios[i-1]-v<.05-1e-8)))return Infinity
  const extras=upgradeCost(current().setup,s,current().installed)+engineeringCost(current().setup,s,cars[profile.model].stock)
  if(!Number.isFinite(extras))return Infinity
  if(!profile.career)return 0
  let upgrade=!current().parts.has(s.induction)?inductionPrice[s.induction]:0
  for(const key of modKeys)if(!current().installed.has(key+'-'+s[key]))upgrade+=mods[key][s[key]]!.price
  if(!current().drives.has(s.drive))upgrade+=driveCost[s.drive]
  let tune=sameGearing(s,current().setup)||sameGearing(s,cars[profile.model].stock)?0:300
  for(const key of ['bore','stroke','compression','size','exhaust','cam','fuel','timing','boost'] as const)
    if(s[key]!==current().setup[key]&&s[key]!==cars[profile.model].stock[key])tune+=['bore','stroke','compression'].includes(key)?700:180
  return upgrade+tune+extras
}
export function install(s:Setup){
  const total=quote(s)
  if(total>profile.cash)return false
  profile.cash-=total
  current().drives.add(s.drive)
  current().parts.add(s.induction)
  for(const key of modKeys)current().installed.add(key+'-'+s[key])
  rememberParts(s,current().installed)
  current().setup=structuredClone(s)
  return true
}
export function reward(mode:Mode) {
  if(!profile.career)return ''
  const payout=mode==='road'?3200:1200
  profile.cash+=payout
  return '　+'+money(payout)
}
// Only a reached timing gate earns a place in the on-page history.
export function recordSprint(s:Pick<Simulation,'t100'|'t200'|'t400'>&Partial<Record<Gates,number>>,drive:Drive,run?:Sprint,route="") {
  if(!s.t60&&!s.t100&&!s.t400&&!s.t100to200&&!s.stop100)return
  if(!run){
    run={t100:0,t200:0,t400:0,name:tuneName()+' · '+drive+(route?' · '+route:'')}
    const log=current().runs
    log.unshift(run)
    if(log.length>12)log.pop()
  }
  const {t60,t100,t100to200,t200,t400,t1000,trap400,trap1000,topSpeed,stop100}=s
  return Object.assign(run,{t60,t100,t100to200,t200,t400,t1000,trap400,trap1000,topSpeed,stop100})
}
export function chart(canvas:HTMLCanvasElement,cur:Pull,previous?:Pull){
  const c=canvas.getContext('2d')!
  const max=Math.ceil(Math.max(cur.hp,cur.nm,previous?.hp||0,previous?.nm||0)/100)*100
  const limit=Math.ceil(Math.max(cars[profile.model].redline,cur.points.at(-1)?.[0]||0,previous?.points.at(-1)?.[0]||0)/1000)*1000
  const x=(rpm:number)=>70+rpm/limit*665, y=(v:number)=>288-v/max*250
  c.fillStyle='#131723';c.fillRect(0,0,770,350)
  c.font='23px monospace';c.textAlign='right'
  for(let j=0;j<5;j++){
    c.fillStyle='#414858';c.fillRect(70,y(max*j/4),665,1)
    c.fillStyle='#abb3c8';c.fillText(String(max*j/4),61,y(max*j/4)+6)
  }
  c.textAlign='center'
  const step=limit>14000?4000:2000
  for(let i=0;i<=limit;i+=step)c.fillText(String(i),x(i),324)
  function line(p:Pull,column:number,color:string){
    c.strokeStyle=color;c.lineWidth=5;c.beginPath()
    for(const pt of p.points)c.lineTo(x(pt[0]),y(pt[column]))
    c.stroke()
  }
  if(previous){c.setLineDash([13,9]);line(previous,1,'#bc7359');line(previous,2,'#518886');c.setLineDash([])}
  line(cur,1,'#ff794d');line(cur,2,'#7ce6ce')
}
