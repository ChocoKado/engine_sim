import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'

const hybrid=id=>new Simulation(id,{...cars[id].stock,damage:false})

test('Turbo harvest and motor assistance report the net direction at the battery',()=>{
  const car=hybrid(15)
  car.battery=.35
  car.step(4,.65,'road')
  const before=car.battery
  const dt=1/180
  car.step(dt,.65,'road')
  assert.ok(car.battery>before)
  assert.ok(car.ersPower<0)
  const delta=(before-car.battery)*car.car.ersKj
  assert.ok(Math.abs(delta-car.ersPower*dt)<1e-9)
  car.battery=1
  car.step(dt,.65,'road')
  assert.equal(car.battery,1)
  assert.equal(car.ersPower,0)
})

for(const id of [14,15]){
  test(cars[id].name+' holds electrical assist for loaded acceleration',()=>{
    const car=hybrid(id)
    car.ersMode='attack'
    car.step(.25,1,'free')
    assert.equal(car.battery,1)
    car.step(.25,1,'road',0,true,1,true)
    assert.equal(car.battery,1)
    car.step(.25,1,'road',1,true)
    assert.equal(car.speed,0)
    assert.equal(car.battery,1)
    car.step(.5,1,'road')
    assert.ok(car.speed>0&&car.battery<1)
    const bench=hybrid(id)
    bench.step(.5,1,'dyno')
    assert.ok(bench.ersPower>0&&bench.battery<1)
  })

  test(cars[id].name+' charge power is limited by available battery room',()=>{
    const car=hybrid(id)
    car.battery=.999999
    car.ersMode='charge'
    const dt=1/180
    car.step(dt,0,'road')
    assert.equal(car.battery,1)
    assert.ok(Math.abs(car.ersPower*dt+1e-6*car.car.ersKj)<1e-9)
    car.step(dt,0,'road')
    assert.equal(car.ersPower,0)
  })
}
