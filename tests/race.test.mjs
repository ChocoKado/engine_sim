import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {Race,captureGhost,ghostAt} from '../src/race.ts'
import {sample} from '../src/telemetry.ts'

const dt=1/60
const car=(id=1)=>new Simulation(id,structuredClone(cars[id].stock))
const seconds=n=>n.toFixed(2)+' s'
function tick(s,race,throttle=1,brake=0){
  s.step(dt,throttle,'road',brake)
  return race.step(s,dt)
}
function runToFinish(s,race,throttle=1){
  for(let i=0;i<60*(race.deadline+1)&&!race.result;i++)tick(s,race,throttle)
  assert.ok(race.result,'race should settle')
  return race.result
}
function recording(throttle){
  const s=car(),trace=[]
  for(let i=0;i<60*40&&!s.t400;i++){
    s.step(dt,throttle,'road')
    sample(trace,s,s.sprintTime)
  }
  assert.ok(s.t400>0)
  return captureGhost(trace,s.t400,s.trap400)
}

test('Ghost frames are an independent snapshot clipped and interpolated at the gates',()=>{
  const trace=[{time:1,distance:2,speed:14.4},{time:3,distance:18,speed:43.2},
    {time:15.01,distance:400.5,speed:180}]
  const g=captureGhost(trace,15,179)
  trace[0].distance=999;trace.length=0
  assert.equal(g.frames.length,4)
  assert.deepEqual(ghostAt(g,-1),{distance:0,speed:0})
  assert.equal(ghostAt(g,2).distance,10)
  assert.ok(Math.abs(ghostAt(g,2).speed-28.8)<1e-6)
  assert.deepEqual(ghostAt(g,15),{distance:400,speed:179})
  assert.equal(ghostAt(g,30).distance,400)
  assert.throws(()=>new Race('ghost',car(),0),/幽靈/)
})

test('A delayed player and ghost launch together and a faster 400 m earns the win',()=>{
  const g=recording(.95),s=car(),race=new Race('ghost',s,0,g)
  for(let i=0;i<120;i++)tick(s,race,0)
  assert.equal(race.time,0)
  assert.equal(race.marker.rival.delta,0)
  assert.equal(race.marker.rival.speed,0)
  for(let i=0;i<180;i++)tick(s,race)
  assert.ok(Math.abs(race.time-s.sprintTime)<1e-6)
  const other=ghostAt(g,race.time)
  assert.ok(Math.abs(race.marker.rival.delta+s.distance-other.distance)<1e-6)
  assert.equal(race.marker.rival.speed,other.speed)
  const result=runToFinish(s,race)
  assert.ok(s.t400<g.time && s.t400+2>g.time)
  assert.equal(result.win,true)
  assert.equal(race.time,s.t400)
  assert.equal(race.marker.finish,0)
  assert.equal(race.marker.rival.delta,ghostAt(g,s.t400).distance-400)
  assert.equal(result.value,seconds(s.t400))
  assert.equal(result.against,'對手 '+seconds(g.time))
  assert.equal(result.bonus,1600)
})

test('Matching a ghost exactly is not a new best, even with a fractional launch tick',()=>{
  const g=recording(1),s=car(),race=new Race('ghost',s,0,g)
  const result=runToFinish(s,race)
  assert.equal(s.t400,g.time)
  assert.equal(result.win,false)
  assert.equal(result.bonus,0)
  assert.equal(result.value,seconds(g.time))
})

test('A stop and relaunch cannot reset the ghost clock or starting line',()=>{
  const g=recording(1),s=car(),race=new Race('ghost',s,0,g)
  for(let i=0;i<75;i++)tick(s,race)
  for(let i=0;i<110;i++)tick(s,race,0,1)
  assert.equal(s.speed,0)
  const time=race.time,position=s.distance,gap=race.marker.rival.delta
  for(let i=0;i<60;i++)tick(s,race,0,1)
  assert.equal(s.distance,position)
  assert.ok(race.marker.rival.delta>gap)
  assert.ok(Math.abs(race.time-time-1)<1e-6)
  for(let i=0;i<30&&s.sprint===1;i++)tick(s,race)
  assert.equal(s.sprint,2)
  assert.ok(Math.abs(race.marker.finish-(400-s.distance))<1e-6)
  assert.ok(race.time>s.sprintTime+3)
  const result=runToFinish(s,race)
  assert.equal(result.win,false)
  assert.ok(parseFloat(result.value)>g.time)
  assert.equal(race.marker.rival.speed,0)
})

test('A ghost slower than 45 s remains beatable and failures settle only once',()=>{
  const s=car(),race=new Race('ghost',s,0,captureGhost([],54,52))
  assert.ok(race.deadline>=54)
  s.running=false
  const result=race.step(s,dt)
  assert.equal(result.win,false)
  assert.equal(result.value,'未完成')
  assert.equal(result.bonus,0)
  assert.equal(race.fail('再次熄火'),result)
  assert.equal(race.step(s,10),result)
})

test('AI follows the same road, grade, weather and grip without changing the stock setup',()=>{
  const player=car(),race=new Race('drag',player,15),ai=race.opponent
  assert.notEqual(ai.setup,cars[15].stock)
  for(const weather of ['rain','snow','clear']){
    Object.assign(player,{grade:3.5,weather,airScale:.92,gripScale:.79})
    tick(player,race)
    for(const key of ['grade','weather','airScale','gripScale'])assert.equal(ai[key],player[key])
  }
  assert.equal(ai.distance,0)
  for(let i=0;i<60;i++)tick(player,race)
  assert.ok(ai.distance>0)
  assert.equal(race.marker.rival.delta,ai.distance-player.distance)
  assert.equal(race.marker.rival.id,15)
})

test('Drag racing still counts reaction delay and reports the first car across the line',()=>{
  const player=car(),race=new Race('drag',player,1)
  for(let i=0;i<45;i++)tick(player,race,0)
  assert.ok(Math.abs(race.time-.75)<1e-6)
  assert.ok(race.marker.rival.delta>0)
  const result=runToFinish(player,race)
  assert.equal(result.win,false)
  assert.ok(parseFloat(result.value)>player.t400+.7)
  assert.equal(result.against,'對手 '+seconds(race.rivalTime))
  assert.equal(race.progress,1)
  assert.equal(race.step(player,dt),result)
})

test('Rolling starts align both cars at 60 km/h without awarding standing-start gates',()=>{
  const player=car(15),race=new Race('roll',player,0)
  assert.equal(player.speed,60)
  assert.equal(race.opponent.speed,60)
  assert.equal(race.marker.finish,600)
  assert.ok(player.rpm<=player.redline)
  assert.equal(runToFinish(player,race).win,true)
  assert.ok(player.distance>=600 && player.distance<603)
  assert.equal(player.t60+player.t100+player.t200+player.t400,0)
  assert.ok(player.t100to200>0)
})

test('Top speed compares the peaks at 30 s and does not require a finish line',()=>{
  const player=car(15),race=new Race('top',player,0)
  assert.equal(race.marker.finish,undefined)
  for(let i=0;i<1799;i++)tick(player,race,i<1470?1:0,i<1470?0:1)
  assert.equal(race.result,undefined)
  const result=tick(player,race,0,1)
  assert.ok(race.top>player.speed)
  assert.equal(result.value,race.top.toFixed(1)+' km/h')
  assert.equal(result.win,race.top>race.rivalTop)
})

test('Endurance uses the full trip rather than a new standing start, with a separate timeout',()=>{
  const player=car(),race=new Race('endurance',player,0)
  player.distance=2000
  assert.equal(race.step(player,100),undefined)
  assert.equal(race.marker.finish,1000)
  player.distance=3000
  assert.equal(race.step(player,20).bonus,3600)
  const stopped=car(),expired=new Race('endurance',stopped,0)
  assert.equal(expired.step(stopped,120).win,false)
})

test('Builder challenge accepts an on-time crossing and rejects a late one',()=>{
  for(const [position,win] of [[400,true],[399.99,false]]){
    const player=car(),race=new Race('builder',player,0)
    player.distance=390
    assert.equal(race.step(player,14.98),undefined)
    player.distance=position
    const result=race.step(player,.02)
    assert.equal(result.win,win)
    assert.equal(result.bonus,win?1600:0)
  }
})

test('Dyno challenge uses the displayed whole-hp score, with no award on interruption',()=>{
  const player=car(),race=new Race('dyno',player,0,undefined,300)
  assert.equal(race.step(player,dt),undefined)
  const result=race.finishDyno(299.8)
  assert.equal(result.value,'300 hp')
  assert.equal(result.win,true)
  assert.equal(race.finishDyno(123),result)
  const failed=new Race('dyno',player,0,undefined,300)
  assert.equal(failed.fail('拉轉中斷').bonus,0)
  assert.equal(failed.finishDyno(500).win,false)
})
