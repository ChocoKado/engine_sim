export const LOWER_PAINT_COLORS = {
  slate: { label: "石墨灰", hex: "#354257" },
  ivory: { label: "象牙白", hex: "#ede2bf" },
  crimson: { label: "深紅", hex: "#b91c3a" },
} as const;

export const STRIPE_COLORS = {
  white: { label: "白", hex: "#f8fafc" },
  black: { label: "黑", hex: "#111827" },
  gold: { label: "金", hex: "#fbbf24" },
} as const;

export const UNDERGLOW_COLORS = {
  cyan: { label: "青藍", hex: "#22d3ee" },
  magenta: { label: "玫紫", hex: "#e879f9" },
  lime: { label: "萊姆綠", hex: "#bef264" },
} as const;

export const BOSS_COLLECTIBLES = {
  "rainbow-titanium": { label: "彩虹鈦砲管", description: "尾管表面呈現紫、藍與金色" },
  "gold-manifold": { label: "24K 金進氣歧管", description: "引擎側面顯示金色管路" },
  "prism-wheels": { label: "限定霜紫輪框", description: "霜紫輪圈搭配青色外唇" },
} as const;

export type BossCollectibleId = keyof typeof BOSS_COLLECTIBLES;
export type LowerPaintId = keyof typeof LOWER_PAINT_COLORS;
export type StripeId = keyof typeof STRIPE_COLORS;
export type UnderglowId = keyof typeof UNDERGLOW_COLORS;

export interface VehicleLivery {
  readonly lowerPaint?: LowerPaintId;
  readonly stripe?: StripeId;
  readonly raceNumber?: number;
  readonly yellowHeadlights?: boolean;
  readonly underglow?: UnderglowId;
  readonly collectibles?: readonly BossCollectibleId[];
}

function option<T extends Record<string, unknown>>(data: T, id: unknown): keyof T | undefined {
  return typeof id === "string" && Object.hasOwn(data, id) ? id as keyof T : undefined;
}

export function isBossCollectible(id: unknown): id is BossCollectibleId {
  return option(BOSS_COLLECTIBLES, id) !== undefined;
}

export function normalizeVehicleLivery(raw: unknown): VehicleLivery | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const input = raw as Record<string, unknown>;
  const lowerPaint = option(LOWER_PAINT_COLORS, input.lowerPaint);
  const stripe = option(STRIPE_COLORS, input.stripe);
  const underglow = option(UNDERGLOW_COLORS, input.underglow);
  const raceNumber = typeof input.raceNumber === "number" && Number.isInteger(input.raceNumber)
    && input.raceNumber >= 0 && input.raceNumber <= 99 ? input.raceNumber : undefined;
  const yellowHeadlights = input.yellowHeadlights === true;
  const rawCollectibles = input.collectibles;
  const collectibles = Array.isArray(rawCollectibles)
    ? (Object.keys(BOSS_COLLECTIBLES) as BossCollectibleId[]).filter((id) => rawCollectibles.includes(id))
    : [];
  if (!lowerPaint && !stripe && raceNumber === undefined && !yellowHeadlights && !underglow && !collectibles.length) return undefined;
  return {
    ...(lowerPaint && { lowerPaint }),
    ...(stripe && { stripe }),
    ...(raceNumber !== undefined && { raceNumber }),
    ...(yellowHeadlights && { yellowHeadlights }),
    ...(underglow && { underglow }),
    ...(collectibles.length > 0 && { collectibles }),
  };
}
