import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,ratioBounds,driveCost} from '../src/data.ts'
import {profile,current,setProfile,newMotor,install,quote,recordSprint,saveCondition,serviceCost,serviceCar} from '../src/game.ts'

test('Per-car temperature, tyre and clutch wear survive restart, repair leaves tuning untouched',()=>{
  setProfile(false)
  const car=newMotor()
  assert.equal(car.temp,25)
  Object.assign(car,{temp:93,tireTemp:95,tireWear:.64,clutchTemp:145,clutchWear:.34,wear:.09})
  saveCondition(car)
  const setup={...car.setup,ecu:2,bov:'flutter',antiLag:true,drive:'AWD'}
  assert.ok(install(setup))
  const id=profile.model
  profile.model=0
  assert.equal(newMotor().tireTemp,25)
  profile.model=id
  const restored=newMotor()
  for(const k of ['temp','tireTemp','tireWear','clutchTemp','clutchWear','wear'])assert.equal(restored[k],car[k])
  assert.equal(serviceCost(),0)
  serviceCar()
  const after=newMotor()
  assert.equal(after.tireWear+after.clutchWear+after.wear,0)
  assert.equal(after.tireTemp,25)
  assert.equal(after.temp,85)
  assert.deepEqual(after.setup,setup)
})

test('Service never warms a cold engine or charges for wear still displayed as 100%',t=>{
  const previous=profile.career
  setProfile(true)
  const entry=current(), before={...entry}, cash=profile.cash
  t.after(()=>{
    Object.assign(entry,before)
    profile.cash=cash
    setProfile(previous)
  })
  entry.temp=25
  const car=newMotor()
  car.step(.5,.2,'road',0,true)
  assert.ok(car.tireWear>0 && car.clutchWear>0 && car.temp<85)
  saveCondition(car)
  assert.equal(serviceCost(),0)
  serviceCar()
  assert.equal(profile.cash,cash)
  assert.equal(newMotor().temp,car.temp)
  // Each gauge is rounded separately. Small amounts do not add up to a fee.
  Object.assign(entry,{wear:.004,tireWear:.004,clutchWear:.004})
  assert.equal(serviceCost(),0)
  for(const field of ['wear','tireWear','clutchWear']){
    entry[field]=.006
    assert.equal(serviceCost(),500)
    entry[field]=.004
  }
})

test('Drive hardware is purchased once, ratios do not mutate the base car and stock restores for free',()=>{
  setProfile(true)
  const factory=cars[profile.model], ratios=[...factory.gears], price=driveCost.AWD+300
  const cash=profile.cash
  ratios[0]=3.95
  const draft={...current().setup,ratios,finalDrive:3.95,drive:'AWD'}
  assert.equal(quote(draft),price)
  assert.ok(install(draft))
  ratios[0]=2.9
  assert.equal(current().setup.ratios[0],3.95)
  assert.equal(quote(current().setup),0)
  assert.equal(quote(factory.stock),0)
  assert.ok(install(factory.stock))
  assert.equal(quote({...factory.stock,drive:'AWD'}),0)
  assert.equal(profile.cash,cash-price)
  assert.equal(factory.gears[0],3.133)
  current().tireWear=.5
  assert.equal(serviceCost(),500)
  serviceCar()
  assert.equal(profile.cash,cash-price-500)
  assert.equal(serviceCost(),0)
  setProfile(false)
})

test('Invalid ratios, drives and bypass valves are rejected before altering a car',()=>{
  const now=current().setup
  for(const change of [{ratios:[]},{ratios:[5,4,3,2,1,.97]},{ratios:[5,4,3,2,1,NaN]},
    {ratios:[4.1,4.6,3,1.5,1,.7]},{finalDrive:NaN},{finalDrive:1},{finalDrive:6.1},{drive:'wrong'},{bov:'unknown'}]){
    assert.ok(!install({...now,...change}))
    assert.equal(current().setup,now)
  }
  for(const car of cars){
    for(let i=0;i<car.gears.length;i++){
      const [lo,hi]=ratioBounds(car.gears,i)
      assert.ok(car.gears[i]>=lo&&car.gears[i]<=hi)
      if(i>0)assert.ok(hi<=car.gears[i-1]-.05+1e-8)
      if(i<car.gears.length-1)assert.ok(lo>=car.gears[i+1]+.05-1e-8)
    }
  }
})

test('An abandoned run preserves all 12 results and different gates update a single run',t=>{
  const previous=profile.career
  setProfile(false)
  const car=current(), log=car.runs
  t.after(()=>{car.runs=log;setProfile(previous)})
  car.runs=Array.from({length:12},(_,i)=>({name:String(i),t100:5,t200:18,t400:13}))
  const s={t100:0,t200:0,t400:0}
  assert.equal(recordSprint(s,'RWD'),undefined)
  assert.equal(car.runs.at(-1).name,'11')
  s.t100=4.9
  const run=recordSprint(s,'RWD')
  assert.equal(car.runs[0],run)
  assert.equal(car.runs.at(-1).name,'10')
  s.t400=13.1
  s.t200=17
  assert.equal(recordSprint(s,'RWD',run),run)
  assert.equal(car.runs[0].t400,13.1)
  assert.equal(car.runs[0].t200,17)
  assert.equal(car.runs[1].name,'0')
  assert.equal(car.runs.length,12)
})
