// Supplemental, fully synthetic layers. The crank renderer is only read here.
// The two resonators follow its existing firing harmonics so a second oscillator
// cannot drift out of phase with the original exhaust or change its voicing.
const TAU = Math.PI * 2
const unit = x => Math.max(0, Math.min(1, x))
// Body / intake formants (Hz), parallel send levels, block ringing (Hz).
// Indexed by factory model IDs (0..15) and project layout voices (16..26).
const voices = [
  [231, 1430, .125, .31, 6630], // 0: F20C
  [167,  780, .165, .16, 6800], // 1: 2JZ-GTE
  [106,  590, .225, .17, 6080], // 2: GT
  [190, 1140, .175, .23, 6490], // 3: F22C1
  [211, 1010, .135, .26, 6760], // 4: 2JZ-GE
  [144,  933, .195, .29, 6250], // 5: Mach 1
  [182, 1190, .165, .25, 6780], // 6: RB26DETT
  [276, 1560, .145, .30, 7150], // 7: 13B-REW
  [118,  720, .235, .19, 6190], // 8: EJ257
  [174, 1280, .175, .28, 6820], // 9: RB26DETT V-Spec II
  [292, 1680, .155, .33, 7220], // 10: 13B-REW Spirit R
  [134,  810, .210, .22, 6460], // 11: EJ205
  [248, 1520, .170, .31, 6950], // 12: Formula MP-88T 1.5L V6T
  [335, 2240, .140, .38, 7480], // 13: Formula SF-04 3.0L V10
  [310, 2060, .155, .36, 7360], // 14: Formula RB-12K 2.4L V8 KERS
  [262, 1680, .165, .32, 7120], // 15: Formula W-24E 1.6L V6T ERS
  [198, 1180, .160, .25, 6720], // 16: project I3
  [212, 1290, .150, .27, 6580], // 17: project I4
  [176,  980, .160, .23, 6760], // 18: project I6
  [156, 1060, .180, .25, 6520], // 19: project V6
  [114,  680, .220, .20, 6140], // 20: project V8
  [164, 1360, .170, .29, 6880], // 21: project V10
  [188, 1520, .150, .32, 7040], // 22: project V12
  [124,  760, .230, .20, 6280], // 23: project H4
  [148, 1120, .190, .27, 6640], // 24: project H6
  [282, 1610, .150, .31, 7180], // 25: project 2R
  [308, 1760, .160, .34, 7320]  // 26: project 3R
]

class Formant {
  tune(rate, hz, q) {
    const w = TAU*Math.min(.44,hz/rate), a = Math.sin(w)/(2*q)
    this.a = a/(1+a)
    this.b = 2*Math.cos(w)/(1+a)
    this.c = (a-1)/(1+a)
    this.x1 = this.x2 = this.y1 = this.y2 = 0
  }
  sample(x) {
    const y = this.a*(x-this.x2) + this.b*this.y1 + this.c*this.y2
    this.x2 = this.x1; this.x1 = x
    this.y2 = this.y1; this.y1 = y
    return y
  }
}

export class MotorDetails {
  constructor(rate) {
    this.rate = rate
    this.dt = 1/rate
    this.angle = TAU/rate
    this.enabled = this.stalled = false
    this.starter = this.halt = 0
    this.body = new Formant()
    this.intake = new Formant()
    const pole = hz => 1-Math.exp(-this.angle*hz)
    this.vent = pole(860)
    this.rasp = pole(4750)
    this.mid = pole(1580)
    this.low = pole(560)
    this.gateSpeed = 1-Math.exp(-this.dt/.022)
    this.flutterFall = Math.exp(-this.dt/.226)
    this.pingFall = Math.exp(-this.dt/.00145)
    this.tickFall = Math.exp(-this.dt/.0023)
    this.reset()
  }

  reset() {
    this.fire = this.index = this.gearPhase = this.ersPhase = this.cut = 0
    this.ping = this.pingAngle = this.tick = this.tickAngle = 0
    this.slow = this.fast = this.jet = this.gate = 0
    this.returnL = this.returnR = 0
    this.surge = this.chirp = this.beat = 0
    this.spin = this.compress = this.starter = this.halt = 0
    this.seed = 4197
    this.airSeed = 883
  }

  control(state, wasRunning) {
    if (!state.running) {
      if (wasRunning && this.enabled) {
        this.starter = 0
        this.surge = this.gate = 0
        this.stalled = !!state.stalled
        this.halt = this.stalled ? .19 : 0
        this.spin = this.compress = 0
      }
      return
    }
    const layout=['I3','I4','I6','V6','V8','V10','V12','H4','H6','2R','3R'].indexOf(state.layout)
    const voice = voices[state.model] ?? (layout>=0 ? voices[16+layout] : undefined)
    if (state.detail === false || !voice) {
      this.enabled = this.stalled = false
      this.halt = 0
      return
    }
    this.cold = unit((65-(state.temp ?? 85))/40)
    if (!wasRunning || !this.enabled || voice !== this.voice) {
      this.reset()
      this.voice = voice
      this.body.tune(this.rate,voice[0],2.4)
      this.intake.tune(this.rate,voice[1],2.05)
      this.pingStep = this.angle*Math.min(voice[4],this.rate*.4)
      // Play the starter once at actual cranking speed. A late worklet load
      // during acceleration or a second packet must never replay ignition.
      if (!wasRunning && state.rpm < 1700 && state.throttle < .22 &&
          (this.cold > .05 || this.stalled)) {
        this.startLength = .13+.24*this.cold
        this.starter = this.startLength
      }
      this.stalled = false
    }
    this.enabled = true
    this.state = state
  }

  // Starter teeth tracking a slowly accelerating flywheel, with compression
  // dips, a solenoid click and a brief low-frequency catch. A stall substitutes
  // two falling, irregular knocks. Both paths drain on the audio clock.
  transient(noise) {
    const halt = this.halt > 0
    const left = halt ? this.halt : this.starter
    const length = halt ? .19 : this.startLength
    const t = length-left, p = t/length
    const speed = halt ? 1-p : .42+.58*p
    this.compress += this.angle*(7+8*speed)
    const pressure = .5+.5*Math.sin(this.compress)
    this.spin += this.angle*(halt ? 37+139*speed : (315+365*speed)*(1-.19*pressure))
    if (halt) {
      this.halt = Math.max(0,left-this.dt)
      return speed*pressure*(.13*Math.sin(this.spin)+noise*.048)
    }
    this.starter = Math.max(0,left-this.dt)
    const click = .089*unit(1-t/.015)*noise
    const mesh = .038*Math.sin(this.spin)+.022*Math.sin(2.02*this.spin)+.026*noise
    const catchPulse = unit(1-Math.abs(left-.045)/.045)
    return click + mesh*(.36+.64*pressure)*unit(t/.02)*unit(left/.1) +
      catchPulse*(.106*Math.sin(t*TAU*103)+noise*.029)
  }

  engine(left, right, motor) {
    const s = this.state, n = s.cylinders, rpm = motor.rpm
    const fireStep = rpm*n/120*this.dt
    const load = motor.load, idle = unit((1900-rpm)/850)
    const fault = (s.wear ?? 0) >= .3 ? unit(s.wear+.18) : 0
    const knock = unit(s.knock ?? 0)
    const cam = n===4 ? unit((rpm-5600)/850) : 0
    const pipe = s.pipe ?? 0
    const resonance = this.voice[2] + .07*idle*this.cold + (pipe===1 ? .085 : 0)
    const throat = this.voice[3]*(.21+.79*load+.32*cam) + (pipe===2 ? .12 : 0)
    const type = s.induction
    const ratio = type==='centrifugal' ? 19.6 : type==='screw' ? 13.8 :
      type==='roots' || type==='twincharge' ? 10.7 : 0
    const gearStep = this.angle*Math.min(this.rate*.19,
      rpm/60*ratio*(s.engineering?.pulley??1)*(1.12-.24*unit(s.size ?? .5)))
    const crossover = type==='twincharge' ? unit((4900-rpm)/2200) : 1
    const whine = crossover*motor.bypass*(.01+.034*unit(rpm/6500))
    const ers = Math.min(1,Math.abs(s.ers ?? 0)/120)
    const ersStep = ers>0 ? this.angle*Math.min(this.rate*.22,680+rpm*.15) : 0
    const ersLevel = ers*(.012+.022*unit(rpm/12000))
    const gain = motor.gain
    for (let i=0;i<left.length;i++) {
      this.seed = (Math.imul(this.seed,1664525)+1013904223)>>>0
      const noise = this.seed/2147483648-1
      const dry = .5*(left[i]+right[i])
      let color = this.body.sample(dry)*resonance + this.intake.sample(dry)*throat
      this.fire += fireStep
      if (this.fire>=1) {
        this.fire--
        this.index = (this.index+1)%n
        // One noisy tappet per cycle on a worn head. Detonation affects
        // individual combustions under load, independently of valve wear.
        this.tick = (.008+.024*idle*this.cold)*(1+.2*noise) +
          (this.index===0 ? .175*fault : 0)
        this.tickAngle = 0
        if (knock && noise<knock*1.6-.63) {
          this.ping = .135*knock*(.55+.45*load)
          this.pingAngle = 0
        }
      }
      let mechanical = 0
      if (this.tick>.0001) {
        this.tickAngle += this.angle*(1590+noise*115)
        mechanical += this.tick*(Math.sin(this.tickAngle)*.65+.55*noise)
        this.tick *= this.tickFall
      }
      if (this.ping>.0001) {
        this.pingAngle += this.pingStep*(1+.018*noise)
        mechanical += this.ping*(Math.sin(this.pingAngle)+.45*noise)
        this.ping *= this.pingFall
      }
      if (gearStep>0 && whine>0) {
        this.gearPhase += gearStep*(1+noise*.004)
        if (this.gearPhase>TAU) this.gearPhase-=TAU
        mechanical += whine*(Math.sin(this.gearPhase)+.36*Math.sin(2*this.gearPhase))
      }
      if (ersStep>0) {
        this.ersPhase += ersStep
        if (this.ersPhase>TAU) this.ersPhase-=TAU
        mechanical += ersLevel*(Math.sin(this.ersPhase)+.25*Math.sin(2*this.ersPhase))
      }
      color += mechanical*gain
      if (this.starter>0 || this.halt>0) color += this.transient(noise)
      // Preserve the existing dry stereo output, taper just the parallel
      // contribution on loud pulses to leave room for the other three buses.
      color *= 1-.93*dry*dry
      left[i] += color
      right[i] += color*.95
      if (this.cut>0) {
        // The ECU interrupts ignition for 36 ms while charge stays high.
        // Let the pipe ring through the dip and feather the edges over 4 ms.
        const firing = 1-.35*unit(Math.min(this.cut,.036-this.cut)/.004)
        left[i] *= firing
        right[i] *= firing
        this.cut -= this.dt
      }
    }
  }

  air(left, right, motor, released) {
    const s = this.state, type = s.induction
    if (type==='na' || type==='roots' || type==='screw') return
    const mode = s.bov ?? 'open'
    if (released && mode==='flutter') {
      this.surge = motor.lift
      this.beat = this.chirp = 0
    }
    // A belt-driven centrifugal compressor has a bypass valve but no
    // exhaust wastegate. Relief flow follows proximity to the boost target.
    const target = Math.max(.1,s.boostTarget ?? .8)
    const gate = motor.running && type!=='centrifugal' && !s.limiting ?
      unit((motor.pressure/target-.79)/.19)*motor.throttle*motor.spool : 0
    const size = unit(s.size ?? .5)
    const gain = motor.gain
    for (let i=0;i<left.length;i++) {
      this.airSeed = (Math.imul(this.airSeed,1664525)+1013904223)>>>0
      const noise = this.airSeed/2147483648-1
      this.slow += (noise-this.slow)*this.low
      this.fast += (noise-this.fast)*this.rasp
      this.jet += (noise-this.jet)*this.mid
      this.gate += (gate-this.gate)*this.gateSpeed
      let air = this.gate*((this.fast-this.slow)*.065 + (noise-this.jet)*.018)
      if (mode==='recirc') {
        this.returnL += this.vent*(left[i]-this.returnL)
        this.returnR += this.vent*(right[i]-this.returnR)
        left[i] = this.returnL*.48+left[i]*.09
        right[i] = this.returnR*.48+right[i]*.09
      } else if (mode==='flutter') {
        let pulse = 0
        if (this.surge>.015) {
          this.beat += this.dt*(6+14*this.surge)*(1.19-.38*size)
          if (this.beat>=1) this.beat--
          pulse = unit(1-Math.abs(this.beat-.24)*3.5)
          this.chirp += this.angle*(780+1580*this.surge+570*pulse)*(1.18-.36*size)
          air += this.surge*pulse*(.36*(this.fast-this.slow)+.088*Math.sin(this.chirp))
          this.surge *= this.flutterFall
        }
        left[i] *= .09+pulse*.48
        right[i] *= .09+pulse*.48
      }
      left[i] += air*gain*.91
      right[i] += air*gain
    }
  }
}
