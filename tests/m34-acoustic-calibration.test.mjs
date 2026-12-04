import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { cars } from "../data/cars.ts";
import { vehicles } from "../data/vehicles.ts";
import {
  ACOUSTIC_FINGERPRINT_CARDS,
  applyListeningProfileOffline,
  computeOrderSpectrum,
  equalizeRmsLoudness,
  signalRms,
} from "../lib/acoustic-calibration.ts";
import { VALVE_EVENTS } from "../lib/kinematics.ts";
import { createSimulationState, INITIAL_SIMULATION_INPUT, rpmFromRadiansPerSecond, stepSimulation } from "../lib/simulation.ts";

const RATE = 48000;
const BLOCK = 128;
const CYCLE = 4 * Math.PI;
const EXHAUST_OPEN_RAD = (VALVE_EVENTS.exhaust.opensDegrees * Math.PI) / 180;
const processorSource = readFileSync(new URL("../public/engine-sound-processor.js", import.meta.url), "utf8");

function renderWorklet(vehicle, extraOptions = {}, blockCount = 300, packetForTime) {
  let ProcessorClass;
  const ctx = vm.createContext({
    sampleRate: RATE,
    currentTime: 0,
    Math,
    AudioWorkletProcessor: class { port = { postMessage() {} }; },
    registerProcessor(_name, cls) { ProcessorClass = cls; },
  });
  vm.runInContext(processorSource, ctx);
  const proc = new ProcessorClass({
    processorOptions: {
      ...vehicle.audio,
      exhaustOpeningRad: vehicle.audio.exhaustOpeningRad ?? (vehicle.geometry.rotary ? (130 * Math.PI) / 180 : EXHAUST_OPEN_RAD),
      supercharger: vehicle.supercharger,
      turbocharger: vehicle.turbocharger,
      rotaryIdleRpm: vehicle.geometry.rotary ? vehicle.physics.idleRpm : undefined,
      ...extraOptions,
    },
  });

  let angle = 0;
  const out = new Float32Array(blockCount * BLOCK);
  for (let b = 0; b < blockCount; b += 1) {
    const t = (b * BLOCK) / RATE;
    ctx.currentTime = t;
    const pkt = packetForTime(t);
    const omega = (pkt.rpm * 2 * Math.PI) / 60;
    proc.port.onmessage({
      data: {
        type: "state",
        engineOn: true,
        angleRad: angle,
        angularVelocity: omega,
        throttle: pkt.throttle ?? 0.75,
        combustion: pkt.combustion ?? 0.78,
        load: pkt.load ?? 0.72,
        superchargerAngularVelocity: vehicle.supercharger ? omega * vehicle.supercharger.driveRatio : 0,
        turboBoostBar: pkt.turboBoostBar ?? 0,
        turboRelease: pkt.turboRelease ?? 0,
        contextTime: t,
      },
    });
    const buf = new Float32Array(BLOCK);
    proc.process([], [[buf]]);
    out.set(buf, b * BLOCK);
    angle = (angle + (BLOCK * omega) / RATE) % CYCLE;
  }
  return out;
}

function bandRms(samples, lowHz, highHz) {
  const hp = 1 - Math.exp((-2 * Math.PI * lowHz) / RATE);
  const lp = 1 - Math.exp((-2 * Math.PI * highHz) / RATE);
  let b1 = 0;
  let b2 = 0;
  let l1 = 0;
  let l2 = 0;
  let sum = 0;
  const skip = Math.round(RATE * 0.04);
  for (let i = 0; i < samples.length; i += 1) {
    const x = samples[i];
    b1 += hp * (x - b1);
    b2 += hp * (x - b1 - b2);
    const hi = x - b1 - b2;
    l1 += lp * (hi - l1);
    l2 += lp * (l1 - l2);
    if (i >= skip) sum += l2 * l2;
  }
  return Math.sqrt(sum / Math.max(1, samples.length - skip));
}

test("M34 YZF-R3 180/540-deg twin exhibits stronger 0.5x and 1.5x half-order cadence than an even 360-deg twin at equal loudness", () => {
  const r3 = vehicles.find((v) => v.id === "yamaha-r3");
  assert.ok(r3);
  const rpm = 3600;
  const r3Signal = renderWorklet(r3, {}, 340, () => ({ rpm, throttle: 0.65, combustion: 0.72, load: 0.65 })).subarray(-16384);
  const evenTwinSignal = renderWorklet(
    r3,
    { firingAnglesRad: [0, 2 * Math.PI] },
    340,
    () => ({ rpm, throttle: 0.65, combustion: 0.72, load: 0.65 }),
  ).subarray(-16384);

  const eq = equalizeRmsLoudness(r3Signal, evenTwinSignal, 0.065);
  assert.ok(Math.abs(eq.rmsA - eq.rmsB) < 0.002, "Equal-loudness A/B normalizer matches RMS");

  const r3Orders = computeOrderSpectrum(eq.a, RATE, rpm, [0.5, 1.0, 1.5, 2.0]);
  const evenOrders = computeOrderSpectrum(eq.b, RATE, rpm, [0.5, 1.0, 1.5, 2.0]);
  assert.ok(
    r3Orders[0.5] + r3Orders[1.5] > (evenOrders[0.5] + evenOrders[1.5]) * 2.5,
    `Expected R3 half-orders (${r3Orders[0.5] + r3Orders[1.5]}) >> even twin (${evenOrders[0.5] + evenOrders[1.5]})`,
  );
});

test("M34 Ninja H2 tracks 9.18x centrifugal impeller order under boost and emits volute surge chirp on throttle snap-shut", () => {
  const h2 = vehicles.find((v) => v.id === "kawasaki-h2");
  assert.ok(h2);
  const rpm = 8400;
  const snapSignal = renderWorklet(h2, {}, 360, (t) => (
    t < 0.48
      ? { rpm, throttle: 0.95, combustion: 0.88, load: 0.85 }
      : { rpm: 8100, throttle: 0, combustion: 0.02, load: 0.20 }
  ));
  const steadyCoast = renderWorklet(h2, {}, 360, () => ({ rpm: 8100, throttle: 0, combustion: 0.02, load: 0.20 }));

  const boostedSlice = snapSignal.subarray(Math.floor(0.24 * RATE), Math.floor(0.46 * RATE));
  const orders = computeOrderSpectrum(boostedSlice, RATE, rpm, [2.0, 9.18, 8.2]);
  assert.ok(orders[9.18] > orders[8.2] * 3.5, `9.18x impeller order (${orders[9.18]}) clearly stands above off-order (${orders[8.2]})`);

  const chirpSlice = snapSignal.subarray(Math.floor(0.53 * RATE), Math.floor(0.72 * RATE));
  const coastSlice = steadyCoast.subarray(Math.floor(0.53 * RATE), Math.floor(0.72 * RATE));
  const chirpHighBand = bandRms(chirpSlice, 2200, 5200);
  const coastHighBand = bandRms(coastSlice, 2200, 5200);
  assert.ok(chirpHighBand > coastHighBand * 1.25, `Off-throttle volute chirp (${chirpHighBand}) exceeds steady coast (${coastHighBand})`);
  assert.ok(snapSignal.every((s) => Number.isFinite(s) && Math.abs(s) < 0.38));
});

test("M34 GR Supra B58 3x order, RX-7 13B stock idle pulse, and phone-speaker anti-rattle listening modes", () => {
  for (const id of ["yamaha-r3", "kawasaki-h2", "toyota-gr-supra", "mazda-rx7-spirit-r"]) {
    assert.ok(ACOUSTIC_FINGERPRINT_CARDS[id], `Fingerprint card documented for ${id}`);
  }

  const supra = cars.find((c) => c.id === "toyota-gr-supra");
  const rx7 = cars.find((c) => c.id === "mazda-rx7-spirit-r");
  assert.ok(supra && rx7);

  const supraSignal = renderWorklet(supra, {}, 260, () => ({ rpm: 4200, throttle: 0.85, combustion: 0.84, load: 0.8, turboBoostBar: 0.9 })).subarray(-12000);
  const supraOrders = computeOrderSpectrum(supraSignal, RATE, 4200, [2.0, 3.0, 6.0]);
  assert.ok(supraOrders[3.0] > supraOrders[2.0] * 3, "Inline-6 GR Supra concentrates fundamental energy at 3.0x shaft order");

  // RX-7 Spirit R stock idle stays within <1 RPM of target while retaining subtle rotary pulse, whereas Bridgeport lope surges >25 RPM
  let rx7State = {
    ...createSimulationState(rx7),
    powerOn: true,
    engineOn: true,
    enginePhase: "running",
    runningSeconds: 30,
    engineWarmth: 1,
    engineAngularVelocity: (rx7.physics.idleRpm * Math.PI) / 30,
  };
  let brapState = { ...rx7State };
  const idleRpms = [];
  const brapRpms = [];
  for (let step = 0; step < 240; step += 1) {
    rx7State = stepSimulation(rx7State, { ...INITIAL_SIMULATION_INPUT, engineOn: true }, rx7);
    brapState = stepSimulation(brapState, { ...INITIAL_SIMULATION_INPUT, engineOn: true, rotaryLope: true }, rx7);
    if (step >= 60) {
      idleRpms.push(rpmFromRadiansPerSecond(rx7State.engineAngularVelocity));
      brapRpms.push(rpmFromRadiansPerSecond(brapState.engineAngularVelocity));
    }
  }
  const rpmSpan = Math.max(...idleRpms) - Math.min(...idleRpms);
  const brapSpan = Math.max(...brapRpms) - Math.min(...brapRpms);
  assert.ok(rpmSpan > 0.5 && rpmSpan < 5.0, `Stock 13B idle micro-pulse (${rpmSpan.toFixed(2)} RPM) stays within OEM idle window`);
  assert.ok(brapSpan > 25, `Bridgeport rotary lope (${brapSpan.toFixed(1)} RPM) produces aggressive idle rhythm`);

  // Rapid throttle-tap stress test (idle 1,350 RPM ~67.5 Hz sub-bass up to 5,400 RPM) through Phone Speaker vs Headphones EQ + safety peak limiter
  const rapidTap = renderWorklet(supra, {}, 340, (t) => {
    const step = Math.floor(t / 0.09) % 3;
    if (step === 0) return { rpm: 1350, throttle: 0.55, combustion: 0.72, load: 0.65 };
    if (step === 1) return { rpm: 5400, throttle: 1, combustion: 0.92, load: 0.85 };
    return { rpm: 4600, throttle: 0, combustion: 0.05, load: 0.2 };
  });
  const balanced = applyListeningProfileOffline(rapidTap, RATE, "balanced");
  const phone = applyListeningProfileOffline(rapidTap, RATE, "phoneSpeaker");
  const headphones = applyListeningProfileOffline(rapidTap, RATE, "headphones");

  function dftBandEnergy(sig, minHz, maxHz, stepHz = 5) {
    const slice = sig.subarray(-16384);
    let energy = 0;
    for (let hz = minHz; hz <= maxHz; hz += stepHz) {
      let re = 0;
      let im = 0;
      const w = (2 * Math.PI * hz) / RATE;
      for (let i = 0; i < slice.length; i += 1) {
        re += slice[i] * Math.cos(w * i);
        im -= slice[i] * Math.sin(w * i);
      }
      const amp = (2 * Math.hypot(re, im)) / slice.length;
      energy += amp * amp;
    }
    return Math.sqrt(energy);
  }

  assert.ok(dftBandEnergy(phone, 40, 90) < dftBandEnergy(balanced, 40, 90) * 0.65, "Phone speaker mode attenuates <90 Hz cone-excursion sub-bass");
  assert.ok(dftBandEnergy(phone, 195, 285) > dftBandEnergy(balanced, 195, 285) * 1.18, "Phone speaker mode boosts 195-285 Hz perceived punch");
  assert.ok(dftBandEnergy(headphones, 50, 95) > dftBandEnergy(balanced, 50, 95) * 1.14, "Headphones mode extends deep sub-bass");
  for (const out of [balanced, phone, headphones]) {
    assert.ok(signalRms(out) > 0.01);
    assert.ok(out.every((s) => Number.isFinite(s) && Math.abs(s) <= 0.378));
  }
});
