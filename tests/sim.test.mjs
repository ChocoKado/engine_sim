import test from 'node:test'
import assert from 'node:assert/strict'
import {cars, Simulation} from '../src/sim.ts'
import {EngineVoice} from '../public/audio/motor.js'
import {readFileSync} from 'node:fs'

const induction=['na','turbo','twin','sequential','roots','screw','centrifugal','compound','twincharge']
const motor=(id,options={})=>new Simulation(id,{...cars[id].stock,...options})
const speedAtRedline=(car,gear)=>car.redline*Math.PI*car.radius*3.6/(30*gear*car.final)
for(const [i,car] of cars.entries()){
  test(car.name+' '+car.series+' stock dyno and sprint',()=>{
    const s=motor(i),r=motor(i)
    let peak=0, maxTorque=0
    for(let n=0;n<440;n++){
      s.step(1/60,1,'dyno')
      peak=Math.max(peak,s.hp)
      maxTorque=Math.max(maxTorque,s.torque)
      if(s.rpm>car.redline-60)break
    }
    assert.ok(s.rpm>=car.redline-60)
    assert.ok(Math.abs(peak-car.referenceHp)<15, 'peak hp: '+peak)
    assert.ok(Math.abs(maxTorque-car.referenceNm)<15, 'peak Nm: '+maxTorque)
    for(let n=0;n<3600&&(!r.t200||!r.t400);n++)r.step(1/60,1,'road')
    assert.ok(r.t100>0&&r.t100<r.t400&&r.running)
    // A short four-speed can hit its limiter below 200 despite a large V8.
    const limit=speedAtRedline(car,car.gears.at(-1))
    if(limit<200){
      assert.equal(r.t200,0)
      assert.ok(r.topSpeed>limit-2&&r.topSpeed<limit+.3)
    }else if(car.referenceHp<200&&!r.t200){
      assert.ok(r.speed>175&&r.topSpeed<200,'low-power classic sustained speed '+r.speed)
    }else assert.ok(r.t200>r.t100)
    assert.ok(r.gear>1)
  })
  test(car.name+' '+car.series+' induction and PCM output',()=>{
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

function rolling(speed,gear,options={}) {
  const s=motor(0,{damage:true,...options})
  s.gear=gear
  s.speed=speed
  s.rpm=s.targetRpm
  return s
}

test('A manual blip before clutch take-up avoids lockup on a legal downshift',()=>{
  for(const blip of [false,true]){
    const s=rolling(55,2)
    s.step(.1,0,'road',0,true,1)
    assert.equal(s.quickShift(-1),'ok')
    s.step(.48,blip ? .76 : 0,'road',0,true,1)
    if(blip) assert.ok(Math.abs(s.targetRpm-s.rpm)<.1*s.redline)
    assert.ok(!s.lockup)
    s.step(.1,0,'road',0,true,0)
    assert.equal(s.lockup,!blip)
    assert.equal(s.wear,0)
    if(!blip) assert.ok(s.slip>.7)
    s.step(1,0,'road',0,true)
    assert.ok(!s.lockup && s.slip<.01)
  }
})

test('Downshift risk is decided at engagement, including braking while clutch is open',()=>{
  const s=rolling(90,2)
  assert.equal(s.quickShift(-1),'overrev')
  s.step(.01,0,'road',0,true,1)
  assert.equal(s.quickShift(-1),'ok')
  s.step(.2,0,'road',0,true,1)
  assert.ok(s.targetRpm>1.1*s.redline && s.rpm<s.redline)
  assert.ok(!s.lockup && !s.fault && s.wear===0)
  s.step(1,0,'road',1,true,1)
  assert.ok(s.targetRpm<s.redline)
  s.step(.1,0,'road',0,true,0)
  assert.equal(s.wear,0)
})

test('A forced overspeed downshift damages once, repeated abuse stalls, damage remains optional',()=>{
  for(const damage of [false,true]){
    const s=rolling(90,2,{damage})
    assert.equal(s.quickShift(-1,true),'ok')
    s.step(.45,0,'road',0,true)
    assert.ok(s.lockup && s.rpm>1.1*s.redline)
    assert.equal(s.fault,damage)
    assert.ok(s.running)
    const wear=s.wear
    s.step(.4,0,'road',0,true)
    assert.equal(s.wear,wear)
    assert.equal(s.quickShift(1),'ok')
    s.step(.88,1,'road',0,true)
    assert.equal(s.quickShift(-1,true),'ok')
    s.step(.25,0,'road',0,true)
    assert.equal(s.running,!damage)
    assert.equal(s.wear,damage?1:0)
    if(damage) assert.equal(s.rpm,0)
  }
})

test('Launch control holds selected revs, pulses exhaust and starts clocks only on release',()=>{
  for(const launchRpm of [3000,4900]){
    const s=motor(1,{ecu:2,pipe:2,launchRpm,damage:true})
    s.step(2,1,'road',0,true,1)
    assert.ok(s.launch && Math.abs(s.rpm-launchRpm)<2)
    assert.ok(s.pops>=5)
    assert.equal(s.speed,0)
    assert.equal(s.elapsed,0)
    s.step(.35,1,'road',0,true,0)
    assert.ok(!s.launch && s.speed>3 && s.elapsed>.3)
    assert.equal(s.wear,0)
  }
  const stock=motor(1)
  stock.step(2,1,'road',0,true,1)
  assert.ok(!stock.launch && !stock.pops && !stock.speed)
})

test('Overrun events require a tuned ECU and exhaust, and do not repeat during sustained lift',()=>{
  for(const [ecu,pipe] of [[0,2],[2,0],[2,2]]){
    const s=motor(0,{ecu,pipe})
    s.step(5,1,'dyno')
    for(const pedal of [.7,.3,.22,.15,0]) s.step(.02,pedal,'dyno')
    s.step(2,0,'dyno')
    assert.equal(s.pops,ecu===2&&pipe===2?1:0)
  }
  const s=rolling(50,2,{ecu:2,pipe:2})
  assert.equal(s.quickShift(-1),'ok')
  s.step(.2,0,'road',0,true)
  assert.equal(s.pops,1)
})

test('ECU, exhaust, flywheel and clutch upgrades alter the mechanical response',()=>{
  const stock=motor(0), race=motor(0,{pipe:2}), tuned=motor(0,{ecu:2})
  assert.equal(tuned.redline,stock.redline+600)
  for(const s of [stock,race,tuned]) s.step(1,1,'dyno')
  assert.ok(stock.torque>race.torque && tuned.torque>stock.torque)
  for(const s of [stock,race]) s.step(5,1,'dyno')
  assert.ok(race.torque>stock.torque)
  const light=motor(0,{flywheel:1}), heavy=motor(0)
  for(const s of [light,heavy]) s.step(.5,1,'free')
  assert.ok(light.rpm>heavy.rpm)
  for(const s of [light,heavy]) {s.step(1,.75,'free');s.step(.4,0,'free')}
  assert.ok(light.rpm<heavy.rpm)
  for(const clutch of [0,1]){
    const s=motor(0,{ecu:2,clutch,induction:'turbo',boost:1.45,damage:false})
    let maxSlip=0, maxSpin=0
    for(let i=0;i<240;i++){
      s.step(1/60,1,'road')
      maxSlip=Math.max(maxSlip,s.clutchSlip)
      maxSpin=Math.max(maxSpin,s.slip)
    }
    assert.ok(clutch?maxSlip<.01:maxSlip>.2)
    assert.ok(maxSpin>.2 && maxSpin<=1)
  }
})

test('Air drag, rolling resistance, mass and closed-throttle engine braking affect acceleration',()=>{
  function coast(gear,clutch,options={}) {
    const s=rolling(100,gear)
    s.car={...s.car,...options}
    s.step(1,0,'road',0,true,clutch)
    return s.speed
  }
  const free=coast(2,1)
  assert.ok(coast(2,0)<coast(5,0) && coast(5,0)<free)
  for(const options of [{cd:.7},{area:3},{crr:.03}]) assert.ok(coast(2,1,options)<free)
  const lighter=rolling(75,3), heavier=rolling(75,3)
  heavier.car={...heavier.car,mass:2500}
  for(const s of [lighter,heavier]) s.step(1,1,'road',0,true)
  assert.ok(lighter.speed>heavier.speed)
})

test('Normal sustained fuel cut does not cause a mechanical overrev or a fault',()=>{
  for(const [i,car] of cars.entries()) for(const mode of ['free','road','dyno']){
    const s=motor(i,{damage:true})
    let hitCut=false
    for(let n=0;n<450;n++){
      s.step(1/30,1,mode,0,true)
      hitCut ||= s.limiting
    }
    assert.ok(hitCut,car.code+' '+mode)
    assert.ok(s.running && !s.fault && !s.lockup)
    assert.equal(s.wear,0)
  }
})

for(const [i,car] of cars.entries()){
  test(car.name+' '+car.series+' launch, dual pedal control and braking to rest',()=>{
    for(const manual of [false,true]){
      const s=motor(i)
      s.step(2,1,'road',1,manual)
      if(car.electricStartKmh){
        assert.ok(s.electricOnly&&s.running)
        assert.equal(s.rpm,0)
        assert.equal(s.battery,1)
      }else assert.ok(s.rpm>car.idle+1000)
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
    if(car.electricStartKmh){
      // The electric starter interlocks the motor whenever the brake is held.
      assert.ok(speeds[0]>10)
      assert.deepEqual(speeds.slice(1),[0,0])
    }else assert.ok(speeds[0]>speeds[1] && speeds[1]>speeds[2])
  })

  test(car.name+' '+car.series+' first gear fuel cut, upshift, overrev prevention and rev matching',()=>{
    const s=motor(i)
    const limit=speedAtRedline(car,car.gears[0])
    let cut=false
    for(let n=0;n<600;n++){
      s.step(1/60,1,'road',0,true)
      assert.equal(s.gear,1)
      assert.ok(s.rpm<=car.redline+35 && s.speed<limit+.2)
      if(s.rpm>car.redline-200 && s.torque===0)cut=true
    }
    assert.ok(cut && s.speed>limit-2)
    if(limit>=100)assert.ok(s.t100>0&&s.t100<=s.elapsed)
    else assert.equal(s.t100,0)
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
    // Close-ratio, low-revving classics may only need a ~1,030 rpm blip.
    const gap=s.targetRpm-secondRpm
    s.step(.07,0,'road',0,true)
    assert.ok(gap>0&&s.throttle>0&&s.rpm>secondRpm+Math.min(1000,gap*.9))
    s.step(.1,0,'road',0,true)
    assert.equal(s.throttle,0)
    assert.ok(!s.shifting && s.gear===1)
  })
}
