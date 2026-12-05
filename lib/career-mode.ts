import type { Vehicle } from "../data/vehicles.ts";
import { ALL_TERRESTRIAL_OPPONENTS } from "./drag-race.ts";
import { computePerformanceRating, PERFORMANCE_PARTS } from "./vehicle-builds.ts";
import type { PerformanceClass, TuningBuild } from "./vehicle-builds.ts";
import { BOSS_COLLECTIBLES, isBossCollectible } from "./vehicle-livery.ts";
import type { BossCollectibleId } from "./vehicle-livery.ts";

export type GameEconomyMode = "career" | "sandbox";
export type TournamentRound = 0 | 1 | 2; // 0: Quarterfinal (八強), 1: Semifinal (四強), 2: Final Boss (決賽)

export interface TournamentCup {
  readonly id: string;
  readonly tier: PerformanceClass;
  readonly title: string;
  readonly subtitle: string;
  readonly minPi: number;
  readonly maxPi: number;
  readonly roundBonusCash: readonly [number, number, number];
  readonly championBonusCash: number;
}

export interface CareerState {
  readonly mode: GameEconomyMode;
  readonly cash: number;
  readonly wins: number;
  readonly totalRaces: number;
  readonly wonCupIds: readonly string[];
  /** Keys formatted as `${vehicleId}:${slot}:${optionValue}` */
  readonly ownedPartKeys: readonly string[];
  readonly bossCrates?: readonly string[];
  readonly openedBossCrates?: readonly string[];
  readonly bossCollectibles?: readonly BossCollectibleId[];
  readonly tournamentSettlements?: readonly string[];
}

export const CAREER_STORAGE_KEY = "engine_sim.career.v1";
export const STARTER_CASH = 18000;

export const INITIAL_CAREER_STATE: CareerState = {
  mode: "career",
  cash: STARTER_CASH,
  wins: 0,
  totalRaces: 0,
  wonCupIds: [],
  ownedPartKeys: [],
};

export const TOURNAMENT_CUPS: readonly TournamentCup[] = [
  {
    id: "cup-d",
    tier: "D",
    title: "銅級街頭新秀盃",
    subtitle: "輕檔車與入門街車 0–400m 淘汰賽",
    minPi: 120,
    maxPi: 295,
    roundBonusCash: [900, 1400, 2200],
    championBonusCash: 2500,
  },
  {
    id: "cup-c",
    tier: "C",
    title: "灣岸夜行挑戰盃",
    subtitle: "雙缸跑車與 JDM 小鋼砲對決",
    minPi: 260,
    maxPi: 405,
    roundBonusCash: [1400, 2100, 3200],
    championBonusCash: 4000,
  },
  {
    id: "cup-b",
    tier: "B",
    title: "筑波改裝爭霸盃",
    subtitle: "90 年代經典渦輪與中量級仿賽",
    minPi: 375,
    maxPi: 530,
    roundBonusCash: [2200, 3300, 4800],
    championBonusCash: 6500,
  },
  {
    id: "cup-a",
    tier: "A",
    title: "東名高速渦輪盃",
    subtitle: "現代鋼砲、雙渦輪跑車與 600 級仿賽",
    minPi: 490,
    maxPi: 660,
    roundBonusCash: [3400, 5000, 7500],
    championBonusCash: 10000,
  },
  {
    id: "cup-s",
    tier: "S",
    title: "超跑俱樂部大師盃",
    subtitle: "V10/V12 超跑與準公升級戰駒",
    minPi: 620,
    maxPi: 790,
    roundBonusCash: [5000, 7500, 11000],
    championBonusCash: 16000,
  },
  {
    id: "cup-r1",
    tier: "R1",
    title: "公升級廠車錦標賽",
    subtitle: "200 PS 公升級仿賽與賽道旗艦",
    minPi: 740,
    maxPi: 910,
    roundBonusCash: [7500, 11000, 16500],
    championBonusCash: 24000,
  },
  {
    id: "cup-r2",
    tier: "R2",
    title: "利曼原型耐力王盃",
    subtitle: "LMDh / LMH 原型賽車與重改巨獸",
    minPi: 860,
    maxPi: 1030,
    roundBonusCash: [11000, 16500, 24000],
    championBonusCash: 36000,
  },
  {
    id: "cup-x",
    tier: "X",
    title: "無限神獸巔峰盃",
    subtitle: "F1 歷代戰神、H2R 與千匹終極改裝無限制對決",
    minPi: 960,
    maxPi: 1250,
    roundBonusCash: [16000, 24000, 36000],
    championBonusCash: 60000,
  },
] as const;

export type PartSlot =
  | "engineSwapId"
  | "ecuTier"
  | "forcedInductionTier"
  | "intakeExhaustTier"
  | "internalsTier"
  | "intercoolerTier"
  | "tireCompound"
  | "weightTier"
  | "nosTier"
  | "stanceLevel"
  | "rimStyle"
  | "paintPreset"
  | "wingStyle";

type PerformancePartSlot = keyof typeof PERFORMANCE_PARTS;
const SLOT_PRICE_TABLE: Readonly<Record<Exclude<PartSlot, PerformancePartSlot>, Readonly<Record<string, number>>>> = {
  engineSwapId: {
    "2jz": 12500,
    rb26: 14600,
    "13b": 11800,
    "lfa-v10": 26000,
    h2r: 22500,
    "hellcat-v8": 24500,
    r26b: 32000,
    "f2004-v10": 39000,
    "chiron-w16": 58000,
  },
  stanceLevel: { stock: 0, lowered: 1100, slammed: 2600, dragRake: 2900 },
  rimStyle: { stock: 0, te37Bronze: 1800, bbsGold: 2200, dragDish: 2500, stealthBlack: 1500 },
  paintPreset: {
    factory: 0,
    midnightPurple: 1200,
    championshipWhite: 900,
    rossoRed: 1000,
    cyberCyan: 1200,
    matteBlack: 1100,
    sakuraPink: 1200,
    goldChrome: 3600,
    chameleon: 4200,
  },
  wingStyle: { factory: 0, wingless: 400, ducktail: 1300, gtWing: 2800, timeAttackAero: 5200 },
};

export function getPartPrice(slot: PartSlot, value: string): number {
  if (Object.hasOwn(PERFORMANCE_PARTS, slot)) {
    const options: Readonly<Record<string, { readonly price: number }>> = PERFORMANCE_PARTS[slot as PerformancePartSlot];
    return Object.hasOwn(options, value) ? options[value].price : 0;
  }
  const options = SLOT_PRICE_TABLE[slot as Exclude<PartSlot, PerformancePartSlot>];
  return options && Object.hasOwn(options, value) ? options[value] : 0;
}

export function makeOwnedPartKey(vehicleId: string, slot: PartSlot, value: string): string {
  return `${vehicleId}:${slot}:${value}`;
}

export function isPartOwnedOrFree(
  career: CareerState,
  vehicleId: string,
  slot: PartSlot,
  value: string,
): boolean {
  if (career.mode === "sandbox") return true;
  if (getPartPrice(slot, value) <= 0) return true;
  return career.ownedPartKeys.includes(makeOwnedPartKey(vehicleId, slot, value));
}

export function purchaseOrEquipPart(
  career: CareerState,
  vehicleId: string,
  slot: PartSlot,
  value: string,
): { ok: true; nextCareer: CareerState; costPaid: number } | { ok: false; shortfall: number } {
  if (isPartOwnedOrFree(career, vehicleId, slot, value)) {
    return { ok: true, nextCareer: career, costPaid: 0 };
  }
  const price = getPartPrice(slot, value);
  if (career.cash < price) {
    return { ok: false, shortfall: price - career.cash };
  }
  const key = makeOwnedPartKey(vehicleId, slot, value);
  return {
    ok: true,
    costPaid: price,
    nextCareer: {
      ...career,
      cash: career.cash - price,
      ownedPartKeys: [...career.ownedPartKeys, key],
    },
  };
}

/**
 * Picks 3 escalating tournament opponents (Quarterfinal -> Semifinal -> Final Boss) for a given cup.
 */
export function buildCupBracketOpponents(cup: TournamentCup, playerVehicleId: string): readonly [Vehicle, Vehicle, Vehicle] {
  const scored = ALL_TERRESTRIAL_OPPONENTS
    .filter((entry) => entry.vehicle.id !== playerVehicleId)
    .map((entry) => ({
      vehicle: entry.vehicle,
      score: computePerformanceRating(entry.vehicle).score,
    }))
    .sort((a, b) => a.score - b.score);

  const inWindow = scored.filter((item) => item.score >= cup.minPi && item.score <= cup.maxPi);
  const pool = inWindow.length >= 3
    ? inWindow
    : scored
      .slice()
      .sort((a, b) => Math.abs(a.score - (cup.minPi + cup.maxPi) / 2) - Math.abs(b.score - (cup.minPi + cup.maxPi) / 2))
      .slice(0, Math.min(8, scored.length))
      .sort((a, b) => a.score - b.score);

  const qIdx = Math.max(0, Math.floor((pool.length - 1) * 0.2));
  const sIdx = Math.max(qIdx, Math.floor((pool.length - 1) * 0.6));
  const fIdx = pool.length - 1;
  return [pool[qIdx].vehicle, pool[sIdx].vehicle, pool[fIdx].vehicle];
}

export function calculateQuickDragReward(
  won: boolean,
  opponentPiScore: number,
  reactionTimeS: number | null,
): { cashEarned: number; rtBonus: number } {
  if (!won) {
    return { cashEarned: 350, rtBonus: 0 };
  }
  const base = Math.round(900 + opponentPiScore * 4.2);
  const rtBonus = reactionTimeS !== null && reactionTimeS >= 0 && reactionTimeS <= 0.12 ? 500 : 0;
  return { cashEarned: base + rtBonus, rtBonus };
}

export function applyTournamentRoundResult(
  career: CareerState,
  cup: TournamentCup,
  round: TournamentRound,
  won: boolean,
  reactionTimeS: number | null,
  settlementId?: string,
): {
  nextCareer: CareerState;
  nextRound: TournamentRound;
  cupCompleted: boolean;
  cashEarned: number;
  crateEarned: boolean;
} {
  if (settlementId && career.tournamentSettlements?.includes(settlementId)) {
    return { nextCareer: career, nextRound: round, cupCompleted: false, cashEarned: 0, crateEarned: false };
  }
  const settledCareer = settlementId ? {
    ...career,
    tournamentSettlements: [...(career.tournamentSettlements ?? []).slice(-63), settlementId],
  } : career;
  if (!won) {
    const consolation = 300;
    return {
      nextCareer: {
        ...settledCareer,
        cash: career.cash + consolation,
        totalRaces: career.totalRaces + 1,
      },
      nextRound: 0,
      cupCompleted: false,
      cashEarned: consolation,
      crateEarned: false,
    };
  }

  const roundCash = cup.roundBonusCash[round];
  const rtBonus = reactionTimeS !== null && reactionTimeS >= 0 && reactionTimeS <= 0.12 ? 600 : 0;
  const isFinal = round === 2;
  const champCash = isFinal ? cup.championBonusCash : 0;
  const totalEarned = roundCash + rtBonus + champCash;
  const wonCupIds = isFinal && !career.wonCupIds.includes(cup.id)
    ? [...career.wonCupIds, cup.id]
    : career.wonCupIds;
  const crateEarned = isFinal && career.mode === "career"
    && !career.bossCrates?.includes(cup.id) && !career.openedBossCrates?.includes(cup.id);

  return {
    nextCareer: {
      ...settledCareer,
      cash: career.cash + totalEarned,
      wins: career.wins + 1,
      totalRaces: career.totalRaces + 1,
      wonCupIds,
      ...(crateEarned && { bossCrates: [...(career.bossCrates ?? []), cup.id] }),
    },
    nextRound: isFinal ? 0 : ((round + 1) as TournamentRound),
    cupCompleted: isFinal,
    cashEarned: totalEarned,
    crateEarned,
  };
}

const COLLECTIBLE_IDS = Object.keys(BOSS_COLLECTIBLES) as BossCollectibleId[];

export function openBossCrate(career: CareerState, cupId: string, roll = Math.random()): {
  nextCareer: CareerState;
  collectible: BossCollectibleId | null;
  bonusCash: number;
} | null {
  if (!career.bossCrates?.includes(cupId) || career.openedBossCrates?.includes(cupId)
    || !TOURNAMENT_CUPS.some((cup) => cup.id === cupId)) return null;

  const owned = career.bossCollectibles ?? [];
  const available = COLLECTIBLE_IDS.filter((id) => !owned.includes(id));
  const draw = Number.isFinite(roll) ? Math.max(0, Math.min(0.999999, roll)) : 0;
  const collectible = available[Math.floor(draw * available.length)] ?? null;
  const bonusCash = collectible ? 0 : 1500;
  return {
    nextCareer: {
      ...career,
      cash: career.cash + bonusCash,
      bossCrates: career.bossCrates.filter((id) => id !== cupId),
      openedBossCrates: [...(career.openedBossCrates ?? []), cupId],
      bossCollectibles: collectible ? [...owned, collectible] : owned,
    },
    collectible,
    bonusCash,
  };
}

function sanitizeCrateCups(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  return TOURNAMENT_CUPS.filter((cup) => ids.includes(cup.id)).map((cup) => cup.id);
}

export function sanitizeCareerState(raw: unknown): CareerState {
  if (!raw || typeof raw !== "object") return INITIAL_CAREER_STATE;
  const obj = raw as Partial<CareerState>;
  const openedBossCrates = sanitizeCrateCups(obj.openedBossCrates);
  return {
    mode: obj.mode === "sandbox" ? "sandbox" : "career",
    cash: typeof obj.cash === "number" && Number.isFinite(obj.cash) ? Math.max(0, Math.round(obj.cash)) : STARTER_CASH,
    wins: typeof obj.wins === "number" && Number.isFinite(obj.wins) ? Math.max(0, Math.round(obj.wins)) : 0,
    totalRaces: typeof obj.totalRaces === "number" && Number.isFinite(obj.totalRaces) ? Math.max(0, Math.round(obj.totalRaces)) : 0,
    wonCupIds: Array.isArray(obj.wonCupIds) ? obj.wonCupIds.filter((x): x is string => typeof x === "string") : [],
    ownedPartKeys: Array.isArray(obj.ownedPartKeys) ? obj.ownedPartKeys.filter((x): x is string => typeof x === "string") : [],
    bossCrates: sanitizeCrateCups(obj.bossCrates).filter((id) => !openedBossCrates.includes(id)),
    openedBossCrates,
    bossCollectibles: Array.isArray(obj.bossCollectibles) ? [...new Set(obj.bossCollectibles.filter(isBossCollectible))] : [],
    tournamentSettlements: Array.isArray(obj.tournamentSettlements)
      ? [...new Set(obj.tournamentSettlements.filter((id) => typeof id === "string" && id.length <= 125))].slice(-64) : [],
  };
}

export function totalBuildValue(build: TuningBuild): number {
  return getPartPrice("engineSwapId", build.engineSwapId ?? "")
    + getPartPrice("ecuTier", build.ecuTier)
    + getPartPrice("forcedInductionTier", build.forcedInductionTier)
    + getPartPrice("intakeExhaustTier", build.intakeExhaustTier ?? "stock")
    + getPartPrice("internalsTier", build.internalsTier)
    + getPartPrice("intercoolerTier", build.intercoolerTier ?? "stock")
    + getPartPrice("tireCompound", build.tireCompound ?? "street")
    + getPartPrice("weightTier", build.weightTier)
    + getPartPrice("nosTier", build.nosTier)
    + getPartPrice("stanceLevel", build.stanceLevel ?? "stock")
    + getPartPrice("rimStyle", build.rimStyle ?? "stock")
    + getPartPrice("paintPreset", build.paintPreset ?? "factory")
    + getPartPrice("wingStyle", build.wingStyle ?? "factory");
}
