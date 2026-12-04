import assert from "node:assert/strict";
import test from "node:test";
import { enduranceCars } from "../data/endurance-cars.ts";
import { formulaOneCars } from "../data/formula-one.ts";
import { vehicles } from "../data/vehicles.ts";
import {
  applyTournamentRoundResult,
  buildCupBracketOpponents,
  INITIAL_CAREER_STATE,
  isPartOwnedOrFree,
  purchaseOrEquipPart,
  sanitizeCareerState,
  STARTER_CASH,
  TOURNAMENT_CUPS,
} from "../lib/career-mode.ts";
import { resolvePixelVehicleSpec } from "../lib/pixel-art.ts";
import { resolveTransmissionType } from "../lib/transmission.ts";

test("M36 iconic vehicles: Suzuki GSX-R750 SRAD, Lotus 98T JPS Twin-Turbo V6, and Porsche 919 Hybrid LMP1-H", () => {
  const srad = vehicles.find((v) => v.id === "suzuki-gsxr750-srad");
  assert.ok(srad, "Suzuki GSX-R750 ’96 SRAD exists in motorcycles catalog");
  assert.equal(srad.displacementCc, 749);
  assert.equal(srad.physics.peakPowerPs, 128);
  assert.equal(resolveTransmissionType(srad), "manual");
  assert.equal(resolvePixelVehicleSpec(srad).archetype, "classicBike");

  const lotus98t = formulaOneCars.find((v) => v.id === "lotus-98t");
  assert.ok(lotus98t, "1986 Team Lotus 98T exists in Formula 1 catalog");
  assert.equal(lotus98t.turbocharger?.turbineCount, 2);
  assert.equal(resolveTransmissionType(lotus98t), "manual", "1986 Lotus 98T uses 6-speed Hewland manual");
  const lotusSpec = resolvePixelVehicleSpec(lotus98t);
  assert.equal(lotusSpec.hasHalo, false);
  assert.equal(lotusSpec.accentHex, "#e8c252", "JPS gold livery accent");

  const p919 = enduranceCars.find((v) => v.id === "porsche-919-hybrid");
  assert.ok(p919, "2016 Porsche 919 Hybrid LMP1-H exists in endurance catalog");
  assert.equal(p919.audio.firingAnglesRad.length, 4, "2.0L 90-deg V4 has 4 firing pulses");
  assert.ok(p919.physics.electricDrive && p919.physics.electricDrive.motorPowerKw >= 290, "294 kW front MGU-K electric drive");
  assert.equal(resolvePixelVehicleSpec(p919).archetype, "enduranceProto");
});

test("M36 career wallet purchases parts once per vehicle, blocks shortfalls, and unlocks all parts in sandbox mode", () => {
  let state = sanitizeCareerState(null);
  assert.equal(state.cash, STARTER_CASH);
  assert.equal(state.mode, "career");

  // Stock part is always free
  assert.equal(isPartOwnedOrFree(state, "yamaha-r3", "ecuTier", "stock"), true);

  // Buy VX Flux ECU ($5,800)
  const buyEcu = purchaseOrEquipPart(state, "yamaha-r3", "ecuTier", "vxFlux");
  assert.equal(buyEcu.ok, true);
  if (buyEcu.ok) {
    assert.equal(buyEcu.costPaid, 5800);
    assert.equal(buyEcu.nextCareer.cash, STARTER_CASH - 5800);
    state = buyEcu.nextCareer;
  }

  // Re-equipping owned VX Flux ECU on same vehicle costs $0
  const reEquip = purchaseOrEquipPart(state, "yamaha-r3", "ecuTier", "vxFlux");
  assert.equal(reEquip.ok, true);
  if (reEquip.ok) assert.equal(reEquip.costPaid, 0);

  // Attempting to buy $26,000 Diamond XR Turbo with remaining $12,200 fails with shortfall
  const tooExpensive = purchaseOrEquipPart(state, "yamaha-r3", "forcedInductionTier", "diamondTurbo");
  assert.equal(tooExpensive.ok, false);
  if (!tooExpensive.ok) assert.equal(tooExpensive.shortfall, 26000 - (STARTER_CASH - 5800));

  // Switching to sandbox mode allows free equipping of any tier
  const sandboxState = { ...state, mode: "sandbox" };
  const freeInSandbox = purchaseOrEquipPart(sandboxState, "yamaha-r3", "forcedInductionTier", "diamondTurbo");
  assert.equal(freeInSandbox.ok, true);
  if (freeInSandbox.ok) assert.equal(freeInSandbox.costPaid, 0);
});

test("M36 8-tier D->X tournament ladder builds escalating 3-round brackets and crowns cup champions", () => {
  assert.equal(TOURNAMENT_CUPS.length, 8);
  for (const cup of TOURNAMENT_CUPS) {
    const [qf, sf, boss] = buildCupBracketOpponents(cup, "yamaha-r15");
    assert.ok(qf && sf && boss);
    assert.notEqual(qf.id, "yamaha-r15");
  }

  const cupC = TOURNAMENT_CUPS[1];
  let career = INITIAL_CAREER_STATE;
  let round = 0;

  // Win QF -> SF -> Boss Final with <0.12s reaction time bonus
  for (let step = 0; step < 3; step += 1) {
    const res = applyTournamentRoundResult(career, cupC, round, true, 0.085);
    assert.ok(res.cashEarned > 0);
    career = res.nextCareer;
    round = res.nextRound;
    if (step < 2) {
      assert.equal(res.cupCompleted, false);
    } else {
      assert.equal(res.cupCompleted, true);
      assert.ok(career.wonCupIds.includes(cupC.id), "Champion trophy recorded in wonCupIds");
    }
  }
  assert.equal(career.wins, 3);
  assert.ok(career.cash > STARTER_CASH + 10000);
});
