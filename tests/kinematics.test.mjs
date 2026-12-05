import assert from "node:assert/strict";
import test from "node:test";
import { vehicles } from "../data/vehicles.ts";
import { getEnginePose, getRotaryPose, getTrochoidPoint } from "../lib/kinematics.ts";

for (const vehicle of vehicles) {
  if (vehicle.geometry.rotary) continue;
  test(`${vehicle.name}: piston stroke and rod length hold through a full cycle`, () => {
    const { strokeM, rodLengthM } = vehicle.geometry;
    const firingAngles = vehicle.geometry.cylinderFiringAnglesRad ?? vehicle.audio.firingAnglesRad;
    for (const [index, firingAngle] of firingAngles.entries()) {
      const atTop = getEnginePose(vehicle, firingAngle).cylinders[index];
      const atBottom = getEnginePose(vehicle, firingAngle + Math.PI).cylinders[index];
      assert.ok(Math.abs(atTop.pistonYM - atBottom.pistonYM - strokeM) < 1e-12);
    }
    for (let step = 0; step < 24; step += 1) {
      const angle = step / 24 * 4 * Math.PI;
      const pose = getEnginePose(vehicle, angle);
      assert.ok(Math.abs(pose.camAngleRad - angle / 2) < 1e-12);
      for (const cylinder of pose.cylinders) {
        const distance = Math.hypot(cylinder.pistonYM - cylinder.crankPinYM, cylinder.crankPinZM);
        assert.ok(Math.abs(distance - rodLengthM) < 1e-12);
      }
    }
    assert.deepEqual(getEnginePose(vehicle, 4 * Math.PI), getEnginePose(vehicle, 0));
  });
}

test("720-degree cycle, cylinder offset and indicative valves use the firing phase", () => {
  const [r15, r3] = vehicles;
  assert.deepEqual([0, 1, 2, 3].map((turn) => getEnginePose(r15, turn * Math.PI).cylinders[0].stroke),
    ["power", "exhaust", "intake", "compression"]);
  const [first, second] = getEnginePose(r3, Math.PI).cylinders;
  assert.equal(first.stroke, "exhaust");
  assert.equal(second.stroke, "power");
  assert.equal(second.crankAngleRad, 0);
  assert.equal(second.intakeLiftM, 0);
  assert.ok(first.exhaustLiftM > 0);
  assert.ok(getEnginePose(r15, 2.5 * Math.PI).cylinders[0].intakeLiftM > 0);
  assert.equal(getEnginePose(r15, 2.5 * Math.PI, 6500).vvaMode, "low");
  assert.equal(getEnginePose(r15, 2.5 * Math.PI, 9500).vvaMode, "high");
  assert.ok(
    getEnginePose(r15, 2.5 * Math.PI, 9500).cylinders[0].intakeLiftM
      > getEnginePose(r15, 2.5 * Math.PI, 6500).cylinders[0].intakeLiftM,
  );
  const unknownVva = { ...r15, geometry: { ...r15.geometry, vva: { switchRpm: null, highIntakeLiftM: 0.0076 } } };
  assert.equal(getEnginePose(unknownVva, 2.5 * Math.PI, 9500).vvaMode, "unknown");
  assert.equal(getEnginePose(r3, 2.5 * Math.PI).vvaMode, null);
});

test("the cutaway spark cue follows each cylinder's firing TDC", () => {
  const [, r3] = vehicles;
  const atSecondFire = getEnginePose(r3, Math.PI).cylinders;
  assert.equal(atSecondFire[0].ignitionGlow, 0);
  assert.equal(atSecondFire[1].ignitionGlow, 1);
  assert.equal(atSecondFire[1].stroke, "power");
  assert.ok(getEnginePose(r3, Math.PI + Math.PI / 16).cylinders[1].ignitionGlow > 0);
  assert.equal(getEnginePose(r3, Math.PI + Math.PI / 4).cylinders[1].ignitionGlow, 0);
});

test("the VTEC lift in the cutaway follows the supplied engagement", () => {
  const [vehicle] = vehicles;
  const { geometry } = vehicle;
  const example = { ...vehicle, geometry: { ...geometry, vtec: {
    switchRpm: 5500, highIntakeLiftM: geometry.intakeLiftM * 1.4, highExhaustLiftM: geometry.exhaustLiftM * 1.3,
  } } };
  for (const [angle, lift] of [[Math.PI * 2.5, "intakeLiftM"], [Math.PI * 1.5, "exhaustLiftM"]]) {
    const values = [0, 0.5, 1].map((engagement) => getEnginePose(example, angle, 6500, engagement).cylinders[0][lift]);
    assert.ok(values[0] < values[1] && values[1] < values[2]);
    assert.ok(Math.abs((values[0] + values[2]) / 2 - values[1]) < 1e-12);
  }
});

const renesisGeometry = { rotors: 2, eccentricityM: 0.015, rotorRadiusM: 0.105, rotorWidthM: 0.080 };

test("RENESIS rotor centers orbit opposite one another and turn at one third of shaft speed", () => {
  const shaftAngle = 0.7;
  const [first, second] = getRotaryPose(renesisGeometry, shaftAngle);
  const [advanced] = getRotaryPose(renesisGeometry, shaftAngle + 1.2);
  assert.ok(Math.abs(Math.hypot(first.centerXM, first.centerYM) - renesisGeometry.eccentricityM) < 1e-12);
  assert.ok(Math.abs(first.centerXM + second.centerXM) < 1e-12);
  assert.ok(Math.abs(first.centerYM + second.centerYM) < 1e-12);
  assert.ok(Math.abs(second.angleRad - first.angleRad - Math.PI / 3) < 1e-12);
  assert.ok(Math.abs(advanced.angleRad - first.angleRad - 0.4) < 1e-12);
});

test("rotary apexes track the trochoid and remain visually aligned across a shared 720° wrap", () => {
  const { rotorRadiusM, eccentricityM } = renesisGeometry;
  function apexes({ centerXM, centerYM, angleRad }) {
    return Array.from({ length: 3 }, (_, index) => {
      const angle = angleRad + index * 2 * Math.PI / 3;
      const x = centerXM + rotorRadiusM * Math.cos(angle);
      const y = centerYM + rotorRadiusM * Math.sin(angle);
      const housing = getTrochoidPoint(angle, rotorRadiusM, eccentricityM);
      assert.ok(Math.hypot(x - housing.x, y - housing.y) < 1e-12);
      return { x, y };
    });
  }
  for (let step = 0; step < 24; step += 1) {
    const shaftAngle = step * Math.PI / 6;
    const initial = getRotaryPose(renesisGeometry, shaftAngle);
    const wrapped = getRotaryPose(renesisGeometry, shaftAngle + 4 * Math.PI);
    for (const [index, rotor] of initial.entries()) {
      const previousApexes = apexes(rotor);
      const nextApexes = apexes(wrapped[index]);
      for (const { x, y } of previousApexes) {
        assert.ok(nextApexes.some((next) => Math.hypot(x - next.x, y - next.y) < 1e-12));
      }
    }
  }
});

test("flatplane and crossplane layouts drive their cylinders in physical order", () => {
  const r6 = vehicles.find(({ id }) => id === "yamaha-r6");
  const r1 = vehicles.find(({ id }) => id === "yamaha-r1");
  const [outerLeft, innerLeft, innerRight, outerRight] = getEnginePose(r6, 0).cylinders;
  assert.equal(outerLeft.pistonYM, outerRight.pistonYM);
  assert.equal(innerLeft.pistonYM, innerRight.pistonYM);
  assert.ok(outerLeft.pistonYM > innerLeft.pistonYM);
  const firingOrder = r1.audio.firingAnglesRad.map((angle) =>
    getEnginePose(r1, angle + 1e-6).cylinders.findIndex((cylinder) => cylinder.crankAngleRad < 2e-6) + 1,
  );
  assert.deepEqual(firingOrder, [1, 3, 2, 4]);
});
