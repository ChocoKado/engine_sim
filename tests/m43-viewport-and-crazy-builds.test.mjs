import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { vehicles } from "../data/vehicles.ts";
import { getPartPrice, totalBuildValue } from "../lib/career-mode.ts";
import { ENGINE_SWAP_OPTIONS } from "../lib/engine-swaps.ts";
import { decodeGhostCode, encodeGhostCode } from "../lib/ghost-code.ts";
import { resolvePixelVehicleSpec, resolvePixelViewport } from "../lib/pixel-art.ts";
import { INITIAL_SIMULATION_INPUT, createSimulationState, stepSimulation } from "../lib/simulation.ts";
import {
  STOCK_TUNING_BUILD,
  applyTuningBuild,
  computePerformanceRating,
  getBuildDurability,
  nosShotPsFor,
} from "../lib/vehicle-builds.ts";

test("M43 single-screen 100dvh stylesheet enforces grid scene cards and zero-scroll viewport", () => {
  const viewportCss = readFileSync(new URL("../app/game-viewport.css", import.meta.url), "utf8");
  assert.match(viewportCss, /html,\s*body\s*\{[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden;/s);
  assert.match(
    viewportCss,
    /\.panel\.garage-showroom-card,\s*\.panel\.dyno-stage-card,\s*\.panel\.garage-bay-card,\s*\.panel\.dyno-chart-card\s*\{\s*display:\s*grid;/s,
  );
  assert.match(viewportCss, /\.panel\.cockpit-arena\s*\{\s*display:\s*grid;/s);

  const stageCss = readFileSync(new URL("../components/PixelStage.module.css", import.meta.url), "utf8");
  assert.match(stageCss, /\.wrap\s*\{[^}]*min-height:\s*4\.2rem;/s);
  assert.match(stageCss, /aspect-ratio:\s*auto;/);
});

test("M43 pixel viewport keeps car, Pro-Mod blower, and wheelie bar visible across mobile landscape and ultrawide desktop", () => {
  for (const [cssW, cssH] of [[390, 165], [844, 88], [932, 74], [1440, 260], [1920, 320], [2560, 180]]) {
    const view = resolvePixelViewport(cssW, cssH);
    assert.ok(Math.abs(view.width / view.height - cssW / cssH) < 0.03, `aspect preserved for ${cssW}x${cssH}`);
    // Player car in Race/Garage spans x ~ [88 - 28 (wheelie bar), 122 + 70] = [60, 192], y ~ [56 (blower/wing), 98 (ground)].
    assert.ok(view.left <= 58 && view.left + view.width >= 198, `horizontal car bounds visible at ${cssW}x${cssH}`);
    assert.ok(view.top <= 44 && view.top + view.height === 112, `vertical roof & ground visible at ${cssW}x${cssH}`);
  }
});

test("M43 expands engine swaps to 9 wild donors including 787B 4-rotor, Ferrari F2004 V10, Hellcat V8, and Chiron W16", () => {
  assert.equal(ENGINE_SWAP_OPTIONS.length, 9);
  const ae86 = cars.find((c) => c.id === "toyota-ae86-itb");
  assert.ok(ae86);

  const f1Ae86 = applyTuningBuild(ae86, { ...STOCK_TUNING_BUILD, engineSwapId: "f2004-v10" });
  assert.equal(f1Ae86.physics.fuelCutRpm, 19000);
  assert.equal(f1Ae86.audio.firingAnglesRad.length, 10);

  const rotaryAe86 = applyTuningBuild(ae86, { ...STOCK_TUNING_BUILD, engineSwapId: "r26b" });
  assert.equal(rotaryAe86.geometry.rotary?.rotors, 4);

  const w16Ae86 = applyTuningBuild(ae86, { ...STOCK_TUNING_BUILD, engineSwapId: "chiron-w16" });
  assert.ok(w16Ae86.physics.peakPowerPs >= 1490);
  assert.ok(getPartPrice("engineSwapId", "chiron-w16") > getPartPrice("engineSwapId", "2jz"));
});

test("M43 crazy Pro-Mod parts synchronize physics, acoustics, pixel visuals, and ES1 ghost-code round-trip", () => {
  const sti22b = cars.find((c) => c.id === "subaru-impreza-22b-sti");
  const hayabusa = vehicles.find((v) => v.id === "suzuki-hayabusa");
  assert.ok(sti22b && hayabusa);

  // Equal-length race header tames Subaru boxer runnerImbalance!
  assert.ok((sti22b.audio.exhaustBody.runnerImbalance ?? 0) > 0.3);
  const equalSti = applyTuningBuild(sti22b, { ...STOCK_TUNING_BUILD, intakeExhaustTier: "equalLength" });
  assert.ok((equalSti.audio.exhaustBody.runnerImbalance ?? 1) < 0.08);

  // Crazy build with Chiron W16 + Bang-Bang ECU + Pro-Mod Blower + Hood-Exit Chimney + NHRA Wrinkle Slicks + Quad Plasma NOS
  const crazyBuild = {
    ...STOCK_TUNING_BUILD,
    engineSwapId: "chiron-w16",
    ecuTier: "bangBangAntiLag",
    forcedInductionTier: "proModBlower",
    intakeExhaustTier: "hoodExit",
    internalsTier: "boostBlock",
    intercoolerTier: "iceTank",
    tireCompound: "proDragWrinkle",
    weightTier: "carbonShell",
    nosTier: "purgeQuad",
    stanceLevel: "dragRake",
    paintPreset: "chameleon",
    wingStyle: "timeAttackAero",
  };

  const monster = applyTuningBuild(sti22b, crazyBuild);
  assert.equal(monster.supercharger?.whineStyle, "roots");
  assert.ok((monster.turbocharger?.maxBoostBar ?? 0) >= 3.0);
  assert.equal(nosShotPsFor(monster, "purgeQuad"), 480);
  assert.equal(nosShotPsFor(hayabusa, "purgeQuad"), 145);
  assert.ok(getBuildDurability(crazyBuild) > 1.4, "boostBlock offsets bangBangAntiLag durability penalty");
  assert.equal(computePerformanceRating(monster, "purgeQuad").tier, "X");
  assert.ok(totalBuildValue(crazyBuild) > 200000);

  const pixel = resolvePixelVehicleSpec(monster, crazyBuild);
  assert.equal(pixel.hasGiantProBlower, true);
  assert.equal(pixel.hasHoodExitPipe, true);
  assert.equal(pixel.hasWheelieBar, true);
  assert.equal(pixel.hasDragSlicks, true);
  assert.equal(pixel.hasFrontIntercooler, true);
  assert.equal(pixel.hasTimeAttackAero, true);
  assert.equal(pixel.nosFlameMode, "plasma");
  assert.equal(pixel.highlightHex, "#2dd4bf", "chameleon paint uses cyan-emerald iridescent highlight");
  assert.ok(pixel.rakePitchDeg < 0);

  // Twincharger equips both supercharger + turbocharger on an NA chassis
  const gr86 = cars.find((c) => c.id === "toyota-gr86");
  assert.ok(gr86);
  const twinGr86 = applyTuningBuild(gr86, { ...STOCK_TUNING_BUILD, forcedInductionTier: "twincharged" });
  assert.ok(twinGr86.supercharger && twinGr86.turbocharger);

  // Wet surface traction: rainCompetition beats proDragWrinkle on wet asphalt in 120 Hz simulation
  const wetRainCar = applyTuningBuild(gr86, { ...STOCK_TUNING_BUILD, forcedInductionTier: "goldTurbo", tireCompound: "rainCompetition" });
  const wetDragCar = applyTuningBuild(gr86, { ...STOCK_TUNING_BUILD, forcedInductionTier: "goldTurbo", tireCompound: "proDragWrinkle" });
  const simInput = { ...INITIAL_SIMULATION_INPUT, engineOn: true, shiftMode: "AT", throttle: 1, advancedTraction: true, wetSurface: true };
  let sRain = createSimulationState(wetRainCar);
  let sDrag = createSimulationState(wetDragCar);
  for (let i = 0; i < 360; i += 1) {
    sRain = stepSimulation(sRain, simInput, wetRainCar);
    sDrag = stepSimulation(sDrag, simInput, wetDragCar);
  }
  assert.ok(sRain.vehicleSpeed > sDrag.vehicleSpeed, "Competition rain tire accelerates faster than drag wrinkle slick in heavy rain");

  // ES1 Ghost Code lossless round-trip for all new M43 parts & visual presets
  const code = encodeGhostCode(sti22b, crazyBuild);
  const decoded = decodeGhostCode(code);
  assert.deepEqual(decoded.build, crazyBuild);
});
