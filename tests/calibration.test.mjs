import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {condition} from '../src/components.ts'
import {shiftSeconds,supportsDrs} from '../src/dynamics.ts'
import {blueprint,design} from '../src/projects.ts'
import {routeState,originalRoad} from '../src/roadArt.ts'

test('The wastegate, ECU and gear tables feed the same pressure target into power and bearing wear',()=>{
  for(const induction of ['turbo','compound','twincharge']){
    function run(boost,table,gear,spring=0){
      const engineering={spring,maps:{boost:Array(20).fill(table)},gears:Array(6).fill(gear)}
      const s=new Simulation(1,{...cars[1].stock,induction,size:.2,boost,engineering,hardware:{controller:1}})
      s.step(10,1,'road')
      return s
    }
    const base=run(.6,100,100)
    for(const capped of [run(2,30,100),run(2,100,30),run(2,50,60),run(2,30,30,.6)]){
      assert.ok(Math.abs(capped.boost-base.boost)<1e-6,induction)
      assert.ok(Math.abs(capped.speed-base.speed)<1e-5,induction)
      assert.equal(capped.health.turbo,1)
      assert.equal(capped.health.controller,1)
    }
    const uncapped=run(2,100,100)
    assert.ok(uncapped.health.turbo<.8&&uncapped.health.controller<1)
  }
})

test('Rain closes DRS and changes tyre grip even on a prepared drag strip',()=>{
  function strip(id,sky,compound,seconds){
    const road=routeState(0,0,{...originalRoad,road:'drag',sky})
    const s=new Simulation(id,{...cars[id].stock,dynamics:{drs:true,compound}})
    s.airScale=road.air;s.gripScale=road.grip;s.weather=road.sky
    s.tireTemp=75
    s.step(seconds,1,'road')
    return s
  }
  const wet=strip(15,'rain','medium',7)
  assert.ok(wet.gripScale>.82&&wet.speed>110&&!wet.drs)
  assert.ok(strip(15,'clear','medium',7).drs)
  assert.ok(!strip(15,'snow','medium',7).drs)
  const launch=(sky,compound)=>strip(2,sky,compound,1.2).speed
  assert.ok(launch('clear','slick')>launch('clear','wet'))
  assert.ok(launch('rain','slick')<launch('rain','wet'))
})

test('A custom series label and an engine from a different era preserve the Formula chassis hardware',()=>{
  for(const chassis of [12,13,14,15]){
    const source=cars[chassis]
    const car=design({...blueprint(),chassis,donor:chassis<14?15:12})
    assert.match(car.series,/^P\d+$/)
    assert.equal(supportsDrs(car),chassis>=14)
    for(const up of [false,true])for(const quick of [false,true])
      assert.equal(shiftSeconds(car,up,quick),shiftSeconds(source,up,quick))
  }
})

// Eight consecutive dyno pulls with the same 2.4-second coast as the live
// bench. Carry temperature and mechanical condition through every ignition.
function pulls(boost,hardware){
  const setup={...cars[1].stock,boost,hardware}
  let last
  const samples=[]
  for(let j=0;j<8;j++){
    const s=new Simulation(1,setup)
    if(last){
      s.temp=last.temp;s.wear=last.wear
      Object.assign(s.systems,last.systems)
      Object.assign(s.health,last.health)
    }
    let peak=0,iat=0
    for(let frame=0;frame<840&&s.running&&s.rpm<s.redline-60;frame++){
      s.step(1/60,1,'dyno')
      if(s.hp>peak){peak=s.hp;iat=s.systems.iat}
    }
    assert.ok(s.running&&s.rpm>=s.redline-60)
    samples.push({peak,iat,turbo:s.health.turbo,life:condition(s.health)})
    s.step(2.4,0,'dyno')
    last=s
  }
  return {first:samples[0],last:samples.at(-1)}
}

test('Repeated pulls retain heat gradually and upgraded cooling and bearings keep a moderate tune usable',()=>{
  const stock=pulls(.8,{}),tuned=pulls(1.5,{})
  const upgraded=pulls(1.5,{intercooler:1,radiator:1,turbo:1,injectors:1,pump:1,piston:1,rod:1,crank:1,valves:1})
  assert.equal(stock.last.life,1)
  assert.ok(stock.last.iat>stock.first.iat&&stock.last.peak<stock.first.peak)
  assert.ok(stock.last.peak>stock.first.peak*.97)
  assert.ok(tuned.last.turbo<1&&tuned.last.life>.95)
  assert.ok(upgraded.last.turbo>tuned.last.turbo&&upgraded.last.iat<tuned.last.iat)
  assert.ok(upgraded.last.peak/upgraded.first.peak>tuned.last.peak/tuned.first.peak)
})

test('Every factory car records attainable gates, completes 60 seconds and brakes without an engine fault',()=>{
  for(const car of cars){
    const s=new Simulation(car.id,structuredClone(car.stock))
    s.temp=s.systems.oilTemp=25
    s.step(60,1,'road')
    assert.ok(s.t60>0&&s.t100>s.t60,car.name)
    if(s.topSpeed>=200)assert.ok(s.t200>s.t100&&s.t100to200>0,car.name)
    else {assert.equal(s.t200,0);assert.equal(s.t100to200,0)}
    assert.ok(s.t400>0&&s.t1000>s.t400&&s.topSpeed>=170,car.name)
    s.step(16,0,'road',1)
    assert.ok(s.running&&!s.fault&&s.speed===0&&s.stop100>0&&s.systems.fuelLitres>0,car.name)
  }
})
