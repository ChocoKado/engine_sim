import test from 'node:test'
import assert from 'node:assert/strict'
import {cars, Simulation} from '../src/sim.ts'
import {EngineVoice} from '../public/audio/motor.js'
import {readFileSync} from 'node:fs'

const induction=['na','turbo','twin','sequential','roots','screw','centrifugal','compound','twincharge']
const motor=(id,options={})=>new Simulation(id,{...cars[id].stock,...options})
for(const [i,car] of cars.entries()){
  test(car.name+' stock dyno and sprint',()=>{
    const s=motor(i),r=motor(i)
    let peak=0
    for(let n=0;n<440;n++){
      s.step(1/60,1,'dyno')
      peak=Math.max(peak,s.hp)
      if(s.rpm>car.redline-60)break
    }
    assert.ok(s.rpm>=car.redline-60)
    assert.ok(Math.abs(peak-[240,320,460][i])<15)
    for(let n=0;n<1800&&!r.t200;n++)r.step(1/60,1,'road')
    assert.ok(r.t100>0&&r.t100<r.t400&&r.t200>r.t100)
    assert.ok(r.gear>1)
  })
  test(car.name+' induction and PCM output',()=>{
    const bank=readFileSync(new URL('../public/audio/motor-bank.wav',import.meta.url))
    assert.equal(bank.length,342764)
    for(const type of induction){
      const s=motor(i,{induction:type})
      const a=new EngineVoice(48000)
      a.control({samples:Float32Array.from(new Int16Array(bank.buffer,bank.byteOffset+44),v=>v/32768)})
      const left=new Float32Array(128), right=new Float32Array(128)
      let peak=0
      for(let n=0;n<215;n++){
        s.step(1/30,n<198?1:0,'dyno')
        assert.ok(Number.isFinite(s.hp)&&s.boost>=0&&s.boost<=s.setup.boost+.001)
        assert.ok(s.pressure.every(v=>Number.isFinite(v)&&v>0))
        a.control({running:true,throttle:s.throttle,load:s.load,rpm:s.rpm,boost:s.boost,spool:s.spool,
          exhaust:s.setup.exhaust,induction:type,cylinders:car.cylinders})
        a.process(left,right)
        for(const v of left)peak=Math.max(peak,Math.abs(v))
      }
      assert.ok(peak>.005&&peak<1)
      assert.ok(s.boost<.01)
    }
  })
}
test('Damage is optional under the same high load',()=>{
  for(const damage of [true,false]){
    const s=motor(2,{induction:'roots',compression:14,boost:2,damage})
    for(let n=0;n<550;n++)s.step(1/60,1,'dyno')
    assert.equal(s.running,!damage)
    assert.equal(s.wear,damage?1:0)
  }
})

test('Analog throttle has a usable range and free revs ignore the brake',()=>{
  for(const mode of ['dyno','free']){
    const rpms=[]
    for(const pedal of [.25,.5,.75]){
      const s=motor(0)
      s.step(7,pedal,mode)
      assert.equal(s.throttle,pedal)
      rpms.push(s.rpm)
    }
    assert.ok(rpms[1]>rpms[0]+1000 && rpms[2]>rpms[1]+1000)
  }
  const free=motor(0), braked=motor(0)
  free.step(.7,.9,'free')
  braked.step(.7,.9,'free',1)
  assert.equal(free.rpm,braked.rpm)
  assert.equal(braked.brake,1)
})

test('Dyno brake load is progressive even with the throttle wide open',()=>{
  const rpms=[0,.25,1].map(brake=>{
    const s=motor(1)
    s.step(3,1,'dyno')
    s.step(.8,1,'dyno',brake)
    assert.equal(s.throttle,1)
    assert.equal(s.brake,brake)
    return s.rpm
  })
  assert.ok(rpms[0]>rpms[1] && rpms[1]>rpms[2])
  assert.ok(rpms[2]<3000)
})

test('Sequential gear range and shift lockout',()=>{
  const s=motor(2)
  assert.equal(s.quickShift(-1),'limit')
  for(let gear=2;gear<=6;gear++){
    assert.equal(s.quickShift(1),'ok')
    assert.equal(s.gear,gear)
    assert.ok(s.shifting)
    assert.equal(s.quickShift(-1),'busy')
    s.step(.15,0,'road',1,true)
    assert.ok(!s.shifting)
  }
  assert.equal(s.quickShift(1),'limit')
  assert.equal(s.gear,6)
  assert.equal(s.elapsed,0)
})

for(const [i,car] of cars.entries()){
  test(car.name+' launch, dual pedal control and braking to rest',()=>{
    for(const manual of [false,true]){
      const s=motor(i)
      s.step(2,1,'road',1,manual)
      assert.ok(s.rpm>car.idle+1000)
      assert.equal(s.throttle,1)
      assert.equal(s.brake,1)
      assert.equal(s.elapsed,0)
      assert.equal(s.speed,0)
      assert.equal(s.distance,0)
      s.step(1,1,'road',0,manual)
      assert.ok(s.speed>10 && s.elapsed>.9 && s.elapsed<=1.001)
      const speed=s.speed
      s.step(2,1,'road',1,manual)
      assert.ok(speed>s.speed)
      assert.equal(s.speed,0)
      const distance=s.distance
      s.step(1,0,'road',0,manual)
      assert.equal(s.distance,distance)
      assert.equal(s.speed,0)
    }
    const speeds=[-.5,.3,1.5].map(brake=>{
      const s=motor(i)
      s.step(1,1,'road',brake,true)
      assert.equal(s.brake,Math.min(1,Math.max(0,brake)))
      return s.speed
    })
    assert.ok(speeds[0]>speeds[1] && speeds[1]>speeds[2])
  })

  test(car.name+' first gear fuel cut, upshift, overrev prevention and rev matching',()=>{
    const s=motor(i)
    const limit=car.redline*Math.PI*car.radius*3.6/(30*car.gears[0]*car.final)
    let cut=false
    for(let n=0;n<600;n++){
      s.step(1/60,1,'road',0,true)
      assert.equal(s.gear,1)
      assert.ok(s.rpm<=car.redline+35 && s.speed<limit+.2)
      if(s.rpm>car.redline-200 && s.torque===0)cut=true
    }
    assert.ok(cut && s.speed>limit-2)
    assert.equal(s.t100,0)
    const firstRpm=s.rpm
    assert.equal(s.quickShift(1),'ok')
    s.step(.08,1,'road',0,true)
    assert.ok(s.shifting && s.gear===2)
    assert.equal(s.torque,0)
    assert.equal(s.throttle,0)
    assert.ok(s.rpm<firstRpm*.8)
    s.step(.35,1,'road',0,true)
    assert.ok(!s.shifting && s.torque>0)
    assert.equal(s.quickShift(-1),'overrev')
    assert.equal(s.gear,2)
    s.step(.7,0,'road',.75,true)
    const secondRpm=s.rpm
    assert.equal(s.quickShift(-1),'ok')
    s.step(.07,0,'road',0,true)
    assert.ok(s.throttle>0 && s.rpm>secondRpm+1000)
    s.step(.1,0,'road',0,true)
    assert.equal(s.throttle,0)
    assert.ok(!s.shifting && s.gear===1)
  })
}
