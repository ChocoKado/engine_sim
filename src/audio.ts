import {HybridSound} from './hybridSound.ts'
import type {Engineering} from './engineering'
const tracks = ['engine','bov','pops','tires','transmission','ambiance','motorsport'] as const
const positions={outside:'車外側面',driver:'駕駛座',bay:'引擎室',tail:'排氣尾端',tunnel:'隧道'}
type Position=keyof typeof positions
export type Track = typeof tracks[number]
export type MotorState = {
  cabin?:boolean
  electricOnly?:boolean
  startBurst?:number
  running: boolean
  rpm: number
  throttle: number
  boost: number
  spool: number
  cylinders: number
  induction: string
  exhaust: number
  load: number
  pipe?: 0 | 1 | 2
  slip?: number
  lockup?: boolean
  pops?: number
  launch?: boolean
  model?: number
  layout?: string
  order?: number[]
  detail?: boolean
  temp?: number
  knock?: number
  wear?: number
  twoStep?: boolean
  antiLag?: boolean
  bov?: 'open' | 'recirc' | 'flutter'
  boostTarget?: number
  limiting?: boolean
  gear?: number
  size?: number
  ers?: number
  speed?:number
  distance?:number
  road?:boolean
  garage?:boolean
  faultLevel?:number
  tunnel?:boolean
  wet?:boolean
  cam?:number
  openWheel?:boolean
  engineering?:Engineering
  turboRpm?:number
  perspective?:Position
}
type Message = MotorState | {running: false; stalled?: boolean} | {samples: Float32Array}
type Send = (message: Message) => void

// This bank is packed by sample offset. Avoid decodeAudioData, which would
// resample it to the device rate and shift every loop boundary.
async function readBank() {
  const response = await fetch('/audio/motor-bank.wav')
  const data = await response.arrayBuffer()
  if (!response.ok || data.byteLength !== 44 + 171360*2)
    throw new Error('Invalid motor bank')
  const pcm = new Int16Array(data, 44)
  return Float32Array.from(pcm, v => v / 32768)
}

// Browsers without AudioWorklet, including HTTP over local Wi-Fi.
async function scheduler(ctx: AudioContext, tracks: GainNode[]): Promise<Send> {
  // Keep the URL absolute so Vite serves the public worklet source unchanged.
  const url = new URL('/audio/mixer.js', document.baseURI).href
  const { MotorMixer } = await import(/* @vite-ignore */ url)
  const voice = new MotorMixer(ctx.sampleRate)
  const block = tracks.map(() => [new Float32Array(128),new Float32Array(128)])
  let timer: number | undefined, next = 0
  function fill() {
    next = Math.max(ctx.currentTime + .003, next)
    while (next < ctx.currentTime + .066 && voice.active) {
      const buffers = tracks.map(() => ctx.createBuffer(2,1024,ctx.sampleRate))
      for (let i=0; i<1024; i+=128) {
        voice.process(block)
        for (let j=0; j<tracks.length; j++) {
          buffers[j].getChannelData(0).set(block[j][0],i)
          buffers[j].getChannelData(1).set(block[j][1],i)
        }
      }
      // Use exactly the same timestamp for all stems, including the BOV tap.
      buffers.forEach((buffer,j) => {
        const node = ctx.createBufferSource()
        node.buffer = buffer
        node.connect(tracks[j])
        node.start(next)
      })
      next += buffers[0].duration
    }
    timer = voice.active && ctx.state==='running' ? window.setTimeout(fill, 16) : undefined
  }
  ctx.addEventListener('statechange',()=>{
    if(ctx.state==='running'&&timer===undefined&&voice.active)fill()
  })
  return data => {
    voice.control(data)
    if (timer === undefined && voice.active) fill()
  }
}

async function createVoice(ctx: AudioContext, tracks: GainNode[]): Promise<Send> {
  if (ctx.audioWorklet) {
    let timer: number | undefined
    try {
      // Some embedded browsers expose AudioWorklet but never settle addModule.
      await Promise.race([
        ctx.audioWorklet.addModule('/audio/processor.js'),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error('Worklet timed out')), 650)
        })
      ])
      const node = new AudioWorkletNode(ctx, 'motor-voice', {
        numberOfInputs: 0, numberOfOutputs: tracks.length, outputChannelCount: tracks.map(()=>2)
      })
      tracks.forEach((track,index)=>node.connect(track,index))
      return data => node.port.postMessage(data)
    } catch (error) {
      console.info('Using scheduled motor audio', error)
    } finally {
      window.clearTimeout(timer)
    }
  }
  return scheduler(ctx, tracks)
}

// Leave six dB of summing headroom before the waveshaper. Its central section
// exactly undoes that attenuation, so stock engine samples never get compressed.
// Only combined peaks above .90 bend toward the .98 ceiling.
function masterBus(ctx: AudioContext, output: GainNode) {
  const bus = ctx.createGain()
  bus.gain.value = .5
  const limiter = ctx.createWaveShaper()
  const curve = new Float32Array(8193)
  for (let i=0; i<curve.length; ++i) {
    const x = i/2048-2
    curve[i] = Math.abs(x)<=.9 ? x :
      Math.sign(x)*(.9+.08*Math.tanh((Math.abs(x)-.9)/.08))
  }
  limiter.curve = curve
  bus.connect(limiter)
  limiter.connect(output)
  return bus
}

export class MotorAudio {
  private ctx?: AudioContext
  private output?: GainNode
  private ready?: Promise<void>
  private send?: Send
  private latest?: MotorState
  private active = false
  private volume = .5
  private levels: Record<Track,number> = {engine:1, bov:1, pops:1, tires:1,transmission:1,ambiance:1,motorsport:1}
  private stems: Partial<Record<Track,GainNode>> = {}
  private resonance?: BiquadFilterNode
  private perspective:Position='outside'
  private colour?:BiquadFilterNode
  private mic?:GainNode
  private pipe = 0
  private hybrid?:HybridSound
  private ev=false
  private unequal?:GainNode

  private async setup(ctx: AudioContext) {
    const output = this.output = ctx.createGain()
    output.gain.value = this.volume
    output.connect(ctx.destination)
    const bus = masterBus(ctx,output)
    const filter = this.resonance = ctx.createBiquadFilter()
    filter.type = 'peaking'
    filter.frequency.value = 176
    filter.Q.value = 1.15
    // Zero dB gives a unity transfer function for the stock pipe.
    filter.gain.value = this.pipe * 1.25
    const colour=this.colour=ctx.createBiquadFilter()
    colour.type='highshelf'
    colour.frequency.value=1150
    const mic=this.mic=ctx.createGain()
    filter.connect(colour)
    colour.connect(mic)
    mic.connect(bus)
    const channels = tracks.map(track => {
      const node = this.stems[track] = ctx.createGain()
      node.gain.value = this.levels[track]
      node.connect(track==='engine' ? filter : bus)
      return node
    })
    // Unequal bank lengths colour the parallel exhaust send. The dry path is unchanged.
    const delay=ctx.createDelay(.02),gain=this.unequal=ctx.createGain()
    delay.delayTime.value=.0026
    gain.gain.value=0
    mic.connect(delay);delay.connect(gain);gain.connect(this.stems.motorsport!)
    // The procedural voice is playable immediately, even if the clips fail.
    const bank = readBank().catch(() => undefined)
    this.send = await createVoice(ctx, channels)
    void bank.then(samples => {
      if (samples) this.send?.({samples})
    })
  }

  async start() {
    const Audio = window.AudioContext ||
      (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext
    if (!Audio) throw new Error('Web Audio unavailable')
    const ctx = this.ctx ??= new Audio({latencyHint: 'interactive'})
    // resume must run on the original pointer/key gesture, before any awaits.
    const resume = ctx.resume()
    this.active = true
    this.ready ??= this.setup(ctx).catch(error => {
      this.ready = undefined
      this.output?.disconnect()
      throw error
    })
    await Promise.all([resume, this.ready])
    if (this.active && this.latest) this.update(this.latest)
  }

  // Suspending this dedicated context freezes both the worklet clocks and
  // fallback buffers. Resuming never re-triggers the cranking transient.
  async pause(){
    if(this.ctx&&this.ctx.state!=='closed')await this.ctx.suspend()
  }
  async resume(){
    if(this.ctx&&this.ctx.state!=='closed')await this.ctx.resume()
  }

  perspectiveSettings(){
    return '<h3>聆聽位置</h3><div class="switch" id="micSetting">'+
      (Object.keys(positions) as Position[]).map(k=>
        `<button data-mic="${k}" aria-pressed="${k===this.perspective}">${positions[k]}</button>`).join('')+
      '</div><p>啟用細節音效後生效。經過隧道時會自動產生回音，也可固定隧道混響。</p>'
  }
  bindPerspective(){
    const buttons=document.querySelectorAll<HTMLButtonElement>('#micSetting [data-mic]')
    buttons.forEach(b=>b.onclick=()=>{
      this.perspective=b.dataset.mic as Position
      buttons.forEach(n=>n.setAttribute('aria-pressed',String(n===b)))
      if(this.latest)this.update(this.latest)
    })
  }

  setVolume(v: number) {
    this.volume = Math.max(0,Math.min(1,v))
    if (this.output && this.ctx)
      this.output.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.012)
  }

  setTrack(track: Track, value: number) {
    const v = this.levels[track] = Math.min(1,Math.max(0,value))
    if (this.ctx) this.stems[track]?.gain.setTargetAtTime(v,this.ctx.currentTime,.012)
  }

  update(state: MotorState) {
    const perspective=state.detail===false?'outside':state.cabin?'driver':this.perspective
    if(this.ctx&&perspective!==this.latest?.perspective){
      const high=perspective==='driver'?-9:perspective==='tail'?-3:perspective==='bay'?2:0
      this.colour?.gain.setTargetAtTime(high,this.ctx.currentTime,.025)
      this.mic?.gain.setTargetAtTime(perspective==='driver'?.77:perspective==='bay'?.88:1,this.ctx.currentTime,.025)
    }
    if(this.ctx&&this.send&&this.active){
      const ctx=this.ctx
      if(state.electricOnly!==undefined&&!this.hybrid)
        this.hybrid=new HybridSound(ctx,this.stems.transmission!,this.stems.motorsport!)
      this.hybrid?.update(!!state.electricOnly,state.startBurst??0,state.speed??0,state.load,state.detail!==false)
      if(this.ev!==!!state.electricOnly){
        this.ev=!!state.electricOnly
        if(this.ev)this.send({running:false})
      }
      const unequal=state.detail!==false&&state.engineering?.unequalHeader
      if(this.unequal)this.unequal.gain.setTargetAtTime(unequal?.32:0,ctx.currentTime,.018)
    }
    const pipe = state.pipe ?? 0
    if (pipe !== this.pipe) {
      this.pipe = pipe
      if (this.ctx) this.resonance?.gain.setTargetAtTime(pipe*1.25,this.ctx.currentTime,.03)
    }
    // Never ship the 2D maps through the worklet message port every frame.
    const e=state.engineering
    this.latest = {...state,perspective,engineering:e?{
      length:e.length,diameter:e.diameter,header:e.header,intake:e.intake,
      pulley:e.pulley,crossover:e.crossover,turbine:e.turbine,impeller:e.impeller,ar:e.ar,spring:e.spring,unequalHeader:e.unequalHeader,duration:e.duration
    }:undefined}
    if (this.active&&!state.electricOnly) this.send?.(this.latest)
  }

  stop(stalled = false) {
    this.hybrid?.stop();this.ev=false
    this.active = false
    this.latest = undefined
    this.send?.({running:false,stalled})
  }
}
