/** Four-stroke, single-zone model for the mobile game. SI internally, engine
 * capacities in mm, display pressures in bar and road speed in km/h. The flow
 * maps, combustion efficiency and wear thresholds are game calibrations. */
import {cars, mods, hasTurbo, launchControl, type Mode, type Car, type Setup, type Induction, type ErsMode} from './data.ts'
import {mapValue, newHealth, condition} from './components.ts'
import {value, trim, breathing, rotatingMass, boostShape, compressorFactor, engineMass, valvePenalty, strength} from './engineering.ts'
import {axleLoad, brakeFade, burnFuel, compounds, defaultDynamics, heatCycle,
  newSystems, shiftSeconds, supportsDrs, type Dynamics, type Systems} from './dynamics.ts'
export {cars, type Mode, type Car, type Setup, type Induction, type ErsMode} from './data.ts'

const cycle = 4 * Math.PI
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const approach = (x: number, target: number, dt: number, tau: number) =>
  x + (target - x) * (1 - Math.exp(-dt / tau))
const atm = 101325
const gamma = 1.32
const points = 120 // six crank degrees per pressure integration step
const clutchOpen = 0.8
const ambient = 25
const rpmToRad = Math.PI / 30

export class Simulation {
  car: Car
  setup: Setup
  systems: Systems
  dynamics: Dynamics
  grade = 0
  drsRequested = false
  drs = false
  pit = false
  abs = false
  tcs = false
  brakeLock = false
  pitch = 0
  rpm: number
  boost = 0
  spool = 0
  load = 0
  torque = 0
  hp = 0
  temp = 85
  wear = 0
  health = newHealth()
  valveFloat = false
  gripScale = 1
  weather?: 'clear'|'rain'|'snow'
  airScale = 1
  fuelDelivery = 1
  battery = 1
  ersMode: ErsMode = 'auto'
  ersPower = 0
  // The hybrid drive system can be ready with a stationary crankshaft.
  electricOnly = false
  startBurst = 0
  private burnTiming = NaN
  speed = 0
  gear = 1
  // Road position and moving time belong to the trip. Each standing start
  // gets separate timing gates, even when a previous run passed 400 m.
  distance = 0
  elapsed = 0
  sprint = 0
  private startTime = 0
  private startDistance = 0
  get sprintTime() { return this.elapsed - this.startTime }
  get sprintDistance() { return this.distance - this.startDistance }
  resumeTrip(previous: Simulation) {
    if (this.car.id !== previous.car.id) return
    this.startTime = this.elapsed = previous.elapsed
    this.startDistance = this.distance = previous.distance
  }
  t60 = 0
  t100 = 0
  t200 = 0
  t100to200 = 0
  t400 = 0
  t1000 = 0
  trap400 = 0
  trap1000 = 0
  stop100 = 0
  topSpeed = 0
  private brakingAt = -1
  private rollAt = -1
  crank = 0
  throttle = 0
  brake = 0
  clutch = 0
  slip = 0
  clutchSlip = 0
  tireTemp = ambient
  tireWear = 0
  clutchTemp = ambient
  clutchWear = 0
  launch = false
  antiLag = false
  twoStep = false
  knock = 0
  stalled = false
  pops = 0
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
  private pendingDownshift = false
  private lockTimer = 0
  private stallTimer = 0
  private antiLagTime = 0
  private acceleration = 0
  private popTimer = 0
  private popCredit = 0.6
  private overrunArmed = false
  private blip = 0
  private age = 0
  private limiter = false
  private driven = 0
  private turbine = 0
  private secondary = 0
  private inductionType: Induction
  private massDelta:number
  private structure:ReturnType<typeof strength>

  constructor(model: number | Car, setup: Setup) {
    this.car = typeof model==='number' ? cars[model] : model
    this.setup = setup
    this.massDelta=engineMass(this.car,setup)-engineMass(this.car)
    this.structure=strength(setup.engineering,this.car.rotor)
    this.systems = newSystems(this.car)
    this.dynamics = {...defaultDynamics(this.car),...setup.dynamics}
    this.pit = !!this.car.openWheel && this.dynamics.pit
    this.drsRequested = supportsDrs(this.car) && this.dynamics.drs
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
    const rodRatio = this.car.rotor ? 3.35 : value(s.engineering,'rod')*2
    const key = [s.bore, s.stroke, s.compression, rodRatio].join('/')
    if (key === this.geometry) return
    this.geometry = key
    this.swept = Math.PI / 4 * s.bore ** 2 * s.stroke * 1e-9
    const clearance = 1 / (s.compression - 1)
    for (let i = 0; i < points; i++) {
      const theta = i * cycle / points
      const piston = 1 - Math.cos(theta) + rodRatio - Math.sqrt(rodRatio ** 2 - Math.sin(theta) ** 2)
      this.volume[i] = this.swept * (clearance + piston / 2)
      if (i) this.adiabatic[i] = (this.volume[i - 1] / this.volume[i]) ** gamma
    }
    this.gas.fill(0)
    this.lastWork.fill(0)
  }

  // An ignition change affects heat release, not the already trapped air
  // mass. Quantize to a tenth of a degree to keep map sweeps inexpensive.
  private setIgnition(timing:number){
    timing=Math.round(timing*10)*0.1
    if(timing===this.burnTiming)return
    this.burnTiming=timing
    let burned=0
    for(let i=0;i<points;i++){
      const progress = clamp((i * 6 - 343 + timing) / 55)
      const fraction = 1 - Math.exp(-6.9 * progress ** 3)
      this.release[i] = fraction - burned
      burned = fraction
    }
  }

  private updatePhase() {
    const {order, cylinders} = this.car
    for (let i = 0; i < cylinders; ++i) {
      this.phase[order[i] - 1] = (this.crank + cycle - i * cycle / cylinders) % cycle
    }
  }

  private induction(dt: number, free: boolean, road: boolean) {
    const s = this.setup
    if (s.induction !== this.inductionType) {
      this.turbine = this.secondary = this.boost = 0
      this.inductionType = s.induction
    }
    const rpm = this.rpm
    const ratio = clamp(rpm / this.redline)
    const demand = clamp((this.load - 0.09) / 0.85)
    // Exhaust flow drives the turbine. Parallel small turbos have lower inertia,
    // the sequential pair stages its second compressor at mid-range.
    const e=s.engineering
    const sizing=e&&hasTurbo(s.induction)?boostShape(e):undefined
    const flow = (sizing?.flow??1)*(rpm - 650) / (1900 + 2250 * s.size) *
      (this.swept * this.car.cylinders / 0.003) ** 0.32
    const belt = clamp(0.57 + 0.5 * ratio + 0.22 * (s.size - 0.5))
    let target = 0, target2 = 0, lag = 0.21 + 0.46 * s.size, drive = 0, loss = 0
    const hw=s.hardware
    const turboActive=hasTurbo(s.induction)
    const turboHealth=turboActive?this.health.turbo:1
    if(turboActive)lag *= (hw?.turbo ? .76 : 1)*(hw?.controller ? .86 : 1)
    lag *= sizing?.lag??1
    if(road&&turboActive)lag*=this.car.chassis?.spoolTime??1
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
    // Retarded combustion adds heat downstream of the intake. Keep turbine
    // speed up on lift without applying boost or drive torque to closed plates.
    let energy = Math.sqrt(demand) * (free ? 0.87 : 1)
    if (this.antiLag) energy = Math.max(energy, 0.84 + 0.11 * this.antiLagTime)
    if (this.twoStep) {
      target = Math.max(target, 0.93)
      target2 = Math.max(target2, 0.8)
    }
    target = clamp(target) * energy * Math.sqrt(turboHealth)
    target2 = clamp(target2) * energy * Math.sqrt(turboHealth)
    this.turbine = approach(this.turbine, target, dt, target > this.turbine ? lag : 0.58 + 0.3 * s.size)
    this.secondary = approach(this.secondary, target2, dt, target2 > this.secondary ? lag2 : 0.71)
    // One pressure request drives both stages, belt load and bearing stress.
    // A gear cap applies on the road only, after both controller maps.
    const control = hw?.controller && turboActive ?
      mapValue(hw,'boostMap',ratio)*.01*(.5+.5*this.health.controller) : 1
    const calibrated = hw?.controller&&turboActive ? trim(e,'boost',ratio,this.load)/100 : 1
    const gear = road&&turboActive ? (e?.gears?.[this.gear-1]??100)/100 : 1
    const targetBar = Math.max(turboActive?e?.spring??0:0,s.boost*control*calibrated*gear)
    let turbo = this.turbine ** 2
    if (s.induction === 'compound' && targetBar > 0) {
      // Series stages multiply pressure ratios, both sharing the boost limit.
      const stage = Math.sqrt(1 + targetBar) - 1
      turbo = ((1 + stage * turbo) * (1 + stage * this.secondary ** 2) - 1) / targetBar
    } else if (s.induction === 'sequential') {
      turbo += (this.secondary ** 2 - turbo) * clamp((rpm - 3300) / 700) * 0.5
    }
    drive *= 1 - turbo // bypass the belt at full turbo pressure on twincharged engines
    if(e&&drive>0){
      drive *= value(e,'pulley')
      if(s.induction==='twincharge'&&e.crossover)
        drive *= clamp((e.crossover+500-rpm)/1000)
    }
    this.driven = drive * loss * demand * targetBar
    this.spool = drive > 0 ? Math.max(ratio, this.turbine) : this.turbine
    const taper = 1 - clamp((ratio - 0.7) * 2.5) * Math.max(0, 0.3 - 0.46 * s.size)
    const compressor = e&&turboActive ? compressorFactor(e,ratio,targetBar) : 1
    const pressure = s.induction === 'na' ? 0 : targetBar * (drive + turbo * taper * compressor) * demand
    this.boost = approach(this.boost, pressure, dt, hw?.intercooler ? .082 : .049)
    return targetBar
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
  get redline() { return this.car.redline + mods.ecu[this.setup.ecu].rpm }
  get targetRpm() { return this.coupledRpm(this.gear) }
  get lockup() { return this.lockTimer > 0 || this.brakeLock }
  get limiting() { return this.limiter }
  get sparkTrim() { return Number.isFinite(this.burnTiming)?this.burnTiming:0 }
  get fault() { return this.wear >= 0.3 || condition(this.health)<=.7 }
  get ersMax() { return this.car.ersKw ?? 0 }
  private get idle() {
    // The same small governor corrections can be heard on the road, on the
    // rollers and in neutral. Fast idle settles as coolant warms up.
    const cold = clamp((65 - this.temp) / 40)
    const e=this.setup.engineering
    const overlap=this.car.rotor?0:clamp((value(e,'duration')-256)/64+
      (this.setup.cam-.5)*1.1+(this.setup.hardware?.camshaft?.32:0))*(value(e,'head')===2?.45:1)
    const wobble = 9 * Math.sin(12 * this.age) + 8 * Math.sin(5 * this.age)
      + overlap*(72*Math.sin(18*this.age)+48*Math.sin(7*this.age)+29*Math.sin(29*this.age))
    return this.car.idle + wobble + cold * (350 + 22*Math.sin(17*this.age) + 15*Math.sin(8*this.age))
  }

  private get inertia() {
    const {car, setup} = this
    const relativeSize = (setup.bore / car.stock.bore) ** 2 * setup.stroke / car.stock.stroke
    const hw=setup.hardware
    const rotating=1+(hw?.piston??0)*.022+(hw?.rod??0)*.018-(hw?.crank??0)*.115
    return car.inertia * relativeSize * mods.flywheel[setup.flywheel].inertia * rotating *
      (setup.engineering ? rotatingMass(setup.engineering,car.rotor) : 1)
  }

  private shaft(gear: number) {
    const ratio = this.setup.ratios?.[gear - 1] ?? this.car.gears[gear - 1]
    return ratio * (this.setup.finalDrive ?? this.car.final) / this.car.radius
  }

  private coupledRpm(gear: number) {
    return this.speed / 3.6 * this.shaft(gear) / rpmToRad
  }

  /** Request a single sequential gear change. Test the destination gear
   * against wheel speed, even while the launch clutch is slipping. */
  quickShift(direction: 1 | -1, force = false): 'ok' | 'limit' | 'busy' | 'overrev' {
    if (!this.running || this.shifting) return 'busy'
    const gear = this.gear + direction
    if (gear < 1 || gear > this.car.gears.length) return 'limit'
    const target = this.coupledRpm(gear)
    const disconnected = this.clutch >= clutchOpen
    const assisted = !disconnected && !force
    if (assisted && direction < 0 && target >= this.redline - 60) return 'overrev'
    this.gear = gear
    this.pendingDownshift = !assisted && (direction < 0 ||
      (this.pendingDownshift && target > this.redline))
    this.quick = assisted
    this.shift = assisted ? shiftSeconds(this.car,direction>0,true) : 0.07
    this.blip = assisted && direction < 0 ? clamp((target - this.rpm) / 1800, 0, 0.88) : 0
    return 'ok'
  }

  // Selecting a gear with the clutch open cannot damage the engine. Test
  // mismatch only once the clutch bites, using the speed *then*, not at selection.
  private reconnect(fullManual: boolean) {
    if (!this.pendingDownshift || this.shifting || this.clutch >= 0.65) return
    // A partial take-up may dissipate speed difference as clutch heat.
    // Wait for firm engagement unless the crank is already being overdriven.
    if (fullManual && this.clutch > 0.34 && this.rpm <= this.redline * 1.10) return
    this.pendingDownshift = false
    const target = this.targetRpm
    const mismatch = (target - this.rpm) / this.redline
    const excess = target / this.redline - 1.10
    if (mismatch > 0.16 || excess > 0) {
      this.lockTimer = clamp(0.19 + 0.64 * mismatch, 0.23, 0.64)
    }
    if (this.setup.damage && excess > 0) {
      const shock=Math.min(0.68, 0.33 + 1.75 * excess)
      const h=this.health,hw=this.setup.hardware
      h.rod=clamp(h.rod-shock*(hw?.rod ? .48 : 1)/this.structure.rod)
      h.crank=clamp(h.crank-shock*(hw?.crank ? .31 : .69)/this.structure.crank)
      h.valves=clamp(h.valves-shock*(hw?.valves ? .22 : .53))
      this.wear = Math.max(this.wear,1-h.rod,1-h.crank,1-h.valves)
    }
  }

  private exhaustEvents(dt: number) {
    this.popTimer = Math.max(0, this.popTimer - dt)
    if (this.throttle > 0.24 && !this.launch) this.overrunArmed = true
    if (this.twoStep || this.antiLag) {
      this.overrunArmed = false
      if (this.popTimer === 0) {
        this.pops++
        this.popTimer = this.twoStep ? 0.117 : 0.15
      }
    } else if (this.throttle < 0.18 && this.overrunArmed) {
      this.overrunArmed = false
      if (this.popTimer || this.rpm <= 0.47 * this.redline || !mods.ecu[this.setup.ecu].overrun) return
      // Deterministic event density keeps replays independent of frame rate.
      this.popCredit += mods.pipe[this.setup.pipe].pops
      if (this.popCredit >= 1) {
        this.popCredit--
        this.pops++
        this.popTimer = 0.085
      }
    }
  }

  private unloaded(dt: number, open: number, dyno: boolean) {
    const idle = this.idle
    const inertia = this.inertia
    const rise = this.torque * 30 / (Math.PI * inertia)
    const sweep = Math.min(2010, (this.redline - this.car.idle) / 6.9)
    const ramp = dyno ? Math.min(rise, sweep * Math.sqrt(open)) : rise
    const fall = Math.min(4400 * this.car.inertia / inertia, 4.8 * (this.rpm - idle))
    const target = this.launch ? launchControl(this.car, this.setup).target :
      idle + open * (this.redline - idle + 700 * open ** 6)
    const rate = clamp((target - this.rpm) * 16, -fall, ramp)
    const brakeLoad = dyno ? this.brake * (1.55 + this.rpm / this.redline) * sweep : 0
    this.rpm = clamp(this.rpm + dt * (rate - brakeLoad), idle, this.redline + 35)
  }

  // Paddles leave upshifts to the driver. The assisted clutch only requests
  // a low-speed recovery gear when coasting, never on a stationary shift.
  private assistGear(pedal: number, paddles: boolean) {
    if (this.shifting || this.clutch > 0.1 || this.pendingDownshift) return
    // Shorter race gear changes keep the motor in the upper power band.
    const autoShift = this.car.chassis?.shiftAt??(this.car.openWheel ? .985 : .975)
    if (!paddles && this.targetRpm > this.redline * autoShift && this.gear < this.car.gears.length) {
      this.gear++
      this.shift = this.car.chassis?.upshift??shiftSeconds(this.car,true,false)
      return
    }
    const coasting = this.speed > 0 && pedal < 0.08 && this.targetRpm < this.car.idle * 1.12
    if (this.gear > 1 && (paddles ? coasting : this.targetRpm < this.redline * 0.32)) {
      // A very wide custom ratio gap could otherwise cause hunting or
      // mechanically over-rev the crank even on a low-rpm downshift.
      if (this.coupledRpm(this.gear - 1) > this.redline * 0.92) return
      this.gear--
      this.shift = shiftSeconds(this.car,false,false)
    }
  }

  private road(dt: number, pedal: number, paddles: boolean, fullManual: boolean) {
    const {car,setup} = this
    const shaft = this.shaft(this.gear)
    const wheelRpm = this.targetRpm
    const disconnected = this.clutch >= 0.65 || (!fullManual && this.pendingDownshift) || this.launch
    const engaged = !disconnected && !this.shifting
    const inertia = this.inertia
    // 0% clutch means the pressure plate is clamped. Free travel at either
    // end gives a progressive bite zone between 10% and 65% of pedal stroke.
    const bite = clamp((0.65 - this.clutch) / 0.55) ** (car.openWheel ? 2.35 : 1.35)
    // More friction material lets the reinforced clutch absorb repeated
    // starts. Engine braking and a badly mismatched downshift remain intact.
    const reserve = setup.clutch ? 1.25 : 1
    const fade = clamp((this.clutchTemp - (setup.clutch ? 195 : 160))/170)
    // Keep the first part of the bite predictable on both pressure plates.
    // The extra clamp load progressively engages as the pedal comes up.
    const clampLoad = 1 + (mods.clutch[setup.clutch].capacity - 1) * clamp((bite-.2)/.8)
    const cap = car.clutchNm * clampLoad *
      bite * (1 - 0.42 * fade) * (1 - 0.38 * this.clutchWear)
    const overload = Math.max(0, this.torque - cap)
    const idle = this.idle
    const launchRatio=car.chassis?.launch??.47
    const launch = idle + pedal * (this.redline * launchRatio - idle) / this.gear
    const slipping = (paddles || this.gear === 1) && !this.quick && wheelRpm < launch
    const target = slipping ? launch : Math.max(wheelRpm, idle)
    const closed = this.limiter ? 1 : clamp(1 - this.load * 6)
    // Closed-throttle pumping plus friction increasing with mean piston
    // speed. Changing the limiter alone should not change the coast rate.
    const pistonSpeed = 2 * setup.stroke * 0.001 * this.rpm / 60
    const pumping = this.swept * car.cylinders * (79000 + 390 * pistonSpeed ** 2) / cycle
    const retard = pumping * closed * clamp(((fullManual ? this.rpm : wheelRpm) - idle) / 700)
    const takeup = wheelRpm < idle ? clamp(wheelRpm / idle + 3 * pedal) : 1
    let wheelTorque = engaged ? clamp(this.torque * takeup - retard, -cap, cap) : 0
    if (disconnected || (fullManual && this.shifting)) {
      this.unloaded(dt, this.limiter ? 0 : pedal, false)
    } else if (fullManual) {
      // Equal and opposite clutch torques accelerate the car and slow the
      // crank. The idle governor can catch a gentle take-up but not a dump.
      const governor = car.clutchNm * 0.17 * clamp((idle - this.rpm) / 190) * (1 - pedal)
      const engine = this.torque + governor - retard
      const sync = (this.rpm - wheelRpm) * rpmToRad * inertia / 0.042
      wheelTorque = clamp(engine + sync, -cap, cap)
      this.rpm = clamp(this.rpm + (engine - wheelTorque) * dt / (inertia * rpmToRad),
        0, Math.max(this.redline + 35, wheelRpm))
    } else if (overload > 0 && !this.shifting) {
      // Only clutch capacity reaches the wheels. Surplus torque spins up the crank.
      this.rpm = Math.min(this.redline + 35, Math.max(this.rpm, wheelRpm) +
        dt * overload * 30 / (Math.PI * inertia))
    } else {
      const tau = this.quick ? 0.024 : this.shifting ? 0.067 : slipping ? 0.115 : 0.038
      const pull = approach(this.rpm, target, dt, tau * inertia / car.inertia)
      const maxDelta = cap * 30 * dt / (Math.PI * inertia)
      this.rpm = this.quick || this.shifting ? pull : clamp(pull, this.rpm - maxDelta, this.rpm + maxDelta)
    }
    this.stallTimer = fullManual && engaged && this.rpm < car.idle * 0.55 ? this.stallTimer + dt : 0
    if (this.stallTimer > 0.085) {
      this.stalled = true
      this.stop()
      return
    }
    const relative = Math.abs(this.rpm - wheelRpm) / Math.max(this.rpm, wheelRpm, 1)
    const slippingClutch = engaged && (overload > 0 || this.clutch > 0.1 || fullManual) && Math.abs(wheelTorque) > 1
    this.clutchSlip = approach(this.clutchSlip, slippingClutch ? relative : 0, dt, 0.07)
    const frictionWatts = Math.abs(wheelTorque) * Math.max(0, Math.abs(this.rpm-wheelRpm)-70) * rpmToRad
    this.clutchTemp = clamp(this.clutchTemp + dt * (frictionWatts/(5200*reserve) - (this.clutchTemp-ambient)/65), ambient, 410)
    if (setup.damage) this.clutchWear = clamp(this.clutchWear + dt*frictionWatts*(1+fade*3)/(65e6*reserve))

    // In MT the explicit clutch torque above already accounts for inertia.
    const rotating = !fullManual && engaged && !slipping && !overload ? inertia * shaft ** 2 : 0
    this.move(dt,pedal,wheelTorque,rotating,fullManual)
  }

  private move(dt:number,pedal:number,wheelTorque:number,rotating:number,fullManual:boolean){
    const {car,setup}=this
    const v=this.speed/3.6,shaft=this.shaft(this.gear)
    const awd = setup.drive === 'AWD', fwd = setup.drive === 'FWD'
    const spec=this.dynamics, sys=this.systems
    // Curb mass includes a full tank. Grade is a signed percent.
    const mass = car.mass + this.massDelta + car.driverKg + (awd && car.stock.drive!=='AWD' ? 65 : 0) - .745*(sys.fuelCapacity-sys.fuelLitres)
    const weight = mass * 9.81
    const efficiency=setup.drive===car.stock.drive?car.chassis?.efficiency:undefined
    const drive = wheelTorque * shaft * (efficiency??(awd ? 0.84 : fwd ? 0.92 : 0.895))
    // Approximate dry road. Dynamic front fraction = static fraction minus
    // acceleration in g times the centre-of-mass height / wheelbase ratio.
    const soft=1-spec.spring/100
    const front = clamp((car.chassis?.front??.52) - this.acceleration / 9.81 * (.16+.08*soft), 0.25, 0.8)
    const wing=(spec.wing-10)/10
    // Grip includes the road surface. Rain on a prepared strip can still
    // have high grip. Only legacy callers that supply no weather infer it.
    const rain=this.weather===undefined?clamp((.9-this.gripScale)/.17):Number(this.weather!=='clear')
    this.drs=supportsDrs(car)&&this.drsRequested&&!this.pit&&this.speed>110&&
      !rain&&this.brake<.01&&pedal>.7
    const airLoad=.5*1.225*this.airScale*car.area*v*v
    const lift=car.openWheel||car.cl!==undefined?(car.cl??2)*(1+wing*.19):.18*Math.max(0,wing)
    const downforce=airLoad*lift*(this.drs?.71:1)
    const drag=car.cd*(car.chassis?.roadDrag??1)*(1+(car.openWheel?.14:.06)*wing)*(this.drs?.77:1)
    const normal=(weight+downforce)*(awd?axleLoad(front,spec.frontShare):fwd?front:1-front)
    const tire=compounds[spec.compound]
    const pressureError=(spec.pressure-(car.openWheel?21:32))/12
    const cold=clamp((75-this.tireTemp)/50), hot=clamp((this.tireTemp-tire.hot)/65)
    const mu=(1.145-tire.cold*cold-.33*hot)*tire.grip*(1+rain*(tire.rain-1))*
      (1-.09*pressureError**2)*(1-.32*this.tireWear)*(car.tireGrip??1)*(car.chassis?.grip??1)*this.gripScale
    const differential=1+(.00055+rain*.00045)*(spec.lsd-35)
    const grip=normal*mu*differential*(this.lockTimer>0?.37:1)
    const rollingForce=weight*car.crr*tire.drag*(1-.12*pressureError)
    // Hill hold prevents stationary cars from creeping when the road changes.
    const slope=v>0||pedal>0?clamp(this.grade,-24,24)/100:0
    const loss=airLoad*drag+rollingForce+weight*slope/Math.sqrt(1+slope**2)
    // All four brakes can hold the full contact force even on warm AWD tyres.
    // Reserve brake torque to overcome a driven axle when the driver presses
    // both pedals. The net force below is still capped by available tyre grip.
    const braking = (weight + downforce) * Math.max(1.05, mu) * this.brake * (1 + .42*this.brake**3) *
      brakeFade(sys.brakeTemp,spec.racePads)
    // First solve the coupled acceleration, then limit contact force. Reflected
    // engine inertia is upstream of the tyre, not part of the chassis mass.
    const rolling = mass * 1.033
    const force = drive - rotating * (drive - loss - braking) / (rolling + rotating)
    this.tcs = spec.tcs>0 && force>grip && pedal>.1 && this.brake<.1
    const reduction=this.tcs?spec.tcs/100:0
    const spin=clamp((force-grip)/grip)*(1-.96*reduction)
    const wouldLock=v>1 && braking-force>mu*(weight+downforce) && this.brake>.05
    this.abs=wouldLock&&spec.abs
    this.brakeLock=wouldLock&&!spec.abs
    this.slip = approach(this.slip, this.lockup ? 1 : spin, dt, 0.055)
    const traction=this.lockTimer>0?-grip:clamp(force,-grip,grip)*(1-spin*.08-reduction*.012)
    const retardingLimit=mu*(weight+downforce)*(this.brakeLock?.67:1)
    const net=Math.max(-retardingLimit,traction-braking)
    const accel=(net-loss)/rolling
    this.acceleration=approach(this.acceleration,v>0?accel:Math.max(0,accel),dt,.07)
    this.pitch=approach(this.pitch,clamp(-this.acceleration/9.81,-1,1)*
      (.009+.026*soft)*(car.openWheel?.47:1),dt,.07+.1*soft)
    // Abrasion follows sliding work. With a locked wheel the whole road
    // speed becomes sliding speed. Normal driving heats tyres gradually.
    const sliding = this.lockup ? v : spin * (4 + 0.35*v)
    const scrub=(this.brakeLock?retardingLimit:Math.abs(traction))*sliding
    const padPower=this.brakeLock?0:Math.max(0,traction-net)*v
    sys.brakeTemp=clamp(sys.brakeTemp+dt*(padPower/(car.openWheel?5300:9600)-
      (sys.brakeTemp-ambient)*(.009+.00075*v)),ambient,1050)
    const heat=(scrub+padPower*.018+rollingForce*v*.45)/(awd?18000:9000)
    this.tireTemp = clamp(this.tireTemp + dt*(heat-(this.tireTemp-ambient)*(0.009+0.00025*v)), ambient, 180)
    if (setup.damage) this.tireWear = clamp(this.tireWear + dt*(v/180000 + scrub*(1+hot*2)/12e6)*
      tire.wear*(1+.22*pressureError**2))
    // Pit limiter cuts drive on approach. Engaging it above 80 does not
    // instantly delete kinetic energy.
    const next = Math.max(0, v + (this.pit&&v>80/3.6?Math.min(accel,-3):accel)*dt)
    const dx = 0.5 * (v + next) * dt
    if (dx > 0) {
      if (v === 0) {
        this.sprint++
        this.startTime = this.elapsed
        this.startDistance = this.distance
        this.t60=this.t100=this.t200=this.t100to200=this.t400=this.t1000=0
        this.trap400=this.trap1000=this.stop100=this.topSpeed=0
        this.brakingAt=this.rollAt=-1
      }
      // Interpolate crossings so the clocks are insensitive to display FPS.
      // Rolling races do not qualify for standing start times. A second
      // crossing of 100 resets the flying clock until it reaches 200.
      if (this.sprint && !this.t60 && v < 60 / 3.6 && next >= 60 / 3.6)
        this.t60 = this.sprintTime + dt * (60 / 3.6 - v) / (next - v)
      if (v < 100 / 3.6 && next >= 100 / 3.6) {
        this.rollAt = this.sprintTime + dt * (100 / 3.6 - v) / (next - v)
        if(this.sprint&&!this.t100)this.t100=this.rollAt
      }
      if (v < 200 / 3.6 && next >= 200 / 3.6) {
        const time = this.sprintTime + dt * (200 / 3.6 - v) / (next - v)
        if(this.rollAt>=0&&!this.t100to200)this.t100to200=time-this.rollAt
        if(this.sprint&&!this.t200)this.t200=time
      }
      if (this.sprint && !this.t400 && this.sprintDistance + dx >= 400) {
        const fraction=(400-this.sprintDistance)/dx
        this.t400=this.sprintTime+dt*fraction
        this.trap400=3.6*(v+fraction*(next-v))
      }
      if (this.sprint && !this.t1000 && this.sprintDistance + dx >= 1000) {
        const fraction=(1000-this.sprintDistance)/dx
        this.t1000=this.sprintTime+dt*fraction
        this.trap1000=3.6*(v+fraction*(next-v))
      }
      this.topSpeed=Math.max(this.topSpeed,next*3.6)
      // Only count a 100–0 run when the car crosses 100 under braking.
      // A lift or another throttle application invalidates the attempt.
      if(this.brake<.05||pedal>.05)this.brakingAt=-1
      else if(v>=100/3.6 && next<100/3.6)
        this.brakingAt=this.distance+dx*(v-100/3.6)/(v-next)
      if(next===0&&this.brakingAt>=0)this.stop100=this.distance+dx-this.brakingAt
      this.elapsed += dt
      this.distance += dx
      sys.odometer+=dx/1000
      if (!fullManual && next === 0) {
        // Release the assisted clutch at rest, without restarting the motor.
        this.gear = 1
        this.shift = this.blip = 0
        this.quick = this.pendingDownshift = false
      }
    }
    this.speed = next * 3.6
  }

  // Rear motor on the gearbox input. Launch through the normal tyre/road
  // solver, with a flat torque limit below base speed and constant kW above.
  // There is no combustion, exhaust pulse or fuel use in this branch.
  private electricDrive(dt:number,pedal:number,fullManual:boolean){
    const sys=this.systems, kw=this.ersMax, capacity=this.car.ersKj!
    if(!this.electricOnly){
      this.electricOnly=true
      this.startBurst=this.stallTimer=this.antiLagTime=0
      this.antiLag=this.twoStep=this.launch=this.limiter=this.overrunArmed=this.valveFloat=false
      this.rpm=this.boost=this.spool=this.turbine=this.secondary=this.knock=this.clutchSlip=0
      this.gas.fill(0);this.lastWork.fill(0);this.pressure.fill(1)
      sys.afr=sys.fuelLph=sys.oilPressure=sys.turboRpm=0
    }
    this.pendingDownshift=false
    this.throttle=pedal
    const request=this.shifting||this.brake>.02?0:pedal*clamp((.65-this.clutch)/.55)
    this.load=approach(this.load,request,dt,.035)
    const omega=this.targetRpm*rpmToRad
    this.torque=request*Math.min(kw*3.5,kw*1000/Math.max(omega,1))
    const drive=this.torque*omega/1000
    this.hp=drive/.7457
    // Regen replaces part of requested braking; bound recovery by actual
    // kinetic energy loss, even on slippery surfaces or braking to a stop.
    const v=this.speed/3.6, before=this.battery
    this.move(dt,pedal,this.torque,0,fullManual)
    const available=.5*this.car.mass*Math.max(0,v*v-(this.speed/3.6)**2)/(1000*dt)
    const regen=Math.min(available*.7,kw*this.brake*clamp(v/10)*this.dynamics.recover/100)
    this.battery=clamp(before+(regen-drive/.92)*dt/capacity)
    this.ersPower=(before-this.battery)*capacity/dt
    sys.egt=approach(sys.egt,ambient,dt,22)
    sys.oilTemp=approach(sys.oilTemp,ambient,dt,300)
    sys.heatSoak=approach(sys.heatSoak,0,dt,20)
    this.temp=approach(this.temp,ambient,dt,240)
    if(this.speed>=this.car.electricStartKmh!||this.battery<=.01)this.fireEngine()
  }

  private fireEngine(){
    this.electricOnly=false
    this.startBurst=.55
    this.rpm=clamp(this.targetRpm,this.car.idle+450,this.redline-60)
  }

  private stop() {
    this.electricOnly=false
    this.startBurst=0
    this.running = this.launch = this.twoStep = this.antiLag = false
    this.drs=this.abs=this.brakeLock=this.tcs=false
    this.systems.fuelLph=this.systems.oilPressure=this.systems.turboRpm=this.systems.afr=0
    this.hp = this.torque = this.rpm = this.throttle = this.boost = this.load = this.spool = this.ersPower = 0
    this.slip = this.clutchSlip = this.knock = 0
    this.valveFloat=false
  }

  private tick(dt: number, pedal: number, mode: Mode, paddles: boolean, fullManual: boolean) {
    const s = this.setup, car = this.car
    this.age += dt
    this.shift = Math.max(0, this.shift - dt)
    this.lockTimer = Math.max(0, this.lockTimer - dt)
    this.startBurst = Math.max(0,this.startBurst-dt)
    if (!this.shifting) this.quick = false
    if(car.electricStartKmh&&car.ersKw&&car.ersKj){
      // Only a full stop re-arms the launch. Slowing through the threshold
      // in a traffic jam should not repeatedly stop and restart the V8.
      if(mode==='road'&&!this.dynamics.engineStart&&(this.electricOnly||(!this.speed&&this.battery>.15))){
        this.electricDrive(dt,pedal,fullManual)
        return
      }
      if(this.electricOnly)this.fireEngine()
    }
    if (mode === 'road') {
      this.reconnect(fullManual)
      if (!fullManual) this.assistGear(pedal, paddles)
    }
    const ecu = mods.ecu[s.ecu], pipe = mods.pipe[s.pipe]
    this.launch = mode === 'road' && this.speed < 1 && this.gear === 1 && pedal > 0.95 &&
      ecu.launch && (this.clutch >= clutchOpen || (!fullManual && this.brake >= 0.9))
    this.twoStep = this.launch && s.twoStep && this.rpm >= launchControl(car,s).target - 120
    const detached = mode === 'road' && (this.clutch >= 0.65 || this.pendingDownshift || this.launch)
    // In a fixed gear the wheels can reach redline before the smoothed tach.
    const coupled = mode === 'road' && !detached && !this.shifting
    const limitRpm = coupled ? Math.max(this.rpm, this.targetRpm) : this.rpm
    if (limitRpm >= this.redline - (car.openWheel ? 45 : 0)) this.limiter = true
    if (limitRpm <= this.redline - (coupled ? 90 : 240)) this.limiter = false
    this.throttle = this.shifting && !detached ? (this.quick && this.shift > 0.045 ? this.blip : 0) : pedal
    if (s.antiLag && ecu.overrun && hasTurbo(s.induction) && this.rpm > 2900 && !this.launch) {
      if (this.throttle > 0.6 && this.spool > 0.4) this.antiLagTime = 1.1
      else this.antiLagTime = Math.max(0, this.antiLagTime - dt)
    } else this.antiLagTime = 0
    this.antiLag = this.antiLagTime > 0 && this.throttle < 0.18
    this.exhaustEvents(dt)
    const governed=mode==='road'&&this.dynamics.governor!==false&&this.speed>=(car.chassis?.governor??Infinity)
    const pitCut=governed||this.pit&&mode==='road'&&this.speed>=79.75
    const open = this.limiter||pitCut ? 0 : this.throttle
    this.load = approach(this.load, open, dt, 0.032)
    const targetBar=this.induction(dt, mode === 'free' || (detached && !this.launch), mode==='road')
    const rev = Math.min(1, this.rpm / this.redline)
    let i = 1
    while (i < car.ve.length - 1 && this.rpm > car.ve[i][0]) i++
    const [r1, v1] = car.ve[i - 1], [r2, v2] = car.ve[i]
    let ve = v1 + (v2 - v1) * clamp((this.rpm - r1) / (r2 - r1))
    ve *= 1 + (s.cam - 0.5) * (rev * 0.5 - 0.24) + (s.exhaust - 0.4) * rev ** 2 * 0.1
    ve *= ecu.gain * (pipe.low + (pipe.high - pipe.low) * clamp((rev - 0.3) / 0.58))
    if(s.engineering) ve*=breathing(s.engineering,rev,this.boost,car.rotor)*trim(s.engineering,'torque',rev,this.load)/100
    const hw=s.hardware,h=this.health
    if(hw?.camshaft)ve*=.93+.17*rev
    // High lift and worn springs lower the valve control limit. A transient
    // float first loses cylinder filling, sustained abuse can ruin the head.
    const valveLimit=car.redline+380+(hw?.valves?950:0)-(hw?.camshaft?230:0)-900*(1-h.valves)
      -(car.rotor?0:valvePenalty(s.engineering))
    const float=clamp((this.rpm-valveLimit)/290)
    this.valveFloat=float>0 && !car.rotor
    ve*=(1-.33*float)*(1-.4*(1-h.camshaft))
    const timing=s.timing + mapValue(hw,'timingMap',rev)+trim(s.engineering,'timing',rev,this.load)
    this.setIgnition(timing)
    const requested=s.fuel+(mapValue(hw,'fuelMap',rev)+trim(s.engineering,'fuel',rev,this.load))*.01
    // Flow limits govern actual mixture. Raising fuel demand alone cannot
    // compensate for a saturated injector or a collapsing rail pressure.
    const sizeRatio=this.swept/(Math.PI/4 * car.stock.bore**2 * car.stock.stroke*1e-9)
    const flow=(1+this.boost)*sizeRatio*this.load*rev*requested
    const stockFuel=Math.max(2.28,(1+(hasTurbo(car.stock.induction)?car.stock.boost:0))*1.08)
    const injector=(hw?.injectors?4.1:stockFuel)*(.45+.55*h.injectors)
    const pump=(hw?.pump?4:Math.max(2.46,stockFuel*1.06))*(.45+.55*h.pump)
    this.fuelDelivery=clamp(Math.min(injector,pump)/Math.max(.01,flow))
    const fuel=clamp(requested*this.fuelDelivery,.6,1.4)
    const lean = Math.max(0, 1 - fuel)
    const intercooling=(hw?.intercooler ? 1 : 0)*h.intercooler - (1-h.intercooler)
    const spec=this.dynamics,sys=this.systems
    const soak=heatCycle(sys,dt,this.temp,this.speed,rev,this.load,this.boost,intercooling,lean,timing,this.antiLag,this.wear)
    sys.turboRpm=hasTurbo(s.induction)?(199000-81000*s.size)*Math.max(this.turbine,this.secondary*.87)*
      (60/(s.engineering?.impeller??60))**.55:0
    const knockBase=Math.max(12.7,car.stock.compression+3.25*(hasTurbo(car.stock.induction)?car.stock.boost:0)+.35)
    const chamber=car.rotor?0:value(s.engineering,'chamber')
    const knock = Math.max(0, s.compression + (chamber===1?.26:chamber===2?-.2:0)
      + (3.25-1.15*intercooling) * this.boost + 0.17 * timing +
      lean * 4.8 + Math.max(0,this.temp-104)/12 + Math.max(0,soak-17)*.024 +
      (98-spec.octane)*.22 - knockBase) * this.load
    this.knock = clamp(knock / 3)
    const charge = atm * (1 + this.boost) * ve * (0.115 + 0.885 * this.load)
    const intakeK = sys.iat+273.15
    const efficiency = 0.865 * (1 - 4 * (fuel - 1) ** 2 - 0.27 * lean) *
      (1 - 0.001 * timing ** 2) * (1 - clamp(knock * 0.039, 0, 0.34))
    const indicated = this.cylinders(dt, charge, intakeK, efficiency)
    const capacity = this.swept * car.cylinders
    const pistonSpeed = 2 * s.stroke / 1000 * this.rpm / 60
    // Early bedding-in slightly reduces friction. A long, hot stint costs
    // lubrication pressure and power even with engine damage turned off.
    const lubrication=1-.035*clamp(sys.odometer/180)+.15*clamp((sys.oilTemp-125)/25)
    const friction = (65000 + (hw?.valves?2400:0) + 165 * pistonSpeed ** 2)*lubrication + atm * (1 - this.load) * 0.82
    this.torque = Math.max(0, (indicated * (1 - this.driven) - friction * capacity / cycle) *
      (1 - this.wear * 0.52)*(.4+.6*this.fuelDelivery))
    // Launch cuts spark for 36 ms each pulse. The open throttle still
    // feeds the turbine and stores energy for release.
    const cut=this.quick||this.limiter||pitCut||(this.twoStep&&this.popTimer>.081)
    if(cut)this.torque=0
    const coast=coupled&&pedal<.01&&this.rpm>car.idle*1.4&&!this.antiLag
    burnFuel(sys,dt,this.rpm,capacity,charge,fuel,this.load,this.boost,coast||this.quick||this.limiter||pitCut)
    if(!sys.fuelLitres){this.stop();return}
    if(mode!=='road')sys.brakeTemp=approach(sys.brakeTemp,ambient,dt,100)
    if (car.ersKw && car.ersKj) {
      const kwMax = car.ersKw, kjMax = car.ersKj
      let deploy = 0, harvest = 0
      if (mode === 'road' && this.brake > 0.02 && this.speed > 4)
        harvest += kwMax * 1.4 * this.brake * clamp(this.speed / 55)
      // A limiter cut or a shift is not a driver lifting off the accelerator.
      if (pedal < 0.12 && this.rpm > car.idle * 1.18 && !detached)
        harvest += kwMax * (mode === 'road' ? 0.55 : 0.36) * rev
      if (hasTurbo(s.induction) && this.spool > 0.28 && open >= 0.12 && open < 0.78 && this.ersMode !== 'attack')
        harvest += kwMax * 0.32 * this.spool
      harvest*=spec.recover/100
      if (this.ersMode === 'charge' && this.battery < 1 && !this.launch) {
        if (open >= 0.12 && this.torque > 20) {
          const room = Math.max(0,(1-this.battery)*kjMax/dt - harvest)
          const genKw = Math.min(room, kwMax * 0.58, this.torque * this.rpm / 9549 * 0.34)
          harvest += genKw
          this.torque = Math.max(0, this.torque - genKw * 9549 / Math.max(this.rpm, 800))
        } else {
          harvest += kwMax * 0.18
        }
      }
      // Only spend charge against a load, never against the brake or while
      // the driver is rev-matching with the clutch fully disengaged.
      const assist = (mode === 'dyno' || coupled) && this.brake <= 0.02
      if (assist && !cut && this.ersMode !== 'charge' && this.battery > 0) {
        const demand = this.ersMode === 'attack'||spec.strategy==='qualify' ? clamp((open-.2)/.45) :
          spec.strategy==='endurance'?.55*clamp((open-.72)/.28):clamp((open-.62)/.33)
        const avail = clamp(this.battery / 0.06)
        const targetKw = kwMax * demand * avail
        if (targetKw > 0) {
          const eTorque = Math.min(kwMax * 2.0, targetKw * 9549 / Math.max(this.rpm, 1000))
          deploy = eTorque * this.rpm / 9549
          this.torque += eTorque
          if (hasTurbo(s.induction) && this.turbine < 0.78)
            this.turbine = approach(this.turbine, 0.78, dt, 0.22)
        }
      }
      // Exhaust recovery and wheel assist can overlap. Report actual net
      // battery flow (positive = discharge), including the final partial tick.
      const previousBattery = this.battery
      this.battery = clamp(previousBattery + (harvest - deploy) * dt / kjMax)
      this.ersPower = (previousBattery - this.battery) * kjMax / dt
    } else {
      this.ersPower = 0
    }
    this.hp = this.torque * this.rpm / 7120.91
    const heat = this.load * rev * (16 + 14 * Math.max(0, this.boost - 0.85) + knock * 7.5 + 68 * lean) +
      (this.antiLag ? 46 : this.twoStep ? 11 : 0)
    const heatFactor=(hw?.radiator ? .52 : 1)*(1+.85*(1-h.radiator))
    const targetTemp = 85 + Math.max(1.5, heat*heatFactor - Math.min(15, this.speed * 0.07))
    const tempTau = this.temp < 82 ? 12 : targetTemp < this.temp ? (hw?.radiator ? 7.5 : 9.5) : 14
    const block=s.engineering?.block
    this.temp = approach(this.temp, targetTemp, dt*(block===1?1.06:block===2?.94:1), tempTau)
    if (s.damage) {
      const stockBoost=hasTurbo(car.stock.induction)?car.stock.boost:0
      const overheat=Math.max(0,this.temp-114)/12
      const overboost=Math.max(0,this.boost-(hw?.piston ? 2.15 : Math.max(1.75,stockBoost+.2)))*.6
      // Short, mild detonation costs less life than sustained high-load knock.
      // Keep severe detonation and heat fully destructive.
      const stress=overheat+knock*.38*(.45+.55*clamp(knock/3))+overboost+clamp((sys.egt-1020)/140)
      // There is no passive wear at a safe limiter. Load on each system
      // depends on different failure mechanisms, not a shared HP pool.
      h.piston=clamp(h.piston-dt*stress**2*(hw?.piston ? .0045 : .019)/this.structure.piston)
      const safeBottom=Math.max(1.45,stockBoost+.15)
      const rodBoost=Math.max(0,this.boost-(hw?.rod ? 2.15 : safeBottom))*this.load
      const crankBoost=Math.max(0,this.boost-(hw?.crank ? 2.15 : safeBottom))*this.load
      h.rod=clamp(h.rod-dt*rodBoost**2*rev*(hw?.rod ? .004 : .016)/this.structure.rod)
      h.crank=clamp(h.crank-dt*crankBoost**2*rev**2*(hw?.crank ? .0035 : .013)/this.structure.crank)
      if(sys.oilTemp>140 || sys.odometer>500)
        h.crank=clamp(h.crank-dt*rev*(.008*clamp((sys.oilTemp-140)/30)**2+.000006*clamp((sys.odometer-500)/1200)))
      if(float && !this.lockup && this.rpm<=this.redline+35){
        h.valves=clamp(h.valves-dt*float**2*.067)
        h.camshaft=clamp(h.camshaft-dt*float*.019)
      }
      if(hasTurbo(s.induction)){
        // A tired bearing cannot make commanded boost. It can still
        // overspeed as the wastegate stays shut trying to reach the target.
        const demand=targetBar*this.load*clamp(Math.max(this.turbine,this.secondary)*3)
        const baseTurbo=Math.max(1.06,stockBoost-.32)
        const excess=Math.max(0,Math.max(demand,this.boost)-(hw?.turbo ? baseTurbo+.3 : baseTurbo)-.72*s.size)
        // Progressive bearing stress keeps moderate tunes usable for repeated
        // pulls while a small turbo at maximum pressure can still seize.
        const heatLoad=excess**2*(.2+.8*clamp(excess/.8)**2)+(this.antiLag ? .06 : 0)
        h.turbo=clamp(h.turbo-dt*heatLoad*(hw?.turbo ? .015 : .094))
        if(h.turbo<.12&&heatLoad>0)h.turbo=0 // bearing seizure
        if(hw?.controller)h.controller=clamp(h.controller-dt*heatLoad*.009)
      }
      const icLoad=Math.max(0,this.boost-(hw?.intercooler ? 2.15 : safeBottom))*this.load
      if(this.boost>0)h.intercooler=clamp(h.intercooler-dt*icLoad**2*(hw?.intercooler ? .003 : .014))
      h.radiator=clamp(h.radiator-dt*overheat**2*(hw?.radiator ? .003 : .011))
      h.injectors=clamp(h.injectors-dt*Math.max(0,flow/injector-1)*.024)
      h.pump=clamp(h.pump-dt*Math.max(0,flow/pump-1)*.022)
      // Turbo failure loses pressure. Only internal failures seize the motor.
      this.wear=Math.max(this.wear,1-h.piston,1-h.rod,1-h.crank,1-h.valves,1-h.camshaft)
      if (this.wear >= 1) {
        this.stop()
        return
      }
    }
    if (mode === 'road') this.road(dt, pedal, paddles, fullManual)
    else this.unloaded(dt, open, mode === 'dyno')
  }

  // manual controls gear selection. fullManual additionally gives the driver
  // direct clutch control, including the possibility of stalling at a stop.
  step(dt: number, pedal: number, mode: Mode, brake = 0, manual = false, clutch = 0, fullManual = false) {
    if (!this.running || !(dt > 0) || !Number.isFinite(dt)) return
    this.buildCycle()
    this.brake = clamp(brake)
    this.clutch = clamp(clutch)
    const count = Math.ceil(dt * 180)
    for (let i = 0; i < count && this.running; i++) this.tick(dt / count, clamp(pedal), mode, manual, fullManual)
    this.updatePhase()
  }
}
