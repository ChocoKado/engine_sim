import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { vehicles } from "../data/vehicles.ts";
import { getEnginePose } from "../lib/kinematics.ts";
import { createSimulationState, INITIAL_SIMULATION_INPUT, stepSimulation } from "../lib/simulation.ts";

const catalog = [...cars, ...vehicles];
const ids = ["toyota-ae86-itb", "mitsubishi-lancer-evo-vi-tme", "mazda-rx7-fc3s", "yamaha-r7-ow02", "honda-rc211v"];

test("M42 presets are in the playable catalog and accelerate with their own gear stacks", () => {
  const modelRows = readFileSync(new URL("../data/MODEL_CATALOG.csv", import.meta.url), "utf8").split(/\r?\n/);
  const input = { ...INITIAL_SIMULATION_INPUT, engineOn: true, shiftMode: "AT", throttle: 1 };

  for (const [index, id] of ids.entries()) {
    const matches = catalog.filter((vehicle) => vehicle.id === id);
    assert.equal(matches.length, 1, id);
    assert.equal(modelRows.filter((row) => row.startsWith(`${id},`)).length, 1, id);
    const [vehicle] = matches;
    const gearCount = index < 3 ? 5 : 6;
    assert.equal(vehicle.gears, gearCount, id);
    assert.equal(vehicle.physics.gearRatios.length, gearCount, id);
    assert.ok(vehicle.physics.gearRatios.every((ratio, gear, stack) => ratio > 0 && (gear === 0 || ratio < stack[gear - 1])), id);

    let state = createSimulationState(vehicle);
    for (let tick = 0; tick < 1200; tick += 1) {
      state = stepSimulation(state, input, vehicle);
      assert.ok(Number.isFinite(state.engineAngularVelocity) && Number.isFinite(state.vehicleSpeed), id);
    }
    assert.ok(state.vehicleSpeed > 25, id);
    assert.ok(state.gear > 1 && state.gear <= gearCount, id);
  }
});

test("M42 engine and transmission variants keep their defining hardware", () => {
  const [ae86, evo, fc, ow02] = ids.map((id) => catalog.find((vehicle) => vehicle.id === id));
  assert.equal(ae86.physics.fuelCutRpm, 10200);
  assert.equal(ae86.physics.finalDriveRatio, 4.3);
  assert.equal(ae86.audio.intakeGain, 1.42);
  assert.equal(evo.physics.peakTorqueNm, 373);
  assert.equal(evo.turbocharger.turbineCount, 1);
  assert.equal(fc.geometry.rotary.rotors, 2);
  assert.equal(fc.turbocharger.turbineCount, 1);
  assert.equal(fc.audio.firingAnglesRad.length, 4);
  assert.equal(ow02.displacementCc, 749);
  assert.equal(ow02.physics.curbMassKg, 207);
  assert.deepEqual(ow02.physics.gearRatios, [38 / 17, 36 / 19, 35 / 21, 33 / 23, 31 / 24, 27 / 23]);
});

test("M42 RC211V audio and cylinder pose share the factory V5 firing order", () => {
  const rc211v = vehicles.find(({ id }) => id === "honda-rc211v");
  const degrees = (radians) => Math.round(radians * 1800 / Math.PI) / 10;
  const phases = rc211v.audio.firingAnglesRad.map(degrees);
  const gaps = phases.map((phase, index) => (phases[index + 1] ?? 720) - phase);
  assert.deepEqual(gaps, [75.5, 104.5, 180, 75.5, 284.5]);
  assert.equal(degrees(rc211v.geometry.bankAngleRad), 75.5);
  assert.deepEqual(rc211v.audio.exhaustBanks, [1, 0, 0, 1, 0]);
  // The geometry lists the front bank (#1, #3, #5) and then the rear bank (#2, #4).
  const cylinderOrder = [3, 2, 1, 4, 0];
  for (const [pulse, angle] of rc211v.audio.firingAnglesRad.entries()) {
    const { cylinders } = getEnginePose(rc211v, angle + 1e-6);
    const cylinder = cylinderOrder[pulse];
    assert.equal(cylinders.length, 5);
    assert.ok(cylinders[cylinder].ignitionGlow > 0.99);
    assert.equal(cylinders[cylinder].stroke, "power");
    assert.equal(cylinders.filter(({ ignitionGlow }) => ignitionGlow > 0).length, 1);
  }
});
