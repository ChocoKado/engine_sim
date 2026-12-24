import type {Street} from './street.ts'
import {drawCar,type Look} from './cars.ts'
import {cars,type Car} from './data.ts'
import {routeSettings,crossingOffset,type routeState} from './roadArt.ts'

type Pen=CanvasRenderingContext2D
type Rival={delta:number,speed:number,id:number,ghost?:boolean}
export type TrackView={street?:Street,cockpit?:boolean,clock?:number,racing?:boolean,start?:number,finish?:number,rival?:Rival,state?:ReturnType<typeof routeState>}

// Perspective puts the outside lane further left. Project both the rival's
// front bumper and the far end of each timing stripe with the same offset.
const nearX=337,farX=214,nearY=123,farY=99
export const rivalNose=(leadMetres:number)=>farX+Math.round(14*leadMetres)
const cyan:Look={color:'#56ecfc',wheel:2,ride:0,aero:0}
const lime:Look={color:'#bef541',wheel:2,ride:0,aero:0}
const trafficLook:Look[]=['#7e93bf','#b3a594','#67618f','#768d8d'].map(color=>({color,wheel:0,ride:0,aero:0}))
function stripe(ctx:Pen,metres:number|undefined,finish:boolean){
  if(metres===undefined||metres>25||metres< -45)return
  const x=rivalNose(metres)
  for(let j=-7;j<40;j++){
    const u=x+Math.round(j*(nearX-farX)/(nearY-farY))
    ctx.fillStyle=finish?'#f9f3e6':'#7dffcb'
    ctx.fillRect(u,farY+j,finish?26:8,1)
    if(finish){
      ctx.fillStyle='#202135'
      ctx.fillRect(u+((j&4)?13:0),farY+j,13,1)
    }
  }
  const color=finish?'#ffd971':'#7dffcb'
  ctx.fillStyle='#10192d';ctx.fillRect(x-4,48,4,51)
  ctx.fillStyle=color;ctx.fillRect(x-4,49,2,43)
  ctx.fillStyle='#10192d';ctx.fillRect(x-26,43,49,17)
  ctx.fillStyle=color;ctx.fillRect(x-26,43,49,2)
  ctx.font='bold 10px monospace'
  ctx.fillText(finish?'FINISH':'START',x-(finish?19:16),56)
}

export function roadObjects(ctx:Pen,state:ReturnType<typeof routeState>,d:number,clock:number,car:Car,view:TrackView){
  ctx.save()
  if(view.racing){
    // Additional outside lane, with a crisp exposed edge above the barriers.
    ctx.fillStyle='#161629';ctx.fillRect(0,91,480,22)
    ctx.fillStyle='#34334b';ctx.fillRect(0,93,480,18)
    ctx.fillStyle='#565069';ctx.fillRect(0,92,480,1)
    ctx.fillStyle='#eaa875';ctx.fillRect(0,111,480,1)
    ctx.fillStyle='#878698'
    for(let i=-(Math.floor(d*14)%100);i<480;i+=100)ctx.fillRect(i,108,58,1)
    stripe(ctx,view.start,false)
    stripe(ctx,view.finish,true)
    const rival=view.rival
    if(rival&&Math.abs(rival.delta)<32){
      const other=cars[rival.id]??car,ghost=rival.ghost
      const x=rivalNose(rival.delta)
      const angle=(d+rival.delta)/other.radius
      ctx.fillStyle=ghost?'#53fffd6b':'#101427'
      ctx.fillRect(x-149,farY-2,151,4)
      ctx.translate(x-147,farY-48)
      ctx.scale(.75,.75)
      ctx.globalAlpha=ghost?.65:1
      drawCar(ctx,other.sprite,angle,0,other.paint,angle,ghost?cyan:other.paint===car.paint?lime:undefined)
      ctx.globalAlpha=1
      ctx.fillStyle=ghost?'#55fff3':'#ffb553'
      for(let i=0;i<5;i++)ctx.fillRect(92+i,-5+i,11-i*2,1)
    }
  }else if(view.street){
    const street=view.street
    if(street.traffic.length){
      ctx.fillStyle='#292b3c';ctx.fillRect(0,96,480,13)
      ctx.fillStyle='#9997aa';ctx.fillRect(0,95,480,1)
      ctx.fillStyle='#cdc2ae'
      for(let i=-Math.floor(d*14)%76;i<480;i+=76)ctx.fillRect(i,110,34,1)
      for(const other of street.traffic){
        const dist=other.position-d
        if(Math.abs(dist)>33)continue
        const vehicle=cars[other.id]
        ctx.save()
        ctx.translate(Math.round(159+dist*12-other.lane*42),other.lane?54:70)
        ctx.scale(.77,.77)
        ctx.globalAlpha=other.lane===street.lane&&Math.abs(dist)<12?.36:.95
        ctx.fillStyle='#100e1c';ctx.fillRect(6,62,183,4)
        const angle=other.position/vehicle.radius
        drawCar(ctx,vehicle.sprite,angle,0,vehicle.paint,angle,trafficLook[other.id%4],0,
          {brake:other.braking,headlights:state.tunnel||state.light==='night',now:clock*1000})
        ctx.restore()
      }
    }
    if(street.nextExit&&street.exitIn(d)<75){
      const x=Math.round(315+(street.exitIn(d)-18)*5)
      ctx.fillStyle='#171c28';ctx.fillRect(x+17,52,4,46)
      ctx.fillStyle='#f1f8f5';ctx.fillRect(x,39,40,20)
      ctx.fillStyle='#14615d';ctx.fillRect(x+1,40,38,18)
      ctx.fillStyle='#ecfff6';ctx.font='bold 8px monospace';ctx.fillText('EXIT ↗',x+4,51)
    }
  }else if(routeSettings.traffic&&state.road!=='runway'&&state.road!=='drag'&&state.road!=='circuit'){
    // Adjacent lane traffic owns its own world coordinate; stopping the
    // player does not stop these cars. The simulation clock freezes on pause.
    const urban=state.road==='city'
    const flow=state.road==='pass'?15:24
    // One car per signal cycle in town. Approach for 6 s, brake to
    // the line by 18 s, wait through red and leave once the lights change.
    const phase=clock%21
    const progress=phase<3?phase**2/6:phase<15?phase-1.5:
      phase<18?15-(18-phase)**2/6:15
    const travel=urban?100*(Math.floor(clock/21)+progress/15):flow*clock
    const delta=urban?travel+crossingOffset-d:travel-d-43
    const cycle=Math.floor((delta+50)/100)
    const offset=delta-cycle*100
    const x=Math.round(urban?282+offset*14:240+offset*10.5)
    if(x> -64&&x<544){
      const other=cars[(Math.abs(cycle*7+3))%12]
      ctx.translate(x-55,69)
      ctx.scale(.56,.56)
      ctx.globalAlpha=.90
      ctx.fillStyle='#20213a'
      ctx.fillRect(0,62,196,4)
      drawCar(ctx,other.sprite,travel/other.radius,0,other.paint,undefined,trafficLook[Math.abs(cycle)%trafficLook.length])
    }
  }
  ctx.restore()
}
