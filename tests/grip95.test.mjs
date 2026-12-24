import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {defaultDynamics} from '../src/dynamics.ts'
import {surface} from '../src/roadArt.ts'

const supra=cars.find(c=>c.code==='2JZ-GTE')
function vehicle(compound,changes={}){
  const s=new Simulation(supra.id,{...supra.stock,...changes,
    dynamics:{...defaultDynamics(supra),compound,tcs:0}})
  s.temp=85
  s.tireTemp=25
  return s
}

// Compare equal starts in the two assisted modes, without traction control.
// Capture tyre and clutch slip independently through the entire launch.
function sprint(compound,{sky='clear',paddles=true,changes}={}){
  const s=vehicle(compound,changes)
  const {grip,air}=surface({road:'bay',sky,light:'day'})
  s.weather=sky
  s.gripScale=grip
  s.airScale=air
  let spin=0,clutchSlip=0
  for(let i=0;i<12*60&&!s.t100;i++){
    if(paddles&&!s.shifting&&s.rpm>s.redline*.95)s.quickShift(1)
    s.step(1/60,1,'road',0,paddles)
    spin=Math.max(spin,s.slip)
    clutchSlip=Math.max(clutchSlip,s.clutchSlip)
  }
  assert.ok(s.running&&s.t100>0)
  return {spin,clutchSlip,time:s.t100,heat:s.clutchTemp,wear:s.clutchWear}
}

for(const paddles of [true,false])test('Cold performance tyres reduce wheelspin on dry launches in '+(paddles?'M':'D'),()=>{
  const street=sprint('street',{paddles})
  const performance=sprint('performance',{paddles})
  assert.ok(performance.spin<street.spin*.5)
  assert.ok(performance.time<street.time)
  assert.ok(street.spin<.25,'stock launch should have only mild slip')
  assert.ok(street.clutchSlip<.01)
})

test('Rain tyres still win in rain and semi-slicks overtake performance tyres once warm',()=>{
  const wet=sprint('wet',{sky:'rain'}),other=sprint('performance',{sky:'rain'})
  assert.ok(wet.spin<other.spin&&wet.time<other.time)
  function speed(compound,temp){
    const s=vehicle(compound,{boost:1.45,ecu:2,pipe:2,clutch:1})
    s.tireTemp=temp
    s.step(1.35,1,'road',0,true)
    return s.speed
  }
  assert.ok(speed('performance',25)>speed('sport',25))
  assert.ok(speed('sport',75)>speed('performance',75))
  assert.ok(speed('performance',105)<speed('performance',75))
})

test('A reinforced clutch carries high torque with less slip, heat and wear while the tyres can still break traction',()=>{
  const tune=clutch=>sprint('performance',{changes:{boost:2,pipe:2,ecu:2,clutch}})
  const stock=tune(0),reinforced=tune(1)
  assert.ok(stock.clutchSlip>.1)
  assert.ok(reinforced.clutchSlip<stock.clutchSlip*.5)
  assert.ok(reinforced.heat<stock.heat&&reinforced.wear<stock.wear)
  assert.ok(reinforced.spin>.2,'reinforced clutch should not grant unlimited tyre grip')
})

test('Manual half engagement stays progressive on either clutch, with more thermal reserve on reinforced plates',()=>{
  function bite(clutch){
    const s=vehicle('street',{clutch})
    s.step(.65,.4,'road',0,true,1,true)
    s.step(1.35,.4,'road',0,true,.5,true)
    assert.ok(s.running&&s.speed>4&&s.clutchSlip>.1&&s.clutchWear>0)
    return s
  }
  const stock=bite(0),strong=bite(1)
  assert.ok(Math.abs(strong.speed-stock.speed)<1)
  assert.ok(strong.clutchTemp<stock.clutchTemp&&strong.clutchWear<stock.clutchWear)
})
