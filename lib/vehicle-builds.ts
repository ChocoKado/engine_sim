import type { Vehicle } from "../data/vehicles.ts";
import { applyEngineSwap } from "./engine-swaps.ts";
import type { EngineSwapId } from "./engine-swaps.ts";
import type { VehicleLivery } from "./vehicle-livery.ts";

export type EcuTier = "stock" | "typeR" | "vxFlux" | "motecM1";
export type ForcedInductionTier = "stock" | "streetBoost" | "goldTurbo" | "diamondTurbo";
export type IntakeExhaustTier = "stock" | "sport" | "titanium";
export type InternalsTier = "stock" | "forged" | "billet" | "strokerRace";
export type IntercoolerTier = "stock" | "raceCore";
export type TireCompound = "street" | "semiSlick" | "dragRadial";
export type WeightTier = "stock" | "stage1" | "stage2" | "tubeChassis";
export type NosTier = "none" | "shot100" | "demon250";

export type StanceLevel = "stock" | "lowered" | "slammed";
export type RimStyle = "stock" | "te37Bronze" | "bbsGold" | "dragDish" | "stealthBlack";
export type PaintPreset = "factory" | "midnightPurple" | "championshipWhite" | "rossoRed" | "cyberCyan" | "matteBlack" | "sakuraPink";
export type WingStyle = "factory" | "wingless" | "ducktail" | "gtWing";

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
  if (nosTier === "none") return 0;
  const isMoto = !vehicle.kind;
  const isSmallMoto = isMoto && vehicle.displacementCc <= 450;
  if (nosTier === "shot100") {
    return isSmallMoto ? 18 : isMoto ? 36 : 95;
  }
  return isSmallMoto ? 38 : isMoto ? 72 : 235;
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

  const ecuRpmAdd = build.ecuTier === "motecM1" ? 1650
    : build.ecuTier === "vxFlux" ? 1200
    : build.ecuTier === "typeR" ? 600 : 0;
  const ecuPowerMult = build.ecuTier === "motecM1" ? 1.135
    : build.ecuTier === "vxFlux" ? 1.09
    : build.ecuTier === "typeR" ? 1.045 : 1;

  const fiPowerMult = build.forcedInductionTier === "diamondTurbo" ? 1.64
    : build.forcedInductionTier === "goldTurbo" ? 1.46
    : build.forcedInductionTier === "streetBoost" ? 1.23 : 1;
  const fiTorqueMult = build.forcedInductionTier === "diamondTurbo" ? 1.60
    : build.forcedInductionTier === "goldTurbo" ? 1.44
    : build.forcedInductionTier === "streetBoost" ? 1.22 : 1;

  const intakeExh = build.intakeExhaustTier ?? "stock";
  const exhaustPowerMult = intakeExh === "titanium" ? 1.115 : intakeExh === "sport" ? 1.055 : 1;
  const exhaustWeightCutKg = intakeExh === "titanium" ? (base.kind ? 12 : 5) : intakeExh === "sport" ? (base.kind ? 5 : 2) : 0;

  const internalsPowerMult = build.internalsTier === "strokerRace" ? 1.31
    : build.internalsTier === "billet" ? 1.22
    : build.internalsTier === "forged" ? 1.11 : 1;
  const inertiaScale = build.internalsTier === "strokerRace" ? 0.64
    : build.internalsTier === "billet" ? 0.70
    : build.internalsTier === "forged" ? 0.84 : 1;

  const hasBoost = Boolean(base.turbocharger || base.supercharger || build.forcedInductionTier !== "stock");
  const icTier = build.intercoolerTier ?? "stock";
  const coolingMult = icTier === "raceCore" ? 1.48 : 1;
  const icPowerMult = icTier === "raceCore" ? (hasBoost ? 1.065 : 1.025) : 1;

  const tire = build.tireCompound ?? "street";
  const gripMult = tire === "dragRadial" ? 1.32 : tire === "semiSlick" ? 1.15 : 1;

  const weightScale = build.weightTier === "tubeChassis" ? 0.79
    : build.weightTier === "stage2" ? 0.86
    : build.weightTier === "stage1" ? 0.93 : 1;

  // Build effective turbocharger / supercharger config.
  let nextTurbo = base.turbocharger;
  let nextSupercharger = base.supercharger;
  let boostTrimMult = 1;
  if (nextSupercharger && build.forcedInductionTier !== "stock") {
    const ratioBoost = build.forcedInductionTier === "diamondTurbo" ? 1.34
      : build.forcedInductionTier === "goldTurbo" ? 1.24 : 1.12;
    nextSupercharger = {
      ...nextSupercharger,
      driveRatio: Number((nextSupercharger.driveRatio * ratioBoost).toFixed(2)),
      audioGain: Math.min(0.38, nextSupercharger.audioGain * 1.20),
    };
  } else if (build.forcedInductionTier !== "stock" || (nextTurbo && build.boostTrimBar !== 0)) {
    const baseBar = nextTurbo?.maxBoostBar ?? 0;
    const fiAddBar = build.forcedInductionTier === "diamondTurbo"
      ? (nextTurbo ? 1.35 : 1.65)
      : build.forcedInductionTier === "goldTurbo"
        ? (nextTurbo ? 0.95 : 1.25)
        : build.forcedInductionTier === "streetBoost"
          ? (nextTurbo ? 0.45 : 0.65)
          : 0;
    const defaultBar = Math.max(0.2, Math.min(3.8, baseBar + fiAddBar));
    const effectiveBar = Math.max(0.2, Math.min(3.8, defaultBar + build.boostTrimBar));
    boostTrimMult = 1 + (effectiveBar - defaultBar) * 0.20;
    const boostTorqueMult = fiTorqueMult * boostTrimMult;
    const highTierTurbo = build.forcedInductionTier === "goldTurbo" || build.forcedInductionTier === "diamondTurbo";
    nextTurbo = {
      maxBoostBar: Number(effectiveBar.toFixed(2)),
      spoolStartRpm: nextTurbo?.spoolStartRpm ?? Math.round(base.physics.referenceRpm * 0.34),
      turbineCount: nextTurbo?.turbineCount ?? (highTierTurbo && base.displacementCc >= 2400 ? 2 : 1),
      releaseStyle: highTierTurbo ? "external" : (nextTurbo?.releaseStyle ?? "recirculating"),
      upgradeTorqueShare: boostTorqueMult > 1 ? 1 - 1 / boostTorqueMult : undefined,
    };
  }

  const totalPowerMult = ecuPowerMult * fiPowerMult * exhaustPowerMult * internalsPowerMult * icPowerMult * boostTrimMult;
  const totalTorqueMult = (1 + (ecuPowerMult - 1) * 0.6)
    * fiTorqueMult
    * (1 + (exhaustPowerMult - 1) * 0.85)
    * (1 + (internalsPowerMult - 1) * 0.78)
    * icPowerMult
    * boostTrimMult;

  const nextRefRpm = base.physics.referenceRpm + ecuRpmAdd;
  const nextFuelCutRpm = base.physics.fuelCutRpm + ecuRpmAdd;
  const nextPeakPowerRpm = base.physics.peakPowerRpm + Math.round(ecuRpmAdd * 0.65);
  const nextPeakPowerPs = base.physics.peakPowerPs * totalPowerMult;
  const nextPeakTorqueNm = base.physics.peakTorqueNm * totalTorqueMult;
  const nextFinalDrive = base.physics.finalDriveRatio * Math.max(0.75, Math.min(1.30, build.finalDriveScale));
  const nextGearFuelCut = base.physics.gearFuelCutRpm && ecuRpmAdd > 0
    ? Object.fromEntries(Object.entries(base.physics.gearFuelCutRpm).map(([g, cut]) => [g, (cut ?? base.physics.fuelCutRpm) + ecuRpmAdd]))
    : base.physics.gearFuelCutRpm;
  const { hybridAssist, maxDriveAccelerationG } = base.physics;
  const rawMass = Math.round(base.physics.curbMassKg * weightScale) - exhaustWeightCutKg;

  // Upgraded Titanium/Sport exhaust also sharpens acoustic pulse & body resonance!
  const nextAudio = intakeExh === "stock" ? base.audio : {
    ...base.audio,
    pulseDecayMs: Number((base.audio.pulseDecayMs * (intakeExh === "titanium" ? 0.86 : 0.93)).toFixed(2)),
    exhaustBody: {
      ...base.audio.exhaustBody,
      gain: Number(Math.min(0.95, base.audio.exhaustBody.gain * (intakeExh === "titanium" ? 1.18 : 1.09)).toFixed(3)),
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
      curbMassKg: weightScale === 1 && exhaustWeightCutKg === 0 ? base.physics.curbMassKg : Math.max(90, rawMass),
      finalDriveRatio: nextFinalDrive,
      peakPowerPs: nextPeakPowerPs,
      peakPowerRpm: nextPeakPowerRpm,
      peakTorqueNm: nextPeakTorqueNm,
      referenceRpm: nextRefRpm,
      fuelCutRpm: nextFuelCutRpm,
      gearFuelCutRpm: nextGearFuelCut,
      speedLimitKmh: build.ecuTier !== "stock" ? undefined : base.physics.speedLimitKmh,
      engineInertiaKgM2: base.physics.engineInertiaKgM2 * inertiaScale,
      clutchCapacityNm: base.physics.clutchCapacityNm * Math.max(1, totalTorqueMult),
      maxDriveAccelerationG: maxDriveAccelerationG !== undefined && gripMult !== 1
        ? Number((maxDriveAccelerationG * gripMult).toFixed(3))
        : maxDriveAccelerationG,
      gripMultiplier: gripMult !== 1 ? gripMult : undefined,
      coolingMultiplier: coolingMult !== 1 ? coolingMult : undefined,
      hybridAssist: hybridAssist?.totalPowerCapKw !== undefined && totalPowerMult !== 1
        ? { ...hybridAssist, totalPowerCapKw: hybridAssist.totalPowerCapKw * totalPowerMult }
        : hybridAssist,
    },
  };
}
