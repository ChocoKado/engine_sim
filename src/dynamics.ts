import type {Car} from './data.ts'

// Game calibrations. Pressures are cold gauge psi, angles degrees, temperatures °C.
export const compounds = {
  street: {name:'街胎',grip:1.05,cold:.04,hot:92,wear:1,drag:1,rain:1},
  performance: {name:'高性能街胎',grip:1.16,cold:.035,hot:86,wear:1.45,drag:1.05,rain:.91},
  sport: {name:'半熱熔',grip:1.19,cold:.12,hot:100,wear:1.6,drag:1.08,rain:.82},
  slick: {name:'全熱熔',grip:1.25,cold:.23,hot:112,wear:2.1,drag:1.1,rain:.5},
  drag: {name:'直線胎',grip:1.31,cold:.13,hot:87,wear:3.8,drag:1.45,rain:.52},
  wet: {name:'雨胎',grip:.96,cold:.035,hot:72,wear:1.8,drag:1.17,rain:1.22},
  soft: {name:'軟胎',grip:1.07,cold:.09,hot:92,wear:2.4,drag:1.09,rain:.72},
  medium: {name:'中胎',grip:1,cold:.065,hot:100,wear:1,drag:1,rain:.76},
  hard: {name:'硬胎',grip:.97,cold:.16,hot:117,wear:.6,drag:.94,rain:.76}
}
export type Compound=keyof typeof compounds
export type Dynamics={
  governor?:boolean
  engineStart?:boolean
  compound:Compound
  pressure:number
  octane:number
  abs:boolean
  tcs:number
  lsd:number
  frontShare:number
  spring:number
  wing:number
  racePads:boolean
  recover:number
  strategy:'balanced'|'qualify'|'endurance'
  drs:boolean
  pit:boolean
}
// Garage projects display a Pxx series number. DRS and gearbox hardware
// belong to the chassis and follow it even after multiple engine swaps.
export const supportsDrs=(car:Car)=>Boolean(car.openWheel&&(car.formulaYear??0)>=2012)
export const defaultDynamics=(car:Car):Dynamics=>({
  governor:!!car.chassis?.governor,engineStart:false,compound:car.openWheel?'medium':'street',pressure:car.openWheel?21:32,
  octane:98,abs:true,tcs:0,lsd:35,frontShare:40,spring:50,wing:10,
  racePads:!!car.openWheel,recover:100,strategy:'balanced',drs:false,pit:false
})

export function newSystems(car:Car,temp=85){
  const fuelCapacity=car.openWheel?85:52
  return {
    fuelCapacity,fuelLitres:fuelCapacity,fuelLph:0,oilTemp:temp,oilPressure:0,
    iat:25,egt:temp,afr:14.7,turboRpm:0,brakeTemp:25,heatSoak:0,odometer:0
  }
}
export type Systems=ReturnType<typeof newSystems>

const clamp=(n:number)=>Math.min(1,Math.max(0,n))
const approach=(from:number,to:number,dt:number,tau:number)=>from+(to-from)*(1-Math.exp(-dt/tau))

// Track stored heat separately from instantaneous compression heating.
// Stock reference sweeps start with a cold intercooler. Repeated runs and
// low-speed running retain heat, high airflow and an upgraded core remove it.
export function heatCycle(sys:Systems,dt:number,coolant:number,speed:number,rev:number,
  load:number,boost:number,intercooling:number,lean:number,timing:number,als:boolean,wear:number){
  const airflow=clamp(speed/150)
  const heatIn=load*rev*(12+21*boost)*(1-.53*intercooling)+Math.max(0,coolant-99)*.3
  // The core absorbs heat slowly across several pulls. On lift the lower
  // inlet temperature and passing air let it shed stored heat more quickly.
  const equilibrium=heatIn/(1+1.6*airflow)
  const tau=equilibrium>sys.heatSoak?32:21
  sys.heatSoak=approach(sys.heatSoak,equilibrium,dt,tau/(1+airflow))
  const soak=Math.max(0,sys.heatSoak-7)
  sys.iat=34.85+(31-18*intercooling)*boost+.23*(coolant-85)+soak
  sys.egt=approach(sys.egt,205+rev*185+load*(445+boost*48+lean*345-timing*5)+(als?430:0),dt,1.65)
  sys.oilTemp=approach(sys.oilTemp,coolant+rev*(7+load*(17+boost*4)),dt,25)
  sys.oilPressure=Math.min(6,(.82+rev*4.8)*(1-clamp(wear)*.42)*Math.max(.43,1+(95-sys.oilTemp)*.008))
  return soak
}

// Gas mass in kg/s from the same trapped air used by the cylinder model.
// Fuel cut on overrun consumes nothing. Idle still needs enough to run auxiliaries.
export function burnFuel(sys:Systems,dt:number,rpm:number,capacity:number,charge:number,
  mixture:number,load:number,boost:number,cut:boolean){
  sys.afr=cut?0:(14.7-load*(1.65+.6*clamp(boost)))/mixture
  const air=charge*capacity*rpm/(287*(sys.iat+273.15)*120)
  sys.fuelLph=cut?0:Math.max(.58,air*3600/(.745*sys.afr))
  sys.fuelLitres=Math.max(0,sys.fuelLitres-dt*sys.fuelLph/3600)
}

// Dry longitudinal grip with an adjustable front torque cap. The second axle
// cannot use torque lost to wheelspin when the centre split is fixed.
export function axleLoad(front:number,frontShare:number){
  const split=frontShare/100
  return Math.min(front/Math.max(.001,split),(1-front)/Math.max(.001,1-split))
}
export function brakeFade(temp:number,racePads:boolean){
  const hot=clamp((temp-(racePads?630:345))/(racePads?320:260))
  const cold=racePads?clamp((110-temp)/100):0
  return 1-.63*hot-.08*cold
}
export function shiftSeconds(car:Car,up:boolean,quick:boolean){
  if(!car.openWheel)return up?(quick?.105:.205):(quick?.135:.15)
  const year=car.formulaYear??0
  if(up)return year<2000?(quick?.145:.245):year<2010?.104:year<2020?.095:.086
  return year<2000?.15:year<2010?.135:year<2020?.13:.122
}
