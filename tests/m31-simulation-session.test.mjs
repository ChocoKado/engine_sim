import assert from "node:assert/strict";
import test from "node:test";
import { vehicles } from "../data/vehicles.ts";
import { SimulationSession } from "../lib/simulation-session.ts";
import { FIXED_STEP_SECONDS } from "../lib/simulation.ts";

const r3 = vehicles.find((vehicle) => vehicle.id === "yamaha-r3");
const r15 = vehicles.find((vehicle) => vehicle.id === "yamaha-r15");
const stepMs = FIXED_STEP_SECONDS * 1000;

function advanceInBatches(session, from, until, intervalMs = 100) {
  for (let time = from + intervalMs; time < until; time += intervalMs) session.advance(time);
  session.advance(until);
}

function runningSession(settings = {}) {
  const session = new SimulationSession(r3, "stock", settings);
  session.dispatch({ type: "shiftMode", mode: "AT" }, 0);
  session.dispatch({ type: "ignition" }, 0);
  advanceInBatches(session, 0, 800);
  assert.equal(session.readUpdate(800).state.engineOn, true);
  return session;
}

test("M31 fixed steps and drag launch timing are independent of publishing cadence", () => {
  const frequent = runningSession();
  const batched = runningSession();
  for (const session of [frequent, batched]) {
    session.dispatch({ type: "prepareDrag", requestId: 7 }, 800);
    assert.deepEqual(session.readUpdate(800).prepared, { requestId: 7, ready: true });
    assert.equal(session.readUpdate(800).prepared, undefined);
    session.dispatch({ type: "pedal", pedal: "throttle", opening: 1 }, 800);
  }

  advanceInBatches(frequent, 800, 2200, stepMs);
  advanceInBatches(batched, 800, 2200, 200);
  const first = frequent.readUpdate(2200);
  const second = batched.readUpdate(2200);
  assert.deepEqual(second.state, first.state);
  assert.ok(second.state.vehicleSpeed > 1);
  assert.ok(first.dragLaunchTimestamp > 800 && first.dragLaunchTimestamp < 2200);
  assert.ok(Math.abs(first.dragLaunchTimestamp - second.dragLaunchTimestamp) < 1e-7);

  batched.dispatch({ type: "prepareDrag", requestId: 8 }, 2200);
  const rolling = batched.readUpdate(2200);
  assert.deepEqual(rolling.prepared, { requestId: 8, ready: false });
  assert.equal(rolling.dragLaunchTimestamp, second.dragLaunchTimestamp);
});

test("M31 recording and replay retain the exact trajectory, vehicle configuration and takeover state", () => {
  const session = runningSession();
  session.dispatch({ type: "speedLimit", disabled: true }, 800);
  advanceInBatches(session, 800, 1000);
  session.dispatch({ type: "record" }, 1000);
  session.dispatch({ type: "pedal", pedal: "throttle", opening: 0.8 }, 1000);
  advanceInBatches(session, 1000, 1800);
  session.dispatch({ type: "record" }, 1800);
  const saved = session.readUpdate(1800);
  assert.equal(saved.replayStatus, "idle");
  assert.equal(saved.activeRecordedRun.ticks.length, 96);
  assert.equal(session.readUpdate(1800).activeRecordedRun, undefined);

  session.dispatch({ type: "configure", vehicle: r3, configurationKey: "different-build", settings: {} }, 1800);
  assert.equal(session.readUpdate(1800).activeRecordedRun, null);
  session.dispatch({ type: "replay" }, 1800);
  assert.equal(session.readUpdate(1800).replayStatus, "idle");
  session.dispatch({ type: "configure", vehicle: r3, configurationKey: "stock", settings: {} }, 1800);
  assert.equal(session.readUpdate(1800).activeRecordedRun, saved.activeRecordedRun);

  session.dispatch({ type: "replay" }, 1800);
  advanceInBatches(session, 1800, 2600);
  const replayed = session.readUpdate(2600);
  assert.equal(replayed.replayStatus, "idle");
  assert.deepEqual(replayed.state, saved.state);

  session.dispatch({ type: "shiftMode", mode: "MT" }, 2600);
  session.dispatch({ type: "speedLimit", disabled: false }, 2600);
  session.dispatch({ type: "ignition" }, 2600);
  advanceInBatches(session, 2600, 2700);
  assert.equal(session.readUpdate(2700).state.powerOn, false);
  session.dispatch({ type: "replay" }, 2700);
  advanceInBatches(session, 2700, 2800);
  session.dispatch({ type: "pedal", pedal: "brake", opening: 0.4 }, 2800);
  advanceInBatches(session, 2800, 2900);
  const takeover = session.readUpdate(2900);
  assert.equal(takeover.replayStatus, "idle");
  assert.equal(takeover.state.engineOn, true);
  assert.equal(takeover.state.shiftMode, "AT");
  assert.equal(takeover.state.roadSpeedLimitDisabled, true);
  assert.equal(takeover.state.throttle, 0);
  assert.equal(takeover.state.brake, 0.4);

  session.dispatch({ type: "configure", vehicle: r15, configurationKey: "stock", settings: {} }, 2900);
  const changed = session.readUpdate(2900);
  assert.equal(changed.state.vehicleId, r15.id);
  assert.equal(changed.state.powerOn, false);
  assert.equal(changed.activeRecordedRun, null);
  session.dispatch({ type: "configure", vehicle: r3, configurationKey: "stock", settings: {} }, 2900);
  assert.equal(session.readUpdate(2900).activeRecordedRun, saved.activeRecordedRun);
});

test("M31 suspension discards hidden time and clears held inputs before resuming", () => {
  const session = runningSession({ nosShotPs: 20 });
  session.dispatch({ type: "pedal", pedal: "throttle", opening: 1 }, 800);
  session.dispatch({ type: "pedal", pedal: "brake", opening: 0.1 }, 800);
  session.dispatch({ type: "nos", active: true }, 800);
  session.advance(900);
  const before = session.readUpdate(900);
  assert.equal(before.state.throttle, 1);
  assert.equal(before.nosActive, true);

  session.dispatch({ type: "visibility", visible: false }, 900);
  session.dispatch({ type: "pedal", pedal: "throttle", opening: 1 }, 950);
  session.advance(10000);
  assert.equal(session.readUpdate(10000).state, before.state);
  session.dispatch({ type: "visibility", visible: true }, 10000);
  session.advance(10000 + stepMs);
  const resumed = session.readUpdate(10000 + stepMs);
  assert.equal(resumed.state.throttle, 0);
  assert.equal(resumed.state.brake, 0);
  assert.equal(resumed.nosActive, false);
  assert.equal(resumed.pedalReset, before.pedalReset + 1);
  assert.ok(Math.abs(resumed.state.runningSeconds - before.state.runningSeconds - FIXED_STEP_SECONDS) < 1e-9);
});
