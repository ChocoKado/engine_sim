import assert from "node:assert/strict";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { vehicles } from "../data/vehicles.ts";
import { opponentElapsedSeconds, simulateOpponentDragRun } from "../lib/drag-race.ts";
import {
  createSimulationState,
  INITIAL_PERFORMANCE_TIMER,
  INITIAL_SIMULATION_INPUT,
  stepSimulation,
} from "../lib/simulation.ts";
import { enqueueShift, getOverallRatio } from "../lib/transmission.ts";
import {
  applyTuningBuild,
  computePerformanceRating,
  nosShotPsFor,
  STOCK_TUNING_BUILD,
} from "../lib/vehicle-builds.ts";

const radiansPerSecondFromRpm = (rpm) => rpm * Math.PI / 30;

test("M30 opponent clock holds for staging and runs independently after green", () => {
  const run = { ...INITIAL_PERFORMANCE_TIMER, elapsedSeconds: 2.5 };
  assert.equal(opponentElapsedSeconds(run, undefined, 2000), 2.5);
  assert.equal(opponentElapsedSeconds(run, null, 2000), 0);
  assert.equal(opponentElapsedSeconds(run, 1000, 1110), 0);
  assert.ok(Math.abs(opponentElapsedSeconds(INITIAL_PERFORMANCE_TIMER, 1000, 1615) - 0.5) < 1e-9);

  const challenger = cars.find((vehicle) => vehicle.id === "dodge-challenger-hellcat");
  assert.ok(challenger);
  const dry = simulateOpponentDragRun(challenger);
  const wet = simulateOpponentDragRun(challenger, true);
  assert.notEqual(dry, wet);
  assert.equal(simulateOpponentDragRun(challenger), dry);
  assert.ok(wet.zeroTo100Seconds > dry.zeroTo100Seconds);
});

test("M30 iconic vehicles: Triumph Daytona Moto2 765, Subaru 22B-STi UEL Boxer, and Bugatti Chiron W16", () => {
  const daytona = vehicles.find((v) => v.id === "triumph-daytona-moto2-765");
  assert.ok(daytona, "Triumph Daytona Moto2 765 exists in motorcycles catalog");
  assert.equal(daytona.audio.firingAnglesRad.length, 3, "120-degree inline-triple has 3 cylinders");

  const sti22b = cars.find((c) => c.id === "subaru-impreza-22b-sti");
  assert.ok(sti22b, "Subaru Impreza 22B-STi exists in road cars catalog");
  assert.ok(sti22b.audio.exhaustBody.runnerImbalance >= 0.35, "22B-STi carries UEL header boxer rumble runnerImbalance");
  assert.ok(sti22b.turbocharger && sti22b.turbocharger.maxBoostBar >= 0.9, "22B-STi is turbocharged");

  const chiron = cars.find((c) => c.id === "bugatti-chiron");
  assert.ok(chiron, "Bugatti Chiron exists in road cars catalog");
  assert.equal(chiron.audio.firingAnglesRad.length, 16, "Chiron W16 has 16 firing events per 720-deg cycle");
  assert.equal(chiron.turbocharger?.turbineCount, 4, "Chiron uses quad-turbocharger configuration");
  assert.equal(chiron.physics.peakPowerPs, 1500);
  const chironPi = computePerformanceRating(chiron, "none");
  assert.equal(chironPi.tier, "X", "1500 PS Bugatti Chiron earns X-class rating");
});

test("M30 PCR Tuning Workshop upgrades HP, RPM ceiling, PI class, and 0-400m drag time", () => {
  const gr86 = cars.find((c) => c.id === "toyota-gr86");
  assert.ok(gr86);
  assert.equal(gr86.turbocharger, undefined);
  const stockRating = computePerformanceRating(gr86, "none");
  const stockRun = simulateOpponentDragRun(gr86);

  const maxBuild = {
    ...STOCK_TUNING_BUILD,
    ecuTier: "vxFlux",
    forcedInductionTier: "goldTurbo",
    internalsTier: "billet",
    weightTier: "stage2",
    nosTier: "demon250",
    finalDriveScale: 1.06,
    boostTrimBar: 0.25,
    customLaunchRpm: 6200,
  };
  const builtGr86 = applyTuningBuild(gr86, maxBuild);
  const builtRating = computePerformanceRating(builtGr86, maxBuild.nosTier);
  const builtRun = simulateOpponentDragRun(builtGr86);

  assert.ok(builtGr86.physics.peakPowerPs > gr86.physics.peakPowerPs * 1.6, "Gold Turbo + Billet + ECU dramatically boosts HP");
  assert.ok(builtGr86.physics.fuelCutRpm >= gr86.physics.fuelCutRpm + 1200, "VX Flux ECU raises fuel cut by +1200 RPM");
  assert.ok(builtGr86.turbocharger && builtGr86.turbocharger.maxBoostBar > 1.3, "NA car receives Gold Turbo boost");
  assert.ok(builtRating.score > stockRating.score + 200, "PI score jumps significantly");
  assert.ok(
    builtRun.quarterMileSeconds !== null && stockRun.quarterMileSeconds !== null
      && builtRun.quarterMileSeconds < stockRun.quarterMileSeconds - 1.5,
    `Built quarter-mile (${builtRun.quarterMileSeconds}s) beats stock (${stockRun.quarterMileSeconds}s) by >1.5s`,
  );

  const inGear = {
    ...createSimulationState(builtGr86), engineOn: true, powerOn: true, gear: 4,
    engineAngularVelocity: radiansPerSecondFromRpm(5200), engineWarmth: 1,
  };
  const wideOpen = { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1 };
  const atBoost = stepSimulation({ ...inGear, turboBoostBar: builtGr86.turbocharger.maxBoostBar }, wideOpen, builtGr86);
  const noBoost = stepSimulation(inGear, wideOpen, builtGr86);
  assert.ok(atBoost.engineTorqueNm > noBoost.engineTorqueNm * 1.2, "tuned turbo torque develops as boost builds");
});

test("M30 NOS injection boosts acceleration and drains the bottle, burnout heats coolant, and wet reduces grip", () => {
  const supra = cars.find((c) => c.id === "toyota-supra-a80");
  assert.ok(supra);
  const nosShot = nosShotPsFor(supra, "demon250");
  assert.ok(nosShot >= 180);

  const baseRunning = {
    ...createSimulationState(supra),
    powerOn: true,
    engineOn: true,
    enginePhase: "running",
    engineWarmth: 1,
    gear: 3,
    vehicleSpeed: 28,
    wheelAngularVelocity: 28 / supra.physics.rollingRadiusM,
    engineAngularVelocity: radiansPerSecondFromRpm(5200),
  };

  let dryState = baseRunning;
  let nosState = baseRunning;
  for (let i = 0; i < 120; i += 1) {
    dryState = stepSimulation(dryState, { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1 }, supra);
    nosState = stepSimulation(
      nosState,
      { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1, nosActive: true, nosShotPs: nosShot },
      supra,
    );
  }
  assert.ok(nosState.nosInjecting, "NOS actively injects at WOT in 3rd gear");
  assert.ok(nosState.nosBottlePct < 100, "NOS bottle depletes while spraying");
  assert.ok(nosState.vehicleSpeed > dryState.vehicleSpeed + 0.6, "NOS produces faster in-gear acceleration");
  const bottlePct = nosState.nosBottlePct;
  const atCut = { ...nosState, engineAngularVelocity: radiansPerSecondFromRpm(supra.physics.fuelCutRpm) };
  const nosInCut = stepSimulation(atCut, { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1, nosActive: true, nosShotPs: nosShot }, supra);
  assert.equal(nosInCut.nosInjecting, false);
  assert.equal(nosInCut.nosBottlePct, bottlePct);
  const stopped = { ...nosState, gear: 0, vehicleSpeed: 0, wheelAngularVelocity: 0 };
  const withEngineOn = stepSimulation(stopped, { ...INITIAL_SIMULATION_INPUT, engineOn: true }, supra);
  assert.equal(withEngineOn.nosBottlePct, bottlePct, "stopping without switching off does not refill the bottle");
  const withEngineOff = stepSimulation(stopped, INITIAL_SIMULATION_INPUT, supra);
  assert.equal(withEngineOff.nosBottlePct, 100, "a parked ignition cycle refills the arcade bottle");

  // Stationary burnout heats coolant significantly faster than idle.
  let burnoutState = { ...createSimulationState(supra), powerOn: true, engineOn: true, enginePhase: "running", engineWarmth: 1, gear: 1, engineAngularVelocity: radiansPerSecondFromRpm(6000) };
  const startTemp = burnoutState.coolantTempC;
  for (let i = 0; i < 480; i += 1) {
    burnoutState = stepSimulation(
      burnoutState,
      { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1, burnoutMode: true, advancedTraction: true },
      supra,
    );
  }
  assert.ok(burnoutState.coolantTempC > startTemp + 8, `Coolant heated from ${startTemp}C to ${burnoutState.coolantTempC}C during burnout`);

  // Wet surface causes noticeably higher wheelspin on RWD launch than dry asphalt.
  const hellcat = cars.find((c) => c.id === "dodge-challenger-hellcat");
  assert.ok(hellcat);
  let dryLaunch = { ...createSimulationState(hellcat), powerOn: true, engineOn: true, enginePhase: "running", gear: 1, vehicleSpeed: 4, wheelAngularVelocity: 4 / hellcat.physics.rollingRadiusM, engineAngularVelocity: radiansPerSecondFromRpm(4500) };
  let wetLaunch = { ...dryLaunch };
  for (let i = 0; i < 60; i += 1) {
    dryLaunch = stepSimulation(dryLaunch, { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 0.72, advancedTraction: true, tcsEnabled: false }, hellcat);
    wetLaunch = stepSimulation(wetLaunch, { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 0.72, advancedTraction: true, wetSurface: true, tcsEnabled: false }, hellcat);
  }
  assert.ok(wetLaunch.tireSlipRatio >= dryLaunch.tireSlipRatio && wetLaunch.vehicleSpeed < dryLaunch.vehicleSpeed, "Wet road reduces grip and launch speed");

});

test("M30 manual blip responds in-ratio change and rear chirp requires an actual MT downshift", () => {
  const supra = cars.find((c) => c.id === "toyota-supra-a80");
  assert.ok(supra);
  const fromGear = 3;
  const wheelSpeed = 31 / supra.physics.rollingRadiusM;
  const running = {
    ...createSimulationState(supra), powerOn: true, engineOn: true, enginePhase: "running",
    shiftMode: "MT", gear: fromGear, vehicleSpeed: 31, wheelAngularVelocity: wheelSpeed,
    engineAngularVelocity: wheelSpeed * getOverallRatio(supra, fromGear),
  };
  const input = { ...INITIAL_SIMULATION_INPUT, engineOn: true, manualBlipChallenge: true };
  let coasting = { ...running, engineAngularVelocity: radiansPerSecondFromRpm(2200) };
  let unblipped = enqueueShift(running, -1);
  let blipped = enqueueShift(running, -1);
  let maxChirp = 0;
  let maxBlipGain = 0;
  for (let step = 0; step < 40; step += 1) {
    coasting = stepSimulation(coasting, input, supra);
    assert.equal(coasting.rearLockChirp, 0);
    unblipped = stepSimulation(unblipped, input, supra);
    blipped = stepSimulation(blipped, { ...input, throttle: step >= 4 && step < 11 ? 1 : 0 }, supra);
    maxChirp = Math.max(maxChirp, unblipped.rearLockChirp);
    maxBlipGain = Math.max(maxBlipGain, blipped.engineAngularVelocity - unblipped.engineAngularVelocity);
  }
  assert.equal(unblipped.gear, 2);
  assert.ok(maxChirp > 0.1, `Expected rear-tire chirp after the downshift, got ${maxChirp}`);
  assert.ok(maxBlipGain > radiansPerSecondFromRpm(300), "manual throttle raises RPM while the clutch is disengaged");
});
