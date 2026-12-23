import test from 'node:test'
import assert from 'node:assert/strict'
import {sample, sampleLimit, atTime, channels} from '../src/telemetry.ts'
import {cars, Simulation} from '../src/sim.ts'

function car(){
  const s=new Simulation(1,structuredClone(cars[1].stock))
  s.speed=72
  return s
}

function cruise(seconds){
  // Bypass combustion to exercise hours of telemetry at real 60 Hz cadence.
  const s=car(), trace=[], gates=new Set([108, 779, 957, 2525, 5775, 5790, 15001])
  let peak=0
  for(let tick=0;tick<=seconds*60;tick++){
    const time=tick/60
    s.distance=time*20
    s.rpm=1400+time
    sample(trace,s,time,gates.has(tick))
    peak=Math.max(peak,trace.length)
  }
  assert.ok(peak<=sampleLimit)
  assert.equal(trace[0].time,0)
  assert.ok(seconds-trace.at(-1).time<.5)
  for(const tick of gates)assert.ok(trace.some(p=>p.time===tick/60),'lost timing gate '+tick)
  return trace
}

test('Seven-minute replay has no missing central section and keeps launch and timing gates',()=>{
  const trace=cruise(420)
  let early=0
  for(let i=1;i<trace.length;i++){
    const dt=trace[i].time-trace[i-1].time
    assert.ok(dt>0&&dt<=1.5,'gap '+dt+' at '+trace[i].time)
    if(trace[i].time<60){assert.ok(dt<=.100001);early++}
  }
  assert.ok(early>=599)
  assert.equal(atTime(trace,111.05).time,111.05)
  assert.ok(Math.abs(atTime(trace,111.05).distance-2221)<1e-6)
})

test('Four hours of driving fit in 1,200 frames while still covering the whole route',()=>{
  const trace=cruise(14400)
  assert.ok(sampleLimit<=1200)
  for(let i=1;i<trace.length;i++){
    assert.ok(trace[i].time-trace[i-1].time<=32.51)
  }
  for(const time of [12.54,96.25,630.2,7200.15,14399.21]){
    const p=atTime(trace,time)
    assert.ok(Math.abs(p.distance-time*20)<1e-6)
    assert.ok(Math.abs(p.rpm-1400-time)<1e-6)
  }
})

test('Scrubbing interpolates analog channels by time and holds the previous gear until the recorded shift',()=>{
  const s=car(),trace=[]
  assert.equal(atTime(trace,0),undefined)
  sample(trace,s,0)
  assert.deepEqual(atTime(trace,.12),trace[0])
  s.gear=2;s.rpm=3700;s.boost=1.4;s.throttle=.75;s.speed=120;s.distance=140
  sample(trace,s,4)
  const before=structuredClone(trace),buffer={}
  assert.equal(atTime(trace,1,buffer),buffer)
  for(const key of Object.keys(channels)){
    const a=trace[0][key],b=trace[1][key]
    assert.equal(buffer[key],key==='gear'?1:a+(b-a)/4)
  }
  assert.equal(buffer.distance,35)
  assert.equal(atTime(trace,3.99).gear,1)
  assert.equal(atTime(trace,4).gear,2)
  assert.deepEqual(atTime(trace,-1),trace[0])
  assert.deepEqual(atTime(trace,5),trace[1])
  assert.deepEqual(before,trace)
})

test('A rapid stop retains the exact last point; idling does not duplicate frozen timestamps',()=>{
  const s=car(),trace=[]
  sample(trace,s,60)
  sample(trace,s,60.5)
  s.speed=0
  sample(trace,s,60.517)
  assert.equal(trace.at(-1).speed,0)
  assert.equal(trace.at(-1).time,60.517)
  for(let i=0;i<600;i++)sample(trace,s,60.517,true)
  assert.equal(trace.length,3)
})

test('Independent traces remain bounded for repeated force signals and sparse updates',()=>{
  const s=car(),a=[],b=[]
  for(let i=0;i<=36000;i++){
    sample(a,s,i/60,true)
    sample(b,s,60*i)
    assert.ok(a.length<=sampleLimit&&b.length<=sampleLimit)
  }
  assert.ok(a.at(-1).time>599)
  assert.equal(b.at(-1).time,60*36000)
})
