type MotorState = {
  running: boolean
  rpm: number
  throttle: number
  boost: number
  spool: number
  cylinders: number
  induction: string
  exhaust: number
  load: number
}
type Message = MotorState | {running: false} | {samples: Float32Array}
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
async function scheduler(ctx: AudioContext, output: GainNode): Promise<Send> {
  // Keep the URL absolute so Vite serves the public worklet source unchanged.
  const url = new URL('/audio/motor.js', document.baseURI).href
  const { EngineVoice } = await import(/* @vite-ignore */ url)
  const voice = new EngineVoice(ctx.sampleRate)
  let timer: number | undefined, next = 0
  function fill() {
    next = Math.max(ctx.currentTime + .003, next)
    while (next < ctx.currentTime + .066 && (voice.running || voice.gain > .0001)) {
      const buffer = ctx.createBuffer(2,1024,ctx.sampleRate)
      const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
      for (let i=0; i<1024; i+=128)
        voice.process(left.subarray(i,i+128),right.subarray(i,i+128))
      const node = ctx.createBufferSource()
      node.buffer = buffer
      node.connect(output)
      node.start(next)
      next += buffer.duration
    }
    timer = voice.running || voice.gain > .0001 ? window.setTimeout(fill, 16) : undefined
  }
  return data => {
    voice.control(data)
    if (timer === undefined && voice.running) fill()
  }
}

async function createVoice(ctx: AudioContext, output: GainNode): Promise<Send> {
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
        numberOfInputs: 0, outputChannelCount: [2]
      })
      node.connect(output)
      return data => node.port.postMessage(data)
    } catch (error) {
      console.info('Using scheduled motor audio', error)
    } finally {
      window.clearTimeout(timer)
    }
  }
  return scheduler(ctx, output)
}

export class MotorAudio {
  private ctx?: AudioContext
  private output?: GainNode
  private ready?: Promise<void>
  private send?: Send
  private latest?: MotorState
  private active = false
  private volume = .5

  private async setup(ctx: AudioContext) {
    const output = this.output = ctx.createGain()
    output.gain.value = this.volume
    output.connect(ctx.destination)
    // The procedural voice is playable immediately, even if the clips fail.
    const bank = readBank().catch(() => undefined)
    this.send = await createVoice(ctx, output)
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
    if (this.active && this.latest) this.send?.(this.latest)
  }

  setVolume(v: number) {
    this.volume = Math.max(0,Math.min(1,v))
    if (this.output && this.ctx)
      this.output.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.012)
  }

  update(state: MotorState) {
    this.latest = state
    if (this.active) this.send?.(state)
  }

  stop() {
    this.active = false
    this.latest = undefined
    this.send?.({running:false})
  }
}
