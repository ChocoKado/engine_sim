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
// Keep the opening minute at 10 Hz for launches and the ghost. A long cruise
// doubles the time bucket size as needed instead of removing a block of time.
// Timing gates keep their exact frames even when two fall in the same bucket.
export const sampleLimit=1200
const detailSeconds=60
// One sprint has seven timing gates and a final stop. Keep headroom for
// future gates, but don't let repeated force signals bypass the memory cap.
const gateLimit=16
type Sampling={period:number,gates:Set<Sample>}
const sampling=new WeakMap<Sample[],Sampling>()
function bucket(frame:Sample,period:number){
  return Math.floor((frame.time-detailSeconds+1e-6)/period)
}
function sameBucket(a:Sample,b:Sample,state:Sampling){
  return a.time>detailSeconds&&!state.gates.has(a)&&!state.gates.has(b)&&bucket(a,state.period)===bucket(b,state.period)
}
function compact(trace:Sample[],state:Sampling){
  state.period*=2
  let count=0
  for(const point of trace){
    if(count&&sameBucket(trace[count-1],point,state))count--
    trace[count++]=point
  }
  trace.length=count
}
export function sample(trace:Sample[],s:Simulation,time:number,force=false){
  const last=trace[trace.length-1]
  if(!Number.isFinite(time)||time<0||(last&&time<=last.time))return
  const stop=last&&last.speed>0&&s.speed===0
  const tooSoon=last&&time-last.time<(time>detailSeconds?.5:.1)-1e-6
  if(tooSoon&&!force&&!stop)return
  let state=sampling.get(trace)
  if(!state||!last){
    state={period:.5,gates:new Set()}
    sampling.set(trace,state)
  }
  if(tooSoon&&state.gates.size>=gateLimit)return
  const frame=snapshot(s,time)
  if((!last||force||stop)&&state.gates.size<gateLimit)state.gates.add(frame)
  while(trace.length>=sampleLimit)compact(trace,state)
  if(trace.length&&sameBucket(trace[trace.length-1],frame,state))trace.pop()
  trace.push(frame)
}

// Time, not the sample index, drives the scrubber and cursor. Discrete gear
// changes happen at their recorded instant. Never mutate the stored frames.
const keys=Object.keys(channels) as Channel[]
export function atTime(trace:Sample[],time:number,out={} as Sample):Sample|undefined{
  if(!trace.length)return
  let lo=0,hi=trace.length-1
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(trace[mid].time<=time)lo=mid
    else hi=mid
  }
  const a=trace[lo],b=trace[hi]
  if(time<=a.time)return Object.assign(out,a)
  if(time>=b.time)return Object.assign(out,b)
  const weight=(time-a.time)/(b.time-a.time)
  out.time=time
  out.distance=a.distance+(b.distance-a.distance)*weight
  for(const k of keys)out[k]=k==='gear'?a.gear:a[k]+(b[k]-a[k])*weight
  return out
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
  sprint:'400 m',kilometre:'1,000 m',accel:'0–200 km/h',braking:'100–0 煞停',vmax:'極速 · 最長 180 秒'
}
export type Goal=keyof typeof goals
// Compare rolling peaks to tolerate limiter oscillation. A single slow
// gear change cannot end the run, even near the end of the straight.
export class TopSpeedRun {
  private since=0
  private peak=0
  done(elapsed:number,top:number){
    if(top-this.peak>=.25){
      this.peak=top
      this.since=elapsed
    }
    return elapsed>=180||elapsed>=60&&top>0&&elapsed-this.since>=5
  }
}
export function goalDone(goal:Goal,s:Simulation,elapsed:number,run:TopSpeedRun){
  if(goal==='vmax')return run.done(elapsed,s.topSpeed)
  return !!({sprint:s.t400,kilometre:s.t1000,accel:s.t200,braking:s.stop100}[goal])||elapsed>=65
}
