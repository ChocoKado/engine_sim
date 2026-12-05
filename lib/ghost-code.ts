import { ALL_TERRESTRIAL_OPPONENTS } from "./drag-race.ts";
import type { OpponentDragRun } from "./drag-race.ts";
import { DRAG_SAMPLE_SECONDS, MAX_DRAG_SECONDS } from "./drag-recording.ts";
import type { DragTrace } from "./drag-recording.ts";
import { canSwapEngine, ENGINE_SWAP_OPTIONS } from "./engine-swaps.ts";
import { applyTuningBuild, STOCK_TUNING_BUILD } from "./vehicle-builds.ts";
import type { TuningBuild } from "./vehicle-builds.ts";
import { normalizeVehicleLivery } from "./vehicle-livery.ts";
import type { Vehicle } from "../data/vehicles.ts";

export const MAX_GHOST_CODE_LENGTH = 4096;
const PREFIX = "ES1.";
const PART_OPTIONS = {
  ecuTier: ["stock", "typeR", "vxFlux", "motecM1"],
  forcedInductionTier: ["stock", "streetBoost", "goldTurbo", "diamondTurbo"],
  intakeExhaustTier: ["stock", "sport", "titanium"],
  internalsTier: ["stock", "forged", "billet", "strokerRace"],
  intercoolerTier: ["stock", "raceCore"],
  tireCompound: ["street", "semiSlick", "dragRadial"],
  weightTier: ["stock", "stage1", "stage2", "tubeChassis"],
  nosTier: ["none", "shot100", "demon250"],
  stanceLevel: ["stock", "lowered", "slammed"],
  rimStyle: ["stock", "te37Bronze", "bbsGold", "dragDish", "stealthBlack"],
  paintPreset: ["factory", "midnightPurple", "championshipWhite", "rossoRed", "cyberCyan", "matteBlack", "sakuraPink"],
  wingStyle: ["factory", "wingless", "ducktail", "gtWing"],
} satisfies Partial<Record<keyof TuningBuild, readonly string[]>>;

export interface DecodedGhost {
  readonly base: Vehicle;
  readonly vehicle: Vehicle;
  readonly build: TuningBuild;
  readonly run: OpponentDragRun | null;
}

function boundedNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function readSharedBuild(base: Vehicle, value: unknown): TuningBuild {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("改裝設定格式錯誤。");
  const input = value as Record<string, unknown>;
  const parts: Record<string, unknown> = { ...STOCK_TUNING_BUILD };
  for (const [key, options] of Object.entries(PART_OPTIONS)) {
    if (input[key] === undefined) continue;
    if (!(options as readonly unknown[]).includes(input[key])) throw new Error("代碼含有未知零件。");
    parts[key] = input[key];
  }
  for (const [key, min, max] of [["finalDriveScale", 0.75, 1.30], ["boostTrimBar", -0.3, 0.45]] as const) {
    if (input[key] === undefined) continue;
    if (!boundedNumber(input[key], min, max)) throw new Error("調校數值超過可用範圍。");
    parts[key] = input[key];
  }
  if (input.customLaunchRpm != null) {
    if (!boundedNumber(input.customLaunchRpm, 1000, 30000)) throw new Error("彈射轉速超過可用範圍。");
    parts.customLaunchRpm = input.customLaunchRpm;
  }
  if (input.engineSwapId !== undefined) {
    if (!canSwapEngine(base) || !ENGINE_SWAP_OPTIONS.some((entry) => entry.id === input.engineSwapId && entry.vehicle.id !== base.id)) {
      throw new Error("此車體不支援代碼內的移植引擎。");
    }
    parts.engineSwapId = input.engineSwapId;
  }
  const ratios = input.gearRatios;
  if (ratios !== undefined) {
    if (!Array.isArray(ratios) || ratios.length > base.gears || ratios.some((ratio) => ratio !== null && !boundedNumber(ratio, 0.15, 12))) {
      throw new Error("逐檔齒比格式錯誤。");
    }
    if (ratios.some((ratio) => ratio !== null)) parts.gearRatios = ratios;
  }
  const livery = normalizeVehicleLivery(input.livery);
  if (livery) parts.livery = livery;
  const build = parts as unknown as TuningBuild;
  if (build.gearRatios) {
    const effective = applyTuningBuild(base, build).physics.gearRatios;
    if (build.gearRatios.some((ratio, index) => ratio !== null && ratio !== effective[index])) throw new Error("齒比順序或範圍有誤。");
  }
  return build;
}

export function encodeGhostCode(base: Vehicle, build: TuningBuild, trace?: DragTrace, reactionSeconds = 0): string {
  const checked = readSharedBuild(base, build);
  const parts = Object.fromEntries(Object.entries(checked).filter(([key, next]) => next !== STOCK_TUNING_BUILD[key as keyof TuningBuild]));
  const header = new TextEncoder().encode(JSON.stringify([
    base.id, parts, trace ? Math.round(trace.timeSeconds * 1000) : 0,
    trace ? Math.round(trace.finishSpeedKmh * 10) : 0, trace ? Math.round(reactionSeconds * 1000) : 0,
  ]));
  const length = trace?.samples.length ?? 0;
  if (header.length > 1800 || length > MAX_DRAG_SECONDS / DRAG_SAMPLE_SECONDS + 1) throw new Error("分享內容過長。");
  const bytes = new Uint8Array(2 + header.length + length * 4);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, header.length);
  bytes.set(header, 2);
  trace?.samples.forEach(([distance, speed], index) => {
    view.setUint16(2 + header.length + 4 * index, Math.round(distance * 10));
    view.setUint16(4 + header.length + 4 * index, Math.round(speed * 10));
  });
  const code = PREFIX + btoa(String.fromCharCode(...bytes)).replace(/=+$/, "").replaceAll("+", "-").replaceAll("/", "_");
  if (code.length > MAX_GHOST_CODE_LENGTH) throw new Error("分享代碼過長。");
  return code;
}

export function decodeGhostCode(raw: string): DecodedGhost {
  const code = raw.trim();
  if (code.length > MAX_GHOST_CODE_LENGTH || !/^ES1\.[\w-]+$/.test(code)) throw new Error("分享代碼版本或格式有誤。");
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(code.slice(PREFIX.length).replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
  } catch {
    throw new Error("分享代碼無法解碼。");
  }
  const view = new DataView(bytes.buffer);
  const headerLength = bytes.length >= 2 ? view.getUint16(0) : 0;
  const offset = 2 + headerLength;
  if (!headerLength || headerLength > 1800 || offset > bytes.length || (bytes.length - offset) % 4) throw new Error("分享資料已截斷。");
  let metadata: unknown;
  try {
    metadata = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(2, offset)));
  } catch {
    throw new Error("分享代碼資料已損毀。");
  }
  if (!Array.isArray(metadata) || metadata.length !== 5) throw new Error("分享資料欄位錯誤。");
  const [id, buildData, finishMs, finishSpeed, reactionMs] = metadata;
  const base = ALL_TERRESTRIAL_OPPONENTS.find((entry) => entry.vehicle.id === id)?.vehicle;
  if (!base) throw new Error("此版本車庫沒有代碼內的車款。");
  const build = readSharedBuild(base, buildData);
  const vehicle = applyTuningBuild(base, build);
  if (finishMs === 0 && finishSpeed === 0 && reactionMs === 0 && offset === bytes.length) return { base, vehicle, build, run: null };
  if (!boundedNumber(finishMs, 1000, 1000 * MAX_DRAG_SECONDS) || !boundedNumber(reactionMs, 0, 60000)
    || !boundedNumber(finishSpeed, 0, 9000)) throw new Error("零四計時或速度超過可用範圍。");
  const count = (bytes.length - offset) / 4;
  if (count < 2 || Math.abs(count - Math.ceil(finishMs / (1000 * DRAG_SAMPLE_SECONDS))) > 1) throw new Error("零四軌跡長度有誤。");
  const distancesM = new Float32Array(count);
  const speedsKmh = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const distance = view.getUint16(offset + index * 4) / 10;
    const speed = view.getUint16(offset + index * 4 + 2) / 10;
    if (distance >= 400 || speed > 900 || (index === 0 ? distance !== 0 || speed !== 0 : distance + 1e-4 < distancesM[index - 1])) {
      throw new Error("軌跡樣本超過可用範圍。");
    }
    distancesM[index] = distance;
    speedsKmh[index] = speed;
  }
  return { base, vehicle, build, run: {
    vehicleId: base.id, distancesM, speedsKmh, sampleIntervalSeconds: DRAG_SAMPLE_SECONDS,
    quarterMileSeconds: finishMs / 1000, quarterMileSpeedKmh: finishSpeed / 10,
    zeroTo100Seconds: null, zeroTo200Seconds: null, reactionTimeSeconds: reactionMs / 1000, recorded: true,
  } };
}
