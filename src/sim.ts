/** Four-stroke, single-zone model for the mobile game. SI internally, engine
 * capacities in mm, display pressures in bar and road speed in km/h. The flow
 * maps, combustion efficiency and wear thresholds are game calibrations. */
export type Induction = 'na' | 'turbo' | 'twin' | 'sequential' | 'roots' | 'screw'
  | 'centrifugal' | 'compound' | 'twincharge'
export type Setup = {
  bore: number; stroke: number; compression: number; boost: number
  exhaust: number; cam: number; fuel: number; timing: number; size: number
  induction: Induction; damage: boolean
}
export type Mode = 'free' | 'dyno' | 'road'
type Car = {
  name: string; code: string; cylinders: number; redline: number; mass: number; stock: Setup
  gears: number[]; final: number; radius: number; cdA: number; idle: number
  order: number[]; ve: [number, number][]; inertia: number
}

const standard = {boost: 0.8, exhaust: 0.4, cam: 0.5, fuel: 1, timing: 0, size: 0.5, damage: false}
// US-spec reference dimensions and manual-gearbox ratios. Each breathing map
// consists of [rpm, effective volumetric efficiency] calibration points.
export const cars: Car[] = [
  {
    name: 'Honda S2000', code: 'F20C', cylinders: 4, redline: 9000, mass: 1274,
    stock: {...standard, bore: 87, stroke: 84, compression: 11, induction: 'na'},
    gears: [3.133, 2.045, 1.481, 1.161, 0.971, 0.811], final: 1.16 * 4.1, radius: 0.307,
    cdA: 0.65, idle: 860, inertia: 0.22, order: [1, 3, 4, 2],
    ve: [[0,.60],[1000,.74],[2000,.81],[3000,.84],[4000,.87],[5000,.85],
      [5800,.86],[6200,.92],[7000,.965],[7500,.985],[8300,.992],[9000,.86]],
  },
  {
    name: 'Toyota Supra', code: '2JZ-GTE', cylinders: 6, redline: 6800, mass: 1563,
    stock: {...standard, bore: 86, stroke: 86, compression: 8.5, induction: 'sequential'},
    gears: [3.827, 2.36, 1.685, 1.312, 1, 0.793], final: 3.133, radius: 0.319,
    cdA: 0.63, idle: 790, inertia: 0.32, order: [1, 5, 3, 6, 2, 4],
    ve: [[0,.61],[1000,.68],[2000,.735],[3000,.76],[4000,.827],
      [5000,.82],[5600,.808],[6000,.75],[6800,.63]],
  },
  {
    name: 'Ford Mustang GT', code: 'Coyote 5.0', cylinders: 8, redline: 7500, mass: 1681,
    stock: {...standard, bore: 93, stroke: 92.7, compression: 12, induction: 'na'},
    gears: [3.24, 2.1, 1.42, 1, 0.81, 0.62], final: 3.55, radius: 0.339,
    cdA: 0.77, idle: 720, inertia: 0.45, order: [1, 5, 4, 8, 6, 3, 7, 2],
    ve: [[0,.60],[1000,.79],[2000,.89],[3000,.95],[4000,.99],[4600,1.012],
      [5000,1.008],[6000,.955],[7000,.875],[7500,.795]],
  },
]

const cycle = 4 * Math.PI
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const approach = (x: number, target: number, dt: number, tau: number) =>
  x + (target - x) * (1 - Math.exp(-dt / tau))
const atm = 101325
const gamma = 1.32
const points = 120 // six crank degrees per pressure integration step

export class Simulation {
  car: Car
  setup: Setup
  rpm: number
  boost = 0
  spool = 0
  load = 0
  torque = 0
  hp = 0
  temp = 85
  wear = 0
  speed = 0
  gear = 1
  distance = 0
  elapsed = 0
  t100 = 0
  t200 = 0
  t400 = 0
  crank = 0
  throttle = 0
  brake = 0
  running = true
  // Values by cylinder number. Zero phase denotes TDC before the intake stroke.
  phase: Float64Array
  pressure: Float64Array
  cylinderTemp: Float64Array
  private gas: Float64Array
  private burn: Float64Array
  private work: Float64Array
  private lastWork: Float64Array
  private volume = new Float64Array(points)
  private adiabatic = new Float64Array(points)
  private release = new Float64Array(points)
  private swept = 0
  private geometry = ''
  private cursor = 0
  private shift = 0
  private quick = false
  private blip = 0
  private age = 0
  private limiter = false
  private driven = 0
  private turbine = 0
  private secondary = 0
  private inductionType: Induction

  constructor(model: number, setup: Setup) {
    this.car = cars[model]
    this.setup = setup
    this.inductionType = setup.induction
    this.rpm = this.car.idle
    const n = this.car.cylinders
    this.phase = new Float64Array(n)
    this.pressure = new Float64Array(n).fill(1)
    this.cylinderTemp = new Float64Array(n).fill(310)
    this.gas = new Float64Array(n)
    this.burn = new Float64Array(n)
    this.work = new Float64Array(n)
    this.lastWork = new Float64Array(n)
    this.buildCycle()
    this.updatePhase()
  }

  // Slider crank geometry. Integrate heat release across the ignition interval
  // with a Wiebe burn fraction. A positive timing offset advances combustion.
  private buildCycle() {
    const s = this.setup
    const key = [s.bore, s.stroke, s.compression, s.timing].join('/')
    if (key === this.geometry) return
    this.geometry = key
    this.swept = Math.PI / 4 * s.bore ** 2 * s.stroke * 1e-9
    const clearance = 1 / (s.compression - 1)
    const rodRatio = 3.35
    let burned = 0
    for (let i = 0; i < points; i++) {
      const theta = i * cycle / points
      const piston = 1 - Math.cos(theta) + rodRatio - Math.sqrt(rodRatio ** 2 - Math.sin(theta) ** 2)
      this.volume[i] = this.swept * (clearance + piston / 2)
      if (i) this.adiabatic[i] = (this.volume[i - 1] / this.volume[i]) ** gamma
      const progress = clamp((i * 6 - 343 + s.timing) / 55)
      const fraction = 1 - Math.exp(-6.9 * progress ** 3)
      this.release[i] = fraction - burned
      burned = fraction
    }
    this.gas.fill(0)
    this.lastWork.fill(0)
  }

  private updatePhase() {
    const {order, cylinders} = this.car
    for (let i = 0; i < cylinders; ++i) {
      this.phase[order[i] - 1] = (this.crank + cycle - i * cycle / cylinders) % cycle
    }
  }

  private induction(dt: number, free: boolean) {
    const s = this.setup
    if (s.induction !== this.inductionType) {
      this.turbine = this.secondary = this.boost = 0
      this.inductionType = s.induction
    }
    const rpm = this.rpm
    const ratio = rpm / this.car.redline
    const demand = clamp((this.load - 0.09) / 0.85)
    // Exhaust flow drives the turbine. Parallel small turbos have lower inertia,
    // the sequential pair stages its second compressor at mid-range.
    const flow = (rpm - 650) / (1900 + 2250 * s.size) *
      (this.swept * this.car.cylinders / 0.003) ** 0.32
    const belt = clamp(0.57 + 0.5 * ratio + 0.22 * (s.size - 0.5))
    let target = 0, target2 = 0, lag = 0.21 + 0.46 * s.size, drive = 0, loss = 0
    const lag2 = s.induction === 'compound' ? lag * 1.25 : lag * 0.65
    switch (s.induction) {
      case 'turbo': target = flow; break
      case 'twin': target = flow * 1.24; lag *= 0.72; break
      case 'sequential':
        target = flow * 1.65
        target2 = (rpm - 2400) / 900
        lag *= 0.63
        break
      case 'compound': target = flow * 1.53; target2 = flow * 0.94; lag *= 0.64; break
      case 'roots': drive = belt; loss = 0.165; break
      case 'screw': drive = clamp(belt + 0.09); loss = 0.124; break
      case 'centrifugal': drive = clamp(ratio * (0.85 + 0.3 * s.size)) ** 2; loss = 0.13; break
      case 'twincharge': target = flow * 1.1; drive = belt * 0.8; loss = 0.14; break
    }
    const energy = Math.sqrt(demand) * (free ? 0.87 : 1)
    target = clamp(target) * energy
    target2 = clamp(target2) * energy
    this.turbine = approach(this.turbine, target, dt, target > this.turbine ? lag : 0.58 + 0.3 * s.size)
    this.secondary = approach(this.secondary, target2, dt, target2 > this.secondary ? lag2 : 0.71)
    let turbo = this.turbine ** 2
    if (s.induction === 'compound' && s.boost > 0) {
      // Series stages multiply pressure ratios, both sharing the boost limit.
      const stage = Math.sqrt(1 + s.boost) - 1
      turbo = ((1 + stage * turbo) * (1 + stage * this.secondary ** 2) - 1) / s.boost
    } else if (s.induction === 'sequential') {
      turbo += (this.secondary ** 2 - turbo) * clamp((rpm - 3300) / 700) * 0.5
    }
    drive *= 1 - turbo // bypass the belt at full turbo pressure on twincharged engines
    this.driven = drive * loss * demand * s.boost
    this.spool = drive > 0 ? Math.max(ratio, this.turbine) : this.turbine
    const taper = 1 - clamp((ratio - 0.7) * 2.5) * Math.max(0, 0.3 - 0.46 * s.size)
    const pressure = s.induction === 'na' ? 0 : s.boost * (drive + turbo * taper) * demand
    this.boost = approach(this.boost, pressure, dt, 0.049)
  }

  // Integrate each trapped charge independently through compression and
  // expansion. The pressure increment obeys dU = dQ - p dV. Keep each cylinder's
  // last complete work integral for a rolling two-revolution brake torque.
  private cylinders(dt: number, charge: number, intakeK: number, efficiency: number) {
    const {order, cylinders: n} = this.car
    const advance = this.rpm * dt / 120 * points
    const end = this.cursor + advance
    const bdc = this.volume[30]
    const trappedGas = charge * bdc / intakeK // m·R in J/K
    const fuelHeat = charge * this.swept / (287 * intakeK) / 14.7 * 43e6 * efficiency
    for (let angle = Math.floor(this.cursor) + 1; angle <= end; angle++) {
      for (let i = 0; i < n; i++) {
        const k = order[i] - 1
        const a = (angle + points - i * points / n) % points
        if (a <= 30) {
          this.pressure[k] = charge / 1e5
          this.cylinderTemp[k] = intakeK
          if (a === 30) {
            this.work[k] = 0
            this.gas[k] = trappedGas
            this.burn[k] = fuelHeat
          }
        } else if (a <= 90 && this.gas[k] > 0) {
          const p = this.pressure[k] * 1e5
          const q = this.burn[k] * this.release[a]
          const vol = this.volume[a]
          const next = p * this.adiabatic[a] + q * (gamma - 1) / vol
          this.work[k] += q + (p * this.volume[a - 1] - next * vol) / (gamma - 1)
          this.pressure[k] = next / 1e5
          this.cylinderTemp[k] = next * vol / this.gas[k]
          if (a === 90) this.lastWork[k] = this.work[k]
        } else {
          this.pressure[k] = 1.04 + 0.15 * this.boost
          this.cylinderTemp[k] = 600 + 350 * this.load
        }
      }
    }
    this.cursor = end % points
    this.crank = this.cursor * cycle / points
    let sum = 0
    for (let i = 0; i < n; ++i) sum += this.lastWork[i]
    return sum / cycle
  }

  get shifting() { return this.shift > 0 }

  private coupledRpm(gear: number) {
    const {gears, final, radius} = this.car
    return this.speed / 3.6 * gears[gear - 1] * final / radius * 30 / Math.PI
  }

  /** Request a single sequential gear change. Test the destination gear
   * against wheel speed, even while the launch clutch is slipping. */
  quickShift(direction: 1 | -1): 'ok' | 'limit' | 'busy' | 'overrev' {
    if (!this.running || this.shifting) return 'busy'
    const gear = this.gear + direction
    if (gear < 1 || gear > this.car.gears.length) return 'limit'
    const target = this.coupledRpm(gear)
    if (direction < 0 && target >= this.car.redline - 60) return 'overrev'
    this.gear = gear
    this.quick = true
    this.shift = direction > 0 ? 0.105 : 0.135
    this.blip = direction < 0 ? clamp((target - this.rpm) / 1800, 0, 0.88) : 0
    return 'ok'
  }

  private road(dt: number, pedal: number, manual: boolean) {
    const car = this.car
    const v = this.speed / 3.6
    const ratio = car.gears[this.gear - 1] * car.final
    const wheelRpm = this.coupledRpm(this.gear)
    // The automatic clutch permits a standing launch without stalling. While
    // shifting, aim at the new input shaft speed with the wheels disconnected.
    const launch = car.idle + pedal * (car.redline * 0.47 - car.idle) / this.gear
    const slipping = (manual || this.gear === 1) && !this.quick && wheelRpm < launch
    const target = slipping ? launch : Math.max(wheelRpm, car.idle)
    const tau = this.quick ? 0.024 : this.shifting ? 0.067 : manual && slipping ? 0.115 : 0.038
    this.rpm = approach(this.rpm, target, dt, tau)
    if (!manual && !this.shifting) {
      if (wheelRpm > car.redline * 0.975 && this.gear < car.gears.length) {
        this.gear++
        this.shift = 0.205
      } else if (wheelRpm < car.redline * 0.32 && this.gear > 1) {
        this.gear--
        this.shift = 0.15
      }
    }
    const mass = car.mass + 75
    const clutch = wheelRpm < car.idle ? clamp(wheelRpm / car.idle + 3 * pedal) : 1
    const drive = this.shifting || this.limiter ? 0 : this.torque * ratio * 0.895 * clutch / car.radius
    const grip = mass * 9.81 * 0.655
    const loss = 0.5 * 1.2 * car.cdA * v * v + mass * 9.81 * 0.013
    const braking = mass * 9.81 * (1.05 * this.brake + (this.limiter ? 0.085 : 0))
    const accel = (Math.min(drive, grip) - loss - braking) / (mass * 1.033)
    const next = Math.max(0, v + accel * dt)
    const dx = 0.5 * (v + next) * dt
    if (this.elapsed || dx > 0) {
      // Interpolate crossings so the clocks are insensitive to display FPS.
      if (!this.t100 && next >= 100 / 3.6) this.t100 = this.elapsed + dt * (100 / 3.6 - v) / (next - v)
      if (!this.t200 && next >= 200 / 3.6) this.t200 = this.elapsed + dt * (200 / 3.6 - v) / (next - v)
      if (!this.t400 && this.distance + dx >= 400) this.t400 = this.elapsed + dt * (400 - this.distance) / dx
      this.elapsed += dt
      this.distance += dx
    }
    this.speed = next * 3.6
  }

  private tick(dt: number, pedal: number, mode: Mode, manual: boolean) {
    const s = this.setup, car = this.car
    this.age += dt
    this.shift = Math.max(0, this.shift - dt)
    if (!this.shifting) this.quick = false
    // In a fixed gear the wheels can reach redline before the smoothed tach.
    const limitRpm = mode === 'road' ? this.coupledRpm(this.gear) : this.rpm
    if (limitRpm >= car.redline) this.limiter = true
    if (limitRpm <= car.redline - (mode === 'road' ? 90 : 240)) this.limiter = false
    this.throttle = this.shifting ? (this.quick && this.shift > 0.045 ? this.blip : 0) : pedal
    const open = this.limiter ? 0 : this.throttle
    this.load = approach(this.load, open, dt, 0.032)
    this.induction(dt, mode === 'free')
    const rev = this.rpm / car.redline
    let i = 1
    while (i < car.ve.length - 1 && this.rpm > car.ve[i][0]) i++
    const [r1, v1] = car.ve[i - 1], [r2, v2] = car.ve[i]
    let ve = v1 + (v2 - v1) * clamp((this.rpm - r1) / (r2 - r1))
    ve *= 1 + (s.cam - 0.5) * (rev * 0.5 - 0.24) + (s.exhaust - 0.4) * rev ** 2 * 0.1
    const lean = Math.max(0, 1 - s.fuel)
    const knock = Math.max(0, s.compression + 3.6 * this.boost + 0.17 * s.timing +
      lean * 6 + Math.max(0, this.temp - 100) / 12 - 12.5) * this.load
    const charge = atm * (1 + this.boost) * ve * (0.115 + 0.885 * this.load)
    const intakeK = 308 + 31 * this.boost + 0.23 * (this.temp - 85)
    const efficiency = 0.865 * (1 - 4 * (s.fuel - 1) ** 2 - 0.27 * lean) *
      (1 - 0.001 * s.timing ** 2) * (1 - clamp(knock * 0.039, 0, 0.34))
    const indicated = this.cylinders(dt, charge, intakeK, efficiency)
    const capacity = this.swept * car.cylinders
    const pistonSpeed = 2 * s.stroke / 1000 * this.rpm / 60
    const friction = 65000 + 165 * pistonSpeed ** 2 + atm * (1 - this.load) * 0.82
    this.torque = Math.max(0, (indicated * (1 - this.driven) - friction * capacity / cycle) *
      (1 - this.wear * 0.52))
    if (this.quick || this.limiter) this.torque = 0
    this.hp = this.torque * this.rpm / 7120.91
    const heat = this.load * rev * (25 + 19 * this.boost + knock * 9 + 95 * lean)
    this.temp = approach(this.temp, 83 + heat - Math.min(9, this.speed * 0.05), dt, 12)
    if (s.damage) {
      const stress = clamp((pistonSpeed - 26) / 7) + Math.max(0, this.temp - 112) / 11 +
        knock * 0.47 + Math.max(0, this.boost - 1.5) + (this.limiter ? 0.3 : 0)
      this.wear = clamp(this.wear + dt * stress ** 2 * 0.027)
      if (this.wear >= 1) {
        this.running = false
        this.hp = this.torque = this.rpm = this.throttle = this.boost = this.load = this.spool = 0
        return
      }
    }
    if (mode === 'road') {
      this.road(dt, pedal, manual)
    } else {
      // A controlled brake load sets the dyno ramp. In neutral the rotating
      // assembly accelerates against inertia, pumping losses and the limiter.
      const idle = car.idle + 9 * Math.sin(12 * this.age) + 8 * Math.sin(5 * this.age)
      const inertia = car.inertia * capacity / (Math.PI * 0.25e-9 * car.stock.bore ** 2 *
        car.stock.stroke * car.cylinders)
      const rise = this.torque * 30 / (Math.PI * inertia)
      const sweep = (car.redline - car.idle) / 6.9
      const ramp = mode === 'dyno' ? Math.min(rise, sweep * Math.sqrt(open)) : rise
      const fall = Math.min(4400, 4.8 * (this.rpm - idle))
      // Map partial pedal travel to a stable speed, limited by available
      // torque. Leave a little headroom for full throttle to hit fuel cut.
      const demand = idle + open * (car.redline - idle + 700 * open ** 6)
      const rate = clamp((demand - this.rpm) * 16, -fall, ramp)
      const brakeLoad = mode === 'dyno' ? this.brake * (1.55 + rev) * sweep : 0
      this.rpm = clamp(this.rpm + dt * (rate - brakeLoad), idle, car.redline + 35)
    }
  }

  step(dt: number, pedal: number, mode: Mode, brake = 0, manual = false) {
    if (!this.running || !(dt > 0) || !Number.isFinite(dt)) return
    this.buildCycle()
    this.brake = clamp(brake)
    const count = Math.ceil(dt * 180)
    for (let i = 0; i < count && this.running; i++) this.tick(dt / count, clamp(pedal), mode, manual)
    this.updatePhase()
  }
}
