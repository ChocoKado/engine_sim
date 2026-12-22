// Shared DSP for the worklet and the main-thread buffer scheduler.
const TAU = 2 * Math.PI
const clamp = x => Math.max(0, Math.min(1, x))
const pulseStrengths = {
  3: [1.14, .89, .99],
  4: [1.13, .85, 1.03, .91],
  6: [1.04, .97, 1, 1.02, .91, .96],
  8: [.98, 1.07, .91, 1.02, 1, .97, 1.03, .94],
  10: [1.08, .92, 1.03, .95, 1.01, .94, 1.05, .91, .99, 1.04],
  12: [1.05, .95, 1.02, .96, 1.01, .94, 1.04, .93, .99, 1.03, .95, 1.01]
}
// For a cross-plane V8, one bank has a 90/180/270/180-degree rhythm.
const v8Banks = [1, -1, 1, -1, -1, 1, -1, 1]

function band(rate, freq, q) {
  const w = TAU * freq / rate, a = Math.sin(w) / (2 * q)
  const k = a/(1+a), b1 = 2*Math.cos(w)/(1+a), b2 = (a-1)/(1+a)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return x => {
    const y = k*(x-x2) + b1*y1 + b2*y2
    x2=x1; x1=x; y2=y1; y1=y
    return y
  }
}

// The mono 24 kHz WAV contains four seamless loops and a valve one-shot.
// Read directly in crank time. Keep the loop length independent of output rate.
class Layer {
  constructor(offset, length, baseHz) {
    this.start = this.pos = offset
    this.end = offset + length
    this.base = baseHz
    this.step = this.level = this.target = 0
  }
  tune(rate, hz, level) {
    this.step = (24000/rate) * hz/this.base
    this.target = level
  }
  tick(samples, smooth) {
    if (!samples) return 0
    this.level += (this.target-this.level)*smooth
    if (this.level < .00001) return 0
    const i = this.pos | 0
    const j = i+1 < this.end ? i+1 : this.start
    const value = samples[i]+(samples[j]-samples[i])*(this.pos-i)
    this.pos += this.step
    if (this.pos >= this.end) this.pos -= this.end-this.start
    return value*this.level
  }
}

export class EngineVoice {
  constructor(rate) {
    this.rate = rate
    this.seed = 93485
    this.running = false
    this.gain = this.load = this.spool = this.pressure = this.throttle = 0
    this.rpm = 850
    this.phase = this.fire = this.rotor = this.turbine = this.second = 0
    this.threshold = 1
    this.bypass = this.lift = this.hiss = this.open = this.heldPressure = 0
    this.slow = this.fast = this.tail = this.valve = this.crackle = this.bank = 0
    this.breath = this.swing = this.rumble = this.wind = this.shaped = this.fly = 0
    this.pipe = new Float32Array(Math.round(rate * .0106))
    this.room = new Float32Array(Math.round(rate * .031))
    this.ventRoom = new Float32Array(this.room.length)
    this.p = this.r = 0
    this.filters = [[108,1.7],[215,2.3],[380,2.15],[660,2.3],[1210,1.85],
      [312,2.1],[565,2.7],[990,1.8],[2200,1],[5900,1.4],[1650,.9],
      [4900,1.5],[870,1.75],[92,1.4],[183,1.6]]
      .map(([hz,q]) => band(rate, Math.min(hz, rate*.45), q))
    this.decay = [1.22,.19,4.25,.41,.94,.63,5,.077,.04,9.5,2.38,15,24]
      .map(ms => Math.exp(-1000/(ms*rate)))
    this.idle4 = new Layer(0,48000,29.5)
    this.idle8 = new Layer(48000,48000,34.5)
    this.mid = new Layer(96000,36000,172)
    this.top = new Layer(132000,24000,360)
    this.samples = null
    this.ventAt = Infinity
    this.ventLevel = 0
    this.armed = false
  }
  noise() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223) >>> 0
    return this.seed/2147483648-1
  }
  control(state) {
    if (state.samples) {
      this.samples = state.samples
      return
    }
    if (!state.running) {
      this.running = false
      return
    }
    if (!this.running) {
      this.rpm = state.rpm
      this.load = this.throttle = this.spool = this.pressure = this.bypass = 0
      this.heldPressure = this.lift = this.hiss = 0
      this.ventAt = Infinity
      this.armed = false
      this.running = true
    }
    this.state = state
  }
  process(left, right, bovLeft, bovRight) {
    if (bovLeft) {
      bovLeft.fill(0)
      bovRight.fill(0)
    }
    if (!this.running && this.gain < .0001) {
      left.fill(0)
      right.fill(0)
      return
    }
    const s = this.state, rate = this.rate, dt = left.length / rate
    const {cylinders: n, induction: type} = s
    const rotorDriven = type==='roots' || type==='screw' || type==='twincharge'
    const centrifugal = type==='centrifugal'
    const turbo = type!=='na' && (!rotorDriven || type==='twincharge') && !centrifugal
    const secondTurbo = type==='sequential' || type==='compound' || type==='twin'
    const smooth = 1-Math.exp(-dt/.023)
    this.rpm += (Math.max(350,s.rpm)-this.rpm)*smooth
    this.throttle += (clamp(s.throttle)-this.throttle)*smooth
    this.load += (clamp(s.load)-this.load)*smooth
    this.spool += (clamp(s.spool)-this.spool)*smooth
    this.pressure += (Math.max(0, s.boost)-this.pressure)*smooth
    this.open += (clamp(s.exhaust)-this.open)*smooth
    const rpm = this.rpm, speed = Math.min(1.3,rpm/7600), hz = rpm*n/120
    const pedal = this.throttle, load = .22*pedal+.78*this.load
    const boost = Math.min(1.3,this.pressure)
    const spool = centrifugal ? Math.min(1,speed) : this.spool
    const idle = clamp((1700-rpm)/640)
    this.bypass += (clamp((pedal-.09)/.9)-this.bypass)*(1-Math.exp(-dt/.044))
    // Catch a rapid throttle closure even if the physics already vented manifold pressure.
    this.heldPressure = Math.max(boost,this.heldPressure*Math.exp(-dt/.15))
    if (s.throttle>.42 && pedal>.42 && boost>.12) this.armed = true
    if ((turbo || centrifugal) && this.armed && this.heldPressure>.12 &&
        pedal>.22 && s.throttle<.35 && s.throttle<pedal-.21) {
      this.lift = Math.min(1, this.heldPressure) * (centrifugal ? .6 : 1)
      this.ventLevel = this.lift
      this.ventAt = this.samples ? 156000 : Infinity
      this.heldPressure = 0
      this.armed = false
    }
    this.lift *= Math.exp(-dt/.225)
    const force = (0.42+.58*load-.21*speed*(1-load))*(1.1-.32*speed)
      * Math.sqrt(4/n) * (.91+.23*this.open+.085*boost)
    const scCut = type==='twincharge' ? 1-clamp((rpm-2700)/2300) : 1
    const scLevel = rotorDriven ? (.005+this.bypass*.114)*(.25+speed)*scCut : 0
    const rotorStep = TAU*rpm/60*(type==='screw' ? 9.3 : 6.42)/rate
    const whistler = (type==='compound' ? 350 : 510) + (type==='twin' ? 2770 : 2290)*spool+380*speed*spool
    const secondBlend = type==='sequential' ? clamp((rpm-3200)/1300)*spool : spool
    const secondHz = type==='twin' ? 1.036*whistler : type==='compound'
      ? 620+2950*secondBlend : 480+1650*secondBlend
    const samples = this.samples
    // Calibrated at the firing frequencies of the source recordings. Cross-fade
    // between load bands to keep pitch shifts within a useful range.
    this.idle4.tune(rate,hz,n===4 ? idle*.31 : 0)
    this.idle8.tune(rate,hz,n===8 ? idle*.32 : 0)
    const midIn = clamp((hz-65)/58), highIn = clamp((hz-208)/85)
    const mic = (.1+.9*load)*(n===6 ? .93 : .5)
    this.mid.tune(rate,hz,midIn*(1-highIn)*mic)
    this.top.tune(rate,hz,highIn*mic)
    const d=this.decay, bp=this.filters, gainTarget=this.running ? 1-d[11] : 0
    const valveStep = (24000/rate)*(1.09-.13*this.ventLevel)
    const variation = pulseStrengths[n]
    const customOrder = Array.isArray(s.order) && s.order.length===n ? s.order : null
    const splitBanks = customOrder && typeof s.layout==='string' && /^[VH]/.test(s.layout)
    const overrun = (1-idle)*(1-load)
    // At the limiter the pedal stays open while cylinder charge falls. Soften
    // only new firing pulses, letting the pipe and compressor ring out.
    const cut = clamp((Math.min(pedal,s.throttle)-s.load-.23)*2)
    const pipeGain = .32+.16*this.open
    for (let i=0; i<left.length; i++) {
      const noise=this.noise(), air=this.noise()
      this.gain = gainTarget + this.gain*d[11]
      this.phase += hz/rate
      if (this.phase>=this.threshold) {
        this.phase -= this.threshold
        this.fire = (this.fire+1)%n
        const cyl = customOrder ? (customOrder[this.fire]-1)%n : this.fire
        const pulseGain = variation ? variation[cyl] : 1
        const amplitude = pulseGain*(1-.38*cut)*(1+this.noise()*(.11+.16*idle+.36*overrun))
        this.threshold=1+this.noise()*(.01+.046*idle+.013*(1-load))
        const bank = customOrder ? (splitBanks ? (cyl%2 ? -1 : 1) : 0) : (n===8 ? v8Banks[this.fire] : 0)
        const strength = amplitude*(1+bank*.39)
        this.bank += amplitude*bank
        this.slow += strength; this.fast += strength
        this.tail += strength; this.valve += strength
        this.crackle = .67+.33*this.noise()
      }
      this.slow*=d[0]; this.fast*=d[1]; this.tail*=d[2]; this.valve*=d[3]
      this.bank*=d[0]
      this.breath=this.breath*d[4]+noise*(1-d[4])
      this.swing=this.swing*d[5]+air*(1-d[5])
      this.rumble=this.rumble*d[10]+noise*(1-d[10])
      const blast=this.slow-this.fast, pulse=blast-.205*(this.tail-this.valve)
      // The exhaust has its own resonances. A tailpipe reflection reinforces
      // individual orders as the sweep passes through them.
      const source=(pulse+blast*(this.breath*2.25+noise*.19)*this.crackle+
        this.rumble*(.13+1.15*speed))*force
      this.fly=this.fly*d[7]+this.pipe[this.p]*(1-d[7])
      const pipeSound=source+this.fly*pipeGain
      this.pipe[this.p]=pipeSound
      this.p=(this.p+1)%this.pipe.length
      const body=bp[0](pipeSound)*1.86+bp[1](pipeSound)*1.44+bp[2](pipeSound)*1.44
      const rasp=bp[3](pipeSound)*1.24+bp[4](pipeSound)*1.02
      const rumble=(bp[13](this.bank)+bp[14](this.bank))*.42*force
      const exhaust=body*(turbo ? .83 : 1)+rasp*(.42+.56*load+.71*this.open)*
        (turbo ? .49 : 1)+pipeSound*(.1+.21*this.open)+rumble
      const gulp=pulse+blast*this.swing*2.4+air*(.044+speed*.047)
      const induction=(bp[5](gulp)*1.18+bp[6](gulp)*1.48+bp[7](gulp)*.89)*
        (.11+.89*load)*(.61+.44*speed)*(turbo ? .59 : rotorDriven ? .82 : 1)*Math.sqrt(4/n)
      this.shaped=d[8]*this.shaped+(1-d[8])*(exhaust+induction)
      this.wind=d[6]*this.wind+(1-d[6])*this.shaped
      const recorded = this.idle4.tick(samples,1-d[12])+this.idle8.tick(samples,1-d[12])+
        this.mid.tick(samples,1-d[12])+this.top.tick(samples,1-d[12])
      const engine=this.shaped-this.wind+this.rumble*(.18+speed*.43)+recorded
      const metal=bp[8](blast*noise)*(.055+.084*speed)
      const whoosh=bp[9](air), rush=bp[10](air), high=bp[11](noise), low=bp[12](noise)
      this.hiss=this.hiss*d[9]+(1-d[9])*this.lift
      let extra = 0, release = 0
      if (turbo || centrifugal) {
        this.turbine=(this.turbine+TAU*whistler*(1+this.breath*.07)/rate)%TAU
        let whir=(Math.sin(this.turbine)+.25*Math.sin(2*this.turbine))*(.022+.021*boost)*spool
        if (secondTurbo) {
          this.second=(this.second+TAU*secondHz*(1+this.swing*.04)/rate)%TAU
          whir=whir*(1-.24*secondBlend)+Math.sin(this.second)*secondBlend*.027
        }
        let vent = 0
        if (samples && this.ventAt < samples.length-1) {
          const k = this.ventAt|0
          vent=(samples[k]+(samples[k+1]-samples[k])*(this.ventAt-k))*this.ventLevel
          this.ventAt += valveStep
        }
        const hiss=((whoosh*.69+high*.49)*Math.sqrt(this.hiss)+low*1.05+rush*.83)*this.hiss
        extra=whir+(rush*.21+whoosh*.15)*(.58*boost+.42*spool)+hiss*(samples ? .32 : .71)+vent*.65
        release=hiss*(samples ? .32 : .71)+vent*.65
      }
      if (rotorDriven) {
        this.rotor=(this.rotor+rotorStep)%TAU
        const a=this.rotor
        extra+=scLevel*(Math.sin(a)*(type==='screw' ? .86 : .54)+Math.sin(2*a)*.9+
          Math.sin(3*a)*.42+Math.sin(4*a)*.21+rush*.48)*(1+this.swing*.76+.29*pulse)
      }
      const near=Math.tanh(1.54*engine)*.8+metal
      const reflection=this.room[this.r]
      this.room[this.r]=.24*(near+extra)+.32*reflection
      this.r=(this.r+1)%this.room.length
      left[i]=.89*this.gain*Math.tanh(near+extra*.91+reflection*.7+rumble*.16)
      right[i]=.89*this.gain*Math.tanh(near*.94+extra*1.13+reflection*.92-rumble*.16)
      // Optional stem tap AFTER the original stereo render. The difference
      // includes the valve's own room tail and the effect of the soft clip.
      // At unity gain the two stems sum back to the original v0.2 sample.
      if (bovLeft) {
        const j = this.r === 0 ? this.room.length-1 : this.r-1
        const tail = this.ventRoom[j]
        this.ventRoom[j] = .24*release+.32*tail
        if (release || tail) {
          const dry = extra-release, room = reflection-tail
          const fullL = left[i], fullR = right[i]
          left[i]=.89*this.gain*Math.tanh(near+dry*.91+room*.7+rumble*.16)
          right[i]=.89*this.gain*Math.tanh(near*.94+dry*1.13+room*.92-rumble*.16)
          bovLeft[i]=fullL-left[i]
          bovRight[i]=fullR-right[i]
        }
      }
    }
  }
}
