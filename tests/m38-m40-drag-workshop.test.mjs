import assert from "node:assert/strict";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { overloadWearPerSecond, tireGripForTemperature } from "../lib/drag-conditions.ts";
import { sampleOpponentAtTime } from "../lib/drag-race.ts";
import { decodeGhostCode, encodeGhostCode, MAX_GHOST_CODE_LENGTH } from "../lib/ghost-code.ts";
import { createSimulationState, FIXED_STEP_SECONDS, INITIAL_SIMULATION_INPUT, stepSimulation } from "../lib/simulation.ts";
import { SimulationSession } from "../lib/simulation-session.ts";
import { STOCK_TUNING_BUILD } from "../lib/vehicle-builds.ts";

const gr86 = cars.find((vehicle) => vehicle.id === "toyota-gr86");

test("M38 line-lock raises physical rear tire temperature through the target window, then the tires cool", () => {
  let state = { ...createSimulationState(gr86), gear: 1, powerOn: true, engineOn: true, enginePhase: "running",
    engineAngularVelocity: 350, engineWarmth: 1 };
  const burnout = { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1, burnoutMode: true, dragThermals: true };
  let reachedWindow = false;
  for (let i = 0; i < 2400; i += 1) {
    state = stepSimulation(state, burnout, gr86);
    reachedWindow ||= state.rearTireTempC >= 85 && state.rearTireTempC <= 105;
    assert.equal(state.vehicleSpeed, 0);
  }
  assert.ok(reachedWindow && state.rearTireTempC > 105, `rear tire ended at ${state.rearTireTempC}`);
  assert.ok(tireGripForTemperature(28) < tireGripForTemperature(95));
  assert.ok(tireGripForTemperature(140) < tireGripForTemperature(95));
  const hot = state.rearTireTempC;
  const released = stepSimulation(state, INITIAL_SIMULATION_INPUT, gr86);
  assert.ok(released.vehicleSpeed < 1, "releasing line-lock cannot jump to wheel surface speed");
  for (let i = 0; i < 300; i += 1) state = stepSimulation(state, { ...INITIAL_SIMULATION_INPUT, dragThermals: true }, gr86);
  assert.ok(state.rearTireTempC < hot);
});

test("M38 overload damage is opt-in, forged internals reduce stress, and only servicing clears persisted wear", () => {
  assert.ok(overloadWearPerSecond(3.5, 119, true, 1, 1) > overloadWearPerSecond(3.5, 119, true, 1, 1.55));
  const supra = cars.find((vehicle) => vehicle.id === "toyota-gr-supra");
  const hot = { ...createSimulationState(supra), powerOn: true, engineOn: true, enginePhase: "running",
    engineAngularVelocity: 450, engineWarmth: 1, turboBoostBar: 3.7, coolantTempC: 119, engineServiceWear: 0.9999 };
  const input = { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1 };
  const failed = stepSimulation(hot, { ...input, durabilityStrength: 1 }, supra);
  assert.ok(failed.engineFailed && failed.engineFailureSmoke === 1 && !failed.engineOn);
  assert.equal(stepSimulation(hot, input, supra).engineFailed, false);

  const session = new SimulationSession(gr86, "stock", { serviceWearSeed: 1 });
  assert.ok(session.readUpdate(0).state.engineFailed);
  session.dispatch({ type: "reset" }, 100);
  assert.ok(session.readUpdate(100).state.engineFailed);
  session.dispatch({ type: "repair", requestId: 4 }, 200);
  const repaired = session.readUpdate(200);
  assert.deepEqual(repaired.prepared, { requestId: 4, ready: true });
  assert.equal(repaired.state.engineServiceWear, 0);
  assert.equal(repaired.state.engineFailed, false);
});

test("M40 a Worker session captures a real 400 m pass and the share code reproduces its time, samples and recipe", () => {
  const session = new SimulationSession(gr86, "stock", {});
  session.dispatch({ type: "ignition" }, 0);
  session.dispatch({ type: "shiftMode", mode: "AT" }, 0);
  for (let step = 1; step <= 120; step += 1) session.advance(step * FIXED_STEP_SECONDS * 1000);
  session.dispatch({ type: "prepareDrag", requestId: 1 }, 1000);
  assert.equal(session.readUpdate(1000).prepared.ready, true);
  session.dispatch({ type: "pedal", pedal: "throttle", opening: 1 }, 1000);
  let trace;
  let physical;
  for (let step = 121; step <= 3600 && !trace; step += 1) {
    const stamp = step * FIXED_STEP_SECONDS * 1000;
    session.advance(stamp);
    const update = session.readUpdate(stamp);
    trace = update.completedDrag;
    physical = update.state;
  }
  assert.ok(trace && trace.samples.length > 25);
  assert.equal(trace.timeSeconds, physical.perfTimer.quarterMileSeconds);
  const build = { ...STOCK_TUNING_BUILD, engineSwapId: "13b", gearRatios: [3.43], livery: { raceNumber: 26, underglow: "cyan" } };
  const code = encodeGhostCode(gr86, build, trace, 0.132);
  const ghost = decodeGhostCode(code);
  assert.ok(code.length < MAX_GHOST_CODE_LENGTH);
  assert.equal(ghost.vehicle.engineSourceId, "mazda-rx7-spirit-r");
  assert.equal(ghost.vehicle.physics.gearRatios[0], 3.43);
  assert.deepEqual(ghost.build.livery, build.livery);
  assert.ok(Math.abs(ghost.run.quarterMileSeconds - trace.timeSeconds) <= 0.0005);
  assert.equal(ghost.run.reactionTimeSeconds, 0.132);
  assert.equal(sampleOpponentAtTime(ghost.run, ghost.run.quarterMileSeconds).distanceM, 400);
  assert.ok(sampleOpponentAtTime(ghost.run, ghost.run.quarterMileSeconds - 0.01).distanceM < 400);
  assert.equal(decodeGhostCode(encodeGhostCode(gr86, build)).run, null);
  assert.throws(() => decodeGhostCode(code.slice(0, -3)));
  assert.throws(() => decodeGhostCode(`${code}${"A".repeat(MAX_GHOST_CODE_LENGTH)}`));
  assert.throws(() => encodeGhostCode(gr86, { ...build, gearRatios: [2.54, 2.90] }));
});
