import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {previewPull} from '../src/dyno.ts'
import {engineeringCost,trim,compressorEfficiency} from '../src/engineering.ts'
import {design,problem,assemble,blueprint} from '../src/projects.ts'
import {current,profile,profiles} from '../src/game.ts'

const grid=n=>Array(20).fill(n)
const pull=(e,id=1)=>previewPull(id,{...cars[id].stock,engineering:e})
function run(engineering,induction='turbo',mode='road',time=1.35) {
  const s=new Simulation(1,{...cars[1].stock,induction,engineering,hardware:{controller:1}})
  s.step(time,1,mode)
  return s
}

test('Two-axis ECU trims interpolate, stack with base curves and affect the dyno',()=>{
  const e={maps:{timing:grid(0)}}
  e.maps.timing[0]=4
  assert.equal(trim(e,'timing',.25,.2),4)
  assert.equal(trim(e,'timing',.375,.3).toFixed(3),'1.000')
  assert.equal(trim(e,'timing',.1,0),4)
  assert.equal(trim(e,'timing',1.1,1),0)
  assert.equal(trim(undefined,'torque',1,1),100)
  const start=pull()
  const torque=pull({maps:{torque:grid(60)}})
  assert.ok(torque.hp<start.hp*.7)
  assert.equal(pull().hp,start.hp,'cache retains original calibration')
  assert.equal(run({maps:{timing:grid(-4)}}).sparkTrim,-4)
  const rich=run({maps:{fuel:grid(9)}})
  assert.ok(rich.systems.afr<run().systems.afr)
})
test('Turbo geometry, pressure floor, gear caps and belt pulley affect performance',()=>{
  const base=run()
  const small=run({impeller:42,turbine:42,ar:.45})
  const big=run({impeller:88,turbine:84,ar:1.35})
  assert.ok(small.boost>big.boost)
  assert.ok(compressorEfficiency({},.66,.9)>compressorEfficiency({},1,2))
  const gear=run({gears:[40,100,100,100,100,100]})
  assert.equal(gear.gear,1)
  assert.ok(gear.boost<base.boost*.6)
  const reduced=run({maps:{boost:grid(30)}})
  assert.ok(reduced.boost<base.boost*.4)
  assert.ok(run({spring:.6,maps:{boost:grid(30)}}).boost>reduced.boost)
  assert.ok(run({pulley:1.4},'roots').boost>run({pulley:.75},'roots').boost)
  assert.ok(run({crossover:2400},'twincharge').boost<run({crossover:6500},'twincharge').boost)
})
test('Engineering dimensions, costs and project codes remain independent across swaps',t=>{
  const base=cars[0].stock
  const quote=engineering=>engineeringCost(base,{...base,engineering},base)
  assert.equal(quote({maps:{timing:grid(2)}}),120)
  assert.equal(quote({crank:2,rod:1.75}),360)
  assert.equal(quote({maps:{timing:[0,1,2,3]}}),Infinity)
  assert.equal(quote({rod:1.764}),Infinity)
  assert.equal(quote({block:NaN}),Infinity)
  assert.ok(problem({...blueprint(),code:'<div>'}))
  const spec={...blueprint(),code:'K-22',bore:86,stroke:94.7,cc:2200,engineering:{block:1,crank:2,rod:1.75,gears:[85,90,95,100,100,100]}}
  const p=design(spec)
  assert.equal(p.stock.stroke,94.7)
  assert.equal(p.code,'K-22')
  assert.notEqual(pull({rod:1.8}).hp,pull({rod:1.5}).hp)
  assert.notEqual(pull({valves:2}).hp,pull({valves:4}).hp)
  const count=cars.length, model=profile.model
  t.after(()=>{cars.length=count;for(const player of profiles)player.garage.length=count;profile.model=model})
  const a=assemble(spec)
  const b=assemble({...blueprint(),chassis:2,donor:a.id})
  assert.equal(b.code,'K-22')
  assert.equal(b.stock.engineering.rod,1.75)
  current().setup.engineering.gears[0]=30
  assert.equal(profile.garage[a.id].setup.engineering.gears[0],85)
})
