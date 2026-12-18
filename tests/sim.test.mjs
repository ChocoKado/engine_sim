import test from 'node:test'
import assert from 'node:assert/strict'
import {cars, Simulation} from '../src/sim.ts'
import {EngineVoice} from '../public/audio/motor.js'
import {readFileSync} from 'node:fs'

const induction=['na','turbo','twin','sequential','roots','screw','centrifugal','compound','twincharge']
const motor=(id,options={})=>new Simulation(id,{...cars[id].stock,...options})
for(const [i,car] of cars.entries()){
  test(car.name+' stock dyno and sprint',()=>{
    const s=motor(i),r=motor(i)
    let peak=0
    for(let n=0;n<440;n++){
      s.step(1/60,1,'dyno')
      peak=Math.max(peak,s.hp)
      if(s.rpm>car.redline-60)break
    }
    assert.ok(s.rpm>=car.redline-60)
    assert.ok(Math.abs(peak-[240,320,460][i])<15)
    for(let n=0;n<1800&&!r.t200;n++)r.step(1/60,1,'road')
    assert.ok(r.t100>0&&r.t100<r.t400&&r.t200>r.t100)
    assert.ok(r.gear>1)
  })
  test(car.name+' induction and PCM output',()=>{
    const bank=readFileSync(new URL('../public/audio/motor-bank.wav',import.meta.url))
    assert.equal(bank.length,342764)
    for(const type of induction){
      const s=motor(i,{induction:type})
      const a=new EngineVoice(48000)
      a.control({samples:Float32Array.from(new Int16Array(bank.buffer,bank.byteOffset+44),v=>v/32768)})
      const left=new Float32Array(128), right=new Float32Array(128)
      let peak=0
      for(let n=0;n<215;n++){
        s.step(1/30,n<198?1:0,'dyno')
        assert.ok(Number.isFinite(s.hp)&&s.boost>=0&&s.boost<=s.setup.boost+.001)
        assert.ok(s.pressure.every(v=>Number.isFinite(v)&&v>0))
        a.control({running:true,throttle:s.throttle,load:s.load,rpm:s.rpm,boost:s.boost,spool:s.spool,
          exhaust:s.setup.exhaust,induction:type,cylinders:car.cylinders})
        a.process(left,right)
        for(const v of left)peak=Math.max(peak,Math.abs(v))
      }
      assert.ok(peak>.005&&peak<1)
      assert.ok(s.boost<.01)
    }
  })
}
test('Damage is optional under the same high load',()=>{
  for(const damage of [true,false]){
    const s=motor(2,{induction:'roots',compression:14,boost:2,damage})
    for(let n=0;n<550;n++)s.step(1/60,1,'dyno')
    assert.equal(s.running,!damage)
    assert.equal(s.wear,damage?1:0)
  }
})
