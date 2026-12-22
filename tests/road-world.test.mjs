import test from 'node:test'
import assert from 'node:assert/strict'
import {makeRoadArt,lights,skies,routes,routeState,originalRoad} from '../src/roadArt.ts'
import {roadObjects,rivalNose} from '../src/roadObjects.ts'
import {cars} from '../src/data.ts'
import {drawCar,defaultLook} from '../src/cars.ts'
import {makeBay} from '../src/scene.ts'
import {Simulation} from '../src/sim.ts'

// Canvas harness for draw calls and caching. No browser globals are needed
// when the map and scene modules are merely imported by the test runner.
function canvas(t){
  const previous=globalThis.document
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const labels=[],rotations=[]
  let depth=0,allocated=0
  const pen={
    drawImage(){},fillRect(){},scale(){},translate(){},
    save(){depth++},restore(){depth--;assert.ok(depth>=0)},
    fillText(label){labels.push(label)},rotate(r){rotations.push(r)}
  }
  globalThis.document={createElement(){allocated++;return {getContext:()=>pen}}}
  return {pen,labels,rotations,get depth(){return depth},get allocated(){return allocated}}
}

test('Eight roads can each start a continuous 4.8 km ring, with stable coordinates for long journeys',()=>{
  for(const road of Object.keys(routes)){
    const tour={...originalRoad,road,tour:true}
    const fixed={...tour,tour:false}
    const seen=new Set()
    for(let i=0;i<8;i++){
      const r=routeState(i*600,0,tour)
      seen.add(r.road)
      assert.equal(r.local,0)
      assert.equal(routeState(i*600+600,0,tour).road,r.next)
      assert.equal(routeState(i*600+541,0,fixed).road,road)
      assert.equal(routeState(i*600+600*8*2000,0,tour).road,r.road)
    }
    assert.equal(seen.size,8)
    assert.equal(routeState(4800,0,tour).road,road)
  }
})

test('World events share the simulation clock; weather is sheltered in tunnels and gradients stay off competition strips',()=>{
  const start={...originalRoad,road:'city',dynamic:true}
  assert.equal(routeState(0,0,start).signalIn,199)
  assert.equal(routeState(199,1,start).signal,'green')
  assert.equal(routeState(199,10,start).signal,'amber')
  assert.equal(routeState(199,17,start).signal,'red')
  assert.equal(routeState(199,22,start).signal,'green')
  assert.equal(routeState(404,11,start).station,true)
  assert.equal(routeState(431,11,start).station,false)
  const wet=routeState(0,107,start)
  assert.equal(wet.light,'night')
  assert.equal(wet.sky,'rain')
  assert.ok(wet.grip<routeState(0,0,start).grip)
  assert.equal(routeState(200,107,{...start,road:'tunnel'}).sky,'clear')
  const pass={...originalRoad,road:'pass'}
  assert.ok(routeState(50,0,pass).grade>0 && routeState(150,0,pass).grade<0)
  for(const road of ['runway','circuit','drag']){
    const r=routeState(50,0,{...start,road})
    assert.equal(r.grade,0)
    assert.equal(r.signalIn,Infinity)
    assert.equal(r.serviceIn,Infinity)
  }
})

test('All 72 fixed scenery combinations reuse their cached layers and keep the canvas stack balanced',t=>{
  const probe=canvas(t),settings={...originalRoad}
  const draw=makeRoadArt(settings)
  for(const road in routes)for(const light in lights)for(const sky in skies){
    Object.assign(settings,{road,light,sky})
    draw(probe.pen,0,0)
    const initial=probe.allocated
    for(const distance of [198.3,404,9842])draw(probe.pen,distance,5000)
    assert.equal(probe.allocated,initial)
  }
  assert.ok(probe.labels.includes('FUEL'))
  assert.equal(probe.depth,0)
  settings.tour=true
  for(const pos of [598,601,610,620,640,1400,1430])draw(probe.pen,pos,pos*35)
  assert.equal(probe.depth,0)
})

test('Pitch affects the sprung body only. AI and ghosts share measured lead and timing lines',t=>{
  const probe=canvas(t)
  drawCar(probe.pen,0,1,0,0,1,defaultLook(),-.024)
  assert.deepEqual(probe.rotations,[-.024])
  const state=routeState(0,0)
  for(const ghost of [false,true]){
    roadObjects(probe.pen,state,0,0,cars[1],{racing:true,start:0,finish:400,rival:{delta:0,speed:0,id:ghost?-1:2,ghost}})
    roadObjects(probe.pen,state,399,14,cars[1],{racing:true,start:-399,finish:1,rival:{delta:-7,speed:121,id:ghost?-1:2,ghost}})
  }
  assert.equal(rivalNose(1)-rivalNose(0),14)
  assert.deepEqual(probe.labels,['START','FINISH','START','FINISH'])
  assert.equal(probe.depth,0)
})

test('Live dyno machine and road scenes can switch without leaking canvas state',t=>{
  const probe=canvas(t),s=new Simulation(1,structuredClone(cars[1].stock))
  const draw=makeBay({getContext:()=>probe.pen})
  s.step(.3,.9,'dyno')
  for(const mode of ['dyno','free','road']){
    draw(s,s.car.sprite,mode,true,1030,.03,false,0,defaultLook(),{clock:1})
    assert.equal(probe.depth,0)
  }
  assert.ok(probe.labels.includes('DYNO'))
})
