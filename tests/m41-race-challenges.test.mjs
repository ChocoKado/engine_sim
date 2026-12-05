import assert from "node:assert/strict";
import test from "node:test";
import { vehicles } from "../data/vehicles.ts";
import {
  advanceTrafficRun,
  advanceWheelieRun,
  changeTrafficLane,
  createTrafficRun,
  createWheelieRun,
  TRAFFIC_GOAL_M,
  trafficBounty,
} from "../lib/race-challenges.ts";
import { combinePedalOpening, gamepadInputIsNeutral, readStandardGamepad } from "../lib/gamepad-controls.ts";
import { createSimulationState, FIXED_STEP_SECONDS, INITIAL_SIMULATION_INPUT, stepSimulation } from "../lib/simulation.ts";

test("M41 uses independent standard analog triggers and preserves the remaining pedal source on release", () => {
  const pad = {
    connected: true,
    mapping: "standard",
    axes: [0, 0],
    buttons: Array.from({ length: 16 }, () => ({ value: 0 })),
  };
  assert.ok(gamepadInputIsNeutral(readStandardGamepad(pad, 0)));
  pad.buttons[6].value = 0.5;
  pad.buttons[7].value = 0.8;
  pad.buttons[5].value = 1;
  pad.axes[0] = -0.74;
  const analog = readStandardGamepad(pad, 0);
  assert.ok(analog.brake > 0.46 && analog.brake < 0.5);
  assert.ok(analog.throttle > 0.76 && analog.throttle < 0.81);
  assert.equal(analog.upshift, true);
  assert.equal(analog.lane, -1);
  pad.axes[0] = -0.4;
  assert.equal(readStandardGamepad(pad, -1).lane, -1);
  assert.equal(readStandardGamepad(pad, 0).lane, 0);
  assert.equal(combinePedalOpening(0.6, 0), 0.6);
  assert.equal(combinePedalOpening(0, analog.throttle), analog.throttle);
  assert.ok(gamepadInputIsNeutral(readStandardGamepad({ ...pad, connected: false }, -1)));
  assert.ok(gamepadInputIsNeutral(readStandardGamepad({ ...pad, mapping: "" }, -1)));
});

test("M41 close overtakes count unique cars and only valid finishes settle the bounty", () => {
  const encounter = { index: 0, lane: 1, gapM: 16, speedMps: 6, passed: false };
  let pass = { ...createTrafficRun(), cars: [encounter], nextSpawnM: Infinity };
  pass = changeTrafficLane(pass, 1);
  for (let frame = 0; frame < 20; frame += 1) pass = advanceTrafficRun(pass, 25, 0.05);
  assert.equal(pass.status, "running");
  assert.equal(pass.nearMisses, 1);
  assert.equal(pass.combo, 1);
  assert.equal(trafficBounty(pass), 0);

  const car = { ...pass.cars[0], gapM: 1, passed: true };
  const recrossing = advanceTrafficRun({ ...pass, cars: [car] }, 40, 0.05);
  assert.equal(recrossing.nearMisses, pass.nearMisses);

  const moving = advanceTrafficRun({ ...pass, distanceM: TRAFFIC_GOAL_M - 1, cars: [] }, 35, 0.05);
  assert.equal(moving.status, "clear");
  assert.equal(moving.distanceM, TRAFFIC_GOAL_M);
  assert.ok(moving.cruiseM > 0);
  assert.ok(trafficBounty(moving) > 200);
  assert.equal(advanceTrafficRun(moving, 35, 0.05), moving);

  const bumped = advanceTrafficRun({ ...createTrafficRun(), cars: [{ ...encounter, gapM: 4 }] }, 25, 0.05);
  assert.equal(bumped.status, "collision");
  assert.equal(trafficBounty(bumped), 0);
});

test("M41 scores wheelie distance from physical pitch and road speed until landing", () => {
  const h2r = vehicles.find((vehicle) => vehicle.id === "kawasaki-h2r");
  let state = {
    ...createSimulationState(h2r),
    powerOn: true,
    engineOn: true,
    enginePhase: "running",
    engineWarmth: 1,
    gear: 1,
    engineAngularVelocity: 7500 * Math.PI / 30,
    vehicleSpeed: 45 / 3.6,
    wheelAngularVelocity: (45 / 3.6) / h2r.physics.rollingRadiusM,
  };
  const inputs = { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1, advancedTraction: true, tcsEnabled: false };
  let attempt = createWheelieRun();
  for (let tick = 0; tick < 140; tick += 1) {
    state = stepSimulation(state, inputs, h2r);
    attempt = advanceWheelieRun(attempt, state.wheelieAngleRad, state.vehicleSpeed, FIXED_STEP_SECONDS);
    if (attempt.status === "balancing" && attempt.distanceM > 1) break;
  }
  assert.equal(attempt.status, "balancing");
  assert.ok(attempt.distanceM > 1);
  for (let tick = 0; tick < 140; tick += 1) {
    state = stepSimulation(state, { ...inputs, throttle: 0, brake: 0.4 }, h2r);
    attempt = advanceWheelieRun(attempt, state.wheelieAngleRad, state.vehicleSpeed, FIXED_STEP_SECONDS);
  }
  assert.equal(attempt.status, "landed");
  assert.ok(attempt.balanceSeconds > 0);
  assert.equal(advanceWheelieRun(attempt, 0.2, 20, 0.05), attempt);
});
