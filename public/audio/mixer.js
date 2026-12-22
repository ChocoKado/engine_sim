import { EngineVoice } from './motor.js'
import { MotorDetails } from './details.js'
import { DriveSounds } from './drive.js'

const TAU = 2*Math.PI

// First four stereo outputs: engine, blow-off, afterfire, tyres.
// New independent stems: transmission, surroundings, intake and exhaust.
// Auxiliary sounds have independent clocks and RNGs. Enabling them must
// never move a single firing pulse or change the engine's noise sequence.
export class MotorMixer {
  constructor(rate) {
    this.motor = new EngineVoice(rate)
    this.details = new MotorDetails(rate)
    this.drive = new DriveSounds(rate)
    this.rate = rate
    this.popSeed = 47
    this.tireSeed = 811
    this.popCount = this.pending = this.gap = 0
    this.pop = this.popPhase = this.crack = this.muffle = 0
    this.slip = this.target = this.squeal = this.wobble = this.rub = 0
    this.lockup = this.launch = false
    this.popFall = Math.exp(-1/(rate*.037))
    this.crackFall = Math.exp(-1/(rate*.008))
    this.popHz = 94
    this.thump = .146
    this.spark = .21
    this.slew = 1-Math.exp(-1/(rate*.024))
    this.edge = 1-Math.exp(-TAU*3100/rate)
    this.body = 1-Math.exp(-TAU*520/rate)
  }
  get active() {
    return this.motor.running || this.motor.gain >= .0001 || this.details.halt > 0 ||
      this.slip > .0001 || this.pop > .0001 || this.pending > 0
  }
  control(state) {
    const started = this.motor.running
    this.motor.control(state)
    if (state.samples) return
    this.details.control(state,started)
    this.drive.control(state)
    if (!state.running) {
      this.target = this.pending = 0
      return
    }
    const count = state.pops ?? 0
    // A repeated telemetry packet is not a second ignition. A lower counter
    // means a fresh run. Do not replay a backlog after a suspended tab.
    if (started && count > this.popCount) {
      this.pending = Math.min(3, this.pending + count-this.popCount)
      // Latch the reason for the pulse, even if the next telemetry packet
      // lands before the audio callback consumes it.
      this.event = this.details.enabled ? state : null
      if (this.event?.twoStep) this.details.cut = .036
    }
    if (!started || count < this.popCount) this.pending = this.gap = 0
    this.popCount = count
    this.launch = !!state.launch
    this.lockup = !!state.lockup
    this.target = Math.min(1,Math.max(0,state.slip ?? 0))
  }
  process(outputs) {
    const [engine,bov,pops,tires] = outputs
    const armed = this.motor.armed
    this.motor.process(engine[0],engine[1],bov[0],bov[1])
    if (this.details.enabled && (this.motor.gain>=.0001 || this.details.halt>0)) {
      this.details.engine(engine[0],engine[1],this.motor)
      this.details.air(bov[0],bov[1],this.motor,armed && !this.motor.armed && this.motor.running)
    }
    this.afterfire(pops[0],pops[1])
    this.friction(tires[0],tires[1])
    if(outputs.length>=7)this.drive.process(outputs)
  }
  afterfire(left,right) {
    if (!this.pending && this.pop < .0001) {
      this.gap = Math.max(0,this.gap-left.length)
      left.fill(0); right.fill(0)
      return
    }
    for (let i=0;i<left.length;i++) {
      this.popSeed=(Math.imul(this.popSeed,1664525)+1013904223)>>>0
      const noise=this.popSeed/2147483648-1
      if (this.pending && this.gap<=0) {
        this.pending--
        const event = this.event
        const pipe = event?.pipe ?? 0
        const twoStep = event?.twoStep
        const launch = event?.launch ?? this.launch
        const antiLag = event?.antiLag
        this.gap = Math.round(this.rate*(launch ? .065 : .086))
        this.crack = this.pop = (twoStep ? .74 : antiLag ? .83 : launch ? .65 : .88)+.1*noise
        this.popHz = (pipe===1 ? 76 : pipe===2 ? 113 : 94) + (antiLag ? 42 : twoStep ? 12 : 0)
        this.thump = twoStep ? .195 : antiLag ? .129 : pipe===2 ? .17 : .146
        this.spark = (pipe===1 ? .15 : pipe===2 ? .27 : .21) + (antiLag ? .09 : 0)
        this.popFall = Math.exp(-1/(this.rate*(twoStep ? .028 : antiLag ? .017 : pipe===1 ? .045 : .037)))
        this.crackFall = Math.exp(-1/(this.rate*(antiLag ? .014 : .008)))
        this.popPhase = 0
      }
      this.gap--
      // Short, muffled gas impulse over a falling pipe resonance.
      this.muffle += (noise-this.muffle)*this.edge
      this.popPhase += TAU*(this.popHz+109*this.pop)/this.rate
      const signal = this.thump*Math.sin(this.popPhase)*this.pop + this.spark*this.muffle*this.crack
      left[i]=signal
      right[i]=signal*.93
      this.pop*=this.popFall
      this.crack*=this.crackFall
    }
  }
  friction(left,right) {
    if (this.target===0 && this.slip < .0001) {
      left.fill(0); right.fill(0)
      return
    }
    for (let i=0;i<left.length;i++) {
      this.tireSeed=(Math.imul(this.tireSeed,22695477)+1)>>>0
      const noise=this.tireSeed/2147483648-1
      this.slip += (this.target-this.slip)*this.slew
      this.rub += (noise-this.rub)*this.body
      this.wobble += (noise-this.wobble)*this.edge
      // Rubber scrubbing starts broadband. A narrow squeal emerges only
      // at larger slip ratios, lower in pitch with the wheel locked.
      const hz=(this.lockup ? 575 : 760)+375*this.slip+240*this.rub
      this.squeal=(this.squeal+TAU*hz/this.rate)%TAU
      const grit = (this.wobble-this.rub)*.115
      const tone = (.032*Math.sin(this.squeal)+.012*Math.sin(2*this.squeal))*this.slip
      left[i]=this.slip*(grit+tone*.87)
      right[i]=this.slip*(grit*.89+tone)
    }
  }
}
