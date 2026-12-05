import assert from "node:assert/strict";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { vehicles } from "../data/vehicles.ts";
import { INITIAL_CAREER_STATE, purchaseOrEquipPart } from "../lib/career-mode.ts";
import { ENGINE_SWAP_OPTIONS } from "../lib/engine-swaps.ts";
import { computeGearRatioTable } from "../lib/gear-drop-audit.ts";
import { INITIAL_SIMULATION_INPUT, createSimulationState, stepSimulation } from "../lib/simulation.ts";
import { SimulationSession } from "../lib/simulation-session.ts";
import { getOverallRatio } from "../lib/transmission.ts";
import { STOCK_TUNING_BUILD, applyTuningBuild, getGearRatioBounds } from "../lib/vehicle-builds.ts";

const host = cars.find((vehicle) => vehicle.id === "toyota-gr86");

test("swaps transfer the donor's engine, induction and voice while retaining the host transmission", () => {
  for (const { id, vehicle: donor } of ENGINE_SWAP_OPTIONS) {
    const swapped = applyTuningBuild(host, { ...STOCK_TUNING_BUILD, engineSwapId: id });
    assert.equal(swapped.id, host.id);
    assert.equal(swapped.engineSourceId, donor.id);
    assert.equal(swapped.physics.referenceRpm, donor.physics.referenceRpm);
    assert.equal(swapped.physics.peakTorqueNm, donor.physics.peakTorqueNm);
    assert.equal(swapped.audio, donor.audio);
    assert.equal(swapped.geometry, donor.geometry);
    assert.equal(swapped.supercharger, donor.supercharger);
    assert.equal(swapped.turbocharger, donor.turbocharger);
    assert.equal(swapped.physics.gearRatios, host.physics.gearRatios);
    assert.equal(getOverallRatio(swapped, 1), getOverallRatio(host, 1));
    assert.equal(swapped.physics.rollingRadiusM, host.physics.rollingRadiusM);
    assert.notEqual(swapped.physics.curbMassKg, host.physics.curbMassKg);
    let state = createSimulationState(swapped);
    const input = { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 0.8 };
    for (let tick = 0; tick < 120; tick += 1) state = stepSimulation(state, input, swapped);
    assert.ok(state.engineOn && Number.isFinite(state.engineAngularVelocity));
    assert.equal(state.engineSourceId, donor.id);
  }
  const bike = vehicles[0];
  assert.equal(applyTuningBuild(bike, { ...STOCK_TUNING_BUILD, engineSwapId: "13b" }), bike);
  assert.equal(applyTuningBuild(host, STOCK_TUNING_BUILD), host);
});

test("individual ratios change the theoretical shift curve and the simulation, for six and eight gears", () => {
  const eightSpeed = cars.find((vehicle) => vehicle.gears === 8);
  assert.ok(eightSpeed);
  for (const base of [host, eightSpeed]) {
    const { max } = getGearRatioBounds(base, 0, base);
    const modified = applyTuningBuild(base, { ...STOCK_TUNING_BUILD, gearRatios: [max] });
    const originalRows = computeGearRatioTable(base);
    const modifiedRows = computeGearRatioTable(modified);
    assert.equal(modifiedRows.length, base.gears);
    assert.ok(modifiedRows[0].speedAtRedlineKmh < originalRows[0].speedAtRedlineKmh);
    assert.ok(modifiedRows[0].upshiftLandingRpm < originalRows[0].upshiftLandingRpm);
    assert.equal(modifiedRows[1].overallRatio, originalRows[1].overallRatio);
    assert.equal(getOverallRatio(modified, 1), modifiedRows[0].overallRatio);
    const rejected = applyTuningBuild(base, { ...STOCK_TUNING_BUILD, gearRatios: [NaN, Infinity, -0.5] });
    assert.equal(rejected, base);
  }
  assert.equal(applyTuningBuild(host, { ...STOCK_TUNING_BUILD, gearRatios: [2.54, 2.90] }), host);
});

test("simulation session resets changing the engine of the same chassis, and a career donor is charged once", () => {
  const session = new SimulationSession(host, "stock", {});
  session.dispatch({ type: "ignition" }, 0);
  for (let time = 100; time <= 1000; time += 100) session.advance(time);
  assert.ok(session.readUpdate(1000).state.engineOn);
  const swapped = applyTuningBuild(host, { ...STOCK_TUNING_BUILD, engineSwapId: "13b" });
  session.dispatch({ type: "configure", vehicle: swapped, configurationKey: "13b", settings: {} }, 1000);
  const after = session.readUpdate(1000);
  assert.equal(after.state.engineOn, false);
  assert.equal(after.state.engineSourceId, swapped.engineSourceId);
  assert.equal(after.pedalReset, 2);

  const purchase = purchaseOrEquipPart(INITIAL_CAREER_STATE, host.id, "engineSwapId", "13b");
  assert.ok(purchase.ok && purchase.costPaid > 0);
  const remount = purchaseOrEquipPart(purchase.nextCareer, host.id, "engineSwapId", "13b");
  assert.deepEqual(remount, { ok: true, nextCareer: purchase.nextCareer, costPaid: 0 });
});
