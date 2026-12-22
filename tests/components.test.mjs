import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {condition,diagnosis,mapValue,newHealth,partSpec,rememberParts,upgradeCost} from '../src/components.ts'
import {previewPull} from '../src/dyno.ts'

const motor=(id,values={})=>new Simulation(id,{...cars[id].stock,...values})
const run=(hardware,values={},duration=5)=>{
  const s=motor(1,{hardware,...values})
  s.step(duration,1,'dyno')
  return s
}

test('Workshop parts are bought once per car, curve edits are validated and priced separately',()=>{
  const before=cars[1].stock, installed=new Set()
  const after={...before,hardware:{rod:1,piston:1,fuelMap:[0,2,3,-2]}}
  assert.equal(upgradeCost(before,after,installed),1150+1050+120)
  assert.equal(installed.size,0)
  rememberParts(after,installed)
  assert.equal(upgradeCost(after,after,installed),0)
  assert.equal(upgradeCost(before,after,installed),120)
  assert.equal(upgradeCost(after,before,installed),0)
  for(const hardware of [{crank:2},{fuelMap:[0,0]},{timingMap:[0,0,NaN,0]},{boostMap:[100,50,20,101]}])
    assert.equal(upgradeCost(before,{...before,hardware},installed),Infinity)
})

test('Fuel, timing and controller maps interpolate, change the dyno, and never pollute stock curves',()=>{
  const hw={timingMap:[0,2,4,6],fuelMap:[0,-5,-10,-15],boostMap:[25,50,75,100]}
  assert.equal(mapValue(hw,'timingMap',.5),3)
  assert.equal(mapValue(hw,'boostMap',2),100)
  const stock=previewPull(1,cars[1].stock)
  for(const hardware of [{fuelMap:hw.fuelMap},{timingMap:hw.timingMap},{camshaft:1},{controller:1,boostMap:hw.boostMap}]){
    const tuned=previewPull(1,{...cars[1].stock,hardware})
    assert.ok(Math.abs(tuned.hp-stock.hp)>1)
    assert.deepEqual(previewPull(1,cars[1].stock),stock)
  }
  assert.equal(run({boostMap:hw.boostMap}).boost,run({}).boost)
  assert.ok(run({...hw,controller:1}).boost<run({}).boost)
  assert.ok(run({turbo:1},{},2).boost>run({},{},2).boost)
})

test('Both rail pressure and injector capacity can limit fuel, while cooling upgrades reduce heat',()=>{
  const settings={boost:2,induction:'roots',compression:7,damage:false}
  const limited=run({},settings,6),injectors=run({injectors:1},settings,6)
  const both=run({injectors:1,pump:1},settings,6)
  const cooled=run({injectors:1,pump:1,intercooler:1,radiator:1},settings,6)
  assert.ok(limited.fuelDelivery<injectors.fuelDelivery&&injectors.fuelDelivery<1)
  assert.ok(both.fuelDelivery===1&&both.hp>injectors.hp)
  assert.ok(cooled.hp>both.hp&&cooled.temp<both.temp)
  assert.deepEqual(limited.health,newHealth())
})

test('Overspeed valve float is distinct from permanent damage and can be avoided with stronger springs',()=>{
  const stock=run({},{ecu:2},7.1),sport=run({valves:1},{ecu:2},7.1)
  assert.ok(stock.valveFloat&&stock.health.valves<1&&stock.health.camshaft<1)
  assert.ok(!sport.valveFloat&&sport.health.valves===1)
  const wear=stock.health.valves
  stock.step(2,0,'dyno')
  assert.ok(!stock.valveFloat&&stock.health.valves<=wear)
  assert.equal(partSpec('valves',true).name,'側封片')
})

test('Seized turbo loses boost while the naturally aspirated engine remains operable',()=>{
  const settings={boost:2,size:0,compression:7}
  const stock=run({},settings,17),sport=run({turbo:1,piston:1},settings,17)
  assert.ok(stock.running&&stock.fault&&stock.boost<.01)
  assert.equal(diagnosis(stock.health),'渦輪損壞')
  assert.equal(condition(stock.health),0)
  assert.ok(sport.health.turbo>.5)
})

test('Severe detonation breaks the pistons. Forged parts reduce the rate and the damage toggle freezes all wear',()=>{
  const setup={induction:'roots',compression:14,boost:2}
  const normal=run({},setup,1.5),forged=run({piston:1},setup,1.5)
  assert.ok(normal.health.piston<forged.health.piston)
  normal.step(8,1,'dyno')
  assert.equal(normal.running,false)
  assert.equal(diagnosis(normal.health),'爆缸')
  assert.equal(diagnosis(normal.health,true),'頂封片損壞')
  assert.deepEqual(run({},{...setup,damage:false},12).health,newHealth())
})

test('Repeated mechanically forced overrev can break the rods, not simply trigger a rev limiter',()=>{
  const shock=hw=>{
    const s=motor(0,{hardware:hw})
    for(let i=0;i<2;i++){
      s.gear=2;s.speed=99;s.rpm=s.targetRpm
      assert.equal(s.quickShift(-1,true),'ok')
      s.step(.45,0,'road',0,true)
    }
    return s
  }
  const broken=shock({}),safe=shock({rod:1,crank:1,valves:1})
  assert.equal(diagnosis(broken.health),'斷連桿')
  assert.ok(!broken.running&&safe.running&&safe.health.rod>0&&safe.health.crank>0)
})

test('Road grip and air resistance act independently of engine maps',()=>{
  const warm=motor(2),wet=motor(2),gust=motor(2)
  wet.gripScale=.68
  gust.airScale=1.5
  for(const s of [warm,wet,gust])s.step(1.4,1,'road')
  assert.ok(wet.speed<warm.speed&&wet.slip>warm.slip)
  for(const s of [warm,gust]){s.speed=140;s.step(1,0,'road',0,true,1)}
  assert.ok(gust.speed<warm.speed)
})
