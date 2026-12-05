import assert from "node:assert/strict";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { formulaOneCars } from "../data/formula-one.ts";
import {
  applyTournamentRoundResult,
  INITIAL_CAREER_STATE,
  openBossCrate,
  sanitizeCareerState,
  TOURNAMENT_CUPS,
} from "../lib/career-mode.ts";
import { resolvePixelVehicleSpec } from "../lib/pixel-art.ts";
import { applyTuningBuild, isStockBuild, STOCK_TUNING_BUILD } from "../lib/vehicle-builds.ts";
import { normalizeVehicleLivery } from "../lib/vehicle-livery.ts";

test("Boss crates are granted once per career cup and one race settles once", () => {
  const [cup] = TOURNAMENT_CUPS;
  const quarter = applyTournamentRoundResult(INITIAL_CAREER_STATE, cup, 0, true, 0.2, "quarter");
  assert.equal(quarter.crateEarned, false);
  const defeat = applyTournamentRoundResult(quarter.nextCareer, cup, 2, false, 0.2, "defeat");
  assert.equal(defeat.crateEarned, false);
  assert.equal(openBossCrate(defeat.nextCareer, cup.id), null);

  const sandbox = applyTournamentRoundResult({ ...defeat.nextCareer, mode: "sandbox" }, cup, 2, true, 0.2, "practice");
  assert.equal(sandbox.crateEarned, false);
  const boss = applyTournamentRoundResult({ ...sandbox.nextCareer, mode: "career" }, cup, 2, true, 0.2, "boss-run");
  assert.equal(boss.crateEarned, true);
  assert.deepEqual(boss.nextCareer.bossCrates, [cup.id]);
  const sameRun = applyTournamentRoundResult(boss.nextCareer, cup, 2, true, 0.2, "boss-run");
  assert.equal(sameRun.nextCareer, boss.nextCareer);
  assert.equal(sameRun.cashEarned, 0);
  const distinctRun = applyTournamentRoundResult(boss.nextCareer, cup, 2, true, 0.2, "new-race");
  assert.equal(distinctRun.crateEarned, false);
  assert.deepEqual(distinctRun.nextCareer.bossCrates, [cup.id]);
});

test("sealed crates and unique collectible ownership survive reload and re-opening is rejected", () => {
  let career = INITIAL_CAREER_STATE;
  const drops = new Set();

  for (const cup of TOURNAMENT_CUPS.slice(0, 4)) {
    const win = applyTournamentRoundResult(career, cup, 2, true, 0.2, `final-${cup.id}`);
    const restored = sanitizeCareerState(JSON.parse(JSON.stringify(win.nextCareer)));
    const crate = openBossCrate(restored, cup.id, 0.5);
    assert.ok(crate);
    if (drops.size < 3) {
      assert.ok(crate.collectible && !drops.has(crate.collectible));
      assert.equal(crate.bonusCash, 0);
      drops.add(crate.collectible);
    } else {
      assert.equal(crate.collectible, null);
      assert.equal(crate.nextCareer.cash - restored.cash, 1500);
    }
    career = sanitizeCareerState(JSON.parse(JSON.stringify(crate.nextCareer)));
    assert.equal(openBossCrate(career, cup.id), null);
    assert.equal(applyTournamentRoundResult(career, cup, 2, true, 0.2, `repeat-${cup.id}`).crateEarned, false);
  }
  assert.equal(career.bossCollectibles.length, 3);
});

test("livery options resolve to distinct pixel layers without changing a vehicle's physics", () => {
  const car = cars.find((vehicle) => vehicle.id === "toyota-gr86");
  assert.ok(car);
  const livery = normalizeVehicleLivery({
    lowerPaint: "crimson",
    stripe: "gold",
    raceNumber: 0,
    yellowHeadlights: true,
    underglow: "cyan",
    collectibles: ["prism-wheels", "gold-manifold", "rainbow-titanium", "prism-wheels", "unreleased"],
  });
  assert.equal(normalizeVehicleLivery({ raceNumber: 100, lowerPaint: "__proto__", underglow: "url(...)" }), undefined);
  assert.equal(livery.collectibles.length, 3);
  const built = { ...STOCK_TUNING_BUILD, livery };
  const spec = resolvePixelVehicleSpec(car, built);
  assert.equal(isStockBuild(built), false);
  assert.equal(applyTuningBuild(car, built), car);
  assert.equal(spec.raceNumber, 0);
  assert.equal(spec.lowerPaintHex, "#b91c3a");
  assert.equal(spec.stripeHex, "#fbbf24");
  assert.equal(spec.underglowHex, "#22d3ee");
  assert.equal(spec.yellowHeadlights, true);
  assert.equal(spec.hasRainbowTailpipe, true);
  assert.equal(spec.hasGoldManifold, true);
  assert.equal(spec.rimHex, "#c084fc");
  assert.equal(resolvePixelVehicleSpec(formulaOneCars[0], built).yellowHeadlights, false);
});
