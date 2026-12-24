import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {EngineVoice} from '../public/audio/motor.js'
import {MotorMixer} from '../public/audio/mixer.js'
import {MotorAudio} from '../src/audio.ts'

const bank=readFileSync(new URL('../public/audio/motor-bank.wav',import.meta.url))
const samples=Float32Array.from(new Int16Array(bank.buffer,bank.byteOffset+44),v=>v/32768)
const pair=()=>[new Float32Array(128),new Float32Array(128)]
const types=['na','turbo','twin','sequential','roots','screw','centrifugal','compound','twincharge']

// Fixed control trace independent of future physics changes. For each quarter of
// the trace, project *all* PCM samples onto a deterministic signed sequence per
// channel. This catches phase, level and timing changes with room for float error.
function trace(cylinders,induction,b) {
  const t=Math.min(1,Math.max(0,(b-32)/112))
  const throttle=b<32||b>=160 ? 0 : b<64 ? .47 : 1
  const rpm=830+(b<160 ? t : 1-(b-160)/96)*5900
  const spool=induction==='na' ? 0 : t*Math.min(1,(256-b)/96)
  return {running:true,rpm,cylinders,induction,throttle,load:throttle,
    spool,boost:spool*throttle,exhaust:.4}
}
function fingerprint(cylinders,induction) {
  const voice=new EngineVoice(48000), stereo=pair(), fp=Array(8).fill(0)
  voice.control({samples})
  let seed=83
  for(let b=0;b<256;b++) {
    voice.control(trace(cylinders,induction,b))
    voice.process(...stereo)
    for(let c=0;c<2;c++) for(const v of stereo[c]) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      fp[2*(b>>6)+c]+=(seed>2147483647?v:-v)/128
    }
  }
  return fp
}

// Reference made with commit 1c6aeb4, motor.js blob d72c26b, original WAV bank.
// To reproduce, run fingerprint() with the unmodified v0.2 EngineVoice.
const reference = [
  [4,"na",0.13537002,0.03300537,0.07520169,-0.00069893,-0.31319888,0.10198064,0.00105233,0.04735974],
  [4,"turbo",0.11744347,0.03492443,0.1391342,0.00700424,-0.22395233,0.09427943,0.01962278,0.12009737],
  [4,"twin",0.1147088,0.03558138,0.13834355,0.02379983,-0.22944077,0.0845154,-0.00015059,0.12400525],
  [4,"sequential",0.11744347,0.03492443,0.14164844,0.00068724,-0.22122803,0.08733125,0.0239921,0.12772257],
  [4,"roots",0.13340592,0.02183887,0.07148153,-0.02005642,-0.31705124,0.17917874,-0.00081198,0.04001422],
  [4,"screw",0.12784805,0.03819232,0.04036556,-0.01100264,-0.35840109,0.11066362,0.00135145,0.0419256],
  [4,"centrifugal",0.13222674,0.0286116,0.08592867,0.01764252,-0.30400802,0.11154531,0.00260699,0.11690211],
  [4,"compound",0.11786947,0.03388968,0.13683421,0.00799601,-0.25367805,0.08849497,0.02364049,0.12122877],
  [4,"twincharge",0.11660034,0.02369733,0.12262476,-0.01153175,-0.22380973,0.09476488,0.01904608,0.12163837],
  [6,"na",-0.04654883,0.03554358,-0.02396789,-0.14508661,-0.12428386,-0.17378476,-0.028692,0.0407074],
  [6,"turbo",-0.03695927,0.03365891,-0.05396064,-0.11742555,0.07158908,-0.05196966,-0.05679862,0.11735053],
  [6,"twin",-0.03979761,0.03473249,-0.05415684,-0.1115682,0.06712757,-0.06375978,-0.07775545,0.12610583],
  [6,"sequential",-0.03695927,0.03365891,-0.05178182,-0.12385902,0.07780362,-0.06067929,-0.05290889,0.12547605],
  [6,"roots",-0.04402824,0.02336192,-0.06365658,-0.16350493,-0.09341578,-0.0870646,-0.03366031,0.03434319],
  [6,"screw",-0.04972163,0.0405911,-0.08068225,-0.14981735,-0.11773445,-0.18167471,-0.03057496,0.03432953],
  [6,"centrifugal",-0.05090678,0.03620486,-0.05592106,-0.16786495,-0.08923666,-0.09642916,-0.06469236,0.10754727],
  [6,"compound",-0.03651362,0.0325279,-0.05261076,-0.12851005,0.0486687,-0.06177463,-0.05950085,0.12186673],
  [6,"twincharge",-0.03851225,0.02286118,-0.07428775,-0.13874886,0.07166485,-0.05140925,-0.05736205,0.11903071],
  [8,"na",0.00613299,0.16727301,0.05090596,0.01538369,-0.04108886,0.24207389,0.01139363,0.10216055],
  [8,"turbo",0.01666242,0.14647778,0.11140865,0.03098267,0.08750397,0.11300859,0.01150068,0.15951056],
  [8,"twin",0.01382452,0.14731528,0.11334318,0.05110831,0.08141653,0.10029862,-0.00509354,0.15629419],
  [8,"sequential",0.01666242,0.14647778,0.11384292,0.02555623,0.09431941,0.10808444,0.01514777,0.16758758],
  [8,"roots",0.00887681,0.15351156,0.04737427,-0.00812346,-0.03119268,0.2971053,0.00663958,0.09436773],
  [8,"screw",0.00353139,0.17007654,0.01937024,0.01504645,-0.06054938,0.22561831,0.00982684,0.09714568],
  [8,"centrifugal",0.00352007,0.16938217,0.07578363,0.0040124,0.01948067,0.16614248,0.00723662,0.15577292],
  [8,"compound",0.01694683,0.14534811,0.11055524,0.03398903,0.0694832,0.10592729,0.01651091,0.15611262],
  [8,"twincharge",0.01569368,0.13570685,0.0950102,0.01110317,0.08760719,0.11348515,0.01120308,0.16088194],
]
test('v0.2 PCM fingerprints across all 27 engine and induction combinations',()=>{
  assert.equal(reference.length,27)
  for(const [n,type,...expected] of reference) {
    const fp=fingerprint(n,type)
    fp.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<.000005,
      n+' '+type+' segment '+i+' changed from '+expected[i]+' to '+v))
  }
})

const stems=()=>[pair(),pair(),pair(),pair()]
const peak=channels=>Math.max(...channels.flatMap(ch=>Array.from(ch,Math.abs)))

test('engine + valve reconstruct v0.2 stereo even with both effects playing',()=>{
  for(const [n,type,rate,real] of [[4,'na',44100,true],[6,'sequential',48000,true],
    [8,'roots',48000,true],[4,'turbo',44100,false],[8,'twincharge',96000,true]]) {
    const original=new EngineVoice(rate), mix=new MotorMixer(rate)
    const stereo=pair(), out=stems(), levels=[0,0,0,0]
    if(real) {
      original.control({samples})
      mix.control({samples})
    }
    let error=0
    for(let b=0;b<256;b++) {
      const state=trace(n,type,b)
      original.control(state)
      mix.control({...state,slip:.8,pops:b>=159?1:0,launch:b<150,lockup:b>170})
      original.process(...stereo)
      mix.process(out)
      for(let c=0;c<2;c++) for(let i=0;i<128;i++) {
        const sum=out[0][c][i]+out[1][c][i]
        error=Math.max(error,Math.abs(sum-stereo[c][i]))
        for(let j=0;j<4;j++) levels[j]=Math.max(levels[j],Math.abs(out[j][c][i]))
      }
      if(b<160) assert.equal(levels[1],0,'valve before lift')
      if(b<159) assert.equal(levels[2],0,'pop before event')
    }
    assert.ok(error<1e-7,type+' stereo residual '+error)
    assert.ok(levels[0]>.1 && levels[0]<.9)
    if(type==='na'||type==='roots') assert.equal(levels[1],0)
    else assert.ok(levels[1]>.01 && levels[1]<.9)
    assert.ok(levels[2]>.03 && levels[2]<.4)
    assert.ok(levels[3]>.03 && levels[3]<.2)
  }
})

test('events fire once, stop drains tails and restart does not replay history',()=>{
  const mix=new MotorMixer(48000), out=stems()
  const state={...trace(4,'na',45),pops:0}
  mix.control(state)
  mix.process(out)
  assert.equal(peak(out[2]),0)
  assert.equal(peak(out[3]),0)
  state.pops++
  for(let b=0;b<170;b++) {
    mix.control(state)
    mix.process(out)
    if(!b) assert.ok(peak(out[2])>.01)
  }
  assert.equal(peak(out[2]),0)
  mix.control({...state,pops:3,launch:true,slip:1})
  mix.process(out)
  assert.ok(peak(out[2])>0 && peak(out[3])>0)
  mix.control({running:false})
  for(let b=0;b<200;b++) mix.process(out)
  assert.ok(!mix.active)
  out.forEach(ch=>assert.equal(peak(ch),0))
  mix.control({...state,pops:8})
  mix.process(out)
  assert.equal(peak(out[2]),0)
})

test('seven separate worklet gain paths, stock EQ, perspective, suspension and transparent headroom',async t=>{
  const connections=[], param=()=>({value:1,setTargetAtTime(v){this.value=v}})
  const node=()=>({connect(target,i=0){connections.push([this,target,i])}})
  let worklet,safety
  const filters=[],packets=[]
  class Context {
    currentTime=0
    destination=node()
    audioWorklet={async addModule(){}}
    state='suspended'
    async resume(){this.state='running'}
    async suspend(){this.state='suspended'}
    createDelay(){return {...node(),delayTime:param()}}
    createGain(){return {...node(),gain:param()}}
    createWaveShaper(){return safety=node()}
    createBiquadFilter(){
      const f={...node(),gain:param(),Q:param(),frequency:param()}
      f.gain.value=0
      filters.push(f)
      return f
    }
  }
  globalThis.window={AudioContext:Context,setTimeout,clearTimeout}
  globalThis.AudioWorkletNode=class {
    constructor(ctx,name,options) {
      assert.deepEqual(options.outputChannelCount,[2,2,2,2,2,2,2])
      return worklet={...node(),ctx,port:{postMessage(data){if(!data.samples)packets.push(data)}}}
    }
  }
  t.after(()=>{delete globalThis.window; delete globalThis.AudioWorkletNode})
  t.mock.method(globalThis,'fetch',async()=>new Response(bank))
  const audio=new MotorAudio()
  audio.setTrack('bov',.4)
  await audio.start()
  const routes=connections.filter(([from])=>from===worklet)
  assert.deepEqual(routes.map(([,to,i])=>[i,to.gain.value]),[[0,1],[1,.4],[2,1],[3,1],[4,1],[5,1],[6,1]])
  assert.equal(new Set(routes.map(([,to])=>to)).size,7)
  audio.setTrack('pops',0)
  audio.setTrack('tires',.2)
  audio.setTrack('ambiance',.7)
  assert.deepEqual(routes.map(([,to])=>to.gain.value),[1,.4,0,.2,1,.7,1])
  const target=node=>connections.find(([from])=>from===node)[1]
  const [filter,colour]=filters
  assert.equal(target(filter),colour)
  const mic=target(colour),bus=target(mic)
  assert.equal(colour.gain.value,0)
  assert.equal(mic.gain.value,1)
  assert.deepEqual(routes.map(([,to])=>target(to)),[filter,bus,bus,bus,bus,bus,bus])
  assert.equal(target(bus),safety)
  assert.equal(filter.gain.value,0)
  audio.update({...trace(4,'na',8),pipe:2})
  assert.ok(filter.gain.value>0 && filter.gain.value<=3)
  audio.update(trace(4,'na',8))
  assert.equal(filter.gain.value,0)
  const before=packets.length
  await audio.pause()
  assert.equal(worklet.ctx.state,'suspended')
  await audio.resume()
  assert.equal(worklet.ctx.state,'running')
  assert.equal(packets.length,before,'suspension must not send ignition or shutdown messages')
  const curve=safety.curve
  for(let i=0;i<curve.length;i++) {
    const x=(2*i/(curve.length-1)-1)/bus.gain.value
    if(Math.abs(x)<=.89) assert.equal(curve[i],x)
    assert.ok(Math.abs(curve[i])<.981)
    if(i) assert.ok(curve[i]>=curve[i-1])
  }
  audio.stop()
})
