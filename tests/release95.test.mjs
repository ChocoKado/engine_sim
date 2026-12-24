import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {brands} from '../src/data.ts'
import {regionFor} from '../src/regions.ts'
import {rating,maxima} from '../src/rating.ts'
import {profile,displayBays} from '../src/game.ts'
import {Street} from '../src/street.ts'
import {TopSpeedRun,goalDone} from '../src/telemetry.ts'
import {defaultDynamics} from '../src/dynamics.ts'

test('47 distinct production and formula cars all have a regional home',()=>{
  const counts={}
  for(const b of brands){
    const key=regionFor(b.name)
    assert.ok(key,b.name)
    counts[key]=(counts[key]||0)+b.models.length
  }
  assert.deepEqual(counts,{'日系':20,'歐系':10,'美系':13,'方程式':4})
  assert.deepEqual(cars.map(c=>c.id),Array.from({length:47},(_,i)=>i))
})

test('Three bays never duplicate the active car or show an unowned car',()=>{
  const {slots}=profile.bays
  try{
    slots.splice(0,2,2,3)
    assert.deepEqual(displayBays(),[2,3])
    profile.model=2
    assert.deepEqual(displayBays(),[0,3])
    profile.garage[3].owned=false
    assert.deepEqual(displayBays(),[0,1])
  }finally{
    profile.garage[3].owned=true
    profile.model=0
    slots.fill(-1)
  }
})

test('Performance rating compares same-condition builds and accounts for tyre tradeoffs',()=>{
  for(const car of cars){
    const stock=rating(car,car.stock)
    assert.equal(stock.values.reduce((a,b)=>a+b,0),stock.total)
    assert.ok(stock.total>0&&stock.total<=1000)
    assert.ok(stock.values.every((v,i)=>v>=0&&v<=maxima[i]))
  }
  const c=cars[1],before=rating(c,c.stock)
  const change=compound=>rating(c,{...c.stock,dynamics:{...defaultDynamics(c),compound}})
  assert.ok(change('performance').values[1]>before.values[1])
  assert.ok(change('drag').values[4]<before.values[4])
  assert.deepEqual(change('street'),before)
})

test('Street offers, lane protection, cruise cancellation and next-exit navigation share a continuous odometer',()=>{
  const street=new Street(1)
  street.tick(.1,110,112,72,1)
  assert.ok(street.traffic.length&&street.offer!==undefined)
  street.traffic[0].lane=1
  street.traffic[0].position=115
  assert.equal(street.changeLane(112),false)
  street.traffic[0].position=140
  assert.ok(street.changeLane(112))
  street.setCruise(90)
  assert.ok(street.accept(112,72))
  assert.equal(street.cruise,0)
  street.routeTo('coast',112)
  for(let i=1;i<=40;i++)street.tick(.2,102+i*10,112+i*10,180,1+i*.2)
  assert.equal(street.wins,1)
  assert.equal(street.exitIn(512),88)
  assert.equal(street.tick(.1,599,601,72,12).road,'coast')
  assert.equal(street.tick(1,601,601,0,13).road,'coast')
  assert.equal(street.nextExit,undefined)
  street.tick(1,601,610,40,14,true)
  assert.equal(street.traffic.length,0)
})

test('Vmax run continues after 60 s while gaining speed, tolerates limiter cycling and times out at 180 s',()=>{
  const run=new TopSpeedRun(),done=(s,v)=>goalDone('vmax',{topSpeed:v},s,run)
  assert.equal(done(50,240),false)
  assert.equal(done(60,243),false)
  assert.equal(done(64,244),false)
  assert.equal(done(69,244.18),true)
  assert.ok(done(180,290))
})

test('E46 factory governor limits the road run but releasing it unlocks speed through engine power',()=>{
  const c=cars[27]
  const run=governor=>{
    const s=new Simulation(c.id,{...c.stock,dynamics:{...defaultDynamics(c),governor}})
    for(let i=0;i<60*80;i++)s.step(1/60,1,'road')
    assert.ok(s.running)
    return s.topSpeed
  }
  const limited=run(true)
  assert.ok(limited>=249.9&&limited<=250.1)
  assert.ok(run(false)>limited+15)
})
