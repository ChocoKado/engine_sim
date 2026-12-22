import test from 'node:test'
import assert from 'node:assert/strict'
import {roads,lights,skies,originalRoad,routeSettings,surface,makeRoadArt} from '../src/roadArt.ts'
import {Simulation,cars} from '../src/sim.ts'

test('All 27 route, light and weather combinations give consistent labels and road loads',t=>{
  t.after(()=>Object.assign(routeSettings,originalRoad))
  assert.equal(routeSettings.grip,1)
  assert.equal(routeSettings.air,1)
  const names=new Set()
  for(const road in roads)for(const light in lights)for(const sky in skies){
    const preview=surface({road,light,sky})
    Object.assign(routeSettings,{road,light,sky})
    assert.equal(routeSettings.grip,preview.grip)
    assert.equal(routeSettings.air,preview.air)
    assert.ok(preview.grip>0&&preview.air>0)
    names.add(routeSettings.name)
  }
  assert.equal(names.size,27)
})

function drive(road,sky='clear'){
  const s=new Simulation(2,{...cars[2].stock,damage:false})
  const {grip,air}=surface({road,light:'day',sky})
  s.gripScale=grip
  s.airScale=air
  return s
}

test('Lower-grip surfaces increase wheelspin and stopping distance, and brakes still hold',()=>{
  let previous=0
  for(const s of [drive('circuit'),drive('bay'),drive('pass'),drive('bay','rain'),drive('bay','snow')]){
    s.step(.5,1,'road',1,true)
    assert.equal(s.speed,0)
    s.speed=100
    s.gear=4
    s.step(10,0,'road',1,true,1)
    assert.equal(s.speed,0)
    assert.ok(s.distance>previous)
    previous=s.distance
  }
  const dry=drive('bay'),rain=drive('bay','rain')
  for(const s of [dry,rain])s.step(1,1,'road',0,true)
  assert.ok(dry.speed>rain.speed)
  assert.ok(dry.slip<rain.slip)
})

test('Air density changes high-speed coasting independently of grip and engine braking',()=>{
  const sea=drive('bay'),mountain=drive('pass')
  for(const s of [sea,mountain]){
    s.speed=200
    s.gear=6
    s.step(2,0,'road',0,true,1)
  }
  assert.ok(mountain.speed>sea.speed&&mountain.speed<200)
})

test('Only the active scenery is built, cached between frames and replaced on route changes',t=>{
  const previous=globalThis.document
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  let allocated=0
  const ctx={save(){},restore(){},fillRect(){},drawImage(){}}
  globalThis.document={createElement:()=>{allocated++;return {getContext:()=>ctx}}}
  const draft={...originalRoad}
  const draw=makeRoadArt(draft)
  assert.equal(allocated,0)
  for(const road in roads)for(const light in lights)for(const sky in skies){
    Object.assign(draft,{road,light,sky})
    const start=allocated
    draw(ctx,0,0)
    assert.ok(allocated>start)
    const end=allocated
    for(const travel of [1,490,8732.75,0])draw(ctx,travel,9761)
    assert.equal(allocated,end)
  }
  assert.equal(routeSettings.sky,originalRoad.sky)
})
