import { EngineVoice } from './motor.js'

const TAU = 2*Math.PI

// Four stereo outputs in order: engine, blow-off, afterfire, tyres.
// Auxiliary sounds have independent clocks and RNGs. Enabling them must
// never move a single firing pulse or change the engine's noise sequence.
export class MotorMixer {
  constructor(rate) {
    this.motor = new EngineVoice(rate)
    this.rate = rate
    this.popSeed = 47
    this.tireSeed = 811
    this.popCount = this.pending = this.gap = 0
    this.pop = this.popPhase = this.crack = this.muffle = 0
    this.slip = this.target = this.squeal = this.wobble = this.rub = 0
    this.lockup = this.launch = false
    this.popFall = Math.exp(-1/(rate*.037))
    this.crackFall = Math.exp(-1/(rate*.008))
    this.slew = 1-Math.exp(-1/(rate*.024))
    this.edge = 1-Math.exp(-TAU*3100/rate)
    this.body = 1-Math.exp(-TAU*520/rate)
  }
  get active() {
    return this.motor.running || this.motor.gain >= .0001 ||
      this.slip > .0001 || this.pop > .0001 || this.pending > 0
  }
  control(state) {
    const started = this.motor.running
    this.motor.control(state)
    if (state.samples) return
    if (!state.running) {
      this.target = this.pending = 0
      return
    }
    const count = state.pops ?? 0
    // A repeated telemetry packet is not a second ignition. A lower counter
    // means a fresh run. Do not replay a backlog after a suspended tab.
    if (started && count > this.popCount)
      this.pending = Math.min(3, this.pending + count-this.popCount)
    if (!started || count < this.popCount) this.pending = this.gap = 0
    this.popCount = count
    this.launch = !!state.launch
    this.lockup = !!state.lockup
    this.target = Math.min(1,Math.max(0,state.slip ?? 0))
  }
  process(outputs) {
    const [engine,bov,pops,tires] = outputs
    this.motor.process(engine[0],engine[1],bov[0],bov[1])
    this.afterfire(pops[0],pops[1])
    this.friction(tires[0],tires[1])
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
        this.gap = Math.round(this.rate*(this.launch ? .065 : .086))
        this.crack = this.pop = (this.launch ? .65 : .88)+.1*noise
        this.popPhase = 0
      }
      this.gap--
      // Short, muffled gas impulse over a falling pipe resonance.
      this.muffle += (noise-this.muffle)*this.edge
      this.popPhase += TAU*(94+109*this.pop)/this.rate
      const signal = .146*Math.sin(this.popPhase)*this.pop + .21*this.muffle*this.crack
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
