import test from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,cars} from '../src/sim.ts'
import {blueprint,design} from '../src/projects.ts'
import {Race} from '../src/race.ts'

const caddy=cars[46]
const create=()=>new Simulation(caddy,structuredClone(caddy.stock))

test('V-Series.R launches at zero crank speed on the traction motor, then fires the V8 once at 60 km/h',()=>{
  assert.equal(caddy.name,'Cadillac V-Series.R')
  const s=create(),fuel=s.systems.fuelLitres
  s.step(2,0,'road')
  assert.ok(s.electricOnly&&s.running&&!s.stalled)
  assert.equal(s.battery,1)
  assert.equal(s.rpm+s.speed+s.crank+s.systems.fuelLph,0)
  let spent=0
  for(let i=0;i<1800&&s.electricOnly;i++){
    s.step(1/180,1,'road')
    spent+=s.ersPower/180
    assert.equal(s.systems.fuelLitres,fuel)
    assert.ok(s.hp<=caddy.ersKw/.7457+1e-6)
    if(s.speed<60)assert.ok(s.electricOnly&&!s.startBurst&&!s.rpm)
  }
  assert.ok(s.speed>=60&&s.speed<60.1&&s.t60>0&&s.t60<10)
  assert.ok(Math.abs(spent-(1-s.battery)*caddy.ersKj)<1e-6)
  assert.ok(spent>.5*caddy.mass*(60/3.6)**2/1000)
  assert.ok(!s.electricOnly&&s.startBurst>0&&s.rpm>4000)
  s.step(.65,1,'road')
  assert.ok(s.hp>300&&s.systems.fuelLitres<fuel&&s.startBurst===0)
  s.step(.6,0,'road',1)
  assert.ok(s.speed>0&&s.speed<60&&!s.electricOnly&&s.ersPower<0)
  s.step(1,1,'road')
  assert.ok(!s.electricOnly&&s.speed>60&&!s.startBurst)
  s.step(5,0,'road',1)
  const position=s.distance
  assert.ok(s.electricOnly&&!s.speed&&!s.rpm)
  s.step(1.5,1,'road')
  assert.ok(s.sprint===2&&s.distance>position&&s.t60===0&&s.electricOnly)
})

test('Electric launch obeys partial throttle, disconnected clutch, braking and regeneration',()=>{
  const s=create()
  s.step(1,1,'road',0,true,1,true)
  s.step(1,1,'road',1,true,0,true)
  assert.equal(s.speed,0)
  assert.equal(s.battery,1)
  s.step(2,.5,'road',0,true,0,true)
  assert.ok(s.speed>5&&s.speed<25&&s.rpm===0&&s.running)
  const before=s.battery
  s.step(.1,0,'road',.6,true,0,true)
  assert.ok(s.ersPower<0&&s.battery>before&&s.electricOnly)
  s.step(7,1,'road',0,true,0,true)
  assert.ok(s.gear===1&&s.rpm>0&&!s.electricOnly&&s.running&&!s.stalled)
})

test('Rolling starts, dyno, free revs and low battery bypass EV, EV remains available to a hybrid donor',()=>{
  for(const mode of ['dyno','free','road']){
    const s=create()
    if(mode==='road')s.battery=.1
    s.step(1,.6,mode)
    assert.ok(!s.electricOnly&&s.rpm>0&&s.systems.fuelLph>0)
  }
  const player=create()
  const roll=new Race('roll',player,46)
  player.step(1/60,1,'road')
  roll.step(player,1/60)
  assert.ok(!player.electricOnly&&!roll.opponent.electricOnly&&player.speed>59)
  const start=create(),drag=new Race('drag',start,46)
  start.step(.5,1,'road')
  drag.step(start,.5)
  assert.ok(start.electricOnly&&drag.opponent.electricOnly)
  assert.equal(design({...blueprint(),chassis:46}).electricStartKmh,undefined)
  assert.equal(design({...blueprint(),chassis:1,donor:46}).electricStartKmh,60)
})

test('V8 standing start is selectable without changing the default electric launch',()=>{
  const race=create(),pit=create()
  race.dynamics.engineStart=true
  for(const s of [race,pit]){
    s.step(1,0,'road')
    s.step(3.5,1,'road')
  }
  assert.ok(!race.electricOnly&&race.rpm>0&&race.t100>0&&race.t100<3.5)
  assert.ok(race.systems.fuelLitres<pit.systems.fuelLitres)
  assert.ok(pit.electricOnly&&!pit.t100&&!pit.rpm)
})
