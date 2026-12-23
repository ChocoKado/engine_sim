import {Simulation,cars} from './sim.ts'
import type {Sample} from './telemetry.ts'

export const events={
  drag:['直線對決','DRAG','靜止起步，先通過 400 m 獲勝。'],
  roll:['滾動加速','ROLL','以 60 km/h 起跑，比拚 600 m 再加速。'],
  ghost:['幽靈挑戰','GHOST','挑戰本車最佳 400 m。車動時同步起跑，中途停車照常計時。'],
  top:['極速對決','V-MAX','機場跑道 30 秒，比最高車速。'],
  endurance:['耐久挑戰','ENDURO','在 120 秒內跑完 3 km，保護引擎。'],
  builder:['自製車挑戰','BUILDER','用自製車在 15 秒內跑完 400 m。'],
  dyno:['馬力對決','DYNO','原廠基礎上，限額改裝挑戰馬力目標。']
} as const
export type EventId=keyof typeof events
export type RaceResult={event:EventId,win:boolean,value:string,against:string,bonus:number}
export type Ghost={time:number,frames:{time:number,distance:number,speed:number}[]}
export function captureGhost(trace:Sample[],time:number,speed:number):Ghost{
  const frames=[{time:0,distance:0,speed:0}]
  for(const p of trace)if(p.time>0&&p.time<time)frames.push({time:p.time,distance:p.distance,speed:p.speed})
  frames.push({time,distance:400,speed})
  return {time,frames}
}
export function ghostAt(g:Ghost,t:number){
  let lo=0,hi=g.frames.length-1
  while(hi-lo>1){
    const m=(lo+hi)>>1
    if(g.frames[m].time<t)lo=m
    else hi=m
  }
  const a=g.frames[lo],b=g.frames[hi],w=Math.max(0,Math.min(1,(t-a.time)/(b.time-a.time||1)))
  return {distance:a.distance+(b.distance-a.distance)*w,speed:a.speed+(b.speed-a.speed)*w}
}
function rolling(s:Simulation){
  s.speed=60
  while(s.gear<s.car.gears.length && s.targetRpm>s.redline*.72)s.gear++
  s.rpm=Math.max(s.car.idle,s.targetRpm)
}
export const duels:EventId[]=['drag','roll','top']
const mps=(v:number)=>v.toFixed(1)+' km/h'
const clock=(t:number)=>t.toFixed(2)+' s'
export class Race {
  event:EventId
  opponent?:Simulation
  ghost?:Ghost
  time=0
  metres:number
  deadline:number
  rivalTime=0
  top=0
  rivalTop=0
  result?:RaceResult
  private last=0
  private origin:number
  private target:number
  private distance=0
  private aiDistance=0
  private playerId:number
  private ghostSprint?:number
  constructor(event:EventId,player:Simulation,opponentId:number,ghost?:Ghost,target=0){
    this.event=event
    this.playerId=player.car.id
    this.metres=event==='roll'?600:event==='endurance'?3000:event==='top'||event==='dyno'?Infinity:400
    this.deadline=event==='top'?30:event==='endurance'?120:event==='builder'?15:45
    this.origin=player.distance
    this.target=target
    if(event==='ghost'){
      if(!ghost)throw new Error('尚無幽靈紀錄')
      this.ghost=ghost
      this.rivalTime=ghost.time
      // A first recorded run can take longer than a normal drag race.
      this.deadline=ghost.time+6
    }
    if(duels.includes(event)){
      const car=cars[opponentId]
      this.opponent=new Simulation(car.id,structuredClone(car.stock))
      this.opponent.temp=player.temp
      if(event==='roll'){rolling(player);rolling(this.opponent)}
    }
  }
  get marker(){
    const ai=this.opponent,g=this.ghost
    return {racing:true,start:-this.distance,finish:Number.isFinite(this.metres)?this.metres-this.distance:undefined,
      rival:ai?{id:ai.car.id,delta:this.aiDistance-this.distance,speed:ai.speed}:
        g?{id:this.playerId,delta:this.aiDistance-this.distance,speed:this.time>g.time?0:ghostAt(g,this.time).speed,ghost:true}:undefined}
  }
  get progress(){return Math.min(1,this.event==='top'?this.time/30:this.distance/this.metres)}
  get status(){
    if(this.ghost&&this.ghostSprint===undefined)return '起步後同步計時 · 400 m'
    const gap=this.distance-this.aiDistance
    const info=this.event==='top'?mps(this.top)+' / '+mps(this.rivalTop):
      Math.max(0,Math.ceil(this.metres-this.distance))+' m'+(this.ghost||this.opponent?' · '+(gap>=0?'領先 ':'落後 ')+Math.abs(gap).toFixed(1)+' m':'')
    return clock(this.time)+' · '+info
  }
  fail(reason:string){
    return this.result??(this.result={event:this.event,win:false,value:'未完成',against:reason,bonus:0})
  }
  finishDyno(hp:number){
    const score=Math.round(hp)
    return this.finish(score>=this.target,score+' hp','目標 '+this.target+' hp')
  }
  private finish(win:boolean,value:string,against:string){
    return this.result??(this.result={event:this.event,win,value,against,bonus:win?this.event==='endurance'?3600:1600:0})
  }
  // Track time starts at the lights, except for a ghost recorded from first motion.
  step(s:Simulation,dt:number){
    if(this.result||this.event==='dyno')return this.result
    if(!s.running)return this.fail('引擎停止運轉')
    if(!(dt>0)||!Number.isFinite(dt))return
    const ai=this.opponent,g=this.ghost,prev=this.time,previousRival=this.aiDistance
    this.last=this.distance
    this.distance=s.distance-this.origin
    if(g&&this.ghostSprint===undefined){
      if(this.distance<=0)return
      this.ghostSprint=s.sprint
      // The clutch can bite partway through the fixed step. Use the same
      // initial fraction as the telemetry clock, then count all stops.
      dt=Math.min(dt,s.sprintTime||dt)
    }
    this.time+=dt
    this.top=Math.max(this.top,s.speed)
    if(ai){
      ai.airScale=s.airScale;ai.gripScale=s.gripScale;ai.grade=s.grade;ai.weather=s.weather
      ai.step(dt,prev>=.16||this.event==='roll'?1:0,'road')
      this.aiDistance=ai.distance
      this.rivalTop=Math.max(this.rivalTop,ai.speed)
      if(!this.rivalTime&&ai.distance>=this.metres)
        this.rivalTime=prev+dt*(this.metres-previousRival)/(ai.distance-previousRival)
    }else if(g){
      this.aiDistance=ghostAt(g,this.time).distance
    }
    if(this.event==='top'){
      if(this.time>=this.deadline-1e-6)return this.finish(this.top>this.rivalTop,mps(this.top),'對手 '+mps(this.rivalTop))
      return
    }
    if(this.distance>=this.metres){
      // For an uninterrupted ghost run the physics sub-step already knows
      // the precise crossing. A relaunch changes sprint, never the race clock.
      const time=g&&this.ghostSprint===s.sprint&&s.t400?s.t400:
        prev+dt*(this.metres-this.last)/(this.distance-this.last)
      this.time=time
      this.distance=this.metres
      this.aiDistance=g?ghostAt(g,time).distance:previousRival+(this.aiDistance-previousRival)*(time-prev)/dt
      const other=this.rivalTime?'對手 '+clock(this.rivalTime):ai?'領先 '+Math.max(0,this.metres-this.aiDistance).toFixed(1)+' m':'限時 '+clock(this.deadline)
      return this.finish(time<=this.deadline+1e-9&&(!this.rivalTime||time<this.rivalTime),clock(time),other)
    }
    if(this.time>=this.deadline-1e-6||this.rivalTime&&this.time>this.rivalTime+6){
      const other=this.rivalTime?'對手 '+clock(this.rivalTime):'限時 '+clock(this.deadline)
      return this.finish(false,Math.round(this.distance)+' m',other)
    }
  }
}
