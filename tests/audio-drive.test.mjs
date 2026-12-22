import test from 'node:test'
import assert from 'node:assert/strict'
import {MotorMixer} from '../public/audio/mixer.js'

const packet={running:true,model:1,cylinders:6,induction:'turbo',rpm:5100,throttle:.86,load:.91,
  exhaust:.5,boost:.8,boostTarget:.8,spool:1,detail:true,road:true,gear:3,speed:125,distance:310,turboRpm:114000}
const energy=x=>Math.sqrt(x.reduce((n,v)=>n+v*v,0)/x.length)
function render(overrides={},rate=48000,tracks=7){
  const mix=new MotorMixer(rate)
  const out=Array.from({length:tracks},()=>[new Float32Array(128),new Float32Array(128)])
  const blocks=100
  const pcm=out.map(()=>new Float32Array(blocks*128))
  for(let i=0;i<blocks;i++){
    if(i%5===0)mix.control({...packet,...overrides})
    mix.process(out)
    out.forEach(([l,r],k)=>{
      assert.ok(r.every(x=>Number.isFinite(x)&&Math.abs(x)<1),'right bus '+k)
      assert.ok(l.every(x=>Number.isFinite(x)&&Math.abs(x)<1),'left bus '+k)
      pcm[k].set(l,i*128)
    })
  }
  return pcm
}
for(const rate of [44100,48000]){
  test(rate+' Hz: original four stems unchanged with three new isolated layers and classic bypass',()=>{
    const all=render({},rate)
    const classic=render({detail:false},rate)
    assert.deepEqual(all.slice(0,4),render({},rate,4))
    assert.deepEqual(classic.slice(0,4),render({detail:false},rate,4))
    for(let k=4;k<7;k++){
      assert.ok(energy(all[k])>.0005,k+' audible')
      assert.equal(energy(classic[k]),0,k+' bypass')
    }
  })
}
test('Acoustic reflections, vehicle speed, induction and microphone position follow telemetry',()=>{
  const stationary={speed:0}
  const still=render(stationary)
  assert.equal(energy(still[4]),0)
  assert.equal(energy(still[5]),0)
  const tunnel=render({...stationary,tunnel:true})
  assert.equal(energy(tunnel[5].slice(0,3300)),0)
  assert.ok(energy(tunnel[5].slice(3600))>.001)
  assert.ok(energy(render({...stationary,garage:true})[5].slice(1500,3100))>.0002)
  const outside=render()
  for(const perspective of ['driver','tail','bay','tunnel']){
    const other=render({perspective})
    assert.ok(other.slice(4).some((track,i)=>energy(track)!==energy(outside[i+4])))
  }
  const levels=new Set()
  for(const induction of ['turbo','twin','sequential','compound','twincharge','screw','roots','centrifugal','na']){
    const pcm=render({induction,engineering:{pulley:1.15,crossover:5300},faultLevel:.7})
    levels.add(energy(pcm[6]))
  }
  assert.equal(levels.size,9)
})
test('Extra stems gate completely on shutdown and do not replay stale tunnel reflections',()=>{
  const mix=new MotorMixer(48000)
  const out=Array.from({length:7},()=>[new Float32Array(128),new Float32Array(128)])
  mix.control({...packet,tunnel:true})
  for(let i=0;i<120;i++)mix.process(out)
  mix.control({running:false})
  mix.process(out)
  for(const track of out.slice(4))assert.equal(energy(track[0]),0)
  mix.control({...packet,speed:0})
  mix.process(out)
  assert.equal(energy(out[5][0]),0)
})
