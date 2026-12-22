import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MotorMixer} from '../public/audio/mixer.js'

const bank = readFileSync(new URL('../public/audio/motor-bank.wav',import.meta.url))
const samples = Float32Array.from(new Int16Array(bank.buffer,bank.byteOffset+44),v=>v/32768)
const pull = {running:true,model:1,cylinders:6,induction:'turbo',rpm:6000,throttle:1,load:1,
  exhaust:.4,boost:1,boostTarget:1,spool:1,detail:true}
const lift = {...pull,throttle:0,load:0,boost:0,antiLag:false}
const idle = {...lift,rpm:1100,spool:0}
function voice(rate=48000) {
  const mix = new MotorMixer(rate)
  mix.control({samples})
  return mix
}
function render(mix,state,seconds=.18) {
  const blocks = Math.ceil(seconds*mix.rate/128)
  const output = Array.from({length:4},()=>[new Float32Array(128),new Float32Array(128)])
  const traces = output.map(()=>new Float32Array(blocks*128))
  mix.control(state)
  for(let b=0;b<blocks;b++){
    mix.process(output)
    output.forEach((pair,j)=>traces[j].set(pair[0],b*128))
  }
  return traces
}
const difference = (a,b)=>a.map((v,i)=>v-b[i])
const rms = x=>Math.sqrt(x.reduce((sum,v)=>sum+v*v,0)/x.length)

test('classic bypass keeps all v0.3 buses, including the valve and afterfire',()=>{
  const a=voice(),b=voice()
  for(const state of [pull,{...lift,pops:1,slip:.4,launch:true},{running:false}]){
    const classic=render(a,{...state,detail:false,wear:.8,bov:'flutter',antiLag:true,knock:1,pipe:2})
    const legacy=render(b,{...state,model:undefined,detail:undefined})
    assert.deepEqual(classic,legacy)
  }
})

test('the six trims color the same underlying cylinder pulses independently',()=>{
  for(const [model,cylinders] of [[0,4],[1,6],[2,8]]){
    const a=voice(), b=voice()
    for(const state of [idle,pull]){
      const [one]=render(a,{...state,cylinders,model})
      const [two]=render(b,{...state,cylinders,model:model+3})
      assert.ok(rms(difference(one,two))>.0015)
      assert.equal(a.motor.phase,b.motor.phase)
      assert.equal(a.motor.seed,b.motor.seed)
    }
  }
})

for(const rate of [44100,48000]){
  test(rate+' Hz: wastegate and three release modes follow pressure and drain after lift',()=>{
    const levels={}
    for(const bov of ['open','recirc','flutter']){
      const mix=voice(rate)
      const [,gate]=render(mix,{...pull,bov})
      assert.ok(rms(gate)>.008)
      const [,vent,pops]=render(mix,{...lift,bov},1.8)
      assert.equal(rms(pops),0)
      levels[bov]=rms(vent.subarray(0,rate*.25))
      assert.ok(rms(vent.subarray(rate*1.6))<.00005)
      if(bov==='flutter'){
        // The first chirps should be separated by clear troughs, with
        // progressively longer gaps as the charge dissipates.
        const peaks=[]
        let above=false
        for(let j=0;j<40;j++){
          const e=rms(vent.subarray(j*rate/100,(j+1)*rate/100))
          if(e>.022 && !above)peaks.push(j)
          above=e>.022
        }
        assert.ok(peaks.length>=4)
        assert.ok(peaks[3]-peaks[2]>peaks[1]-peaks[0])
      }
    }
    assert.ok(levels.open>levels.flutter && levels.flutter>levels.recirc)
    assert.ok(levels.recirc>0 && levels.recirc<levels.open*.4)
    assert.equal(rms(render(voice(rate),{...pull,boost:.4})[1]),0)
    for(const induction of ['na','roots','screw','centrifugal']){
      assert.equal(rms(render(voice(rate),{...pull,induction},.08)[1]),0)
    }
  })

  test(rate+' Hz: starter plays once, stall clunks decay, completed stops are silent',()=>{
    const cold=voice(rate),warm=voice(rate)
    const start={...idle,temp:25}
    const [crank]=render(cold,start,.4), [hot]=render(warm,idle,.4)
    assert.ok(rms(difference(crank,hot))>.02)
    const [running]=render(cold,start), [steady]=render(warm,idle)
    assert.ok(rms(difference(running,steady))<.012)
    const [stall]=render(cold,{running:false,stalled:true},.35)
    const [normal]=render(warm,{running:false},.35)
    assert.ok(rms(difference(stall,normal))>.01)
    assert.equal(rms(stall.subarray(rate*.2)),0)
    assert.ok(!cold.active && !warm.active)
    for(const bus of render(cold,{running:false,stalled:true}))assert.equal(rms(bus),0)
  })
}

test('blower gears, exhaust, detonation and wear are isolated from other tracks',()=>{
  for(const induction of ['roots','screw','centrifugal','twincharge']){
    const rpm=induction==='twincharge'?2650:4800
    const a=render(voice(),{...pull,induction,rpm,size:0})
    const b=render(voice(),{...pull,induction,rpm,size:1})
    assert.ok(rms(difference(a[0],b[0]))>.01)
    assert.deepEqual(a.slice(1),b.slice(1))
  }
  const base=render(voice(),pull)
  for(const option of [{knock:1},{wear:.92},{pipe:1},{pipe:2}]){
    const changed=render(voice(),{...pull,...option})
    assert.ok(rms(difference(changed[0],base[0]))>.002)
    assert.deepEqual(base.slice(1),changed.slice(1))
  }
})

test('ECU pulse types use distinct exhaust shapes and each two-step cut recovers',()=>{
  const bursts=[]
  for(const kind of [{pipe:1},{pipe:2},{pipe:2,twoStep:true,launch:true},{pipe:2,antiLag:true}]){
    const mix=voice()
    const state={...pull,...kind}
    // Replaying the first packet, including a nonzero counter, cannot start a pop.
    const start=render(mix,{...state,pops:9})
    assert.equal(rms(start[2]),0)
    const [engine,,event]=render(mix,{...state,pops:10},.25)
    assert.ok(rms(event)>.012)
    for(const previous of bursts)assert.ok(rms(difference(previous,event))>.01)
    bursts.push(event)
    const first=rms(engine.subarray(260,1480)),later=rms(engine.subarray(4900,10000))
    if(kind.twoStep)assert.ok(first<later*.8)
    else assert.ok(first>later*.85)
    render(mix,{...state,pops:10},.25)
    assert.equal(rms(render(mix,{...state,pops:10},.1)[2]),0)
  }
})
