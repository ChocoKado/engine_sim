import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {current,profile,newMotor,saveCondition,serviceCar,recordSprint} from '../src/game.ts'
import {roadReadout} from '../src/driver.ts'

function brake(s,paddle=false) {
  s.step(8,0,'road',1,paddle)
  assert.equal(s.speed,0)
  assert.equal(s.gear,1)
  assert.ok(s.running)
}

test('Every stock car can repeatedly stop and continue on M and D without moving the trip origin',()=>{
  for(const c of cars) for(const paddle of [true,false]){
    const s=new Simulation(c.id,structuredClone(c.stock))
    for(let run=1;run<=3;run++){
      const origin=s.distance, start=s.elapsed
      s.step(2,1,'road',0,paddle)
      assert.ok(s.speed>0,c.name)
      assert.equal(s.sprint,run)
      assert.equal(s.sprintDistance,s.distance-origin)
      assert.equal(s.sprintTime,s.elapsed-start)
      brake(s,paddle)
      const {distance,elapsed,crank}=s
      assert.ok(distance>origin&&elapsed>start)
      s.step(1.47,0,'road',0,paddle)
      assert.equal(s.distance,distance)
      assert.equal(s.elapsed,elapsed)
      if(s.electricOnly)assert.equal(s.crank,crank)
      else assert.notEqual(s.crank,crank)
      assert.equal(s.sprint,run)
    }
  }
})

test('Standing-start splits use the new launch, even past a previous 400 m marker',()=>{
  const s=newMotor()
  s.step(24,1,'road')
  assert.ok(s.distance>400&&s.t400&&s.t100&&s.t200)
  const a=recordSprint(s,s.setup.drive)
  const first={...a}
  brake(s)
  const metres=s.distance, seconds=s.elapsed
  s.step(20,0,'road',1)
  assert.equal(s.elapsed,seconds)
  assert.equal(s.distance,metres)
  assert.equal(s.t400,a.t400)
  s.step(.5,1,'road')
  assert.equal(s.t100+s.t200+s.t400,0)
  assert.equal(s.sprint,2)
  assert.ok(s.sprintTime<=.501)
  while(!s.t400&&s.sprintTime<30)s.step(1/60,1,'road')
  assert.ok(s.t400>5&&s.t400<20)
  assert.ok(s.t100>0&&s.t100<s.t400)
  assert.ok(s.distance-metres>=400&&s.distance-metres<402)
  const b=recordSprint(s,s.setup.drive)
  assert.notEqual(a,b)
  assert.deepEqual(a,first)
  assert.equal(current().runs.length,2)
})

test('Braking in MT with the clutch disengaged preserves manual gear selection and idle',()=>{
  const s=newMotor()
  s.step(3,1,'road')
  s.step(.25,0,'road',0,false,1,true)
  if(s.gear===1)s.quickShift(1,true)
  const gear=s.gear
  s.step(5,0,'road',1,false,1,true)
  const metres=s.distance
  assert.ok(s.speed===0&&s.running&&metres>0)
  s.step(2,0,'road',0,false,1,true)
  assert.equal(s.gear,gear)
  assert.equal(s.distance,metres)
  assert.ok(s.rpm>0)
})

test('Restart keeps position and per-car battery, a new outing resets only trip totals',t=>{
  const old=profile.model
  t.after(()=>profile.model=old)
  profile.model=15
  const s=newMotor()
  s.step(3,1,'road')
  assert.ok(s.battery<1&&s.distance>0)
  saveCondition(s)
  const restarted=newMotor(s)
  assert.equal(restarted.battery,s.battery)
  assert.equal(restarted.distance,s.distance)
  assert.equal(restarted.elapsed,s.elapsed)
  assert.equal(restarted.sprintTime+restarted.sprintDistance,0)
  restarted.step(1,.6,'road')
  assert.ok(restarted.distance>s.distance)
  assert.equal(restarted.t400,0)
  profile.model=14
  const other=newMotor(s)
  assert.equal(other.distance+other.elapsed,0)
  assert.equal(other.battery,1)
  profile.model=15
  assert.equal(newMotor().battery,s.battery)
  assert.equal(newMotor().distance,0)
  serviceCar()
  assert.equal(newMotor().battery,1)
})

test('Long drives use compact units without losing time at the display transition',()=>{
  assert.equal(roadReadout(128.4,24.781),'128 m · 24.78 s')
  assert.equal(roadReadout(10000,600),'10.00 km · 10:00')
  assert.equal(roadReadout(13090,3662.34),'13.09 km · 61:02')
})
