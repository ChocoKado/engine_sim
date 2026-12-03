import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { simulateOpponentDragRun } from "../lib/drag-race.ts";
import { resolvePixelVehicleSpec } from "../lib/pixel-art.ts";
import { createSimulationState, INITIAL_SIMULATION_INPUT, stepSimulation } from "../lib/simulation.ts";
import { applyTuningBuild, countUpgradedParts, STOCK_TUNING_BUILD } from "../lib/vehicle-builds.ts";

test("M33 Workshop UI replaces iOS-overflowing native selects with clickable game part cards", () => {
  const workshopSource = readFileSync(new URL("../components/TuningWorkshopPanel.tsx", import.meta.url), "utf8");
  assert.equal(
    workshopSource.includes("<select"),
    false,
    "TuningWorkshopPanel must not use native <select> dropdowns that overflow grid columns on iOS Safari",
  );
});

test("M33 expanded 10-category build upgrades grip, cooling, titanium exhaust, and max turbo power", () => {
  const hellcat = cars.find((c) => c.id === "dodge-challenger-hellcat");
  assert.ok(hellcat);

  const stockRun = simulateOpponentDragRun(hellcat);
  const slickBuild = applyTuningBuild(hellcat, {
    ...STOCK_TUNING_BUILD,
    tireCompound: "dragRadial",
  });
  const slickRun = simulateOpponentDragRun(slickBuild);
  assert.equal(slickBuild.physics.gripMultiplier, 1.32);
  assert.ok(
    slickRun.zeroTo100Seconds !== null && stockRun.zeroTo100Seconds !== null
      && slickRun.zeroTo100Seconds < stockRun.zeroTo100Seconds - 0.25,
    `Drag radials improve Hellcat 0-100 from ${stockRun.zeroTo100Seconds}s to ${slickRun.zeroTo100Seconds}s`,
  );

  const fullBuildSpec = {
    ...STOCK_TUNING_BUILD,
    ecuTier: "motecM1",
    forcedInductionTier: "diamondTurbo",
    intakeExhaustTier: "titanium",
    internalsTier: "strokerRace",
    intercoolerTier: "raceCore",
    tireCompound: "dragRadial",
    weightTier: "tubeChassis",
    nosTier: "demon250",
    finalDriveScale: 1.05,
    stanceLevel: "slammed",
    rimStyle: "te37Bronze",
    paintPreset: "midnightPurple",
    wingStyle: "gtWing",
  };
  assert.equal(countUpgradedParts(fullBuildSpec), 10, "Counts all 10 upgraded tuning categories");

  const supra = cars.find((c) => c.id === "toyota-supra-a80");
  assert.ok(supra);
  const tunedSupra = applyTuningBuild(supra, fullBuildSpec);
  assert.ok(tunedSupra.physics.peakPowerPs > supra.physics.peakPowerPs * 2.2, "Full M33 build more than doubles Supra HP");
  assert.ok(tunedSupra.physics.curbMassKg < supra.physics.curbMassKg * 0.80, "Tube chassis + titanium exhaust cuts >20% mass");
  assert.ok(tunedSupra.audio.pulseDecayMs < supra.audio.pulseDecayMs, "Titanium exhaust sharpens acoustic pulse decay");
  assert.equal(tunedSupra.physics.coolingMultiplier, 1.48, "Race intercooler/radiator boosts thermal cooling");

  // Verify Race Core radiator keeps coolant cooler during high-speed load after heat soak!
  let stockHot = { ...createSimulationState(supra), powerOn: true, engineOn: true, enginePhase: "running", engineWarmth: 1, gear: 4, vehicleSpeed: 42, wheelAngularVelocity: 42 / supra.physics.rollingRadiusM, coolantTempC: 108 };
  let cooledHot = { ...stockHot };
  for (let step = 0; step < 240; step += 1) {
    stockHot = stepSimulation(stockHot, { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 0.35 }, supra);
    cooledHot = stepSimulation(cooledHot, { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 0.35 }, tunedSupra);
  }
  assert.ok(cooledHot.coolantTempC < stockHot.coolantTempC - 1.2, "Upgraded radiator sheds heat faster at speed");
});

test("M33 pixel visual customization applies stance drop, rims, paint, wings, titanium tip, and slicks", () => {
  const r34 = cars.find((c) => c.id === "nissan-skyline-gtr-r34");
  assert.ok(r34);

  const customBuild = {
    ...STOCK_TUNING_BUILD,
    intakeExhaustTier: "titanium",
    intercoolerTier: "raceCore",
    tireCompound: "dragRadial",
    stanceLevel: "slammed",
    rimStyle: "te37Bronze",
    paintPreset: "midnightPurple",
    wingStyle: "ducktail",
  };
  const tunedR34 = applyTuningBuild(r34, customBuild);
  const pixelSpec = resolvePixelVehicleSpec(tunedR34, customBuild);

  assert.equal(pixelSpec.bodyHex, "#5b21b6", "Midnight Purple paint applied");
  assert.equal(pixelSpec.rimHex, "#b45309", "TE37 Bronze rim color applied");
  assert.equal(pixelSpec.rideDropPx, 3, "Slammed air suspension lowers ride height by 3px");
  assert.equal(pixelSpec.hasDucktail, true, "Custom ducktail spoiler applied");
  assert.equal(pixelSpec.hasBigWing, false, "Default GT-R wing replaced by selected ducktail");
  assert.equal(pixelSpec.hasTitaniumTip, true, "Burnt-blue titanium exhaust tip enabled");
  assert.equal(pixelSpec.hasDragSlicks, true, "Mickey drag slick sidewall enabled");
  assert.equal(pixelSpec.hasFrontIntercooler, true, "Front-mount intercooler core visible");
});
