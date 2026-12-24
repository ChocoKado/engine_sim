import {routeState,routeSettings,routes,crossingOffset,type Road} from './roadArt.ts'

export type StreetCar={id:number,lane:number,position:number,speed:number,target:number,braking:boolean}
export type RouteState=ReturnType<typeof routeState>
type Duel={id:number,start:number,meters:number,speed:number,time:number,target:number}
export const streetRoads=['bay','city','coast','pass','tunnel'] as const
export const isStreet=(r:Road['road'])=>streetRoads.some(id=>id===r)
const trafficModels=[20,16,27,0,37,38,41,25,11,26,24,22,31,4,21,6,8]
const clamp=(x:number,l=0,h=1)=>Math.max(l,Math.min(x,h))
const safeDistance=(speed:number)=>4+speed/3.6*.85

// Player and traffic positions share the trip odometer, also across an exit.
// No collision wall in free drive. An unsafe pass earns no score.
export class Street {
  lane=0
  lateral=0
  signal=0
  passes=0
  cruise=0
  challenge?:Duel
  offer?:number
  traffic:StreetCar[]=[]
  nextExit?:Road['road']
  wins=0
  notice=''
  private exitAfter=Infinity
  private branch?:Road
  private after=110
  private until=0
  private lastRoad=''
  private idx=0
  private integral=0
  private seed:number
  constructor(seed=Math.floor(Math.random()*0xffffffff)){this.seed=seed}
  private random(){
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
    return this.seed/4294967296
  }
  state(distance:number,time:number){
    return routeState(distance,time,this.branch??routeSettings)
  }
  routeTo(road:Road['road'],distance:number){
    this.exitAfter=(Math.floor(distance/600)+1)*600
    this.nextExit=road
  }
  exitIn(distance:number){return Math.max(0,Math.ceil(this.exitAfter-distance))}
  changeLane(distance:number){
    if(this.signal>.55)return false
    const to=1-this.lane
    if(this.traffic.some(a=>a.lane===to&&Math.abs(a.position-distance)<8))return false
    this.lane=to
    this.signal=1.2
    return true
  }
  setCruise(speed:number){
    this.cruise=clamp(speed,0,180)
    this.integral=0
  }
  assist(speed:number,d:number,route:RouteState,dt:number){
    let target=this.cruise
    for(const car of this.traffic)if(car.lane===this.lane&&car.position>d){
      const gap=car.position-d-safeDistance(speed)
      target=Math.min(target,Math.max(0,car.speed+gap*1.55))
    }
    if(route.signal!=='green'&&route.signalIn<165)
      target=Math.min(target,Math.sqrt(7*Math.max(0,route.signalIn-3))*3.6)
    const error=target-speed
    this.integral=clamp(this.integral+dt*error*.03,-.08,.48)
    return {gas:target===0?0:clamp(error*.061+this.integral,0,.85),
      brake:target===0&&speed<3?.55:clamp((-error-.6)*.044,0,.88)}
  }
  accept(d:number,v:number){
    if(this.offer===undefined||this.challenge)return false
    this.challenge={id:this.offer,start:d,meters:0,speed:v,time:0,target:145+this.random()*84}
    this.offer=undefined
    this.traffic.length=0
    this.setCruise(0)
    return true
  }
  tick(dt:number,before:number,d:number,v:number,time:number,scripted=false,traffic=routeSettings.traffic){
    this.notice=''
    if(this.nextExit&&d>=this.exitAfter&&!this.challenge){
      this.branch={...routeSettings,road:this.nextExit,tour:false}
      this.notice='駛入 '+routes[this.nextExit].name
      this.nextExit=undefined;this.exitAfter=Infinity
    }
    const state=this.state(d,time)
    this.signal=Math.max(0,this.signal-dt)
    this.lateral+=clamp(this.lane-this.lateral,-dt*1.8,dt*1.8)
    if(scripted){
      this.challenge=undefined;this.offer=undefined;this.traffic.length=0;this.lastRoad=''
      this.lane=this.lateral=this.signal=0
      return state
    }
    const duel=this.challenge
    if(duel){
      const prev=duel.meters
      duel.speed+=clamp(duel.target-duel.speed,-6*dt,dt*(13+duel.target*.02))
      duel.meters+=duel.speed/3.6*dt;duel.time+=dt
      if(Math.max(duel.meters,d-duel.start)>=400||duel.time>45){
        const win=d-duel.start>=400&&(duel.meters<400||
          (duel.start+400-before)/Math.max(.00001,d-before)<(400-prev)/Math.max(.00001,duel.meters-prev))
        if(win)this.wins++
        this.notice=(win?'街頭勝出':'對手勝出')+' · 400 m · '+duel.time.toFixed(2)+' s'
        this.after=d+300+this.random()*300
        this.challenge=undefined;this.lastRoad=''
      }
      return state
    }
    if(!isStreet(state.road)||!traffic){
      this.offer=undefined;this.traffic.length=0;this.lastRoad=''
      return state
    }
    if(this.offer!==undefined&&time>=this.until){this.offer=undefined;this.after=d+235+this.random()*300}
    if(this.offer===undefined&&v>35&&d>=this.after){
      this.offer=trafficModels[Math.floor(this.random()*trafficModels.length)]
      this.until=time+8
    }
    if(state.road!==this.lastRoad){
      this.lastRoad=state.road;this.traffic.length=0
      for(let i=0;i<6;i++)this.spawn(d+55+i*66,state)
    }
    const urban=state.road==='city'
    for(const a of this.traffic){
      const old=a.position
      let target=a.target
      if(urban&&state.signal!=='green'){
        const gap=((crossingOffset-old)%600+600)%600
        target=Math.min(target,Math.sqrt(Math.max(0,gap-3)*7)*3.6)
      }
      for(const b of this.traffic)if(b!==a&&a.lane===b.lane&&b.position>old)
        target=Math.min(target,Math.max(0,b.speed+1.5*(b.position-old-safeDistance(a.speed))))
      if(a.lane===this.lane&&old<before-4)
        target=Math.min(target,Math.max(0,v+(before-old-safeDistance(a.speed))*1.65))
      a.braking=a.speed>target+1
      a.speed+=clamp(target-a.speed,-dt*16,dt*7)
      a.position+=a.speed/3.6*dt
      if(old>=before&&a.position<d&&a.lane!==this.lane&&Math.abs(this.lateral-this.lane)<.1){
        this.passes++;this.notice='超車成功 · '+this.passes+' 次'
      }
      if(a.position>d+490)Object.assign(a,this.car(d-58,state))
      else if(a.position<d-70){
        let ahead=d+90
        for(const other of this.traffic)if(other!==a&&other.position<d+395)ahead=Math.max(ahead,other.position+55)
        Object.assign(a,this.car(Math.min(d+465,ahead),state))
      }
    }
    return state
  }
  private car(position:number,state:RouteState){
    const speed=(state.road==='city'?31:state.road==='pass'?47:62)+this.random()*30
    return {position,speed,target:speed,braking:false,lane:++this.idx%2,id:trafficModels[Math.floor(this.random()*trafficModels.length)]}
  }
  private spawn(position:number,state:RouteState){this.traffic.push(this.car(position,state))}
}
