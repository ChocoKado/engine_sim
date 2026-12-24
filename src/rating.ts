import {mods,type Car,type Setup} from './data.ts'
import {compounds,defaultDynamics} from './dynamics.ts'
import {engineMass,strength} from './engineering.ts'
import {previewPull} from './dyno.ts'

// Leave room for further gains on factory race tyres and high-downforce chassis.
const softCeiling=(value:number,limit:number,room:number)=>{
  const extra=value-(limit-room)
  return extra<=0?value:limit-room*Math.exp(-extra/room)
}
const cap=(value:number,max:number)=>Math.round(Math.min(max,Math.max(0,value)))
export const maxima=[360,200,160,160,120]
export const labels=['馬力重量比','乾地抓地','傳動效率','熱負荷與耐久','煞車與濕地']
// 1,000 game points. No permanent bonuses for buying or repeatedly switching parts.
// Always compare a healthy car on the same surface, blending cold launch and warm grip.
export function rating(car:Car,s:Setup,pull=previewPull(car.id,s)){
  const dynamics={...defaultDynamics(car),...s.dynamics},tire=compounds[dynamics.compound]
  const mass=car.mass+engineMass(car,s)-engineMass(car)+(s.drive==='AWD'&&car.stock.drive!=='AWD'?65:0)
  const hw=s.hardware,parts=strength(s.engineering,car.rotor)
  const hpPerTon=pull.hp*1000/(mass+car.driverKg)
  const power=360*(1-Math.exp(-hpPerTon/330))
  const pressure=(dynamics.pressure-(car.openWheel?21:32))/12
  const grip=tire.grip*(1.145-.3*tire.cold)*(car.tireGrip??1)*(car.chassis?.grip??1)*(1-.09*pressure**2)
  const wheel=(s.ratios??car.gears)[0]*(s.finalDrive??car.final)*pull.nm/car.radius
  const front=car.chassis?.front??.52
  const drive=s.drive==='AWD'?1:s.drive==='FWD'?front-.12:1-front+.11
  const excess=Math.max(0,wheel*.88/(9.81*mass*grip*drive)-1)
  const traction=110*grip+drive*22+dynamics.lsd*.09-22*Math.min(2,excess)*(1-dynamics.tcs*.007)
  const margin=car.clutchNm*mods.clutch[s.clutch].capacity/Math.max(1,pull.nm)
  const ratios=s.ratios??car.gears
  const top=car.radius*.12*Math.PI*(car.redline+mods.ecu[s.ecu].rpm)/ratios.at(-1)!/(s.finalDrive??car.final)
  const speedPotential=Math.cbrt(Math.max(1,pull.hp)*745.7*.86/(.6125*car.cd*car.area*(car.chassis?.roadDrag??1)))*3.6
  const wide=ratios.slice(1).reduce((sum,r,i)=>sum+Math.max(0,.6-r/ratios[i]),0)
  const transmission=96+Math.min(32,(margin-1)*30)-Math.max(0,1-margin)*94+
    6*s.flywheel+3*s.ecu+2*s.pipe-50*Math.abs(top/speedPotential-1.11)-58*wide+
    12*Math.min(1,wheel/(mass*9.81))-(dynamics.governor?Math.max(0,speedPotential-(car.chassis?.governor??Infinity))*.17:0)
  const strain=Math.max(0,pull.nm/car.referenceNm-1)
  const durability=118-58*strain-3*s.ecu-1.1*Math.max(0,s.timing)-5*Number(s.antiLag)
    +9*(hw?.radiator??0)+6*(hw?.intercooler??0)+6*(hw?.piston??0)+5*(hw?.rod??0)
    +4*(hw?.crank??0)+4*(hw?.valves??0)+4*(hw?.turbo??0)+2*(hw?.pump??0)+2*(hw?.injectors??0)
    +14*(parts.piston+parts.rod+parts.crank-3)-4*(tire.wear-1)-Math.max(0,98-dynamics.octane)*1.6
  const brakes=58*tire.rain*grip+16*Number(dynamics.abs)+13*Number(dynamics.racePads)+dynamics.wing*.45
  const values=[power,softCeiling(traction,200,46),transmission,durability,softCeiling(brakes,120,23)].map((v,i)=>cap(v,maxima[i]))
  const total=values.reduce((a,b)=>a+b,0)
  const rank=['D','C','B','A','S','S+','X'][[450,525,600,675,750,825].filter(n=>total>=n).length]
  return {values,total,rank,margin,excess}
}
export type Rating=ReturnType<typeof rating>
