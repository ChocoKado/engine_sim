import test from 'node:test'
import assert from 'node:assert/strict'
import {current,makeEntry,needsRaceService,newMotor,profile,saveCondition,serviceCar,serviceCost,setProfile} from '../src/game.ts'
import {Race} from '../src/race.ts'
import {RenderClock,renderSize} from '../src/renderClock.ts'

function fresh(t,career){
  const previous=profile.career
  setProfile(career)
  const {model,cash}=profile
  const original=current()
  profile.garage[model]=makeEntry(model,career)
  t.after(()=>{
    profile.garage[model]=original
    profile.cash=cash
    setProfile(previous)
  })
}

for(const career of [true,false])test('A seized motor can be serviced once and immediately race again in '+(career?'career':'sandbox'),t=>{
  fresh(t,career)
  const previous=newMotor()
  previous.wear=1;previous.health.rod=0;previous.systems.odometer=632.4
  previous.tireWear=.82;previous.systems.fuelLitres=0;previous.battery=.03
  saveCondition(previous)
  const before=profile.cash,fee=career?500:0
  assert.equal(needsRaceService(),true)
  assert.equal(serviceCost(),fee)
  serviceCar()
  assert.equal(previous.wear,1,'the stale motor must not decide whether service succeeded')
  assert.equal(needsRaceService(),false)
  assert.equal(serviceCost(),0)
  assert.equal(profile.cash,before-fee)
  const next=newMotor()
  assert.equal(next.health.rod,1)
  assert.equal(next.wear+next.tireWear,0)
  assert.equal(next.systems.odometer,632.4)
  assert.equal(next.systems.fuelLitres,next.systems.fuelCapacity)
  assert.equal(next.battery,1)
  const race=new Race('drag',next,11)
  for(let i=0;i<2400&&!race.result;i++){
    next.step(1/60,1,'road')
    race.step(next,1/60)
  }
  assert.ok(next.running&&next.t400>0&&race.result)
  assert.equal(profile.cash,before-fee)
})

test('Running dry, a damaged part and an empty career balance each have a path back to the track',t=>{
  fresh(t,true)
  current().systems.fuelLitres=0
  assert.ok(needsRaceService())
  serviceCar()
  assert.equal(needsRaceService(),false)
  current().wear=1
  profile.cash=72
  serviceCar()
  assert.equal(profile.cash,0)
  current().wear=1
  assert.equal(serviceCost(),0)
  serviceCar()
  assert.equal(needsRaceService(),false)
})

test('Render budget holds across high refresh rates without losing animation time',()=>{
  for(const refresh of [60,90,120,144])for(const fps of [12,24,30,60]){
    const clock=new RenderClock()
    let frames=0,elapsed=0
    for(let i=0;i<=refresh*60;i++){
      const delta=clock.tick(i*1000/refresh,fps)
      if(delta!==null){frames++;elapsed+=delta}
    }
    assert.equal(frames,fps*60+1)
    assert.ok(Math.abs(elapsed-60)<1e-6)
    clock.reset()
    assert.equal(clock.tick(600000,fps),0,'no animation catch-up on resume')
    assert.ok(clock.tick(602000,fps)<=.16)
  }
  assert.deepEqual(renderSize(true),{width:960,height:432})
  assert.deepEqual(renderSize(false),{width:1440,height:648})
})
