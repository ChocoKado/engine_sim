import type {Simulation} from './sim.ts'
import type {Sprint} from './game.ts'

// Each sample is a flat snapshot so the simulation can safely keep running.
export const channels = {
  speed:['車速','km/h',1], rpm:['轉速','rpm',0],gear:['檔位','',0], throttle:['油門','%',0],
  boost:['增壓','bar',2],slip:['打滑','%',1],hp:['引擎','hp',1],wheel:['輪上估值','hp',1],
  loss:['傳動損失估值','hp',1], torque:['扭力','Nm',1],afr:['空燃比','',2],spark:['點火修正','°',1],
  iat:['進氣','°C',0],egt:['排氣','°C',0],fuel:['油耗','L/h',1],ers:['電能','kW',1],
  temp:['水溫','°C',0],brake:['煞車','%',0],turbo:['渦輪','rpm',0]
} as const
export type Channel=keyof typeof channels
export type Sample=Record<Channel,number>&{time:number,distance:number}
export function snapshot(s:Simulation,time:number):Sample{
  const {speed,rpm,gear,boost,hp,torque,temp,systems,ersPower,throttle,slip,brake}=s
  const efficiency=s.setup.drive==='AWD'?.84:s.setup.drive==='FWD'?.92:.895
  const wheel=hp*efficiency*(1-Math.min(1,s.clutchSlip))
  return {time,distance:s.sprintDistance,speed,rpm,gear,boost,hp,torque,temp,ers:ersPower,
    wheel,loss:hp-wheel,throttle:throttle*100,slip:slip*100,brake:brake*100,spark:s.sparkTrim,
    afr:systems.afr,iat:systems.iat,egt:systems.egt,fuel:systems.fuelLph,turbo:systems.turboRpm}
}
// Keep the launch and gates at full resolution. Thin the remainder on long cruises.
export function sample(trace:Sample[],s:Simulation,time:number,force=false){
  if(!force && trace.length && time-trace.at(-1)!.time<(time>60?.5:.1)-1e-6)return
  if(trace.length>=1200)trace.splice(600,100)
  const frame=snapshot(s,time)
  if(trace.at(-1)?.time===time)trace[trace.length-1]=frame
  else trace.push(frame)
}
export function gates(r:Sprint){
  const seconds=(x?:number)=>x?x.toFixed(2)+' s':'—'
  const trap=(t?:number,v?:number)=>seconds(t)+(v?' · '+v.toFixed(1)+' km/h':'')
  return [
    ['0–60',seconds(r.t60)],['0–100',seconds(r.t100)],
    ['100–200',seconds(r.t100to200)],['0–200',seconds(r.t200)],
    ['400 m',trap(r.t400,r.trap400)],['1,000 m',trap(r.t1000,r.trap1000)],
    ['100–0',r.stop100?r.stop100.toFixed(1)+' m':'—'],['極速',r.topSpeed?r.topSpeed.toFixed(1)+' km/h':'—']
  ]
}
export function gateChanged(s:Simulation,r?:Sprint){
  return !!(s.t60||s.t100||s.t400||s.t100to200||s.stop100)&&(!r||s.t60!==r.t60||s.t100!==r.t100||
    s.t200!==r.t200||s.t400!==r.t400||s.t1000!==r.t1000||s.stop100!==r.stop100||s.t100to200!==r.t100to200)
}
export function testControls(key:string,s:Simulation){
  if(key==='braking'&&s.topSpeed>=108)return {gas:0,brake:1}
  return {gas:1,brake:0}
}
export const goals={
  sprint:'400 m',kilometre:'1,000 m',accel:'0–200 km/h',braking:'100–0 煞停',vmax:'極速 · 60 秒'
}
export type Goal=keyof typeof goals
export function goalDone(goal:Goal,s:Simulation,elapsed:number){
  return !!({sprint:s.t400,kilometre:s.t1000,accel:s.t200,braking:s.stop100,vmax:elapsed>=60}[goal])||elapsed>=65
}
