import type { Vehicle } from "../data/vehicles.ts";

export type EcuTier = "stock" | "typeR" | "vxFlux";
export type ForcedInductionTier = "stock" | "streetBoost" | "goldTurbo";
export type InternalsTier = "stock" | "forged" | "billet";
export type WeightTier = "stock" | "stage1" | "stage2";
export type NosTier = "none" | "shot100" | "demon250";
export type PerformanceClass = "D" | "C" | "B" | "A" | "S" | "R1" | "R2" | "X";

export interface TuningBuild {
  readonly ecuTier: EcuTier;
  readonly forcedInductionTier: ForcedInductionTier;
  readonly internalsTier: InternalsTier;
  readonly weightTier: WeightTier;
  readonly nosTier: NosTier;
  readonly finalDriveScale: number;
  readonly boostTrimBar: number;
  readonly customLaunchRpm: number | null;
}

export const STOCK_TUNING_BUILD: TuningBuild = {
  ecuTier: "stock",
  forcedInductionTier: "stock",
  internalsTier: "stock",
  weightTier: "stock",
  nosTier: "none",
  finalDriveScale: 1,
  boostTrimBar: 0,
  customLaunchRpm: null,
};

export function isStockBuild(build: TuningBuild): boolean {
  return build.ecuTier === "stock"
    && build.forcedInductionTier === "stock"
    && build.internalsTier === "stock"
    && build.weightTier === "stock"
    && build.nosTier === "none"
    && Math.abs(build.finalDriveScale - 1) < 0.005
    && Math.abs(build.boostTrimBar) < 0.005
    && build.customLaunchRpm === null;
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
  const { peakPowerPs, curbMassKg, hybridAssist } = vehicle.physics;
  const combinedPs = hybridAssist?.totalPowerCapKw !== undefined
    ? hybridAssist.totalPowerCapKw / 0.73549875
    : peakPowerPs + (hybridAssist?.peakPowerKw ?? 0) / 0.73549875;
  const effectivePs = combinedPs + nosShotPsFor(vehicle, nosTier) * 0.65;
  const pwRatio = effectivePs / Math.max(135, curbMassKg + 75); // PS per kg
  // High outright power also matters for the game's high-speed classes.
  const topEndBonus = 180 * Math.min(1, Math.max(0, (effectivePs - 750) / 750));
  const rawScore = Math.round(Math.min(1199, Math.max(120, 145 + pwRatio * 920 + topEndBonus)));
  const tier: PerformanceClass = rawScore >= 980 ? "X"
    : rawScore >= 840 ? "R2"
    : rawScore >= 700 ? "R1"
    : rawScore >= 560 ? "S"
    : rawScore >= 430 ? "A"
    : rawScore >= 310 ? "B"
    : rawScore >= 210 ? "C" : "D";
  return { score: rawScore, tier };
}

export function applyTuningBuild(base: Vehicle, build: TuningBuild): Vehicle {
  if (isStockBuild({ ...build, nosTier: "none" })) return base;

  const ecuRpmAdd = build.ecuTier === "vxFlux" ? 1200 : build.ecuTier === "typeR" ? 600 : 0;
  const ecuPowerMult = build.ecuTier === "vxFlux" ? 1.09 : build.ecuTier === "typeR" ? 1.045 : 1;

  const fiPowerMult = build.forcedInductionTier === "goldTurbo" ? 1.46
    : build.forcedInductionTier === "streetBoost" ? 1.23 : 1;
  const fiTorqueMult = build.forcedInductionTier === "goldTurbo" ? 1.44
    : build.forcedInductionTier === "streetBoost" ? 1.22 : 1;

  const internalsPowerMult = build.internalsTier === "billet" ? 1.22
    : build.internalsTier === "forged" ? 1.11 : 1;
  const inertiaScale = build.internalsTier === "billet" ? 0.70
    : build.internalsTier === "forged" ? 0.84 : 1;

  const weightScale = build.weightTier === "stage2" ? 0.86
    : build.weightTier === "stage1" ? 0.93 : 1;

  // Build effective turbocharger / supercharger config.
  let nextTurbo = base.turbocharger;
  let nextSupercharger = base.supercharger;
  let boostTrimMult = 1;
  if (nextSupercharger && build.forcedInductionTier !== "stock") {
    const ratioBoost = build.forcedInductionTier === "goldTurbo" ? 1.24 : 1.12;
    nextSupercharger = {
      ...nextSupercharger,
      driveRatio: Number((nextSupercharger.driveRatio * ratioBoost).toFixed(2)),
      audioGain: Math.min(0.36, nextSupercharger.audioGain * 1.16),
    };
  } else if (build.forcedInductionTier !== "stock" || (nextTurbo && build.boostTrimBar !== 0)) {
    const baseBar = nextTurbo?.maxBoostBar ?? 0;
    const fiAddBar = build.forcedInductionTier === "goldTurbo"
      ? (nextTurbo ? 0.95 : 1.25)
      : build.forcedInductionTier === "streetBoost"
        ? (nextTurbo ? 0.45 : 0.65)
        : 0;
    const defaultBar = Math.max(0.2, Math.min(3.5, baseBar + fiAddBar));
    const effectiveBar = Math.max(0.2, Math.min(3.5, defaultBar + build.boostTrimBar));
    boostTrimMult = 1 + (effectiveBar - defaultBar) * 0.20;
    const boostTorqueMult = fiTorqueMult * boostTrimMult;
    nextTurbo = {
      maxBoostBar: Number(effectiveBar.toFixed(2)),
      spoolStartRpm: nextTurbo?.spoolStartRpm ?? Math.round(base.physics.referenceRpm * 0.34),
      turbineCount: nextTurbo?.turbineCount ?? (build.forcedInductionTier === "goldTurbo" && base.displacementCc >= 2400 ? 2 : 1),
      releaseStyle: build.forcedInductionTier === "goldTurbo" ? "external" : (nextTurbo?.releaseStyle ?? "recirculating"),
      upgradeTorqueShare: boostTorqueMult > 1 ? 1 - 1 / boostTorqueMult : undefined,
    };
  }

  const totalPowerMult = ecuPowerMult * fiPowerMult * internalsPowerMult * boostTrimMult;
  const totalTorqueMult = (1 + (ecuPowerMult - 1) * 0.6) * fiTorqueMult * (1 + (internalsPowerMult - 1) * 0.75) * boostTrimMult;

  const nextRefRpm = base.physics.referenceRpm + ecuRpmAdd;
  const nextFuelCutRpm = base.physics.fuelCutRpm + ecuRpmAdd;
  const nextPeakPowerRpm = base.physics.peakPowerRpm + Math.round(ecuRpmAdd * 0.65);
  const nextPeakPowerPs = base.physics.peakPowerPs * totalPowerMult;
  const nextPeakTorqueNm = base.physics.peakTorqueNm * totalTorqueMult;
  const nextFinalDrive = base.physics.finalDriveRatio * Math.max(0.75, Math.min(1.30, build.finalDriveScale));
  const nextGearFuelCut = base.physics.gearFuelCutRpm && ecuRpmAdd > 0
    ? Object.fromEntries(Object.entries(base.physics.gearFuelCutRpm).map(([g, cut]) => [g, (cut ?? base.physics.fuelCutRpm) + ecuRpmAdd]))
    : base.physics.gearFuelCutRpm;
  const { hybridAssist } = base.physics;

  return {
    ...base,
    turbocharger: nextTurbo,
    supercharger: nextSupercharger,
    customLaunchRpm: build.customLaunchRpm ?? undefined,
    physics: {
      ...base.physics,
      curbMassKg: weightScale === 1 ? base.physics.curbMassKg : Math.max(95, Math.round(base.physics.curbMassKg * weightScale)),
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
      hybridAssist: hybridAssist?.totalPowerCapKw !== undefined && totalPowerMult !== 1
        ? { ...hybridAssist, totalPowerCapKw: hybridAssist.totalPowerCapKw * totalPowerMult }
        : hybridAssist,
    },
  };
}
