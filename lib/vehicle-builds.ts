import type { Vehicle } from "../data/vehicles.ts";
import { applyEngineSwap } from "./engine-swaps.ts";
import type { EngineSwapId } from "./engine-swaps.ts";
import type { VehicleLivery } from "./vehicle-livery.ts";

const ECU = {
  stock: { rpm: 0, power: 1, price: 0 },
  typeR: { rpm: 600, power: 1.045, price: 1800 },
  vxFlux: { rpm: 1200, power: 1.09, price: 5800 },
  motecM1: { rpm: 1650, power: 1.135, price: 16500 },
  qualifying: { rpm: 2050, power: 1.18, price: 24800 },
  bangBangAntiLag: { rpm: 2450, power: 1.24, price: 34500 },
};
const BOOST = {
  stock: { power: 1, torque: 1, existingBar: 0, kitBar: 0, pulley: 1, price: 0 },
  streetBoost: { power: 1.23, torque: 1.22, existingBar: 0.45, kitBar: 0.65, pulley: 1.12, price: 3200 },
  goldTurbo: { power: 1.46, torque: 1.44, existingBar: 0.95, kitBar: 1.25, pulley: 1.24, price: 11800 },
  diamondTurbo: { power: 1.64, torque: 1.60, existingBar: 1.35, kitBar: 1.65, pulley: 1.34, price: 26000 },
  quickSpool: { power: 1.32, torque: 1.35, existingBar: 0.58, kitBar: 0.83, pulley: 1.17, price: 6300 },
  dragTurbo: { power: 1.82, torque: 1.72, existingBar: 1.80, kitBar: 2.20, pulley: 1.43, price: 43500 },
  twincharged: { power: 1.98, torque: 1.90, existingBar: 2.05, kitBar: 2.45, pulley: 1.54, price: 54000 },
  proModBlower: { power: 2.28, torque: 2.15, existingBar: 2.45, kitBar: 2.85, pulley: 1.68, price: 68000 },
};
const EXHAUST = {
  stock: { power: 1, carKg: 0, bikeKg: 0, pulse: 1, frequency: 1, body: 1, price: 0 },
  sport: { power: 1.055, carKg: 5, bikeKg: 2, pulse: 0.93, frequency: 1, body: 1.09, price: 1400 },
  titanium: { power: 1.115, carKg: 12, bikeKg: 5, pulse: 0.86, frequency: 1, body: 1.18, price: 4600 },
  equalLength: { power: 1.08, carKg: 6, bikeKg: 3, pulse: 0.92, frequency: 1.18, body: 1.10, price: 3300 },
  shortPipe: { power: 1.145, carKg: 14, bikeKg: 6, pulse: 0.71, frequency: 0.91, body: 1.26, price: 7800 },
  hoodExit: { power: 1.19, carKg: 18, bikeKg: 8, pulse: 0.64, frequency: 0.88, body: 1.34, price: 13800 },
};
const INTERNALS = {
  stock: { power: 1, inertia: 1, rpm: 0, durability: 1, price: 0 },
  forged: { power: 1.11, inertia: 0.84, rpm: 0, durability: 1.27, price: 3800 },
  billet: { power: 1.22, inertia: 0.70, rpm: 0, durability: 1.55, price: 9600 },
  strokerRace: { power: 1.31, inertia: 0.64, rpm: 0, durability: 1.43, price: 21000 },
  highRev: { power: 1.17, inertia: 0.50, rpm: 750, durability: 1.12, price: 14600 },
  boostBlock: { power: 1.20, inertia: 0.93, rpm: 0, durability: 1.9, price: 18400 },
};
const COOLING = {
  stock: { scale: 1, boostedPower: 1, naPower: 1, carKg: 0, bikeKg: 0, price: 0 },
  raceCore: { scale: 1.48, boostedPower: 1.065, naPower: 1.025, carKg: 0, bikeKg: 0, price: 2900 },
  iceTank: { scale: 1.88, boostedPower: 1.09, naPower: 1.025, carKg: 8, bikeKg: 2, price: 7600 },
};
const TIRES = {
  street: { dry: 1, wet: 1, price: 0 },
  semiSlick: { dry: 1.15, wet: 1, price: 2200 },
  dragRadial: { dry: 1.32, wet: 1, price: 5400 },
  rainCompetition: { dry: 0.97, wet: 1.34, price: 3400 },
  fullSlick: { dry: 1.46, wet: 0.60, price: 9400 },
  proDragWrinkle: { dry: 1.68, wet: 0.52, price: 16800 },
};
const WEIGHT = {
  stock: { scale: 1, price: 0 },
  stage1: { scale: 0.93, price: 1600 },
  stage2: { scale: 0.86, price: 4900 },
  tubeChassis: { scale: 0.79, price: 14500 },
  carbonShell: { scale: 0.73, price: 28400 },
};
const NITROUS = {
  none: { carPs: 0, bikePs: 0, smallBikePs: 0, price: 0 },
  shot100: { carPs: 95, bikePs: 36, smallBikePs: 18, price: 2800 },
  demon250: { carPs: 235, bikePs: 72, smallBikePs: 38, price: 8200 },
  tripleShot: { carPs: 330, bikePs: 105, smallBikePs: 54, price: 16900 },
  purgeQuad: { carPs: 480, bikePs: 145, smallBikePs: 78, price: 27500 },
};

export const PERFORMANCE_PARTS = {
  ecuTier: ECU, forcedInductionTier: BOOST, intakeExhaustTier: EXHAUST, internalsTier: INTERNALS,
  intercoolerTier: COOLING, tireCompound: TIRES, weightTier: WEIGHT, nosTier: NITROUS,
};

export type EcuTier = keyof typeof ECU;
export type ForcedInductionTier = keyof typeof BOOST;
export type IntakeExhaustTier = keyof typeof EXHAUST;
export type InternalsTier = keyof typeof INTERNALS;
export type IntercoolerTier = keyof typeof COOLING;
export type TireCompound = keyof typeof TIRES;
export type WeightTier = keyof typeof WEIGHT;
export type NosTier = keyof typeof NITROUS;

export type StanceLevel = "stock" | "lowered" | "slammed" | "dragRake";
export type RimStyle = "stock" | "te37Bronze" | "bbsGold" | "dragDish" | "stealthBlack";
export type PaintPreset =
  | "factory"
  | "midnightPurple"
  | "championshipWhite"
  | "rossoRed"
  | "cyberCyan"
  | "matteBlack"
  | "sakuraPink"
  | "goldChrome"
  | "chameleon";
export type WingStyle = "factory" | "wingless" | "ducktail" | "gtWing" | "timeAttackAero";

export type PerformanceClass = "D" | "C" | "B" | "A" | "S" | "R1" | "R2" | "X";

export interface TuningBuild {
  readonly ecuTier: EcuTier;
  readonly forcedInductionTier: ForcedInductionTier;
  readonly intakeExhaustTier?: IntakeExhaustTier;
  readonly internalsTier: InternalsTier;
  readonly intercoolerTier?: IntercoolerTier;
  readonly tireCompound?: TireCompound;
  readonly weightTier: WeightTier;
  readonly nosTier: NosTier;
  readonly finalDriveScale: number;
  readonly engineSwapId?: EngineSwapId;
  readonly gearRatios?: readonly (number | null)[];
  readonly boostTrimBar: number;
  readonly customLaunchRpm: number | null;
  readonly stanceLevel?: StanceLevel;
  readonly rimStyle?: RimStyle;
  readonly paintPreset?: PaintPreset;
  readonly wingStyle?: WingStyle;
  readonly livery?: VehicleLivery;
}

export const STOCK_TUNING_BUILD: TuningBuild = {
  ecuTier: "stock",
  forcedInductionTier: "stock",
  intakeExhaustTier: "stock",
  internalsTier: "stock",
  intercoolerTier: "stock",
  tireCompound: "street",
  weightTier: "stock",
  nosTier: "none",
  finalDriveScale: 1,
  boostTrimBar: 0,
  customLaunchRpm: null,
  stanceLevel: "stock",
  rimStyle: "stock",
  paintPreset: "factory",
  wingStyle: "factory",
};

function isStockParts(build: TuningBuild): boolean {
  return build.ecuTier === "stock"
    && build.forcedInductionTier === "stock"
    && (build.intakeExhaustTier ?? "stock") === "stock"
    && build.internalsTier === "stock"
    && (build.intercoolerTier ?? "stock") === "stock"
    && (build.tireCompound ?? "street") === "street"
    && build.weightTier === "stock"
    && Math.abs(build.finalDriveScale - 1) < 0.005
    && Math.abs(build.boostTrimBar) < 0.005
    && build.customLaunchRpm === null;
}

export function isStockPerformanceBuild(build: TuningBuild): boolean {
  return isStockParts(build) && !build.engineSwapId && !build.gearRatios?.some((ratio) => ratio !== null);
}

function ratioLimits(stockRatio: number) {
  return { min: Math.ceil(stockRatio * 70) / 100, max: Math.floor(stockRatio * 135) / 100 };
}

export function getGearRatioBounds(vehicle: Vehicle, gearIndex: number, stockVehicle = vehicle) {
  const ratios = vehicle.physics.gearRatios;
  const { min, max } = ratioLimits(stockVehicle.physics.gearRatios[gearIndex]);
  const lowerGear = ratios[gearIndex - 1];
  const higherGear = ratios[gearIndex + 1];
  return {
    min: higherGear === undefined ? min : Math.max(min, Math.ceil((higherGear + 0.01) * 100 - 1e-9) / 100),
    max: lowerGear === undefined ? max : Math.min(max, Math.floor((lowerGear - 0.01) * 100 + 1e-9) / 100),
  };
}

function tunedGearRatios(stock: readonly number[], overrides: TuningBuild["gearRatios"]): readonly number[] {
  if (!overrides) return stock;
  const ratios = stock.map((ratio, index) => {
    const override = overrides[index];
    const { min, max } = ratioLimits(ratio);
    return typeof override === "number" && override >= min && override <= max ? override : ratio;
  });
  if (ratios.some((ratio, index) => index > 0 && ratio >= ratios[index - 1])) return stock;
  return ratios.every((ratio, index) => ratio === stock[index]) ? stock : ratios;
}

export function isStockBuild(build: TuningBuild): boolean {
  return isStockPerformanceBuild(build)
    && build.nosTier === "none"
    && (build.stanceLevel ?? "stock") === "stock"
    && (build.rimStyle ?? "stock") === "stock"
    && (build.paintPreset ?? "factory") === "factory"
    && (build.wingStyle ?? "factory") === "factory"
    && build.livery === undefined;
}

export function countUpgradedParts(build: TuningBuild): number {
  let count = 0;
  if (build.ecuTier !== "stock") count += 1;
  if (build.forcedInductionTier !== "stock") count += 1;
  if ((build.intakeExhaustTier ?? "stock") !== "stock") count += 1;
  if (build.internalsTier !== "stock") count += 1;
  if ((build.intercoolerTier ?? "stock") !== "stock") count += 1;
  if ((build.tireCompound ?? "street") !== "street") count += 1;
  if (build.weightTier !== "stock") count += 1;
  if (build.nosTier !== "none") count += 1;
  if (build.engineSwapId) count += 1;
  if (build.gearRatios?.some((ratio) => ratio !== null)) count += 1;
  if (Math.abs(build.finalDriveScale - 1) >= 0.01 || Math.abs(build.boostTrimBar) >= 0.01 || build.customLaunchRpm !== null) count += 1;
  if ((build.stanceLevel ?? "stock") !== "stock" || (build.rimStyle ?? "stock") !== "stock"
    || (build.paintPreset ?? "factory") !== "factory" || (build.wingStyle ?? "factory") !== "factory"
    || build.livery !== undefined) count += 1;
  return count;
}

export function nosShotPsFor(vehicle: Vehicle, nosTier: NosTier): number {
  const shot = NITROUS[nosTier];
  return vehicle.kind ? shot.carPs : vehicle.displacementCc <= 450 ? shot.smallBikePs : shot.bikePs;
}

export function getBuildDurability(build: TuningBuild): number {
  const ecuMult = build.ecuTier === "bangBangAntiLag" ? 0.80 : build.ecuTier === "qualifying" ? 0.87 : 1;
  return INTERNALS[build.internalsTier].durability * ecuMult;
}

export function computePerformanceRating(vehicle: Vehicle, nosTier: NosTier = "none"): {
  score: number;
  tier: PerformanceClass;
} {
  const { peakPowerPs, curbMassKg, hybridAssist, gripMultiplier } = vehicle.physics;
  const combinedPs = hybridAssist?.totalPowerCapKw !== undefined
    ? hybridAssist.totalPowerCapKw / 0.73549875
    : peakPowerPs + (hybridAssist?.peakPowerKw ?? 0) / 0.73549875;
  const effectivePs = combinedPs + nosShotPsFor(vehicle, nosTier) * 0.65;
  const pwRatio = effectivePs / Math.max(135, curbMassKg + 75); // PS per kg
  const topEndBonus = 180 * Math.min(1, Math.max(0, (effectivePs - 750) / 750));
  const gripBonus = Math.round(((gripMultiplier ?? 1) - 1) * 95);
  const rawScore = Math.round(Math.min(1199, Math.max(120, 145 + pwRatio * 920 + topEndBonus + gripBonus)));
  const tier: PerformanceClass = rawScore >= 980 ? "X"
    : rawScore >= 840 ? "R2"
    : rawScore >= 700 ? "R1"
    : rawScore >= 560 ? "S"
    : rawScore >= 430 ? "A"
    : rawScore >= 310 ? "B"
    : rawScore >= 210 ? "C" : "D";
  return { score: rawScore, tier };
}

export function applyTuningBuild(chassis: Vehicle, build: TuningBuild): Vehicle {
  const base = applyEngineSwap(chassis, build.engineSwapId);
  const gearRatios = tunedGearRatios(base.physics.gearRatios, build.gearRatios);
  if (isStockParts(build)) return gearRatios === base.physics.gearRatios ? base : { ...base, physics: { ...base.physics, gearRatios } };

  const { rpm: ecuRpm, power: ecuPowerMult } = ECU[build.ecuTier];
  const turboTier = build.forcedInductionTier;
  const boost = BOOST[turboTier];
  const intakeExh = build.intakeExhaustTier ?? "stock";
  const exhaust = EXHAUST[intakeExh];
  const internals = INTERNALS[build.internalsTier];
  const rpmAdd = ecuRpm + internals.rpm;
  const hasBoost = Boolean(base.turbocharger || base.supercharger || turboTier !== "stock");
  const cooling = COOLING[build.intercoolerTier ?? "stock"];
  const icPowerMult = hasBoost ? cooling.boostedPower : cooling.naPower;
  const tire = TIRES[build.tireCompound ?? "street"];
  const weightScale = WEIGHT[build.weightTier].scale;

  // Build effective turbocharger / supercharger config.
  let nextTurbo = base.turbocharger;
  let nextSupercharger = base.supercharger;
  let boostTrimMult = 1;
  if (nextSupercharger && turboTier !== "stock" && turboTier !== "twincharged") {
    nextSupercharger = {
      ...nextSupercharger,
      whineStyle: turboTier === "proModBlower" ? "roots" : nextSupercharger.whineStyle,
      driveRatio: Number((nextSupercharger.driveRatio * boost.pulley).toFixed(2)),
      audioGain: Math.min(0.40, nextSupercharger.audioGain * (turboTier === "proModBlower" ? 1.35 : 1.20)),
    };
  } else if (turboTier !== "stock" || (nextTurbo && build.boostTrimBar !== 0)) {
    const baseBar = nextTurbo?.maxBoostBar ?? 0;
    const fiAddBar = nextTurbo ? boost.existingBar : boost.kitBar;
    const defaultBar = Math.max(0.2, Math.min(4.2, baseBar + fiAddBar));
    const effectiveBar = Math.max(0.2, Math.min(4.2, defaultBar + build.boostTrimBar));
    boostTrimMult = 1 + (effectiveBar - defaultBar) * 0.20;
    const boostTorqueMult = boost.torque * boostTrimMult;
    const highTierTurbo = turboTier === "goldTurbo" || turboTier === "diamondTurbo"
      || turboTier === "twincharged" || turboTier === "proModBlower";
    const spoolRpm = nextTurbo?.spoolStartRpm ?? Math.round(base.physics.referenceRpm * 0.34);
    nextTurbo = {
      maxBoostBar: Number(effectiveBar.toFixed(2)),
      spoolStartRpm: turboTier === "dragTurbo"
        ? Math.round(Math.max(spoolRpm * 1.4, base.physics.referenceRpm * 0.49))
        : turboTier === "quickSpool" || turboTier === "twincharged" || turboTier === "proModBlower"
          ? Math.round(spoolRpm * 0.72)
          : spoolRpm,
      turbineCount: turboTier === "dragTurbo" ? 1 : nextTurbo?.turbineCount ?? (highTierTurbo && base.displacementCc >= 2400 ? 2 : 1),
      releaseStyle: highTierTurbo || turboTier === "dragTurbo" ? "external" : (nextTurbo?.releaseStyle ?? "recirculating"),
      upgradeTorqueShare: boostTorqueMult > 1 ? 1 - 1 / boostTorqueMult : undefined,
    };
    if (turboTier === "twincharged" || turboTier === "proModBlower") {
      nextSupercharger = nextSupercharger
        ? {
          ...nextSupercharger,
          whineStyle: turboTier === "proModBlower" ? "roots" : nextSupercharger.whineStyle,
          driveRatio: Number((nextSupercharger.driveRatio * boost.pulley).toFixed(2)),
          audioGain: Math.min(0.40, nextSupercharger.audioGain * 1.28),
        }
        : {
          whineStyle: "roots",
          driveRatio: turboTier === "proModBlower" ? 2.95 : 2.25,
          audioGain: turboTier === "proModBlower" ? 0.35 : 0.24,
        };
    }
  }

  const totalPowerMult = ecuPowerMult * boost.power * exhaust.power * internals.power * icPowerMult * boostTrimMult;
  const totalTorqueMult = (1 + (ecuPowerMult - 1) * 0.6)
    * boost.torque
    * (1 + (exhaust.power - 1) * 0.85)
    * (1 + (internals.power - 1) * 0.78)
    * icPowerMult
    * boostTrimMult;

  const nextRefRpm = base.physics.referenceRpm + rpmAdd;
  const nextFuelCutRpm = base.physics.fuelCutRpm + rpmAdd;
  const nextPeakPowerRpm = base.physics.peakPowerRpm + Math.round(rpmAdd * 0.65);
  const nextPeakPowerPs = base.physics.peakPowerPs * totalPowerMult;
  const nextPeakTorqueNm = base.physics.peakTorqueNm * totalTorqueMult;
  const nextFinalDrive = base.physics.finalDriveRatio * Math.max(0.75, Math.min(1.30, build.finalDriveScale));
  const nextGearFuelCut = base.physics.gearFuelCutRpm && rpmAdd > 0
    ? Object.fromEntries(Object.entries(base.physics.gearFuelCutRpm).map(([g, cut]) => [g, (cut ?? base.physics.fuelCutRpm) + rpmAdd]))
    : base.physics.gearFuelCutRpm;
  const { hybridAssist, maxDriveAccelerationG } = base.physics;
  const exhaustWeightCutKg = base.kind ? exhaust.carKg : exhaust.bikeKg;
  const coolingWeightKg = base.kind ? cooling.carKg : cooling.bikeKg;
  const rawMass = Math.round(base.physics.curbMassKg * weightScale) - exhaustWeightCutKg + coolingWeightKg;

  // Upgraded exhaust sharpens acoustic pulse, body resonance, and equal-length header runner symmetry!
  const nextAudio = intakeExh === "stock" ? base.audio : {
    ...base.audio,
    pulseDecayMs: Number((base.audio.pulseDecayMs * exhaust.pulse).toFixed(2)),
    exhaustBody: {
      ...base.audio.exhaustBody,
      frequencyHz: Math.round(base.audio.exhaustBody.frequencyHz * exhaust.frequency),
      gain: Number(Math.min(0.95, base.audio.exhaustBody.gain * exhaust.body).toFixed(3)),
      ...(intakeExh === "equalLength" && base.audio.exhaustBody.runnerImbalance !== undefined
        ? { runnerImbalance: Number((base.audio.exhaustBody.runnerImbalance * 0.12).toFixed(3)) }
        : {}),
    },
  };

  return {
    ...base,
    audio: nextAudio,
    turbocharger: nextTurbo,
    supercharger: nextSupercharger,
    customLaunchRpm: build.customLaunchRpm ?? undefined,
    physics: {
      ...base.physics,
      gearRatios,
      curbMassKg: weightScale === 1 && exhaustWeightCutKg === 0 && coolingWeightKg === 0 ? base.physics.curbMassKg : Math.max(90, rawMass),
      finalDriveRatio: nextFinalDrive,
      peakPowerPs: nextPeakPowerPs,
      peakPowerRpm: nextPeakPowerRpm,
      peakTorqueNm: nextPeakTorqueNm,
      referenceRpm: nextRefRpm,
      fuelCutRpm: nextFuelCutRpm,
      gearFuelCutRpm: nextGearFuelCut,
      speedLimitKmh: build.ecuTier !== "stock" ? undefined : base.physics.speedLimitKmh,
      engineInertiaKgM2: base.physics.engineInertiaKgM2 * internals.inertia,
      clutchCapacityNm: base.physics.clutchCapacityNm * Math.max(1, totalTorqueMult),
      maxDriveAccelerationG: maxDriveAccelerationG !== undefined && tire.dry !== 1
        ? Number((maxDriveAccelerationG * tire.dry).toFixed(3))
        : maxDriveAccelerationG,
      gripMultiplier: tire.dry !== 1 ? tire.dry : undefined,
      wetGripMultiplier: tire.wet !== 1 ? tire.wet : undefined,
      coolingMultiplier: cooling.scale !== 1 ? cooling.scale : undefined,
      hybridAssist: hybridAssist?.totalPowerCapKw !== undefined && totalPowerMult !== 1
        ? { ...hybridAssist, totalPowerCapKw: hybridAssist.totalPowerCapKw * totalPowerMult }
        : hybridAssist,
    },
  };
}
