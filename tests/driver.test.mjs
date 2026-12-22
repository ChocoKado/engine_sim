import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultGearbox,driverInputs,shiftIntent,manualAdvice} from '../src/driver.ts'

test('Default paddles are two-pedal, select their own gear, and always use the downshift guard',()=>{
  assert.equal(defaultGearbox,'paddle')
  assert.deepEqual(driverInputs(defaultGearbox,'road',false,0,.75,.32,1),
    {gas:.75,brake:.32,selectGears:true,clutch:0,fullManual:false})
  for(const box of ['paddle','automatic']) for(const clutch of [0,1]){
    assert.deepEqual(shiftIntent(box,clutch),{requireClutch:false,force:false})
  }
})

test('D retains both driver inputs. Automatic acceleration temporarily takes the controls, including MT',()=>{
  assert.deepEqual(driverInputs('automatic','road',false,0,.35,.2,1),
    {gas:.35,brake:.2,selectGears:false,clutch:0,fullManual:false})
  for(const box of ['automatic','manual','paddle']){
    assert.deepEqual(driverInputs(box,'road',true,.1,.2,.45,1),
      {gas:0,brake:0,selectGears:false,clutch:0,fullManual:false})
    assert.equal(driverInputs(box,'road',true,.5,.2,.45,1).gas,1)
  }
})

test('MT uses analog pedal input only on the road and requires a deliberate shift',()=>{
  assert.equal(driverInputs('manual','road',false,0,.6,.15,.55).clutch,.55)
  assert.equal(driverInputs('manual','free',false,0,.6,.15,.55).clutch,0)
  assert.equal(driverInputs('manual','dyno',false,0,.6,.15,.55).fullManual,false)
  assert.equal(shiftIntent('manual',.79).requireClutch,true)
  assert.deepEqual(shiftIntent('manual',.8),{requireClutch:false,force:true})
  assert.match(manualAdvice(110,10500,4000,8000,.99),/升檔/)
  assert.match(manualAdvice(60,4600,4650,8000,1),/吻合/)
})
