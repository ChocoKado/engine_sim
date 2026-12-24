import test from 'node:test'
import assert from 'node:assert/strict'
import {Simulation, cars} from '../src/sim.ts'

const motor=(id=0,setup={})=>new Simulation(id,{...cars[id].stock,...setup})
const manual=(s,time,pedal,clutch,brake=0)=>s.step(time,pedal,'road',brake,true,clutch,true)
function rolling(speed,gear,setup={}) {
  const s=motor(0,setup)
  s.speed=speed
  s.gear=gear
  s.rpm=s.targetRpm
  return s
}

test('Idle fluctuates gently in all modes, starts higher when cold and never creeps',()=>{
  for(const [mode,selector,mt] of [
    ['road',true,false],['road',false,false],['road',true,true],['free',true,false],['dyno',true,false]
  ])for(const cold of [false,true]) {
    const s=motor(1)
    if(cold)s.temp=25
    const sample=[]
    for(let i=0;i<180;i++){
      s.step(1/60,0,mode,0,selector,+mt,mt)
      if(i>=60)sample.push(s.rpm)
    }
    assert.ok(s.running && !s.stalled && !s.lockup)
    assert.equal(s.speed+s.distance+s.elapsed,0)
    const min=Math.min(...sample),max=Math.max(...sample)
    assert.ok(max-min>14,mode+' needs visible idle variation')
    if(cold){
      assert.ok(min>s.car.idle+160&&max<s.car.idle+400)
      s.step(20,0,mode,0,selector,+mt,mt)
      assert.ok(Math.abs(s.rpm-s.car.idle)<25&&s.temp>65)
    }else assert.ok(max<s.car.idle+24 && min>s.car.idle-24)
  }
})

test('Paddles hold redline, D upshifts and neither assisted mode can stall',()=>{
  for(const paddles of [true,false]) {
    const s=motor(0)
    s.step(7,1,'road',0,paddles)
    if(paddles)assert.equal(s.gear,1)
    else assert.ok(s.gear>1)
    s.step(9,0,'road',1,paddles)
    assert.ok(s.running && !s.stalled && s.wear===0 && !s.speed)
  }
  const s=rolling(19,4)
  s.step(1,0,'road',0,true)
  assert.ok(s.gear<4 && s.running && !s.lockup)
})

test('Manual stalls on an idle clutch dump but a progressive bite launches combustion cars',()=>{
  for(const c of cars.filter(car=>!car.electricStartKmh)){
    const s=motor(c.id)
    manual(s,.8,0,1)
    assert.equal(s.speed,0)
    manual(s,.55,0,0)
    assert.ok(s.stalled&&!s.running&&!s.wear&&!s.fault)
    assert.equal(s.rpm+s.torque+s.hp+s.spool+s.throttle,0)
    const restart=motor(c.id)
    restart.temp=s.temp
    manual(restart,.65,.4,1)
    assert.equal(restart.speed,0)
    // The two shafts can already be synchronized by the end of the bite.
    manual(restart,.70,.4,.5)
    const slipAtBite=restart.clutchSlip
    manual(restart,.65,.4,.5)
    const partial=restart.speed
    // A high torque-to-mass ratio can push a supercar faster at half bite.
    const fastLaunch=c.referenceNm/c.mass>.4||c.openWheel
    assert.ok(slipAtBite>.15 && partial>4 && partial<(fastLaunch?16:13),c.name)
    assert.ok(restart.clutchTemp>26 && restart.clutchWear>0)
    manual(restart,1.5,.6,0)
    assert.ok(restart.speed>partial+5 && restart.speed>(c.id<16?16:14) &&
      restart.clutchSlip<.1 && !restart.stalled,c.name)
    manual(restart,fastLaunch?1.5:1,0,1,1)
    assert.ok(!restart.speed&&restart.running)
  }
})

test('Partial clutch contact absorbs mismatch as heat before a forced shift bites',()=>{
  const s=rolling(92,2)
  manual(s,.1,0,1)
  assert.equal(s.quickShift(-1,true),'ok')
  manual(s,.18,0,1)
  manual(s,.20,0,.52)
  assert.ok(s.clutchTemp>25 && s.wear===0 && !s.lockup)
  manual(s,.25,0,0)
  assert.ok(s.wear>0 && s.lockup && s.tireTemp>25 && s.tireWear>0)
})

test('Gear and final drive affect road RPM, acceleration and assisted downshift guard',()=>{
  const ratios=[5.4,1.1,.95,.8,.7,.6]
  const tuned=rolling(60,2,{ratios,finalDrive:5})
  const stock=rolling(60,2)
  assert.ok(Math.abs(tuned.targetRpm/(60/3.6*1.1*5/tuned.car.radius*30/Math.PI)-1)<1e-9)
  assert.ok(tuned.targetRpm<stock.targetRpm)
  assert.equal(tuned.quickShift(-1),'overrev')
  assert.equal(stock.quickShift(-1),'ok')
  tuned.step(.6,0,'road')
  assert.equal(tuned.gear,2)
  assert.ok(!tuned.wear&&!tuned.lockup)
  const short=rolling(65,3,{finalDrive:5.4})
  const long=rolling(65,3,{finalDrive:3})
  for(const s of [short,long])s.step(2,1,'road',0,true)
  assert.ok(short.speed>long.speed+3)
})

test('Dry-road traction responds to driven axle, tyre temperature and wear',()=>{
  function sprint(drive,tireTemp=25,tireWear=0){
    const s=motor(2,{drive,induction:'screw',boost:.75,clutch:1,ecu:2})
    s.tireTemp=tireTemp
    s.tireWear=tireWear
    s.step(1.3,1,'road',1,true)
    s.step(1,1,'road',0,true)
    return s
  }
  const front=sprint('FWD'),rear=sprint('RWD'),all=sprint('AWD')
  assert.ok(front.speed<rear.speed && rear.speed<all.speed)
  assert.ok(rear.slip>all.slip && rear.tireWear>0 && rear.tireTemp>25)
  const warm=sprint('RWD',75),worn=sprint('RWD',75,.9),hot=sprint('RWD',155)
  assert.ok(warm.speed>rear.speed && hot.speed<rear.speed && worn.speed<rear.speed)
  const oldWear=rear.tireWear
  rear.step(1,0,'road',1,true)
  const temp=rear.tireTemp
  rear.step(5,0,'road',0,true)
  assert.ok(rear.tireTemp<temp && rear.tireWear>=oldWear)
})

test('Slipping overheats and wears the clutch, disabling wear retains thermal effects',()=>{
  for(const damage of [true,false]){
    const s=motor(2,{damage})
    manual(s,1,.8,1,1)
    manual(s,6,.8,.45,1)
    assert.ok(s.clutchTemp>100 && s.clutchSlip>.85 && !s.speed)
    assert.equal(s.clutchWear>0,damage)
    const temp=s.clutchTemp,wear=s.clutchWear
    manual(s,5,0,1)
    assert.ok(s.clutchTemp<temp)
    assert.equal(s.clutchWear,wear)
    assert.ok(s.clutchWear>=0 && s.clutchWear<=1)
  }
})

test('Full braking holds a short-geared AWD car without starting the clock before brake release',()=>{
  for(const paddles of [false,true])for(const tireTemp of [25,75]){
    const s=motor(2,{drive:'AWD',finalDrive:6})
    s.tireTemp=tireTemp
    s.step(2,1,'road',1,paddles)
    assert.ok(!s.launch && s.rpm>s.car.idle)
    assert.equal(s.speed+s.distance+s.elapsed,0)
    s.step(.5,1,'road',0,paddles)
    assert.ok(s.speed>5 && s.elapsed>.45)
  }
})

test('Brake launches D and paddles. Two-step pulses interrupt torque and build boost',()=>{
  for(const paddles of [true,false]){
    const samples=[]
    for(const twoStep of [false,true]){
      const s=motor(1,{ecu:2,twoStep,launchRpm:2500,induction:'turbo',size:.85})
      s.step(1,1,'road',1,paddles)
      let cuts=0
      for(let j=0;j<90;j++){
        s.step(1/60,1,'road',1,paddles)
        if(s.torque===0)cuts++
      }
      assert.ok(s.launch&&Math.abs(s.rpm-2500)<3)
      assert.equal(s.twoStep,twoStep)
      assert.equal(s.speed+s.elapsed+s.distance,0)
      assert.ok(twoStep ? cuts>10&&cuts<60&&s.pops>5 : cuts===0&&!s.pops)
      samples.push(s.boost)
      s.step(1,1,'road',0,paddles)
      assert.ok(!s.launch&&!s.twoStep&&s.speed>10&&s.elapsed>.9)
    }
    assert.ok(samples[1]>samples[0]+.2)
  }
})

test('Anti-lag retains turbine energy briefly, adds heat, and never opens the throttle',()=>{
  const lifts=[]
  for(const antiLag of [false,true]){
    const s=motor(1,{antiLag,ecu:2})
    s.step(6,1,'dyno')
    s.step(.6,0,'dyno')
    assert.equal(s.antiLag,antiLag)
    assert.ok(s.throttle===0 && s.boost<.01)
    assert.equal(s.pops>1,antiLag)
    const {temp,spool}=s
    s.step(.12,1,'dyno')
    lifts.push({temp,spool,boost:s.boost})
    assert.equal(s.antiLag,false)
    s.step(1.5,0,'dyno')
    assert.equal(s.antiLag,false)
  }
  assert.ok(lifts[1].spool>lifts[0].spool+.2 && lifts[1].temp>lifts[0].temp)
  assert.ok(lifts[1].boost>lifts[0].boost+.2)
  for(const options of [{ecu:0},{ecu:2,induction:'na'},{ecu:2,induction:'roots'}]){
    const s=motor(1,{antiLag:true,...options})
    s.step(6,1,'dyno')
    s.step(.25,0,'dyno')
    assert.ok(!s.antiLag && !s.pops)
  }
})

test('Knock reflects abnormal combustion regardless of damage setting and decays on lift',()=>{
  const stock=motor(1),unsafe=motor(1,{damage:false,compression:14,boost:1.8,timing:6})
  for(const s of [stock,unsafe])s.step(4,1,'dyno')
  assert.ok(!stock.knock && unsafe.knock>.5 && unsafe.knock<=1 && !unsafe.wear)
  unsafe.step(.5,0,'dyno')
  assert.ok(unsafe.knock<.01)
})
