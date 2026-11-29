import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { cars } from "../data/cars.ts";
import { vehicles } from "../data/vehicles.ts";
import { createSimulationState, FIXED_STEP_SECONDS, INITIAL_SIMULATION_INPUT, stepSimulation } from "../lib/simulation.ts";
import { computeTrackPilotStep, sampleTrackMapPosition, TRACK_CIRCUITS } from "../lib/track-circuit.ts";
import { enqueueShift } from "../lib/transmission.ts";

const runningBase = { ...INITIAL_SIMULATION_INPUT, engineOn: true };

test("M29 advanced traction models RWD wheelspin on Hellcat while TCS trims slip and cuts cylinders audibly", () => {
  const hellcat = cars.find(({ id }) => id === "dodge-challenger-hellcat");
  function runLaunch(advancedTraction, tcsEnabled) {
    let state = {
      ...createSimulationState(hellcat),
      powerOn: true,
      enginePhase: "running",
      engineOn: true,
      engineWarmth: 1,
      gear: 1,
    };
    let peakSlip = 0;
    let peakTcsCut = 0;
    for (let tick = 0; tick < 180; tick += 1) {
      state = stepSimulation(
        state,
        { ...runningBase, throttle: 1, shiftMode: "MT", advancedTraction, tcsEnabled },
        hellcat,
      );
      peakSlip = Math.max(peakSlip, state.tireSlipRatio);
      peakTcsCut = Math.max(peakTcsCut, state.tcsCut);
    }
    return { state, peakSlip, peakTcsCut };
  }

  const pureRolling = runLaunch(false, false);
  assert.equal(pureRolling.peakSlip, 0, "default pure-rolling mode keeps zero tire slip");
  assert.ok(Math.abs(pureRolling.state.wheelAngularVelocity * hellcat.physics.rollingRadiusM - pureRolling.state.vehicleSpeed) < 1e-6);

  const rawSpin = runLaunch(true, false);
  const tcsControlled = runLaunch(true, true);
  assert.ok(rawSpin.peakSlip > 0.25, `expected strong RWD wheelspin on 707 hp Hellcat, got ${rawSpin.peakSlip}`);
  assert.ok(tcsControlled.peakTcsCut > 0.15, `expected TCS intervention on Hellcat launch, got ${tcsControlled.peakTcsCut}`);
  assert.ok(tcsControlled.peakSlip < rawSpin.peakSlip, "TCS reduces peak wheelspin");

  // Verify TCS cylinder-cut alters exhaust waveform in AudioWorklet while remaining bounded (<0.38).
  const rate = 48000;
  const script = readFileSync(new URL("../public/engine-sound-processor.js", import.meta.url), "utf8");
  function renderTcsAudio(tcsCut) {
    let Processor;
    const ctx = vm.createContext({
      sampleRate: rate,
      currentTime: 0,
      Math,
      AudioWorkletProcessor: class { port = { postMessage() {} }; },
      registerProcessor(_name, cls) { Processor = cls; },
    });
    vm.runInContext(script, ctx);
    const proc = new Processor({ processorOptions: { ...hellcat.audio, exhaustOpeningRad: 2.2, supercharger: hellcat.supercharger } });
    const samples = [];
    let angle = 0;
    const omega = (5200 * 2 * Math.PI) / 60;
    for (let b = 0; b < 140; b += 1) {
      ctx.currentTime = (b * 128) / rate;
      proc.port.onmessage({
        data: {
          type: "state",
          engineOn: true,
          angleRad: angle,
          angularVelocity: omega,
          throttle: 0.9,
          combustion: 0.85,
          load: 0.8,
          tcsCut,
          contextTime: ctx.currentTime,
        },
      });
      const out = new Float32Array(128);
      proc.process([], [[out]]);
      samples.push(...out);
      angle = (angle + (128 * omega) / rate) % (4 * Math.PI);
    }
    return samples;
  }
  const cleanAudio = renderTcsAudio(0);
  const cutAudio = renderTcsAudio(0.65);
  const diff = cutAudio.slice(-4096).reduce((s, v, i) => s + Math.abs(v - cleanAudio[cleanAudio.length - 4096 + i]), 0) / 4096;
  assert.ok(diff > 0.004, `expected audible TCS cylinder-cut texture, diff=${diff}`);
  assert.ok(cutAudio.every((v) => Number.isFinite(v) && Math.abs(v) < 0.38));
});

test("M29 motorcycle Power Wheelie lifts front wheel under hard 1st-gear acceleration and Burnout Line-Lock holds 0 km/h", () => {
  const h2r = vehicles.find(({ id }) => id === "kawasaki-h2r");
  let rawState = {
    ...createSimulationState(h2r),
    powerOn: true,
    enginePhase: "running",
    engineOn: true,
    engineWarmth: 1,
    gear: 1,
    engineAngularVelocity: (7500 * 2 * Math.PI) / 60,
    wheelAngularVelocity: ((45 / 3.6) / h2r.physics.rollingRadiusM),
    vehicleSpeed: 45 / 3.6,
  };
  let tcsState = { ...rawState };
  let maxRawWheelie = 0;
  let maxTcsWheelie = 0;

  for (let tick = 0; tick < 140; tick += 1) {
    rawState = stepSimulation(rawState, { ...runningBase, throttle: 1, advancedTraction: true, tcsEnabled: false }, h2r);
    tcsState = stepSimulation(tcsState, { ...runningBase, throttle: 1, advancedTraction: true, tcsEnabled: true }, h2r);
    maxRawWheelie = Math.max(maxRawWheelie, rawState.wheelieAngleRad);
    maxTcsWheelie = Math.max(maxTcsWheelie, tcsState.wheelieAngleRad);
  }
  assert.ok(maxRawWheelie > 0.20, `expected >11° Power Wheelie on H2R without TCS, got ${maxRawWheelie} rad`);
  assert.ok(maxTcsWheelie <= 0.151 && maxTcsWheelie < maxRawWheelie, "TCS anti-wheelie caps front-wheel lift");

  // Stationary Burnout / Line-Lock: vehicleSpeed stays 0 while rear wheel spins > 70 km/h!
  let burnout = {
    ...createSimulationState(h2r),
    powerOn: true,
    enginePhase: "running",
    engineOn: true,
    engineWarmth: 1,
    gear: 1,
  };
  for (let tick = 0; tick < 160; tick += 1) {
    burnout = stepSimulation(burnout, { ...runningBase, throttle: 1, burnoutMode: true }, h2r);
  }
  assert.equal(burnout.burnoutActive, true);
  assert.equal(burnout.vehicleSpeed, 0);
  assert.equal(burnout.tireSlipRatio, 1);
  assert.ok(burnout.wheelAngularVelocity * h2r.physics.rollingRadiusM * 3.6 > 75, "rear tire spins at high speed during burnout");
});

test("M29 Track Hotlap AI accelerates through gears on straights and brakes with downshifts into hairpins", () => {
  assert.equal(TRACK_CIRCUITS.length, 4);
  for (const circuit of TRACK_CIRCUITS) {
    const [mx, my] = sampleTrackMapPosition(circuit, circuit.lengthM * 0.42);
    assert.ok(mx >= 0 && mx <= 100 && my >= 0 && my <= 100);
  }

  const tsukuba = TRACK_CIRCUITS.find(({ id }) => id === "tsukuba");
  const r6 = vehicles.find(({ id }) => id === "yamaha-r6");
  let state = {
    ...createSimulationState(r6),
    powerOn: true,
    enginePhase: "running",
    engineOn: true,
    engineWarmth: 1,
    gear: 1,
    engineAngularVelocity: (6000 * 2 * Math.PI) / 60,
    wheelAngularVelocity: (18 / r6.physics.rollingRadiusM),
    vehicleSpeed: 18,
  };
  let lapDist = 0;
  let cooldown = 0;
  let sawUpshift = false;
  let sawHeavyBraking = false;
  let sawDownshift = false;

  for (let tick = 0; tick < 120 * 28; tick += 1) {
    cooldown = Math.max(0, cooldown - FIXED_STEP_SECONDS);
    const cmd = computeTrackPilotStep(tsukuba, lapDist, r6, state, cooldown);
    if (cmd.shiftDirection === 1) sawUpshift = true;
    if (cmd.shiftDirection === -1) sawDownshift = true;
    if (cmd.brake > 0.5) sawHeavyBraking = true;
    if (cmd.shiftDirection !== 0) {
      state = enqueueShift({ ...state, shiftMode: "MT" }, cmd.shiftDirection);
      cooldown = cmd.shiftDirection < 0 ? 0.22 : 0.16;
    }
    const prevV = state.vehicleSpeed;
    state = stepSimulation(state, { ...runningBase, shiftMode: "MT", throttle: cmd.throttle, brake: cmd.brake }, r6);
    lapDist += (prevV + state.vehicleSpeed) * 0.5 * FIXED_STEP_SECONDS;
  }

  assert.equal(sawUpshift, true, "AI hotlap upshifts on straight");
  assert.equal(sawHeavyBraking, true, "AI hotlap brakes hard for Tsukuba hairpins");
  assert.equal(sawDownshift, true, "AI hotlap executes rev-matched downshifts on corner entry");
  assert.ok(lapDist > 650, `expected >650m progress on Tsukuba in 28s, got ${lapDist}`);
});
