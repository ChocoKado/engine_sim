import test from 'node:test'
import assert from 'node:assert/strict'
import {cars, Simulation} from '../src/sim.ts'
import {shiftSeconds} from '../src/dynamics.ts'

const motor=(id=1,dynamics={},setup={})=>new Simulation(id,{...cars[id].stock,dynamics,...setup})
function rolling(speed,dynamics={},id=1){
  const s=motor(id,dynamics)
  s.speed=speed
  s.gear=4
  s.rpm=s.targetRpm
  return s
}

test('Standing start gates use the current stint, each trap reports actual road speed',()=>{
  const s=motor()
  for(let lap=0;lap<2;lap++){
    s.step(29,1,'road')
    assert.ok(s.t60>0&&s.t60<s.t100&&s.t100<s.t400&&s.t400<s.t1000)
    assert.ok(s.trap400>130&&s.trap400<200&&s.trap1000>200)
    assert.ok(s.topSpeed>s.trap1000)
    assert.equal(s.t100to200,s.t200-s.t100)
    assert.equal(s.stop100,0)
    s.step(14,0,'road',1)
    assert.equal(s.speed,0)
    assert.ok(s.stop100>20&&s.stop100<95)
    assert.equal(s.sprint,lap+1)
    assert.ok(Math.abs(s.systems.odometer*1000-s.distance)<1e-6)
  }
})
test('Braking gates require braking through 100 and no interruption',()=>{
  const s=rolling(110)
  s.step(.6,0,'road',1)
  assert.ok(s.speed<100)
  s.step(.1,0,'road')
  s.step(10,0,'road',1)
  assert.equal(s.stop100,0)
  const slow=rolling(95)
  slow.step(10,0,'road',1)
  assert.equal(slow.stop100,0)
})
test('Flying starts earn a 100–200 split but never create a standing start or ghost',()=>{
  const s=rolling(60)
  s.step(25,1,'road')
  assert.ok(s.topSpeed>200&&s.distance>1000&&s.t100to200>0)
  assert.equal(s.t60+s.t100+s.t200+s.t400+s.t1000,0)
  s.step(10,0,'road',1)
  s.step(4,1,'road')
  assert.ok(s.t60>0&&!s.t100to200)
})
test('Brake lock, ABS intervention and hot pad fade change stopping distance',()=>{
  const brake=(abs,racePads,temp)=>{
    const s=rolling(122,{abs,racePads})
    s.systems.brakeTemp=temp
    s.step(.12,0,'road',1)
    const flags={abs:s.abs,lock:s.brakeLock}
    s.step(12,0,'road',1)
    assert.equal(s.speed,0)
    return {flags,metres:s.stop100}
  }
  const cold=brake(true,false,25),locked=brake(false,false,25)
  assert.ok(cold.flags.abs&&!cold.flags.lock)
  assert.ok(locked.flags.lock&&!locked.flags.abs)
  assert.ok(locked.metres>cold.metres)
  assert.ok(brake(true,false,600).metres>brake(true,true,600).metres)
})
test('Fuel delivery, enrichment, heat soak, shaft speed and starvation are measurable',()=>{
  const turbo=motor(),hot=motor(),na=motor(0)
  hot.systems.heatSoak=33
  for(const s of [turbo,hot,na])s.step(4,1,'dyno')
  const sys=turbo.systems
  assert.ok(sys.oilPressure>2&&sys.egt>450&&sys.turboRpm>50000)
  assert.equal(na.systems.turboRpm,0)
  assert.ok(sys.fuelLitres<sys.fuelCapacity&&sys.fuelLph>10&&sys.afr<14.7)
  assert.ok(hot.systems.iat>sys.iat&&hot.hp<turbo.hp)
  const coasting=rolling(125)
  coasting.step(.5,0,'road',0,true)
  assert.equal(coasting.systems.fuelLph,0)
  sys.fuelLitres=.00001
  turbo.step(.2,1,'dyno')
  assert.equal(sys.fuelLitres,0)
  assert.equal(sys.fuelLph+sys.oilPressure+turbo.rpm,0)
  assert.ok(!turbo.running&&!turbo.stalled&&!turbo.fault)
})
test('Octane and heat management change knock, intake temperature and output',()=>{
  const tune=octane=>motor(1,{octane},{compression:10.6})
  const low=tune(92),high=tune(102),cool=motor(1,{}, {hardware:{intercooler:1}})
  for(const s of [low,high,cool])s.step(5,1,'dyno')
  assert.ok(low.knock>high.knock&&low.hp<high.hp)
  assert.ok(cool.systems.iat<high.systems.iat)
})
test('Tyres, cold pressure, TCS, differential lock, suspension and AWD split affect launches',()=>{
  const start=(dynamics,grip=1,drive='RWD')=>{
    const s=motor(2,dynamics,{drive,induction:'screw',boost:1.2,clutch:1})
    s.gripScale=grip
    s.tireTemp=75
    s.step(1.2,1,'road')
    return s
  }
  const open=start({}),controlled=start({tcs:100})
  assert.ok(controlled.tcs&&controlled.slip<open.slip&&controlled.tireWear<open.tireWear)
  assert.ok(start({pressure:22}).speed<open.speed)
  assert.ok(start({lsd:90}).speed>start({lsd:5}).speed)
  assert.ok(start({spring:10}).pitch<start({spring:95}).pitch)
  assert.ok(start({frontShare:40},1,'AWD').speed>start({frontShare:85},1,'AWD').speed)
  assert.ok(start({compound:'slick'}).speed>start({compound:'wet'}).speed)
  assert.ok(start({compound:'slick'},.73).speed<start({compound:'wet'},.73).speed)
})
test('Road grade changes coasting distance without moving a stationary car',()=>{
  const flat=rolling(100),hill=rolling(100),parked=motor()
  parked.grade=-6
  parked.step(3,0,'road')
  assert.equal(parked.distance,0)
  hill.grade=6
  for(const s of [flat,hill])s.step(2,0,'road',0,true,1)
  assert.ok(flat.speed>hill.speed)
})
test('DRS requires a suitable era, dry high-speed acceleration, and no pit limiter',()=>{
  const sprint=(id,drs,pit=false,grip=1)=>{
    const s=motor(id,{drs,pit})
    s.gripScale=grip
    s.step(10,1,'road')
    return s
  }
  const open=sprint(15,true)
  assert.ok(open.drs&&open.speed>sprint(15,false).speed)
  open.step(.01,0,'road',.4)
  assert.equal(open.drs,false)
  assert.equal(sprint(13,true).drs,false)
  assert.equal(sprint(15,true,false,.73).drs,false)
  const pit=sprint(15,true,true)
  assert.ok(pit.speed>78&&pit.speed<80.5&&!pit.drs)
  assert.ok(shiftSeconds(cars[12],true,true)>shiftSeconds(cars[15],true,true))
})
test('ERS qualifying deploys earlier, endurance conserves, zero recovery blocks passive regen',()=>{
  const charge=(strategy,recover=100)=>{
    const s=motor(15,{strategy,recover})
    s.step(3,.74,'road')
    return s
  }
  const q=charge('qualify'),race=charge('balanced'),save=charge('endurance')
  assert.ok(q.battery<race.battery&&race.battery<save.battery)
  const none=charge('balanced',0)
  const before=none.battery
  none.step(.5,0,'road',1)
  assert.equal(none.battery,before)
  const old=race.battery
  race.step(.5,0,'road',1)
  assert.ok(race.battery>old)
})
