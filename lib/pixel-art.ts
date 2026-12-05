import type { Vehicle } from "../data/vehicles.ts";
import type { TuningBuild } from "./vehicle-builds.ts";
import { LOWER_PAINT_COLORS, normalizeVehicleLivery, STRIPE_COLORS, UNDERGLOW_COLORS } from "./vehicle-livery.ts";

export const PIXEL_STAGE_WIDTH = 320;
export const PIXEL_STAGE_HEIGHT = 112;

export function resolvePixelViewport(cssWidth: number, cssHeight: number) {
  const aspectRatio = cssWidth > 0 && cssHeight > 0 ? cssWidth / cssHeight : PIXEL_STAGE_WIDTH / PIXEL_STAGE_HEIGHT;
  // Keep the roadway and wheelie envelope in frame. On wide screens, extend the world horizontally.
  const height = Math.round(Math.max(68, Math.min(PIXEL_STAGE_HEIGHT, PIXEL_STAGE_WIDTH / aspectRatio)));
  const width = Math.round(Math.max(192, Math.min(1600, height * aspectRatio)));
  return {
    width,
    height,
    left: Math.floor((PIXEL_STAGE_WIDTH - width) / 2),
    top: PIXEL_STAGE_HEIGHT - height,
  };
}

export type PixelArchetype =
  | "modernBike"
  | "classicBike"
  | "gtrCoupe"
  | "jdmAero"
  | "rallySport"
  | "porscheFastback"
  | "muscleBlower"
  | "wedgeHyper"
  | "formula1"
  | "enduranceProto";

export interface PixelVehicleSpec {
  readonly archetype: PixelArchetype;
  readonly isBike: boolean;
  readonly bodyHex: string;
  readonly shadeHex: string;
  readonly highlightHex: string;
  readonly accentHex: string;
  readonly rimHex: string;
  readonly rimLipHex: string;
  readonly caliperHex: string;
  readonly rideDropPx: number;
  readonly rakePitchDeg: number;
  readonly hasFrontIntercooler: boolean;
  readonly hasBlowerScoop: boolean;
  readonly hasGiantProBlower: boolean;
  readonly hasHoodScoop: boolean;
  readonly hasHalo: boolean;
  readonly hasBigWing: boolean;
  readonly hasTimeAttackAero: boolean;
  readonly hasHoopWing: boolean;
  readonly hasDucktail: boolean;
  readonly hasTitaniumTip: boolean;
  readonly hasHoodExitPipe: boolean;
  readonly hasSidePipe: boolean;
  readonly hasDragSlicks: boolean;
  readonly hasWheelieBar: boolean;
  readonly nosFlameMode: "none" | "cyan" | "plasma";
  readonly isOpenTop: boolean;
  readonly lengthPx: number;
  readonly wheelRadiusPx: number;
  readonly lowerPaintHex?: string;
  readonly stripeHex?: string;
  readonly raceNumber?: number;
  readonly yellowHeadlights: boolean;
  readonly underglowHex?: string;
  readonly hasRainbowTailpipe: boolean;
  readonly hasGoldManifold: boolean;
}

const CLASSIC_90S_BIKE_IDS = new Set([
  "honda-nsr250r-mc28",
  "yamaha-tzr250r-3xv",
  "aprilia-rs250",
  "honda-cbr250rr-mc22",
  "honda-vfr750r-rc30",
  "honda-cbr900rr-sc28",
  "kawasaki-zx-7r",
  "suzuki-gsx-r750-1985",
  "suzuki-gsxr750-1985",
  "suzuki-gsxr750-srad",
  "ducati-916",
  "yamaha-r1-1998",
  "yamaha-yzf-r1-1998",
]);

const MODERN_HALO_F1_IDS = new Set([
  "mercedes-w11",
  "mercedes-amg-f1-w11",
  "red-bull-rb19",
  "ferrari-sf-24",
  "ferrari-sf-26",
  "mclaren-mcl38",
]);

const WEDGE_HYPER_IDS = new Set([
  "audi-r8-v10-performance",
  "audi-r8-v10",
  "lamborghini-gallardo",
  "lamborghini-huracan-sto",
  "lamborghini-aventador-svj",
  "ferrari-458-italia",
  "ferrari-f8-tributo",
  "mclaren-720s",
  "bugatti-chiron",
  "chevrolet-corvette-c8",
  "lexus-lfa",
]);

const PAINT_PRESET_HEX: Record<NonNullable<TuningBuild["paintPreset"]>, string | null> = {
  factory: null,
  midnightPurple: "#5b21b6",
  championshipWhite: "#f4f6fb",
  rossoRed: "#dc1f26",
  cyberCyan: "#06b6d4",
  matteBlack: "#1e2430",
  sakuraPink: "#ec4899",
  goldChrome: "#f59e0b",
  chameleon: "#7c3aed",
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function adjustHex(hex: string, delta: number): string {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  const r = clampByte(((num >> 16) & 0xff) + delta);
  const g = clampByte(((num >> 8) & 0xff) + delta);
  const b = clampByte((num & 0xff) + delta);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function resolveBasePaint(vehicle: Vehicle): { body: string; accent: string; rim: string } {
  const id = vehicle.id;
  if (id === "kawasaki-h2" || id === "kawasaki-h2r") return { body: "#26303a", accent: "#1ed760", rim: "#1ed760" };
  if (id === "mazda-787b") return { body: "#f05a1a", accent: "#1ea84a", rim: "#e2e8f0" };
  if (id === "dodge-challenger-hellcat") return { body: "#b91c32", accent: "#181c24", rim: "#333942" };
  if (id === "mercedes-w11" || id === "mercedes-amg-f1-w11") return { body: "#1d2630", accent: "#00d2be", rim: "#334155" };
  if (id === "lotus-98t") return { body: "#14161b", accent: "#e8c252", rim: "#d4af37" };
  if (id === "porsche-919-hybrid") return { body: "#f4f6f9", accent: "#dc2626", rim: "#1e293b" };
  if (id === "red-bull-rb19") return { body: "#172554", accent: "#facc15", rim: "#dc2626" };
  if (id === "brawn-bgp001" || id === "brawn-gp-bgp-001") return { body: "#f1f5f9", accent: "#bef264", rim: "#cbd5e1" };
  if (id === "subaru-impreza-22b-sti") return { body: "#1656d0", accent: "#f43f5e", rim: "#eab308" };
  if (id === "toyota-ae86-itb") return { body: "#f8fafc", accent: "#0f172a", rim: "#334155" };
  if (id === "mitsubishi-lancer-evo-vi-tme") return { body: "#dc2626", accent: "#f8fafc", rim: "#f8fafc" };
  if (id === "honda-rc211v") return { body: "#ea580c", accent: "#1e293b", rim: "#f97316" };
  if (id === "bugatti-chiron") return { body: "#1d4ed8", accent: "#0f172a", rim: "#cbd5e1" };
  if (id === "honda-civic-type-r-ek9" || id === "honda-integra-type-r-dc2" || id === "honda-nsx-na2") {
    return { body: "#f4f4f0", accent: "#dc2626", rim: "#f8fafc" };
  }
  if (id.includes("lamborghini") || vehicle.brand === "Lamborghini") {
    return { body: "#54d62c", accent: "#1e293b", rim: "#334155" };
  }

  switch (vehicle.brand) {
    case "Yamaha":
      return id.includes("tzr") || id.includes("1998")
        ? { body: "#e11d48", accent: "#f8fafc", rim: "#e2e8f0" }
        : { body: "#1d5ed8", accent: "#38bdf8", rim: "#2563eb" };
    case "Kawasaki":
      return { body: "#38b848", accent: "#111827", rim: "#94a3b8" };
    case "Honda":
      return { body: "#dc2626", accent: "#f8fafc", rim: /rc30|mc28/i.test(id) ? "#eab308" : "#cbd5e1" };
    case "Ducati":
      return { body: "#dc1e28", accent: "#f8fafc", rim: id === "ducati-916" ? "#eab308" : "#475569" };
    case "Aprilia":
      return { body: "#222630", accent: "#ef4444", rim: "#dc2626" };
    case "Triumph":
      return { body: "#232933", accent: "#facc15", rim: "#94a3b8" };
    case "Suzuki":
      return id.includes("hayabusa")
        ? { body: "#c26d27", accent: "#1e293b", rim: "#cbd5e1" }
        : { body: "#1e6ce0", accent: "#e0f2fe", rim: "#e2e8f0" };
    case "BMW":
      return { body: "#e2eaf4", accent: "#2563eb", rim: "#64748b" };
    case "Ferrari":
      return { body: "#dc1f26", accent: "#facc15", rim: "#cbd5e1" };
    case "McLaren":
      return { body: "#f97316", accent: "#1e293b", rim: "#475569" };
    case "Williams":
      return { body: "#1d4ed8", accent: "#facc15", rim: "#cbd5e1" };
    case "Porsche":
      return id.includes("gt3-rs")
        ? { body: "#e2e8f0", accent: "#ef4444", rim: "#eab308" }
        : { body: "#cbd5e1", accent: "#dc2626", rim: "#94a3b8" };
    case "Nissan":
      return id.includes("r34")
        ? { body: "#1d56c9", accent: "#e2e8f0", rim: "#cbd5e1" }
        : { body: "#cbd5e1", accent: "#ef4444", rim: "#475569" };
    case "Toyota":
      return id.includes("a80")
        ? { body: "#dc2626", accent: "#1e293b", rim: "#cbd5e1" }
        : { body: "#e2e8f0", accent: "#ef4444", rim: "#475569" };
    case "Mazda":
      return { body: "#cf222c", accent: "#1e293b", rim: "#e2e8f0" };
    case "Lexus":
      return { body: "#f1f5f9", accent: "#ef4444", rim: "#64748b" };
    case "Ford":
      return { body: "#1d4ed8", accent: "#f8fafc", rim: "#94a3b8" };
    case "Audi":
      return { body: "#8592a2", accent: "#1e293b", rim: "#cbd5e1" };
    default:
      return { body: "#3b82f6", accent: "#f8fafc", rim: "#cbd5e1" };
  }
}

export function resolvePixelArchetype(vehicle: Vehicle): PixelArchetype {
  if (!vehicle.kind) {
    return CLASSIC_90S_BIKE_IDS.has(vehicle.id) ? "classicBike" : "modernBike";
  }
  if (vehicle.kind === "formula1") return "formula1";
  if (vehicle.kind === "endurance") {
    if (vehicle.id === "porsche-911-gt3-r") return "porscheFastback";
    return "enduranceProto";
  }
  if (vehicle.brand === "Porsche") return "porscheFastback";
  if (vehicle.id.includes("gtr") || vehicle.id.includes("gt-r")) return "gtrCoupe";
  if (vehicle.brand === "Dodge" || vehicle.id.includes("mustang")) return "muscleBlower";
  if (WEDGE_HYPER_IDS.has(vehicle.id)) return "wedgeHyper";
  if (/22b|civic|integra|gr86/i.test(vehicle.id)) return "rallySport";
  return "jdmAero";
}

export function resolvePixelVehicleSpec(vehicle: Vehicle, build?: TuningBuild): PixelVehicleSpec {
  const archetype = resolvePixelArchetype(vehicle);
  const isBike = !vehicle.kind;
  const basePaint = resolveBasePaint(vehicle);
  const customBody = build?.paintPreset ? PAINT_PRESET_HEX[build.paintPreset] : null;
  const body = customBody ?? basePaint.body;

  const rimStyle = build?.rimStyle ?? "stock";
  const livery = normalizeVehicleLivery(build?.livery);
  const hasPrismWheels = livery?.collectibles?.includes("prism-wheels") ?? false;
  const rimHex = hasPrismWheels ? "#c084fc" : rimStyle === "te37Bronze" ? "#b45309"
    : rimStyle === "bbsGold" ? "#eab308"
    : rimStyle === "dragDish" ? "#94a3b8"
    : rimStyle === "stealthBlack" ? "#334155"
    : basePaint.rim;
  const rimLipHex = hasPrismWheels ? "#67e8f9" : rimStyle === "dragDish" || rimStyle === "bbsGold" ? "#f8fafc" : rimHex;

  const stance = build?.stanceLevel ?? "stock";
  const rideDropPx = isBike
    ? (stance === "slammed" ? 2 : stance === "lowered" || stance === "dragRake" ? 1 : 0)
    : (stance === "slammed" ? 3 : stance === "lowered" ? 2 : stance === "dragRake" ? 1 : 0);
  const rakePitchDeg = stance === "dragRake" ? (isBike ? -1.2 : -1.8) : 0;

  const defaultBigWing = Boolean(
    archetype === "enduranceProto" || archetype === "formula1"
    || /gt3|gt4|sto|svj|gtr|gt-r|22b|type-r/i.test(vehicle.id),
  );
  const defaultHoopWing = /supra-a80|rx-7|nsx/i.test(vehicle.id);
  const wingPref = build?.wingStyle ?? "factory";
  const canCustomWing = !isBike && archetype !== "formula1";
  const hasTimeAttackAero = canCustomWing && wingPref === "timeAttackAero";
  const hasBigWing = canCustomWing && wingPref !== "factory" ? wingPref === "gtWing" : defaultBigWing;
  const hasHoopWing = canCustomWing && wingPref !== "factory" ? false : defaultHoopWing;
  const hasDucktail = canCustomWing && wingPref === "ducktail";

  const isChameleon = build?.paintPreset === "chameleon";
  const isGoldChrome = build?.paintPreset === "goldChrome";
  const shadeHex = isChameleon ? "#1e1b4b" : isGoldChrome ? "#92400e" : adjustHex(body, -42);
  const highlightHex = isChameleon ? "#2dd4bf" : isGoldChrome ? "#fef08a" : adjustHex(body, 38);

  const intakeExh = build?.intakeExhaustTier ?? "stock";
  const tireCompound = build?.tireCompound ?? "street";
  const nosTier = build?.nosTier ?? "none";

  return {
    archetype,
    isBike,
    bodyHex: body,
    shadeHex,
    highlightHex,
    accentHex: basePaint.accent,
    rimHex,
    rimLipHex,
    caliperHex: vehicle.brand === "Porsche" ? "#facc15" : "#ef4444",
    rideDropPx,
    rakePitchDeg,
    hasFrontIntercooler: Boolean(
      vehicle.kind === "car"
      && (
        (vehicle.turbocharger && vehicle.turbocharger.maxBoostBar >= 0.85)
        || build?.intercoolerTier === "raceCore"
        || build?.intercoolerTier === "iceTank"
        || build?.forcedInductionTier === "twincharged"
      ),
    ),
    hasBlowerScoop: Boolean(vehicle.supercharger?.whineStyle === "roots" || build?.forcedInductionTier === "proModBlower"),
    hasGiantProBlower: build?.forcedInductionTier === "proModBlower",
    hasHoodScoop: vehicle.id === "subaru-impreza-22b-sti",
    hasHalo: MODERN_HALO_F1_IDS.has(vehicle.id),
    hasBigWing,
    hasTimeAttackAero,
    hasHoopWing,
    hasDucktail,
    hasTitaniumTip: intakeExh === "titanium",
    hasHoodExitPipe: intakeExh === "hoodExit",
    hasSidePipe: intakeExh === "shortPipe",
    hasDragSlicks: tireCompound === "dragRadial" || tireCompound === "fullSlick" || tireCompound === "proDragWrinkle",
    hasWheelieBar: tireCompound === "proDragWrinkle",
    nosFlameMode: nosTier === "purgeQuad" ? "plasma" : nosTier !== "none" ? "cyan" : "none",
    isOpenTop: vehicle.id === "porsche-carrera-gt",
    lengthPx: isBike ? 56 : archetype === "formula1" || archetype === "enduranceProto" ? 96 : 88,
    wheelRadiusPx: isBike ? 9 : archetype === "formula1" ? 10 : 9,
    lowerPaintHex: livery?.lowerPaint ? LOWER_PAINT_COLORS[livery.lowerPaint].hex : undefined,
    stripeHex: livery?.stripe ? STRIPE_COLORS[livery.stripe].hex : undefined,
    raceNumber: livery?.raceNumber,
    yellowHeadlights: livery?.yellowHeadlights === true && vehicle.kind !== "formula1",
    underglowHex: livery?.underglow ? UNDERGLOW_COLORS[livery.underglow].hex : undefined,
    hasRainbowTailpipe: livery?.collectibles?.includes("rainbow-titanium") ?? false,
    hasGoldManifold: livery?.collectibles?.includes("gold-manifold") ?? false,
  };
}
