import assert from "node:assert/strict";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { enduranceCars } from "../data/endurance-cars.ts";
import { formulaOneCars } from "../data/formula-one.ts";
import { vehicles } from "../data/vehicles.ts";
import { simulateOpponentDragRun } from "../lib/drag-race.ts";
import {
  computeBenchmarkAudit,
  computeGearRatioTable,
  parseVehicleVersionMeta,
  simulateTopSpeedKmh,
  SPEED_BENCHMARKS,
} from "../lib/gear-drop-audit.ts";
import { createSimulationState, INITIAL_SIMULATION_INPUT, rpmFromRadiansPerSecond, stepSimulation } from "../lib/simulation.ts";
import { enqueueShift, getOverallRatio } from "../lib/transmission.ts";

test("M35 gear ratio table computes exact monotonic RPM drops, rev-match targets, and safe downshift speeds across all terrestrial vehicles", () => {
  const allVehicles = [...vehicles, ...cars, ...formulaOneCars, ...enduranceCars];
  for (const vehicle of allVehicles) {
    const table = computeGearRatioTable(vehicle);
    assert.equal(table.length, vehicle.gears, `${vehicle.id} gear row count matches gears`);

    for (let i = 0; i < table.length; i += 1) {
      const row = table[i];
      assert.ok(row.overallRatio > 0, `${vehicle.id} gear ${row.gear} overall ratio > 0`);
      assert.ok(row.speedAtCutoffKmh >= row.speedAtRedlineKmh - 0.1, `${vehicle.id} cutoff speed >= redline speed`);
      if (i < table.length - 1) {
        const nextRow = table[i + 1];
        assert.ok(row.overallRatio > nextRow.overallRatio, `${vehicle.id} gear ${row.gear} taller next gear`);
        assert.ok(row.upshiftLandingRpm !== null && row.upshiftLandingRpm < vehicle.physics.referenceRpm);
        assert.ok(row.upshiftDropRpm !== null && row.upshiftDropRpm > 150);
        assert.ok(row.upshiftDropPct !== null && row.upshiftDropPct > 4 && row.upshiftDropPct < 55);
      } else {
        assert.equal(row.upshiftLandingRpm, null);
      }
      if (i > 0) {
        assert.ok(row.downshiftRevMatchRpm !== null && row.downshiftRevMatchRpm > row.downshiftFromCornerRpm);
        assert.ok(row.safeDownshiftMaxKmh !== null && Math.abs(row.safeDownshiftMaxKmh - table[i - 1].speedAtCutoffKmh) < 0.05);
      } else {
        assert.equal(row.downshiftRevMatchRpm, null);
      }
    }
  }
});

test("M35 actual simulated MT upshift and rev-match downshift match theoretical gear-ratio drop table", () => {
  const r3 = vehicles.find((v) => v.id === "yamaha-r3");
  assert.ok(r3);
  const table = computeGearRatioTable(r3);
  const g2Row = table[1]; // 2nd gear -> 3rd gear upshift

  // Put R3 in 2nd gear coupled at referenceRpm and upshift to 3rd
  const startOmega = (r3.physics.referenceRpm * Math.PI) / 30;
  const wheelOmega = startOmega / getOverallRatio(r3, 2);
  let state = enqueueShift(
    {
      ...createSimulationState(r3),
      powerOn: true,
      engineOn: true,
      enginePhase: "running",
      engineWarmth: 1,
      shiftMode: "MT",
      gear: 2,
      engineAngularVelocity: startOmega,
      wheelAngularVelocity: wheelOmega,
      vehicleSpeed: wheelOmega * r3.physics.rollingRadiusM,
    },
    1,
  );
  for (let tick = 0; tick < 45; tick += 1) {
    state = stepSimulation(state, { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 0.7 }, r3);
  }
  assert.equal(state.gear, 3);
  const landedRpm = rpmFromRadiansPerSecond(state.engineAngularVelocity);
  assert.ok(
    Math.abs(landedRpm - (g2Row.upshiftLandingRpm ?? 0)) < 480,
    `Simulated 2->3 RPM (${Math.round(landedRpm)}) aligns closely with gear-ratio prediction (${g2Row.upshiftLandingRpm})`,
  );
});

test("M35 speed benchmark audit reports year, market, governor status, and bounded top-speed error", () => {
  const checkedIds = ["yamaha-r3", "kawasaki-zx10r", "toyota-gr-supra", "cadillac-v-series-r", "ferrari-499p"];
  const catalog = [...vehicles, ...cars, ...formulaOneCars, ...enduranceCars];

  for (const id of checkedIds) {
    const vehicle = catalog.find((v) => v.id === id);
    assert.ok(vehicle, `Found ${id}`);
    assert.ok(SPEED_BENCHMARKS[id], `Benchmark entry exists for ${id}`);
    const meta = parseVehicleVersionMeta(vehicle, false);
    assert.ok(meta.yearBasis.length > 0 && meta.marketBasis.length > 0 && meta.limiterStatus.length > 0);

    const run = simulateOpponentDragRun(vehicle, false);
    const simTop = simulateTopSpeedKmh(vehicle, false);
    const audit = computeBenchmarkAudit(vehicle, {
      simulatedTopKmh: simTop,
      simulatedZeroTo100S: run.zeroTo100Seconds,
      simulatedQuarterMileS: run.quarterMileSeconds,
    });
    assert.ok(audit.topSpeedErrorPct !== null && Math.abs(audit.topSpeedErrorPct) < 6, `${id} top speed error within 6%: ${audit.topSpeedErrorPct}%`);
  }
});
