import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { enduranceCars } from "../data/endurance-cars.ts";
import { vehicles } from "../data/vehicles.ts";
import { generateEnvironmentIrSamples } from "../lib/acoustic-ir.ts";
import { pickDefaultOpponent, sampleOpponentAtTime, simulateOpponentDragRun } from "../lib/drag-race.ts";
import { advanceFlybyPosition, computeFlybyTelemetry } from "../lib/flyby.ts";

const rate = 48000;
const script = readFileSync(new URL("../public/engine-sound-processor.js", import.meta.url), "utf8");

function rms(samples) {
  return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / Math.max(1, samples.length));
}

function createStereoWorklet(vehicle, extraOptions = {}) {
  let Processor;
  const ctx = vm.createContext({
    sampleRate: rate,
    currentTime: 0,
    Math,
    AudioWorkletProcessor: class { port = { postMessage() {} }; },
    registerProcessor(_name, cls) { Processor = cls; },
  });
  vm.runInContext(script, ctx);
  const proc = new Processor({
    processorOptions: {
      ...vehicle.audio,
      exhaustOpeningRad: (130 * Math.PI) / 180,
      supercharger: vehicle.supercharger,
      turbocharger: vehicle.turbocharger,
      twoStroke: vehicle.twoStroke,
      ...extraOptions,
    },
  });
  let sampleIndex = 0;
  let angle = 0;
  return {
    renderStereo(blocksCount, telemetryFn) {
      const leftOut = [];
      const rightOut = [];
      for (let b = 0; b < blocksCount; b += 1) {
        ctx.currentTime = sampleIndex / rate;
        const packet = typeof telemetryFn === "function" ? telemetryFn(ctx.currentTime) : telemetryFn;
        const omega = ((packet.rpm ?? 6000) * 2 * Math.PI) / 60;
        proc.port.onmessage({
          data: {
            type: "state",
            engineOn: true,
            angleRad: angle,
            angularVelocity: omega,
            superchargerAngularVelocity: vehicle.supercharger ? omega * vehicle.supercharger.driveRatio : undefined,
            throttle: 0.75,
            combustion: 0.8,
            load: 0.75,
            contextTime: ctx.currentTime,
            ...packet,
          },
        });
        const left = new Float32Array(128);
        const right = new Float32Array(128);
        proc.process([], [[left, right]]);
        leftOut.push(...left);
        rightOut.push(...right);
        sampleIndex += 128;
        angle = (angle + (128 * omega) / rate) % (4 * Math.PI);
      }
      return { left: leftOut, right: rightOut };
    },
  };
}

test("M28 stereo acoustic IR environments are finite, decorrelated, and give tunnel the longest reverberant tail", () => {
  const [openL, openR] = generateEnvironmentIrSamples("open", rate);
  const [dynoL, dynoR] = generateEnvironmentIrSamples("dyno", rate);
  const [tunnelL, tunnelR] = generateEnvironmentIrSamples("tunnel", rate);

  for (const ch of [openL, openR, dynoL, dynoR, tunnelL, tunnelR]) {
    assert.ok(ch.length > 1000);
    assert.ok(ch.every((v) => Number.isFinite(v) && Math.abs(v) < 1));
  }
  assert.ok(tunnelL.length > dynoL.length && dynoL.length > openL.length);

  // Stereo decorrelation: Left and Right tunnel reflections must not be identical mono copies.
  const stereoDiff = tunnelL.reduce((sum, v, i) => sum + Math.abs(v - tunnelR[i]), 0) / tunnelL.length;
  assert.ok(stereoDiff > 0.0005, `expected stereo decorrelation in tunnel IR, got ${stereoDiff}`);

  // Late tail energy (200–450 ms window) is substantial in tunnel mode and much tighter in dyno cell.
  const idx200ms = Math.round(0.20 * rate);
  const idx450ms = Math.round(0.45 * rate);
  const tunnelLate = rms(Array.from(tunnelL.subarray(idx200ms, idx450ms)));
  const dynoLate = rms(Array.from(dynoL.subarray(idx200ms, idx450ms)));
  assert.ok(tunnelLate > dynoLate * 2.2, `tunnel late tail (${tunnelLate}) should exceed dyno (${dynoLate})`);
});

test("M28 trackside fly-by computes 343 m/s Doppler shift, pass-by whoosh, and stereo L->R panning", () => {
  const speed300Kmh = 300 / 3.6;
  const approach = computeFlybyTelemetry(-85, speed300Kmh);
  const passCenter = computeFlybyTelemetry(0, speed300Kmh);
  const depart = computeFlybyTelemetry(85, speed300Kmh);

  assert.ok(approach.dopplerRatio > 1.30, `expected >1.30 approach Doppler at 300 km/h, got ${approach.dopplerRatio}`);
  assert.ok(depart.dopplerRatio < 0.82, `expected <0.82 departure Doppler at 300 km/h, got ${depart.dopplerRatio}`);
  assert.ok(Math.abs(passCenter.dopplerRatio - 1) < 0.01);
  assert.ok(passCenter.passWhoosh > 0.75 && approach.passWhoosh < 0.02);
  assert.ok(approach.stereoPan < -0.75 && depart.stereoPan > 0.75);
  assert.ok(approach.frontRearAspect > 0.9 && depart.frontRearAspect < -0.9);
  assert.ok(advanceFlybyPosition(112, 60, 0.2) < -120, "fly-by position wraps cleanly around loop exit");

  const car = enduranceCars.find(({ id }) => id === "mazda-787b");
  const workletApproach = createStereoWorklet(car, { gearWhineGain: 0.088 });
  const appOut = workletApproach.renderStereo(180, {
    rpm: 8500,
    flybyActive: true,
    flybyDelaySeconds: approach.propagationDelaySeconds,
    flybyGain: 0.85,
    flybyAirBrightness: approach.airBrightness,
    stereoPan: approach.stereoPan,
    cameraFrontRear: approach.frontRearAspect,
  });
  const workletDepart = createStereoWorklet(car, { gearWhineGain: 0.088 });
  const depOut = workletDepart.renderStereo(180, {
    rpm: 8500,
    flybyActive: true,
    flybyDelaySeconds: depart.propagationDelaySeconds,
    flybyGain: 0.85,
    flybyAirBrightness: depart.airBrightness,
    stereoPan: depart.stereoPan,
    cameraFrontRear: depart.frontRearAspect,
  });

  const tailSlice = (arr) => arr.slice(-8192);
  assert.ok(rms(tailSlice(appOut.left)) > rms(tailSlice(appOut.right)) * 1.6, "approach pans to left speaker");
  assert.ok(rms(tailSlice(depOut.right)) > rms(tailSlice(depOut.left)) * 1.6, "departure pans to right speaker");
  assert.ok(appOut.left.every((s) => Number.isFinite(s) && Math.abs(s) < 0.38));
  assert.ok(depOut.right.every((s) => Number.isFinite(s) && Math.abs(s) < 0.38));
});

test("M28 3D camera directivity, race straight-cut gearbox whine, and Ducati dry-clutch rattle behave physically", () => {
  const h2r = vehicles.find(({ id }) => id === "kawasaki-h2r");
  const frontCam = createStereoWorklet(h2r).renderStereo(180, { rpm: 11000, throttle: 0.9, cameraFrontRear: 1 });
  const rearCam = createStereoWorklet(h2r).renderStereo(180, { rpm: 11000, throttle: 0.9, cameraFrontRear: -1 });
  const diffEnergy = rms(frontCam.left.slice(-8192).map((v, i) => v - rearCam.left[rearCam.left.length - 8192 + i]));
  assert.ok(diffEnergy > 0.015, `expected distinct front vs rear camera sound field, diff=${diffEnergy}`);

  // Race straight-cut gearbox whine increases when moving at speed in gear vs stationary.
  const proto = enduranceCars.find(({ id }) => id === "porsche-963");
  const moving = createStereoWorklet(proto, { gearWhineGain: 0.125 }).renderStereo(180, {
    rpm: 7200, vehicleSpeed: 68, gear: 5, load: 0.85,
  });
  const stationary = createStereoWorklet(proto, { gearWhineGain: 0.125 }).renderStereo(180, {
    rpm: 7200, vehicleSpeed: 0, gear: 0, load: 0.85,
  });
  const whineDelta = rms(moving.left.slice(-8192).map((v, i) => v - stationary.left[stationary.left.length - 8192 + i]));
  assert.ok(whineDelta > 0.008, `expected audible straight-cut gearbox whine at 245 km/h, delta=${whineDelta}`);

  // Ducati 916 open dry clutch rattles in Neutral (gear 0) and clamps quiet in 1st gear under throttle.
  const ducati916 = vehicles.find(({ id }) => id === "ducati-916");
  const dryNeutral = createStereoWorklet(ducati916, { dryClutch: true }).renderStereo(200, {
    rpm: 1350, throttle: 0, combustion: 0.18, load: 0, gear: 0, shiftCut: 0,
  });
  const wetNeutral = createStereoWorklet(ducati916, { dryClutch: false }).renderStereo(200, {
    rpm: 1350, throttle: 0, combustion: 0.18, load: 0, gear: 0, shiftCut: 0,
  });
  const dryEngaged = createStereoWorklet(ducati916, { dryClutch: true }).renderStereo(200, {
    rpm: 3200, throttle: 0.65, combustion: 0.7, load: 0.6, gear: 1, shiftCut: 0,
  });
  const wetEngaged = createStereoWorklet(ducati916, { dryClutch: false }).renderStereo(200, {
    rpm: 3200, throttle: 0.65, combustion: 0.7, load: 0.6, gear: 1, shiftCut: 0,
  });
  const neutralClatter = rms(dryNeutral.left.slice(-12000).map((v, i) => v - wetNeutral.left[wetNeutral.left.length - 12000 + i]));
  const engagedClatter = rms(dryEngaged.left.slice(-12000).map((v, i) => v - wetEngaged.left[wetEngaged.left.length - 12000 + i]));
  assert.ok(neutralClatter > 0.0025, `Ducati dry clutch should rattle in Neutral: ${neutralClatter}`);
  assert.ok(engagedClatter < neutralClatter * 0.1, "engaged 1st gear clamps dry-clutch plates quiet");
});

test("M28 0-400m drag-race opponent simulator runs on shared 120 Hz physics and ranks vehicles realistically", () => {
  const nsr = vehicles.find(({ id }) => id === "honda-nsr250r-mc28");
  const nsrRival = pickDefaultOpponent(nsr);
  assert.notEqual(nsrRival.id, nsr.id);
  assert.equal(Boolean(nsrRival.twoStroke), true, "2-stroke GP250 defaults to a 2-stroke GP250 rival");

  const r3 = vehicles.find(({ id }) => id === "yamaha-r3");
  const h2r = vehicles.find(({ id }) => id === "kawasaki-h2r");
  const r3Run = simulateOpponentDragRun(r3);
  const h2rRun = simulateOpponentDragRun(h2r);

  assert.ok(r3Run.quarterMileSeconds !== null && h2rRun.quarterMileSeconds !== null);
  assert.ok(h2rRun.quarterMileSeconds < r3Run.quarterMileSeconds - 3.5,
    `H2R (${h2rRun.quarterMileSeconds}s) must beat R3 (${r3Run.quarterMileSeconds}s) by >3.5s in 0-400m`);
  assert.ok(sampleOpponentAtTime(h2rRun, 4.0).distanceM > sampleOpponentAtTime(r3Run, 4.0).distanceM + 25);
});
